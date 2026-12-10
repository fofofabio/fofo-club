/* Geo club: the office league for the GeoGuessr daily challenge.

   This is the pure half: reading what people paste off the results panel,
   formatting figures, and working the standings out of the raw results. It
   imports nothing, so the tests can load it on its own and the board and the
   API route agree on every rule. */

export const ROUNDS = 5;
export const MAX_ROUND_SCORE = 5000;
export const MAX_TOTAL = ROUNDS * MAX_ROUND_SCORE;
export const NAME_MAX = 24;
export const NOTE_MAX = 120;
/** How far back a result can still be logged. Enough to backfill a season. */
export const BACKFILL_DAYS = 366;
/** The office is in Austria, so a day starts at midnight there. */
export const LEAGUE_TIME_ZONE = "Europe/Vienna";

/** Half the Earth's circumference: no guess can land further away than this. */
const MAX_METERS = 20_040_000;

export type GeoRound = {
  score: number;
  /** Distance from the spot in metres. Null when it was typed in by hand. */
  meters: number | null;
  seconds: number | null;
  steps: number | null;
};

export type GeoResult = {
  id: string;
  player: string;
  playerKey: string;
  /** The challenge's day, YYYY-MM-DD in league time. */
  date: string;
  total: number;
  rounds: GeoRound[];
  note: string;
  createdAt: string;
  updatedAt: string;
};

/* ---------------------------------------------------------------- names */

export function cleanName(raw: string) {
  return raw.normalize("NFKC").replace(/\s+/g, " ").trim();
}

/** "Fabio", "fabio " and "FABIO" are one player. */
export function playerKey(raw: string) {
  return cleanName(raw).toLocaleLowerCase("de-AT");
}

/* -------------------------------------------------------------- figures */

/** "4.177", "4,177", "4 177" and "4177" are all 4177: points are whole. */
export function parseWhole(raw: string): number | null {
  const digits = raw.replace(/[^\d]/g, "");
  if (!digits) return null;

  const value = Number(digits);
  return Number.isSafeInteger(value) ? value : null;
}

/* A figure that may have decimals. A separator followed by exactly three
   digits is a thousands mark - "5.227 km" in German, "5,227 km" in English -
   and anything else is a decimal point, as in "1,5 km" or "0.8 mi". */
