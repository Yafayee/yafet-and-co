import { describe, expect, it } from "vitest";
import { parseQuick } from "@/lib/quick";
import { PRODUCTS } from "@/lib/types";
import { customer, policy } from "./helpers";

const people = () => [
  customer({ firstName: "Anna", lastName: "Muster", customerNo: "0411001" }),
  customer({ firstName: "Paul", lastName: "Muster" }),
  customer({ firstName: "Elisabeth Getachew", lastName: "Beispiel" }),
  customer({ firstName: "Jörg", lastName: "Müller", policies: [policy("Car")] }),
];
const run = (text: string, cs = people()) => {
  const lines = parseQuick(text, cs, PRODUCTS);
  for (const l of lines) if (l.customer) for (const ch of l.changes) ch.apply(l.customer);
  return { lines, cs };
};
const labels = (text: string) => run(text).lines[0].changes.map((c) => c.label);

describe("quick update in plain words", () => {
  it("finds the customer by name in either order, by one name, or by customer number", () => {
    expect(run("Anna Muster verheiratet").lines[0].customer?.firstName).toBe("Anna");
    expect(run("Muster, Anna: verheiratet").lines[0].customer?.firstName).toBe("Anna");
    expect(run("0411001 verheiratet").lines[0].customer?.firstName).toBe("Anna");
    expect(run("Beispiel ledig").lines[0].customer?.lastName).toBe("Beispiel");
    expect(run("jorg muller ledig").lines[0].customer?.lastName).toBe("Müller");
  });
  it("does not guess when a name fits several customers or nobody", () => {
    const amb = run("Muster verheiratet").lines[0];
    expect(amb.customer).toBeNull(); expect(amb.ambiguous).toHaveLength(2);
    expect(run("Unbekannt Person ledig").lines[0].customer).toBeNull();
  });
  it("understands family, home, car, work and products in German", () => {
    const { cs, lines } = run("Anna Muster ist verheiratet, 2 Kinder, Haushalt und Kfz, wohnt zur Miete, hat ein Auto, angestellt");
    expect(lines[0].unknown).toEqual([]);
    expect(cs[0]).toMatchObject({ marital: "married", children: "yes", housing: "rent", ownsCar: "yes", employment: "employed" });
    expect(cs[0].policies.map((p) => p.product)).toEqual(["Household", "Car"]);
  });
  it("understands English and children's birth years", () => {
    const { cs } = run("Paul Muster single, no children, owns a house with a mortgage, self-employed, Life insurance");
    expect(cs[1]).toMatchObject({ marital: "single", children: "no", housing: "mortgage", employment: "self" });
    expect(cs[1].policies.map((p) => p.product)).toEqual(["Life"]);
    expect(run("Anna Muster Kinder 2019 und 2022").cs[0].kids).toEqual([2019, 2022]);
  });
  it("keeps 'Kfz' as a product and 'kein Auto' as a fact", () => {
    expect(labels("Anna Muster Kfz")).toEqual(["Has product: Car"]);
    expect(labels("Anna Muster kein Auto")).toEqual(["Owns a car: no"]);
    expect(labels("Anna Muster Eigentum ohne Kredit")).toEqual(["Home: Owns, no home loan"]);
  });
  it("sets and withdraws consent only when it is said explicitly", () => {
    const { cs, lines } = run("Paul Muster keine Werbung, Einwilligung WhatsApp");
    expect(lines[0].changes.map((c) => c.consent)).toEqual([{ key: "marketing", on: false }, { key: "whatsapp", on: true }]);
    expect(cs[1].consent).toMatchObject({ marketing: false, whatsapp: true });
  });
  it("reads contact details and notes", () => {
    const { cs } = run("Anna Muster neu@example.com, Tel 0660 7654321, geb 14.03.1988, Notiz: ruft lieber abends an");
    expect(cs[0]).toMatchObject({ email: "neu@example.com", phone: "+436607654321", dob: "1988-03-14" });
    expect(cs[0].notes).toContain("ruft lieber abends an");
  });
  it("removes a product without details, keeps one with details, and does not add one twice", () => {
    expect(run("Anna Muster Kfz, kein Kfz mehr").cs[0].policies).toHaveLength(0);
    // Jörg's car policy has a premium recorded, so it is only removed on the profile itself.
    expect(run("Jörg Müller kein Kfz mehr").cs[3].policies).toHaveLength(1);
    expect(run("Jörg Müller Kfz").cs[3].policies).toHaveLength(1);
  });
  it("reports what it did not understand instead of guessing", () => {
    const l = run("Anna Muster verheiratet, mag Segeln sehr").lines[0];
    expect(l.changes.map((c) => c.label)).toEqual(["Marital status: Married"]);
    expect(l.unknown).toEqual(["mag Segeln sehr"]);
  });
  it("matches a customer number only as a whole number and refuses conflicts", () => {
    const cs = [customer({ firstName: "Eins", lastName: "Kurz", customerNo: "123" }), customer({ firstName: "Zwei", lastName: "Lang", customerNo: "1234" })];
    expect(run("1234 verheiratet", cs).lines[0].customer?.lastName).toBe("Lang");
    expect(run("123 verheiratet", cs).lines[0].customer?.lastName).toBe("Kurz");
    expect(run("12345 verheiratet", cs).lines[0].customer).toBeNull();
    const clash = run("Eins Kurz 1234 verheiratet", cs).lines[0];
    expect(clash.customer).toBeNull(); expect(clash.ambiguous).toHaveLength(2);
  });
  it("never grants consent from a withdrawal, and ignores a bare channel name", () => {
    for (const text of ["Consent WhatsApp revoked", "Einwilligung WhatsApp zurückgezogen", "WhatsApp abgemeldet", "opt-out WhatsApp"]) {
      const cs = people(); cs[0].consent.whatsapp = true;
      const l = run(`Anna Muster ${text}`, cs).lines[0];
      expect(l.changes.map((c) => c.consent), text).toEqual([{ key: "whatsapp", on: false }]);
      expect(cs[0].consent.whatsapp, text).toBe(false);
    }
    const bare = run("Anna Muster WhatsApp").lines[0];
    expect(bare.changes).toEqual([]); expect(bare.unknown).toEqual(["WhatsApp"]);
    expect(run("Anna Muster Einwilligung E-Mail und SMS").cs[0].consent).toMatchObject({ email: true, sms: true });
  });
  it("treats 'keine Kindervorsorge' as a product statement, not as having no children", () => {
    const cs = people(); cs[0].children = "yes"; cs[0].kids = [2019];
    const l = run("Anna Muster keine Kindervorsorge", cs).lines[0];
    expect(l.changes.map((c) => c.label)).toEqual(["Remove product: Child savings"]);
    expect(cs[0]).toMatchObject({ children: "yes", kids: [2019] });
  });
});

