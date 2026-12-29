"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { Search, Megaphone, Handshake } from "lucide-react";

const tabs = [
  { href: "/musicians", label: "Find performers", icon: Search, badge: null },
  { href: "/gigs", label: "Open gigs", icon: Megaphone, badge: "gigs" },
  { href: "/bookings", label: "Bookings", icon: Handshake, badge: "bookings" },
] as const;

/**
 * Heading and tab bar shared by the venue's three live-music pages, so finding,
 * posting and booking performers read as one place. Badges count what's waiting
 * on the venue: new gig applicants and performers' counter offers.
 */
export function LiveMusicTabs({ description, action }: { description?: string; action?: React.ReactNode }) {
  const pathname = usePathname();
  const [counts, setCounts] = useState<{ gigs: number; bookings: number } | null>(null);

  useEffect(() => {
    fetch("/api/live-music/counts").then((r) => (r.ok ? r.json() : null)).then(setCounts).catch(() => {});
  }, [pathname]);

  return (
    <div className="mb-6">
      <h1 className="text-2xl font-bold mb-4" style={{ color: "var(--fg)" }}>Book Performers</h1>
      <div className="flex gap-1 border-b overflow-x-auto" style={{ borderColor: "var(--border)" }}>
        {tabs.map(({ href, label, icon: Icon, badge }) => {
          const active = pathname === href || pathname.startsWith(href + "/");
          const n = badge && counts ? counts[badge] : 0;
          return (
            <Link
              key={href}
              href={href}
              className={`inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium border-b-2 -mb-px whitespace-nowrap transition-colors ${
                active ? "border-purple-600 text-purple-700" : "border-transparent hover:text-purple-700"
              }`}
              style={active ? undefined : { color: "var(--muted)" }}
            >
              <Icon className="w-4 h-4" />
              {label}
              {n > 0 && <span className="min-w-5 h-5 px-1.5 rounded-full bg-amber-400 text-amber-950 text-[11px] font-bold inline-flex items-center justify-center">{n}</span>}
            </Link>
          );
        })}
      </div>
      {(description || action) && (
        <div className="mt-4 flex items-center justify-between gap-4 flex-wrap">
          {description && <p className="text-sm" style={{ color: "var(--muted)" }}>{description}</p>}
          {action}
        </div>
      )}
    </div>
  );
}
