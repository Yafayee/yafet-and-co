import { describe, expect, it } from "vitest";
import { customer, db } from "./helpers";

describe("opt-out line under offers", () => {
  it("adds sender details and the opt-out line to offers and the birthday gift, not to the plain greeting", async () => {
    const { templateFor } = await import("@/lib/rules");
    const c = customer({ language: "de" });
    const d = db([c]);
    d.settings.senderDetails = "Max Muster · Beispiel GmbH";
    const offer = templateFor(d, "offer", c, "Energy comparison").body;
    expect(offer).toMatch(/\n\n--\nMax Muster · Beispiel GmbH\nSie möchten keine Angebote mehr/);
    expect(templateFor(d, "birthdayGift", c).body).toContain("„Abmelden“");
    expect(templateFor(d, "birthday", c).body).not.toContain("Abmelden");
    const en = customer({ language: "en" });
    expect(templateFor(db([en]), "offer", en, "Car").body).toMatch(/--\nPrefer not to receive offers from me\? Simply reply "Unsubscribe"\.$/);
  });
});

describe("unsubscribe", () => {
  it("stops offers for good until the customer agrees again", async () => {
    const { unsubscribe, resubscribe, planFollowUps } = await import("@/lib/actions");
    const { suggestions, audienceMembers, birthdayKey } = await import("@/lib/rules");
    const c = customer({ kind: "prospect", housing: "rent" });
    const d = db([c]);
    expect(suggestions(d).list.length).toBeGreaterThan(0);
    planFollowUps(d, c, "Car");
    unsubscribe(d, c.id);
    const u = d.customers[0];
    expect(u.optOut).toBeTruthy();
    expect(u.consent.marketing).toBe(false);
    expect(suggestions(d).list).toHaveLength(0);
    expect(audienceMembers(d, "all", ["email"], "marketing")).toHaveLength(0);
    expect(birthdayKey(d, u)).toBe("birthday");
    expect(d.tasks.every((x) => x.done)).toBe(true);
    // Switching the marketing toggle back on alone is not enough while optOut is set.
    u.consent.marketing = true;
    expect(suggestions(d).list).toHaveLength(0);
    resubscribe(d, c.id);
    expect(d.customers[0].optOut).toBeUndefined();
    expect(suggestions(d).list.length).toBeGreaterThan(0);
  });
});

describe("automatic follow-ups", () => {
  it("plans a reminder after 4 days and a call after 8, replaces them, and closes them on a reply", async () => {
    const { recordSent, logEvent, FOLLOW_UP_DAYS } = await import("@/lib/actions");
    const c = customer();
    const d = db([c]);
    recordSent(d, { customer: c, channel: "email", purpose: "marketing", label: "Offer sent", body: "x", product: "Car" });
    const open = () => d.tasks.filter((x) => x.auto === "followup" && !x.done);
    expect(open()).toHaveLength(2);
    expect(open().map((x) => x.kind).sort()).toEqual(["call", "task"]);
    const days = (iso: string) => Math.round((new Date(iso + "T00:00").getTime() - new Date(new Date().toDateString()).getTime()) / 864e5);
    expect(open().map((x) => days(x.due)).sort()).toEqual([FOLLOW_UP_DAYS.remind, FOLLOW_UP_DAYS.call]);
    // A second offer replaces the open follow-ups instead of doubling them.
    recordSent(d, { customer: c, channel: "email", purpose: "marketing", label: "Offer sent", body: "x", product: "Household" });
    expect(open()).toHaveLength(2);
    logEvent(d, { customerId: c.id, kind: "reply", text: "Interested" });
    expect(open()).toHaveLength(0);
  });
  it("skips campaigns, greetings and the switched-off setting", async () => {
    const { recordSent } = await import("@/lib/actions");
    const c = customer();
    const d = db([c]);
    recordSent(d, { customer: c, channel: "email", purpose: "marketing", label: "x", body: "x", product: "Car", campaignId: "k1" });
    recordSent(d, { customer: c, channel: "email", purpose: "birthday", label: "x", body: "x" });
    expect(d.tasks).toHaveLength(0);
    d.settings.autoFollowUps = false;
    recordSent(d, { customer: c, channel: "email", purpose: "marketing", label: "x", body: "x", product: "Car" });
    expect(d.tasks).toHaveLength(0);
  });
});
