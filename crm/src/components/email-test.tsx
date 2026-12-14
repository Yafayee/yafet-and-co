"use client";

import { Check, CircleAlert, CircleCheck, Copy, ExternalLink, Send } from "lucide-react";
import { useState } from "react";
import { StatusChip } from "@/components/ui";
import { fmtDate, todayIso } from "@/lib/dates";
import { sendLink, webmailCompose } from "@/lib/send";
import { useStore } from "@/lib/store";
import type { Customer } from "@/lib/types";
import { t } from "@/lib/i18n";

const VIA_LABEL = { default: "The mail program of this computer", gmail: "Gmail in the browser", webmail: "Company webmail (e.g. OVB)" } as const;

const HELP: Record<keyof typeof VIA_LABEL, string[]> = {
  default: [
    "If nothing opened: this computer has no mail program set up. Choose Gmail or the company webmail above instead.",
    "If the wrong program opened: set your mail program as the default for email links in the computer's settings.",
    "If the message was cut off: the CRM copies long texts for you; paste them into the message.",
  ],
  gmail: [
    "Sign in to the Gmail address entered above in this browser, then try again.",
    "If another Gmail account opened: check the address above is exactly the one you send from.",
    "Look in the Spam folder of the receiving mailbox.",
  ],
  webmail: [
    "If the new message was not filled in: click New message in the webmail and use the copy buttons.",
    "Sign in to the webmail first, then click the button again.",
    "Look in the Spam folder of the receiving mailbox. If it still does not arrive, ask the OVB IT support.",
  ],
};

/** Sends a test email to oneself the same way customer emails go out, and remembers whether it arrived. */
export function EmailTest() {
  const { db, update } = useStore();
  const via = db.settings.emailVia ?? "default";
  const [to, setTo] = useState(db.settings.testAddress ?? (via === "gmail" ? db.settings.gmailAddress ?? "" : ""));
  const [step, setStep] = useState<"idle" | "sent" | "failed">("idle");
  const [copied, setCopied] = useState("");
  const copy = (what: string, value: string) => { navigator.clipboard?.writeText(value).then(() => setCopied(what), () => setCopied("")); };
  const valid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to.trim());
  const text = {
    subject: t("Test from your CRM"),
    body: t("Hello,\n\nthis is a test from your CRM. If you can read this, sending emails works.\n\nÄ Ö Ü ß € – the special characters arrive correctly too.\n\n{sender}", { sender: db.settings.senderName }),
  };
  const me = { email: to.trim(), phone: "", firstName: "", lastName: "" } as Customer;
  const href = via === "webmail" ? webmailCompose(db.settings, me.email, text) : sendLink(me, "email", text, db.settings);
  const last = db.settings.emailTest;
  const fresh = last && last.via === via;
  const answer = (ok: boolean) => {
    update((d) => { d.settings.emailTest = { via, date: todayIso(), ok }; }, ok ? `Test email arrived (${via})` : `Test email did not arrive (${via})`);
    setStep(ok ? "idle" : "failed");
  };

  return (
    <div className="rounded-md border border-line p-3" id="email-test" data-testid="email-test">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-sm font-medium text-white">{t("Test email sending")}</span>
        {fresh && last.ok && <StatusChip tone="good"><CircleCheck className="h-3 w-3" /> {t("Works, tested {d}", { d: fmtDate(last.date) })}</StatusChip>}
        {fresh && !last.ok && <StatusChip tone="bad"><CircleAlert className="h-3 w-3" /> {t("Did not arrive on {d}", { d: fmtDate(last.date) })}</StatusChip>}
        {!fresh && <StatusChip tone="warn">{t("Not tested yet")}</StatusChip>}
      </div>
      <p className="mt-1 text-xs text-mute">{t("Sends a test to yourself exactly the way customer emails go out with: {via}.", { via: t(VIA_LABEL[via]) })}</p>
      <div className="mt-2 flex flex-wrap gap-2">
        <input type="email" className="input min-w-0 flex-1 basis-56" aria-label={t("Your own email address")} placeholder={t("Your own email address")} value={to}
          onChange={(e) => setTo(e.target.value)} onBlur={() => { const v = to.trim(); if (v !== (db.settings.testAddress ?? "")) update((d) => { d.settings.testAddress = v; }); }} />
        {valid ? (
          <a className="btn btn-primary" href={href} target={via === "default" ? undefined : "_blank"} rel="noopener noreferrer" data-testid="email-test-send"
            onClick={() => { if (via === "webmail") copy("to", me.email); setStep("sent"); }}>
            {via === "default" ? <Send className="h-4 w-4" /> : <ExternalLink className="h-4 w-4" />} {t("Send test email")}
          </a>
        ) : <button className="btn btn-primary" disabled>{t("Send test email")}</button>}
      </div>
      {step === "sent" && (
        <div className="mt-3 rounded-md border border-primary/40 bg-night-2/60 p-3 text-sm" role="status">
          <p className="text-ink-2">{via === "webmail"
            ? t("The webmail opened. If the message is not filled in, click New message there and paste the address, subject and text with the buttons below. Press Send, then check your inbox.")
            : t("A new message opened with everything filled in. Press Send there, wait a minute, then check your inbox.")}</p>
          {via === "webmail" && (
            <div className="mt-2 flex flex-wrap gap-2" data-testid="email-test-copy">
              {([["to", "Copy address", me.email], ["subject", "Copy subject", text.subject], ["body", "Copy text", text.body]] as const).map(([k, l, v]) => (
                <button key={k} type="button" className="btn" onClick={() => copy(k, v)}>{copied === k ? <Check className="h-4 w-4 text-good" /> : <Copy className="h-4 w-4" />} {t(l)}</button>
              ))}
            </div>
          )}
          <p className="mt-2 font-medium text-white">{t("Did the test email arrive?")}</p>
          <div className="mt-2 flex flex-wrap gap-2">
            <button className="btn" onClick={() => answer(true)}><CircleCheck className="h-4 w-4 text-good" /> {t("Yes, it arrived")}</button>
            <button className="btn" onClick={() => answer(false)}><CircleAlert className="h-4 w-4 text-bad" /> {t("No")}</button>
          </div>
        </div>
      )}
      {step === "failed" && (
        <div className="mt-3 rounded-md border border-warn/40 bg-warn/5 p-3 text-sm text-ink-2" role="status">
          <p className="font-medium text-white">{t("What to check:")}</p>
          <ul className="mt-1 list-disc space-y-1 pl-5">{HELP[via].map((h) => <li key={h}>{t(h)}</li>)}</ul>
          <p className="mt-2 text-xs text-mute">{t("Then send the test again.")}</p>
        </div>
      )}
    </div>
  );
}
