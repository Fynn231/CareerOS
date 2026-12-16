"use client";

import { useId, useState } from "react";

/** A password input with a Show/Hide button, so a typo can be seen before submitting. */
export function PasswordField({ name, label, shortLabel, autoComplete, minLength, describedBy }: {
  name: string; label: string; shortLabel: string; autoComplete: "current-password" | "new-password"; minLength?: number; describedBy?: string;
}) {
  const [visible, setVisible] = useState(false);
  const id = useId();
  return (
    <div className="grid gap-1">
      <label htmlFor={id} className="text-xs font-medium text-slate-700">{label}</label>
      <div className="flex gap-2">
        <input id={id} name={name} type={visible ? "text" : "password"} required minLength={minLength}
          autoComplete={autoComplete} autoCapitalize="none" spellCheck={false} aria-describedby={describedBy}
          className="min-h-11 min-w-0 flex-1 rounded-md border border-slate-300 px-3 py-2 text-sm" />
        <button type="button" onClick={() => setVisible(v => !v)} aria-label={`${visible ? "Hide" : "Show"} ${shortLabel}`}
          className="min-h-11 min-w-16 rounded-md border border-slate-300 px-3 text-sm text-slate-700">
          {visible ? "Hide" : "Show"}
        </button>
      </div>
    </div>
  );
}
