import { todayIso } from "./dates";
import { parseDate, parseEmployment, parseIncome, parseMarital, parsePhone, parseProducts } from "./importer";
import { uid } from "./send";
import { INCOME_LABEL, PRODUCTS, type Consent, type Customer, type Product } from "./types";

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
/** Any wording that takes consent away. When in doubt consent is withdrawn, never granted. */
const WITHDRAWN = /\b(kein|keine|keinen|nicht|ohne|no|not|without|stop|stopp)\b|widerruf|widerrief|withdr|revok|entzog|entzieh|zuruckgezog|zuruckzieh|abgelehn|ablehn|declin|refus|verweiger|opt.?out|abgemeld|abmeld|unsubscrib/;
const GRANTED = /einwillig|zustimm|zugestimm|consent|agreed|agrees|erlaub|opt.?in/;
const CHANNELS: [RegExp, keyof Consent, string][] = [
  [/e-?mail/, "email", "Email"], [/whats\s?app/, "whatsapp", "WhatsApp"], [/\bsms\b/, "sms", "SMS"],
  [/werbung|angebot|offers?|marketing|newsletter/, "marketing", "Product offers"],
];
const MARITAL = { single: "Single", partner: "Lives with a partner", married: "Married" } as const;
const WORK = { employed: "Employed", self: "Self-employed", student: "Student or apprentice", retired: "Retired" } as const;

const TITLES = /^(herr|frau|hr|fr|mr|mrs|ms|dr|mag|ing|di|prof)\.?$/i;
/** Words that start a fact but mean nothing alone ("Tel 0660 …", "Einwilligung WhatsApp"): never a name. */
const FACT_START = /^(tel|telefon|phone|handy|mobil|geb|geboren|born|geburtsdatum|notiz|note|bemerkung|beruf|occupation|job|einwilligung|zustimmung|consent|kein|keine|keinen|ohne|nicht|interessent|prospect|kunde|kundin|customer|werbung|newsletter|e-?mail|whats-?app|sms|hat|ist|has|is)$/;
/**
 * Whether a capitalised word right before (or after) the matched name looks like
 * another name: not a title such as "Herr", and not a fact the quick update understands.
 */
function otherName(line: string, name: string, byLast: boolean): boolean {
  const words = line.split(/\s+/).filter(Boolean);
  const bare = (w: string) => w.replace(/^[^\p{L}\d]+|[^\p{L}\d]+$/gu, "");
  const target = norm(name.trim()).split(/\s+/);
  const at = words.findIndex((_, i) => target.every((t, j) => norm(bare(words[i + j] ?? "")) === t));
  if (at < 0) return false;
  const nameLike = (w: string | undefined) => {
    const x = bare(w ?? "");
    return Boolean(x) && /^\p{Lu}/u.test(x) && !TITLES.test(x) && !FACT_START.test(norm(x)) && understand(x, PRODUCTS) === null;
  };
  const after = words[at + target.length - 1];
  // "Peter Huber": a name before the surname. "Anna Schmidt": a name after the first name.
  // "Huber, Peter": a name after the surname and a comma.
  if (byLast) return nameLike(words[at - 1]) || (/,$/.test(after) && nameLike(words[at + target.length]));
  return nameLike(words[at + target.length]) && !/[,:]$/.test(after);
}

