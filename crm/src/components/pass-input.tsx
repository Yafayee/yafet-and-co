"use client";

import { Eye, EyeOff } from "lucide-react";
import { useState, type InputHTMLAttributes, type KeyboardEvent } from "react";
import { t } from "@/lib/i18n";

/**
 * A passphrase field with a button to show what was typed and a warning when
 * Caps Lock is on, the two most common reasons a passphrase "is not right".
 */
export function PassInput({ className = "", onKeyUp, onKeyDown, ...props }: InputHTMLAttributes<HTMLInputElement>) {
  const [shown, setShown] = useState(false);
  const [caps, setCaps] = useState(false);
  const check = (e: KeyboardEvent<HTMLInputElement>) => setCaps(e.getModifierState?.("CapsLock") ?? false);
  return (
    <span className="block">
      <span className="relative block">
        <input {...props} type={shown ? "text" : "password"} className={`${className} !pr-10`} spellCheck={false} autoCapitalize="off" autoCorrect="off"
          onKeyUp={(e) => { check(e); onKeyUp?.(e); }} onKeyDown={(e) => { check(e); onKeyDown?.(e); }} />
        <button type="button" className="absolute right-2 top-1/2 mt-0.5 -translate-y-1/2 rounded p-1 text-mute hover:text-white" aria-label={shown ? t("Hide passphrase") : t("Show passphrase")} aria-pressed={shown} onClick={() => setShown(!shown)}>
          {shown ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
        </button>
      </span>
      {caps && <span className="mt-1 block text-xs text-warn" role="status">{t("Caps Lock is on.")}</span>}
    </span>
  );
}
