import { query } from "@/lib/db";
import type { GeoResult, GeoRound } from "@/lib/geoDaily";

type GeoResultRow = {
  id: string;
  player: string;
  player_key: string;
  played_on: string;
  total: number;
  rounds: GeoRound[];
  note: string;
  created_at: Date;
  updated_at: Date;
};

// The date goes out as text: node-postgres would otherwise turn it into a
// local-midnight Date and shift it by the server's time zone.
const SELECT_COLUMNS = `id, player, player_key, played_on::text as played_on, total, rounds,
         note, created_at, updated_at`;

function mapResult(row: GeoResultRow): GeoResult {
  return {
    id: row.id,
    player: row.player,
    playerKey: row.player_key,
    date: row.played_on,
    total: Number(row.total),
    rounds: row.rounds,
    note: row.note,
    createdAt: row.created_at.toISOString(),
    updatedAt: row.updated_at.toISOString(),
  };
}

export async function listGeoResults(): Promise<GeoResult[]> {
  const result = await query<GeoResultRow>(
    `select ${SELECT_COLUMNS} from geo_results order by played_on desc, total desc, created_at asc`,
  );

  return result.rows.map(mapResult);
}

/** Logs a day for a player, or replaces what they logged for that day before. */
export async function saveGeoResult(input: {
  player: string;
  playerKey: string;
  date: string;
  total: number;
  rounds: GeoRound[];
  note: string;
}): Promise<{ result: GeoResult; replaced: boolean }> {
  const result = await query<GeoResultRow & { replaced: boolean }>(
    `insert into geo_results (player, player_key, played_on, total, rounds, note)
     values ($1, $2, $3, $4, $5::jsonb, $6)
     on conflict (player_key, played_on) do update
       set player = excluded.player,
           total = excluded.total,
           rounds = excluded.rounds,
           note = excluded.note,
           updated_at = now()
     returning ${SELECT_COLUMNS}, (xmax::text <> '0') as replaced`,
    [
      input.player,
      input.playerKey,
      input.date,
      input.total,
      JSON.stringify(input.rounds),
      input.note,
    ],
  );

  const row = result.rows[0];
  return { result: mapResult(row), replaced: row.replaced };
}

export async function deleteGeoResult(id: string) {
  await query(`delete from geo_results where id = $1`, [id]);
}

/** Results logged or changed in the last minute, across everyone. */
export async function countRecentGeoWrites() {
  const result = await query<{ count: string }>(
    `select count(*)::text as count from geo_results where updated_at > now() - interval '1 minute'`,
  );

  return Number(result.rows[0]?.count ?? 0);
}
