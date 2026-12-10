import { NextResponse } from "next/server";

import {
  addDays,
  BACKFILL_DAYS,
  cleanName,
  cleanRounds,
  isIsoDate,
  leagueDate,
  NAME_MAX,
  NOTE_MAX,
  playerKey,
  totalOf,
} from "@/lib/geoDaily";
import { countRecentGeoWrites, listGeoResults, saveGeoResult } from "@/lib/geoResults";

/* The board is open to anyone with the link, so this only guards against a
   script filling it, not against a colleague. A whole office logging in the
   same minute is nowhere near it. */
const MAX_WRITES_PER_MINUTE = 30;

export async function GET() {
  const results = await listGeoResults();

  return NextResponse.json({ results }, { headers: { "Cache-Control": "no-store" } });
}

function bad(message: string) {
  return NextResponse.json({ error: message }, { status: 400 });
}

export async function POST(request: Request) {
  let body: Record<string, unknown>;

  try {
    body = await request.json();
  } catch {
    return bad("Could not read the result.");
  }

  if (!body || typeof body !== "object") return bad("Could not read the result.");

  const player = cleanName(typeof body.player === "string" ? body.player : "");
  const note = (typeof body.note === "string" ? body.note : "").replace(/\s+/g, " ").trim();
  const date = body.date;

  if (!player) return bad("Add your name.");
  if (player.length > NAME_MAX) return bad(`Names stop at ${NAME_MAX} characters.`);
  if (!isIsoDate(date)) return bad("Pick the day of the challenge.");

  const today = leagueDate(new Date());
  if (date > today) return bad("That challenge has not happened yet.");
  if (date < addDays(today, -BACKFILL_DAYS)) return bad("That is more than a year back.");

  const rounds = cleanRounds(body.rounds);
  if (typeof rounds === "string") return bad(rounds);

  if (note.length > NOTE_MAX) return bad(`Keep the note under ${NOTE_MAX} characters.`);

  if ((await countRecentGeoWrites()) >= MAX_WRITES_PER_MINUTE) {
    return NextResponse.json({ error: "Too many results at once. Try again in a minute." }, { status: 429 });
  }

  // The total is always worked out here from the rounds, never taken from the client.
  const saved = await saveGeoResult({
    player,
    playerKey: playerKey(player),
    date,
    total: totalOf(rounds),
    rounds,
    note,
  });

  return NextResponse.json(saved);
}
