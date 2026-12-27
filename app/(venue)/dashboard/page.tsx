import { auth } from "@/auth";
import { db } from "@/lib/db";
import { redirect } from "next/navigation";
import Link from "next/link";
import { Zap, Calendar, TrendingUp, Plus, ChevronRight, Music, Megaphone, AlertCircle, Search } from "lucide-react";
import { StatusBadge } from "@/components/StatusBadge";
import { fmtTime } from "@/components/ui";

export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  const session = await auth();
  if (!session?.user?.id) redirect("/login");

  const venue = await db.venue.findUnique({
    where: { ownerId: session.user.id },
    include: {
      incentives: {
        where: { status: "ACTIVE" },
        include: { redemptions: true },
        orderBy: { startAt: "asc" },
      },
      events: {
        where: {
          status: { in: ["UPCOMING", "LIVE"] },
          date: { gte: new Date() },
        },
        orderBy: { date: "asc" },
        take: 5,
      },
    },
  });

  if (!venue) {
    // Self-heal accounts left as VENUE_OWNER without a venue (e.g. venue deleted
    // by an admin). Otherwise /onboarding sends them straight back here — a loop.
    await db.user.updateMany({
      where: { id: session.user.id, role: "VENUE_OWNER" },
      data: { role: "USER" },
    });
    redirect("/onboarding");
  }

  // Live music: bookings with performers and posted gigs
  const today = new Date(new Date().toISOString().slice(0, 10));
  const weekAgo = new Date(Date.now() - 7 * 864e5);
  const [performerBookings, openGigs] = await Promise.all([
    // Every upcoming booking with a performer, whatever its status, plus any the
    // performer declined in the last week, so the venue sees where each one stands.
    db.booking.findMany({
      where: {
        venueId: venue.id,
        date: { gte: today },
        OR: [
          { status: { in: ["CONFIRMED", "PENDING", "COUNTERED"] } },
          { status: "DECLINED", updatedAt: { gte: weekAgo } },
        ],
      },
      include: { artist: { select: { name: true, imageUrl: true, genres: true } } },
      orderBy: { date: "asc" },
    }),
    db.gigPost.findMany({
      where: { venueId: venue.id, status: "OPEN", date: { gte: today } },
      include: { _count: { select: { applications: { where: { status: "PENDING" } } } } },
      orderBy: { date: "asc" },
    }),
  ]);
  const bookedShows = performerBookings.filter((b) => b.status === "CONFIRMED");
  const counterOffers = performerBookings.filter((b) => b.status === "COUNTERED");
  const waitingCount = performerBookings.filter((b) => b.status === "PENDING").length;
  const newApplicants = openGigs.reduce((sum, g) => sum + g._count.applications, 0);
  const dayLabel = (d: Date) => d.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", timeZone: "UTC" });

  const activeIncentivesCount = venue.incentives.length;
  const totalRedemptions = venue.incentives.reduce(
    (sum, i) => sum + i.redemptions.length,
    0
  );
  const upcomingEventsCount = venue.events.length;

  return (
    <div className="p-8 max-w-6xl mx-auto">
      {/* Header */}
      <div className="mb-8">
        <h1 className="text-2xl font-bold" style={{ color: "var(--fg)" }}>
          Dashboard
        </h1>
        <p className="mt-1 text-sm" style={{ color: "var(--muted)" }}>
          {venue.name} · {venue.city}, {venue.state}
        </p>
      </div>

      {/* Needs your attention */}
      {(counterOffers.length > 0 || newApplicants > 0) && (
        <div className="mb-6 rounded-2xl border border-amber-200 bg-amber-50 px-5 py-4">
          <p className="flex items-center gap-2 font-semibold text-amber-900 text-sm mb-2">
            <AlertCircle className="w-4 h-4" /> Needs your attention
          </p>
          <ul className="space-y-1.5 text-sm text-amber-900">
            {counterOffers.map((b) => (
              <li key={b.id}>
                <Link href="/bookings" className="hover:underline">
                  <strong>{b.artist.name}</strong> suggested different terms for {dayLabel(b.date)} · review it
                </Link>
              </li>
            ))}
            {newApplicants > 0 && (
              <li>
                <Link href="/gigs" className="hover:underline">
                  <strong>{newApplicants} new applicant{newApplicants === 1 ? "" : "s"}</strong> for your open gigs · pick who plays
                </Link>
              </li>
            )}
          </ul>
        </div>
      )}

      {/* Stats row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4 mb-8">
        {[
          {
            label: "Active Incentives",
            value: activeIncentivesCount,
            icon: Zap,
            iconBg: "bg-purple-100",
            iconColor: "text-purple-600",
            href: "/incentives",
          },
          {
            label: "Total Redemptions",
            value: totalRedemptions,
            icon: TrendingUp,
            iconBg: "bg-emerald-100",
            iconColor: "text-emerald-600",
            href: "/incentives",
          },
          {
            label: "Upcoming Events",
            value: upcomingEventsCount,
            icon: Calendar,
            iconBg: "bg-amber-100",
            iconColor: "text-amber-600",
            href: "/events",
          },
          {
            label: "Booked Shows",
            value: bookedShows.length,
            icon: Music,
            iconBg: "bg-fuchsia-100",
            iconColor: "text-fuchsia-600",
            href: "/bookings",
          },
          {
            label: "Open Gigs",
            value: openGigs.length,
            icon: Megaphone,
            iconBg: "bg-sky-100",
            iconColor: "text-sky-600",
            href: "/gigs",
          },
        ].map(({ label, value, icon: Icon, iconBg, iconColor, href }) => (
          <Link
            key={label}
            href={href}
            className="rounded-2xl p-6 border shadow-sm hover:shadow-md hover:scale-[1.02] active:scale-[0.99] transition-all group"
            style={{ background: "var(--card)", borderColor: "var(--border)" }}
          >
            <div className="flex items-center justify-between mb-4">
              <span className="text-sm font-medium" style={{ color: "var(--muted)" }}>
                {label}
              </span>
              <div className={`w-9 h-9 rounded-xl ${iconBg} flex items-center justify-center`}>
                <Icon className={`w-4 h-4 ${iconColor}`} />
              </div>
            </div>
            <div className="flex items-end justify-between">
              <p className="text-4xl font-bold" style={{ color: "var(--fg)" }}>
                {value}
              </p>
              <ChevronRight className="w-4 h-4 opacity-0 group-hover:opacity-100 transition-opacity" style={{ color: "var(--muted)" }} />
            </div>
          </Link>
        ))}
      </div>

      {/* Main grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-6">
        {/* Active Incentives */}
        <div
          className="rounded-2xl border shadow-sm overflow-hidden"
          style={{ background: "var(--card)", borderColor: "var(--border)" }}
        >
          <div
            className="flex items-center justify-between px-6 py-4 border-b"
            style={{ borderColor: "var(--border)" }}
          >
            <h2 className="font-semibold" style={{ color: "var(--fg)" }}>
              Active Incentives
            </h2>
            <Link
              href="/incentives"
              className="text-sm text-purple-600 hover:text-purple-700 font-medium flex items-center gap-1"
            >
              View all <ChevronRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          <div className="divide-y" style={{ borderColor: "var(--border)" }}>
            {venue.incentives.slice(0, 5).map((incentive) => (
              <div
                key={incentive.id}
                className="flex items-center justify-between px-6 py-4"
              >
                <div className="min-w-0 flex-1 mr-3">
                  <p className="font-medium text-sm truncate" style={{ color: "var(--fg)" }}>
                    {incentive.title}
                  </p>
                  <p className="text-xs mt-0.5" style={{ color: "var(--muted)" }}>
                    {incentive.category} · {incentive.redemptionCount} redemptions
                  </p>
                </div>
                <StatusBadge
                  startAt={incentive.startAt.toISOString()}
                  endAt={incentive.endAt?.toISOString() ?? null}
                />
              </div>
            ))}

            {venue.incentives.length === 0 && (
              <div className="px-6 py-10 text-center" style={{ color: "var(--muted)" }}>
                <Zap className="w-8 h-8 mx-auto mb-2 opacity-25" />
                <p className="text-sm">No active incentives yet</p>
                <Link
                  href="/incentives"
                  className="mt-3 inline-block text-sm text-purple-600 hover:text-purple-700 font-medium"
                >
                  Create your first incentive →
                </Link>
              </div>
            )}
          </div>
        </div>

        {/* Upcoming Events */}
        <div
          className="rounded-2xl border shadow-sm overflow-hidden"
          style={{ background: "var(--card)", borderColor: "var(--border)" }}
        >
          <div
            className="flex items-center justify-between px-6 py-4 border-b"
            style={{ borderColor: "var(--border)" }}
          >
            <h2 className="font-semibold" style={{ color: "var(--fg)" }}>
              Upcoming Events
            </h2>
            <Link
              href="/events"
              className="text-sm text-purple-600 hover:text-purple-700 font-medium flex items-center gap-1"
            >
              View all <ChevronRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          <div className="divide-y" style={{ borderColor: "var(--border)" }}>
            {venue.events.map((event) => (
              <div
                key={event.id}
                className="flex items-center justify-between px-6 py-4"
              >
                <div className="min-w-0 flex-1">
                  <p className="font-medium text-sm truncate" style={{ color: "var(--fg)" }}>
                    {event.title}
                  </p>
                  <p className="text-xs mt-0.5" style={{ color: "var(--muted)" }}>
                    {new Date(event.date).toLocaleDateString("en-US", {
                      weekday: "short",
                      month: "short",
                      day: "numeric",
                    })}{" "}
                    · {event.startTime}
                    {event.coverCharge && event.coverCharge > 0
                      ? ` · $${event.coverCharge} cover`
                      : " · Free"}
                  </p>
                </div>
                <Calendar className="w-4 h-4 flex-shrink-0 ml-3" style={{ color: "var(--muted)" }} />
              </div>
            ))}

            {venue.events.length === 0 && (
              <div className="px-6 py-10 text-center" style={{ color: "var(--muted)" }}>
                <Calendar className="w-8 h-8 mx-auto mb-2 opacity-25" />
                <p className="text-sm">No upcoming events yet</p>
                <Link
                  href="/events"
                  className="mt-3 inline-block text-sm text-purple-600 hover:text-purple-700 font-medium"
                >
                  Add your first event →
                </Link>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Live music */}
      <div className="rounded-2xl border shadow-sm overflow-hidden mb-6" style={{ background: "var(--card)", borderColor: "var(--border)" }}>
        <div className="flex items-center justify-between px-6 py-4 border-b" style={{ borderColor: "var(--border)" }}>
          <h2 className="font-semibold flex items-center gap-2" style={{ color: "var(--fg)" }}>
            <span className="w-8 h-8 rounded-lg bg-fuchsia-100 flex items-center justify-center"><Music className="w-4 h-4 text-fuchsia-600" /></span>
            Live music
          </h2>
          <div className="flex items-center gap-2">
            <Link href="/musicians" className="text-sm font-medium px-3 py-1.5 rounded-lg border hover:bg-purple-50 transition-colors inline-flex items-center gap-1.5" style={{ borderColor: "var(--border)", color: "var(--fg)" }}>
              <Search className="w-3.5 h-3.5" /> Find performers
            </Link>
            <Link href="/gigs?new=1" className="text-sm font-semibold px-3 py-1.5 rounded-lg text-white bg-gradient-to-r from-purple-600 to-fuchsia-500 hover:opacity-90 transition-opacity inline-flex items-center gap-1.5">
              <Plus className="w-3.5 h-3.5" /> Post a gig
            </Link>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2">
          {/* Performer bookings: booked, waiting, counter offers, recently declined */}
          <div className="p-5 lg:border-r" style={{ borderColor: "var(--border)" }}>
            <div className="flex items-center justify-between mb-3 px-1">
              <p className="text-sm font-semibold" style={{ color: "var(--fg)" }}>
                Performer bookings
                {waitingCount > 0 && <span className="ml-2 text-xs font-normal" style={{ color: "var(--muted)" }}>{waitingCount} waiting for a reply</span>}
              </p>
              {performerBookings.length > 0 && <Link href="/bookings" className="text-xs text-purple-600 hover:text-purple-700 font-medium">View all</Link>}
            </div>
            {performerBookings.length === 0 ? (
              <div className="rounded-xl border border-dashed px-4 py-6 text-center text-sm" style={{ borderColor: "var(--border)", color: "var(--muted)" }}>
                No performers booked yet.{" "}
                <Link href="/musicians" className="text-purple-600 hover:text-purple-700 font-medium">Find one</Link>
              </div>
            ) : (
              <div className="space-y-2">
                {performerBookings.slice(0, 5).map((b) => (
                  <Link key={b.id} href="/bookings" className="flex items-center gap-3 rounded-xl p-2.5 hover:bg-purple-50/60 transition-colors">
                    <DateBlock date={b.date} />
                    {b.artist.imageUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={b.artist.imageUrl} alt="" className="w-10 h-10 rounded-full object-cover flex-shrink-0" />
                    ) : (
                      <div className="w-10 h-10 rounded-full bg-purple-100 text-purple-700 font-semibold flex items-center justify-center flex-shrink-0">{b.artist.name.charAt(0).toUpperCase()}</div>
                    )}
                    <div className="min-w-0 flex-1">
                      <p className="font-medium text-sm truncate" style={{ color: "var(--fg)" }}>{b.artist.name}</p>
                      <p className="text-xs mt-0.5 truncate" style={{ color: "var(--muted)" }}>
                        {fmtTime(b.startTime)}{b.endTime ? ` – ${fmtTime(b.endTime)}` : ""}
                        {b.offeredFee != null ? ` · $${b.offeredFee}` : ""}
                      </p>
                    </div>
                    <BookingStatusPill status={b.status} />
                  </Link>
                ))}
                {performerBookings.length > 5 && (
                  <Link href="/bookings" className="block text-center text-xs font-medium text-purple-600 hover:text-purple-700 pt-1">
                    +{performerBookings.length - 5} more in Bookings
                  </Link>
                )}
              </div>
            )}
          </div>

          {/* Open gigs */}
          <div className="p-5 border-t lg:border-t-0" style={{ borderColor: "var(--border)" }}>
            <div className="flex items-center justify-between mb-3 px-1">
              <p className="text-sm font-semibold" style={{ color: "var(--fg)" }}>Open gigs</p>
              {openGigs.length > 0 && <Link href="/gigs" className="text-xs text-purple-600 hover:text-purple-700 font-medium">View all</Link>}
            </div>
            {openGigs.length === 0 ? (
              <Link href="/gigs?new=1" className="flex flex-col items-center justify-center gap-1.5 rounded-xl border border-dashed px-4 py-6 text-center hover:border-purple-300 hover:bg-purple-50/40 transition-colors" style={{ borderColor: "var(--border)" }}>
                <Megaphone className="w-5 h-5 text-purple-500" />
                <span className="text-sm font-medium" style={{ color: "var(--fg)" }}>Need a performer for a date?</span>
                <span className="text-xs" style={{ color: "var(--muted)" }}>Post a gig and performers in your state get an email to apply.</span>
              </Link>
            ) : (
              <div className="space-y-2">
                {openGigs.slice(0, 4).map((g) => (
                  <Link key={g.id} href="/gigs" className="flex items-center gap-3 rounded-xl p-2.5 hover:bg-purple-50/60 transition-colors">
                    <DateBlock date={g.date} />
                    <div className="min-w-0 flex-1">
                      <p className="font-medium text-sm truncate" style={{ color: "var(--fg)" }}>{g.title}</p>
                      <p className="text-xs mt-0.5" style={{ color: "var(--muted)" }}>{fmtTime(g.startTime)}</p>
                    </div>
                    <span className={`text-xs px-2 py-0.5 rounded-full font-medium flex-shrink-0 ${g._count.applications > 0 ? "bg-amber-50 text-amber-800" : "bg-gray-100 text-gray-500"}`}>
                      {g._count.applications > 0 ? `${g._count.applications} to review` : "No applicants yet"}
                    </span>
                  </Link>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Quick actions */}
      <div className="flex flex-wrap gap-3">
        <Link
          href="/incentives"
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl font-semibold text-white bg-gradient-to-r from-purple-600 to-fuchsia-500 hover:opacity-90 active:scale-[0.98] transition-all shadow-md"
        >
          <Plus className="w-4 h-4" />
          Add Incentive
        </Link>
        <Link
          href="/events"
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl font-semibold border hover:opacity-80 transition-opacity"
          style={{ borderColor: "var(--border)", color: "var(--fg)" }}
        >
          <Plus className="w-4 h-4" />
          Add Event
        </Link>
        <Link
          href="/gigs?new=1"
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl font-semibold border hover:opacity-80 transition-opacity"
          style={{ borderColor: "var(--border)", color: "var(--fg)" }}
        >
          <Megaphone className="w-4 h-4" />
          Post a Gig
        </Link>
        <Link
          href="/musicians"
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl font-semibold border hover:opacity-80 transition-opacity"
          style={{ borderColor: "var(--border)", color: "var(--fg)" }}
        >
          <Search className="w-4 h-4" />
          Find Performers
        </Link>
      </div>
    </div>
  );
}

/** Calendar-style date chip: month over day number, weekday underneath. */
function DateBlock({ date }: { date: Date }) {
  const opts = { timeZone: "UTC" } as const;
  return (
    <div className="w-12 flex-shrink-0 rounded-lg border text-center overflow-hidden" style={{ borderColor: "var(--border)" }}>
      <div className="text-[10px] font-semibold uppercase tracking-wide py-0.5 bg-purple-600 text-white">
        {date.toLocaleDateString("en-US", { month: "short", ...opts })}
      </div>
      <div className="text-lg font-bold leading-tight pt-0.5" style={{ color: "var(--fg)" }}>
        {date.toLocaleDateString("en-US", { day: "numeric", ...opts })}
      </div>
      <div className="text-[10px] pb-0.5" style={{ color: "var(--muted)" }}>
        {date.toLocaleDateString("en-US", { weekday: "short", ...opts })}
      </div>
    </div>
  );
}

/** Where a booking request stands, from the venue's point of view. */
function BookingStatusPill({ status }: { status: string }) {
  const map: Record<string, [string, string]> = {
    CONFIRMED: ["Booked", "bg-emerald-50 text-emerald-700"],
    PENDING: ["Waiting for reply", "bg-gray-100 text-gray-600"],
    COUNTERED: ["Counter offer", "bg-amber-100 text-amber-800"],
    DECLINED: ["Declined", "bg-red-50 text-red-600"],
  };
  const [label, cls] = map[status] ?? [status, "bg-gray-100 text-gray-600"];
  return <span className={`text-xs px-2 py-0.5 rounded-full font-medium flex-shrink-0 whitespace-nowrap ${cls}`}>{label}</span>;
}
