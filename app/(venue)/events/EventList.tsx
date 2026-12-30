"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { Calendar, Pencil, Trash2, ExternalLink, Music2, AlertTriangle, Gift } from "lucide-react";

export type ListEvent = {
  id: string;
  title: string;
  description: string | null;
  date: string;
  startTime: string;
  endTime: string | null;
  coverCharge: number | null;
  status: string;
  eventType: string | null;
  category: string | null;
  groupFriendly: boolean;
  incentiveHint: string | null;
  eventUrl: string | null;
  performer?: { id: string; name: string; imageUrl: string | null; bookingStatus: string } | null;
};

// Event dates are stored as the calendar day at midnight UTC, so they are read in UTC
// (as on the rest of the portal). Reading them in local time shows them a day early in the US.
const dayKey = (iso: string) => iso.slice(0, 10);
const fromKey = (k: string) => new Date(`${k}T00:00:00Z`);
const fmt = (k: string, o: Intl.DateTimeFormatOptions) => fromKey(k).toLocaleDateString("en-US", { ...o, timeZone: "UTC" });

function todayKey() {
  const n = new Date();
  return `${n.getFullYear()}-${String(n.getMonth() + 1).padStart(2, "0")}-${String(n.getDate()).padStart(2, "0")}`;
}

function dayLabel(k: string, today: string) {
  const diff = Math.round((fromKey(k).getTime() - fromKey(today).getTime()) / 86400000);
  const full = fmt(k, { weekday: "long", month: "short", day: "numeric" });
  if (diff === 0) return { main: "Today", sub: full };
  if (diff === 1) return { main: "Tomorrow", sub: full };
  if (diff === -1) return { main: "Yesterday", sub: full };
  return { main: full, sub: diff > 1 && diff < 7 ? `In ${diff} days` : "" };
}

function to12(t: string | null) {
  if (!t) return "";
  const [h, m] = t.split(":").map(Number);
  if (Number.isNaN(h)) return t;
  const ap = h >= 12 ? "pm" : "am";
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return m ? `${h12}:${String(m).padStart(2, "0")}${ap}` : `${h12}${ap}`;
}

