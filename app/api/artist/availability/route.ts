import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireArtist } from "@/lib/artist";

const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;

export async function GET() {
  const r = await requireArtist();
  if ("error" in r) return r.error;
  const today = new Date(new Date().toISOString().slice(0, 10));
  const days = await db.availability.findMany({
    where: { artistId: r.artist.id, date: { gte: today } },
    orderBy: { date: "asc" },
  });
  return NextResponse.json(days);
}

/** Mark a range of days open or blocked: { from: "YYYY-MM-DD", to: "YYYY-MM-DD", status: "OPEN" | "BLOCKED" | "CLEAR" } */
export async function POST(req: Request) {
  const r = await requireArtist();
  if ("error" in r) return r.error;
  const { from, to, status } = await req.json();
  if (!ISO_DAY.test(from) || !ISO_DAY.test(to ?? from)) {
    return NextResponse.json({ error: "Pick a start and end date." }, { status: 400 });
  }
  if (!["OPEN", "BLOCKED", "CLEAR"].includes(status)) {
    return NextResponse.json({ error: "Invalid status." }, { status: 400 });
  }
  const start = new Date(from);
  const end = new Date(to ?? from);
  if (end < start) return NextResponse.json({ error: "End date is before the start date." }, { status: 400 });
  const days = Math.round((end.getTime() - start.getTime()) / 864e5) + 1;
  if (days > 366) return NextResponse.json({ error: "Pick a range of a year or less." }, { status: 400 });

  const dates = Array.from({ length: days }, (_, i) => new Date(start.getTime() + i * 864e5));
  if (status === "CLEAR") {
    await db.availability.deleteMany({ where: { artistId: r.artist.id, date: { gte: start, lte: end } } });
  } else {
    await db.$transaction(
      dates.map((date) =>
        db.availability.upsert({
          where: { artistId_date: { artistId: r.artist.id, date } },
          create: { artistId: r.artist.id, date, status },
          update: { status },
        })
      )
    );
  }
  return NextResponse.json({ ok: true, days });
}
