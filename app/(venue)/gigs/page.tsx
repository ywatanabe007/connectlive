"use client";

import { useEffect, useState } from "react";
import { Plus, Check, X, Users, ExternalLink, MapPin, MessageSquare } from "lucide-react";
import { MUSIC_GENRES } from "@/lib/constants";
import { Card, Label, Alert, Spinner, inputCls, inputStyle, primaryBtn, secondaryBtn, fmtDate, fmtTime, fmtFee } from "@/components/ui";
import { SamplePlayer } from "@/components/SamplePlayer";
import Link from "next/link";
import { LiveMusicTabs } from "@/components/LiveMusicTabs";

type Applicant = {
  id: string; status: string; fee: number | null; message: string | null;
  artist: {
    id: string; name: string; city: string | null; state: string | null; genres: string[]; groupSize: string | null; bio: string | null;
    feeMin: number | null; feeMax: number | null; imageUrl: string | null; spotifyUrl: string | null; youtubeUrl: string | null; instagramUrl: string | null;
    samples: { id: string; title: string; url: string }[];
  };
};
type Post = {
  id: string; title: string; date: string; startTime: string; endTime: string | null; genres: string[];
  budgetMin: number | null; budgetMax: number | null; details: string | null; status: "OPEN" | "FILLED" | "CANCELLED";
  applications: Applicant[];
};

const today = () => new Date().toISOString().slice(0, 10);
const EMPTY = { title: "", date: "", startTime: "20:00", endTime: "", genres: [] as string[], budgetMin: "", budgetMax: "", details: "" };

