"use client";

interface StatusBadgeProps {
  startAt: string | Date;
  endAt: string | Date | null;
}

export function isExpired(endAt: string | Date | null) {
  return !!endAt && new Date() > new Date(endAt);
}

export function StatusBadge({ startAt, endAt }: StatusBadgeProps) {
  const now = new Date();
  const start = new Date(startAt);
  const end = endAt ? new Date(endAt) : null;

  // Green — active right now (no end date = ongoing)
  if (now >= start && (!end || now <= end)) {
    return (
      <span className="px-2 py-0.5 rounded-full text-xs font-semibold bg-emerald-500 text-white whitespace-nowrap">
        ● ACTIVE
      </span>
    );
  }

  // Red — the end date has passed
  if (end && now > end) {
    return (
      <span className="px-2 py-0.5 rounded-full text-xs font-semibold bg-red-100 text-red-600 whitespace-nowrap">
        ● EXPIRED
      </span>
    );
  }

  // Orange — starts later today (same calendar day, hasn't started yet)
  const startIsToday =
    start > now &&
    start.getFullYear() === now.getFullYear() &&
    start.getMonth() === now.getMonth() &&
    start.getDate() === now.getDate();

  if (startIsToday) {
    return (
      <span className="px-2 py-0.5 rounded-full text-xs font-semibold bg-amber-400 text-white whitespace-nowrap">
        ● TODAY
      </span>
    );
  }

  // Grey — starts on a future date
  return (
    <span className="px-2 py-0.5 rounded-full text-xs font-semibold bg-neutral-400 text-white whitespace-nowrap">
      ● LATER
    </span>
  );
}
