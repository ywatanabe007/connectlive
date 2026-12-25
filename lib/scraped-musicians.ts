import { getPool, cleanScrapedDescription } from "@/lib/mysql-sync";

/**
 * Musicians the scraping engine has written to the app database.
 *
 * They live in the same table as venues, marked by `source`. Settings (Vercel):
 *   MYSQL_MUSIC_SOURCES        comma-separated, default "local_music,osm_music,overture_music"
 *   MYSQL_VENUE_TABLE_PROD     table to read (falls back to MYSQL_VENUE_TABLE)
 * The musician's name is read from `event_title`, the same column that holds a venue's name.
 */
export const MUSIC_SOURCES = (process.env.MYSQL_MUSIC_SOURCES ?? "local_music,osm_music,overture_music")
  .split(",")
  .map((s) => s.trim())
  .filter(Boolean);

const TABLE = (() => {
  const t = process.env.MYSQL_VENUE_TABLE_PROD ?? process.env.MYSQL_VENUE_TABLE ?? "tbl_venues_near_you_staging";
  return /^[A-Za-z0-9_]+$/.test(t) ? t : "tbl_venues_near_you_staging";
})();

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
 * Search scraped musicians by name and/or city. Rows with the same name are
 * merged into one musician (the engine may list an act once per show).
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

  const where: string[] = [
    `source IN (${MUSIC_SOURCES.map(() => "?").join(", ")})`,
    "event_title IS NOT NULL",
    "TRIM(event_title) <> ''",
  ];
  const params: (string | number)[] = [...MUSIC_SOURCES];
  if (opts.q) {
    where.push("event_title LIKE ?");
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
    `SELECT COUNT(DISTINCT LOWER(TRIM(event_title))) AS total FROM \`${TABLE}\` WHERE ${whereSql}`,
    params
  );
  const [rows] = await pool.query<any[]>(
    `SELECT MIN(id) AS id,
            MIN(TRIM(event_title)) AS name,
            MAX(city) AS city,
            MAX(state) AS state,
            MAX(COALESCE(experience_category, business_type)) AS category,
            MAX(description) AS description,
            MAX(image_url) AS imageUrl,
            MAX(event_url) AS url,
            MIN(source) AS source
       FROM \`${TABLE}\`
      WHERE ${whereSql}
      GROUP BY LOWER(TRIM(event_title))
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
      category: r.category ?? null,
      description: cleanScrapedDescription(r.description),
      imageUrl: r.imageUrl ?? null,
      url: r.url ?? null,
      source: String(r.source),
    })),
  };
}
