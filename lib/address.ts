/** One-line address, e.g. "16920 Sierra Lakes Pkwy, Fontana, CA 92336". Skips parts already in the street line. */
export function fullAddress(v: { address?: string | null; city?: string | null; state?: string | null; zip?: string | null }): string {
  const street = (v.address ?? "").trim().replace(/,\s*$/, "");
  const low = street.toLowerCase();
  const city = (v.city ?? "").trim();
  const stateZip = [v.state, v.zip].map((x) => (x ?? "").trim()).filter(Boolean).join(" ");
  const parts = [street];
  if (city && !low.includes(city.toLowerCase())) parts.push(city);
  if (stateZip && !(v.state && low.includes(`, ${v.state.trim().toLowerCase()}`))) parts.push(stateZip);
  return parts.filter(Boolean).join(", ");
}

/** Google Maps search link for an address, so people can check they picked the right location. */
export function mapsUrl(name: string, address: string, lat?: number | null, lng?: number | null): string {
  if (!address && lat != null && lng != null) return `https://www.google.com/maps/search/?api=1&query=${lat},${lng}`;
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${name}, ${address}`)}`;
}
