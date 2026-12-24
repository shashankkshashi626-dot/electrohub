"use client";
import { useState } from "react";
import { setTheme } from "@/actions/preferences";

const MODES = [["light", "Light"], ["dark", "Dark"], ["system", "System"]] as const;
export function ThemeSwitch({ initial }: { initial: string }) {
  const [mode, setMode] = useState(initial);
  return (
    <div className="theme" role="group" aria-label="Colour theme">
      {MODES.map(([v, label]) => (
        <button key={v} type="button" aria-pressed={mode === v} onClick={() => { setMode(v); document.documentElement.dataset.theme = v; void setTheme(v); }}>{label}</button>
      ))}
    </div>
  );
}