export default function EventList({
  events, onEdit, onDelete, deletingId,
}: {
  events: ListEvent[];
  onEdit: (e: ListEvent) => void;
  onDelete: (id: string) => void;
  deletingId: string | null;
}) {
  const today = todayKey();
  const [tab, setTab] = useState<"upcoming" | "past">("upcoming");
  const [filter, setFilter] = useState<"all" | "performers" | "own">("all");

  const { upcoming, past, dupes } = useMemo(() => {
    const up: ListEvent[] = [], pa: ListEvent[] = [];
    const seen = new Map<string, number>();
    for (const e of events) {
      (dayKey(e.date) >= today ? up : pa).push(e);
      const k = `${e.title.trim().toLowerCase()}|${dayKey(e.date)}|${e.startTime}|${e.endTime ?? ""}`;
      seen.set(k, (seen.get(k) ?? 0) + 1);
    }
    const d = new Set<string>();
    for (const e of events) {
      const k = `${e.title.trim().toLowerCase()}|${dayKey(e.date)}|${e.startTime}|${e.endTime ?? ""}`;
      if ((seen.get(k) ?? 0) > 1) d.add(e.id);
    }
    const byTime = (a: ListEvent, b: ListEvent) => dayKey(a.date).localeCompare(dayKey(b.date)) || a.startTime.localeCompare(b.startTime);
    up.sort(byTime);
    pa.sort((a, b) => -byTime(a, b));
    return { upcoming: up, past: pa, dupes: d };
  }, [events, today]);

  const base = tab === "upcoming" ? upcoming : past;
  const shown = base.filter((e) => filter === "all" || (filter === "performers" ? !!e.performer : !e.performer));
  const groups: { key: string; items: ListEvent[] }[] = [];
  for (const e of shown) {
    const k = dayKey(e.date);
    const g = groups[groups.length - 1];
    if (g && g.key === k) g.items.push(e); else groups.push({ key: k, items: [e] });
  }

  const withPerformer = upcoming.filter((e) => e.performer).length;
  const dupeCount = [...dupes].filter((id) => upcoming.some((e) => e.id === id)).length;

  const tabBtn = (id: "upcoming" | "past", label: string, n: number) => (
    <button onClick={() => setTab(id)}
      className={`px-4 py-2 rounded-lg text-sm font-semibold transition-all ${tab === id ? "bg-white shadow-sm text-purple-700" : "hover:text-purple-700"}`}
      style={tab === id ? undefined : { color: "var(--muted)" }}>
      {label} <span className="ml-1 text-xs opacity-70">{n}</span>
    </button>
  );
  const chip = (id: "all" | "performers" | "own", label: string) => (
    <button onClick={() => setFilter(id)}
      className={`px-3 py-1.5 rounded-full text-xs font-semibold border transition-all ${filter === id ? "bg-purple-600 text-white border-purple-600" : "hover:border-purple-300"}`}
      style={filter === id ? undefined : { borderColor: "var(--border)", color: "var(--fg)" }}>
      {label}
    </button>
  );

  return (
    <div>
      {/* Summary */}
      <div className="grid grid-cols-3 gap-3 mb-5">
        {[
          { n: upcoming.length, l: "Upcoming events" },
          { n: withPerformer, l: "With a booked performer" },
          { n: past.length, l: "Past events" },
        ].map((s) => (
          <div key={s.l} className="rounded-xl border px-4 py-3" style={{ background: "var(--card)", borderColor: "var(--border)" }}>
            <p className="text-2xl font-bold" style={{ color: "var(--fg)" }}>{s.n}</p>
            <p className="text-xs" style={{ color: "var(--muted)" }}>{s.l}</p>
          </div>
        ))}
      </div>

      {dupeCount > 0 && tab === "upcoming" && (
        <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 mb-5 text-sm text-amber-800">
          <AlertTriangle className="w-4 h-4 mt-0.5 flex-shrink-0" />
          <span>{dupeCount} upcoming events look like duplicates (same name, date and time). They&apos;re marked below. Delete the extras so guests don&apos;t see the same show twice.</span>
        </div>
      )}

      {/* Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <div className="inline-flex p-1 rounded-xl bg-black/5">
          {tabBtn("upcoming", "Upcoming", upcoming.length)}
          {tabBtn("past", "Past", past.length)}
        </div>
        <div className="flex gap-2">
          {chip("all", "All")}
          {chip("performers", "With performer")}
          {chip("own", "Venue events")}
        </div>
      </div>

      {shown.length === 0 ? (
        <div className="rounded-2xl border border-dashed p-12 text-center text-sm" style={{ borderColor: "var(--border)", color: "var(--muted)" }}>
          {tab === "upcoming" ? "No upcoming events match this filter." : "No past events match this filter."}
        </div>
      ) : (
        <div className="space-y-6">
          {groups.map((g) => {
            const lab = dayLabel(g.key, today);
            return (
              <section key={g.key}>
                <div className="flex items-baseline gap-2 mb-2 px-1">
                  <h2 className="text-sm font-bold" style={{ color: "var(--fg)" }}>{lab.main}</h2>
                  {lab.sub && <span className="text-xs" style={{ color: "var(--muted)" }}>{lab.sub}</span>}
                </div>
                <div className="rounded-2xl border overflow-hidden divide-y" style={{ background: "var(--card)", borderColor: "var(--border)" }}>
                  {g.items.map((e) => <Row key={e.id} e={e} dupe={dupes.has(e.id)} past={tab === "past"}
                    onEdit={onEdit} onDelete={onDelete} deleting={deletingId === e.id} />)}
                </div>
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}

function Row({ e, dupe, past, onEdit, onDelete, deleting }: {
  e: ListEvent; dupe: boolean; past: boolean;
  onEdit: (e: ListEvent) => void; onDelete: (id: string) => void; deleting: boolean;
}) {
  const cancelled = e.status === "CANCELLED";
  return (
    <div onClick={() => onEdit(e)}
      className={`flex items-center gap-4 px-4 py-3 cursor-pointer hover:bg-purple-50/40 transition-colors ${past || cancelled ? "opacity-70" : ""}`}
      style={{ borderColor: "var(--border)" }}>
      {/* Time */}
      <div className="w-20 flex-shrink-0 text-right">
        <p className="text-sm font-semibold" style={{ color: "var(--fg)" }}>{to12(e.startTime)}</p>
        {e.endTime && <p className="text-xs" style={{ color: "var(--muted)" }}>to {to12(e.endTime)}</p>}
      </div>

      {/* Performer photo or event icon */}
      {e.performer ? (
        e.performer.imageUrl
          // eslint-disable-next-line @next/next/no-img-element
          ? <img src={e.performer.imageUrl} alt="" className="w-11 h-11 rounded-xl object-cover flex-shrink-0" />
          : <div className="w-11 h-11 rounded-xl bg-fuchsia-100 text-fuchsia-700 font-bold flex items-center justify-center flex-shrink-0">{e.performer.name.charAt(0).toUpperCase()}</div>
      ) : (
        <div className="w-11 h-11 rounded-xl bg-purple-100 flex items-center justify-center flex-shrink-0">
          <Calendar className="w-5 h-5 text-purple-600" />
        </div>
      )}

      {/* Main */}
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2 flex-wrap">
          <p className={`font-semibold truncate ${cancelled ? "line-through" : ""}`} style={{ color: "var(--fg)" }}>{e.title}</p>
          {cancelled && <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-red-100 text-red-600">Cancelled</span>}
          {dupe && <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-amber-100 text-amber-700">Possible duplicate</span>}
        </div>
        <div className="flex items-center gap-x-3 gap-y-1 flex-wrap mt-0.5 text-xs" style={{ color: "var(--muted)" }}>
          {e.performer ? (
            <span className="inline-flex items-center gap-1" onClick={(ev) => ev.stopPropagation()}>
              <Music2 className="w-3 h-3" />
              <Link href={`/musicians/${e.performer.id}?from=events`} className="font-medium text-purple-700 hover:underline">{e.performer.name}</Link>
            </span>
          ) : (
            <span>Venue event</span>
          )}
          {e.eventType && <span>{e.eventType}</span>}
          {e.groupFriendly && <span>Group friendly</span>}
          {e.coverCharge != null && <span>{e.coverCharge === 0 ? "Free entry" : `$${e.coverCharge} cover`}</span>}
          {e.incentiveHint && <span className="inline-flex items-center gap-1 text-emerald-700"><Gift className="w-3 h-3" />{e.incentiveHint}</span>}
        </div>
      </div>

      {/* Actions */}
      <div className="flex items-center gap-1 flex-shrink-0" onClick={(ev) => ev.stopPropagation()}>
        {e.performer && (
          <Link href={`/musicians/${e.performer.id}?from=events`}
            className="hidden sm:inline-flex px-3 py-1.5 rounded-lg text-xs font-semibold border hover:border-purple-300 hover:text-purple-700"
            style={{ borderColor: "var(--border)", color: "var(--fg)" }}>Performer</Link>
        )}
        {e.performer && (
          <Link href="/bookings"
            className="hidden sm:inline-flex px-3 py-1.5 rounded-lg text-xs font-semibold border hover:border-purple-300 hover:text-purple-700"
            style={{ borderColor: "var(--border)", color: "var(--fg)" }}>Booking</Link>
        )}
        {e.eventUrl && (
          <a href={e.eventUrl} target="_blank" rel="noopener noreferrer" title="Open event link"
            className="p-1.5 rounded-lg hover:bg-purple-50 hover:text-purple-600" style={{ color: "var(--muted)" }}>
            <ExternalLink className="w-4 h-4" />
          </a>
        )}
        <button onClick={() => onEdit(e)} title="Edit"
          className="p-1.5 rounded-lg hover:bg-purple-50 hover:text-purple-600" style={{ color: "var(--muted)" }}>
          <Pencil className="w-4 h-4" />
        </button>
        <button onClick={() => onDelete(e.id)} disabled={deleting} title="Delete"
          className="p-1.5 rounded-lg text-red-400 hover:bg-red-50 hover:text-red-600 disabled:opacity-50">
          <Trash2 className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}
