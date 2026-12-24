import { db } from "@/lib/db";
import { AlertTriangle, Ban } from "lucide-react";

/**
 * Shown at the top of venue and musician pages: a warning after one cancelled
 * booking, or a suspension notice after a second. Returns true when suspended
 * so the layout can hide the page content.
 */
export async function getAccountStatus(userId: string) {
  const u = await db.user.findUnique({
    where: { id: userId },
    select: { cancellationStrikes: true, suspended: true },
  });
  return { strikes: u?.cancellationStrikes ?? 0, suspended: u?.suspended ?? false };
}

export function AccountStatusBanner({ strikes, suspended }: { strikes: number; suspended: boolean }) {
  if (suspended) {
    return (
      <div className="m-8 p-6 rounded-2xl border border-red-200 bg-red-50 text-red-800">
        <div className="flex items-center gap-2 font-semibold mb-1">
          <Ban className="w-5 h-5" /> Your account is suspended
        </div>
        <p className="text-sm">
          This account cancelled more than one confirmed booking, so it has been removed from the
          ConnectLive platform. If you think this is a mistake, contact support@connectlive.app.
        </p>
      </div>
    );
  }
  if (strikes >= 1) {
    return (
      <div className="mx-8 mt-6 px-4 py-3 rounded-xl border border-amber-200 bg-amber-50 text-amber-800 text-sm flex items-start gap-2">
        <AlertTriangle className="w-4 h-4 mt-0.5 flex-shrink-0" />
        <span>
          <strong>Warning:</strong> you cancelled a confirmed booking. One more cancellation will remove
          your account from the platform.
        </span>
      </div>
    );
  }
  return null;
}
