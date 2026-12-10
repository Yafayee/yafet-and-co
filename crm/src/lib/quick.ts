import { todayIso } from "./dates";
import { parseDate, parseEmployment, parseIncome, parseMarital, parsePhone, parseProducts } from "./importer";
import { uid } from "./send";
import { INCOME_LABEL, type Consent, type Customer, type Product } from "./types";

/**
 * Quick update: the user types what they know in plain words, one customer
 * per line ("Fana Lukman verheiratet, 2 Kinder, Haushalt, Kfz"), and the
 * system works out the changes. Nothing is applied until the user confirms
 * the preview. This runs in the browser; no text leaves the device.
 */
export interface QuickChange { label: string; apply: (c: Customer) => void; consent?: { key: keyof Consent; on: boolean } }
export interface QuickLine { text: string; customer: Customer | null; ambiguous: Customer[]; changes: QuickChange[]; unknown: string[] }

const norm = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/ß/g, "ss");
const NO = /\b(kein|keine|keinen|nicht|ohne|no|not|without|widerruf\w*|withdr\w*)\b/;
const CHANNELS: [RegExp, keyof Consent, string][] = [
  [/e-?mail/, "email", "Email"], [/whats\s?app/, "whatsapp", "WhatsApp"], [/\bsms\b/, "sms", "SMS"],
  [/werbung|angebot|offers?|marketing|newsletter/, "marketing", "Product offers"],
];
const MARITAL = { single: "Single", partner: "Lives with a partner", married: "Married" } as const;
const WORK = { employed: "Employed", self: "Self-employed", student: "Student or apprentice", retired: "Retired" } as const;

