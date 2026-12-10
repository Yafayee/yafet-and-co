"use client";

import { Check, Wand2, X } from "lucide-react";
import { useMemo, useState } from "react";
import { StatusChip } from "@/components/ui";
import { auditName, logEvent } from "@/lib/actions";
import { parseQuick } from "@/lib/quick";
import { fullName, productsOf } from "@/lib/rules";
import { useStore } from "@/lib/store";
import { t } from "@/lib/i18n";

/** Translates "Marital status: Married" style labels part by part. */
const show = (label: string) => { const i = label.indexOf(": "); return i < 0 ? t(label) : `${t(label.slice(0, i))}: ${t(label.slice(i + 2))}`; };

/**
 * Quick update: type what you know in plain words, one customer per line,
 * check the preview, apply. Everything happens in this browser.
 */
export function QuickUpdate({ onClose }: { onClose: () => void }) {
  const { db, update } = useStore();
  const [text, setText] = useState("");
  const [done, setDone] = useState(0);
  const lines = useMemo(() => parseQuick(text, db.customers, productsOf(db)), [text, db]);
  const ready = lines.filter((l) => l.customer && l.changes.length > 0);

  const apply = () => {
    if (!ready.length) return;
    update((d) => {
      for (const l of ready) {
        const c = d.customers.find((x) => x.id === l.customer!.id);
        if (!c) continue;
        for (const ch of l.changes) {
          ch.apply(c);
          if (ch.consent) logEvent(d, { customerId: c.id, kind: "system", text: `Consent for ${ch.consent.key === "marketing" ? "product offers" : ch.consent.key} ${ch.consent.on ? "given" : "withdrawn"}.` });
        }
        d.audit.unshift({ ts: Date.now(), action: `Quick update of ${auditName(c)}: ${l.changes.map((x) => x.label).join("; ")}` });
      }
      d.audit.length = Math.min(d.audit.length, 500);
    });
    setDone(ready.length);
    // Lines that could not be applied stay in the box so they can be corrected.
    // What could not be applied stays in the box: whole lines without a customer or change, and
    // the parts of an applied line that were not understood, with the customer's name in front.
    setText(lines.flatMap((l) => (!(l.customer && l.changes.length > 0) ? [l.text] : l.unknown.length ? [`${fullName(l.customer)} ${l.unknown.join(", ")}`] : [])).join("\n"));
  };

  return (
    <section className="card mb-4 p-4 sm:p-5" data-testid="quick-update">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 text-base font-semibold text-white"><Wand2 className="h-4 w-4 text-primary" aria-hidden /> {t("Quick update")}</h2>
          <p className="mt-1 text-sm text-ink-2">{t("Write what you know, one customer per line. The system shows what it understood; nothing changes until you click Apply.")}</p>
        </div>
        <button className="text-mute hover:text-white" aria-label={t("Close")} onClick={onClose}><X className="h-5 w-5" /></button>
      </div>
      <textarea className="input mt-3 min-h-28 leading-relaxed" aria-label={t("Quick update")} value={text} onChange={(e) => { setText(e.target.value); setDone(0); }}
        placeholder={t("Example:\nAnna Muster verheiratet, 2 Kinder, Haushalt und Kfz, wohnt zur Miete\nPaul Beispiel ledig, hat ein Auto, Einwilligung WhatsApp")} />
      {lines.length > 0 && (
        <ul className="mt-3 space-y-2" data-testid="quick-preview">
          {lines.map((l, i) => (
            <li key={i} className="rounded-md border border-line/70 bg-night-2/40 px-3 py-2 text-sm">
              <div className="flex flex-wrap items-center gap-2">
                {l.customer ? <span className="font-medium text-white">{fullName(l.customer)}</span>
                  : l.ambiguous.length > 1 ? <StatusChip tone="warn">{t("Several customers fit: {names}. Write the full name.", { names: l.ambiguous.slice(0, 4).map(fullName).join(", ") })}</StatusChip>
                  : <StatusChip tone="bad">{t("No customer found in this line")}</StatusChip>}
                {l.changes.map((ch, j) => <StatusChip key={j} tone={ch.consent ? (ch.consent.on ? "good" : "warn") : "info"}>{show(ch.label)}</StatusChip>)}
              </div>
              {l.unknown.length > 0 && <p className="mt-1 text-xs text-warn">{t("Not understood: {x}", { x: l.unknown.join(" · ") })}</p>}
              {l.customer && l.changes.length === 0 && l.unknown.length === 0 && <p className="mt-1 text-xs text-mute">{t("Add what should change after the name.")}</p>}
            </li>
          ))}
        </ul>
      )}
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <button className="btn btn-primary" disabled={ready.length === 0} onClick={apply}><Check className="h-4 w-4" /> {ready.length === 1 ? t("Apply to 1 customer") : t("Apply to {n} customers", { n: ready.length })}</button>
        {done > 0 && <span className="text-sm text-good" role="status">{done === 1 ? t("1 customer updated.") : t("{n} customers updated.", { n: done })}</span>}
        <span className="text-xs text-mute">{t("Consent is only changed when you write it, e.g. \"Einwilligung WhatsApp\" or \"keine Werbung\".")}</span>
      </div>
    </section>
  );
}