describe("quick update does not pick the wrong person", () => {
  it("needs the full name when another name stands beside a known one", () => {
    expect(run("Peter Beispiel verheiratet").lines[0].customer).toBeNull();
    expect(run("Beispiel, Peter: verheiratet").lines[0].customer).toBeNull();
    expect(run("Jörg Schmidt ledig").lines[0].customer).toBeNull();
    expect(run("Herr Beispiel verheiratet").lines[0].customer?.lastName).toBe("Beispiel");
    expect(run("Jörg: ledig").lines[0].customer?.lastName).toBe("Müller");
    expect(run("Beispiel Kfz").lines[0].customer?.lastName).toBe("Beispiel");
    expect(run("Jörg Tel 0660 7654321").lines[0].customer?.lastName).toBe("Müller");
    expect(run("Müller, Einwilligung WhatsApp").lines[0].customer?.lastName).toBe("Müller");
    expect(run("Beispiel Email beispiel@example.com").lines[0].customer?.lastName).toBe("Beispiel");
  });
  it("reads car liability as the car product, not as owning a car", () => {
    expect(labels("Anna Muster hat Kfz-Haftpflicht")).toEqual(["Has product: Car"]);
    expect(labels("Anna Muster hat Auto-Haftpflicht")).toEqual(["Has product: Car"]);
  });
});
