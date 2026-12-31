"use client";

import { Suspense, useState } from "react";
import { signIn } from "next-auth/react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Search, CheckCircle2, X, Building2, Music } from "lucide-react";
import PasswordInput from "@/components/PasswordInput";
import { fullAddress, mapsUrl } from "@/lib/address";
import ClaimedVenueCard, { type ClaimedVenueLite } from "@/components/ClaimedVenueCard";

type ClaimableVenue = {
  mysqlId: number;
  name: string;
  address: string;
  city: string;
  state: string;
  zip: string;
  phone: string | null;
  website: string | null;
  imageUrl: string | null;
  description: string | null;
  businessType: string | null;
  experienceCategory: string | null;
  groupFriendly: boolean;
  lat: number | null;
  lng: number | null;
  claimed?: false;
};

type SearchResult = ClaimableVenue | (ClaimedVenueLite & { claimed: true });

type ClaimableArtist = { sourceArtistId: string; name: string; city: string | null; genre: string | null };

function SignupForm() {
  const router = useRouter();
  const [form, setForm] = useState({ name: "", email: "", password: "" });
  const [partnerType, setPartnerType] = useState<"VENUE" | "MUSICIAN">("VENUE");
  const isMusician = partnerType === "MUSICIAN";

  // Musician-only state
  const [artistName, setArtistName] = useState("");
  const [tosAccepted, setTosAccepted] = useState(false);
  const [artistResults, setArtistResults] = useState<ClaimableArtist[] | null>(null);
  const [selectedArtist, setSelectedArtist] = useState<ClaimableArtist | null>(null);
  const [artistSearching, setArtistSearching] = useState(false);
  const [artistSearchMsg, setArtistSearchMsg] = useState("");

  async function handleArtistSearch() {
    if (artistName.trim().length < 2) {
      setArtistSearchMsg("Enter your performer or act name first.");
      return;
    }
    setArtistSearching(true);
    setArtistSearchMsg("");
    setArtistResults(null);
    try {
      const res = await fetch(`/api/artists/claim-search?name=${encodeURIComponent(artistName.trim())}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      setArtistResults(data);
      if (data.length === 0) setArtistSearchMsg("No listing found. We'll create a new profile for you.");
    } catch {
      setArtistSearchMsg("Search isn't available right now. We'll create a new profile for you.");
    }
    setArtistSearching(false);
  }
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  // Venue search state
  const [searchName, setSearchName] = useState("");
  const [searchCity, setSearchCity] = useState("");
  const [searching, setSearching] = useState(false);
  const [searchResults, setSearchResults] = useState<SearchResult[] | null>(null);
  const [selectedVenue, setSelectedVenue] = useState<ClaimableVenue | null>(null);
  const [searchError, setSearchError] = useState("");

  const inputCls =
    "w-full px-4 py-2.5 rounded-xl border text-sm focus:outline-none focus:ring-2 focus:ring-purple-500/40 transition-all";
  const inputStyle = { background: "var(--bg)", borderColor: "var(--border)", color: "var(--fg)" };

  async function handleSearch() {
    if (searchName.trim().length < 2) {
      setSearchError("Please enter at least 2 characters.");
      return;
    }
    setSearching(true);
    setSearchError("");
    setSearchResults(null);
    try {
      const params = new URLSearchParams({ name: searchName.trim() });
      if (searchCity.trim()) params.set("city", searchCity.trim());
      const res = await fetch(`/api/venues/search?${params}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      setSearchResults(data);
      if (data.length === 0) setSearchError("No venues found. You can still sign up and set up your venue manually.");
      else if (data.every((v: SearchResult) => v.claimed)) setSearchError("Every match already has an account. If one is yours, choose “I'm the owner”. Otherwise you can sign up and set up a new venue.");
    } catch {
      setSearchError("Search failed. Please try again.");
    }
    setSearching(false);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError("");

    if (form.password.length < 8) {
      setError("Password must be at least 8 characters.");
      setLoading(false);
      return;
    }
    if (isMusician && !artistName.trim()) {
      setError("Please enter your performer or act name.");
      setLoading(false);
      return;
    }
    if (isMusician && !tosAccepted) {
      setError("Please accept the Terms of Service and confirm you own the material you upload.");
      setLoading(false);
      return;
    }

    // 1. Create account (and claim venue server-side if one was selected)
    const res = await fetch("/api/auth/signup", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(
        isMusician
          ? { ...form, partnerType, artistName, tosAccepted, sourceArtistId: selectedArtist?.sourceArtistId ?? null }
          : { ...form, partnerType, mysqlId: selectedVenue?.mysqlId ?? null }
      ),
    });

    const data = await res.json();

    if (!res.ok) {
      setError(data.error || "Failed to create account. Please try again.");
      setLoading(false);
      return;
    }

    // 2. Auto sign-in
    const result = await signIn("credentials", {
      email: form.email,
      password: form.password,
      redirect: false,
    });

    if (result?.error) {
      setError("Account created! Please sign in.");
      router.push("/login");
      return;
    }

    if (isMusician) {
      window.location.href = "/artist";
      return;
    }

    // 3. Navigate — venue claim already happened server-side during signup.
    //    If venueClaimed is false, show error so we can diagnose and still go to onboarding.
    if (selectedVenue && !data.venueClaimed) {
      // Account was created, but the listing couldn't be attached (e.g. it was claimed a moment ago).
      console.error("[signup] venue claim failed", selectedVenue.mysqlId, data.claimError);
      window.location.href = "/onboarding";
      return;
    }
    window.location.href = selectedVenue ? "/dashboard" : "/onboarding";
  }

  return (
    <div className="min-h-screen flex items-center justify-center p-4" style={{ background: "var(--bg)" }}>
      <div className="w-full max-w-md">
        {/* Logo */}
        <div className="text-center mb-8">
          <div className="inline-flex items-center gap-2.5 mb-4">
            <img src="/logo.png" alt="ConnectLive" className="w-10 h-10 object-contain" />
            <span className="text-xl font-bold" style={{ color: "var(--fg)" }}>ConnectLive</span>
          </div>
          <h1 className="text-2xl font-bold" style={{ color: "var(--fg)" }}>Create your account</h1>
          <p className="mt-1 text-sm" style={{ color: "var(--muted)" }}>
            {isMusician ? "Get discovered and booked by local venues" : "Start attracting guests to your venue today"}
          </p>
        </div>

        <div
          className="rounded-2xl p-8 border shadow-sm"
          style={{ background: "var(--card)", borderColor: "var(--border)" }}
        >
          {error && (
            <div className="mb-5 px-4 py-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            {/* Partner type */}
            <div>
              <label className="block text-sm font-medium mb-1.5" style={{ color: "var(--fg)" }}>
                What kind of partner are you?
              </label>
              <div className="grid grid-cols-2 gap-2">
                {([
                  { value: "VENUE", label: "Venue", sub: "Restaurant, bar, music venue…", Icon: Building2 },
                  { value: "MUSICIAN", label: "Performer", sub: "Musician, DJ, comedian, magician, dancer, host…", Icon: Music },
                ] as const).map(({ value, label, sub, Icon }) => {
                  const active = partnerType === value;
                  return (
                    <button
                      key={value}
                      type="button"
                      onClick={() => setPartnerType(value)}
                      aria-pressed={active}
                      className={`text-left p-3 rounded-xl border transition-all ${active ? "border-purple-500 ring-2 ring-purple-500/30" : "hover:border-purple-300"}`}
                      style={{ background: "var(--bg)", borderColor: active ? undefined : "var(--border)" }}
                    >
                      <Icon className={`w-4 h-4 mb-1 ${active ? "text-purple-600" : ""}`} style={active ? undefined : { color: "var(--muted)" }} />
                      <p className="text-sm font-semibold" style={{ color: "var(--fg)" }}>{label}</p>
                      <p className="text-xs" style={{ color: "var(--muted)" }}>{sub}</p>
                    </button>
                  );
                })}
              </div>
              <p className="text-xs mt-1.5" style={{ color: "var(--muted)" }}>
                Each account is one type. You can&apos;t switch later.
              </p>
            </div>

            <div>
              <label className="block text-sm font-medium mb-1.5" style={{ color: "var(--fg)" }}>Full name</label>
              <input
                type="text"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                required
                autoComplete="name"
                placeholder="Jane Smith"
                className={inputCls}
                style={inputStyle}
              />
            </div>

            <div>
              <label className="block text-sm font-medium mb-1.5" style={{ color: "var(--fg)" }}>Email</label>
              <input
                type="email"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                required
                autoComplete="email"
                placeholder={isMusician ? "you@email.com" : "you@venue.com"}
                className={inputCls}
                style={inputStyle}
              />
            </div>

            <div>
              <label className="block text-sm font-medium mb-1.5" style={{ color: "var(--fg)" }}>Password</label>
              <PasswordInput
                value={form.password}
                onChange={(e) => setForm({ ...form, password: e.target.value })}
                required
                autoComplete="new-password"
                minLength={8}
                placeholder="8+ characters"
                className={inputCls}
                style={inputStyle}
              />
            </div>

            {/* Musician: artist name, claim and terms */}
            {isMusician && (
              <div className="rounded-xl border p-4 space-y-3" style={{ borderColor: "var(--border)", background: "var(--bg)" }}>
                <div>
                  <label className="block text-sm font-semibold mb-1.5" style={{ color: "var(--fg)" }}>Performer or act name</label>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={artistName}
                      onChange={(e) => { setArtistName(e.target.value); setSelectedArtist(null); }}
                      onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), handleArtistSearch())}
                      placeholder="The Midnight Owls"
                      className="flex-1 px-3 py-2 rounded-lg border text-sm focus:outline-none focus:ring-2 focus:ring-purple-500/40"
                      style={inputStyle}
                    />
                    <button
                      type="button"
                      onClick={handleArtistSearch}
                      disabled={artistSearching}
                      title="Find my listing on ConnectLive"
                      className="px-3 py-2 rounded-lg bg-purple-600 text-white hover:bg-purple-700 transition-colors disabled:opacity-50 flex-shrink-0"
                    >
                      <Search className="w-4 h-4" />
                    </button>
                  </div>
                  <p className="text-xs mt-1" style={{ color: "var(--muted)" }}>
                    Already listed in the ConnectLive app? Search to claim your listing.
                  </p>
                </div>

                {selectedArtist && (
                  <div className="flex items-center justify-between gap-3 p-3 rounded-lg border border-emerald-300 bg-emerald-50">
                    <div className="flex items-center gap-2 min-w-0">
                      <CheckCircle2 className="w-4 h-4 text-emerald-500 flex-shrink-0" />
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-emerald-800 truncate">Claiming {selectedArtist.name}</p>
                        <p className="text-xs text-emerald-600">We&apos;ll review your claim before your profile goes live.</p>
                      </div>
                    </div>
                    <button type="button" onClick={() => setSelectedArtist(null)} className="text-emerald-600 hover:text-emerald-800 flex-shrink-0">
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                )}

                {artistSearchMsg && <p className="text-xs" style={{ color: "var(--muted)" }}>{artistSearchMsg}</p>}

                {!selectedArtist && artistResults && artistResults.length > 0 && (
                  <div className="space-y-2 max-h-48 overflow-y-auto">
                    {artistResults.map((a) => (
                      <div key={a.sourceArtistId} className="flex items-center justify-between gap-3 p-3 rounded-lg border" style={{ borderColor: "var(--border)" }}>
                        <div className="min-w-0">
                          <p className="text-sm font-medium truncate" style={{ color: "var(--fg)" }}>{a.name}</p>
                          <p className="text-xs truncate" style={{ color: "var(--muted)" }}>{[a.genre, a.city].filter(Boolean).join(" · ")}</p>
                        </div>
                        <button
                          type="button"
                          onClick={() => { setSelectedArtist(a); setArtistName(a.name); setArtistResults(null); }}
                          className="flex-shrink-0 px-3 py-1 rounded-lg text-xs font-semibold text-white bg-purple-600 hover:bg-purple-700 transition-colors"
                        >
                          This is me
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                <label className="flex items-start gap-2 text-sm cursor-pointer" style={{ color: "var(--fg)" }}>
                  <input
                    type="checkbox"
                    checked={tosAccepted}
                    onChange={(e) => setTosAccepted(e.target.checked)}
                    className="mt-0.5 w-4 h-4 accent-purple-600"
                  />
                  <span>
                    I agree to the ConnectLive Terms of Service and confirm that I own, or have the rights to,
                    all music, audio and other material I upload.
                  </span>
                </label>
              </div>
            )}

            {/* Venue search section */}
            {!isMusician && (
            <div
              className="rounded-xl border p-4 space-y-3"
              style={{ borderColor: "var(--border)", background: "var(--bg)" }}
            >
              <div>
                <p className="text-sm font-semibold" style={{ color: "var(--fg)" }}>
                  Is your venue already on ConnectLive?
                </p>
                <p className="text-xs mt-0.5" style={{ color: "var(--muted)" }}>
                  Search to claim your existing profile and skip manual setup.
                </p>
              </div>

              {/* Show selected venue */}
              {selectedVenue ? (
                <div
                  className="flex items-center justify-between gap-3 p-3 rounded-lg border border-emerald-300 bg-emerald-50"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <CheckCircle2 className="w-4 h-4 text-emerald-500 flex-shrink-0" />
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-emerald-800 truncate">{selectedVenue.name}</p>
                      <p className="text-xs text-emerald-600">{fullAddress(selectedVenue)}</p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => { setSelectedVenue(null); setSearchResults(null); }}
                    className="text-emerald-600 hover:text-emerald-800 flex-shrink-0"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              ) : (
                <>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={searchName}
                      onChange={(e) => setSearchName(e.target.value)}
                      onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), handleSearch())}
                      placeholder="Venue name"
                      className="flex-1 min-w-0 px-3 py-2 rounded-lg border text-sm focus:outline-none focus:ring-2 focus:ring-purple-500/40"
                      style={inputStyle}
                    />
                    <input
                      type="text"
                      value={searchCity}
                      onChange={(e) => setSearchCity(e.target.value)}
                      onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), handleSearch())}
                      placeholder="City"
                      className="w-24 min-w-0 px-3 py-2 rounded-lg border text-sm focus:outline-none focus:ring-2 focus:ring-purple-500/40"
                      style={inputStyle}
                    />
                    <button
                      type="button"
                      onClick={handleSearch}
                      disabled={searching}
                      className="px-3 py-2 rounded-lg bg-purple-600 text-white hover:bg-purple-700 transition-colors disabled:opacity-50 flex-shrink-0"
                    >
                      <Search className="w-4 h-4" />
                    </button>
                  </div>

                  {searchError && (
                    <p className="text-xs" style={{ color: "var(--muted)" }}>{searchError}</p>
                  )}

                  {searchResults && searchResults.length > 0 && (
                    <div className="space-y-2">
                      {searchResults.map((v) => v.claimed ? (
                        <ClaimedVenueCard key={`c-${v.venueId}`} venue={v} defaultName={form.name} defaultEmail={form.email} />
                      ) : (
                        <div
                          key={v.mysqlId}
                          className="flex items-center justify-between gap-3 p-3 rounded-lg border cursor-pointer hover:border-purple-400 transition-colors"
                          style={{ borderColor: "var(--border)" }}
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            {v.imageUrl && (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img src={v.imageUrl} alt={v.name} className="w-10 h-10 rounded-lg object-cover flex-shrink-0" />
                            )}
                            <div className="min-w-0">
                              <p className="text-sm font-medium truncate" style={{ color: "var(--fg)" }}>{v.name}</p>
                              <p className="text-xs" style={{ color: "var(--muted)" }}>
                                {v.address?.trim() ? fullAddress(v) : `${fullAddress(v)} · street address not listed`}
                                {(v.address?.trim() || (v.lat != null && v.lng != null)) && (
                                  <a href={mapsUrl(v.name, v.address?.trim() ? fullAddress(v) : "", v.lat, v.lng)} target="_blank" rel="noopener noreferrer"
                                    onClick={(e) => e.stopPropagation()}
                                    className="ml-2 font-medium text-purple-600 hover:underline whitespace-nowrap">Map</a>
                                )}
                              </p>
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => { setSelectedVenue(v); setSearchResults(null); }}
                            className="flex-shrink-0 px-3 py-1 rounded-lg text-xs font-semibold text-white bg-purple-600 hover:bg-purple-700 transition-colors"
                          >
                            Select
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </>
              )}
            </div>
            )}

            <button
              type="submit"
              disabled={loading || (isMusician && !tosAccepted)}
              className="w-full py-2.5 px-4 rounded-xl font-semibold text-white bg-gradient-to-r from-purple-600 to-fuchsia-500 hover:opacity-90 active:scale-[0.98] transition-all disabled:opacity-50 disabled:cursor-not-allowed shadow-md mt-2"
            >
              {loading
                ? !isMusician && selectedVenue ? "Creating & claiming venue…" : "Creating account…"
                : isMusician
                  ? "Create performer account"
                  : selectedVenue ? "Create account & claim venue" : "Create free account"}
            </button>
          </form>

          {!isMusician && (
            <p className="mt-4 text-xs text-center" style={{ color: "var(--muted)" }}>
              By signing up you agree to our Terms of Service and Privacy Policy.
            </p>
          )}
        </div>

        <p className="text-center mt-6 text-sm" style={{ color: "var(--muted)" }}>
          Already have an account?{" "}
          <Link href="/login" className="text-purple-600 hover:text-purple-700 font-semibold">
            Sign in
          </Link>
        </p>
      </div>
    </div>
  );
}

export default function SignupPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center" style={{ background: "var(--bg)" }}>
          <div className="w-8 h-8 border-4 border-purple-600 border-t-transparent rounded-full animate-spin" />
        </div>
      }
    >
      <SignupForm />
    </Suspense>
  );
}
