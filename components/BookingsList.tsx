"use client";

import { useEffect, useState } from "react";
import { Check, X, MessageSquare, Ban, CheckCircle2 } from "lucide-react";
import Link from "next/link";
import { LiveMusicTabs } from "@/components/LiveMusicTabs";
import { PageHeader, Card, Label, Alert, Spinner, inputCls, inputStyle, primaryBtn, secondaryBtn, fmtDate, fmtTime } from "@/components/ui";

type Booking = {
  id: string;
  date: string;
  startTime: string;
  endTime: string | null;
  setLength: string | null;
  offeredFee: number | null;
  message: string | null;
  gigTitle: string | null;
  history: { at: string; by: "VENUE" | "ARTIST"; action: string; note?: string | null; fee?: number | null; startTime?: string | null }[] | null;
  eventId: string | null;
  status: "PENDING" | "COUNTERED" | "CONFIRMED" | "DECLINED" | "CANCELLED";
  counterFee: number | null;
  counterStartTime: string | null;
  counterNote: string | null;
  cancelledBy: string | null;
  cancelReason: string | null;
  venue: { id: string; name: string; city: string; state: string; address: string };
  artist: { id: string; name: string; city: string | null; genres: string[]; imageUrl: string | null };
};

const STATUS: Record<Booking["status"], { label: string; cls: string }> = {
  PENDING: { label: "Waiting for reply", cls: "bg-amber-50 text-amber-700" },
  COUNTERED: { label: "Counter offer", cls: "bg-purple-50 text-purple-700" },
  CONFIRMED: { label: "Confirmed", cls: "bg-emerald-50 text-emerald-700" },
  DECLINED: { label: "Declined", cls: "bg-gray-100 text-gray-600" },
  CANCELLED: { label: "Cancelled", cls: "bg-red-50 text-red-600" },
};

