"use client";

import { useState } from "react";
import { Search } from "lucide-react";
import ClaimedVenueCard, { type ClaimedVenueLite } from "@/components/ClaimedVenueCard";
import { fullAddress, mapsUrl } from "@/lib/address";

type Open = { claimed?: false; mysqlId: number; name: string; address: string; city: string; state: string; zip: string; imageUrl: string | null; lat: number | null; lng: number | null };
type Result = Open | (ClaimedVenueLite & { claimed: true });

/** Search ConnectLive's venue listings by name and claim one (used when setting up or adding a venue). */
export default function VenueNameClaim({ onClaim, claiming, defaultName = "", defaultEmail = "" }: {
  onClaim: (mysqlId: number) => void; claiming: boolean; defaultName?: string; defaultEmail?: string;
}) {
  const [name, setName] = useState("");
  const [city, setCity] = useState("");
  const [results, setResults] = useState<Result[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [msg, setMsg] = useState("");

  async function search() {
    if (name.trim().length < 2) { setMsg("Type at least 2 letters of the venue name."); return; }
    setLoading(true); setMsg("");
    const res = await fetch(`/api/venues/search?name=${encodeURIComponent(name.trim())}&city=${encodeURIComponent(city.trim())}`);
    const data: Result[] = res.ok ? await res.json() : [];
    setResults(data);
    if (!data.length) setMsg("No listings found. Fill in the details below to set it up.");
    setLoading(false);
  }

  const field = "px-3 py-2 rounded-lg border text-sm focus:outline-none focus:ring-2 focus:ring-purple-500/40 min-w-0";
  const fieldStyle = { background: "var(--bg)", borderColor: "var(--border)", color: "var(--fg)" };

  return (
    <div className="rounded-2xl p-5 border mb-5" style={{ background: "var(--card)", borderColor: "var(--border)" }}>
      <p className="text-sm font-semibold" style={{ color: "var(--fg)" }}>Is the venue already on ConnectLive?</p>
      <p className="text-xs mt-0.5 mb-3" style={{ color: "var(--muted)" }}>Search to claim its listing and skip the setup steps.</p>
      <form onSubmit={(e) => { e.preventDefault(); search(); }} className="flex gap-2">
        <input className={`${field} flex-1`} style={fieldStyle} placeholder="Venue name" value={name} onChange={(e) => setName(e.target.value)} />
        <input className={`${field} w-28`} style={fieldStyle} placeholder="City" value={city} onChange={(e) => setCity(e.target.value)} />
        <button type="submit" disabled={loading} className="px-3 rounded-lg bg-purple-600 text-white hover:bg-purple-700 disabled:opacity-50" aria-label="Search">
          <Search className="w-4 h-4" />
        </button>
      </form>
      {msg && <p className="text-xs mt-2" style={{ color: "var(--muted)" }}>{msg}</p>}
      {results && results.length > 0 && (
        <div className="space-y-2 mt-3">
          {results.map((v) => v.claimed ? (
            <ClaimedVenueCard key={`c-${v.venueId}`} venue={v} defaultName={defaultName} defaultEmail={defaultEmail} />
          ) : (
            <div key={v.mysqlId} className="flex items-center justify-between gap-3 p-3 rounded-lg border" style={{ borderColor: "var(--border)" }}>
              <div className="min-w-0">
                <p className="text-sm font-medium truncate" style={{ color: "var(--fg)" }}>{v.name}</p>
                <p className="text-xs" style={{ color: "var(--muted)" }}>
                  {v.address?.trim() ? fullAddress(v) : `${fullAddress(v)} · street address not listed`}
                  {(v.address?.trim() || (v.lat != null && v.lng != null)) && (
                    <a href={mapsUrl(v.name, v.address?.trim() ? fullAddress(v) : "", v.lat, v.lng)} target="_blank" rel="noopener noreferrer"
                      className="ml-2 font-medium text-purple-600 hover:underline whitespace-nowrap">Map</a>
                  )}
                </p>
              </div>
              <button type="button" disabled={claiming} onClick={() => onClaim(v.mysqlId)}
                className="flex-shrink-0 px-3 py-1.5 rounded-lg text-xs font-semibold text-white bg-purple-600 hover:bg-purple-700 disabled:opacity-50">
                {claiming ? "Claiming…" : "Claim"}
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