/** Finds the customer a line is about: by customer number, or by first and last name in either order. */
function findCustomer(line: string, customers: Customer[]): { hit: Customer | null; ambiguous: Customer[]; rest: string } {
  const n = norm(line);
  const strip = (words: string[]) => { let r = line; for (const w of words) if (w) r = r.replace(new RegExp(w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i"), " "); return r; };
  const byNo = customers.find((c) => c.customerNo && n.includes(c.customerNo.toLowerCase()));
  if (byNo) return { hit: byNo, ambiguous: [], rest: strip([byNo.customerNo!, byNo.firstName, byNo.lastName]) };
  const has = (w: string) => w.trim().length > 1 && new RegExp(`(^|[^a-z0-9])${norm(w.trim()).replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}([^a-z0-9]|$)`).test(n);
  const both = customers.filter((c) => has(c.firstName) && has(c.lastName));
  if (both.length === 1) return { hit: both[0], ambiguous: [], rest: strip([both[0].firstName, both[0].lastName]) };
  if (both.length > 1) return { hit: null, ambiguous: both, rest: line };
  const one = customers.filter((c) => has(c.lastName) || has(c.firstName));
  if (one.length === 1) return { hit: one[0], ambiguous: [], rest: strip([has(one[0].lastName) ? one[0].lastName : one[0].firstName]) };
  return { hit: null, ambiguous: one, rest: line };
}

function understand(raw: string, products: Product[]): QuickChange[] | null {
  const tkn = raw.trim().replace(/^(hat|ist|has|is|und|and)\s+/i, "").replace(/[.:]+$/, "").trim();
  if (!tkn) return [];
  const s = norm(tkn);
  const neg = NO.test(s);

  // Contact details
  const mail = /[^\s@,;]+@[^\s@,;]+\.[^\s@,;]{2,}/.exec(tkn);
  if (mail) return [{ label: `Email: ${mail[0].toLowerCase()}`, apply: (c) => { c.email = mail[0].toLowerCase(); } }];
  if (/^(tel|telefon|phone|handy|mobil)\b|^[+0][\d\s()/-]{7,}$/.test(s)) {
    const p = parsePhone(tkn.replace(/^[^\d+]+/, ""));
    return p ? [{ label: `Phone: ${p}`, apply: (c) => { c.phone = p; } }] : null;
  }
  if (/\b(geb|geboren|born|geburtsdatum)\b/.test(s)) {
    const d = parseDate((/(\d{1,2}[./-]\d{1,2}[./-]\d{2,4}|\d{4}-\d{2}-\d{2})/.exec(tkn) ?? [""])[0]);
    return d ? [{ label: `Date of birth: ${d}`, apply: (c) => { c.dob = d; } }] : null;
  }
  if (/^(notiz|note|bemerkung)\b/.test(s)) {
    const text = tkn.replace(/^\S+\s*:?\s*/, "");
    return text ? [{ label: `Note: ${text}`, apply: (c) => { if (!c.notes.includes(text)) c.notes = [c.notes, text].filter(Boolean).join("\n"); } }] : null;
  }

  // Consent ("Einwilligung E-Mail und WhatsApp", "keine Werbung")
  if (/einwillig|zustimm|consent|agreed|erlaub|widerruf|withdr/.test(s) || (neg && CHANNELS.some(([re]) => re.test(s)) && !/versicher/.test(s))) {
    const hits = CHANNELS.filter(([re]) => re.test(s));
    if (!hits.length) return null;
    return hits.map(([, key, name]) => ({ label: `${name}: ${neg ? "not agreed" : "agreed"}`, consent: { key, on: !neg }, apply: (c) => { c.consent[key] = !neg; c.consentUpdated = todayIso(); c.consentSource = "Changed by hand"; } }));
  }

  // Family
  if (/kinderlos|childless/.test(s) || (neg && /kind|child/.test(s))) return [{ label: "Children: no", apply: (c) => { c.children = "no"; c.kids = []; } }];
  if (/kind|child|sohn|tochter|son\b|daughter/.test(s) && !/kindervorsorge|child savings/.test(s)) {
    const now = new Date().getFullYear();
    const years = [...new Set((tkn.match(/\b(19|20)\d{2}\b/g) ?? []).map(Number).filter((y) => y >= 1940 && y <= now))].sort();
    return [{ label: years.length ? `Children: yes (born ${years.join(", ")})` : "Children: yes", apply: (c) => { c.children = "yes"; if (years.length) c.kids = years; } }];
  }
  const marital = parseMarital(tkn);
  if (marital !== "unknown" && !/versicher|insurance/.test(s)) return [{ label: `Marital status: ${MARITAL[marital]}`, apply: (c) => { c.marital = marital; } }];

  // Home
  if (/\b(miete|mieter|mieterin|zur miete|rents?|tenant)\b/.test(s)) return [{ label: "Home: Rents", apply: (c) => { c.housing = "rent"; } }];
  if (/eigentum|eigenheim|eigentumer|homeowner|owns (a |the |his |her )?(home|house|flat|apartment)|eigenes haus|eigene wohnung/.test(s)) {
    const loan = /kredit|hypothek|darlehen|mortgage|loan/.test(s) && !/(ohne|kein\w*|no|without)\s+(kredit|hypothek|darlehen|mortgage|loan)|abbezahlt|schuldenfrei|paid off/.test(s);
    return [{ label: loan ? "Home: Owns, with a home loan" : "Home: Owns, no home loan", apply: (c) => { c.housing = loan ? "mortgage" : "owner"; } }];
  }

  // Car ownership ("hat ein Auto", "kein Auto"); "Kfz" alone is the product
  if (/\b(auto|car|pkw|fahrzeug)\b/.test(s) && !/versicher|insurance/.test(s)) return [{ label: `Owns a car: ${neg ? "no" : "yes"}`, apply: (c) => { c.ownsCar = neg ? "no" : "yes"; } }];

  // Work and income
  if (/netto|einkommen|income|gehalt|verdient|earns|€|eur\b/.test(s)) {
    const band = parseIncome(tkn);
    return band ? [{ label: `Net income per month: ${INCOME_LABEL[band]}`, apply: (c) => { c.income = band; } }] : null;
  }
  const work = parseEmployment(tkn);
  if (work !== "unknown") return [{ label: `Work: ${WORK[work]}`, apply: (c) => { c.employment = work; } }];
  if (/^(beruf|occupation|job)\b/.test(s)) { const job = tkn.replace(/^\S+\s*:?\s*/, ""); return job ? [{ label: `Occupation: ${job}`, apply: (c) => { c.occupation = job; } }] : null; }
  if (/^(interessent|prospect)\b/.test(s)) return [{ label: "Prospect (no contract yet)", apply: (c) => { c.kind = "prospect"; } }];
  if (/^(kunde|kundin|customer)$/.test(s)) return [{ label: "Customer", apply: (c) => { c.kind = "customer"; } }];

  // Products they have with us (or no longer have)
  const { products: found, unknown } = parseProducts(tkn.replace(/\b(versicherung|insurance|vertrag|polizze|police|mehr|keine?n?|kein|ohne|no|not)\b/gi, " ").replace(/\s+/g, " ").trim(), products);
  if (found.length && !unknown.length) {
    return found.map((p) => neg
      ? { label: `Remove product: ${p}`, apply: (c: Customer) => { c.policies = c.policies.filter((x) => x.product !== p || x.number || x.premium || x.until); } }
      : { label: `Has product: ${p}`, apply: (c: Customer) => { if (!c.policies.some((x) => x.product === p)) c.policies.push({ id: uid(), product: p, number: "", since: "", premium: 0, until: "" }); } });
  }
  return null;
}

export function parseQuick(text: string, customers: Customer[], products: Product[]): QuickLine[] {
  return text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean).map((line) => {
    const { hit, ambiguous, rest } = findCustomer(line, customers);
    const changes: QuickChange[] = [], unknown: string[] = [];
    // An email address or a date contains dots, so only commas, semicolons and "und/and" separate facts.
    // "2019 und 2022" stays together as one list of years.
    const joined = rest.replace(/(\b(?:19|20)\d{2})\s+(?:und|and)\s+(?=(?:19|20)\d{2}\b)/gi, "$1 ");
    for (const piece of joined.replace(/^[\s:,-]+/, "").split(/[,;]|\s+(?:und|and)\s+/i)) {
      const got = understand(piece, products);
      if (got === null) unknown.push(piece.trim()); else changes.push(...got);
    }
    return { text: line, customer: hit, ambiguous, changes, unknown: unknown.filter(Boolean) };
  });
}
