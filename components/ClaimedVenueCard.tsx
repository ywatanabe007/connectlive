"use client";

import { useState } from "react";
import { Lock, CheckCircle2 } from "lucide-react";

export type ClaimedVenueLite = {
  venueId: string;
  name: string;
  address?: string;
  city: string;
  state: string;
  zip?: string;
  imageUrl: string | null;
};

const field = "w-full px-3 py-2 rounded-lg border text-sm focus:outline-none focus:ring-2 focus:ring-purple-500/40";
const fieldStyle = { background: "var(--bg)", borderColor: "var(--border)", color: "var(--fg)" };

/** Shows a venue that already has an account, with an "I'm the owner" request to ConnectLive. */
export default function ClaimedVenueCard({ venue, defaultName = "", defaultEmail = "" }: {
  venue: ClaimedVenueLite; defaultName?: string; defaultEmail?: string;
}) {
  const [open, setOpen] = useState(false);
  const [f, setF] = useState({ name: defaultName, email: defaultEmail, phone: "", role: "", message: "", company: "" });
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  const [err, setErr] = useState("");

  async function submit() {
    setErr("");
    if (!f.name.trim() || !f.email.trim()) { setErr("Please enter your name and email."); return; }
    setSending(true);
    try {
      const res = await fetch("/api/venues/ownership-request", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ venueId: venue.venueId, ...f }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Something went wrong.");
      setSent(true);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Something went wrong.");
    }
    setSending(false);
  }

  const where = [venue.address, venue.city].filter(Boolean).join(", ") + (venue.state ? `, ${venue.state}` : "");

  return (
    <div className="p-3 rounded-lg border" style={{ borderColor: "var(--border)", background: "var(--card)" }}>
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2 min-w-0">
          {venue.imageUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={venue.imageUrl} alt="" className="w-10 h-10 rounded-lg object-cover flex-shrink-0 opacity-80" />
          ) : (
            <div className="w-10 h-10 rounded-lg bg-neutral-100 flex items-center justify-center flex-shrink-0">
              <Lock className="w-4 h-4 text-neutral-400" />
            </div>
          )}
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <p className="text-sm font-medium truncate" style={{ color: "var(--fg)" }}>{venue.name}</p>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-amber-100 text-amber-700 whitespace-nowrap">Already claimed</span>
            </div>
            <p className="text-xs truncate" style={{ color: "var(--muted)" }}>{where}</p>
          </div>
        </div>
        {!open && !sent && (
          <button type="button" onClick={() => setOpen(true)}
            className="flex-shrink-0 px-3 py-1 rounded-lg text-xs font-semibold border border-purple-300 text-purple-700 hover:bg-purple-50 transition-colors">
            I&apos;m the owner
          </button>
        )}
      </div>

      {sent ? (
        <div className="flex items-start gap-2 mt-3 p-2.5 rounded-lg bg-emerald-50 text-xs text-emerald-800">
          <CheckCircle2 className="w-4 h-4 flex-shrink-0" />
          <span>Thanks. We&apos;ve let the ConnectLive team know. They&apos;ll verify ownership and contact you at {f.email}.</span>
        </div>
      ) : open && (
        <div className="mt-3 space-y-2">
          <p className="text-xs" style={{ color: "var(--muted)" }}>
            This venue already has a partner account. If you own or manage it, tell us and the ConnectLive team will verify and help you get access.
          </p>
          <div className="grid grid-cols-2 gap-2">
            <input className={field} style={fieldStyle} placeholder="Your name" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
            <input className={field} style={fieldStyle} placeholder="Email" type="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} />
            <input className={field} style={fieldStyle} placeholder="Phone (optional)" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} />
            <input className={field} style={fieldStyle} placeholder="Your role, e.g. Owner" value={f.role} onChange={(e) => setF({ ...f, role: e.target.value })} />
          </div>
          <textarea className={field} style={fieldStyle} rows={2} placeholder="Anything that helps us verify (optional)" value={f.message} onChange={(e) => setF({ ...f, message: e.target.value })} />
          {/* Hidden from people; bots fill it in */}
          <input tabIndex={-1} autoComplete="off" aria-hidden="true" className="hidden" value={f.company} onChange={(e) => setF({ ...f, company: e.target.value })} />
          {err && <p className="text-xs text-red-600">{err}</p>}
          <div className="flex items-center gap-2">
            <button type="button" onClick={submit} disabled={sending}
              className="px-3 py-1.5 rounded-lg text-xs font-semibold text-white bg-purple-600 hover:bg-purple-700 disabled:opacity-50">
              {sending ? "Sending…" : "Notify ConnectLive"}
            </button>
            <button type="button" onClick={() => setOpen(false)} className="text-xs underline" style={{ color: "var(--muted)" }}>Cancel</button>
          </div>
        </div>
      )}
    </div>
  );
}
