"use client";

import { useCallback, useEffect, useState } from "react";
import { Search, MapPin, Users, Send, X, ExternalLink, Megaphone, Clock, MessageSquare, CheckCircle2 } from "lucide-react";
import Link from "next/link";
import { MUSIC_GENRES } from "@/lib/constants";
import { PageHeader, Card, Label, Alert, Spinner, inputCls, inputStyle, primaryBtn, fmtFee, fmtDate } from "@/components/ui";
import { SamplePlayer } from "@/components/SamplePlayer";

type Artist = {
  id: string; name: string; bio: string | null; genres: string[]; city: string | null; state: string | null;
  travelRadiusMiles: number | null; groupSize: string | null; setLengths: string | null; feeMin: number | null; feeMax: number | null;
  imageUrl: string | null; spotifyUrl: string | null; youtubeUrl: string | null; instagramUrl: string | null; websiteUrl: string | null;
  samples: { id: string; title: string; url: string }[];
  bookings?: { id: string; status: "PENDING" | "COUNTERED" | "CONFIRMED"; date: string }[];
};

const today = () => new Date().toISOString().slice(0, 10);

export default function MusiciansPage() {
  const [filters, setFilters] = useState({ q: "", genre: "", city: "", date: "", maxFee: "" });
  const [artists, setArtists] = useState<Artist[] | null>(null);
  const [error, setError] = useState("");
  const [sent, setSent] = useState("");
  const [booking, setBooking] = useState<Artist | null>(null);
  const [req, setReq] = useState({ date: "", startTime: "20:00", endTime: "", setLength: "", offeredFee: "", message: "" });
  const [busy, setBusy] = useState(false);

  const search = useCallback(async (f = filters) => {
    setArtists(null);
    const params = new URLSearchParams(Object.entries(f).filter(([, v]) => v) as [string, string][]);
    const res = await fetch(`/api/musicians?${params}`);
    const d = await res.json();
    if (!res.ok) { setError(d.error || "Search failed."); setArtists([]); return; }
    setArtists(d);
  }, [filters]);

  useEffect(() => {
    // A profile page's "Request a booking" link arrives as /musicians?q=<name>.
    const q = new URLSearchParams(window.location.search).get("q") ?? "";
    const f = { ...filters, q };
    if (q) setFilters(f);
    search(f);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  function openRequest(a: Artist) {
    setBooking(a);
    setSent("");
    setError("");
    setReq({ date: filters.date, startTime: "20:00", endTime: "", setLength: "", offeredFee: a.feeMin != null ? String(a.feeMin) : "", message: "" });
  }

  async function sendRequest(e: React.FormEvent) {
    e.preventDefault();
    if (!booking) return;
    setBusy(true);
    setError("");
    const res = await fetch("/api/bookings", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...req, artistId: booking.id }),
    });
    const d = await res.json();
    if (res.ok) {
      setSent(`Request sent to ${booking.name}. You'll get an email when they reply, and you can track it under Bookings.`);
      // Show the waiting state on this performer's card right away.
      const sentTo = booking.id;
      setArtists((list) => list?.map((a) => (a.id === sentTo ? { ...a, bookings: [{ id: d.id, status: "PENDING", date: d.date ?? req.date }, ...(a.bookings ?? [])] } : a)) ?? list);
      setBooking(null);
    } else setError(d.error || "Couldn't send the request.");
    setBusy(false);
  }

  return (
    <div className="p-8 max-w-5xl mx-auto">
      <PageHeader title="Find musicians" subtitle="Listen to samples, then send a booking request. The musician accepts, declines or suggests different terms." />
      {sent && <Alert kind="success">{sent}</Alert>}
      {error && !booking && <Alert kind="error">{error}</Alert>}

      <Card>
        <form onSubmit={(e) => { e.preventDefault(); search(); }} className="grid grid-cols-2 md:grid-cols-6 gap-3 items-end">
          <div className="col-span-2"><Label>Name</Label><input value={filters.q} onChange={(e) => setFilters({ ...filters, q: e.target.value })} placeholder="Artist or band" className={inputCls} style={inputStyle} /></div>
          <div>
            <Label>Genre</Label>
            <select value={filters.genre} onChange={(e) => setFilters({ ...filters, genre: e.target.value })} className={inputCls} style={inputStyle}>
              <option value="">Any</option>
              {MUSIC_GENRES.map((g) => <option key={g} value={g}>{g}</option>)}
            </select>
          </div>
          <div><Label>City</Label><input value={filters.city} onChange={(e) => setFilters({ ...filters, city: e.target.value })} className={inputCls} style={inputStyle} /></div>
          <div><Label>Open on</Label><input type="date" min={today()} value={filters.date} onChange={(e) => setFilters({ ...filters, date: e.target.value })} className={inputCls} style={inputStyle} /></div>
          <div><Label>Budget up to ($)</Label><input type="number" min={0} value={filters.maxFee} onChange={(e) => setFilters({ ...filters, maxFee: e.target.value })} className={inputCls} style={inputStyle} /></div>
          <div className="col-span-2 md:col-span-6"><button type="submit" className={primaryBtn}><Search className="w-4 h-4" /> Search</button></div>
        </form>
      </Card>

      {artists === null ? <Spinner /> : artists.length === 0 ? (
        <Card><p className="text-sm" style={{ color: "var(--muted)" }}>No musicians match. Try fewer filters{filters.date ? ", or a different date" : ""}.</p></Card>
      ) : (
        <div className="grid md:grid-cols-2 gap-4">
          {artists.map((a) => (
            <section key={a.id} className="rounded-2xl border overflow-hidden shadow-sm flex flex-col" style={{ background: "var(--card)", borderColor: "var(--border)" }}>
              {a.imageUrl && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={a.imageUrl} alt={a.name} className="w-full h-40 object-cover" />
              )}
              <div className="p-5 flex-1 flex flex-col">
                <div className="flex items-start justify-between gap-2">
                  <h3 className="font-semibold text-lg" style={{ color: "var(--fg)" }}><Link href={`/musicians/${a.id}`} className="hover:text-purple-700 hover:underline">{a.name}</Link></h3>
                  {fmtFee(a.feeMin, a.feeMax) && <span className="text-sm font-medium text-purple-700">{fmtFee(a.feeMin, a.feeMax)}</span>}
                </div>
                <div className="flex flex-wrap gap-x-3 gap-y-1 text-xs mt-1" style={{ color: "var(--muted)" }}>
                  {a.city && <span className="inline-flex items-center gap-1"><MapPin className="w-3 h-3" />{a.city}{a.state ? `, ${a.state}` : ""}{a.travelRadiusMiles ? ` · travels ${a.travelRadiusMiles} mi` : ""}</span>}
                  {a.groupSize && <span className="inline-flex items-center gap-1"><Users className="w-3 h-3" />{a.groupSize}</span>}
                  {a.setLengths && <span>Sets: {a.setLengths}</span>}
                </div>
                {a.genres.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 mt-2">
                    {a.genres.map((g) => <span key={g} className="text-xs px-2 py-0.5 rounded-full bg-purple-50 text-purple-700">{g}</span>)}
                  </div>
                )}
                {a.bio && <p className="text-sm mt-3 line-clamp-3" style={{ color: "var(--fg)" }}>{a.bio}</p>}
                <div className="mt-3 space-y-2">
                  {a.samples.length === 0 ? (
                    <p className="text-xs" style={{ color: "var(--muted)" }}>No samples uploaded yet.</p>
                  ) : a.samples.map((s) => (
                    <div key={s.id}>
                      <p className="text-xs mb-1" style={{ color: "var(--muted)" }}>{s.title}</p>
                      <SamplePlayer url={s.url} compact />
                    </div>
                  ))}
                </div>
                <div className="flex flex-wrap gap-3 mt-3 text-xs">
                  <Link href={`/musicians/${a.id}`} className="inline-flex items-center gap-1 text-purple-700 font-semibold hover:underline">View full profile</Link>
                  {[["Spotify", a.spotifyUrl], ["YouTube", a.youtubeUrl], ["Instagram", a.instagramUrl], ["Website", a.websiteUrl]]
                    .filter(([, u]) => u)
                    .map(([label, u]) => <a key={label} href={u!} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-purple-600 hover:underline">{label}<ExternalLink className="w-3 h-3" /></a>)}
                </div>
                <div className="mt-auto pt-4">
                  <BookingButton a={a} onRequest={() => openRequest(a)} />
                </div>
              </div>
            </section>
          ))}
        </div>
      )}

      {/* Can't find the right act? Post a gig and let musicians come to you. */}
      <div className="mt-8 rounded-2xl p-6 bg-gradient-to-r from-purple-600 to-fuchsia-500 text-white flex items-center justify-between gap-4 flex-wrap">
        <div>
          <p className="font-semibold text-lg">Can&apos;t find the right act?</p>
          <p className="text-sm text-white/85">Post your gig and local musicians will apply with their fee. You pick who plays.</p>
        </div>
        <Link href="/gigs?new=1" className="inline-flex items-center gap-2 py-2.5 px-4 rounded-xl font-semibold bg-white text-purple-700 hover:bg-white/90">
          <Megaphone className="w-4 h-4" /> Post a gig
        </Link>
      </div>

      {booking && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4" onClick={() => setBooking(null)}>
          <div className="w-full max-w-lg rounded-2xl p-6 shadow-xl" style={{ background: "var(--card)" }} onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-semibold" style={{ color: "var(--fg)" }}>Book {booking.name}</h2>
              <button onClick={() => setBooking(null)} title="Close" style={{ color: "var(--muted)" }}><X className="w-5 h-5" /></button>
            </div>
            {error && <Alert kind="error">{error}</Alert>}
            <form onSubmit={sendRequest} className="grid grid-cols-2 gap-3">
              <div className="col-span-2"><Label>Date *</Label><input type="date" required min={today()} value={req.date} onChange={(e) => setReq({ ...req, date: e.target.value })} className={inputCls} style={inputStyle} /></div>
              <div><Label>Start *</Label><input type="time" required value={req.startTime} onChange={(e) => setReq({ ...req, startTime: e.target.value })} className={inputCls} style={inputStyle} /></div>
              <div><Label>End</Label><input type="time" value={req.endTime} onChange={(e) => setReq({ ...req, endTime: e.target.value })} className={inputCls} style={inputStyle} /></div>
              <div><Label>Set length</Label><input value={req.setLength} onChange={(e) => setReq({ ...req, setLength: e.target.value })} placeholder={booking.setLengths ?? "2 × 45 min"} className={inputCls} style={inputStyle} /></div>
              <div><Label>Fee offered ($)</Label><input type="number" min={0} value={req.offeredFee} onChange={(e) => setReq({ ...req, offeredFee: e.target.value })} className={inputCls} style={inputStyle} /></div>
              <div className="col-span-2"><Label>Message</Label><textarea rows={3} value={req.message} onChange={(e) => setReq({ ...req, message: e.target.value })} placeholder="Tell them about the night, the crowd, load-in, sound system…" className={inputCls} style={inputStyle} /></div>
              <p className="col-span-2 text-xs" style={{ color: "var(--muted)" }}>You pay the musician directly. ConnectLive doesn&apos;t handle payment.</p>
              <div className="col-span-2"><button type="submit" disabled={busy} className={`${primaryBtn} w-full`}><Send className="w-4 h-4" /> {busy ? "Sending…" : "Send booking request"}</button></div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

/** The card's button reflects where things stand with this performer: waiting, counter offer, booked, or free to request. */
function BookingButton({ a, onRequest }: { a: Artist; onRequest: () => void }) {
  const list = a.bookings ?? [];
  const pending = list.find((b) => b.status === "PENDING");
  const countered = list.find((b) => b.status === "COUNTERED");
  const booked = list.find((b) => b.status === "CONFIRMED");
  const day = (d: string) => fmtDate(d).replace(/, \d{4}$/, "");
  const pill = "w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl text-sm font-semibold transition-colors";

  if (countered) {
    return (
      <Link href="/bookings" className={`${pill} bg-amber-100 text-amber-800 hover:bg-amber-200`}>
        <MessageSquare className="w-4 h-4" /> Counter offer · review in Bookings
      </Link>
    );
  }
  if (pending) {
    return (
      <Link href="/bookings" className={`${pill} bg-gray-100 text-gray-600 hover:bg-gray-200`}>
        <Clock className="w-4 h-4" /> Waiting for performer&apos;s response · {day(pending.date)}
      </Link>
    );
  }
  if (booked) {
    return (
      <div className="space-y-1.5">
        <Link href="/bookings" className={`${pill} bg-emerald-100 text-emerald-800 hover:bg-emerald-200`}>
          <CheckCircle2 className="w-4 h-4" /> Booked · {day(booked.date)}
        </Link>
        <button onClick={onRequest} className="w-full text-xs font-semibold text-purple-600 hover:text-purple-700">
          Request another date
        </button>
      </div>
    );
  }
  return (
    <button onClick={onRequest} className={`${primaryBtn} w-full`}><Send className="w-4 h-4" /> Request booking</button>
  );
}
