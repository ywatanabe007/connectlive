import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { sendEmail } from "@/lib/email";
import { getAdminEmails } from "@/lib/admin";

// Public: someone says they own a venue that already has a portal account.
// We only notify the ConnectLive team; nothing about the venue or its account changes.

const recent = new Map<string, number[]>(); // ip -> timestamps (best effort on serverless)
const LIMIT = 5, WINDOW_MS = 60 * 60 * 1000;

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));
const clip = (v: unknown, n: number) => (typeof v === "string" ? v.trim().slice(0, n) : "");

export async function POST(req: Request) {
  const ip = (req.headers.get("x-forwarded-for") ?? "").split(",")[0].trim() || "unknown";
  const now = Date.now();
  const hits = (recent.get(ip) ?? []).filter((t) => now - t < WINDOW_MS);
  if (hits.length >= LIMIT) {
    return NextResponse.json({ error: "Too many requests. Please try again later." }, { status: 429 });
  }

  const body = await req.json().catch(() => ({}));
  if (clip(body.company, 100)) return NextResponse.json({ ok: true }); // honeypot: bots fill hidden fields

  const venueId = clip(body.venueId, 64);
  const name = clip(body.name, 120);
  const email = clip(body.email, 200);
  const phone = clip(body.phone, 40);
  const role = clip(body.role, 80);
  const message = clip(body.message, 2000);

  if (!venueId || !name || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return NextResponse.json({ error: "Please enter your name and a valid email." }, { status: 400 });
  }

  const venue = await db.venue.findUnique({
    where: { id: venueId },
    select: { id: true, name: true, address: true, city: true, state: true, owner: { select: { email: true, name: true } } },
  });
  if (!venue) return NextResponse.json({ error: "Venue not found." }, { status: 404 });

  hits.push(now);
  recent.set(ip, hits);

  const to = (process.env.CLAIMS_NOTIFY_EMAIL ?? "").trim() || getAdminEmails().join(",");
  if (!to) {
    console.error("[ownership-request] No CLAIMS_NOTIFY_EMAIL or ADMIN_EMAILS set — request not delivered", { venueId, email });
    return NextResponse.json({ error: "We couldn't send your request right now. Please try again later." }, { status: 500 });
  }

  const base = process.env.NEXTAUTH_URL ?? process.env.AUTH_URL ?? "";
  const lines: [string, string][] = [
    ["Venue", `${venue.name} — ${venue.address}, ${venue.city}, ${venue.state}`],
    ["Current account", `${venue.owner?.name ?? ""} <${venue.owner?.email ?? "unknown"}>`],
    ["Requested by", name],
    ["Email", email],
    ["Phone", phone || "—"],
    ["Role at venue", role || "—"],
    ["Message", message || "—"],
  ];
  const adminLink = base ? `${base}/admin/venues/${venue.id}` : `/admin/venues/${venue.id}`;

  try {
    await sendEmail({
      to,
      subject: `Ownership request: ${venue.name} (${venue.city})`,
      text: `Someone says they own a venue that already has a Partner Portal account.\n\n${lines.map(([k, v]) => `${k}: ${v}`).join("\n")}\n\nVenue in admin: ${adminLink}\n\nNothing has been changed. Verify the requester before transferring the account.`,
      html: `<p>Someone says they own a venue that already has a Partner Portal account.</p><table cellpadding="4">${lines
        .map(([k, v]) => `<tr><td><b>${esc(k)}</b></td><td>${esc(v).replace(/\n/g, "<br>")}</td></tr>`)
        .join("")}</table><p><a href="${esc(adminLink)}">Open the venue in admin</a></p><p>Nothing has been changed. Verify the requester before transferring the account.</p>`,
    });
  } catch (err) {
    console.error("[ownership-request] send failed:", err);
    return NextResponse.json({ error: "We couldn't send your request right now. Please try again later." }, { status: 500 });
  }

  return NextResponse.json({ ok: true });
}
