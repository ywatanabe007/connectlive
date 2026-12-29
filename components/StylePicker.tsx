"use client";

import { PERFORMER_STYLE_GROUPS } from "@/lib/constants";

/** Multi-select chips for performer styles, grouped by kind of act (music, comedy, magic…). */
export function StylePicker({ selected, onToggle }: { selected: string[]; onToggle: (style: string) => void }) {
  return (
    <div className="space-y-3">
      {PERFORMER_STYLE_GROUPS.map(({ group, styles }) => (
        <div key={group}>
          <p className="text-[11px] font-semibold uppercase tracking-wide mb-1.5" style={{ color: "var(--muted)" }}>{group}</p>
          <div className="flex flex-wrap gap-2">
            {styles.map((g) => {
              const on = selected.includes(g);
              return (
                <button
                  key={g}
                  type="button"
                  onClick={() => onToggle(g)}
                  aria-pressed={on}
                  className={`px-3 py-1.5 rounded-full text-xs font-medium border transition-colors ${on ? "bg-purple-600 border-purple-600 text-white" : "hover:border-purple-400"}`}
                  style={on ? undefined : { borderColor: "var(--border)", color: "var(--fg)" }}
                >
                  {g}
                </button>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );
}

/** <option> list for a single-choice style dropdown, grouped the same way. */
export function StyleOptions() {
  return (
    <>
      {PERFORMER_STYLE_GROUPS.map(({ group, styles }) => (
        <optgroup key={group} label={group}>
          {styles.map((g) => <option key={g} value={g}>{g}</option>)}
        </optgroup>
      ))}
    </>
  );
}
