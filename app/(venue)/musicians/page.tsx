"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Search, Send, X, Megaphone, Clock, MessageSquare, CheckCircle2, Play, Pause } from "lucide-react";
import Link from "next/link";
import { LiveMusicTabs } from "@/components/LiveMusicTabs";
import { MUSIC_GENRES } from "@/lib/constants";
import { Card, Label, Alert, Spinner, inputCls, inputStyle, primaryBtn, fmtFee, fmtDate } from "@/components/ui";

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
      <LiveMusicTabs description="Listen to samples, then send a booking request. The performer accepts, declines or suggests different terms." />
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
        <div className="grid sm:grid-cols-2 xl:grid-cols-3 gap-3">
          {artists.map((a) => {
            const fee = fmtFee(a.feeMin, a.feeMax);
            const place = [a.city, a.state].filter(Boolean).join(", ");
            return (
              <section key={a.id} className="rounded-xl border shadow-sm p-4 flex flex-col" style={{ background: "var(--card)", borderColor: "var(--border)" }}>
                <div className="flex items-start gap-3">
                  <Link href={`/musicians/${a.id}`} className="flex-shrink-0">
                    {a.imageUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={a.imageUrl} alt={a.name} className="w-12 h-12 rounded-full object-cover" />
                    ) : (
                      <div className="w-12 h-12 rounded-full bg-purple-100 text-purple-700 font-semibold flex items-center justify-center">{a.name.charAt(0).toUpperCase()}</div>
                    )}
                  </Link>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-2">
                      <Link href={`/musicians/${a.id}`} className="font-semibold truncate hover:text-purple-700 hover:underline" style={{ color: "var(--fg)" }}>{a.name}</Link>
                      {fee && <span className="text-sm font-medium text-purple-700 flex-shrink-0">{fee}</span>}
                    </div>
                    <p className="text-xs truncate mt-0.5" style={{ color: "var(--muted)" }}>
                      {[place, a.groupSize].filter(Boolean).join(" · ") || "Location not set"}
                    </p>
                  </div>
                </div>

                {a.genres.length > 0 && (
                  <div className="flex flex-wrap gap-1 mt-2.5">
                    {a.genres.slice(0, 3).map((g) => <span key={g} className="text-[11px] px-2 py-0.5 rounded-full bg-purple-50 text-purple-700">{g}</span>)}
                    {a.genres.length > 3 && <span className="text-[11px] px-1.5 py-0.5" style={{ color: "var(--muted)" }}>+{a.genres.length - 3}</span>}
                  </div>
                )}

                <div className="flex items-center justify-between gap-2 mt-3">
                  {a.samples.length > 0 ? (
                    <MiniPlay url={a.samples[0].url} title={a.samples[0].title} />
                  ) : (
                    <span className="text-xs" style={{ color: "var(--muted)" }}>No samples yet</span>
                  )}
                  <Link href={`/musicians/${a.id}`} className="text-xs font-semibold text-purple-600 hover:text-purple-700 hover:underline flex-shrink-0">View profile</Link>
                </div>

                <div className="mt-auto pt-3">
                  <BookingButton a={a} onRequest={() => openRequest(a)} />
                </div>
              </section>
            );
          })}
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
  const pill = "w-full inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg text-xs font-semibold transition-colors";

  if (countered) {
    return (
      <Link href="/bookings" className={`${pill} bg-amber-100 text-amber-800 hover:bg-amber-200`}>
        <MessageSquare className="w-3.5 h-3.5" /> Counter offer · review it
      </Link>
    );
  }
  if (pending) {
    return (
      <Link href="/bookings" className={`${pill} bg-gray-100 text-gray-600 hover:bg-gray-200`}>
        <Clock className="w-3.5 h-3.5" /> Waiting for reply · {day(pending.date)}
      </Link>
    );
  }
  if (booked) {
    return (
      <div className="space-y-1">
        <Link href="/bookings" className={`${pill} bg-emerald-100 text-emerald-800 hover:bg-emerald-200`}>
          <CheckCircle2 className="w-3.5 h-3.5" /> Booked · {day(booked.date)}
        </Link>
        <button onClick={onRequest} className="w-full text-xs font-semibold text-purple-600 hover:text-purple-700">
          Request another date
        </button>
      </div>
    );
  }
  return (
    <button onClick={onRequest} className={`${pill} text-white bg-gradient-to-r from-purple-600 to-fuchsia-500 hover:opacity-90`}><Send className="w-3.5 h-3.5" /> Request booking</button>
  );
}

/** A small play/pause pill for a performer's first sample, so cards stay compact. */
function MiniPlay({ url, title }: { url: string; title: string }) {
  const ref = useRef<HTMLAudioElement | null>(null);
  const [playing, setPlaying] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => () => { ref.current?.pause(); }, []);

  function toggle() {
    if (!ref.current) {
      const audio = new Audio(url);
      audio.onended = () => setPlaying(false);
      audio.onpause = () => setPlaying(false);
      audio.onplay = () => setPlaying(true);
      audio.onerror = () => { setFailed(true); setPlaying(false); };
      ref.current = audio;
    }
    if (playing) ref.current.pause();
    else {
      // Only one sample plays at a time across the page.
      document.dispatchEvent(new CustomEvent("cl-sample-play", { detail: url }));
      ref.current.play().catch(() => setFailed(true));
    }
  }

  useEffect(() => {
    const stop = (e: Event) => { if ((e as CustomEvent).detail !== url) ref.current?.pause(); };
    document.addEventListener("cl-sample-play", stop);
    return () => document.removeEventListener("cl-sample-play", stop);
  }, [url]);

  if (failed) return <span className="text-xs text-amber-700">Sample can&apos;t play here</span>;
  return (
    <button type="button" onClick={toggle} title={title}
      className={`inline-flex items-center gap-1.5 min-w-0 text-xs font-medium px-2.5 py-1 rounded-full border transition-colors ${playing ? "bg-purple-600 text-white border-purple-600" : "hover:bg-purple-50"}`}
      style={playing ? undefined : { borderColor: "var(--border)", color: "var(--fg)" }}>
      {playing ? <Pause className="w-3 h-3 flex-shrink-0" /> : <Play className="w-3 h-3 flex-shrink-0" />}
      <span className="truncate max-w-[9rem]">{playing ? "Playing" : "Play"} · {title}</span>
    </button>
  );
}
