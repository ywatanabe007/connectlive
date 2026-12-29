"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { MapPin, Send, Undo2 } from "lucide-react";
import { PageHeader, Card, Label, Alert, Spinner, inputCls, inputStyle, primaryBtn, secondaryBtn, fmtDate, fmtTime, fmtFee } from "@/components/ui";

type Post = {
  id: string; title: string; date: string; startTime: string; endTime: string | null; genres: string[];
  budgetMin: number | null; budgetMax: number | null; details: string | null; status: "OPEN" | "FILLED" | "CANCELLED";
  venue: { id: string; name: string; city: string; state: string; address: string; businessType: string | null; imageUrl: string | null };
  applications: { id: string; status: "PENDING" | "NEGOTIATING" | "ACCEPTED" | "DECLINED" | "WITHDRAWN"; fee: number | null; message: string | null }[];
  _count: { applications: number };
};

const MY_STATUS: Record<string, { label: string; cls: string }> = {
  PENDING: { label: "Applied", cls: "bg-amber-50 text-amber-700" },
  NEGOTIATING: { label: "Counter offer · see Bookings", cls: "bg-purple-50 text-purple-700" },
  ACCEPTED: { label: "You got it!", cls: "bg-emerald-50 text-emerald-700" },
  DECLINED: { label: "Not selected", cls: "bg-gray-100 text-gray-600" },
  WITHDRAWN: { label: "Withdrawn", cls: "bg-gray-100 text-gray-600" },
};

