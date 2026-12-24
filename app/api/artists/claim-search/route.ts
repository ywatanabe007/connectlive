import { NextResponse } from "next/server";
import { getPool } from "@/lib/mysql-sync";
import { db } from "@/lib/db";

/**
 * Search artist listings the scraping engine has written to the app database,
 * so a musician can claim theirs at signup.
 *
 * Configure in Vercel (ask James for the real table and column names):
 *   MYSQL_ARTIST_TABLE        e.g. tbl_artists
 *   MYSQL_ARTIST_ID_COLUMN    default "id"
 *   MYSQL_ARTIST_NAME_COLUMN  default "artist_name"
 *   MYSQL_ARTIST_CITY_COLUMN  optional
 *   MYSQL_ARTIST_GENRE_COLUMN optional
 * Until MYSQL_ARTIST_TABLE is set, search returns no results and musicians
 * simply create a new profile.
 */
const ident = (v: string | undefined, fallback?: string) => {
  const s = v ?? fallback;
  return s && /^[A-Za-z0-9_]+$/.test(s) ? s : null; // never interpolate anything but a plain identifier
};

export async function GET(req: Request) {
  const name = (new URL(req.url).searchParams.get("name") ?? "").trim();
  if (name.length < 2) return NextResponse.json([]);

  const table = ident(process.env.MYSQL_ARTIST_TABLE);
  const idCol = ident(process.env.MYSQL_ARTIST_ID_COLUMN, "id");
  const nameCol = ident(process.env.MYSQL_ARTIST_NAME_COLUMN, "artist_name");
  const cityCol = ident(process.env.MYSQL_ARTIST_CITY_COLUMN);
  const genreCol = ident(process.env.MYSQL_ARTIST_GENRE_COLUMN);
  if (!table || !idCol || !nameCol) return NextResponse.json([]);

  try {
    const cols = [
      `\`${idCol}\` AS sourceArtistId`,
      `\`${nameCol}\` AS name`,
      cityCol ? `\`${cityCol}\` AS city` : "NULL AS city",
      genreCol ? `\`${genreCol}\` AS genre` : "NULL AS genre",
    ].join(", ");
    const [rows] = await getPool().execute<any[]>(
      `SELECT ${cols} FROM \`${table}\` WHERE \`${nameCol}\` LIKE ? ORDER BY \`${nameCol}\` LIMIT 10`,
      [`%${name}%`]
    );

    // Hide listings already claimed (or awaiting approval) in the portal.
    const ids = rows.map((r) => String(r.sourceArtistId));
    const taken = ids.length
      ? await db.artist.findMany({
          where: { sourceArtistId: { in: ids }, claimStatus: { in: ["PENDING", "APPROVED"] } },
          select: { sourceArtistId: true },
        })
      : [];
    const takenSet = new Set(taken.map((t) => t.sourceArtistId));

    return NextResponse.json(
      rows
        .filter((r) => !takenSet.has(String(r.sourceArtistId)))
        .map((r) => ({ sourceArtistId: String(r.sourceArtistId), name: r.name, city: r.city ?? null, genre: r.genre ?? null }))
    );
  } catch (err) {
    console.error("[artists/claim-search]", err);
    return NextResponse.json({ error: "Search failed." }, { status: 500 });
  }
}
