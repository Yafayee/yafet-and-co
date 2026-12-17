import { describe, expect, it } from "vitest";
import { customer, db } from "./helpers";

const monday = new Date(2026, 11, 14, 9); // Monday 14 Dec 2026

describe("call outcomes", () => {
  it("reached closes the call and the automatic follow-ups", async () => {
    const { callOutcome, planFollowUps } = await import("@/lib/actions");
    const c = customer(); const d = db([c]);
    planFollowUps(d, c, "Car");
    const call = d.tasks.find((x) => x.kind === "call")!;
    callOutcome(d, call.id, "reached");
    expect(d.tasks.every((x) => x.done)).toBe(true);
    expect(d.events.at(-1)).toMatchObject({ kind: "call", outcome: "reached" });
  });
  it("not reached keeps the follow-ups open and tries again on a weekday, at most 3 times", async () => {
    const { callOutcome, planFollowUps, CALL_TRIES } = await import("@/lib/actions");
    const c = customer(); const d = db([c]);
    planFollowUps(d, c, "Car");
    const thursday = new Date(2026, 11, 17, 9);
    let call = d.tasks.find((x) => x.kind === "call" && !x.done)!;
    callOutcome(d, call.id, "noanswer", undefined, thursday);
    expect(d.tasks.find((x) => x.kind === "task" && x.auto)!.done).toBe(false); // the reminder stays open
    call = d.tasks.find((x) => x.kind === "call" && !x.done)!;
    expect(call).toMatchObject({ tries: 1, due: "2026-12-21", auto: "followup" }); // Saturday moves to Monday
    for (let i = 1; i < CALL_TRIES; i++) { call = d.tasks.find((x) => x.kind === "call" && !x.done)!; callOutcome(d, call.id, "noanswer", undefined, monday); }
    expect(d.tasks.filter((x) => x.kind === "call" && !x.done)).toHaveLength(0);
    expect(d.tasks.at(-1)!.title).toMatch(/Not reached 3 times/);
  });
  it("call back plans a new call on the chosen day", async () => {
    const { callOutcome } = await import("@/lib/actions");
    const c = customer(); const d = db([c], { tasks: [{ id: "t1", customerId: c.id, title: "Call about Car", due: "2026-12-14", done: false, kind: "call" }] });
    callOutcome(d, "t1", "callback", { due: "2026-12-22", time: "15:30" });
    expect(d.tasks.find((x) => !x.done)).toMatchObject({ kind: "call", due: "2026-12-22", time: "15:30", title: "Call about Car" });
  });
  it("a call not reached does not move a pilot customer to replied", async () => {
    const { logEvent } = await import("@/lib/actions");
    const { detectedStage } = await import("@/lib/pilot");
    const c = customer({ pilot: { group: 1, stage: "selected", added: "2020-01-01", addedTs: 1 } }); const d = db([c]);
    logEvent(d, { customerId: c.id, kind: "call", outcome: "noanswer", text: "x" });
    expect(detectedStage(d, c)).toBe("selected");
    logEvent(d, { customerId: c.id, kind: "call", outcome: "reached", text: "x" });
    expect(detectedStage(d, c)).toBe("replied");
  });
});

describe("reply outcomes", () => {
  const setup = async () => {
    const { recordSent, logEvent } = await import("@/lib/actions");
    const c = customer({ pilot: { group: 1, stage: "contacted", added: "2020-01-01", addedTs: 1 } }); const d = db([c]);
    recordSent(d, { customer: c, channel: "email", purpose: "marketing", label: "x", body: "x", product: "Accident" });
    logEvent(d, { customerId: c.id, kind: "reply", text: "Ok", handled: false });
    return { c, d, id: d.events.at(-1)!.id };
  };
  it("interested plans a call to propose two times for the offered product", async () => {
    const { replyOutcome } = await import("@/lib/actions");
    const { d, id } = await setup();
    replyOutcome(d, id, "interested", undefined, monday);
    const open = d.tasks.filter((x) => !x.done);
    expect(open).toHaveLength(1);
    expect(open[0]).toMatchObject({ kind: "call", due: "2026-12-15" });
    expect(open[0].title).toContain("Accident");
    expect(d.events.find((e) => e.id === id)).toMatchObject({ handled: true, outcome: "interested" });
  });
  it("appointment plans the meeting and counts in the pilot", async () => {
    const { replyOutcome } = await import("@/lib/actions");
    const { pilotStage } = await import("@/lib/pilot");
    const { c, d, id } = await setup();
    replyOutcome(d, id, "appointment", { due: "2026-12-23", time: "14:00" });
    expect(d.tasks.find((x) => x.kind === "meeting")).toMatchObject({ due: "2026-12-23", time: "14:00" });
    expect(pilotStage(d, d.customers.find((x) => x.id === c.id)!)).toBe("appointment");
  });
  it("not interested stops suggesting the product and marks the pilot customer", async () => {
    const { replyOutcome } = await import("@/lib/actions");
    const { c, d, id } = await setup();
    replyOutcome(d, id, "declined");
    expect(d.opp[`${c.id}|Accident`].status).toBe("dismissed");
    expect(d.customers[0].pilot!.stage).toBe("lost");
    expect(d.tasks.filter((x) => !x.done)).toHaveLength(0);
  });
  it("uses the offer the reply answered, not one sent afterwards", async () => {
    const { replyOutcome, recordSent } = await import("@/lib/actions");
    const { c, d, id } = await setup();
    const reply = d.events.find((e) => e.id === id)!;
    d.events.find((e) => e.product === "Accident")!.ts = reply.ts - 2000; // offer, then reply, then a newer offer
    recordSent(d, { customer: c, channel: "email", purpose: "marketing", label: "x", body: "x", product: "Household" });
    d.events.at(-1)!.ts = reply.ts + 1000;
    replyOutcome(d, id, "declined");
    expect(d.opp[`${c.id}|Accident`].status).toBe("dismissed");
    expect(d.opp[`${c.id}|Household`]?.status).not.toBe("dismissed");
  });
});