/** One bookings page for both sides; the API says which side the viewer is on. */
export default function BookingsList() {
  const [data, setData] = useState<{ side: "VENUE" | "ARTIST"; bookings: Booking[] } | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [counterFor, setCounterFor] = useState<string | null>(null);
  const [counter, setCounter] = useState({ fee: "", startTime: "", note: "" });
  const [cancelFor, setCancelFor] = useState<string | null>(null);
  const [reason, setReason] = useState("");

  async function load() {
    const res = await fetch("/api/bookings");
    const d = await res.json();
    setData(Array.isArray(d) ? { side: "VENUE", bookings: [] } : d);
  }
  useEffect(() => { load(); }, []);

  async function act(id: string, body: Record<string, unknown>) {
    setBusy(id);
    setError("");
    setNotice("");
    const res = await fetch(`/api/bookings/${id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const d = await res.json();
    if (!res.ok) setError(d.error || "Something went wrong.");
    else {
      if (body.action === "cancel") {
        setNotice(d.suspended
          ? "Booking cancelled. This was your second cancellation, so your account has been suspended."
          : "Booking cancelled. This is your one warning: another cancellation will remove your account from the platform.");
      }
      setCounterFor(null);
      setCancelFor(null);
      setReason("");
      setCounter({ fee: "", startTime: "", note: "" });
      await load();
    }
    setBusy(null);
  }

  if (!data) return <Spinner />;
  const { side, bookings } = data;
  const isVenue = side === "VENUE";
  const today = new Date().toISOString().slice(0, 10);
  const open = bookings.filter((b) => (b.status === "PENDING" || b.status === "COUNTERED") && b.date.slice(0, 10) >= today);
  const confirmed = bookings.filter((b) => b.status === "CONFIRMED" && b.date.slice(0, 10) >= today);
  const past = bookings.filter((b) => !open.includes(b) && !confirmed.includes(b)).reverse();

  function row(b: Booking) {
    const other = isVenue ? b.artist.name : b.venue.name;
    // The other side's profile: venues see the performer's, performers see the venue's
    const otherHref = isVenue ? `/musicians/${b.artist.id}?from=bookings` : `/artist/venues/${b.venue.id}`;
    const otherLink = <Link href={otherHref} className="font-medium hover:text-purple-700 hover:underline">{other}</Link>;
    const where = isVenue ? [b.artist.city, b.artist.genres.slice(0, 2).join(", ")].filter(Boolean).join(" · ") : `${b.venue.address}, ${b.venue.city}`;
    const s = STATUS[b.status];
    const rounds = (b.history ?? []).filter((h) => h.action === "requested" || h.action === "countered" || h.action === "applied").length;
    // Whose turn it is in the back-and-forth
    const label =
      b.status === "PENDING" ? (isVenue ? "Waiting for reply" : rounds > 1 ? "New offer · your turn" : "New request")
      : b.status === "COUNTERED" ? (isVenue ? "Counter offer · your turn" : "Waiting on venue")
      : s.label;
    return (
      <Card key={b.id}>
        <div className="flex items-start justify-between gap-3 flex-wrap">
          <div className="min-w-0">
            {b.gigTitle ? (
              <>
                <p className="font-semibold" style={{ color: "var(--fg)" }}>{b.gigTitle}</p>
                <p className="text-sm" style={{ color: "var(--fg)" }}>{isVenue ? "Performer" : "Venue"}: {otherLink}</p>
              </>
            ) : (
              <p className="font-semibold" style={{ color: "var(--fg)" }}><Link href={otherHref} className="hover:text-purple-700 hover:underline">{other}</Link></p>
            )}
            <p className="text-xs mt-0.5" style={{ color: "var(--muted)" }}>
              {where}
              <span className={`ml-2 inline-block px-1.5 py-px rounded text-[10px] font-semibold uppercase tracking-wide align-middle ${b.gigTitle ? "bg-amber-50 text-amber-700" : "bg-gray-100 text-gray-500"}`}>
                {b.gigTitle ? "From open gig" : "Direct request"}
              </span>
            </p>
            <p className="text-sm mt-2" style={{ color: "var(--fg)" }}>
              {fmtDate(b.date)} · {fmtTime(b.startTime)}{b.endTime ? `–${fmtTime(b.endTime)}` : ""}
              {b.setLength ? ` · ${b.setLength}` : ""}
              {b.offeredFee != null ? ` · $${b.offeredFee}` : ""}
            </p>
            {b.message && <p className="text-sm mt-1 italic" style={{ color: "var(--muted)" }}>“{b.message}”</p>}
            {b.status === "COUNTERED" && (
              <p className="text-sm mt-2 px-3 py-2 rounded-lg bg-purple-50 text-purple-800">
                {isVenue ? `${b.artist.name}'s counter offer` : "Your counter offer"}: {[b.counterFee != null ? `$${b.counterFee}` : null, b.counterStartTime ? `start ${fmtTime(b.counterStartTime)}` : null].filter(Boolean).join(", ")}
                {b.counterNote ? ` — “${b.counterNote}”` : ""}
              </p>
            )}
            {b.status === "PENDING" && rounds > 1 && (
              <p className="text-sm mt-2 px-3 py-2 rounded-lg bg-purple-50 text-purple-800">
                {isVenue ? "Your latest offer" : `${b.venue.name}'s latest offer`}: {[b.offeredFee != null ? `$${b.offeredFee}` : null, `start ${fmtTime(b.startTime)}`].filter(Boolean).join(", ")}
              </p>
            )}
            {rounds > 1 && <NegotiationHistory b={b} isVenue={isVenue} />}
            {b.status === "CANCELLED" && b.cancelReason && (
              <p className="text-xs mt-1" style={{ color: "var(--muted)" }}>
                Cancelled by {b.cancelledBy === "VENUE" ? "the venue" : "the performer"}: “{b.cancelReason}”
              </p>
            )}
          </div>
          <span className={`text-xs px-2.5 py-1 rounded-full font-medium ${s.cls}`}>{label}</span>
        </div>

        {!isVenue && b.status === "CONFIRMED" && b.date.slice(0, 10) >= today && (
          <p className={`mt-3 inline-flex items-center gap-1.5 text-xs font-medium ${b.eventId ? "text-emerald-700" : ""}`} style={b.eventId ? undefined : { color: "var(--muted)" }}>
            {b.eventId ? <><CheckCircle2 className="w-3.5 h-3.5" /> Added to the venue&apos;s events</> : "Not on the venue's events yet."}
          </p>
        )}

        {isVenue && b.status === "CONFIRMED" && b.date.slice(0, 10) >= today && b.eventId && (
          <p className="mt-3 inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700">
            <CheckCircle2 className="w-3.5 h-3.5" /> Added to your events ·{" "}
            <Link href="/events" className="underline hover:text-emerald-800">edit on Events</Link>
          </p>
        )}

        <div className="flex flex-wrap gap-2 mt-4">
          <Link href={otherHref} className={secondaryBtn} style={{ borderColor: "var(--border)", color: "var(--fg)" }}>
            {isVenue ? "View performer profile" : "View venue"}
          </Link>
          {!isVenue && b.status === "PENDING" && (
            <>
              <button disabled={busy === b.id} onClick={() => act(b.id, { action: "accept" })} className={primaryBtn}><Check className="w-4 h-4" /> Accept</button>
              <button disabled={busy === b.id} onClick={() => setCounterFor(counterFor === b.id ? null : b.id)} className={secondaryBtn} style={{ borderColor: "var(--border)", color: "var(--fg)" }}><MessageSquare className="w-4 h-4" /> Suggest different terms</button>
              <button disabled={busy === b.id} onClick={() => act(b.id, { action: "decline" })} className={secondaryBtn} style={{ borderColor: "var(--border)", color: "var(--fg)" }}><X className="w-4 h-4" /> Decline</button>
            </>
          )}
          {isVenue && b.status === "COUNTERED" && (
            <>
              <button disabled={busy === b.id} onClick={() => act(b.id, { action: "accept_counter" })} className={primaryBtn}><Check className="w-4 h-4" /> Accept new terms</button>
              <button disabled={busy === b.id} onClick={() => setCounterFor(counterFor === b.id ? null : b.id)} className={secondaryBtn} style={{ borderColor: "var(--border)", color: "var(--fg)" }}><MessageSquare className="w-4 h-4" /> Make a counter offer</button>
              <button disabled={busy === b.id} onClick={() => act(b.id, { action: "decline_counter" })} className={secondaryBtn} style={{ borderColor: "var(--border)", color: "var(--fg)" }}><X className="w-4 h-4" /> Decline</button>
            </>
          )}
          {isVenue && b.status === "PENDING" && (
            <button disabled={busy === b.id} onClick={() => act(b.id, { action: "withdraw" })} className={secondaryBtn} style={{ borderColor: "var(--border)", color: "var(--fg)" }}>Withdraw request</button>
          )}
          {b.status === "CONFIRMED" && b.date.slice(0, 10) >= today && (
            <button disabled={busy === b.id} onClick={() => setCancelFor(cancelFor === b.id ? null : b.id)} className={`${secondaryBtn} border-red-200 text-red-600 hover:bg-red-50`}><Ban className="w-4 h-4" /> Cancel booking</button>
          )}
        </div>

        {counterFor === b.id && (
          <div className="mt-4 grid grid-cols-2 gap-3">
            <div><Label>{isVenue ? "Fee you'll pay ($)" : "Your fee ($)"}</Label><input type="number" min={0} value={counter.fee} onChange={(e) => setCounter({ ...counter, fee: e.target.value })} placeholder={String((b.status === "COUNTERED" ? b.counterFee : b.offeredFee) ?? "")} className={inputCls} style={inputStyle} /></div>
            <div><Label>Start time</Label><input type="time" value={counter.startTime} onChange={(e) => setCounter({ ...counter, startTime: e.target.value })} className={inputCls} style={inputStyle} /></div>
            <div className="col-span-2"><Label>Note</Label><textarea rows={3} maxLength={1000} value={counter.note} onChange={(e) => setCounter({ ...counter, note: e.target.value })} placeholder={isVenue ? "We can do $300 for two sets, or $350 if you can start at 7…" : "Happy to play, my rate for a 2-hour set is…"} className={`${inputCls} resize-y leading-relaxed`} style={inputStyle} /></div>
            <p className="col-span-2 text-xs" style={{ color: "var(--muted)" }}>Leave the time empty to keep it as is. They can accept, counter again, or decline.</p>
            <div className="col-span-2"><button disabled={busy === b.id} onClick={() => act(b.id, { action: "counter", ...counter })} className={primaryBtn}>Send counter offer</button></div>
          </div>
        )}

        {cancelFor === b.id && (
          <div className="mt-4 p-4 rounded-xl border border-red-200 bg-red-50">
            <p className="text-sm text-red-800 mb-3">
              Cancelling a confirmed booking counts against your account. The first time is a warning; a second cancellation removes you from the platform.
            </p>
            <Label>Reason (shared with the {isVenue ? "performer" : "venue"})</Label>
            <input value={reason} onChange={(e) => setReason(e.target.value)} className={inputCls} style={inputStyle} />
            <button disabled={busy === b.id || !reason.trim()} onClick={() => act(b.id, { action: "cancel", reason })} className="mt-3 inline-flex items-center gap-2 py-2 px-4 rounded-xl text-sm font-semibold text-white bg-red-600 hover:bg-red-700 disabled:opacity-50">
              Cancel this booking
            </button>
          </div>
        )}
      </Card>
    );
  }

  return (
    <div className={`p-8 mx-auto ${isVenue ? "max-w-5xl" : "max-w-3xl"}`}>
      {isVenue ? (
        <LiveMusicTabs description="Every request you've sent and every confirmed show, whether it came from a request or one of your open gigs. You pay performers directly." />
      ) : (
        <PageHeader title="Bookings" subtitle="Requests from venues and your confirmed shows. Venues pay you directly as agreed." />
      )}
      {error && <Alert kind="error">{error}</Alert>}
      {notice && <Alert kind="info">{notice}</Alert>}

      <h2 className="text-sm font-semibold mb-3" style={{ color: "var(--muted)" }}>Open requests ({open.length})</h2>
      {open.length === 0 ? <Card><p className="text-sm" style={{ color: "var(--muted)" }}>{isVenue ? "No open requests. Find a performer to send one." : "No new requests right now."}</p></Card> : open.map(row)}

      <h2 className="text-sm font-semibold mb-3 mt-8" style={{ color: "var(--muted)" }}>Confirmed shows ({confirmed.length})</h2>
      {confirmed.length === 0 ? <Card><p className="text-sm" style={{ color: "var(--muted)" }}>No upcoming confirmed shows.</p></Card> : confirmed.map(row)}

      {past.length > 0 && (
        <>
          <h2 className="text-sm font-semibold mb-3 mt-8" style={{ color: "var(--muted)" }}>Past and closed</h2>
          {past.map(row)}
        </>
      )}
    </div>
  );
}

