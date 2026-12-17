import { addDays, toIso, todayIso } from "./dates";
import { t } from "./i18n";
import { fullName, oppKey } from "./rules";
import { uid } from "./send";
import { SERVICES, type CallOutcome, type Channel, type CrmEvent, type Customer, type DB, type OppStatus, type Product, type Purpose, type ReplyOutcome } from "./types";

/** Helpers that change a draft copy of the database. Use inside `update(...)`. */

export function logEvent(d: DB, e: Omit<CrmEvent, "id" | "date" | "ts">) {
  d.events.push({ id: uid(), date: todayIso(), ts: Date.now(), ...e });
  // A reply, call or meeting means the customer answered: the automatic follow-ups are no longer needed.
  if (e.kind === "reply" || (e.kind === "call" && e.outcome !== "noanswer") || e.kind === "meeting") closeFollowUps(d, e.customerId);
}

/** Marks the open automatic follow-ups of a customer as done. */
export function closeFollowUps(d: DB, customerId: string) {
  for (const x of d.tasks) if (x.auto === "followup" && x.customerId === customerId && !x.done) x.done = true;
}

export const FOLLOW_UP_DAYS = { remind: 4, call: 8 };

/** After a single offer: a reminder after 4 days and a call task after 8 days, replacing older open ones. */
export function planFollowUps(d: DB, c: Customer, product?: Product, now = new Date()) {
  d.tasks = d.tasks.filter((x) => !(x.auto === "followup" && x.customerId === c.id && !x.done));
  const what = product ? t(product) : t("offer");
  d.tasks.push(
    { id: uid(), customerId: c.id, title: t("No reply yet: {what}. Send a short reminder.", { what }), due: toIso(addDays(now, FOLLOW_UP_DAYS.remind)), done: false, kind: "task", auto: "followup" },
    { id: uid(), customerId: c.id, title: t("Still no reply: call about {what}.", { what }), due: toIso(addDays(now, FOLLOW_UP_DAYS.call)), done: false, kind: "call", time: "10:00", auto: "followup" },
  );
}

/** The customer asked for no more offers: switched off for good (Art. 21 DSGVO) until they agree again. */
export function unsubscribe(d: DB, id: string) {
  const c = d.customers.find((x) => x.id === id);
  if (!c) return;
  c.consent.marketing = false; c.optOut = todayIso(); c.consentUpdated = todayIso(); c.consentSource = "Customer unsubscribed";
  closeFollowUps(d, id);
  logEvent(d, { customerId: id, kind: "system", text: "Unsubscribed from offers. No more offers will be suggested." });
}

/** The customer agreed to offers again after unsubscribing. */
export function resubscribe(d: DB, id: string) {
  const c = d.customers.find((x) => x.id === id);
  if (!c) return;
  delete c.optOut; c.consent.marketing = true; c.consentUpdated = todayIso(); c.consentSource = "New consent after unsubscribing";
  logEvent(d, { customerId: id, kind: "system", text: "Agreed to offers again." });
}

export function recordSent(d: DB, o: { customer: Customer; channel: Channel; purpose: Purpose; label: string; body: string; product?: Product; campaignId?: string }) {
  logEvent(d, { customerId: o.customer.id, kind: "sent", channel: o.channel, purpose: o.purpose, product: o.product, campaignId: o.campaignId, text: o.label, body: o.body });
  if (o.campaignId) {
    const k = d.campaigns.find((x) => x.id === o.campaignId);
    if (k && !k.sentTo.includes(o.customer.id)) k.sentTo.push(o.customer.id);
  }
  if (o.purpose === "marketing" && o.product) {
    const key = oppKey(o.customer.id, o.product);
    if (!d.opp[key]) d.opp[key] = { status: "contacted", date: todayIso() };
  }
  // Single offers (not mass campaigns) get automatic follow-ups.
  if (o.purpose === "marketing" && !o.campaignId && d.settings.autoFollowUps !== false) planFollowUps(d, o.customer, o.product);
}

export function setOpp(d: DB, customerId: string, product: Product, status: OppStatus) {
  const key = oppKey(customerId, product);
  if (status === "open") { delete d.opp[key]; return; }
  d.opp[key] = { status, date: todayIso() };
  // A service (consultation, comparison, advice) is not a policy: winning it only records the outcome.
  if (status === "won" && !SERVICES.includes(product)) {
    const c = d.customers.find((x) => x.id === customerId);
    if (c && !c.policies.some((p) => p.product === product)) {
      c.policies.push({ id: uid(), product, number: "", since: todayIso(), premium: 0 });
      logEvent(d, { customerId, kind: "system", text: `${product} policy added (opportunity won).`, product });
    }
  }
}

