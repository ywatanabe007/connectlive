"use client";

import { useEffect, useState } from "react";
import { Plus, Trash2, ExternalLink } from "lucide-react";
import { PageHeader, Card, Label, Alert, Spinner, inputCls, inputStyle, primaryBtn, secondaryBtn, fmtDate, fmtTime } from "@/components/ui";

type Gig = {
  id: string; date: string; startTime: string; endTime: string | null; venueName: string; city: string | null;
  ticketUrl: string | null; bookingId: string | null; status: string;
};
type Day = { id: string; date: string; status: "OPEN" | "BLOCKED" };

const today = () => new Date().toISOString().slice(0, 10);

export default function CalendarPage() {
  const [gigs, setGigs] = useState<Gig[]>([]);
  const [days, setDays] = useState<Day[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [gig, setGig] = useState({ date: "", startTime: "20:00", endTime: "", venueName: "", city: "", ticketUrl: "" });
  const [range, setRange] = useState({ from: "", to: "", status: "OPEN" });
  const [busy, setBusy] = useState(false);

  async function load() {
    const [g, d] = await Promise.all([fetch("/api/artist/gigs"), fetch("/api/artist/availability")]);
    if (g.ok) setGigs(await g.json());
    if (d.ok) setDays(await d.json());
    setLoading(false);
  }
  useEffect(() => { load(); }, []);

  async function addGig(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    const res = await fetch("/api/artist/gigs", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(gig) });
    const data = await res.json();
    if (res.ok) {
      setGig({ date: "", startTime: "20:00", endTime: "", venueName: "", city: "", ticketUrl: "" });
      await load();
    } else setError(data.error || "Couldn't add the show.");
    setBusy(false);
  }

  async function removeGig(id: string) {
    if (!confirm("Remove this show?")) return;
    const res = await fetch(`/api/artist/gigs?id=${id}`, { method: "DELETE" });
    const data = await res.json();
    if (res.ok) setGigs((x) => x.filter((g) => g.id !== id));
    else setError(data.error);
  }

  async function saveRange(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    const res = await fetch("/api/artist/availability", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ from: range.from, to: range.to || range.from, status: range.status }),
    });
    const data = await res.json();
    if (res.ok) {
      setRange({ from: "", to: "", status: range.status });
      await load();
    } else setError(data.error || "Couldn't save those dates.");
    setBusy(false);
  }

  if (loading) return <Spinner />;

  const upcoming = gigs.filter((g) => g.date.slice(0, 10) >= today() && g.status !== "CANCELLED");
  const open = days.filter((d) => d.status === "OPEN");
  const blocked = days.filter((d) => d.status === "BLOCKED");

  return (
    <div className="p-8 max-w-3xl mx-auto">
      <PageHeader title="Calendar" subtitle="Your upcoming shows appear in the ConnectLive app. Open dates tell venues when you can be booked." />
      {error && <Alert kind="error">{error}</Alert>}

      <Card>
        <h2 className="font-semibold mb-4" style={{ color: "var(--fg)" }}>Upcoming shows</h2>
        {upcoming.length === 0 ? (
          <p className="text-sm" style={{ color: "var(--muted)" }}>No upcoming shows. Add one below, or accept a booking request.</p>
        ) : (
          <div className="divide-y" style={{ borderColor: "var(--border)" }}>
            {upcoming.map((g) => (
              <div key={g.id} className="py-3 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-sm font-semibold" style={{ color: "var(--fg)" }}>
                    {g.venueName}{g.city ? `, ${g.city}` : ""}
                    {g.bookingId && <span className="ml-2 text-xs px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 font-medium">Booked via ConnectLive</span>}
                  </p>
                  <p className="text-xs" style={{ color: "var(--muted)" }}>
                    {fmtDate(g.date)} · {fmtTime(g.startTime)}{g.endTime ? `–${fmtTime(g.endTime)}` : ""}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  {g.ticketUrl && (
                    <a href={g.ticketUrl} target="_blank" rel="noreferrer" title="Tickets" className="p-2 rounded-lg border" style={{ borderColor: "var(--border)", color: "var(--muted)" }}>
                      <ExternalLink className="w-4 h-4" />
                    </a>
                  )}
                  {!g.bookingId && (
                    <button onClick={() => removeGig(g.id)} title="Remove show" className="p-2 rounded-lg border border-red-200 text-red-500 hover:bg-red-50">
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>

      <Card>
        <h2 className="font-semibold mb-4" style={{ color: "var(--fg)" }}>Add a show</h2>
        <form onSubmit={addGig} className="grid grid-cols-2 gap-4">
          <div className="col-span-2"><Label>Venue *</Label><input value={gig.venueName} onChange={(e) => setGig({ ...gig, venueName: e.target.value })} placeholder="The Blue Note" className={inputCls} style={inputStyle} /></div>
          <div><Label>Date *</Label><input type="date" min={today()} value={gig.date} onChange={(e) => setGig({ ...gig, date: e.target.value })} className={inputCls} style={inputStyle} /></div>
          <div><Label>City</Label><input value={gig.city} onChange={(e) => setGig({ ...gig, city: e.target.value })} className={inputCls} style={inputStyle} /></div>
          <div><Label>Start *</Label><input type="time" value={gig.startTime} onChange={(e) => setGig({ ...gig, startTime: e.target.value })} className={inputCls} style={inputStyle} /></div>
          <div><Label>End</Label><input type="time" value={gig.endTime} onChange={(e) => setGig({ ...gig, endTime: e.target.value })} className={inputCls} style={inputStyle} /></div>
          <div className="col-span-2"><Label>Ticket link</Label><input type="url" value={gig.ticketUrl} onChange={(e) => setGig({ ...gig, ticketUrl: e.target.value })} placeholder="https://tickets.example.com" className={inputCls} style={inputStyle} /></div>
          <div className="col-span-2"><button type="submit" disabled={busy} className={primaryBtn}><Plus className="w-4 h-4" /> Add show</button></div>
        </form>
      </Card>

      <Card>
        <h2 className="font-semibold mb-1" style={{ color: "var(--fg)" }}>Open dates</h2>
        <p className="text-xs mb-4" style={{ color: "var(--muted)" }}>Venues searching by date only see you on dates you mark open. Block dates you can&apos;t play.</p>
        <form onSubmit={saveRange} className="grid grid-cols-4 gap-3 items-end mb-5">
          <div><Label>From</Label><input type="date" min={today()} value={range.from} onChange={(e) => setRange({ ...range, from: e.target.value })} className={inputCls} style={inputStyle} /></div>
          <div><Label>To</Label><input type="date" min={range.from || today()} value={range.to} onChange={(e) => setRange({ ...range, to: e.target.value })} className={inputCls} style={inputStyle} /></div>
          <div>
            <Label>Mark as</Label>
            <select value={range.status} onChange={(e) => setRange({ ...range, status: e.target.value })} className={inputCls} style={inputStyle}>
              <option value="OPEN">Open</option>
              <option value="BLOCKED">Blocked</option>
              <option value="CLEAR">Clear</option>
            </select>
          </div>
          <button type="submit" disabled={busy || !range.from} className={secondaryBtn} style={{ borderColor: "var(--border)", color: "var(--fg)" }}>Save dates</button>
        </form>
        <div className="grid grid-cols-2 gap-4">
          <div>
            <p className="text-xs font-semibold mb-2 text-emerald-700">Open ({open.length})</p>
            <div className="flex flex-wrap gap-1.5">
              {open.slice(0, 60).map((d) => <span key={d.id} className="text-xs px-2 py-1 rounded-lg bg-emerald-50 text-emerald-700">{fmtDate(d.date).replace(/, \d{4}$/, "")}</span>)}
              {open.length === 0 && <span className="text-xs" style={{ color: "var(--muted)" }}>None yet</span>}
            </div>
          </div>
          <div>
            <p className="text-xs font-semibold mb-2 text-red-600">Blocked ({blocked.length})</p>
            <div className="flex flex-wrap gap-1.5">
              {blocked.slice(0, 60).map((d) => <span key={d.id} className="text-xs px-2 py-1 rounded-lg bg-red-50 text-red-600">{fmtDate(d.date).replace(/, \d{4}$/, "")}</span>)}
              {blocked.length === 0 && <span className="text-xs" style={{ color: "var(--muted)" }}>None</span>}
            </div>
          </div>
        </div>
      </Card>
    </div>
  );
}
