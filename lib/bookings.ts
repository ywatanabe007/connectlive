import { db } from "@/lib/db";
import { sendEmail } from "@/lib/email";
import { syncEventToMySQL, removeEventFromMySQL } from "@/lib/mysql-sync";
import type { Booking, Venue, Artist, User } from "@prisma/client";

export type Side = "VENUE" | "ARTIST";
export type HistoryEntry = { at: string; by: Side; action: string; note?: string | null };

export function addHistory(booking: Pick<Booking, "history">, by: Side, action: string, note?: string | null): HistoryEntry[] {
  const prev = Array.isArray(booking.history) ? (booking.history as HistoryEntry[]) : [];
  return [...prev, { at: new Date().toISOString(), by, action, note: note ?? null }];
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

/** On confirmation: add the show to the musician's calendar and the venue's events (which syncs to the app). */
export async function createShowForBooking(b: Full) {
  const event = await db.event.create({
    data: {
      venueId: b.venueId,
      title: `Live music: ${b.artist.name}`,
      description: b.artist.bio ? b.artist.bio.slice(0, 500) : null,
      date: b.date,
      startTime: b.startTime,
      endTime: b.endTime,
      imageUrl: b.artist.imageUrl,
      eventType: "Live Music",
      category: "Music",
      businessType: b.venue.businessType,
      experienceCategory: b.venue.experienceCategory,
    },
  });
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
  syncEventToMySQL(event, b.venue).catch((err) => console.error("[bookings] event sync failed:", err));
  return event.id;
}

/** On cancellation: take the show off both calendars and out of the app. */
export async function removeShowForBooking(b: Booking) {
  await db.gig.updateMany({ where: { bookingId: b.id }, data: { status: "CANCELLED" } });
  if (b.eventId) {
    await db.event.updateMany({ where: { id: b.eventId }, data: { status: "CANCELLED" } });
    removeEventFromMySQL(b.eventId).catch((err) => console.error("[bookings] event removal failed:", err));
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