export function deleteCustomer(d: DB, id: string) {
  d.customers = d.customers.filter((c) => c.id !== id);
  d.events = d.events.filter((e) => e.customerId !== id);
  d.tasks = d.tasks.filter((t) => t.customerId !== id);
  for (const k of Object.keys(d.opp)) if (k.startsWith(`${id}|`)) delete d.opp[k];
  for (const k of d.campaigns) k.sentTo = k.sentTo.filter((x) => x !== id);
  // The undo copy of the last import must not keep a deleted person's data.
  if (d.lastImport) {
    d.lastImport.before = d.lastImport.before.filter((c) => c.id !== id);
    d.lastImport.created = d.lastImport.created.filter((x) => x !== id);
  }
}

export const auditName = (c: Customer) => `${fullName(c)} (${c.id})`;

export const CALL_TRIES = 3;

/** Next working day at least `n` days ahead (calls are not planned on weekends). */
export function workday(from: Date, n: number): string {
  const x = addDays(from, n);
  while (x.getDay() === 0 || x.getDay() === 6) x.setDate(x.getDate() + 1);
  return toIso(x);
}

/** One click after a call: reached, not reached (try again, at most 3 times), or call back on a chosen day. */
export function callOutcome(d: DB, taskId: string, outcome: CallOutcome, callback?: { due: string; time?: string }, now = new Date()) {
  const task = d.tasks.find((x) => x.id === taskId);
  if (!task) return;
  task.done = true;
  logEvent(d, { customerId: task.customerId, kind: "call", outcome, text: task.title });
  if (outcome === "noanswer") {
    const tries = (task.tries ?? 0) + 1;
    if (tries < CALL_TRIES) d.tasks.push({ id: uid(), customerId: task.customerId, title: task.title, due: workday(now, 2), time: task.time, done: false, kind: "call", tries, ...(task.auto ? { auto: task.auto } : {}) });
    else d.tasks.push({ id: uid(), customerId: task.customerId, title: t("Not reached {n} times. Send a short message instead: {what}", { n: tries, what: task.title }), due: toIso(now), done: false, kind: "task", ...(task.auto ? { auto: task.auto } : {}) });
  }
  if (outcome === "callback" && callback?.due) d.tasks.push({ id: uid(), customerId: task.customerId, title: task.title, due: callback.due, time: callback.time || undefined, done: false, kind: "call" });
}

/** The product of the latest single offer sent to this customer before `beforeTs` (a reply answers an earlier offer), if any. */
export function lastOffer(d: DB, customerId: string, beforeTs = Infinity): Product | undefined {
  let best: { ts: number; p: Product } | undefined;
  for (const e of d.events) if (e.customerId === customerId && e.kind === "sent" && e.purpose === "marketing" && e.product && e.ts <= beforeTs && (!best || e.ts > best.ts)) best = { ts: e.ts, p: e.product };
  return best?.p;
}

/** One click on a reply: interested (call to propose two times), appointment (planned meeting), or not interested. */
export function replyOutcome(d: DB, eventId: string, outcome: ReplyOutcome, meeting?: { due: string; time?: string }, now = new Date()) {
  const e = d.events.find((x) => x.id === eventId);
  if (!e) return;
  e.handled = true; e.outcome = outcome;
  const product = e.interest ?? lastOffer(d, e.customerId, e.ts);
  const what = product ? t(product) : t("offer");
  if (outcome === "interested") d.tasks.push({ id: uid(), customerId: e.customerId, title: t("Call and propose two appointment times: {what}", { what }), due: workday(now, 1), time: "10:00", done: false, kind: "call" });
  if (outcome === "appointment") d.tasks.push({ id: uid(), customerId: e.customerId, title: t("Appointment: {what}", { what }), due: meeting?.due || workday(now, 1), time: meeting?.time || undefined, done: false, kind: "meeting" });
  if (outcome === "declined") {
    if (product) d.opp[oppKey(e.customerId, product)] = { status: "dismissed", date: todayIso() };
    const c = d.customers.find((x) => x.id === e.customerId);
    if (c?.pilot) { c.pilot.stage = "lost"; c.pilot.updated = todayIso(); }
  }
}
