"use client";

import { useState } from "react";
import { PERFORMER_STYLE_GROUPS } from "@/lib/constants";

export const PERFORMER_TYPES = PERFORMER_STYLE_GROUPS.map((g) => g.group).filter((g) => g !== "Other");

/** The styles in one kind of act (Music, Comedy, …). */
export function stylesOfType(type: string): readonly string[] {
  return PERFORMER_STYLE_GROUPS.find((g) => g.group === type)?.styles ?? [];
}

/** Which kind of act a style belongs to. */
export function typeOfStyle(style: string): string | null {
  return PERFORMER_STYLE_GROUPS.find((g) => (g.styles as readonly string[]).includes(style))?.group ?? null;
}

const chip = (on: boolean) =>
  `px-3 py-1.5 rounded-full text-xs font-medium border transition-colors ${on ? "bg-purple-600 border-purple-600 text-white" : "hover:border-purple-400"}`;

/**
 * Multi-select for performer styles. Shows the kinds of act first (Music,
 * Comedy, Magic…); picking one reveals just its styles, so the list stays short.
 */
export function StylePicker({ selected, onToggle }: { selected: string[]; onToggle: (style: string) => void }) {
  const firstWithSelection = PERFORMER_STYLE_GROUPS.find((g) => g.styles.some((s) => selected.includes(s)))?.group;
  const [open, setOpen] = useState<string>(firstWithSelection ?? "Music");
  const count = (group: string) => stylesOfType(group).filter((s) => selected.includes(s)).length;

  return (
    <div>
      <div className="flex flex-wrap gap-2">
        {PERFORMER_STYLE_GROUPS.map(({ group }) => {
          const n = count(group);
          const isOpen = open === group;
          return (
            <button
              key={group}
              type="button"
              onClick={() => setOpen(group)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${isOpen ? "border-purple-600 text-purple-700 bg-purple-50" : "hover:border-purple-400"}`}
              style={isOpen ? undefined : { borderColor: "var(--border)", color: "var(--fg)" }}
            >
              {group}{n > 0 ? ` · ${n}` : ""}
            </button>
          );
        })}
      </div>
      <div className="flex flex-wrap gap-2 mt-3 pt-3 border-t" style={{ borderColor: "var(--border)" }}>
        {stylesOfType(open).map((g) => {
          const on = selected.includes(g);
          return (
            <button key={g} type="button" onClick={() => onToggle(g)} aria-pressed={on} className={chip(on)}
              style={on ? undefined : { borderColor: "var(--border)", color: "var(--fg)" }}>
              {g}
            </button>
          );
        })}
      </div>
      {selected.length > 0 && (
        <p className="text-xs mt-3" style={{ color: "var(--muted)" }}>
          Selected: {selected.join(", ")}
        </p>
      )}
    </div>
  );
}

/**
 * Two short dropdowns instead of one long one: kind of act, then (optionally)
 * a style within it. Used for filters and single-choice fields.
 */
export function TypeStyleSelect({
  type, style, onChange, anyLabel = "Any", selectCls, selectStyle, labels,
}: {
  type: string; style: string;
  onChange: (v: { type: string; style: string }) => void;
  anyLabel?: string;
  selectCls: string; selectStyle: React.CSSProperties;
  labels?: (text: string) => React.ReactNode;
}) {
  const L = labels ?? ((t: string) => <span className="block text-sm font-medium mb-1.5" style={{ color: "var(--fg)" }}>{t}</span>);
  return (
    <>
      <div>
        {L("Type")}
        <select value={type} onChange={(e) => onChange({ type: e.target.value, style: "" })} className={selectCls} style={selectStyle}>
          <option value="">{anyLabel}</option>
          {PERFORMER_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
          <option value="Other">Other</option>
        </select>
      </div>
      <div>
        {L("Style")}
        <select value={style} disabled={!type || type === "Other"} onChange={(e) => onChange({ type, style: e.target.value })} className={selectCls} style={selectStyle}>
          <option value="">{type && type !== "Other" ? "Any" : "Pick a type"}</option>
          {type && stylesOfType(type).map((s) => <option key={s} value={s}>{s}</option>)}
        </select>
      </div>
    </>
  );
}
