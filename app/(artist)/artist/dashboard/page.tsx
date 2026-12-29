import { auth } from "@/auth";
import { db } from "@/lib/db";
import Link from "next/link";
import { redirect } from "next/navigation";
import {
  AlertCircle, ChevronRight, CalendarDays, Handshake, Megaphone, Music, CheckCircle2, Circle, DollarSign, MapPin,
} from "lucide-react";
import { fmtTime, fmtFee } from "@/components/ui";
import { typeOfStyle } from "@/lib/constants";

export const dynamic = "force-dynamic";

const DAY = 864e5;
const card = { background: "var(--card)", borderColor: "var(--border)" };
const fg = { color: "var(--fg)" };
const muted = { color: "var(--muted)" };
const fmt = (d: Date, o: Intl.DateTimeFormatOptions) => d.toLocaleDateString("en-US", { ...o, timeZone: "UTC" });
const day = (d: Date) => fmt(d, { weekday: "short", month: "short", day: "numeric" });

/** The performer's home page: what needs a reply, what's coming up, and gigs to apply for. */
export default async function PerformerDashboard() {
  const session = await auth();
  if (!session?.user?.id) redirect("/login");
  const artist = await db.artist.findUnique({
    where: { ownerId: session.user.id },
    include: { owner: { select: { cancellationStrikes: true } }, _count: { select: { samples: true } } },
  });
  if (!artist) redirect("/artist");

  const now = new Date();
  const today = new Date(now.toISOString().slice(0, 10));
  const in30 = new Date(today.getTime() + 30 * DAY);

  const [bookings, applications, openGigs, openDates] = await Promise.all([
    db.booking.findMany({
      where: { artistId: artist.id, date: { gte: today }, status: { in: ["PENDING", "COUNTERED", "CONFIRMED"] } },
      include: { venue: { select: { id: true, name: true, city: true, imageUrl: true } } },
      orderBy: [{ date: "asc" }, { startTime: "asc" }],
    }),
    db.gigApplication.findMany({
      where: { artistId: artist.id, status: { in: ["PENDING", "NEGOTIATING"] }, gigPost: { date: { gte: today } } },
      select: { status: true },
    }),
    // Open gigs near them they haven't applied to yet
    db.gigPost.findMany({
      where: {
        status: "OPEN",
        date: { gte: today },
        ...(artist.state ? { venue: { state: { equals: artist.state, mode: "insensitive" } } } : {}),
        applications: { none: { artistId: artist.id } },
      },
      include: { venue: { select: { id: true, name: true, city: true, imageUrl: true } } },
      orderBy: { date: "asc" },
      take: 30,
    }),
    db.availability.count({ where: { artistId: artist.id, status: "OPEN", date: { gte: today, lt: in30 } } }),
  ]);

  // Gigs that fit what they perform come first
  const myTypes = new Set(artist.genres.map(typeOfStyle).filter(Boolean));
  const fits = (styles: string[]) => styles.length === 0 || styles.some((s) => artist.genres.includes(s) || myTypes.has(typeOfStyle(s)));
  const suggested = [...openGigs.filter((g) => fits(g.genres)), ...openGigs.filter((g) => !fits(g.genres))].slice(0, 4);

  const confirmed = bookings.filter((b) => b.status === "CONFIRMED");
  const next30 = confirmed.filter((b) => b.date < in30);
  const earnings = next30.reduce((n, b) => n + (b.offeredFee ?? 0), 0);
  const myTurn = bookings.filter((b) => b.status === "PENDING");
  const waitingOnVenue = bookings.filter((b) => b.status === "COUNTERED").length;
  const negotiatingApps = applications.filter((a) => a.status === "NEGOTIATING").length;

  // Needs your attention
  const attention: { href: string; strong: string; text: string }[] = [
    ...myTurn.map((b) => {
      const offers = Array.isArray(b.history) ? (b.history as { action?: string }[]).filter((h) => h.action === "requested" || h.action === "countered" || h.action === "applied").length : 1;
      return {
        href: "/artist/bookings",
        strong: b.venue.name,
        text: offers > 1
          ? `made a new offer for ${day(b.date)}${b.offeredFee != null ? ` ($${b.offeredFee})` : ""}. Accept, counter or decline.`
          : `wants to book you on ${day(b.date)}${b.offeredFee != null ? ` for $${b.offeredFee}` : ""}. Accept, counter or decline.`,
      };
    }),
  ];
  if (artist.claimStatus === "PENDING") attention.push({ href: "/artist", strong: "Your profile is waiting for review.", text: "Venues can't find you until it's approved." });
  if (!artist.active) attention.push({ href: "/artist", strong: "Your profile is hidden.", text: "Contact support@connectlive.app to have it shown to venues again." });
  if (artist.owner.cancellationStrikes === 1) attention.push({ href: "/artist/bookings", strong: "You've used your one cancellation warning.", text: "Another cancelled booking will remove your account." });

  // Profile checklist: what makes venues more likely to book
  const checklist = [
    { done: !!artist.imageUrl, label: "Add a photo", href: "/artist" },
    { done: !!artist.bio && artist.bio.length >= 60, label: "Write a short bio", href: "/artist" },
    { done: artist.genres.length > 0, label: "Pick what you perform", href: "/artist" },
    { done: !!artist.city && !!artist.state, label: "Add your city and state", href: "/artist" },
    { done: artist.feeMin != null || artist.feeMax != null, label: "Set your fee range", href: "/artist" },
    { done: artist._count.samples > 0, label: "Upload an audio sample", href: "/artist/samples" },
    { done: openDates > 0, label: "Mark open dates on your calendar", href: "/artist/calendar" },
  ];
  const doneCount = checklist.filter((c) => c.done).length;

  const stats = [
    { label: "Shows, next 30 days", value: String(next30.length), sub: confirmed[0] ? `Next: ${day(confirmed[0].date)} at ${confirmed[0].venue.name}` : "None booked yet", href: "/artist/bookings", Icon: CalendarDays, cls: "bg-fuchsia-50 text-fuchsia-600" },
    { label: "Booked fees, next 30 days", value: earnings ? `$${earnings.toLocaleString()}` : "$0", sub: "Paid to you directly by venues", href: "/artist/bookings", Icon: DollarSign, cls: "bg-emerald-50 text-emerald-600" },
    { label: "Requests & offers", value: String(myTurn.length + negotiatingApps), sub: myTurn.length ? `${myTurn.length} waiting for your reply` : waitingOnVenue ? `${waitingOnVenue} waiting on venues` : "Nothing waiting on you", href: "/artist/bookings", Icon: Handshake, cls: "bg-amber-50 text-amber-600", alert: myTurn.length > 0 },
    { label: "Open gigs near you", value: String(openGigs.length), sub: applications.length ? `You've applied to ${applications.length}` : artist.state ? `In ${artist.state}` : "Add your state to see gigs", href: "/artist/gigs", Icon: Megaphone, cls: "bg-purple-50 text-purple-600" },
  ];

  return (
    <div className="p-8 max-w-5xl mx-auto">
      {/* Header */}
      <div className="flex items-start justify-between gap-4 mb-6">
        <div>
          <h1 className="text-2xl font-bold" style={fg}>{artist.name}</h1>
          <p className="mt-0.5 text-sm" style={muted}>{[artist.city, artist.state].filter(Boolean).join(", ") || "Performer"}</p>
        </div>
        <Link href="/artist/gigs" className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl font-semibold text-sm text-white bg-gradient-to-r from-purple-600 to-fuchsia-500 hover:opacity-90 shadow-md">
          <Megaphone className="w-4 h-4" /> Find gigs
        </Link>
      </div>

      {attention.length > 0 && (
        <div className="mb-6 rounded-2xl border border-amber-200 bg-amber-50 px-5 py-4">
          <p className="flex items-center gap-2 font-semibold text-amber-900 text-sm mb-2"><AlertCircle className="w-4 h-4" /> Needs your attention</p>
          <ul className="space-y-1.5">
            {attention.map((a, i) => (
              <li key={i}>
                <Link href={a.href} className="group flex items-center justify-between gap-3 text-sm text-amber-900 hover:underline">
                  <span><strong>{a.strong}</strong> {a.text}</span>
                  <ChevronRight className="w-4 h-4 flex-shrink-0 opacity-60 group-hover:opacity-100" />
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Key numbers */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        {stats.map((t) => (
          <Link key={t.label} href={t.href} className="rounded-2xl border shadow-sm px-5 py-4 hover:shadow-md transition-shadow" style={card}>
            <div className="flex items-center justify-between">
              <p className="text-sm" style={muted}>{t.label}</p>
              <span className={`w-8 h-8 rounded-lg flex items-center justify-center ${t.cls}`}><t.Icon className="w-4 h-4" /></span>
            </div>
            <p className="text-3xl font-bold mt-1" style={fg}>{t.value}</p>
            <p className={`text-xs mt-1 truncate ${t.alert ? "text-amber-700 font-medium" : ""}`} style={t.alert ? undefined : muted}>{t.sub}</p>
          </Link>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
        {/* Coming up */}
        <section className="lg:col-span-3 rounded-2xl border shadow-sm overflow-hidden" style={card}>
          <div className="flex items-center justify-between px-5 py-4 border-b" style={{ borderColor: "var(--border)" }}>
            <h2 className="font-semibold" style={fg}>Your shows &amp; requests</h2>
            <Link href="/artist/bookings" className="text-sm text-purple-600 hover:text-purple-700 font-medium inline-flex items-center gap-1">All bookings <ChevronRight className="w-3.5 h-3.5" /></Link>
          </div>
          {bookings.length === 0 ? (
            <div className="px-5 py-10 text-center">
              <CalendarDays className="w-8 h-8 mx-auto mb-2 opacity-25" style={muted} />
              <p className="text-sm" style={muted}>No shows or requests yet.</p>
              <Link href="/artist/gigs" className="mt-3 inline-block text-sm text-purple-600 hover:text-purple-700 font-medium">Apply for an open gig</Link>
            </div>
          ) : (
            <div className="p-3">
              {bookings.slice(0, 8).map((b) => (
                <Link key={b.id} href="/artist/bookings" className="flex items-center gap-3 rounded-xl px-2 py-2.5 hover:bg-purple-50/60 transition-colors">
                  <div className="w-12 flex-shrink-0 text-center">
                    <p className="text-[10px] font-semibold uppercase tracking-wide text-purple-600">{fmt(b.date, { weekday: "short" })}</p>
                    <p className="text-lg font-bold leading-tight" style={fg}>{fmt(b.date, { day: "numeric" })}</p>
                    <p className="text-[10px] uppercase" style={muted}>{fmt(b.date, { month: "short" })}</p>
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium truncate" style={fg}>{b.venue.name}</p>
                    <p className="text-xs truncate mt-0.5" style={muted}>
                      {fmtTime(b.status === "COUNTERED" ? b.counterStartTime ?? b.startTime : b.startTime)}
                      {b.endTime ? ` – ${fmtTime(b.endTime)}` : ""} · {b.venue.city}
                      {(b.status === "COUNTERED" ? b.counterFee : b.offeredFee) != null ? ` · $${b.status === "COUNTERED" ? b.counterFee : b.offeredFee}` : ""}
                    </p>
                  </div>
                  <span className={`text-xs px-2 py-0.5 rounded-full font-medium flex-shrink-0 whitespace-nowrap ${
                    b.status === "CONFIRMED" ? "bg-emerald-50 text-emerald-700" : b.status === "PENDING" ? "bg-amber-100 text-amber-800" : "bg-gray-100 text-gray-600"
                  }`}>
                    {b.status === "CONFIRMED" ? "Booked" : b.status === "PENDING" ? "Your turn" : "Waiting on venue"}
                  </span>
                </Link>
              ))}
            </div>
          )}
        </section>

        <div className="lg:col-span-2 space-y-6">
          {/* Profile strength */}
          {doneCount < checklist.length && (
            <section className="rounded-2xl border shadow-sm px-5 py-4" style={card}>
              <div className="flex items-center justify-between mb-2">
                <h2 className="font-semibold" style={fg}>Get booked more</h2>
                <span className="text-xs font-medium" style={muted}>{doneCount} of {checklist.length} done</span>
              </div>
              <div className="h-1.5 rounded-full bg-purple-100 overflow-hidden mb-3">
                <div className="h-full rounded-full bg-purple-500" style={{ width: `${Math.round((doneCount / checklist.length) * 100)}%` }} />
              </div>
              <ul className="space-y-1.5">
                {checklist.map((c) => (
                  <li key={c.label}>
                    {c.done ? (
                      <span className="flex items-center gap-2 text-sm" style={muted}><CheckCircle2 className="w-4 h-4 text-emerald-600" /><span className="line-through">{c.label}</span></span>
                    ) : (
                      <Link href={c.href} className="flex items-center gap-2 text-sm hover:text-purple-700" style={fg}><Circle className="w-4 h-4 text-purple-400" />{c.label}</Link>
                    )}
                  </li>
                ))}
              </ul>
            </section>
          )}

          {/* Gigs for you */}
          <section className="rounded-2xl border shadow-sm overflow-hidden" style={card}>
            <div className="flex items-center justify-between px-5 py-4 border-b" style={{ borderColor: "var(--border)" }}>
              <h2 className="font-semibold" style={fg}>Gigs for you</h2>
              <Link href="/artist/gigs" className="text-sm text-purple-600 hover:text-purple-700 font-medium inline-flex items-center gap-1">All open gigs <ChevronRight className="w-3.5 h-3.5" /></Link>
            </div>
            {suggested.length === 0 ? (
              <div className="px-5 py-8 text-center">
                <Music className="w-8 h-8 mx-auto mb-2 opacity-25" style={muted} />
                <p className="text-sm" style={muted}>No new gigs near you right now. We&apos;ll email you when one is posted.</p>
              </div>
            ) : (
              <ul>
                {suggested.map((g, i) => (
                  <li key={g.id} className={`px-5 py-3 ${i > 0 ? "border-t" : ""}`} style={{ borderColor: "var(--border)" }}>
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-sm font-medium truncate" style={fg}>{g.title}</p>
                        <p className="text-xs mt-0.5 truncate" style={muted}>
                          <Link href={`/artist/venues/${g.venue.id}?gig=${g.id}`} className="hover:text-purple-700 hover:underline"><MapPin className="w-3 h-3 inline -mt-0.5" /> {g.venue.name}</Link>
                          {" · "}{day(g.date)}{fmtFee(g.budgetMin, g.budgetMax) ? ` · ${fmtFee(g.budgetMin, g.budgetMax)}` : ""}
                        </p>
                      </div>
                      <Link href={`/artist/gigs?apply=${g.id}`} className="text-xs font-semibold px-3 py-1.5 rounded-lg text-white bg-gradient-to-r from-purple-600 to-fuchsia-500 hover:opacity-90 flex-shrink-0">Apply</Link>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
