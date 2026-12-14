"use client";

import { FlaskConical, Plus, X } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { Avatar, Card, Empty, PageHeader, StatusChip } from "@/components/ui";
import { auditName } from "@/lib/actions";
import { daysAgo, fmtDate } from "@/lib/dates";
import { addToPilot, GROUP_SIZE, groups, inPilot, PILOT_STAGES, pilotStage, pilotStats, removeFromPilot, setPilotStage, STAGE_LABEL, type PilotStage } from "@/lib/pilot";
import { canMarket, fullName, initials, lastContact, opportunitiesFor } from "@/lib/rules";
import { useStore } from "@/lib/store";
import type { Customer, DB } from "@/lib/types";
import { t } from "@/lib/i18n";

/** What to do next with a pilot customer, in plain words. */
function nextStep(db: DB, c: Customer, stage: PilotStage): string {
  const top = opportunitiesFor(db, c).find((o) => o.status === "open");
  const last = lastContact(db, c.id);
  const quiet = last ? (daysAgo(last) ?? 0) : Infinity;
  switch (stage) {
    case "selected": return top ? t("Send the first message: {p}.", { p: t(top.product) }) : t("Send the first message: a free consultation.");
    case "contacted": return quiet >= 7 ? t("No answer for {n} days: call them.", { n: quiet }) : t("Wait for the answer; call if none comes within a week.");
    case "replied": return t("Plan an appointment.");
    case "appointment": return t("Prepare the offer for the appointment.");
    case "offer": return t("Ask for their decision.");
    case "won": return t("Done. Ask for a recommendation.");
    case "lost": return t("Try again in six months.");
  }
}

/** Customers worth starting with: strong fits first, and only those who agreed to marketing. */
function candidates(db: DB): Customer[] {
  const score = { high: 3, medium: 2, low: 1 };
  return db.customers
    .filter((c) => !c.pilot && canMarket(c))
    .map((c) => ({ c, s: opportunitiesFor(db, c).filter((o) => o.status === "open").reduce((n, o) => n + score[o.confidence], 0) }))
    .filter((x) => x.s > 0)
    .sort((a, b) => b.s - a.s)
    .map((x) => x.c);
}

