import Link from "next/link";
import { fullAddress } from "@/lib/address";
import { Plus, ChevronRight, ChevronDown, AlertCircle, Zap, Calendar, Music, Megaphone, Search, Ticket } from "lucide-react";
import { fmtTime } from "@/components/ui";

/** Everything the dashboard shows, already worked out by the page. */
export type DashboardData = {
  venue: { name: string; address?: string; city: string; state: string; zip?: string };
  attention: { key: string; href: string; text: string; strong: string }[];
  stats: StatTile[];
  comingUp: ComingUpItem[];
  comingUpMore: number;
  incentives: { id: string; title: string; category: string; validTimes: string | null; startAt: Date; endsAt: Date | null; scheduled: boolean }[];
};

export type StatTile = { key: "events" | "shows" | "gigs" | "incentives"; label: string; value: number; sub: string; href: string; alert?: boolean };

export type ComingUpItem = {
  id: string;
  kind: "EVENT" | "PERFORMER" | "GIG";
  date: Date;
  startTime: string;
  endTime: string | null;
  title: string;
  detail: string;
  href: string;
  status?: "CONFIRMED" | "PENDING" | "COUNTERED";
  applicants?: number;
};

const card = { background: "var(--card)", borderColor: "var(--border)" };
const fg = { color: "var(--fg)" };
const muted = { color: "var(--muted)" };

