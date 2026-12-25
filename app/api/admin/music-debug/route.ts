import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin";
import { getPool } from "@/lib/mysql-sync";
import { MUSIC_SOURCES } from "@/lib/scraped-musicians";

/**
 * Admin-only: shows where musician data lives in the app database, so we can
 * point Find Musicians at the right column. Open /api/admin/music-debug in the browser.
 */
export async function GET() {
  await requireAdmin();
  const table = (() => {
    const t = process.env.MYSQL_VENUE_TABLE_PROD ?? process.env.MYSQL_VENUE_TABLE ?? "tbl_venues_near_you_staging";
    return /^[A-Za-z0-9_]+$/.test(t) ? t : "tbl_venues_near_you_staging";
  })();
  const pool = getPool();
  const out: Record<string, unknown> = { table, musicSources: MUSIC_SOURCES };

  try {
    const [cols] = await pool.query<any[]>(
      `SELECT COLUMN_NAME AS name, DATA_TYPE AS type FROM information_schema.COLUMNS
        WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? ORDER BY ORDINAL_POSITION`,
      [table]
    );
    out.columns = cols.map((c) => `${c.name} (${c.type})`);

    const [artistCols] = await pool.query<any[]>(
      `SELECT TABLE_NAME AS t, COLUMN_NAME AS c FROM information_schema.COLUMNS
        WHERE TABLE_SCHEMA = DATABASE() AND (COLUMN_NAME LIKE '%artist%' OR COLUMN_NAME LIKE '%performer%')
        ORDER BY TABLE_NAME LIMIT 50`
    );
    out.artistColumnsAnywhere = artistCols.map((r) => `${r.t}.${r.c}`);

    const [tables] = await pool.query<any[]>(
      `SELECT TABLE_NAME AS t, TABLE_ROWS AS n FROM information_schema.TABLES
        WHERE TABLE_SCHEMA = DATABASE() ORDER BY TABLE_NAME`
    );
    out.tables = tables.map((r) => `${r.t} (~${r.n} rows)`);

    const samples: Record<string, unknown> = {};
    for (const src of MUSIC_SOURCES) {
      const [rows] = await pool.query<any[]>(`SELECT * FROM \`${table}\` WHERE source = ? LIMIT 1`, [src]);
      const row = rows[0];
      if (row) {
        // Trim long values so the page stays readable.
        samples[src] = Object.fromEntries(
          Object.entries(row).map(([k, v]) => [k, typeof v === "string" && v.length > 200 ? v.slice(0, 200) + "…" : v])
        );
      } else samples[src] = "no rows";
    }
    out.sampleRowPerSource = samples;
  } catch (err) {
    out.error = err instanceof Error ? err.message : String(err);
  }
  return NextResponse.json(out, { headers: { "Cache-Control": "no-store" } });
}
