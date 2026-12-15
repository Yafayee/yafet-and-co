"use client";

import { FlaskConical, KeyRound, Lock, ShieldCheck, Upload, Fingerprint } from "lucide-react";
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { LangSwitch } from "@/components/ui";
import { MIN_LENGTH, strength } from "@/lib/passphrase";
import { useStore, type OpenResult } from "@/lib/store";
import { PassInput } from "@/components/pass-input";
import { waitMs } from "@/lib/throttle";
import { t } from "@/lib/i18n";
import { loadEnvelope } from "@/lib/crypto";
import { fmtDateTime } from "@/lib/dates";

function Frame({ title, subtitle, children }: { title: string; subtitle: string; children: ReactNode }) {
  const { lang, setLanguage } = useStore();
  return (
    <main className="flex min-h-screen items-center justify-center px-4 py-10">
      <div className="card w-full max-w-md p-7 sm:p-8">
        <div className="mb-4 flex justify-end"><LangSwitch full lang={lang} onChange={setLanguage} /></div>
        <div className="flex items-center justify-center gap-2">
          <ShieldCheck className="h-8 w-8 text-primary" aria-hidden />
          <span className="brand-text font-[family-name:var(--font-display)] text-2xl font-bold">{t("CP Consulting")}</span>
        </div>
        <h1 className="mt-6 text-center text-xl font-bold text-white">{title}</h1>
        <p className="mt-1 text-center text-sm text-mute">{subtitle}</p>
        {children}
      </div>
    </main>
  );
}

