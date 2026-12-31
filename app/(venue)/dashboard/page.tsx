import { auth } from "@/auth";
import { db } from "@/lib/db";
import { redirect } from "next/navigation";
import { DashboardView, type ComingUpItem, type DashboardData, type StatTile } from "@/components/dashboard/DashboardView";
import { activeVenueKey } from "@/lib/active-venue";

export const dynamic = "force-dynamic";

const DAY = 864e5;
const dayShort = (d: Date) => d.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", timeZone: "UTC" });

export default async function DashboardPage() {
  const session = await auth();
  if (!session?.user?.id) redirect("/login");

  const venue = await db.venue.findUnique({ where: { id: await activeVenueKey(session.user.id) } });

  if (!venue) {
    // Self-heal accounts left as VENUE_OWNER without a venue (e.g. venue deleted
    // by an admin). Otherwise /onboarding sends them straight back here — a loop.
    await db.user.updateMany({
      where: { id: session.user.id, role: "VENUE_OWNER" },
      data: { role: "USER" },
    });
    redirect("/onboarding");
  }

  const now = new Date();
  const today = new Date(now.toISOString().slice(0, 10)); // dates are stored as UTC midnight
  const in14 = new Date(today.getTime() + 14 * DAY);
  const in30 = new Date(today.getTime() + 30 * DAY);
  const in7 = new Date(today.getTime() + 7 * DAY);
  const liveIncentive = { venueId: venue.id, status: "ACTIVE" as const, startAt: { lte: now }, OR: [{ endAt: null }, { endAt: { gte: now } }] };

  const [events, bookings, gigs, incentives, activeIncentives, eventsNext30, showsNext30, expiring] = await Promise.all([
    db.event.findMany({ where: { venueId: venue.id, status: { in: ["UPCOMING", "LIVE"] }, date: { gte: today, lt: in14 } }, orderBy: [{ date: "asc" }, { startTime: "asc" }] }),
    db.booking.findMany({
      where: { venueId: venue.id, status: { in: ["CONFIRMED", "PENDING", "COUNTERED"] }, date: { gte: today } },
      include: { artist: { select: { name: true } } },
      orderBy: { date: "asc" },
    }),
    db.gigPost.findMany({
      where: { venueId: venue.id, status: "OPEN", date: { gte: today } },
      include: { _count: { select: { applications: { where: { status: "PENDING" } } } } },
      orderBy: { date: "asc" },
    }),
    // Live incentives first (ending soonest), then ones scheduled to start.
    db.incentive.findMany({
      where: { venueId: venue.id, status: "ACTIVE", OR: [{ endAt: null }, { endAt: { gte: now } }] },
      orderBy: [{ startAt: "asc" }],
      take: 20,
    }),
    db.incentive.count({ where: liveIncentive }),
    db.event.count({ where: { venueId: venue.id, status: { in: ["UPCOMING", "LIVE"] }, date: { gte: today, lt: in30 } } }),
    db.booking.count({ where: { venueId: venue.id, status: "CONFIRMED", date: { gte: today, lt: in30 } } }),
    db.incentive.findMany({ where: { ...liveIncentive, endAt: { gte: now, lte: new Date(now.getTime() + 3 * DAY) } }, select: { id: true, title: true, endAt: true } }),
  ]);

  const day = (d: Date) => d.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", timeZone: "UTC" });

  // Needs your attention
  const attention: DashboardData["attention"] = [
    ...bookings.filter((b) => b.status === "COUNTERED").map((b) => ({
      key: `c-${b.id}`, href: "/bookings", strong: b.artist.name, text: `suggested different terms for ${day(b.date)}. Review it.`,
    })),
    ...gigs.filter((g) => g._count.applications > 0).map((g) => ({
      key: `g-${g.id}`, href: "/gigs", strong: `${g._count.applications} applicant${g._count.applications === 1 ? "" : "s"}`, text: `for ${g.title} on ${day(g.date)}. Pick who plays.`,
    })),
    ...expiring.map((i) => ({
      key: `i-${i.id}`, href: "/incentives", strong: i.title, text: `ends ${day(i.endAt!)}. Extend it or plan the next one.`,
    })),
  ];

  // Coming up: one list. A confirmed performer show already has its own event,
  // so that event is shown once, as the performer row.
  const bookedEventIds = new Set(bookings.map((b) => b.eventId).filter(Boolean));
  const items: ComingUpItem[] = [
    ...events.filter((e) => !bookedEventIds.has(e.id)).map((e) => ({
      id: e.id, kind: "EVENT" as const, date: e.date, startTime: e.startTime, endTime: e.endTime, title: e.title,
      detail: e.coverCharge && e.coverCharge > 0 ? `$${e.coverCharge} cover` : "Free", href: "/events",
    })),
    ...bookings.filter((b) => b.date < in14).map((b) => ({
      id: b.id, kind: "PERFORMER" as const, date: b.date, startTime: b.startTime, endTime: b.endTime, title: b.artist.name,
      detail: b.offeredFee != null ? `$${b.offeredFee}` : "", href: "/bookings", status: b.status as ComingUpItem["status"],
    })),
    ...gigs.filter((g) => g.date < in14).map((g) => ({
      id: g.id, kind: "GIG" as const, date: g.date, startTime: g.startTime, endTime: g.endTime, title: g.title,
      detail: "Looking for a performer", href: "/gigs", applicants: g._count.applications,
    })),
  ].sort((a, b) => a.date.getTime() - b.date.getTime() || a.startTime.localeCompare(b.startTime));

  const MAX = 8;
  const waiting = bookings.filter((b) => b.status === "PENDING").length;
  const countered = bookings.filter((b) => b.status === "COUNTERED").length;
  const applicants = gigs.reduce((n, g) => n + g._count.applications, 0);
  const endingThisWeek = incentives.filter((i) => i.startAt <= now && i.endAt && i.endAt < in7).length;
  const startingSoon = incentives.filter((i) => i.startAt > now && i.startAt < in7).length;
  const nextEvent = items.find((i) => i.kind !== "GIG");

  // Venues that have never booked a performer or posted a gig don't see the
  // live-music tiles, so the dashboard fits venues that don't book music.
  const usesLiveMusic = bookings.length > 0 || gigs.length > 0 ||
    (await db.booking.count({ where: { venueId: venue.id } })) + (await db.gigPost.count({ where: { venueId: venue.id } })) > 0;

  const allStats: StatTile[] = [
    {
      key: "events", label: "Events, next 30 days", value: eventsNext30, href: "/events",
      sub: nextEvent ? `Next: ${dayShort(nextEvent.date)} · ${nextEvent.title}` : "Nothing scheduled",
    },
    {
      key: "shows", label: "Performers booked", value: showsNext30, href: "/bookings",
      sub: countered ? `${countered} counter offer${countered === 1 ? "" : "s"} to review` : waiting ? `${waiting} waiting for a reply` : "Next 30 days",
      alert: countered > 0,
    },
    {
      key: "gigs", label: "Open gigs", value: gigs.length, href: "/gigs",
      sub: applicants ? `${applicants} applicant${applicants === 1 ? "" : "s"} to review` : gigs.length ? "No applicants yet" : "Post one to find a performer",
      alert: applicants > 0,
    },
    {
      key: "incentives", label: "Live incentives", value: activeIncentives, href: "/incentives",
      sub: endingThisWeek ? `${endingThisWeek} ending this week` : startingSoon ? `${startingSoon} starting this week` : "None ending this week",
      alert: endingThisWeek > 0,
    },
  ];
  const stats = usesLiveMusic ? allStats : allStats.filter((t) => t.key === "events" || t.key === "incentives");

  const live = incentives.filter((i) => i.startAt <= now).sort((a, b) => (a.endAt?.getTime() ?? Infinity) - (b.endAt?.getTime() ?? Infinity));
  const scheduled = incentives.filter((i) => i.startAt > now);

  const data: DashboardData = {
    venue: { name: venue.name, address: venue.address, city: venue.city, state: venue.state, zip: venue.zip },
    attention,
    stats,
    comingUp: items.slice(0, MAX),
    comingUpMore: Math.max(0, items.length - MAX),
    incentives: [...live, ...scheduled].slice(0, 5).map((i) => ({
      id: i.id, title: i.title, category: i.category, validTimes: i.validTimes, startAt: i.startAt, endsAt: i.endAt, scheduled: i.startAt > now,
    })),
  };

  return <DashboardView data={data} />;
}
