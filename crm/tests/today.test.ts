import { describe, expect, it } from "vitest";
import { customer, daysFromNow, db } from "./helpers";
import type { Task } from "@/lib/types";

const task = (customerId: string, over: Partial<Task>): Task => ({ id: Math.random().toString(36).slice(2), customerId, title: "x", due: daysFromNow(0), done: false, kind: "call", ...over });

describe("today list", () => {
  it("puts replies, meetings, overdue and due tasks before offers, and leaves future tasks out", async () => {
    const { todayList } = await import("@/lib/today");
    const { logEvent } = await import("@/lib/actions");
    const a = customer({ kind: "prospect", housing: "rent" }), b = customer({ kind: "prospect", housing: "rent" });
    const d = db([a, b], { tasks: [
      task(a.id, { title: "call late", due: daysFromNow(-2) }),
      task(a.id, { title: "meeting today", kind: "meeting", time: "15:00" }),
      task(b.id, { title: "call today", time: "09:00" }),
      task(b.id, { title: "call next week", due: daysFromNow(5) }),
    ] });
    logEvent(d, { customerId: b.id, kind: "reply", text: "Hallo", handled: false });
    const { items } = todayList(d);
    const kinds = items.map((x) => x.kind === "task" ? x.task.title : x.kind);
    expect(kinds.slice(0, 4)).toEqual(["reply", "meeting today", "call late", "call today"]);
    expect(kinds).not.toContain("call next week");
    expect(items.slice(4).every((x) => x.kind === "offer")).toBe(true);
  });
  it("shows at most the daily number, and offers sent today use up places", async () => {
    const { todayList } = await import("@/lib/today");
    const { recordSent } = await import("@/lib/actions");
    const many = Array.from({ length: 30 }, () => customer({ kind: "prospect", housing: "rent" }));
    const d = db(many);
    expect(todayList(d).items).toHaveLength(15);
    d.settings.todayMax = 5;
    expect(todayList(d).items).toHaveLength(5);
    for (const c of many.slice(0, 3)) recordSent(d, { customer: c, channel: "email", purpose: "marketing", label: "x", body: "x", product: "Liability" });
    // 3 offers sent: 6 follow-ups are not due yet, so only 2 places are left for new offers.
    const after = todayList(d);
    expect(after.items).toHaveLength(2);
    expect(after.doneToday).toBe(3);
  });
  it("keeps all must-do items countable when there are more than fit", async () => {
    const { todayList } = await import("@/lib/today");
    const c = customer();
    const d = db([c], { tasks: Array.from({ length: 20 }, (_, i) => task(c.id, { title: `t${i}` })) });
    const r = todayList(d);
    expect(r.items).toHaveLength(15);
    expect(r.more).toBe(5);
    expect(r.items.every((x) => x.kind === "task")).toBe(true);
  });
  it("lists pilot customers first among the offers", async () => {
    const { todayList } = await import("@/lib/today");
    const plain = Array.from({ length: 20 }, () => customer({ kind: "prospect", housing: "rent" }));
    const pilot = customer({ kind: "prospect", housing: "rent", pilot: { group: 1, stage: "selected", added: daysFromNow(0) } });
    const d = db([...plain, pilot]);
    expect(todayList(d).items[0].customer.id).toBe(pilot.id);
  });
  it("counts tasks ticked off today as done", async () => {
    const { todayList } = await import("@/lib/today");
    const c = customer();
    const d = db([c], { tasks: [task(c.id, { kind: "meeting", done: true, doneDate: daysFromNow(0) }), task(c.id, { done: true, doneDate: daysFromNow(-1) })] });
    expect(todayList(d).doneToday).toBe(1);
  });
});