export function DashboardView({ data }: { data: DashboardData }) {
  const { venue, attention, stats, comingUp, comingUpMore, incentives } = data;

  return (
    <div className="p-8 max-w-5xl mx-auto">
      {/* Header */}
      <div className="flex items-start justify-between gap-4 mb-6">
        <div>
          <h1 className="text-2xl font-bold" style={fg}>{venue.name}</h1>
          <p className="mt-0.5 text-sm" style={muted}>{fullAddress(venue)}</p>
        </div>
        <NewMenu />
      </div>

      {/* Needs your attention: only when there is something to do */}
      {attention.length > 0 && (
        <div className="mb-6 rounded-2xl border border-amber-200 bg-amber-50 px-5 py-4">
          <p className="flex items-center gap-2 font-semibold text-amber-900 text-sm mb-2">
            <AlertCircle className="w-4 h-4" /> Needs your attention
          </p>
          <ul className="space-y-1.5">
            {attention.map((a) => (
              <li key={a.key}>
                <Link href={a.href} className="group flex items-center justify-between gap-3 text-sm text-amber-900 hover:underline">
                  <span><strong>{a.strong}</strong> {a.text}</span>
                  <ChevronRight className="w-4 h-4 flex-shrink-0 opacity-60 group-hover:opacity-100" />
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Key numbers, each with the one detail that matters */}
      <div className={`grid grid-cols-2 gap-4 mb-6 ${stats.length > 2 ? "lg:grid-cols-4" : ""}`}>
        {stats.map((t) => <Stat key={t.key} tile={t} />)}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
        {/* Coming up: events, performer shows and open gigs in one list */}
        <section className="lg:col-span-3 rounded-2xl border shadow-sm overflow-hidden" style={card}>
          <div className="flex items-center justify-between px-5 py-4 border-b" style={{ borderColor: "var(--border)" }}>
            <h2 className="font-semibold" style={fg}>Coming up <span className="text-sm font-normal" style={muted}>· next 2 weeks</span></h2>
            <Link href="/events" className="text-sm text-purple-600 hover:text-purple-700 font-medium inline-flex items-center gap-1">All events <ChevronRight className="w-3.5 h-3.5" /></Link>
          </div>
          {comingUp.length === 0 ? (
            <div className="px-5 py-10 text-center">
              <Calendar className="w-8 h-8 mx-auto mb-2 opacity-25" style={muted} />
              <p className="text-sm" style={muted}>Nothing on the calendar for the next two weeks.</p>
              <div className="mt-3 flex justify-center gap-4 text-sm font-medium">
                <Link href="/events" className="text-purple-600 hover:text-purple-700">Add an event</Link>
                <Link href="/musicians" className="text-purple-600 hover:text-purple-700">Book a performer</Link>
              </div>
            </div>
          ) : (
            <div className="p-3">
              {comingUp.map((item, i) => {
                const showDate = i === 0 || dayKey(comingUp[i - 1].date) !== dayKey(item.date);
                return (
                  <Link key={`${item.kind}-${item.id}`} href={item.href} className="flex items-center gap-3 rounded-xl px-2 py-2.5 hover:bg-purple-50/60 transition-colors">
                    <div className="w-12 flex-shrink-0 text-center">
                      {showDate && (
                        <>
                          <p className="text-[10px] font-semibold uppercase tracking-wide text-purple-600">{fmt(item.date, { weekday: "short" })}</p>
                          <p className="text-lg font-bold leading-tight" style={fg}>{fmt(item.date, { day: "numeric" })}</p>
                          <p className="text-[10px] uppercase" style={muted}>{fmt(item.date, { month: "short" })}</p>
                        </>
                      )}
                    </div>
                    <KindIcon kind={item.kind} />
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium truncate" style={fg}>{item.title}</p>
                      <p className="text-xs truncate mt-0.5" style={muted}>
                        {fmtTime(item.startTime)}{item.endTime ? ` – ${fmtTime(item.endTime)}` : ""}{item.detail ? ` · ${item.detail}` : ""}
                      </p>
                    </div>
                    <ItemPill item={item} />
                  </Link>
                );
              })}
              {comingUpMore > 0 && (
                <Link href="/events" className="block text-center text-xs font-medium text-purple-600 hover:text-purple-700 pt-2 pb-1">+{comingUpMore} more</Link>
              )}
            </div>
          )}
        </section>

        {/* Incentives */}
        <section className="lg:col-span-2 rounded-2xl border shadow-sm overflow-hidden self-start" style={card}>
          <div className="flex items-center justify-between px-5 py-4 border-b" style={{ borderColor: "var(--border)" }}>
            <h2 className="font-semibold" style={fg}>Incentives</h2>
            <Link href="/incentives" className="text-sm text-purple-600 hover:text-purple-700 font-medium inline-flex items-center gap-1">Manage <ChevronRight className="w-3.5 h-3.5" /></Link>
          </div>
          {incentives.length === 0 ? (
            <div className="px-5 py-10 text-center">
              <Zap className="w-8 h-8 mx-auto mb-2 opacity-25" style={muted} />
              <p className="text-sm" style={muted}>No live or upcoming incentives.</p>
              <Link href="/incentives" className="mt-3 inline-block text-sm text-purple-600 hover:text-purple-700 font-medium">Create one</Link>
            </div>
          ) : (
            <ul>
              {incentives.map((inc, i) => (
                <li key={inc.id} className={`px-5 py-3 ${i > 0 ? "border-t" : ""}`} style={{ borderColor: "var(--border)" }}>
                  <div className="flex items-start justify-between gap-3">
                    <p className="text-sm font-medium truncate" style={fg}>{inc.title}</p>
                    {inc.scheduled ? (
                      <span className="text-[11px] px-2 py-0.5 rounded-full font-medium bg-sky-50 text-sky-700 flex-shrink-0 whitespace-nowrap">Starts {fmt(inc.startAt, { month: "short", day: "numeric" })}</span>
                    ) : (
                      <span className="text-[11px] px-2 py-0.5 rounded-full font-medium bg-emerald-50 text-emerald-700 flex-shrink-0">Live</span>
                    )}
                  </div>
                  <p className="text-xs truncate mt-0.5" style={muted}>
                    {inc.category}{inc.validTimes ? ` · ${inc.validTimes}` : ""} · {inc.endsAt ? `ends ${fmt(inc.endsAt, { month: "short", day: "numeric" })}` : "no end date"}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}

const STAT_ICON = {
  events: { Icon: Ticket, cls: "bg-sky-50 text-sky-600" },
  shows: { Icon: Music, cls: "bg-fuchsia-50 text-fuchsia-600" },
  gigs: { Icon: Megaphone, cls: "bg-amber-50 text-amber-600" },
  incentives: { Icon: Zap, cls: "bg-purple-50 text-purple-600" },
};

function Stat({ tile }: { tile: StatTile }) {
  const { Icon, cls } = STAT_ICON[tile.key];
  return (
    <Link href={tile.href} className="rounded-2xl border shadow-sm px-5 py-4 hover:shadow-md transition-shadow" style={card}>
      <div className="flex items-center justify-between">
        <p className="text-sm" style={muted}>{tile.label}</p>
        <span className={`w-8 h-8 rounded-lg flex items-center justify-center ${cls}`}><Icon className="w-4 h-4" /></span>
      </div>
      <p className="text-3xl font-bold mt-1" style={fg}>{tile.value}</p>
      <p className={`text-xs mt-1 truncate ${tile.alert ? "text-amber-700 font-medium" : ""}`} style={tile.alert ? undefined : muted}>{tile.sub}</p>
    </Link>
  );
}

/** "+ New" menu. Uses <details> so it works without client-side code. */
function NewMenu() {
  const items = [
    { href: "/incentives", icon: Zap, label: "Incentive" },
    { href: "/events", icon: Ticket, label: "Event" },
    { href: "/gigs?new=1", icon: Megaphone, label: "Post a gig" },
    { href: "/musicians", icon: Search, label: "Find performers" },
  ];
  return (
    <details className="relative group">
      <summary className="list-none [&::-webkit-details-marker]:hidden cursor-pointer inline-flex items-center gap-1.5 px-4 py-2 rounded-xl font-semibold text-sm text-white bg-gradient-to-r from-purple-600 to-fuchsia-500 hover:opacity-90 shadow-md select-none">
        <Plus className="w-4 h-4" /> New <ChevronDown className="w-3.5 h-3.5 transition-transform group-open:rotate-180" />
      </summary>
      <div className="absolute right-0 mt-2 w-48 rounded-xl border shadow-lg py-1 z-20" style={card}>
        {items.map(({ href, icon: Icon, label }) => (
          <Link key={label} href={href} className="flex items-center gap-2.5 px-3 py-2 text-sm hover:bg-purple-50" style={fg}>
            <Icon className="w-4 h-4 text-purple-600" /> {label}
          </Link>
        ))}
      </div>
    </details>
  );
}

function KindIcon({ kind }: { kind: ComingUpItem["kind"] }) {
  const map = {
    EVENT: { Icon: Ticket, cls: "bg-sky-50 text-sky-600", title: "Event" },
    PERFORMER: { Icon: Music, cls: "bg-fuchsia-50 text-fuchsia-600", title: "Performer" },
    GIG: { Icon: Megaphone, cls: "bg-amber-50 text-amber-600", title: "Open gig" },
  }[kind];
  return (
    <span title={map.title} className={`w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0 ${map.cls}`}>
      <map.Icon className="w-4 h-4" />
    </span>
  );
}

function ItemPill({ item }: { item: ComingUpItem }) {
  let label = "", cls = "";
  if (item.kind === "EVENT") { label = "Event"; cls = "bg-sky-50 text-sky-700"; }
  else if (item.kind === "GIG") {
    label = item.applicants ? `${item.applicants} to review` : "Open gig";
    cls = item.applicants ? "bg-amber-100 text-amber-800" : "bg-gray-100 text-gray-600";
  } else if (item.status === "CONFIRMED") { label = "Booked"; cls = "bg-emerald-50 text-emerald-700"; }
  else if (item.status === "COUNTERED") { label = "Counter offer"; cls = "bg-amber-100 text-amber-800"; }
  else { label = "Waiting for reply"; cls = "bg-gray-100 text-gray-600"; }
  return <span className={`text-xs px-2 py-0.5 rounded-full font-medium flex-shrink-0 whitespace-nowrap ${cls}`}>{label}</span>;
}

const dayKey = (d: Date) => d.toISOString().slice(0, 10);
const fmt = (d: Date, o: Intl.DateTimeFormatOptions) => d.toLocaleDateString("en-US", { ...o, timeZone: "UTC" });
