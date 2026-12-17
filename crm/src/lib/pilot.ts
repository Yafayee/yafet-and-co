import { todayIso } from "./dates";
import type { Customer, DB } from "./types";

/** Steps a pilot customer goes through, in order. "lost" ends the pilot without a sale. */
export const PILOT_STAGES = ["selected", "contacted", "replied", "appointment", "offer", "won", "lost"] as const;
export type PilotStage = (typeof PILOT_STAGES)[number];

export const STAGE_LABEL: Record<PilotStage, string> = {
  selected: "Selected",
  contacted: "Contacted",
  replied: "Replied",
  appointment: "Appointment",
  offer: "Offer made",
  won: "Won",
  lost: "Not interested",
};

/** Suggested size of one pilot group: start small and add more step by step. */
export const GROUP_SIZE = 5;

const order = (s: PilotStage) => PILOT_STAGES.indexOf(s);

/** The furthest step the records show since the customer joined the pilot. */
export function detectedStage(db: DB, c: Customer): PilotStage {
  const p = c.pilot;
  if (!p) return "selected";
  const since = p.added;
  let stage: PilotStage = "selected";
  const reach = (s: PilotStage) => { if (order(s) > order(stage)) stage = s; };
  // Events carry a time: anything recorded before joining (also earlier the same day) does not count.
  const before = (e: { date: string; ts: number }) => (p.addedTs ? e.ts < p.addedTs : e.date < since);
  for (const e of db.events) {
    if (e.customerId !== c.id || before(e)) continue;
    if (e.kind === "sent") reach("contacted");
    else if (e.kind === "reply" || (e.kind === "call" && e.outcome !== "noanswer")) reach("replied");
    else if (e.kind === "meeting") reach("appointment");
  }
  if (db.tasks.some((t) => t.customerId === c.id && t.kind === "meeting" && t.due >= since)) reach("appointment");
  for (const [key, o] of Object.entries(db.opp)) {
    if (o.status === "won" && key.startsWith(`${c.id}|`) && o.date >= since) reach("won");
  }
  return stage;
}

/** The step shown: what was set by hand or what the records show, whichever is further. "Not interested" set by hand wins. */
export function pilotStage(db: DB, c: Customer): PilotStage {
  const set = c.pilot?.stage ?? "selected";
  if (set === "lost") return "lost";
  const found = detectedStage(db, c);
  return order(found) > order(set) ? found : set;
}

export const inPilot = (db: DB) => db.customers.filter((c) => c.pilot);

export function groups(db: DB): number[] {
  return [...new Set(inPilot(db).map((c) => c.pilot!.group))].sort((a, b) => a - b);
}

export interface PilotStats { total: number; reached: Record<PilotStage, number>; open: number }

/** How many customers reached each step (a customer at "appointment" also counts as contacted and replied). */
export function pilotStats(db: DB, group?: number): PilotStats {
  const list = inPilot(db).filter((c) => group === undefined || c.pilot!.group === group);
  const reached = Object.fromEntries(PILOT_STAGES.map((s) => [s, 0])) as Record<PilotStage, number>;
  let open = 0;
  for (const c of list) {
    const s = pilotStage(db, c);
    // Declining later does not undo the steps the records show were reached before.
    if (s === "lost") {
      reached.lost++;
      const got = detectedStage(db, c);
      for (const x of PILOT_STAGES) if (x !== "lost" && x !== "won" && order(x) <= order(got)) reached[x]++;
      continue;
    }
    if (s !== "won") open++;
    for (const x of PILOT_STAGES) if (x !== "lost" && order(x) <= order(s)) reached[x]++;
  }
  return { total: list.length, reached, open };
}

/** Adds customers to a pilot group. Customers already in the pilot stay where they are. */
export function addToPilot(d: DB, ids: string[], group: number) {
  for (const c of d.customers) if (ids.includes(c.id) && !c.pilot) c.pilot = { group, stage: "selected", added: todayIso(), addedTs: Date.now() };
}

export function setPilotStage(d: DB, id: string, stage: PilotStage) {
  const c = d.customers.find((x) => x.id === id);
  if (c?.pilot) c.pilot = { ...c.pilot, stage, updated: todayIso() };
}

export function removeFromPilot(d: DB, id: string) {
  const c = d.customers.find((x) => x.id === id);
  if (c) delete c.pilot;
}
