import { auth } from "@/auth";
import { db } from "@/lib/db";
import { redirect } from "next/navigation";
import { DashboardView, type ComingUpItem, type DashboardData } from "@/components/dashboard/DashboardView";

export const dynamic = "force-dynamic";

const DAY = 864e5;

export default async function DashboardPage() {
  const session = await auth();
  if (!session?.user?.id) redirect("/login");

  const venue = await db.venue.findUnique({ where: { ownerId: session.user.id } });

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
  const monthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
  const liveIncentive = { venueId: venue.id, status: "ACTIVE" as const, startAt: { lte: now }, OR: [{ endAt: null }, { endAt: { gte: now } }] };

  const [events, bookings, gigs, incentives, activeIncentives, redemptionsThisMonth, showsNext30, expiring] = await Promise.all([
    db.event.findMany({ where: { venueId: venue.id, status: { in: ["UPCOMING", "LIVE"] }, date: { gte: today, lt: in14 } }, orderBy: { date: "asc" } }),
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
    db.incentive.findMany({ where: liveIncentive, orderBy: [{ endAt: { sort: "asc", nulls: "last" } }], take: 5 }),
    db.incentive.count({ where: liveIncentive }),
    db.redemption.count({ where: { incentive: { venueId: venue.id }, redeemedAt: { gte: monthStart } } }),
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
  const data: DashboardData = {
    venue: { name: venue.name, city: venue.city, state: venue.state },
    attention,
    stats: { redemptionsThisMonth, showsNext30, activeIncentives },
    comingUp: items.slice(0, MAX),
    comingUpMore: Math.max(0, items.length - MAX),
    incentives: incentives.map((i) => ({ id: i.id, title: i.title, category: i.category, redemptions: i.redemptionCount, max: i.maxRedemptions, endsAt: i.endAt })),
  };

  return <DashboardView data={data} />;
}
