import { getPool, cleanScrapedDescription } from "@/lib/mysql-sync";

/**
 * Musicians the scraping engine has written to the app database.
 *
 * They live in the same table as venues, marked by `source`. Settings (Vercel):
 *   MYSQL_MUSIC_SOURCES        comma-separated, default "local_music,osm_music,overture_music"
 *   MYSQL_VENUE_TABLE_PROD     table to read (falls back to MYSQL_VENUE_TABLE)
 * Only rows with an `artist_name` are shown, and that column is the musician's name.
 */
export const MUSIC_SOURCES = (process.env.MYSQL_MUSIC_SOURCES ?? "local_music,osm_music,overture_music")
  .split(",")
  .map((s) => s.trim())
  .filter(Boolean);

const TABLE = (() => {
  const t = process.env.MYSQL_VENUE_TABLE_PROD ?? process.env.MYSQL_VENUE_TABLE ?? "tbl_venues_near_you_staging";
  return /^[A-Za-z0-9_]+$/.test(t) ? t : "tbl_venues_near_you_staging";
})();

/**
 * Find the column that holds the artist's name. Prefers `artist_name`; otherwise
 * the closest match. Cached per server instance.
 */
let artistColumnCache: string | null = null;
export class ArtistColumnMissing extends Error {}

async function artistColumn(): Promise<string> {
  if (artistColumnCache) return artistColumnCache;
  const [cols] = await getPool().query<any[]>(
    `SELECT COLUMN_NAME AS name FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ?`,
    [TABLE]
  );
  const names: string[] = cols.map((c) => String(c.name ?? c.COLUMN_NAME));
  const find = (re: RegExp) => names.find((n) => re.test(n));
  const col =
    find(/^artist_?name$/i) ??
    find(/^(artists?|performers?|performer_?name|band_?name|act_?name|artist_?names)$/i) ??
    find(/artist|performer/i);
  if (!col) {
    // Say where an artist_name column does exist, to point us at the right table.
    const [elsewhere] = await getPool().query<any[]>(
      `SELECT TABLE_NAME AS t, COLUMN_NAME AS c FROM information_schema.COLUMNS
        WHERE TABLE_SCHEMA = DATABASE() AND (COLUMN_NAME LIKE '%artist%' OR COLUMN_NAME LIKE '%performer%')
        ORDER BY TABLE_NAME LIMIT 30`
    );
    const found = elsewhere.map((r) => `${r.t ?? r.TABLE_NAME}.${r.c ?? r.COLUMN_NAME}`);
    throw new ArtistColumnMissing(
      `No artist name column in ${TABLE}. Its columns are: ${names.join(", ")}.` +
        (found.length ? ` Artist columns found in other tables: ${found.join(", ")}.` : " No other table has an artist column either.")
    );
  }
  artistColumnCache = col;
  return col;
}

/** "live_band" → "Live band" */
function prettyLabel(v: unknown): string | null {
  if (typeof v !== "string" || !v.trim()) return null;
  const t = v.trim().replace(/[_-]+/g, " ").toLowerCase();
  return t.charAt(0).toUpperCase() + t.slice(1);
}

export type ScrapedMusician = {
  sourceArtistId: string;
  name: string;
  city: string | null;
  state: string | null;
  category: string | null;
  description: string | null;
  imageUrl: string | null;
  url: string | null;
  source: string;
};

/**
 * Search scraped musicians by artist name and/or city. Rows with the same
 * artist name are merged into one musician (the engine may list an act once per show).
 */
export async function searchScrapedMusicians(opts: {
  q?: string;
  city?: string;
  limit?: number;
  offset?: number;
  excludeIds?: string[];
}): Promise<{ total: number; musicians: ScrapedMusician[] }> {
  if (MUSIC_SOURCES.length === 0) return { total: 0, musicians: [] };
  const limit = Math.min(100, Math.max(1, opts.limit ?? 24));
  const offset = Math.max(0, opts.offset ?? 0);

  const A = `\`${await artistColumn()}\``;
  const where: string[] = [
    `source IN (${MUSIC_SOURCES.map(() => "?").join(", ")})`,
    `${A} IS NOT NULL`,
    `TRIM(${A}) <> ''`,
  ];
  const params: (string | number)[] = [...MUSIC_SOURCES];
  if (opts.q) {
    where.push(`${A} LIKE ?`);
    params.push(`%${opts.q}%`);
  }
  if (opts.city) {
    where.push("city LIKE ?");
    params.push(`%${opts.city}%`);
  }
  if (opts.excludeIds?.length) {
    where.push(`id NOT IN (${opts.excludeIds.map(() => "?").join(", ")})`);
    params.push(...opts.excludeIds);
  }
  const whereSql = where.join(" AND ");
  const pool = getPool();

  const [countRows] = await pool.query<any[]>(
    `SELECT COUNT(DISTINCT LOWER(TRIM(${A}))) AS total FROM \`${TABLE}\` WHERE ${whereSql}`,
    params
  );
  const [rows] = await pool.query<any[]>(
    `SELECT MIN(id) AS id,
            MIN(TRIM(${A})) AS name,
            MAX(city) AS city,
            MAX(state) AS state,
            MAX(COALESCE(experience_category, business_type)) AS category,
            MAX(description) AS description,
            MAX(image_url) AS imageUrl,
            MAX(event_url) AS url,
            MIN(source) AS source
       FROM \`${TABLE}\`
      WHERE ${whereSql}
      GROUP BY LOWER(TRIM(${A}))
      ORDER BY name ASC
      LIMIT ${limit} OFFSET ${offset}`,
    params
  );

  return {
    total: Number(countRows[0]?.total ?? 0),
    musicians: rows.map((r) => ({
      sourceArtistId: String(r.id),
      name: String(r.name),
      city: r.city ?? null,
      state: r.state ?? null,
      category: prettyLabel(r.category),
      description: cleanScrapedDescription(r.description),
      imageUrl: r.imageUrl ?? null,
      url: r.url ?? null,
      source: String(r.source),
    })),
  };
}