export default function PilotPage() {
  const { db, update } = useStore();
  const all = groups(db);
  const [view, setView] = useState<number | "all">("all");
  const group = view === "all" ? undefined : view;
  const stats = useMemo(() => pilotStats(db, group), [db, group]);
  const members = useMemo(() => inPilot(db).filter((c) => group === undefined || c.pilot!.group === group)
    .map((c) => ({ c, stage: pilotStage(db, c) }))
    .sort((a, b) => a.c.pilot!.group - b.c.pilot!.group || PILOT_STAGES.indexOf(a.stage) - PILOT_STAGES.indexOf(b.stage)), [db, group]);

  // Adding customers
  const latest = all.length ? all[all.length - 1] : 1;
  const latestSize = inPilot(db).filter((c) => c.pilot!.group === latest).length;
  const [target, setTarget] = useState<"latest" | "new">("latest");
  const into = !all.length ? 1 : target === "new" || latestSize >= GROUP_SIZE ? latest + 1 : latest;
  const [q, setQ] = useState("");
  const [picked, setPicked] = useState<string[]>([]);
  const suggested = useMemo(() => candidates(db), [db]);
  const found = useMemo(() => {
    const s = q.trim().toLowerCase();
    if (!s) return suggested.slice(0, 8);
    return db.customers.filter((c) => !c.pilot && `${fullName(c)} ${c.email} ${c.customerNo ?? ""} ${c.city}`.toLowerCase().includes(s)).slice(0, 8);
  }, [db, q, suggested]);
  const toggle = (id: string) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));
  const add = () => {
    if (!picked.length) return;
    update((d) => addToPilot(d, picked, into), `Added ${picked.length} customer(s) to pilot group ${into}`);
    setPicked([]); setQ(""); setTarget("latest"); setView("all");
  };

  const pct = (n: number) => (stats.total ? `${Math.round((n / stats.total) * 100)} %` : "–");

  return (
    <>
      <PageHeader title={t("Pilot")} subtitle={t("Start with {n} customers, follow each one step by step, then add the next group.", { n: GROUP_SIZE })} />

      {all.length > 1 && (
        <div className="mb-4 flex flex-wrap gap-1 rounded-lg border border-line bg-night-2/50 p-1" role="tablist">
          {(["all", ...all] as const).map((g) => (
            <button key={g} role="tab" aria-selected={view === g} onClick={() => setView(g)}
              className={`rounded-md px-3 py-1.5 text-sm font-medium ${view === g ? "bg-primary text-white" : "text-ink-2 hover:bg-white/5"}`}>
              {g === "all" ? t("All groups") : t("Group {n}", { n: g })}
            </button>
          ))}
        </div>
      )}

      {stats.total > 0 && (
        <div className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-7" data-testid="pilot-stats">
          {PILOT_STAGES.map((s) => (
            <div key={s} className="card p-3">
              <div className="label">{t(STAGE_LABEL[s])}</div>
              <div className="mt-1 font-[family-name:var(--font-display)] text-2xl font-bold text-white tabular-nums" data-testid={`stat-${s}`}>{stats.reached[s]}</div>
              <div className="text-xs text-mute">{s === "selected" ? t("in the pilot") : pct(stats.reached[s])}</div>
            </div>
          ))}
        </div>
      )}

      <Card title={t("Pilot customers")} className="mb-6">
        {members.length === 0 ? (
          <Empty>{t("No customers in the pilot yet. Choose the first {n} below.", { n: GROUP_SIZE })}</Empty>
        ) : (
          <ul className="divide-y divide-line">
            {members.map(({ c, stage }) => {
              const last = lastContact(db, c.id);
              return (
                <li key={c.id} className="flex flex-wrap items-center gap-3 px-5 py-3" data-testid="pilot-row">
                  <Link href={`/customers/view/?id=${c.id}`} className="flex min-w-0 flex-1 basis-56 items-center gap-3">
                    <Avatar text={initials(c)} />
                    <span className="min-w-0">
                      <span className="block font-medium text-white hover:underline">{fullName(c)}</span>
                      <span className="block text-xs text-mute">{t("Group {n}", { n: c.pilot!.group })} · {t("since {d}", { d: fmtDate(c.pilot!.added) })}{last ? ` · ${t("last contact {d}", { d: fmtDate(last) })}` : ""}</span>
                    </span>
                  </Link>
                  <span className="min-w-0 flex-1 basis-56 text-sm text-ink-2">
                    {stage === "won" ? <StatusChip tone="good">{t("Won")}</StatusChip> : stage === "lost" ? <StatusChip tone="mute">{t("Not interested")}</StatusChip> : null} {nextStep(db, c, stage)}
                  </span>
                  <select className="input !w-auto !py-1 text-xs" aria-label={t("Step for {name}", { name: fullName(c) })} value={stage}
                    onChange={(e) => update((d) => setPilotStage(d, c.id, e.target.value as PilotStage), `Pilot step set to ${e.target.value}: ${auditName(c)}`)}>
                    {PILOT_STAGES.map((s) => <option key={s} value={s}>{t(STAGE_LABEL[s])}</option>)}
                  </select>
                  <button className="btn !p-1.5" title={t("Remove from the pilot")} aria-label={t("Remove {name} from the pilot", { name: fullName(c) })}
                    onClick={() => { if (confirm(t("Remove {name} from the pilot?", { name: fullName(c) }))) update((d) => removeFromPilot(d, c.id), `Removed from pilot: ${auditName(c)}`); }}>
                    <X className="h-4 w-4" aria-hidden />
                  </button>
                </li>
              );
            })}
          </ul>
        )}
        <p className="px-5 pb-4 pt-2 text-xs text-mute">{t("Steps move forward by themselves when you send a message, record a reply or call, plan a meeting or mark a product as won. You can also set them by hand.")}</p>
      </Card>

      <Card title={all.length ? t("Add customers") : t("Choose the first customers")}>
        <div className="space-y-3 px-5 pb-5 pt-3">
          {all.length > 0 && (
            <div className="flex flex-wrap items-center gap-3 text-sm text-ink-2">
              <label className="flex items-center gap-2"><input type="radio" name="into" checked={target === "latest" && latestSize < GROUP_SIZE} disabled={latestSize >= GROUP_SIZE} onChange={() => setTarget("latest")} />{t("Add to group {n}", { n: latest })} ({latestSize}/{GROUP_SIZE})</label>
              <label className="flex items-center gap-2"><input type="radio" name="into" checked={into === latest + 1} onChange={() => setTarget("new")} />{t("Start group {n}", { n: latest + 1 })}</label>
            </div>
          )}
          <input className="input" placeholder={t("Search by name, email, customer number or city")} aria-label={t("Search customers")} value={q} onChange={(e) => setQ(e.target.value)} />
          {!q.trim() && <p className="text-xs text-mute">{suggested.length ? t("Suggested: customers with the best fits who agreed to marketing.") : t("Search for the customers you want to start with.")}</p>}
          {found.length === 0 ? <p className="text-sm text-mute">{t("Nobody found.")}</p> : (
            <ul className="divide-y divide-line rounded-md border border-line" data-testid="pilot-candidates">
              {found.map((c) => {
                const open = opportunitiesFor(db, c).filter((o) => o.status === "open");
                return (
                  <li key={c.id}>
                    <label className="flex cursor-pointer items-center gap-3 px-3 py-2 hover:bg-white/[0.03]">
                      <input type="checkbox" checked={picked.includes(c.id)} onChange={() => toggle(c.id)} aria-label={fullName(c)} />
                      <span className="min-w-0 flex-1">
                        <span className="block text-sm font-medium text-white">{fullName(c)}{c.city ? <span className="font-normal text-mute">, {c.city}</span> : null}</span>
                        <span className="block truncate text-xs text-mute">{open.slice(0, 4).map((o) => t(o.product)).join(", ") || t("No open suggestions")}{!canMarket(c) ? ` · ${t("no marketing consent")}` : ""}</span>
                      </span>
                    </label>
                  </li>
                );
              })}
            </ul>
          )}
          <button className="btn btn-primary" disabled={!picked.length} onClick={add} data-testid="pilot-add">
            {all.length ? <Plus className="h-4 w-4" aria-hidden /> : <FlaskConical className="h-4 w-4" aria-hidden />}
            {t("Add {n} to group {g}", { n: picked.length, g: into })}
          </button>
          {picked.length > GROUP_SIZE && <p className="text-xs text-warn">{t("A group works best with about {n} customers.", { n: GROUP_SIZE })}</p>}
        </div>
      </Card>
    </>
  );
}
