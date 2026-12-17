import { birthdaysDue, suggestions, type Suggestion } from "./rules";
import { toIso } from "./dates";
import type { CrmEvent, Customer, DB, Task } from "./types";

export const TODAY_MAX = 15;

export type TodayItem =
  | { kind: "reply"; id: string; customer: Customer; event: CrmEvent }
  | { kind: "task"; id: string; customer: Customer; task: Task }
  | { kind: "birthday"; id: string; customer: Customer }
  | { kind: "offer"; id: string; customer: Customer; suggestion: Suggestion };

const CONF = { high: 0, medium: 1, low: 2 } as const;

/**
 * The short list for today, most important first: replies, today's meetings, overdue and due calls and tasks,
 * birthday greetings, then the best offers. At most `max` things; offers already sent today use up places,
 * so the list does not keep refilling with new offers once the day is full.
 */
export function todayList(db: DB, now = new Date(), max = db.settings.todayMax ?? TODAY_MAX): { items: TodayItem[]; more: number; doneToday: number } {
  const today = toIso(now);
  const byId = new Map(db.customers.map((c) => [c.id, c]));
  const must: TodayItem[] = [];
  for (const e of db.events.filter((x) => x.kind === "reply" && !x.handled).sort((a, b) => a.ts - b.ts)) {
    const c = byId.get(e.customerId); if (c) must.push({ kind: "reply", id: `r-${e.id}`, customer: c, event: e });
  }
  const due = db.tasks.filter((x) => !x.done && x.due <= today && byId.has(x.customerId));
  // Meetings today first (they are fixed), then calls and tasks: overdue first, then by time.
  const rank = (x: Task) => (x.kind === "meeting" && x.due === today ? 0 : 1);
  due.sort((a, b) => rank(a) - rank(b) || a.due.localeCompare(b.due) || (a.time ?? "99").localeCompare(b.time ?? "99"));
  for (const x of due) must.push({ kind: "task", id: `t-${x.id}`, customer: byId.get(x.customerId)!, task: x });
  for (const c of birthdaysDue(db)) must.push({ kind: "birthday", id: `b-${c.id}`, customer: c });

  const sentToday = db.events.filter((e) => e.kind === "sent" && e.purpose === "marketing" && e.date === today).length;
  // Recorded sends, calls and meetings, plus tasks ticked off by hand today.
  const doneToday = db.events.filter((e) => e.date === today && (e.kind === "sent" || e.kind === "call" || e.kind === "meeting")).length
    + db.tasks.filter((x) => x.done && x.doneDate === today).length;
  const room = Math.max(0, max - must.length - sentToday);
  // Pilot customers first, then the strongest fit.
  const offers = suggestions(db).list
    .sort((a, b) => Number(!a.customer.pilot) - Number(!b.customer.pilot) || CONF[a.opportunity.confidence] - CONF[b.opportunity.confidence])
    .map((s): TodayItem => ({ kind: "offer", id: `o-${s.id}`, customer: s.customer, suggestion: s }));
  const all = [...must, ...offers.slice(0, room)];
  const items = all.slice(0, max);
  return { items, more: must.length - Math.min(must.length, max), doneToday };
}