/** The offers and replies so far, oldest first, so both sides can follow the negotiation. */
function NegotiationHistory({ b, isVenue }: { b: Booking; isVenue: boolean }) {
  const name = (by: "VENUE" | "ARTIST") => ((by === "VENUE") === isVenue ? "You" : by === "VENUE" ? b.venue.name : b.artist.name);
  const verb: Record<string, string> = { applied: "applied asking", "accepted gig application": "booked from the gig", requested: "offered", countered: "countered with", accepted: "accepted", "accepted counter": "accepted", declined: "declined", "declined counter": "declined", cancelled: "cancelled", "withdrew request": "withdrew the request" };
  return (
    <details className="mt-2">
      <summary className="text-xs font-medium cursor-pointer select-none text-purple-700">Negotiation history ({(b.history ?? []).length})</summary>
      <ol className="mt-2 space-y-1.5 border-l-2 pl-3" style={{ borderColor: "var(--border)" }}>
        {(b.history ?? []).map((h, i) => (
          <li key={i} className="text-xs" style={{ color: "var(--fg)" }}>
            <span className="font-medium">{name(h.by)}</span> {verb[h.action] ?? h.action}
            {h.fee != null || h.startTime ? <> {[h.fee != null ? `$${h.fee}` : null, h.startTime ? `start ${fmtTime(h.startTime)}` : null].filter(Boolean).join(", ")}</> : null}
            {h.note ? <span style={{ color: "var(--muted)" }}> — “{h.note}”</span> : null}
            <span className="block" style={{ color: "var(--muted)" }}>{new Date(h.at).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}</span>
          </li>
        ))}
      </ol>
    </details>
  );
}
