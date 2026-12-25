"use client";

import { useCallback, useEffect, useState } from "react";
import { Search, MapPin, Users, Send, X, ExternalLink, Music, Headphones, Guitar, MicVocal, Piano, Disc3, Sun, Star, Flame, Drum } from "lucide-react";
import { MUSIC_GENRES } from "@/lib/constants";
import { PageHeader, Card, Label, Alert, Spinner, inputCls, inputStyle, primaryBtn, fmtFee } from "@/components/ui";

type Artist = {
  id: string; name: string; bio: string | null; genres: string[]; city: string | null; state: string | null;
  travelRadiusMiles: number | null; groupSize: string | null; setLengths: string | null; feeMin: number | null; feeMax: number | null;
  imageUrl: string | null; spotifyUrl: string | null; youtubeUrl: string | null; instagramUrl: string | null; websiteUrl: string | null;
  samples: { id: string; title: string; url: string }[];
};

type Listed = {
  sourceArtistId: string; name: string; city: string | null; state: string | null; category: string | null;
  description: string | null; imageUrl: string | null; url: string | null; source: string;
  genre: keyof typeof GENRE_STYLE;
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

  // Musicians from the ConnectLive database (scraped) who haven't joined the portal yet
  const [listed, setListed] = useState<Listed[] | null>(null);
  const [listedTotal, setListedTotal] = useState(0);
  const [listedPage, setListedPage] = useState(1);
  const [listedError, setListedError] = useState("");

  const loadListed = useCallback(async (f = filters, page = 1) => {
    if (page === 1) setListed(null);
    setListedError("");
    const params = new URLSearchParams({ page: String(page) });
    if (f.q) params.set("q", f.q);
    if (f.city) params.set("city", f.city);
    const res = await fetch(`/api/musicians/listed?${params}`);
    const d = await res.json();
    if (!res.ok) { setListedError(d.error || "Couldn't load musicians."); setListed((x) => x ?? []); return; }
    setListedTotal(d.total);
    setListedPage(page);
    setListed((x) => (page === 1 ? d.musicians : [...(x ?? []), ...d.musicians]));
  }, [filters]);

  const search = useCallback(async (f = filters) => {
    setArtists(null);
    loadListed(f, 1);
    const params = new URLSearchParams(Object.entries(f).filter(([, v]) => v) as [string, string][]);
    const res = await fetch(`/api/musicians?${params}`);
    const d = await res.json();
    if (!res.ok) { setError(d.error || "Search failed."); setArtists([]); return; }
    setArtists(d);
  }, [filters, loadListed]);

  useEffect(() => { search(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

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
      setBooking(null);
    } else setError(d.error || "Couldn't send the request.");
    setBusy(false);
  }

  return (
    <div className="p-8 max-w-5xl mx-auto">
      <PageHeader title="Find musicians" subtitle="Musicians on the portal can be booked here: listen to samples, then send a request. The musician accepts, declines or suggests different terms." />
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
                  <h3 className="font-semibold text-lg" style={{ color: "var(--fg)" }}>{a.name}</h3>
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
                      <audio controls preload="none" src={s.url} className="w-full h-9" />
                    </div>
                  ))}
                </div>
                <div className="flex flex-wrap gap-3 mt-3 text-xs">
                  {[["Spotify", a.spotifyUrl], ["YouTube", a.youtubeUrl], ["Instagram", a.instagramUrl], ["Website", a.websiteUrl]]
                    .filter(([, u]) => u)
                    .map(([label, u]) => <a key={label} href={u!} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-purple-600 hover:underline">{label}<ExternalLink className="w-3 h-3" /></a>)}
                </div>
                <div className="mt-auto pt-4">
                  <button onClick={() => openRequest(a)} className={`${primaryBtn} w-full`}><Send className="w-4 h-4" /> Request booking</button>
                </div>
              </div>
            </section>
          ))}
        </div>
      )}

      {/* Musicians found by ConnectLive's music sources who haven't joined the portal */}
      <div className="mt-10">
        <h2 className="text-lg font-semibold" style={{ color: "var(--fg)" }}>
          More musicians in ConnectLive{listed && listedTotal > 0 ? ` (${listedTotal.toLocaleString()})` : ""}
        </h2>
        <p className="text-sm mt-1 mb-4" style={{ color: "var(--muted)" }}>
          Local acts listed in the ConnectLive app that haven&apos;t joined the partner portal yet. You can book them here once they sign up.
          {(filters.genre || filters.date || filters.maxFee) && " Genre, date and budget filters don't apply to this list."}
        </p>
        {listedError && <Alert kind="error">{listedError}</Alert>}
        {listed === null ? <Spinner /> : listed.length === 0 ? (
          !listedError && <Card><p className="text-sm" style={{ color: "var(--muted)" }}>No listed musicians match{filters.q || filters.city ? " that name or city" : ""}.</p></Card>
        ) : (
          <>
            <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {listed.map((m) => <ListedCard key={m.sourceArtistId} m={m} />)}
            </div>
            {listed.length < listedTotal && (
              <div className="mt-4 text-center">
                <button onClick={() => loadListed(filters, listedPage + 1)} className="text-sm font-semibold text-purple-600 hover:text-purple-700">
                  Show more ({(listedTotal - listed.length).toLocaleString()} more)
                </button>
              </div>
            )}
          </>
        )}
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

