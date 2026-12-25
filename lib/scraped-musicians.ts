import { getPool, cleanScrapedDescription } from "@/lib/mysql-sync";

/**
 * Musicians the scraping engine has written to the app database.
 *
 * They live in the same table as venues, marked by `source`. Settings (Vercel):
 *   MYSQL_MUSIC_SOURCES        comma-separated, default "local_music,osm_music,overture_music"
 *   MYSQL_VENUE_TABLE_PROD     table to read (falls back to MYSQL_VENUE_TABLE)
 * The name shown is the artist-name column when the table has one and it's filled in,
 * otherwise the name at the start of the description ("<Artist> performs live at …"),
 * otherwise `event_title`. Rows that are still clearly show titles are left out.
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

async function artistColumn(): Promise<string | null> {
  if (artistColumnCache !== null) return artistColumnCache || null;
  const [cols] = await getPool().query<any[]>(
    `SELECT COLUMN_NAME AS name FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ?`,
    [TABLE]
  );
  const names: string[] = cols.map((c) => String(c.name ?? c.COLUMN_NAME));
  const find = (re: RegExp) => names.find((n) => re.test(n));
  const col =
    find(/^artist_?name$/i) ??
    find(/^(artists?|performers?|performer_?name|band_?name|act_?name|artist_?names)$/i) ??
    null;
  artistColumnCache = col ?? "";
  return col;
}

/**
 * Titles that are clearly events rather than an act's name
 * (e.g. "Campus JAX 11-Year Anniversary Celebration - Jacob Bigham & Friends").
 */
const SHOW_TITLE_PATTERN =
  "(anniversary|celebration|festival|presents|showcase|open mic|karaoke|trivia|happy hour|brunch|fundraiser|benefit concert| - )";

/** "live_band" → "Live band" */
function prettyLabel(v: unknown): string | null {
  if (typeof v !== "string" || !v.trim()) return null;
  const t = v.trim().replace(/[_-]+/g, " ").toLowerCase();
  return t.charAt(0).toUpperCase() + t.slice(1);
}

/**
 * Style of act, guessed from the listing's title, description and category.
 * First match wins, so more specific styles come first.
 */
export const GENRE_KEYS = ["dj", "latin", "jazz", "funk", "country", "hiphop", "reggae", "classical", "tribute", "rock", "live"] as const;
export type GenreKey = (typeof GENRE_KEYS)[number];

const GENRE_RULES: [GenreKey, RegExp][] = [
  ["dj", /\bdj\b|dj set|turntabl|\bedm\b|electronic|techno|\bhouse music|\brave\b/i],
  ["latin", /mariachi|latin|salsa|cumbia|banda\b|reggaet|bachata|flamenco|tejano|norte[nñ]o/i],
  ["jazz", /jazz|blues|swing|big band|bossa/i],
  ["funk", /disco|funk|\bsoul\b|motown|r&b|rhythm and blues/i],
  ["country", /country|bluegrass|\bfolk|americana|acoustic|singer.songwriter|honky/i],
  ["hiphop", /hip.?hop|\brap\b|\bmc\b/i],
  ["reggae", /reggae|\bska\b|dub\b|island music|hawaiian/i],
  ["classical", /classical|symphon|orchestra|string quartet|opera|chamber music/i],
  ["tribute", /tribute|cover band|\bcovers\b|experience\b/i],
  ["rock", /rock|punk|metal|grunge|indie|alternative/i],
];

function detectGenre(...texts: (string | null | undefined)[]): GenreKey {
  const t = texts.filter(Boolean).join(" ");
  for (const [key, re] of GENRE_RULES) if (re.test(t)) return key;
  return "live";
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
  genre: GenreKey;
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

  const artistCol = await artistColumn();
  // Descriptions usually start "<Artist> performs live at …" or "<Artist> plays a DJ set at …":
  // the text before that phrase is the cleanest artist name. Otherwise use the title.
  const fromDescription = (phrase: string) =>
    `WHEN description LIKE '% ${phrase}%' AND CHAR_LENGTH(TRIM(SUBSTRING_INDEX(description, ' ${phrase}', 1))) BETWEEN 1 AND 80
       THEN TRIM(SUBSTRING_INDEX(description, ' ${phrase}', 1))`;
  const fromText = `CASE ${fromDescription("performs live")} ${fromDescription("plays a DJ set")} ${fromDescription("plays live")} ELSE TRIM(event_title) END`;
  // The act's name: artist column if filled in, otherwise the description/title.
  const A = artistCol
    ? `COALESCE(NULLIF(TRIM(\`${artistCol}\`), ''), ${fromText})`
    : fromText;
  const where: string[] = [
    `source IN (${MUSIC_SOURCES.map(() => "?").join(", ")})`,
    `${A} IS NOT NULL`,
    `${A} <> ''`,
    `${A} NOT REGEXP '${SHOW_TITLE_PATTERN}'`,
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
    `SELECT COUNT(DISTINCT LOWER(${A})) AS total FROM \`${TABLE}\` WHERE ${whereSql}`,
    params
  );
  const [rows] = await pool.query<any[]>(
    `SELECT MIN(id) AS id,
            MIN(${A}) AS name,
            MAX(event_title) AS title,
            MAX(city) AS city,
            MAX(state) AS state,
            MAX(COALESCE(experience_category, business_type)) AS category,
            MAX(description) AS description,
            MAX(image_url) AS imageUrl,
            MAX(event_url) AS url,
            MIN(source) AS source
       FROM \`${TABLE}\`
      WHERE ${whereSql}
      GROUP BY LOWER(${A})
      ORDER BY (MAX(image_url) IS NULL OR MAX(image_url) = '') ASC, name ASC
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
      genre: detectGenre(r.name, r.title, r.description, r.category),
    })),
  };
}
