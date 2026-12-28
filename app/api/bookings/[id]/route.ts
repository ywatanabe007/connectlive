import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { db } from "@/lib/db";
import { clean, toInt } from "@/lib/artist";
import {
  addHistory, addCancellationStrike, bookingInclude, createShowForBooking, describe, notify, removeShowForBooking, type Side,
} from "@/lib/bookings";

type RouteParams = { params: Promise<{ id: string }> };

/**
 * Actions on a booking:
 *  musician: accept | decline | counter {fee, startTime, note} | cancel {reason}
 *  venue:    accept_counter | decline_counter | withdraw | cancel {reason}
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

  // ---- Musician responds to a request ----
  if (side === "ARTIST" && action === "accept") {
    if (booking.status !== "PENDING") return bad("This request can't be accepted any more.");
    const confirmed = await db.booking.update({
      where: { id },
      data: { status: "CONFIRMED", history: addHistory(booking, side, "accepted") },
      include: bookingInclude,
    });
    const eventId = await createShowForBooking(confirmed);
    await db.booking.update({ where: { id }, data: { eventId } });
    await toVenue(`${artistName} accepted your booking`, [`Confirmed: ${what}.`, "The show is now on your Events page and listed in the ConnectLive app. You can edit the listing on the Events page. Pay the performer directly as agreed."]);
    return NextResponse.json({ ok: true, status: "CONFIRMED" });
  }

  if (side === "ARTIST" && action === "decline") {
    if (booking.status !== "PENDING") return bad("This request can't be declined any more.");
    await db.booking.update({ where: { id }, data: { status: "DECLINED", history: addHistory(booking, side, "declined", clean(b.note)) } });
    await toVenue(`${artistName} declined your booking request`, [`Declined: ${what}.`, ...(clean(b.note) ? [`Their note: "${clean(b.note)}"`] : []), "You can browse other musicians for that date."]);
    return NextResponse.json({ ok: true, status: "DECLINED" });
  }

  if (side === "ARTIST" && action === "counter") {
    if (booking.status !== "PENDING") return bad("You can only counter a new request.");
    const counterFee = toInt(b.fee);
    const counterStartTime = clean(b.startTime);
    const counterNote = clean(b.note);
    if (counterFee == null && !counterStartTime) return bad("Suggest a different fee or start time.");
    await db.booking.update({
      where: { id },
      data: { status: "COUNTERED", counterFee, counterStartTime, counterNote, history: addHistory(booking, side, "countered", counterNote) },
    });
    const terms = [counterFee != null ? `fee $${counterFee}` : null, counterStartTime ? `start ${counterStartTime}` : null].filter(Boolean).join(", ");
    await toVenue(`${artistName} suggested different terms`, [`For ${what}, ${artistName} suggested: ${terms}.`, ...(counterNote ? [`Their note: "${counterNote}"`] : []), "Accept the new terms or decline them."]);
    return NextResponse.json({ ok: true, status: "COUNTERED" });
  }

  // ---- Venue responds to a counter offer ----
  if (side === "VENUE" && action === "accept_counter") {
    if (booking.status !== "COUNTERED") return bad("There's no counter offer to accept.");
    const confirmed = await db.booking.update({
      where: { id },
      data: {
        status: "CONFIRMED",
        offeredFee: booking.counterFee ?? booking.offeredFee,
        startTime: booking.counterStartTime ?? booking.startTime,
        history: addHistory(booking, side, "accepted counter"),
      },
      include: bookingInclude,
    });
    const eventId = await createShowForBooking(confirmed);
    await db.booking.update({ where: { id }, data: { eventId } });
    await toArtist(`${venueName} accepted your terms`, [`Confirmed: ${describe(confirmed, venueName, artistName)}.`, "The show is on your calendar and listed in the ConnectLive app, so share it with your fans."]);
    return NextResponse.json({ ok: true, status: "CONFIRMED" });
  }

  if (side === "VENUE" && action === "decline_counter") {
    if (booking.status !== "COUNTERED") return bad("There's no counter offer to decline.");
    await db.booking.update({ where: { id }, data: { status: "DECLINED", history: addHistory(booking, side, "declined counter") } });
    await toArtist(`${venueName} declined your counter offer`, [`The booking for ${what} won't go ahead.`]);
    return NextResponse.json({ ok: true, status: "DECLINED" });
  }

  if (side === "VENUE" && action === "withdraw") {
    if (booking.status !== "PENDING" && booking.status !== "COUNTERED") return bad("Only open requests can be withdrawn.");
    await db.booking.update({ where: { id }, data: { status: "CANCELLED", cancelledBy: side, history: addHistory(booking, side, "withdrew request") } });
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