// Each style of act gets its own colours, icon and label, so the grid is easy to scan without photos.
const GENRE_STYLE = {
  dj:        { label: "DJ / Electronic",  Icon: Headphones, tile: "from-sky-500 to-indigo-600",     chip: "bg-sky-50 text-sky-700" },
  latin:     { label: "Latin",            Icon: Flame,      tile: "from-orange-500 to-rose-500",    chip: "bg-orange-50 text-orange-700" },
  jazz:      { label: "Jazz & Blues",     Icon: Piano,      tile: "from-indigo-700 to-blue-500",    chip: "bg-indigo-50 text-indigo-700" },
  funk:      { label: "Funk & Soul",      Icon: Disc3,      tile: "from-fuchsia-500 to-amber-400",  chip: "bg-fuchsia-50 text-fuchsia-700" },
  country:   { label: "Country & Folk",   Icon: Guitar,     tile: "from-amber-500 to-orange-600",   chip: "bg-amber-50 text-amber-800" },
  hiphop:    { label: "Hip-Hop",          Icon: MicVocal,   tile: "from-zinc-700 to-violet-600",    chip: "bg-violet-50 text-violet-700" },
  reggae:    { label: "Reggae & Island",  Icon: Sun,        tile: "from-emerald-500 to-yellow-400", chip: "bg-emerald-50 text-emerald-700" },
  classical: { label: "Classical",        Icon: Music,      tile: "from-slate-600 to-slate-400",    chip: "bg-slate-100 text-slate-700" },
  tribute:   { label: "Tribute & Covers", Icon: Star,       tile: "from-pink-500 to-purple-600",    chip: "bg-pink-50 text-pink-700" },
  rock:      { label: "Rock",             Icon: Drum,       tile: "from-red-600 to-zinc-800",       chip: "bg-red-50 text-red-700" },
  live:      { label: "Live music",       Icon: Music,      tile: "from-purple-500 to-fuchsia-500", chip: "bg-purple-50 text-purple-700" },
} as const;

function ListedCard({ m }: { m: Listed }) {
  const [imgOk, setImgOk] = useState(Boolean(m.imageUrl));
  const style = GENRE_STYLE[m.genre] ?? GENRE_STYLE.live;
  const { Icon } = style;
  return (
    <div className="rounded-2xl border overflow-hidden shadow-sm hover:shadow-md transition-shadow" style={{ background: "var(--card)", borderColor: "var(--border)" }}>
      <div className="h-28 w-full relative">
        {imgOk && m.imageUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={m.imageUrl} alt={m.name} loading="lazy" onError={() => setImgOk(false)} className="absolute inset-0 w-full h-full object-cover" />
        ) : (
          <div className={`absolute inset-0 bg-gradient-to-br ${style.tile} overflow-hidden`}>
            {/* large faint icon as texture, small crisp icon as the badge */}
            <Icon className="absolute -right-4 -bottom-6 w-32 h-32 text-white/15" aria-hidden="true" />
            <div className="absolute left-4 top-4 w-10 h-10 rounded-xl bg-white/20 backdrop-blur-sm flex items-center justify-center">
              <Icon className="w-5 h-5 text-white" aria-hidden="true" />
            </div>
          </div>
        )}
      </div>
      <div className="px-4 py-3">
        <p className="font-semibold truncate" style={{ color: "var(--fg)" }} title={m.name}>{m.name}</p>
        <p className="text-sm truncate mt-0.5" style={{ color: "var(--muted)" }}>
          {[m.city, m.state].filter(Boolean).join(", ") || "City unknown"}
        </p>
        <span className={`inline-block mt-2 text-[11px] font-medium px-2 py-0.5 rounded-full ${style.chip}`}>{style.label}</span>
      </div>
    </div>
  );
}
