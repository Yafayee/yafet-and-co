import { describe, expect, it } from "vitest";
import { setOpp } from "@/lib/actions";
import { todayIso } from "@/lib/dates";
import { addToPilot, detectedStage, groups, pilotStage, pilotStats, removeFromPilot, setPilotStage } from "@/lib/pilot";
import { customer, db } from "./helpers";

const ev = (customerId: string, kind: "sent" | "reply" | "call" | "meeting", date = todayIso(), ts = Date.now() + 1) => ({ id: `${kind}${date}${ts}`, customerId, date, ts, kind, text: kind });

describe("pilot", () => {
  it("adds customers to a group once and keeps the group", () => {
    const a = customer(), b = customer();
    const d = db([a, b]);
    addToPilot(d, [a.id], 1);
    addToPilot(d, [a.id, b.id], 2);
    expect(d.customers.map((c) => c.pilot?.group)).toEqual([1, 2]);
    expect(groups(d)).toEqual([1, 2]);
    removeFromPilot(d, a.id);
    expect(d.customers[0].pilot).toBeUndefined();
  });

  it("moves forward from the records made since joining", () => {
    const a = customer();
    const d = db([a]);
    addToPilot(d, [a.id], 1);
    d.events.push(ev(a.id, "reply", "2000-01-01", 0)); // before the pilot: does not count
    d.events.push(ev(a.id, "meeting", todayIso(), d.customers[0].pilot!.addedTs! - 1)); // earlier the same day: does not count
    expect(pilotStage(d, d.customers[0])).toBe("selected");
    d.events.push(ev(a.id, "sent"));
    expect(detectedStage(d, d.customers[0])).toBe("contacted");
    d.events.push(ev(a.id, "call"));
    expect(pilotStage(d, d.customers[0])).toBe("replied");
    d.tasks.push({ id: "t", customerId: a.id, title: "Termin", due: todayIso(), done: false, kind: "meeting" });
    expect(pilotStage(d, d.customers[0])).toBe("appointment");
    setOpp(d, a.id, "Accident", "won");
    expect(pilotStage(d, d.customers[0])).toBe("won");
  });

  it("keeps a step set by hand when it is further, and 'not interested' always", () => {
    const a = customer();
    const d = db([a]);
    addToPilot(d, [a.id], 1);
    d.events.push(ev(a.id, "sent"));
    setPilotStage(d, a.id, "offer");
    expect(pilotStage(d, d.customers[0])).toBe("offer");
    setPilotStage(d, a.id, "lost");
    d.events.push(ev(a.id, "meeting"));
    expect(pilotStage(d, d.customers[0])).toBe("lost");
  });

  it("counts how many reached each step, per group", () => {
    const [a, b, c] = [customer(), customer(), customer()];
    const d = db([a, b, c]);
    addToPilot(d, [a.id, b.id], 1);
    addToPilot(d, [c.id], 2);
    d.events.push(ev(a.id, "reply"));
    setPilotStage(d, b.id, "lost");
    const one = pilotStats(d, 1);
    expect(one.total).toBe(2);
    expect(one.reached).toMatchObject({ selected: 2, contacted: 1, replied: 1, appointment: 0, lost: 1, won: 0 });
    d.events.push(ev(b.id, "call")); // b talked to us before declining: still counts as replied
    expect(pilotStats(d, 1).reached).toMatchObject({ selected: 2, contacted: 2, replied: 2, lost: 1 });
    expect(one.open).toBe(1);
    expect(pilotStats(d).total).toBe(3);
    expect(pilotStats(d, 2).reached.selected).toBe(1);
  });
});
