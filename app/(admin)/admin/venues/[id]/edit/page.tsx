import { requireAdmin } from "@/lib/admin";
import { db } from "@/lib/db";
import { notFound } from "next/navigation";
import VenueSettingsForm from "@/components/VenueSettingsForm";

type Props = { params: Promise<{ id: string }> };

/** Admin edits a venue's settings on the owner's behalf, using the owner's own form. */
export default async function AdminEditVenuePage({ params }: Props) {
  await requireAdmin();
  const { id } = await params;
  const venue = await db.venue.findUnique({ where: { id }, select: { id: true, name: true, owner: { select: { email: true } } } });
  if (!venue) notFound();
  return (
    <VenueSettingsForm
      apiUrl={`/api/admin/venues/${venue.id}/settings`}
      adminFor={{ venueName: venue.name, ownerEmail: venue.owner?.email ?? null }}
      backHref={`/admin/venues/${venue.id}`}
    />
  );
}