export default function OpenGigsPage() {
  const [data, setData] = useState<{ artistState: string | null; posts: Post[] } | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [applyFor, setApplyFor] = useState<string | null>(null);
  const [form, setForm] = useState({ fee: "", message: "" });
  const [busy, setBusy] = useState<string | null>(null);

  async function load() {
    const res = await fetch("/api/gig-posts");
    const d = await res.json();
    if (res.ok) setData({ artistState: d.artistState, posts: d.posts ?? [] });
    else { setError(d.error || "Couldn't load gigs."); setData({ artistState: null, posts: [] }); }
  }
  useEffect(() => { load(); }, []);

  // Coming back from a venue profile: open the Apply form it asked for, or put
  // the list back where the performer left it.
  useEffect(() => {
    if (!data) return;
    const want = new URLSearchParams(window.location.search).get("apply");
    const scroller = document.querySelector("main");
    if (want) {
      const p = data.posts.find((x) => x.id === want);
      if (p) {
        setApplyFor(p.id);
        setForm({ fee: p.budgetMax != null ? String(p.budgetMax) : "", message: "" });
        setTimeout(() => document.getElementById(`gig-${p.id}`)?.scrollIntoView({ block: "center" }), 50);
      }
      window.history.replaceState(null, "", "/artist/gigs");
    } else {
      const y = Number(sessionStorage.getItem("cl-gigs-scroll") || 0);
      if (y && scroller) setTimeout(() => scroller.scrollTo({ top: y }), 0);
    }
    sessionStorage.removeItem("cl-gigs-scroll");
  }, [data]);

  /** Remember where the list was before opening a venue profile. */
  function rememberScroll() {
    try { sessionStorage.setItem("cl-gigs-scroll", String(document.querySelector("main")?.scrollTop ?? 0)); } catch {}
  }

  async function apply(id: string) {
    setBusy(id); setError(""); setNotice("");
    const res = await fetch(`/api/gig-posts/${id}/apply`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(form) });
    const d = await res.json();
    if (res.ok) {
      setNotice("Application sent. You'll get an email when the venue decides.");
      setApplyFor(null); setForm({ fee: "", message: "" });
      await load();
    } else setError(d.error || "Couldn't send your application.");
    setBusy(null);
  }

  async function withdraw(id: string) {
    setBusy(id);
    const res = await fetch(`/api/gig-posts/${id}/apply`, { method: "DELETE" });
    if (res.ok) await load(); else setError((await res.json()).error);
    setBusy(null);
  }

  if (!data) return <Spinner />;
  const today = new Date().toISOString().slice(0, 10);
  const mine = (p: Post) => p.applications[0];
  const open = data.posts.filter((p) => p.status === "OPEN" && p.date.slice(0, 10) >= today);
  const history = data.posts.filter((p) => !open.includes(p) && mine(p));

  return (
    <div className="p-8 max-w-3xl mx-auto">
      <PageHeader title="Open gigs" subtitle={`Gigs venues have posted${data.artistState ? ` in ${data.artistState}` : ""}. Apply with your fee and a short note, and the venue picks who plays.`} />
      {!data.artistState && (
        <Alert kind="info">Add your home city and state on your <Link href="/artist" className="underline font-semibold">profile</Link> to see gigs near you.</Alert>
      )}
      {error && <Alert kind="error">{error}</Alert>}
      {notice && <Alert kind="success">{notice}</Alert>}

      {open.length === 0 ? (
        <Card><p className="text-sm" style={{ color: "var(--muted)" }}>No open gigs near you right now. We&apos;ll email you when a venue posts one that fits your styles.</p></Card>
      ) : open.map((p) => {
        const app = mine(p);
        const st = app ? MY_STATUS[app.status] : null;
        return (
          <div key={p.id} id={`gig-${p.id}`}><Card>
            <div className="flex items-start justify-between gap-3 flex-wrap">
              <div className="min-w-0">
                <p className="font-semibold text-lg" style={{ color: "var(--fg)" }}>{p.title}</p>
                {/* Venue name and photo open the venue's profile */}
                <Link href={`/artist/venues/${p.venue.id}?gig=${p.id}`} onClick={rememberScroll} className="group mt-1 inline-flex items-center gap-2 text-sm" style={{ color: "var(--fg)" }}>
                  {p.venue.imageUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={p.venue.imageUrl} alt="" className="w-8 h-8 rounded-lg object-cover flex-shrink-0" />
                  ) : (
                    <span className="w-8 h-8 rounded-lg bg-purple-100 text-purple-700 flex items-center justify-center flex-shrink-0"><MapPin className="w-4 h-4" /></span>
                  )}
                  <span><span className="font-medium group-hover:text-purple-700 group-hover:underline">{p.venue.name}</span>, {p.venue.city}</span>
                  <span className="text-xs font-medium text-purple-600 group-hover:underline">View venue</span>
                </Link>
                <p className="text-sm" style={{ color: "var(--muted)" }}>
                  {fmtDate(p.date)} · {fmtTime(p.startTime)}{p.endTime ? `–${fmtTime(p.endTime)}` : ""}
                  {fmtFee(p.budgetMin, p.budgetMax) ? ` · Budget ${fmtFee(p.budgetMin, p.budgetMax)}` : ""}
                </p>
                {p.genres.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 mt-2">{p.genres.map((g) => <span key={g} className="text-xs px-2 py-0.5 rounded-full bg-purple-50 text-purple-700">{g}</span>)}</div>
                )}
                {p.details && <p className="text-sm mt-2" style={{ color: "var(--fg)" }}>{p.details}</p>}
              </div>
              {st && <span className={`text-xs px-2.5 py-1 rounded-full font-medium ${st.cls}`}>{st.label}</span>}
            </div>

            <div className="flex flex-wrap gap-2 mt-4">
              {(!app || app.status === "WITHDRAWN") && applyFor !== p.id && (
                <button onClick={() => { setApplyFor(p.id); setForm({ fee: p.budgetMax != null ? String(p.budgetMax) : "", message: "" }); }} className={primaryBtn}><Send className="w-4 h-4" /> Apply</button>
              )}
              {app?.status === "NEGOTIATING" && (
                <Link href="/artist/bookings" className={primaryBtn}>Review the venue&apos;s offer</Link>
              )}
              {app && app.status !== "WITHDRAWN" && (app.fee != null || app.message) && (
                <div className="w-full rounded-xl px-3 py-2 text-sm" style={{ background: "var(--bg)", color: "var(--fg)" }}>
                  <p className="text-xs font-medium mb-0.5" style={{ color: "var(--muted)" }}>Your application{app.fee != null ? ` · $${app.fee}` : ""}</p>
                  {app.message && <p className="whitespace-pre-line">{app.message}</p>}
                </div>
              )}
              {app?.status === "PENDING" && (
                <button disabled={busy === p.id} onClick={() => withdraw(p.id)} className={secondaryBtn} style={{ borderColor: "var(--border)", color: "var(--fg)" }}><Undo2 className="w-4 h-4" /> Withdraw</button>
              )}
            </div>

            {applyFor === p.id && (
              <div className="mt-4 grid grid-cols-3 gap-3">
                <div><Label>Your fee ($)</Label><input type="number" min={0} value={form.fee} onChange={(e) => setForm({ ...form, fee: e.target.value })} className={inputCls} style={inputStyle} /></div>
                <div className="col-span-3">
                  <Label>Note to the venue</Label>
                  <textarea rows={4} maxLength={1000} value={form.message} onChange={(e) => setForm({ ...form, message: e.target.value })} placeholder="What you'd play, how long, what you bring…" className={`${inputCls} resize-y leading-relaxed`} style={inputStyle} />
                  <p className="text-xs text-right mt-1" style={{ color: "var(--muted)" }}>{form.message.length} / 1000</p>
                </div>
                <div className="col-span-3 flex gap-2">
                  <button disabled={busy === p.id} onClick={() => apply(p.id)} className={primaryBtn}>{busy === p.id ? "Sending…" : "Send application"}</button>
                  <button onClick={() => setApplyFor(null)} className={secondaryBtn} style={{ borderColor: "var(--border)", color: "var(--fg)" }}>Cancel</button>
                </div>
              </div>
            )}
          </Card></div>
        );
      })}

      {history.length > 0 && (
        <>
          <h2 className="text-sm font-semibold mb-3 mt-8" style={{ color: "var(--muted)" }}>Your past applications</h2>
          {history.map((p) => {
            const st = MY_STATUS[mine(p).status] ?? MY_STATUS.DECLINED;
            return (
              <Card key={p.id}>
                <div className="flex items-center justify-between gap-3 flex-wrap">
                  <div>
                    <p className="font-semibold" style={{ color: "var(--fg)" }}>{p.title}</p>
                    <p className="text-sm" style={{ color: "var(--muted)" }}>{p.venue.name} · {fmtDate(p.date)}</p>
                  </div>
                  <span className={`text-xs px-2.5 py-1 rounded-full font-medium ${p.status === "CANCELLED" && mine(p).status !== "ACCEPTED" ? "bg-red-50 text-red-600" : st.cls}`}>
                    {p.status === "CANCELLED" && mine(p).status !== "ACCEPTED" ? "Gig cancelled" : st.label}
                  </span>
                </div>
              </Card>
            );
          })}
        </>
      )}
    </div>
  );
}
