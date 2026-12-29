import { auth } from "@/auth";
import { db } from "@/lib/db";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { MapPin, Phone, Globe, Clock, Music, CalendarDays, Send, Users, ExternalLink } from "lucide-react";
import { Card, fmtDate, fmtTime, fmtFee } from "@/components/ui";
import { DAYS_OF_WEEK, type BusinessHours } from "@/lib/constants";
import { BackButton } from "./BackButton";

export const dynamic = "force-dynamic";

const DAY = 864e5;

/** A venue's profile as performers see it, so they can check a venue out before applying. */
export default async function VenueProfileForPerformers({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ gig?: string }>;
}) {
  const { id } = await params;
  const { gig } = await searchParams;
  const session = await auth();
  if (!session?.user?.id) redirect("/login");
  const artist = await db.artist.findUnique({ where: { ownerId: session.user.id }, select: { id: true } });

  const today = new Date(new Date().toISOString().slice(0, 10));
  const venue = await db.venue.findFirst({
    where: { id, active: true },
    include: {
      gigPosts: {
        where: { status: "OPEN", date: { gte: today } },
        orderBy: { date: "asc" },
        include: { applications: artist ? { where: { artistId: artist.id }, select: { status: true } } : false },
      },
      events: {
        where: { status: { in: ["UPCOMING", "LIVE"] }, date: { gte: today, lt: new Date(today.getTime() + 60 * DAY) } },
        orderBy: [{ date: "asc" }, { startTime: "asc" }],
        take: 6,
      },
    },
  });
  if (!venue) notFound();

  // Their live-music track record on ConnectLive
  const [played, gigHistory] = await Promise.all([
    db.booking.findMany({
      where: { venueId: venue.id, status: "CONFIRMED" },
      orderBy: { date: "desc" },
      take: 50,
      select: { date: true, offeredFee: true, artist: { select: { name: true, genres: true } } },
    }),
    db.gigPost.findMany({ where: { venueId: venue.id }, select: { genres: true }, take: 100 }),
  ]);
  const pastShows = played.filter((b) => b.date < today);
  const upcomingShows = played.filter((b) => b.date >= today).reverse();
  const genreCount = new Map<string, number>();
  for (const g of [...gigHistory.flatMap((p) => p.genres), ...played.flatMap((b) => b.artist.genres)]) {
    genreCount.set(g, (genreCount.get(g) ?? 0) + 1);
  }
  const genres = [...genreCount.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8).map(([g]) => g);
  const fees = played.map((b) => b.offeredFee).filter((f): f is number => f != null);
  const feeRange = fees.length ? fmtFee(Math.min(...fees), Math.max(...fees)) : null;

  const fullAddress = `${venue.address}, ${venue.city}, ${venue.state} ${venue.zip}`;
  const mapQuery = encodeURIComponent(venue.lat && venue.lng ? `${venue.lat},${venue.lng}` : fullAddress);
  const hours = venue.businessHours as BusinessHours | null;
  const muted = { color: "var(--muted)" };
  const fg = { color: "var(--fg)" };
  const applyHref = (postId: string) => `/artist/gigs?apply=${postId}`;
  const thisGig = venue.gigPosts.find((p) => p.id === gig);

  return (
    <div className="p-8 max-w-3xl mx-auto">
      <BackButton />

      {/* Header */}
      <div className="rounded-2xl border overflow-hidden shadow-sm mb-4" style={{ background: "var(--card)", borderColor: "var(--border)" }}>
        {venue.imageUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={venue.imageUrl} alt={venue.name} className="w-full h-60 object-cover" />
        ) : (
          <div className="w-full h-28 bg-gradient-to-r from-purple-600 to-fuchsia-500" />
        )}
        <div className="p-6">
          <div className="flex items-start justify-between gap-3 flex-wrap">
            <div>
              <h1 className="text-2xl font-bold" style={fg}>{venue.name}</h1>
              <p className="text-sm mt-1" style={muted}>{[venue.businessType, venue.experienceCategory].filter(Boolean).join(" · ")}</p>
            </div>
            {thisGig && (!thisGig.applications?.length || thisGig.applications[0].status === "WITHDRAWN") && (
              <Link href={applyHref(thisGig.id)} className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl font-semibold text-white bg-gradient-to-r from-purple-600 to-fuchsia-500 hover:opacity-90 shadow-md">
                <Send className="w-4 h-4" /> Apply for {thisGig.title}
              </Link>
            )}
          </div>
          <div className="flex flex-wrap gap-x-5 gap-y-1.5 text-sm mt-3" style={muted}>
            <span className="inline-flex items-center gap-1"><MapPin className="w-4 h-4" />{fullAddress}</span>
            {venue.phone && <a href={`tel:${venue.phone}`} className="inline-flex items-center gap-1 hover:text-purple-700"><Phone className="w-4 h-4" />{venue.phone}</a>}
            {venue.website && (
              <a href={venue.website.startsWith("http") ? venue.website : `https://${venue.website}`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 hover:text-purple-700">
                <Globe className="w-4 h-4" />Website <ExternalLink className="w-3 h-3" />
              </a>
            )}
            {venue.groupFriendly && <span className="inline-flex items-center gap-1"><Users className="w-4 h-4" />Group friendly</span>}
          </div>
          {venue.description && <p className="text-sm mt-4 whitespace-pre-line" style={fg}>{venue.description}</p>}
        </div>
      </div>

      {/* Live music at this venue */}
      <Card>
        <h2 className="font-semibold mb-3 inline-flex items-center gap-1.5" style={fg}><Music className="w-4 h-4 text-fuchsia-600" /> Live music here</h2>
        <div className="grid sm:grid-cols-3 gap-3 text-sm">
          <div className="rounded-xl px-3 py-2.5" style={{ background: "var(--bg)" }}>
            <p className="text-xs" style={muted}>Shows booked on ConnectLive</p>
            <p className="text-xl font-bold" style={fg}>{played.length}</p>
          </div>
          <div className="rounded-xl px-3 py-2.5" style={{ background: "var(--bg)" }}>
            <p className="text-xs" style={muted}>Fees paid to performers</p>
            <p className="text-xl font-bold" style={fg}>{feeRange ?? "—"}</p>
          </div>
          <div className="rounded-xl px-3 py-2.5" style={{ background: "var(--bg)" }}>
            <p className="text-xs" style={muted}>Open gigs</p>
            <p className="text-xl font-bold" style={fg}>{venue.gigPosts.length}</p>
          </div>
        </div>
        {genres.length > 0 && (
          <div className="mt-3">
            <p className="text-xs mb-1.5" style={muted}>Styles they book</p>
            <div className="flex flex-wrap gap-1.5">{genres.map((g) => <span key={g} className="text-xs px-2.5 py-1 rounded-full bg-purple-50 text-purple-700">{g}</span>)}</div>
          </div>
        )}
        {(pastShows.length > 0 || upcomingShows.length > 0) && (
          <p className="text-xs mt-3" style={muted}>
            {upcomingShows.length > 0 && <>Coming up: {upcomingShows.slice(0, 3).map((b) => `${b.artist.name} (${fmtDate(b.date).replace(/, \d{4}$/, "")})`).join(", ")}. </>}
            {pastShows.length > 0 && <>Recently played: {[...new Set(pastShows.map((b) => b.artist.name))].slice(0, 4).join(", ")}.</>}
          </p>
        )}
      </Card>

      {/* Open gigs at this venue */}
      {venue.gigPosts.length > 0 && (
        <Card>
          <h2 className="font-semibold mb-2" style={fg}>Open gigs at {venue.name}</h2>
          <ul className="divide-y" style={{ borderColor: "var(--border)" }}>
            {venue.gigPosts.map((p) => {
              const applied = p.applications?.[0] && p.applications[0].status !== "WITHDRAWN";
              return (
                <li key={p.id} className="py-2.5 flex items-center justify-between gap-3 border-t first:border-t-0" style={{ borderColor: "var(--border)" }}>
                  <div className="min-w-0">
                    <p className="text-sm font-medium truncate" style={fg}>{p.title}</p>
                    <p className="text-xs" style={muted}>
                      {fmtDate(p.date)} · {fmtTime(p.startTime)}{p.endTime ? `–${fmtTime(p.endTime)}` : ""}
                      {fmtFee(p.budgetMin, p.budgetMax) ? ` · Budget ${fmtFee(p.budgetMin, p.budgetMax)}` : ""}
                    </p>
                  </div>
                  {applied ? (
                    <span className="text-xs px-2.5 py-1 rounded-full font-medium bg-amber-50 text-amber-700 flex-shrink-0">Applied</span>
                  ) : (
                    <Link href={applyHref(p.id)} className="text-xs font-semibold px-3 py-1.5 rounded-lg text-white bg-gradient-to-r from-purple-600 to-fuchsia-500 hover:opacity-90 flex-shrink-0">Apply</Link>
                  )}
                </li>
              );
            })}
          </ul>
        </Card>
      )}

      <div className="grid sm:grid-cols-2 gap-4">
        {/* Map */}
        <Card>
          <h2 className="font-semibold mb-2 inline-flex items-center gap-1.5" style={fg}><MapPin className="w-4 h-4" /> Location</h2>
          <iframe
            title={`Map of ${venue.name}`}
            src={`https://maps.google.com/maps?q=${mapQuery}&z=15&output=embed`}
            className="w-full h-48 rounded-xl border-0"
            loading="lazy"
          />
          <a href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(fullAddress)}`} target="_blank" rel="noreferrer" className="mt-2 inline-flex items-center gap-1 text-xs font-medium text-purple-600 hover:underline">
            Open in Google Maps <ExternalLink className="w-3 h-3" />
          </a>
        </Card>

        {/* Hours and upcoming events */}
        <Card>
          {hours && hours.monday && (
            <>
              <h2 className="font-semibold mb-2 inline-flex items-center gap-1.5" style={fg}><Clock className="w-4 h-4" /> Hours</h2>
              <ul className="text-xs space-y-0.5 mb-4" style={fg}>
                {DAYS_OF_WEEK.map((d) => (
                  <li key={d} className="flex justify-between gap-3">
                    <span className="capitalize" style={muted}>{d}</span>
                    <span>{hours[d]?.closed ? "Closed" : `${fmtTime(hours[d].open)} – ${fmtTime(hours[d].close)}`}</span>
                  </li>
                ))}
              </ul>
            </>
          )}
          <h2 className="font-semibold mb-2 inline-flex items-center gap-1.5" style={fg}><CalendarDays className="w-4 h-4" /> Upcoming events</h2>
          {venue.events.length === 0 ? (
            <p className="text-sm" style={muted}>None listed.</p>
          ) : (
            <ul className="text-sm space-y-1.5" style={fg}>
              {venue.events.map((e) => (
                <li key={e.id}><span className="font-medium">{e.title}</span><span className="block text-xs" style={muted}>{fmtDate(e.date)} · {fmtTime(e.startTime)}</span></li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </div>
  );
}