export function Gate({ children }: { children: ReactNode }) {
  const s = useStore();
  const [pass, setPass] = useState("");
  const [pass2, setPass2] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [view, setView] = useState<"main" | "restore" | "erase" | "recover">("main");
  const [code, setCode] = useState("");
  const [fromFile, setFromFile] = useState(false);
  // Seconds left before the next attempt is allowed after several wrong ones.
  const [wait, setWait] = useState(0);
  useEffect(() => {
    const tick = () => setWait(Math.ceil(waitMs() / 1000));
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, []);
  // A page shown inside another site's frame could be used to trick clicks; refuse to run there.
  const [framed, setFramed] = useState(false);
  useEffect(() => {
    const check = () => { let inside = true; try { inside = window.top !== window.self; } catch { /* another site's frame */ } setFramed(inside); };
    check();
  }, []);
  const [confirmText, setConfirmText] = useState("");
  // The backup the user already agreed to restore although it is older than the data in this browser.
  const [olderOk, setOlderOk] = useState("");
  const file = useRef<HTMLInputElement>(null);

  if (framed) return <main className="flex min-h-screen items-center justify-center p-6 text-center text-sm text-ink-2">{t("For your protection this application does not run inside another website. Open it directly in its own tab.")}</main>;
  if (s.status === "open") return <>{children}</>;
  if (s.status === "loading") return <Frame title={t("Opening")} subtitle={t("One moment.")}><div className="h-10" /></Frame>;

  const run = async (fn: () => Promise<string | void>) => {
    setBusy(true); setError("");
    try { const msg = await fn(); if (msg) setError(msg); else { setPass(""); setPass2(""); setCode(""); setView("main"); } }
    catch { setError("That did not work. Check that this browser allows site storage, then try again."); }
    setBusy(false); setWait(Math.ceil(waitMs() / 1000));
  };
  const explain = (r: OpenResult, wrong: string): string | undefined =>
    r === "ok" ? undefined
    : r === "busy" ? "The workspace is already open in another tab or window. Close or lock it there first, so that changes are not lost."
    : r === "passkey" ? "The passkey was not confirmed. Try again, or use your recovery code if the passkey is lost."
    : r === "wait" ? "Too many wrong attempts. Wait a moment before trying again."
    : wrong;
  /**
   * Restoring replaces the workspace in this browser. When the backup is older than what is stored
   * here, anything entered since would be lost, so the first press only warns and a second one restores.
   */
  const olderWarning = async (f: File, text: string): Promise<string | undefined> => {
    let saved = 0;
    try { const v = (JSON.parse(text) as { savedAt?: unknown }).savedAt; saved = typeof v === "number" ? v : 0; } catch { return undefined; }
    const here = await loadEnvelope().catch(() => null);
    if (!here || !saved || saved >= here.savedAt) return undefined;
    const id = `${f.name}|${f.size}|${saved}`;
    if (olderOk === id) return undefined;
    setOlderOk(id);
    return t("This backup was saved on {a}, but the workspace in this browser was last saved on {b}. Restoring replaces it, and everything entered since the backup will be lost. Press the button again to restore anyway.", { a: fmtDateTime(saved), b: fmtDateTime(here.savedAt) });
  };
  const waiting = wait > 0 && <p className="text-sm text-warn" role="status">{t("Too many wrong attempts. Next try possible in {n} seconds.", { n: wait })}</p>;
  const demoButton = (
    <button type="button" className="btn w-full" onClick={s.openDemo}><FlaskConical className="h-4 w-4" /> {t("Open the demo with invented customers")}</button>
  );

  if (view === "restore") {
    const submit = (e: FormEvent) => { e.preventDefault(); run(async () => {
      const f = file.current?.files?.[0];
      if (!f) return "Choose your backup file first.";
      const text = await f.text();
      const older = await olderWarning(f, text);
      if (older) return older;
      return explain(await s.restore(text, pass), "The file or the passphrase is not right.");
    }); };
    return (
      <Frame title={t("Restore from a backup")} subtitle={t("This replaces the workspace stored in this browser.")}>
        <form onSubmit={submit} className="mt-6 space-y-4">
          <label className="block"><span className="label">{t("Backup file")}</span><input ref={file} type="file" accept=".crmbackup,application/json" className="input mt-1" /></label>
          <label className="block"><span className="label">{t("Passphrase of that backup")}</span><PassInput className="input mt-1" value={pass} onChange={(e) => setPass(e.target.value)} autoComplete="current-password" required /></label>
          {error && <p className="text-sm text-bad" role="alert">{t(error)}</p>}
          {waiting}
          <button className="btn btn-primary w-full" disabled={busy || wait > 0}><Upload className="h-4 w-4" /> {busy ? t("Restoring") : t("Restore")}</button>
          <button type="button" className="text-xs text-primary hover:underline" onClick={() => { setFromFile(true); setView("recover"); setError(""); }}>{t("Open the backup with a recovery code instead")}</button>
          <button type="button" className="btn w-full" onClick={() => { setView("main"); setError(""); }}>{t("Back")}</button>
        </form>
      </Frame>
    );
  }

  if (view === "recover") {
    const submit = (e: FormEvent) => { e.preventDefault(); run(async () => {
      const st = strength(pass);
      if (st.level === "weak") return st.hint;
      if (pass !== pass2) return "The two passphrases do not match.";
      let text: string | undefined;
      if (fromFile) {
        const f = file.current?.files?.[0]; if (!f) return "Choose your backup file first."; text = await f.text();
        const older = await olderWarning(f, text);
        if (older) return older;
      }
      return explain(await s.recover(code, pass, text), "That recovery code is not right, or no recovery code was set up.");
    }); };
    return (
      <Frame title={t("Use your recovery code")} subtitle={t("For a forgotten passphrase or a lost passkey. You then choose a new passphrase.")}>
        <form onSubmit={submit} className="mt-6 space-y-4">
          {fromFile && <label className="block"><span className="label">{t("Backup file")}</span><input ref={file} type="file" accept=".crmbackup,application/json" className="input mt-1" /></label>}
          <label className="block"><span className="label">{t("Recovery code")}</span><input className="input mt-1 font-mono tracking-wider" value={code} onChange={(e) => setCode(e.target.value)} placeholder="XXXXX-XXXXX-XXXXX-XXXXX-XXXXX-XXXXX" autoComplete="off" spellCheck={false} required /></label>
          <label className="block"><span className="label">{t("New passphrase ({n} characters or more)", { n: MIN_LENGTH })}</span><PassInput className="input mt-1" value={pass} onChange={(e) => setPass(e.target.value)} autoComplete="new-password" required /></label>
          {pass && <PassMeter pass={pass} />}
          <label className="block"><span className="label">{t("Repeat the passphrase")}</span><PassInput className="input mt-1" value={pass2} onChange={(e) => setPass2(e.target.value)} autoComplete="new-password" required /></label>
          <p className="text-xs text-mute">{t("The code works once. Afterwards the passkey requirement is off and the code is withdrawn; create a new one in Settings.")}</p>
          {error && <p className="text-sm text-bad" role="alert">{t(error)}</p>}
          {waiting}
          <button className="btn btn-primary w-full" disabled={busy || wait > 0}><KeyRound className="h-4 w-4" /> {busy ? t("Opening") : t("Open and set new passphrase")}</button>
          <button type="button" className="btn w-full" onClick={() => { setView("main"); setError(""); setFromFile(false); }}>{t("Back")}</button>
        </form>
      </Frame>
    );
  }

  if (view === "erase") {
    return (
      <Frame title={t("Erase this workspace")} subtitle={t("All customer data stored in this browser will be deleted. This cannot be undone.")}>
        <div className="mt-6 space-y-4">
          <label className="block"><span className="label">{t("Type ERASE to confirm")}</span><input className="input mt-1" value={confirmText} onChange={(e) => setConfirmText(e.target.value)} /></label>
          <button className="btn btn-danger w-full" disabled={confirmText !== "ERASE" || busy} onClick={() => run(async () => { await s.erase(); setConfirmText(""); })}>{t("Erase everything")}</button>
          <button type="button" className="btn w-full" onClick={() => setView("main")}>{t("Back")}</button>
        </div>
      </Frame>
    );
  }

  if (s.status === "locked") {
    const submit = (e: FormEvent) => { e.preventDefault(); run(async () => explain(await s.unlock(pass), "That passphrase is not right.")); };
    return (
      <Frame title={t("Unlock your workspace")} subtitle={t("Your customer data is encrypted in this browser.")}>
        {s.quickAvailable && (
          <div className="mt-6 space-y-2">
            <button type="button" className="btn btn-primary w-full" disabled={busy} data-testid="quick-unlock" autoFocus
              onClick={() => run(async () => explain(await s.unlockQuick(), "That passphrase is not right."))}>
              <Fingerprint className="h-4 w-4" /> {busy ? t("Unlocking") : t("Unlock with fingerprint or PIN")}
            </button>
            <p className="text-center text-xs text-mute">{t("or with your passphrase:")}</p>
          </div>
        )}
        <form onSubmit={submit} className={s.quickAvailable ? "mt-2 space-y-4" : "mt-6 space-y-4"}>
          <label className="block"><span className="label">{t("Passphrase")}</span><PassInput className="input mt-1" value={pass} onChange={(e) => setPass(e.target.value)} autoComplete="current-password" autoFocus={!s.quickAvailable} required /></label>
          {error && <p className="text-sm text-bad" role="alert">{t(error)}</p>}
          {waiting}
          <button className={`btn w-full ${s.quickAvailable ? "" : "btn-primary"}`} disabled={busy || wait > 0}><Lock className="h-4 w-4" /> {busy ? t("Unlocking") : t("Unlock")}</button>
        </form>
        <div className="mt-4 space-y-2 border-t border-line/60 pt-4">
          {demoButton}
          <div className="flex justify-between text-xs">
            <button className="text-primary hover:underline" onClick={() => { setView("restore"); setError(""); }}>{t("Restore from a backup")}</button>
            <button className="text-primary hover:underline" onClick={() => { setFromFile(false); setView("recover"); setError(""); }}>{t("Use recovery code")}</button>
          </div>
          <div className="text-right text-xs"><button className="text-mute hover:underline" onClick={() => { setView("erase"); setError(""); }}>{t("Erase this workspace")}</button></div>
        </div>
      </Frame>
    );
  }

  const submit = (e: FormEvent) => { e.preventDefault(); run(async () => {
    const st = strength(pass);
    if (st.level === "weak") return st.hint;
    if (pass !== pass2) return "The two passphrases do not match.";
    await s.createWorkspace(pass);
  }); };
  return (
    <Frame title={t("Set up your secure workspace")} subtitle={t("Customer data stays on this device, encrypted with your passphrase.")}>
      <form onSubmit={submit} className="mt-6 space-y-4">
        <label className="block"><span className="label">{t("Choose a passphrase ({n} characters or more)", { n: MIN_LENGTH })}</span><PassInput className="input mt-1" value={pass} onChange={(e) => setPass(e.target.value)} autoComplete="new-password" required /></label>
        {pass && <PassMeter pass={pass} />}
        <label className="block"><span className="label">{t("Repeat the passphrase")}</span><PassInput className="input mt-1" value={pass2} onChange={(e) => setPass2(e.target.value)} autoComplete="new-password" required /></label>
        <p className="rounded-md border border-warn/30 bg-warn/5 px-3 py-2 text-xs text-warn">{t("There is no reset by us. If you lose the passphrase, the data cannot be read by anyone. Create a recovery code in Settings afterwards and keep a backup file.")}</p>
        {error && <p className="text-sm text-bad" role="alert">{t(error)}</p>}
        <button className="btn btn-primary w-full" disabled={busy}><KeyRound className="h-4 w-4" /> {busy ? t("Creating") : t("Create workspace")}</button>
      </form>
      <div className="mt-4 space-y-2 border-t border-line/60 pt-4">
        {demoButton}
        <button className="text-xs text-primary hover:underline" onClick={() => { setView("restore"); setError(""); }}>{t("Restore from a backup")}</button>
      </div>
    </Frame>
  );
}

export function PassMeter({ pass }: { pass: string }) {
  const st = strength(pass);
  const n = st.level === "weak" ? 1 : st.level === "fair" ? 2 : 3;
  const colour = st.level === "weak" ? "bg-bad" : st.level === "fair" ? "bg-warn" : "bg-good";
  return (
    <div role="status">
      <div className="flex gap-1" aria-hidden>{[1, 2, 3].map((i) => <span key={i} className={`h-1.5 flex-1 rounded-full ${i <= n ? colour : "bg-line"}`} />)}</div>
      <p className={`mt-1 text-xs ${st.level === "weak" ? "text-bad" : st.level === "fair" ? "text-warn" : "text-good"}`}>{t(st.hint)}</p>
    </div>
  );
}