export function parseFigure(raw: string): number | null {
  const compact = raw.trim().replace(/[\s  ']/g, "");
  if (!/^\d[\d.,]*$/.test(compact)) return null;

  const last = compact.match(/^(.*?)([.,])(\d+)$/);
  if (!last) return Number(compact);

  const [, head, , tail] = last;
  const whole = head.replace(/[.,]/g, "");

  return tail.length === 3 ? Number(whole + tail) : Number(`${whole}.${tail}`);
}

const NUMBER = String.raw`(\d{1,3}(?:[.,  ']\d{3})+(?:[.,]\d+)?|\d+(?:[.,]\d+)?)`;
const WHOLE = String.raw`(\d{1,3}(?:[.,  ']\d{3})+|\d+)`;

const POINTS_RE = new RegExp(`${WHOLE}\\s*(?:pkt|pkte|punkte|pts|pt|points|point)\\b`, "i");
const POINTS_ALL_RE = new RegExp(POINTS_RE.source, "gi");
const DISTANCE_RE = new RegExp(`${NUMBER}\\s*(km|mi|m|yd|ft)\\b`, "i");
const STEPS_RE = new RegExp(`${WHOLE}\\s*(?:schritte|schritt|steps|step|moves|move|züge|zug)\\b`, "i");
const HOURS_RE = /(\d+)\s*(?:h|std|hr|hrs|hours?|stunden?)\b/i;
const MINUTES_RE = /(\d+)\s*(?:min|mins|minutes?|minuten?)\b/i;
const SECONDS_RE = /(\d+)\s*(?:s|sec|secs|seconds?|sek|sekunden?)\b/i;
const CLOCK_RE = /\b(\d{1,2}):(\d{2})\b/;

const METERS_PER: Record<string, number> = {
  km: 1000,
  m: 1,
  mi: 1609.344,
  yd: 0.9144,
  ft: 0.3048,
};

function readDistance(text: string): number | null {
  const match = text.match(DISTANCE_RE);
  if (!match) return null;

  const value = parseFigure(match[1]);
  if (value === null) return null;

  const meters = Math.round(value * METERS_PER[match[2].toLowerCase()]);
  return meters <= MAX_METERS ? meters : null;
}

function readSeconds(text: string): number | null {
  const hours = text.match(HOURS_RE);
  const minutes = text.match(MINUTES_RE);
  const seconds = text.match(SECONDS_RE);

  if (hours || minutes || seconds) {
    return (
      Number(hours?.[1] ?? 0) * 3600 + Number(minutes?.[1] ?? 0) * 60 + Number(seconds?.[1] ?? 0)
    );
  }

  const clock = text.match(CLOCK_RE);
  return clock ? Number(clock[1]) * 60 + Number(clock[2]) : null;
}

function readSegment(text: string) {
  const points = text.match(POINTS_RE);
  const steps = text.match(STEPS_RE);

  return {
    score: points ? parseWhole(points[1]) : null,
    meters: readDistance(text),
    seconds: readSeconds(text),
    steps: steps ? parseWhole(steps[1]) : null,
  };
}

export type ParsedPaste = {
  rounds: GeoRound[];
  /** The total the pasted text claimed, if it had one. */
  total: number | null;
};

/* Round and total markers, in either language GeoGuessr speaks at the office.
   The text after a marker up to the next one belongs to it. */
const MARKER_RE = /\b(?:runde|round)\s*([1-5])\b|\b(gesamt|insgesamt|total)\b/gi;

function isRoundScore(value: number | null): value is number {
  return value !== null && value >= 0 && value <= MAX_ROUND_SCORE;
}

/* Reads a result off pasted text. Built for what you get by selecting the
   results panel and copying it - "Runde 1 / 150 Pkt / 5.227 km / 2 Min, 51 s /
   68 Schritte ... Gesamt / 16.342 Pkt" - but it also takes "Round 1: 150 pts"
   style lines and, failing that, five bare numbers. Null unless all five
   rounds came out with a believable score. */
export function parseResultText(text: string): ParsedPaste | null {
  const markers = [...text.matchAll(MARKER_RE)];
  const found: (ReturnType<typeof readSegment> | undefined)[] = [];
  let total: number | null = null;

  for (const [index, marker] of markers.entries()) {
    const start = (marker.index ?? 0) + marker[0].length;
    const end = markers[index + 1]?.index ?? text.length;
    const segment = readSegment(text.slice(start, end));

    if (marker[1]) {
      const slot = Number(marker[1]) - 1;
      // The first sighting wins: a whole-page copy can mention a round twice.
      if (!found[slot] && isRoundScore(segment.score)) found[slot] = segment;
    } else if (total === null && segment.score !== null) {
      total = segment.score;
    }
  }

  if (found.filter(Boolean).length === ROUNDS) {
    return { rounds: found.map((round) => ({ ...round!, score: round!.score! })), total };
  }

  // No usable markers. Take the points figures in order, or bare numbers.
  let scores = [...text.matchAll(POINTS_ALL_RE)].map((match) => parseWhole(match[1]));
  if (scores.length < ROUNDS) {
    scores = (text.match(new RegExp(WHOLE, "g")) ?? []).map(parseWhole);
  }

  if (scores.length !== ROUNDS && scores.length !== ROUNDS + 1) return null;

  const rounds = scores.slice(0, ROUNDS);
  if (!rounds.every(isRoundScore)) return null;

  return {
    rounds: rounds.map((score) => ({ score, meters: null, seconds: null, steps: null })),
    total: scores[ROUNDS] ?? null,
  };
}

/* ----------------------------------------------------------- validation */

function optionalWhole(value: unknown, max: number): number | null | undefined {
  if (value === null || value === undefined || value === "") return null;
  if (typeof value !== "number" || !Number.isFinite(value) || value < 0 || value > max) {
    return undefined;
  }
  return Math.round(value);
}

/** Checks rounds as they arrive over the wire. Returns an error message or the clean rounds. */
export function cleanRounds(raw: unknown): GeoRound[] | string {
  if (!Array.isArray(raw) || raw.length !== ROUNDS) return "A daily challenge has five rounds.";

  const rounds: GeoRound[] = [];

  for (const [index, entry] of raw.entries()) {
    const round = (entry ?? {}) as Record<string, unknown>;
    const score = round.score;

    if (typeof score !== "number" || !Number.isInteger(score)) {
      return `Round ${index + 1} needs its points.`;
    }
    if (score < 0 || score > MAX_ROUND_SCORE) {
      return `Round ${index + 1}: a round is worth 0 to 5,000 points.`;
    }

    const meters = optionalWhole(round.meters, MAX_METERS);
    const seconds = optionalWhole(round.seconds, 86_400);
    const steps = optionalWhole(round.steps, 1_000_000);

    if (meters === undefined || seconds === undefined || steps === undefined) {
      return `Round ${index + 1} has details that cannot be right.`;
    }

    rounds.push({ score, meters, seconds, steps });
  }

  return rounds;
}

export function totalOf(rounds: { score: number }[]) {
  return rounds.reduce((sum, round) => sum + round.score, 0);
}

/* ---------------------------------------------------------------- dates */

/** The calendar date at `now` in the league's time zone, as YYYY-MM-DD. */
export function leagueDate(now: Date, timeZone = LEAGUE_TIME_ZONE) {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);

  const part = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
  return `${part("year")}-${part("month")}-${part("day")}`;
}

function utc(iso: string) {
  return new Date(`${iso}T00:00:00Z`);
}

export function isIsoDate(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;

  const date = utc(value);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export function addDays(iso: string, days: number) {
  const date = utc(iso);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

/** 0 for Monday through 6 for Sunday. */
export function weekdayIndex(iso: string) {
  return (utc(iso).getUTCDay() + 6) % 7;
}

export function isWeekend(iso: string) {
  return weekdayIndex(iso) >= 5;
}

export function mondayOf(iso: string) {
  return addDays(iso, -weekdayIndex(iso));
}

/** ISO 8601 week number: the week belongs to the year its Thursday is in. */
export function isoWeek(iso: string) {
  const thursday = addDays(iso, 3 - weekdayIndex(iso));
  return Math.floor((dayOfYear(thursday) - 1) / 7) + 1;
}

export function dayOfYear(iso: string) {
  const start = utc(`${iso.slice(0, 4)}-01-01`);
  return 1 + Math.round((utc(iso).getTime() - start.getTime()) / 86_400_000);
}

export function formatDay(iso: string, style: "long" | "short" | "tiny" = "short") {
  const options: Intl.DateTimeFormatOptions =
    style === "long"
      ? { weekday: "long", day: "numeric", month: "long", year: "numeric" }
      : style === "short"
        ? { weekday: "short", day: "numeric", month: "short" }
        : { day: "numeric", month: "short" };

  return utc(iso).toLocaleDateString("en-GB", { ...options, timeZone: "UTC" });
}

/* ----------------------------------------------------------- formatting */

const whole = new Intl.NumberFormat("en-GB");
const oneDecimal = new Intl.NumberFormat("en-GB", { maximumFractionDigits: 1 });

export function formatPoints(value: number) {
  return whole.format(value);
}

export function formatDistance(meters: number | null) {
  if (meters === null) return "";
  if (meters < 1000) return `${Math.round(meters)} m`;

  const km = meters / 1000;
  return `${km < 100 ? oneDecimal.format(km) : whole.format(Math.round(km))} km`;
}

export function formatDuration(seconds: number | null) {
  if (seconds === null) return "";
  if (seconds < 60) return `${seconds} s`;

  const minutes = Math.floor(seconds / 60);
  return `${minutes}:${String(seconds % 60).padStart(2, "0")}`;
}

/* A round's score drawn as height on a map: hypsometric tints, from deep
   water for a guess on the wrong continent to snow for a perfect 5,000. */
export const BANDS = [
  { id: "summit", min: 5000, label: "5,000" },
  { id: "crag", min: 4750, label: "4,750+" },
  { id: "highland", min: 4250, label: "4,250+" },
  { id: "upland", min: 3500, label: "3,500+" },
  { id: "lowland", min: 2500, label: "2,500+" },
  { id: "shallows", min: 1000, label: "1,000+" },
  { id: "deep", min: 0, label: "under 1,000" },
] as const;

export type BandId = (typeof BANDS)[number]["id"];

export function bandOf(score: number): BandId {
  return (BANDS.find((band) => score >= band.min) ?? BANDS[BANDS.length - 1]).id;
}

/* ------------------------------------------------------------ standings */

/** Player keys holding the best total of each day. A tie shares the win. */
export function dayWinners(results: GeoResult[]) {
  const best = new Map<string, number>();
  for (const result of results) {
    best.set(result.date, Math.max(best.get(result.date) ?? -1, result.total));
  }

  const winners = new Map<string, Set<string>>();
  for (const result of results) {
    if (result.total !== best.get(result.date)) continue;
    const set = winners.get(result.date) ?? new Set<string>();
    set.add(result.playerKey);
    winners.set(result.date, set);
  }

  return winners;
}

/* Days in a row with a result, counted back from today. Today does not break
   it before it is over, and weekends never break it: plenty of people only
   play at their desk. */
export function streakOf(dates: Set<string>, today: string) {
  let day = dates.has(today) ? today : addDays(today, -1);
  let streak = 0;

  for (let guard = 0; guard < 5000; guard += 1) {
    if (dates.has(day)) streak += 1;
    else if (!isWeekend(day)) break;
    day = addDays(day, -1);
  }

  return streak;
}

export type Period = "week" | "month" | "all";

export type Standing = {
  key: string;
  name: string;
  played: number;
  wins: number;
  sum: number;
  average: number;
  best: number;
  perfect: number;
  streak: number;
  /** Total per day inside the period. */
  days: Record<string, number>;
  /** Whether the player has played enough of the period to be ranked. */
  ranked: boolean;
};

export type Table = {
  period: Period;
  from: string | null;
  to: string | null;
  /** Days anyone played in the period. */
  clubDays: string[];
  /** Days a player needs for an average to count. */
  minPlayed: number;
  rows: Standing[];
};

export function periodRange(period: Period, today: string): { from: string | null; to: string | null } {
  if (period === "week") {
    const from = mondayOf(today);
    return { from, to: addDays(from, 6) };
  }

  if (period === "month") {
    const from = `${today.slice(0, 8)}01`;
    return { from, to: addDays(addDays(from, 32).slice(0, 8) + "01", -1) };
  }

  return { from: null, to: null };
}

/* The week is a sprint: points add up and a missed day is a zero. Months and
   all-time are about form instead, so they rank by average - but only for
   players who turned up on at least half of the days anyone played, so one
   lucky day cannot top the season. */
export function standings(results: GeoResult[], period: Period, today: string): Table {
  const { from, to } = periodRange(period, today);
  const inside = results.filter(
    (result) => (from === null || result.date >= from) && (to === null || result.date <= to),
  );

  const winners = dayWinners(inside);
  const allDates = new Map<string, Set<string>>();
  for (const result of results) {
    const set = allDates.get(result.playerKey) ?? new Set<string>();
    set.add(result.date);
    allDates.set(result.playerKey, set);
  }

  const byPlayer = new Map<string, Standing>();
  const latest = new Map<string, string>();
  for (const result of inside) {
    const row = byPlayer.get(result.playerKey) ?? {
      key: result.playerKey,
      name: result.player,
      played: 0,
      wins: 0,
      sum: 0,
      average: 0,
      best: 0,
      perfect: 0,
      streak: streakOf(allDates.get(result.playerKey) ?? new Set(), today),
      days: {},
      ranked: true,
    };

    // The name shown is whichever spelling the player used last.
    if (result.updatedAt >= (latest.get(result.playerKey) ?? "")) {
      row.name = result.player;
      latest.set(result.playerKey, result.updatedAt);
    }

    row.played += 1;
    row.sum += result.total;
    row.best = Math.max(row.best, result.total);
    row.perfect += result.rounds.filter((round) => round.score === MAX_ROUND_SCORE).length;
    row.days[result.date] = result.total;
    if (winners.get(result.date)?.has(result.playerKey)) row.wins += 1;

    byPlayer.set(result.playerKey, row);
  }

  const clubDays = [...new Set(inside.map((result) => result.date))].sort();
  const minPlayed = period === "week" ? 0 : Math.ceil(clubDays.length / 2);

  const rows = [...byPlayer.values()].map((row) => ({
    ...row,
    average: Math.round(row.sum / row.played),
    ranked: row.played >= minPlayed,
  }));

  rows.sort((a, b) => {
    if (period === "week") return b.sum - a.sum || b.average - a.average || a.name.localeCompare(b.name);
    return (
      Number(b.ranked) - Number(a.ranked) ||
      b.average - a.average ||
      b.played - a.played ||
      a.name.localeCompare(b.name)
    );
  });

  return { period, from, to, clubDays, minPlayed, rows };
}

/* -------------------------------------------------------------- records */

export type Records = {
  bestDay: GeoResult | null;
  closest: { result: GeoResult; round: number; meters: number } | null;
  mostSummits: { name: string; count: number } | null;
  mostWins: { name: string; count: number } | null;
};

function leader(counts: Map<string, { name: string; count: number }>) {
  let top: { name: string; count: number } | null = null;
  for (const entry of counts.values()) {
    if (entry.count > 0 && (!top || entry.count > top.count)) top = entry;
  }
  return top;
}

export function records(results: GeoResult[]): Records {
  let bestDay: GeoResult | null = null;
  let closest: Records["closest"] = null;
  const summits = new Map<string, { name: string; count: number }>();
  const wins = new Map<string, { name: string; count: number }>();
  const winners = dayWinners(results);

  // Oldest first, so the first to set a record keeps it on a tie.
  const ordered = [...results].sort(
    (a, b) => a.date.localeCompare(b.date) || a.createdAt.localeCompare(b.createdAt),
  );

  for (const result of ordered) {
    if (!bestDay || result.total > bestDay.total) bestDay = result;

    for (const [index, round] of result.rounds.entries()) {
      if (round.meters !== null && (!closest || round.meters < closest.meters)) {
        closest = { result, round: index + 1, meters: round.meters };
      }
    }

    const summit = summits.get(result.playerKey) ?? { name: result.player, count: 0 };
    summit.name = result.player;
    summit.count += result.rounds.filter((round) => round.score === MAX_ROUND_SCORE).length;
    summits.set(result.playerKey, summit);

    const win = wins.get(result.playerKey) ?? { name: result.player, count: 0 };
    win.name = result.player;
    if (winners.get(result.date)?.has(result.playerKey)) win.count += 1;
    wins.set(result.playerKey, win);
  }

  return { bestDay, closest, mostSummits: leader(summits), mostWins: leader(wins) };
}
