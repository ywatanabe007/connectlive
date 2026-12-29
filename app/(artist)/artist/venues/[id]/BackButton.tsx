"use client";

import { useRouter } from "next/navigation";
import { ArrowLeft } from "lucide-react";

/** Goes back to the Open gigs list (keeping its scroll position), or opens it if there's no history. */
export function BackButton() {
  const router = useRouter();
  return (
    <button
      onClick={() => (window.history.length > 1 ? router.back() : router.push("/artist/gigs"))}
      className="inline-flex items-center gap-1.5 text-sm text-purple-600 hover:text-purple-700 font-medium mb-5"
    >
      <ArrowLeft className="w-4 h-4" /> Back to open gigs
    </button>
  );
}