export default function VenueGigsPage() {
  const [posts, setPosts] = useState<Post[] | null>(null);
  const [form, setForm] = useState(EMPTY);
  const [showForm, setShowForm] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  async function load() {
    const res = await fetch("/api/gig-posts");
    const d = await res.json();
    if (res.ok) setPosts(d.posts ?? []);
    else { setError(d.error || "Couldn't load your gigs."); setPosts([]); }
  }
  useEffect(() => {
    load();
    if (new URLSearchParams(window.location.search).get("new") === "1") setShowForm(true);
  }, []);

  async function post(e: React.FormEvent) {
    e.preventDefault();
    setBusy("new"); setError(""); setNotice("");
    const res = await fetch("/api/gig-posts", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(form) });
    const d = await res.json();
    if (res.ok) {
      setForm(EMPTY); setShowForm(false);
      setNotice("Gig posted. Performers on the portal in your state have been emailed, and applicants will show up here.");
      await load();
    } else setError(d.error || "Couldn't post the gig.");
    setBusy(null);
  }

  const [counterFor, setCounterFor] = useState<string | null>(null);
  const [counterForm, setCounterForm] = useState({ fee: "", note: "" });

  /** Offer an applicant a different fee: the back-and-forth continues in Bookings. */
  async function counter(postId: string, appId: string) {
    setBusy(appId); setError(""); setNotice("");
    const res = await fetch(`/api/gig-posts/${postId}/applications/${appId}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "counter", ...counterForm }) });
    const d = await res.json();
    if (res.ok) {
      setNotice("Counter offer sent. The performer can accept, suggest another fee, or decline. Follow it under Bookings.");
      setCounterFor(null); setCounterForm({ fee: "", note: "" });
      await load();
    } else setError(d.error || "Couldn't send the counter offer.");
    setBusy(null);
  }

  async function decide(postId: string, appId: string, action: "accept" | "decline") {
    if (action === "accept" && !confirm("Book this musician? This confirms the booking and closes the gig to other applicants.")) return;
    setBusy(appId); setError(""); setNotice("");
    let res = await fetch(`/api/gig-posts/${postId}/applications/${appId}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action }) });
    let d = await res.json();
    // Already booked with this performer that day? Ask before booking a second show.
    if (res.status === 409 && d.code === "ALREADY_BOOKED") {
      if (!confirm(`${d.error} Book anyway?`)) { setBusy(null); return; }
      res = await fetch(`/api/gig-posts/${postId}/applications/${appId}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action, force: true }) });
      d = await res.json();
    }
    if (res.ok) {
      if (action === "accept") setNotice("Booked! The show is now on your Events page and in the ConnectLive app, and it's listed under Bookings. Pay the musician directly as agreed.");
      await load();
    } else setError(d.error || "Something went wrong.");
    setBusy(null);
  }

  async function cancel(postId: string) {
    if (!confirm("Cancel this gig? Applicants will be told.")) return;
    setBusy(postId);
    const res = await fetch(`/api/gig-posts/${postId}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "cancel" }) });
    if (res.ok) await load(); else setError((await res.json()).error);
    setBusy(null);
  }

  const toggleGenre = (g: string) => setForm((f) => ({ ...f, genres: f.genres.includes(g) ? f.genres.filter((x) => x !== g) : [...f.genres, g] }));

  if (!posts) return <Spinner />;
  const open = posts.filter((p) => p.status === "OPEN" && p.date.slice(0, 10) >= today());
  // A filled gig is a confirmed booking (shown under Bookings with the gig's
  // name), so it isn't repeated here. Only cancelled or expired gigs remain.
  const filled = posts.filter((p) => p.status === "FILLED").length;
  const closed = posts.filter((p) => !open.includes(p) && p.status !== "FILLED").reverse();

  return (
    <div className="p-8 max-w-5xl mx-auto">
      <LiveMusicTabs
        description="Post the gig you need. Performers in your state apply with their fee, and you pick who plays."
        action={!showForm ? <button onClick={() => setShowForm(true)} className={primaryBtn}><Plus className="w-4 h-4" /> Post a gig</button> : undefined}
      />
      {error && <Alert kind="error">{error}</Alert>}
      {notice && <Alert kind="success">{notice}</Alert>}

      {showForm && (
        <Card>
          <h2 className="font-semibold mb-4" style={{ color: "var(--fg)" }}>Post a gig</h2>
          <form onSubmit={post} className="grid grid-cols-2 gap-4">
            <div className="col-span-2"><Label>Title *</Label><input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="Friday night acoustic set" className={inputCls} style={inputStyle} /></div>
            <div><Label>Date *</Label><input type="date" min={today()} value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} className={inputCls} style={inputStyle} /></div>
            <div className="grid grid-cols-2 gap-2">
              <div><Label>Start *</Label><input type="time" value={form.startTime} onChange={(e) => setForm({ ...form, startTime: e.target.value })} className={inputCls} style={inputStyle} /></div>
              <div><Label>End</Label><input type="time" value={form.endTime} onChange={(e) => setForm({ ...form, endTime: e.target.value })} className={inputCls} style={inputStyle} /></div>
            </div>
            <div><Label>Budget from ($)</Label><input type="number" min={0} value={form.budgetMin} onChange={(e) => setForm({ ...form, budgetMin: e.target.value })} placeholder="200" className={inputCls} style={inputStyle} /></div>
            <div><Label>Budget up to ($)</Label><input type="number" min={0} value={form.budgetMax} onChange={(e) => setForm({ ...form, budgetMax: e.target.value })} placeholder="400" className={inputCls} style={inputStyle} /></div>
            <div className="col-span-2">
              <Label>Styles you&apos;re looking for</Label>
              <div className="flex flex-wrap gap-2">
                {MUSIC_GENRES.map((g) => {
                  const on = form.genres.includes(g);
                  return (
                    <button key={g} type="button" onClick={() => toggleGenre(g)} aria-pressed={on}
                      className={`px-3 py-1.5 rounded-full text-xs font-medium border transition-colors ${on ? "bg-purple-600 border-purple-600 text-white" : "hover:border-purple-400"}`}
                      style={on ? undefined : { borderColor: "var(--border)", color: "var(--fg)" }}>
                      {g}
                    </button>
                  );
                })}
              </div>
              <p className="text-xs mt-1.5" style={{ color: "var(--muted)" }}>Leave empty to welcome any style.</p>
            </div>
            <div className="col-span-2"><Label>Details</Label><textarea rows={3} value={form.details} onChange={(e) => setForm({ ...form, details: e.target.value })} placeholder="The crowd, the room, sound system, load-in, set length…" className={inputCls} style={inputStyle} /></div>
            <p className="col-span-2 text-xs" style={{ color: "var(--muted)" }}>You pay the musician directly. ConnectLive doesn&apos;t handle payment.</p>
            <div className="col-span-2 flex gap-2">
              <button type="submit" disabled={busy === "new"} className={primaryBtn}>{busy === "new" ? "Posting…" : "Post gig"}</button>
              <button type="button" onClick={() => setShowForm(false)} className={secondaryBtn} style={{ borderColor: "var(--border)", color: "var(--fg)" }}>Cancel</button>
            </div>
          </form>
        </Card>
      )}

      <h2 className="text-sm font-semibold mb-3 mt-2" style={{ color: "var(--muted)" }}>Open gigs ({open.length})</h2>
      {open.length === 0 && !showForm && (
        <Card><p className="text-sm" style={{ color: "var(--muted)" }}>No open gigs. Post one and local musicians can apply.</p></Card>
      )}

      {open.map((p) => {
        const pending = p.applications.filter((a) => a.status === "PENDING" || a.status === "NEGOTIATING");
        return (
          <Card key={p.id}>
            <div className="flex items-start justify-between gap-3 flex-wrap">
              <div>
                <p className="font-semibold text-lg" style={{ color: "var(--fg)" }}>{p.title}</p>
                <p className="text-sm" style={{ color: "var(--muted)" }}>
                  {fmtDate(p.date)} · {fmtTime(p.startTime)}{p.endTime ? `–${fmtTime(p.endTime)}` : ""}
                  {fmtFee(p.budgetMin, p.budgetMax) ? ` · ${fmtFee(p.budgetMin, p.budgetMax)}` : ""}
                </p>
                {p.genres.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 mt-2">{p.genres.map((g) => <span key={g} className="text-xs px-2 py-0.5 rounded-full bg-purple-50 text-purple-700">{g}</span>)}</div>
                )}
              </div>
              <div className="flex items-center gap-2">
                <span className="text-xs px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 font-medium inline-flex items-center gap-1"><Users className="w-3 h-3" />{pending.length} applicant{pending.length === 1 ? "" : "s"}</span>
                <button disabled={busy === p.id} onClick={() => cancel(p.id)} className="text-xs text-red-600 hover:underline">Cancel gig</button>
              </div>
            </div>

            <div className="mt-4 space-y-3">
              {pending.length === 0 ? (
                <p className="text-sm" style={{ color: "var(--muted)" }}>No applicants yet. Performers in your state have been emailed.</p>
              ) : pending.map((a) => (
                <div key={a.id} className="rounded-xl border p-4" style={{ borderColor: "var(--border)", background: "var(--bg)" }}>
                  <div className="flex items-start justify-between gap-3 flex-wrap">
                    <div className="min-w-0 flex items-start gap-3">
                      {a.artist.imageUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={a.artist.imageUrl} alt="" className="w-12 h-12 rounded-xl object-cover flex-shrink-0" />
                      ) : (
                        <div className="w-12 h-12 rounded-xl bg-purple-100 text-purple-700 font-bold flex items-center justify-center flex-shrink-0">{a.artist.name.charAt(0).toUpperCase()}</div>
                      )}
                      <div className="min-w-0">
                      <Link href={`/musicians/${a.artist.id}?from=gigs`} className="font-semibold hover:text-purple-700 hover:underline" style={{ color: "var(--fg)" }}>{a.artist.name}</Link>
                      <p className="text-xs inline-flex items-center gap-1" style={{ color: "var(--muted)" }}>
                        <MapPin className="w-3 h-3" />{[a.artist.city, a.artist.state].filter(Boolean).join(", ") || "Location not set"}
                        {a.artist.groupSize ? ` · ${a.artist.groupSize}` : ""}
                        {a.artist.genres.length ? ` · ${a.artist.genres.slice(0, 3).join(", ")}` : ""}
                      </p>
                      {a.artist.bio && <p className="text-sm mt-1 line-clamp-2" style={{ color: "var(--fg)" }}>{a.artist.bio}</p>}
                      </div>
                    </div>
                    <span className="text-sm font-semibold text-purple-700">{a.fee != null ? `$${a.fee}` : fmtFee(a.artist.feeMin, a.artist.feeMax) ?? "Fee not given"}</span>
                  </div>
                  {a.message && <p className="text-sm mt-2 italic" style={{ color: "var(--fg)" }}>“{a.message}”</p>}
                  {a.artist.samples.length > 0 && (
                    <div className="mt-3 grid sm:grid-cols-2 gap-2">
                      {a.artist.samples.map((s) => (
                        <div key={s.id}><p className="text-xs mb-1" style={{ color: "var(--muted)" }}>{s.title}</p><SamplePlayer url={s.url} compact /></div>
                      ))}
                    </div>
                  )}
                  <div className="flex flex-wrap items-center gap-3 mt-3">
                    {a.status === "NEGOTIATING" ? (
                      <Link href="/bookings" className="inline-flex items-center gap-1.5 text-sm font-medium px-3 py-2 rounded-xl bg-purple-50 text-purple-700 hover:bg-purple-100">
                        <MessageSquare className="w-4 h-4" /> Negotiating · continue in Bookings
                      </Link>
                    ) : (
                      <>
                        <button disabled={busy === a.id} onClick={() => decide(p.id, a.id, "accept")} className={primaryBtn}><Check className="w-4 h-4" /> Book{a.fee != null ? ` at $${a.fee}` : ""}</button>
                        <button disabled={busy === a.id} onClick={() => { setCounterFor(counterFor === a.id ? null : a.id); setCounterForm({ fee: "", note: "" }); }} className={secondaryBtn} style={{ borderColor: "var(--border)", color: "var(--fg)" }}><MessageSquare className="w-4 h-4" /> Counter</button>
                        <button disabled={busy === a.id} onClick={() => decide(p.id, a.id, "decline")} className={secondaryBtn} style={{ borderColor: "var(--border)", color: "var(--fg)" }}><X className="w-4 h-4" /> Decline</button>
                      </>
                    )}
                    <Link href={`/musicians/${a.artist.id}?from=gigs`} className={secondaryBtn} style={{ borderColor: "var(--border)", color: "var(--fg)" }}>View full profile</Link>
                    {[["Spotify", a.artist.spotifyUrl], ["YouTube", a.artist.youtubeUrl], ["Instagram", a.artist.instagramUrl]].filter(([, u]) => u).map(([label, u]) => (
                      <a key={label} href={u!} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-xs text-purple-600 hover:underline">{label}<ExternalLink className="w-3 h-3" /></a>
                    ))}
                  </div>
                  {counterFor === a.id && (
                    <div className="mt-3 grid grid-cols-3 gap-3">
                      <div><Label>Fee you&apos;ll pay ($)</Label><input type="number" min={0} value={counterForm.fee} onChange={(e) => setCounterForm({ ...counterForm, fee: e.target.value })} placeholder={a.fee != null ? String(a.fee) : ""} className={inputCls} style={inputStyle} /></div>
                      <div className="col-span-2"><Label>Note</Label><input value={counterForm.note} onChange={(e) => setCounterForm({ ...counterForm, note: e.target.value })} placeholder="Our budget is $500 for a 3-hour set…" className={inputCls} style={inputStyle} /></div>
                      <div className="col-span-3 flex items-center gap-2">
                        <button disabled={busy === a.id || !counterForm.fee} onClick={() => counter(p.id, a.id)} className={primaryBtn}>Send counter offer</button>
                        <button onClick={() => setCounterFor(null)} className={secondaryBtn} style={{ borderColor: "var(--border)", color: "var(--fg)" }}>Cancel</button>
                        <span className="text-xs" style={{ color: "var(--muted)" }}>They can accept, suggest another fee, or decline. It continues under Bookings.</span>
                      </div>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </Card>
        );
      })}

      {filled > 0 && (
        <p className="text-sm mt-6" style={{ color: "var(--muted)" }}>
          {filled} filled gig{filled === 1 ? " is" : "s are"} now in{" "}
          <Link href="/bookings" className="text-purple-600 hover:text-purple-700 font-medium">Bookings</Link>, under the gig&apos;s name.
        </p>
      )}

      {closed.length > 0 && (
        <details className="mt-6">
          <summary className="text-sm font-semibold cursor-pointer select-none" style={{ color: "var(--muted)" }}>Cancelled and expired gigs ({closed.length})</summary>
          <div className="mt-3">
            {closed.map((p) => (
              <Card key={p.id}>
                <div className="flex items-center justify-between gap-3 flex-wrap">
                  <div>
                    <p className="font-semibold" style={{ color: "var(--fg)" }}>{p.title}</p>
                    <p className="text-sm" style={{ color: "var(--muted)" }}>{fmtDate(p.date)} · {fmtTime(p.startTime)}</p>
                  </div>
                  <span className={`text-xs px-2.5 py-1 rounded-full font-medium ${p.status === "CANCELLED" ? "bg-red-50 text-red-600" : "bg-gray-100 text-gray-600"}`}>
                    {p.status === "CANCELLED" ? "Cancelled" : "Expired"}
                  </span>
                </div>
              </Card>
            ))}
          </div>
        </details>
      )}
    </div>
  );
}
