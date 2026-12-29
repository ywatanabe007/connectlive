import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { db } from "@/lib/db";
import { addHistory, bookingInclude, createShowForBooking, notify } from "@/lib/bookings";
import { describeGig, fillGigWithBooking } from "@/lib/gigs";
import { clean, toInt } from "@/lib/artist";

type RouteParams = { params: Promise<{ id: string; appId: string }> };

/**
 * Venue accepts, counters or declines an applicant.
 * Counter = the venue offers a different fee: this starts a booking negotiation
 * (status PENDING, waiting on the performer) that carries on in Bookings.
 * Accept = a confirmed booking (show added to both calendars and the app); the gig is
 * marked filled and the other applicants are told.
 */
export async function PATCH(req: Request, { params }: RouteParams) {
  const session = await auth();
  if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { id, appId } = await params;
  const body = await req.json().catch(() => ({}));
  const { action, force } = body;

  const post = await db.gigPost.findUnique({ where: { id }, include: { venue: { include: { owner: true } } } });
  if (!post || post.venue.ownerId !== session.user.id) return NextResponse.json({ error: "Not found" }, { status: 404 });
  if (post.venue.owner.suspended) return NextResponse.json({ error: "Your account is suspended." }, { status: 403 });
  const app = await db.gigApplication.findFirst({ where: { id: appId, gigPostId: id }, include: { artist: { include: { owner: true } } } });
  if (!app) return NextResponse.json({ error: "Not found" }, { status: 404 });
  if (post.status !== "OPEN" || app.status !== "PENDING") return NextResponse.json({ error: "This application can't be changed any more." }, { status: 400 });
  const what = describeGig(post, post.venue);

  if (action === "decline") {
    await db.gigApplication.update({ where: { id: appId }, data: { status: "DECLINED" } });
    await notify(app.artist.owner.email, `Update on your application: ${post.title}`, [`${post.venue.name} went with someone else for ${what}. Keep an eye on Open gigs for more.`], "/artist/gigs");
    return NextResponse.json({ ok: true });
  }

  if (action === "counter") {
    const fee = toInt(body.fee);
    const note = clean(body.note);
    if (fee == null) return NextResponse.json({ error: "Enter the fee you'd like to offer." }, { status: 400 });
    const booking = await db.booking.create({
      data: {
        venueId: post.venueId,
        artistId: app.artistId,
        date: post.date,
        startTime: post.startTime,
        endTime: post.endTime,
        offeredFee: fee,
        message: note ?? post.details,
        gigPostId: post.id,
        status: "PENDING",
        history: [
          ...addHistory({ history: null }, "ARTIST", "applied", app.message, { fee: app.fee, startTime: post.startTime }),
          ...addHistory({ history: null }, "VENUE", "countered", note, { fee, startTime: post.startTime }),
        ] as never,
      },
    });
    await db.gigApplication.update({ where: { id: appId }, data: { status: "NEGOTIATING" } });
    await notify(
      app.artist.owner.email,
      `${post.venue.name} made a counter offer: ${post.title}`,
      [
        `For ${what}, you asked for ${app.fee != null ? `$${app.fee}` : "your usual fee"}. ${post.venue.name} is offering $${fee}.`,
        ...(note ? [`Their note: "${note}"`] : []),
        "Open Bookings to accept, suggest a different fee, or decline.",
      ],
      "/artist/bookings"
    );
    return NextResponse.json({ ok: true, bookingId: booking.id });
  }

  if (action !== "accept") return NextResponse.json({ error: "Unknown action." }, { status: 400 });

  // Guard against booking the same performer twice for the same night (e.g. a
  // request already sent, plus this gig). The venue can confirm and go ahead.
  if (!force) {
    const dayStart = new Date(post.date.toISOString().slice(0, 10));
    const existing = await db.booking.findFirst({
      where: {
        venueId: post.venueId, artistId: app.artistId,
        date: { gte: dayStart, lt: new Date(dayStart.getTime() + 864e5) },
        status: { in: ["PENDING", "COUNTERED", "CONFIRMED"] },
      },
    });
    if (existing) {
      const day = dayStart.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", timeZone: "UTC" });
      const state = existing.status === "CONFIRMED" ? "already booked here" : "already has a booking request from you";
      return NextResponse.json({ code: "ALREADY_BOOKED", error: `${app.artist.name} ${state} on ${day}.` }, { status: 409 });
    }
  }

  // Create the confirmed booking, then the show.
  const booking = await db.booking.create({
    data: {
      venueId: post.venueId,
      artistId: app.artistId,
      date: post.date,
      startTime: post.startTime,
      endTime: post.endTime,
      offeredFee: app.fee ?? post.budgetMax ?? post.budgetMin,
      message: post.details,
      status: "CONFIRMED",
      gigPostId: post.id,
      history: addHistory({ history: null }, "VENUE", "accepted gig application", post.title),
    },
    include: bookingInclude,
  });
  const eventId = await createShowForBooking(booking, post.title);
  await db.booking.update({ where: { id: booking.id }, data: { eventId } });

  await fillGigWithBooking(id, booking.id, app.artistId);

  await notify(
    app.artist.owner.email,
    `You got the gig: ${post.title} at ${post.venue.name}`,
    [`${post.venue.name} accepted your application. Confirmed: ${what}${booking.offeredFee != null ? `, $${booking.offeredFee}` : ""}.`, "It's on your calendar. The venue pays you directly as agreed."],
    "/artist/bookings"
  );
  return NextResponse.json({ ok: true, bookingId: booking.id });
}
