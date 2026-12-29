import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { db } from "@/lib/db";
import { clean, toInt } from "@/lib/artist";
import { fillGigWithBooking } from "@/lib/gigs";
import {
  addHistory, addCancellationStrike, bookingInclude, createShowForBooking, describe, notify, removeShowForBooking, type Side,
} from "@/lib/bookings";

type RouteParams = { params: Promise<{ id: string }> };

/**
 * Actions on a booking:
 *  musician: accept | decline | counter {fee, startTime, note} | cancel {reason}
 *  venue:    accept_counter | decline_counter | counter {fee, startTime, note} | withdraw | cancel {reason}
 *
 * Negotiation goes back and forth with no limit: PENDING means the venue's
 * offer (offeredFee/startTime) is waiting on the performer; COUNTERED means
 * the performer's offer (counterFee/counterStartTime) is waiting on the venue.
 */
export async function PATCH(req: Request, { params }: RouteParams) {
  const session = await auth();
  if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { id } = await params;

  const booking = await db.booking.findUnique({ where: { id }, include: bookingInclude });
  if (!booking) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const side: Side | null =
    booking.venue.ownerId === session.user.id ? "VENUE" : booking.artist.ownerId === session.user.id ? "ARTIST" : null;
  if (!side) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const me = side === "VENUE" ? booking.venue.owner : booking.artist.owner;
  if (me.suspended) return NextResponse.json({ error: "Your account is suspended." }, { status: 403 });

  const b = await req.json().catch(() => ({}));
  const action = String(b.action ?? "");
  const venueName = booking.venue.name;
  const artistName = booking.artist.name;
  const what = describe(booking, venueName, artistName);
  const toVenue = (subject: string, lines: string[]) => notify(booking.venue.owner.email, subject, lines, "/bookings");
  const toArtist = (subject: string, lines: string[]) => notify(booking.artist.owner.email, subject, lines, "/artist/bookings");
  const bad = (msg: string) => NextResponse.json({ error: msg }, { status: 400 });

  // Bookings that started as a counter offer on an open-gig application
  const gigPost = booking.gigPostId ? await db.gigPost.findUnique({ where: { id: booking.gigPostId } }) : null;
  const gigStillOpen = !gigPost || gigPost.status === "OPEN";
  /** Agreed: the gig is filled and the other applicants are told. */
  const onConfirmed = async (confirmedId: string) => {
    if (gigPost) await fillGigWithBooking(gigPost.id, confirmedId, booking.artistId);
  };
  /** Negotiation ended without a deal: close the performer's application too. */
  const onEnded = async () => {
    if (gigPost) await db.gigApplication.updateMany({ where: { gigPostId: gigPost.id, artistId: booking.artistId, status: "NEGOTIATING" }, data: { status: "DECLINED" } });
  };

  // ---- Musician responds to a request ----
  if (side === "ARTIST" && action === "accept") {
    if (booking.status !== "PENDING") return bad("This request can't be accepted any more.");
    if (!gigStillOpen) return bad("The venue has already filled this gig.");
    const confirmed = await db.booking.update({
      where: { id },
      data: { status: "CONFIRMED", history: addHistory(booking, side, "accepted", null, { fee: booking.offeredFee, startTime: booking.startTime }) },
      include: bookingInclude,
    });
    const eventId = await createShowForBooking(confirmed, gigPost?.title);
    await db.booking.update({ where: { id }, data: { eventId } });
    await onConfirmed(id);
    await toVenue(`${artistName} accepted your booking`, [`Confirmed: ${what}.`, "The show has been added to your Events page, where you can edit its title, description and photo. Pay the performer directly as agreed."]);
    return NextResponse.json({ ok: true, status: "CONFIRMED" });
  }

  if (side === "ARTIST" && action === "decline") {
    if (booking.status !== "PENDING") return bad("This request can't be declined any more.");
    await db.booking.update({ where: { id }, data: { status: "DECLINED", history: addHistory(booking, side, "declined", clean(b.note)) } });
    await onEnded();
    await toVenue(`${artistName} declined your booking request`, [`Declined: ${what}.`, ...(clean(b.note) ? [`Their note: "${clean(b.note)}"`] : []), "You can browse other performers for that date."]);
    return NextResponse.json({ ok: true, status: "DECLINED" });
  }

  if (side === "ARTIST" && action === "counter") {
    if (booking.status !== "PENDING") return bad("It's the venue's turn to respond.");
    const counterFee = toInt(b.fee);
    const counterStartTime = clean(b.startTime);
    const counterNote = clean(b.note);
    if (counterFee == null && !counterStartTime) return bad("Suggest a different fee or start time.");
    const fee = counterFee ?? booking.offeredFee;
    const start = counterStartTime ?? booking.startTime;
    await db.booking.update({
      where: { id },
      data: {
        status: "COUNTERED", counterFee: fee, counterStartTime: start, counterNote,
        history: addHistory(booking, side, "countered", counterNote, { fee, startTime: start }),
      },
    });
    const terms = [fee != null ? `fee $${fee}` : null, `start ${start}`].filter(Boolean).join(", ");
    await toVenue(`${artistName} suggested different terms`, [`For ${what}, ${artistName} suggested: ${terms}.`, ...(counterNote ? [`Their note: "${counterNote}"`] : []), "Accept, make a counter offer, or decline."]);
    return NextResponse.json({ ok: true, status: "COUNTERED" });
  }

  // ---- Venue answers the performer's counter with a new offer of its own ----
  if (side === "VENUE" && action === "counter") {
    if (booking.status !== "COUNTERED") return bad("It's the performer's turn to respond.");
    const newFee = toInt(b.fee);
    const newStart = clean(b.startTime);
    const note = clean(b.note);
    if (newFee == null && !newStart) return bad("Offer a different fee or start time.");
    const fee = newFee ?? booking.counterFee ?? booking.offeredFee;
    const start = newStart ?? booking.counterStartTime ?? booking.startTime;
    const updated = await db.booking.update({
      where: { id },
      data: {
        status: "PENDING", offeredFee: fee, startTime: start,
        counterFee: null, counterStartTime: null, counterNote: null,
        history: addHistory(booking, side, "countered", note, { fee, startTime: start }),
      },
      include: bookingInclude,
    });
    await toArtist(`${venueName} made a new offer`, [
      `For ${describe(updated, venueName, artistName)}, ${venueName} is offering: ${[fee != null ? `fee $${fee}` : null, `start ${start}`].filter(Boolean).join(", ")}.`,
      ...(note ? [`Their note: "${note}"`] : []),
      "Accept, suggest different terms, or decline.",
    ]);
    return NextResponse.json({ ok: true, status: "PENDING" });
  }

  // ---- Venue responds to a counter offer ----
  if (side === "VENUE" && action === "accept_counter") {
    if (booking.status !== "COUNTERED") return bad("There's no counter offer to accept.");
    if (!gigStillOpen) return bad("This gig has already been filled.");
    const confirmed = await db.booking.update({
      where: { id },
      data: {
        status: "CONFIRMED",
        offeredFee: booking.counterFee ?? booking.offeredFee,
        startTime: booking.counterStartTime ?? booking.startTime,
        history: addHistory(booking, side, "accepted", null, { fee: booking.counterFee ?? booking.offeredFee, startTime: booking.counterStartTime ?? booking.startTime }),
      },
      include: bookingInclude,
    });
    const eventId = await createShowForBooking(confirmed, gigPost?.title);
    await db.booking.update({ where: { id }, data: { eventId } });
    await onConfirmed(id);
    await toArtist(`${venueName} accepted your terms`, [`Confirmed: ${describe(confirmed, venueName, artistName)}.`, "The show is on your calendar."]);
    return NextResponse.json({ ok: true, status: "CONFIRMED" });
  }

  if (side === "VENUE" && action === "decline_counter") {
    if (booking.status !== "COUNTERED") return bad("There's no counter offer to decline.");
    await db.booking.update({ where: { id }, data: { status: "DECLINED", history: addHistory(booking, side, "declined", clean(b.note)) } });
    await onEnded();
    await toArtist(`${venueName} declined your counter offer`, [`The booking for ${what} won't go ahead.`]);
    return NextResponse.json({ ok: true, status: "DECLINED" });
  }

  if (side === "VENUE" && action === "withdraw") {
    if (booking.status !== "PENDING" && booking.status !== "COUNTERED") return bad("Only open requests can be withdrawn.");
    await db.booking.update({ where: { id }, data: { status: "CANCELLED", cancelledBy: side, history: addHistory(booking, side, "withdrew request") } });
    await onEnded();
    await toArtist(`${venueName} withdrew a booking request`, [`The request for ${what} was withdrawn.`]);
    return NextResponse.json({ ok: true, status: "CANCELLED" });
  }

  // ---- Either side cancels a confirmed booking: counts as a strike ----
  if (action === "cancel") {
    if (booking.status !== "CONFIRMED") return bad("Only confirmed bookings can be cancelled.");
    const reason = clean(b.reason);
    if (!reason) return bad("Please give a reason for cancelling.");
    await db.booking.update({
      where: { id },
      data: { status: "CANCELLED", cancelledBy: side, cancelReason: reason, history: addHistory(booking, side, "cancelled", reason) },
    });
    await removeShowForBooking(booking);
    const strikes = await addCancellationStrike(me.id);

    const otherLines = [`${side === "VENUE" ? venueName : artistName} cancelled the confirmed booking: ${what}.`, `Reason: "${reason}"`];
    if (side === "VENUE") await toArtist(`${venueName} cancelled your booking`, otherLines);
    else await toVenue(`${artistName} cancelled your booking`, otherLines);

    await notify(
      me.email,
      strikes >= 2 ? "Your ConnectLive account has been suspended" : "Warning: you cancelled a confirmed booking",
      strikes >= 2
        ? ["You've cancelled more than one confirmed booking, so your account has been removed from the ConnectLive platform.", "Contact support@connectlive.app if you think this is a mistake."]
        : ["You cancelled a confirmed booking. This is your one warning: another cancellation will remove your account from the platform."],
      side === "VENUE" ? "/bookings" : "/artist/bookings"
    );
    return NextResponse.json({ ok: true, status: "CANCELLED", strikes, suspended: strikes >= 2 });
  }

  return bad("Unknown action.");
}
