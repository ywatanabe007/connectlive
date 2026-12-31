import { auth } from "@/auth";
import { db } from "@/lib/db";
import { visibleArtistWhere } from "@/lib/artist";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft, MapPin, Users, Clock, Car, ExternalLink, CalendarDays, Music, CheckCircle2 } from "lucide-react";
import { Card, fmtDate, fmtTime, fmtFee } from "@/components/ui";
import { SamplePlayer } from "@/components/SamplePlayer";
import { activeVenueKey } from "@/lib/active-venue";

export const dynamic = "force-dynamic";

/** A performer's full profile, as venues see it (from Find Musicians or a gig applicant). */
export default async function PerformerProfilePage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ from?: string }>;
}) {
  const { id } = await params;
  const { from } = await searchParams;
  const session = await auth();
  if (!session?.user?.id) redirect("/login");
  const venue = await db.venue.findUnique({ where: { id: await activeVenueKey(session.user.id) }, select: { id: true } });
  if (!venue) redirect("/onboarding");

  const today = new Date(new Date().toISOString().slice(0, 10));
  const in60 = new Date(today.getTime() + 60 * 864e5);

  const a = await db.artist.findFirst({
    where: { id, ...visibleArtistWhere },
    include: {
      samples: { orderBy: { createdAt: "asc" } },
      gigs: { where: { status: "UPCOMING", date: { gte: today } }, orderBy: { date: "asc" }, take: 6 },
      availability: { where: { status: "OPEN", date: { gte: today, lte: in60 } }, orderBy: { date: "asc" }, take: 20 },
    },
  });
  if (!a) notFound();

  const [showsPlayed, withThisVenue] = await Promise.all([
    // Shows booked and played through ConnectLive
    db.booking.count({ where: { artistId: a.id, status: "CONFIRMED", date: { lt: today } } }),
    db.booking.findMany({
      where: { artistId: a.id, venueId: venue.id, status: { in: ["CONFIRMED", "PENDING", "COUNTERED"] } },
      orderBy: { date: "desc" },
      take: 5,
      select: { id: true, date: true, status: true },
    }),
  ]);

  const back = from === "gigs" ? { href: "/gigs", label: "Back to open gigs" }
    : from === "bookings" ? { href: "/bookings", label: "Back to bookings" }
    : from === "events" ? { href: "/events", label: "Back to events" }
    : { href: "/musicians", label: "Back to Find performers" };
  const fee = fmtFee(a.feeMin, a.feeMax);
  const links = [
    ["Spotify", a.spotifyUrl], ["Apple Music", a.appleMusicUrl], ["YouTube", a.youtubeUrl],
    ["Instagram", a.instagramUrl], ["Website", a.websiteUrl],
  ].filter(([, u]) => u) as [string, string][];
  const muted = { color: "var(--muted)" };
  const fg = { color: "var(--fg)" };

  return (
    <div className="p-8 max-w-3xl mx-auto">
      <Link href={back.href} className="inline-flex items-center gap-1.5 text-sm text-purple-600 hover:text-purple-700 font-medium mb-5">
        <ArrowLeft className="w-4 h-4" /> {back.label}
      </Link>

      {/* Header */}
      <div className="rounded-2xl border overflow-hidden shadow-sm mb-4" style={{ background: "var(--card)", borderColor: "var(--border)" }}>
        {a.imageUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={a.imageUrl} alt={a.name} className="w-full aspect-[3/2] object-cover" />
        ) : (
          <div className="w-full h-32 bg-gradient-to-r from-purple-600 to-fuchsia-500 flex items-center justify-center">
            <Music className="w-10 h-10 text-white/80" />
          </div>
        )}
        <div className="p-6">
          <div className="flex items-start justify-between gap-3 flex-wrap">
            <h1 className="text-2xl font-bold" style={fg}>{a.name}</h1>
            {fee && <span className="text-lg font-semibold text-purple-700">{fee}</span>}
          </div>
          <div className="flex flex-wrap gap-x-4 gap-y-1.5 text-sm mt-2" style={muted}>
            {(a.city || a.state) && <span className="inline-flex items-center gap-1"><MapPin className="w-4 h-4" />{[a.city, a.state].filter(Boolean).join(", ")}</span>}
            {a.travelRadiusMiles && <span className="inline-flex items-center gap-1"><Car className="w-4 h-4" />Travels up to {a.travelRadiusMiles} mi</span>}
            {a.groupSize && <span className="inline-flex items-center gap-1"><Users className="w-4 h-4" />{a.groupSize}</span>}
            {a.setLengths && <span className="inline-flex items-center gap-1"><Clock className="w-4 h-4" />Sets: {a.setLengths}</span>}
          </div>
          {a.genres.length > 0 && (
            <div className="flex flex-wrap gap-1.5 mt-3">
              {a.genres.map((g) => <span key={g} className="text-xs px-2.5 py-1 rounded-full bg-purple-50 text-purple-700 font-medium">{g}</span>)}
            </div>
          )}
          <p className="text-sm mt-4 inline-flex items-center gap-1.5" style={muted}>
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
            {showsPlayed > 0 ? `${showsPlayed} show${showsPlayed === 1 ? "" : "s"} played through ConnectLive` : "New to ConnectLive"}
          </p>
          {links.length > 0 && (
            <div className="flex flex-wrap gap-4 mt-4 text-sm">
              {links.map(([label, u]) => (
                <a key={label} href={u} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-purple-600 hover:underline font-medium">{label}<ExternalLink className="w-3.5 h-3.5" /></a>
              ))}
            </div>
          )}
        </div>
      </div>

      {withThisVenue.length > 0 && (
        <Card>
          <h2 className="font-semibold mb-2" style={fg}>With your venue</h2>
          <ul className="text-sm space-y-1" style={fg}>
            {withThisVenue.map((b) => (
              <li key={b.id}>
                <Link href="/bookings" className="hover:underline">
                  {fmtDate(b.date)} · {b.status === "CONFIRMED" ? (b.date < today ? "Played" : "Booked") : b.status === "COUNTERED" ? "Counter offer waiting for you" : "Waiting for their response"}
                </Link>
              </li>
            ))}
          </ul>
        </Card>
      )}

      <Card>
        <h2 className="font-semibold mb-2" style={fg}>About</h2>
        {a.bio ? <p className="text-sm whitespace-pre-line" style={fg}>{a.bio}</p> : <p className="text-sm" style={muted}>This performer hasn&apos;t written a bio yet.</p>}
      </Card>

      <Card>
        <h2 className="font-semibold mb-3" style={fg}>Music samples</h2>
        {a.samples.length === 0 ? (
          <p className="text-sm" style={muted}>No samples uploaded yet.</p>
        ) : (
          <div className="space-y-3">
            {a.samples.map((s) => (
              <div key={s.id}>
                <p className="text-sm font-medium mb-1" style={fg}>{s.title}{s.genre ? <span className="font-normal" style={muted}> · {s.genre}</span> : null}</p>
                <SamplePlayer url={s.url} />
              </div>
            ))}
          </div>
        )}
      </Card>

      <div className="grid sm:grid-cols-2 gap-4">
        <Card>
          <h2 className="font-semibold mb-2 inline-flex items-center gap-1.5" style={fg}><CalendarDays className="w-4 h-4" /> Upcoming shows</h2>
          {a.gigs.length === 0 ? (
            <p className="text-sm" style={muted}>None listed.</p>
          ) : (
            <ul className="text-sm space-y-1.5" style={fg}>
              {a.gigs.map((g) => (
                <li key={g.id}>
                  <span className="font-medium">{fmtDate(g.date)}</span> · {fmtTime(g.startTime)}
                  <span className="block text-xs" style={muted}>{g.venueName}{g.city ? `, ${g.city}` : ""}</span>
                </li>
              ))}
            </ul>
          )}
        </Card>
        <Card>
          <h2 className="font-semibold mb-2 inline-flex items-center gap-1.5" style={fg}><CalendarDays className="w-4 h-4" /> Open dates (next 60 days)</h2>
          {a.availability.length === 0 ? (
            <p className="text-sm" style={muted}>No open dates marked. You can still send a request.</p>
          ) : (
            <div className="flex flex-wrap gap-1.5">
              {a.availability.map((d) => (
                <span key={d.id} className="text-xs px-2 py-1 rounded-lg bg-emerald-50 text-emerald-700">{fmtDate(d.date).replace(/, \d{4}$/, "")}</span>
              ))}
            </div>
          )}
        </Card>
      </div>

      <div className="mt-2">
        <Link href={`/musicians?q=${encodeURIComponent(a.name)}`} className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl font-semibold text-white bg-gradient-to-r from-purple-600 to-fuchsia-500 hover:opacity-90 transition-all shadow-md">
          Request a booking
        </Link>
      </div>
    </div>
  );
}