/** Finds the customer a line is about: by customer number, or by first and last name in either order. */
function findCustomer(line: string, customers: Customer[]): { hit: Customer | null; ambiguous: Customer[]; rest: string } {
  const n = norm(line);
  const strip = (words: string[]) => { let r = line; for (const w of words) if (w) r = r.replace(new RegExp(w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i"), " "); return r; };
  // A customer number counts only as a complete number, never as part of a longer one.
  const whole = (v: string) => new RegExp(`(^|[^a-z0-9])${norm(v).replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}([^a-z0-9]|$)`).test(n);
  const byNo = customers.filter((c) => c.customerNo && whole(c.customerNo));
  const has = (w: string) => w.trim().length > 1 && new RegExp(`(^|[^a-z0-9])${norm(w.trim()).replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}([^a-z0-9]|$)`).test(n);
  const both = customers.filter((c) => has(c.firstName) && has(c.lastName));
  if (byNo.length > 1) return { hit: null, ambiguous: byNo, rest: line };
  if (byNo.length === 1) {
    // A number and a full name that point to different people: do not choose.
    const other = both.filter((c) => c.id !== byNo[0].id);
    if (other.length && !both.includes(byNo[0])) return { hit: null, ambiguous: [byNo[0], ...other], rest: line };
    return { hit: byNo[0], ambiguous: [], rest: strip([byNo[0].customerNo!, byNo[0].firstName, byNo[0].lastName]) };
  }
  if (both.length === 1) return { hit: both[0], ambiguous: [], rest: strip([both[0].firstName, both[0].lastName]) };
  if (both.length > 1) return { hit: null, ambiguous: both, rest: line };
  const one = customers.filter((c) => has(c.lastName) || has(c.firstName));
  if (one.length === 1) {
    const c = one[0], byLast = has(c.lastName), name = byLast ? c.lastName : c.firstName;
    // One name alone is enough only when no other name stands beside it: "Peter Huber" is not Anna Huber,
    // and "Anna Schmidt" is not Anna Huber.
    if (otherName(line, name, byLast)) return { hit: null, ambiguous: [], rest: line };
    return { hit: c, ambiguous: [], rest: strip([name]) };
  }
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
  const channels = CHANNELS.filter(([re]) => re.test(s));
  if (channels.length && !/versicher|insurance/.test(s)) {
    const off = WITHDRAWN.test(s), on = GRANTED.test(s);
    // Only a clear statement changes consent; a bare channel name does nothing.
    if (!off && !on) return null;
    return channels.map(([, key, name]) => ({ label: `${name}: ${off ? "not agreed" : "agreed"}`, consent: { key, on: !off }, apply: (c) => { c.consent[key] = !off; c.consentUpdated = todayIso(); c.consentSource = "Changed by hand"; } }));
  }
  if (GRANTED.test(s) || /widerruf|withdr|revok/.test(s)) return null; // consent wording without a channel

  // Family
  const savings = /kindervorsorge|child savings/.test(s);
  if (/kinderlos|childless/.test(s) || (neg && /kind|child/.test(s) && !savings)) return [{ label: "Children: no", apply: (c) => { c.children = "no"; c.kids = []; } }];
  if (/kind|child|sohn|tochter|son\b|daughter/.test(s) && !savings) {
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
  if (/\b(auto|car|pkw|fahrzeug)\b/.test(s) && !/versicher|insurance|haftpflicht|liabil|kasko/.test(s)) return [{ label: `Owns a car: ${neg ? "no" : "yes"}`, apply: (c) => { c.ownsCar = neg ? "no" : "yes"; } }];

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
    let carry = "";
    // An email address or a date contains dots, so only commas, semicolons and "und/and" separate facts.
    // "2019 und 2022" stays together as one list of years.
    const joined = rest.replace(/(\b(?:19|20)\d{2})\s+(?:und|and)\s+(?=(?:19|20)\d{2}\b)/gi, "$1 ");
    for (const piece of joined.replace(/^[\s:,-]+/, "").split(/[,;]|\s+(?:und|and)\s+/i)) {
      let got = understand(piece, products);
      // "Einwilligung E-Mail und SMS": a channel named right after a consent statement belongs to it.
      if (got === null && carry && CHANNELS.some(([re]) => re.test(norm(piece)))) got = understand(`${carry} ${piece}`, products);
      carry = got?.length && got.every((g) => g.consent) ? (got[0].consent!.on ? "Einwilligung" : "keine Einwilligung") : "";
      if (got === null) unknown.push(piece.trim()); else changes.push(...got);
    }
    return { text: line, customer: hit, ambiguous, changes, unknown: unknown.filter(Boolean) };
  });
}
