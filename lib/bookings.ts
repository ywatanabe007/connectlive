import { db } from "@/lib/db";
import { sendEmail } from "@/lib/email";
import { syncEventToMySQL, removeEventFromMySQL } from "@/lib/mysql-sync";
import type { Booking, Venue, Artist, User } from "@prisma/client";

export type Side = "VENUE" | "ARTIST";
export type HistoryEntry = { at: string; by: Side; action: string; note?: string | null; fee?: number | null; startTime?: string | null };

/** Append to a booking's history. Offers record their terms so both sides can see the back-and-forth. */
export function addHistory(
  booking: Pick<Booking, "history">, by: Side, action: string, note?: string | null,
  terms?: { fee?: number | null; startTime?: string | null },
): HistoryEntry[] {
  const prev = Array.isArray(booking.history) ? (booking.history as HistoryEntry[]) : [];
  return [...prev, { at: new Date().toISOString(), by, action, note: note ?? null, ...(terms ? { fee: terms.fee ?? null, startTime: terms.startTime ?? null } : {}) }];
}

function baseUrl() {
  return (process.env.NEXT_PUBLIC_APP_URL || "").replace(/\/$/, "");
}

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

function day(d: Date) {
  return d.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
}

/** Email one side about a booking change. Failures are logged, never thrown. */
export async function notify(
  to: string,
  subject: string,
  lines: string[],
  path: string
) {
  const link = `${baseUrl()}${path}`;
  try {
    await sendEmail({
      to,
      subject,
      text: `${lines.join("\n\n")}\n\nOpen it in the ConnectLive partner portal:\n${link}`,
      html: `<div style="font-family:-apple-system,BlinkMacSystemFont,Segoe UI,Roboto,sans-serif;max-width:520px;margin:0 auto;padding:24px;color:#111">
        ${lines.map((l) => `<p>${esc(l)}</p>`).join("")}
        <p style="margin:28px 0"><a href="${link}" style="background:#9333ea;color:#fff;padding:12px 22px;border-radius:12px;text-decoration:none;font-weight:600">Open in the portal</a></p>
      </div>`,
    });
  } catch (err) {
    console.error("[bookings] email failed:", err);
  }
}

export function describe(b: Pick<Booking, "date" | "startTime" | "offeredFee">, venueName: string, artistName: string) {
  return `${artistName} at ${venueName} on ${day(b.date)}, ${b.startTime}${b.offeredFee != null ? `, $${b.offeredFee}` : ""}`;
}

type Full = Booking & { venue: Venue & { owner: User }; artist: Artist & { owner: User } };

/**
 * On confirmation: add the show to the performer's calendar and publish it to
 * the venue's events (sent on to the app's database; whether the app shows it is
 * up to the app). The
 * listing is written from the gig name and the performer's profile; the venue
 * can edit it later on its Events page. Returns the event id.
 */
export async function createShowForBooking(b: Full, gigTitle?: string | null): Promise<string> {
  await db.gig.upsert({
    where: { bookingId: b.id },
    create: {
      artistId: b.artistId,
      date: b.date,
      startTime: b.startTime,
      endTime: b.endTime,
      venueName: b.venue.name,
      venueId: b.venueId,
      city: b.venue.city,
      bookingId: b.id,
    },
    update: { status: "UPCOMING", date: b.date, startTime: b.startTime, endTime: b.endTime },
  });
  const listing = draftListing(b, gigTitle);
  return publishShowForBooking(b, { title: listing.title, description: listing.description, coverCharge: null, useArtistPhoto: true });
}

/** The listing for a confirmed show: the gig name (or performer at venue) and the performer's bio. */
export function draftListing(b: { artist: Pick<Artist, "name" | "bio" | "genres">; venue: Pick<Venue, "name"> }, gigTitle?: string | null) {
  const genres = b.artist.genres.slice(0, 2).join(" and ");
  return {
    title: gigTitle || `${b.artist.name} live at ${b.venue.name}`,
    description:
      (b.artist.bio ? b.artist.bio.slice(0, 500) : `Live ${genres ? genres.toLowerCase() + " " : ""}music from ${b.artist.name}.`) +
      `\n\nCatch ${b.artist.name} live at ${b.venue.name}.`,
  };
}

/** Create the show's event and send it to the app. */
export async function publishShowForBooking(
  b: Full,
  input: { title: string; description: string | null; coverCharge: number | null; useArtistPhoto: boolean },
) {
  const event = await db.event.create({
    data: {
      venueId: b.venueId,
      title: input.title,
      description: input.description,
      date: b.date,
      startTime: b.startTime,
      endTime: b.endTime,
      coverCharge: input.coverCharge,
      imageUrl: input.useArtistPhoto ? b.artist.imageUrl : null,
      eventType: "Live Music",
      category: "Music",
      businessType: b.venue.businessType,
      experienceCategory: b.venue.experienceCategory,
    },
  });
  await db.booking.update({ where: { id: b.id }, data: { eventId: event.id } });
  await syncEventToMySQL(event, b.venue).catch((err) => console.error("[bookings] event sync failed:", err));
  return event.id;
}

/** On cancellation: take the show off both calendars and out of the app. */
export async function removeShowForBooking(b: Booking) {
  await db.gig.updateMany({ where: { bookingId: b.id }, data: { status: "CANCELLED" } });
  if (b.eventId) {
    await db.event.updateMany({ where: { id: b.eventId }, data: { status: "CANCELLED" } });
    await removeEventFromMySQL(b.eventId).catch((err) => console.error("[bookings] event removal failed:", err));
  }
}

/**
 * Cancelling a confirmed booking: first time = warning, second = suspended.
 * Returns the new strike count.
 */
export async function addCancellationStrike(userId: string) {
  const u = await db.user.update({
    where: { id: userId },
    data: { cancellationStrikes: { increment: 1 } },
    select: { cancellationStrikes: true },
  });
  if (u.cancellationStrikes >= 2) {
    await db.user.update({ where: { id: userId }, data: { suspended: true } });
  }
  return u.cancellationStrikes;
}

export const bookingInclude = {
  venue: { include: { owner: true } },
  artist: { include: { owner: true } },
} as const;
