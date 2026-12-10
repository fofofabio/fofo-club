"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import {
  addDays,
  BANDS,
  type BandId,
  bandOf,
  dayWinners,
  formatDay,
  formatDistance,
  formatDuration,
  formatPoints,
  type GeoResult,
  type GeoRound,
  isoWeek,
  isWeekend,
  MAX_ROUND_SCORE,
  type Period,
  playerKey,
  records,
  ROUNDS,
  standings,
} from "@/lib/geoDaily";
import { formatLakeTime, lakeMoment } from "@/lib/lakeClock";

import LakeScene, { lakeCanRun, lakeLiveByDefault, type LakeWeather } from "./LakeScene";
import LogForm from "./LogForm";
import styles from "./geo.module.css";

const NAME_KEY = "geo-club:player";
const LAKE_KEY = "geo-club:lake";
const STRIP_DAYS = 14;

/* Every round is placed somewhere in the picture behind the page: a perfect
   guess is up on the snow, half the points is the waterline, and the wrong
   continent is down on the lake floor. */
const BAND_NAMES: Record<BandId, string> = {
  summit: "Summit",
  crag: "Ridge",
  highland: "Forest",
  upland: "Shore",
  lowland: "Surface",
  shallows: "Sunken forest",
  deep: "Lake floor",
};

const RULES = [
  <>
    <b>One go.</b> The daily cannot be replayed anyway. No second accounts to have a look first
  </>,
  <>
    <b>No outside help.</b> No maps, no search, no asking the person at the next desk
  </>,
  <>
    <b>Log it the day you play it.</b> Logging the same day again replaces your result, so a typo
    is easy to fix
  </>,
  <>
    <b>Spoilers go in the note.</b> Notes stay blurred for anyone who has not logged that day yet
  </>,
];

const PERIODS: { id: Period; label: string }[] = [
  { id: "week", label: "This week" },
  { id: "month", label: "This month" },
  { id: "all", label: "All time" },
];

type Props = {
  initialResults: GeoResult[];
  today: string;
  canModerate: boolean;
  /** Night on the lake when the page was served, so the first paint shows the right still. */
  initialNight: boolean;
};

/** 1 + how many are strictly better, so equal figures share a place. */
function placeOf(value: number, all: number[]) {
  return 1 + all.filter((other) => other > value).length;
}

function Pin({ title }: { title?: string }) {
  return (
    <svg className={styles.pin} viewBox="0 0 20 28" role={title ? "img" : undefined} aria-hidden={!title}>
      {title ? <title>{title}</title> : null}
      <path d="M10 27c-.4 0-8.6-9.6-8.6-16.4a8.6 8.6 0 0 1 17.2 0C18.6 17.4 10.4 27 10 27Z" />
      <circle cx="10" cy="10.4" r="3.4" />
    </svg>
  );
}

/** The lake's own clock: a day there lasts 24 real minutes. */
function LakeTime() {
  const [time, setTime] = useState<string | null>(null);

  useEffect(() => {
    const tick = () => setTime(formatLakeTime(lakeMoment(Date.now()).hour));
    tick();
    const timer = window.setInterval(tick, 1000);
    return () => window.clearInterval(timer);
  }, []);

  return (
    <span className={styles.stationTime} title="Time on the lake. A day there lasts 24 minutes.">
      {time ?? "--:--"}
    </span>
  );
}

function ExpandGlyph() {
  return (
    <svg viewBox="0 0 8 8" aria-hidden shapeRendering="crispEdges">
      <path d="M0 0h3v1H1v2H0zM5 0h3v3H7V1H5zM0 5h1v2h2v1H0zM7 5h1v3H5V7h2z" />
    </svg>
  );
}

function PlayGlyph({ playing }: { playing: boolean }) {
  return (
    <svg viewBox="0 0 8 8" aria-hidden shapeRendering="crispEdges">
      {playing ? (
        <path d="M1 1h2v6H1zM5 1h2v6H5z" />
      ) : (
        <path d="M2 1h1v6H2zM3 2h1v4H3zM4 3h1v2H4zM5 3.5h1v1H5z" />
      )}
    </svg>
  );
}

function RoundChip({ round, index, best }: { round: GeoRound; index: number; best: boolean }) {
  const extra = [
    formatDistance(round.meters),
    formatDuration(round.seconds),
    round.steps === null ? "" : `${round.steps} ${round.steps === 1 ? "step" : "steps"}`,
  ].filter(Boolean);

  return (
    <span
      className={styles.chip}
      data-band={bandOf(round.score)}
      data-best={best || undefined}
      title={[
        `Round ${index + 1}: ${formatPoints(round.score)} points (${BAND_NAMES[bandOf(round.score)]})`,
        ...extra,
      ].join(" · ")}
      style={{ "--fill": round.score / MAX_ROUND_SCORE } as React.CSSProperties}
    >
      <span className={styles.chipValue}>{formatPoints(round.score)}</span>
      <span className={styles.chipMeta}>{round.meters === null ? "" : formatDistance(round.meters)}</span>
    </span>
  );
}

export default function GeoBoard({ initialResults, today, canModerate, initialNight }: Props) {
  const [results, setResults] = useState(initialResults);
  const [day, setDay] = useState(today);
  const [period, setPeriod] = useState<Period>("week");
  const [me, setMe] = useState("");
  const [fresh, setFresh] = useState<string | null>(null);
  const [revealed, setRevealed] = useState<Set<string>>(() => new Set());
  const [night, setNight] = useState(initialNight);
  const [weather, setWeather] = useState<LakeWeather | null>(null);
  const [lakeOk, setLakeOk] = useState(false);
  const [live, setLive] = useState(false);
  // Just the lake: the board fades away and the scene has the window.
  const [focus, setFocus] = useState(false);
  const [idle, setIdle] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);
  const [canFullscreen, setCanFullscreen] = useState(false);
  const focusButton = useRef<HTMLButtonElement>(null);
  const backButton = useRef<HTMLButtonElement>(null);
  const wasFocused = useRef(false);

  useEffect(() => {
    setMe(window.localStorage.getItem(NAME_KEY) ?? "");
    setCanFullscreen(document.fullscreenEnabled);
    if (lakeCanRun()) {
      const saved = window.localStorage.getItem(LAKE_KEY);
      setLakeOk(true);
      setLive(saved ? saved === "live" : lakeLiveByDefault());
    }

    const onFullscreen = () => setFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener("fullscreenchange", onFullscreen);
    return () => document.removeEventListener("fullscreenchange", onFullscreen);
  }, []);

  const leaveFocus = useCallback(() => {
    setFocus(false);
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
  }, []);

  // While the lake has the window: no scrolling, the controls and the cursor
  // fade after a few still seconds and come back on any move, tap or key.
  useEffect(() => {
    if (!focus) return;

    let timer = 0;
    const wake = () => {
      setIdle(false);
      window.clearTimeout(timer);
      timer = window.setTimeout(() => setIdle(true), 2600);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") leaveFocus();
      else wake();
    };

    // The site keeps a stable scrollbar gutter; without scrolling it would be
    // an empty strip down the right edge of the lake.
    const html = document.documentElement;
    const { overflow, scrollbarGutter } = html.style;
    html.style.overflow = "hidden";
    html.style.scrollbarGutter = "auto";
    wake();
    window.addEventListener("pointermove", wake);
    window.addEventListener("pointerdown", wake);
    window.addEventListener("keydown", onKey);

    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("pointermove", wake);
      window.removeEventListener("pointerdown", wake);
      window.removeEventListener("keydown", onKey);
      html.style.overflow = overflow;
      html.style.scrollbarGutter = scrollbarGutter;
      setIdle(false);
    };
  }, [focus, leaveFocus]);

  // Keyboard focus follows: onto the way back in, and home again afterwards.
  useEffect(() => {
    if (focus) backButton.current?.focus();
    else if (wasFocused.current) focusButton.current?.focus();
    wasFocused.current = focus;
  }, [focus]);

  function toggleFullscreen() {
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    else document.documentElement.requestFullscreen().catch(() => {});
  }

  const lakeFailed = useCallback(() => {
    setLive(false);
    setLakeOk(false);
  }, []);

  function toggleLake() {
    const next = !live;
    setLive(next);
    window.localStorage.setItem(LAKE_KEY, next ? "live" : "still");
  }

  const meKey = me ? playerKey(me) : "";
  const winners = useMemo(() => dayWinners(results), [results]);
  const table = useMemo(() => standings(results, period, today), [results, period, today]);
  const best = useMemo(() => records(results), [results]);

  const countByDay = useMemo(() => {
    const counts = new Map<string, number>();
    for (const result of results) counts.set(result.date, (counts.get(result.date) ?? 0) + 1);
    return counts;
  }, [results]);

  const sheet = useMemo(
    () =>
      results
        .filter((result) => result.date === day)
        .sort((a, b) => b.total - a.total || a.createdAt.localeCompare(b.createdAt)),
    [results, day],
  );

  const sheetTotals = sheet.map((result) => result.total);
  const leaderTotal = sheetTotals[0] ?? 0;
  const bestPerRound = Array.from({ length: ROUNDS }, (_, index) =>
    Math.max(0, ...sheet.map((result) => result.rounds[index]?.score ?? 0)),
  );

  // Notes can give the locations away, and only today's challenge is still open.
  const spoilersHidden = day === today && !sheet.some((result) => result.playerKey === meKey);

  const strip = Array.from({ length: STRIP_DAYS }, (_, index) => addDays(today, index - STRIP_DAYS + 1));

  function onSaved(result: GeoResult) {
    setResults((current) => [
      result,
      ...current.filter(
        (other) =>
          other.id !== result.id && !(other.playerKey === result.playerKey && other.date === result.date),
      ),
    ]);
    setMe(result.player);
    window.localStorage.setItem(NAME_KEY, result.player);
    setDay(result.date);
    setFresh(result.id);
  }

  async function remove(result: GeoResult) {
    const when = result.date === today ? "today" : formatDay(result.date, "tiny");
    if (!window.confirm(`Take ${result.player}'s ${formatPoints(result.total)} for ${when} off the board?`)) {
      return;
    }

    const response = await fetch(`/api/geo/results/${result.id}`, { method: "DELETE" });
    if (response.ok) {
      setResults((current) => current.filter((other) => other.id !== result.id));
    } else {
      window.alert("Could not remove it. Is the workspace login still valid?");
    }
  }

  const weekDays =
    period === "week" && table.from
      ? Array.from({ length: 7 }, (_, index) => addDays(table.from!, index)).filter(
          (date) => !isWeekend(date) || table.clubDays.includes(date),
        )
      : [];

  const rankedAverages = table.rows.filter((row) => row.ranked).map((row) => row.average);
  const sums = table.rows.map((row) => row.sum);

  return (
    <div
      className={styles.root}
      data-light={night ? "night" : "day"}
      data-focus={focus || undefined}
      data-idle={(focus && idle) || undefined}
    >
      {/* The lake view always moves, if this browser can run the scene at all;
          leaving it goes back to whatever was chosen before. */}
      <LakeScene
        live={live || (focus && lakeOk)}
        night={night}
        onNight={setNight}
        onWeather={setWeather}
        onFailure={lakeFailed}
      />

      {focus ? (
        <div className={styles.focusBar} role="toolbar" aria-label="Lake view">
          <span className={styles.focusWhere}>
            <span className={styles.stationName}>Klarer See</span>
            <LakeTime />
            <span className={styles.stationWeather}>
              {weather ? `${weather.temperature} °C, ${weather.sky}` : night ? "night" : "day"}
            </span>
          </span>
          {canFullscreen ? (
            <button type="button" className={styles.lakeToggle} onClick={toggleFullscreen}>
              <ExpandGlyph />
              {fullscreen ? "Leave full screen" : "Full screen"}
            </button>
          ) : null}
          <button
            ref={backButton}
            type="button"
            className={styles.lakeToggle}
            onClick={leaveFocus}
            aria-keyshortcuts="Escape"
          >
            Back to the board
            <kbd className={styles.key} aria-hidden>
              Esc
            </kbd>
          </button>
        </div>
      ) : null}

      <div className={styles.frame} inert={focus}>
        <header className={styles.masthead}>
          <div className={styles.titleBlock}>
            <p className={styles.kicker}>The office league for the GeoGuessr daily</p>
            <h1 className={styles.wordmark}>Geo Club</h1>
          </div>
          <div className={styles.station}>
            <div className={styles.stationHead}>
              <div className={styles.stationWhere}>
                <span className={styles.stationName}>Klarer See</span>
                <span className={styles.stationWeather}>
                  {weather ? `${weather.temperature} °C, ${weather.sky}` : night ? "Night on the lake" : "Day on the lake"}
                </span>
              </div>
              <LakeTime />
            </div>
            <div className={styles.stationActions}>
              {lakeOk ? (
                <button
                  type="button"
                  className={styles.lakeToggle}
                  onClick={toggleLake}
                  aria-label={live ? "Pause the lake" : "Play the lake"}
                >
                  <PlayGlyph playing={live} />
                  {live ? "Pause" : "Play"}
                </button>
              ) : null}
              <button
                ref={focusButton}
                type="button"
                className={styles.lakeToggle}
                onClick={() => setFocus(true)}
              >
                <ExpandGlyph />
                Just the lake
              </button>
            </div>
          </div>
        </header>

        <main className={styles.layout}>
          <section className={`${styles.sheet} ${styles.areaDay}`} aria-labelledby="geo-day">
            <h2 id="geo-day" className={styles.sheetTitle}>
              Catch of the day
            </h2>

            <div className={styles.dayNav}>
              <button
                type="button"
                className={styles.navButton}
                onClick={() => setDay(addDays(day, -1))}
                aria-label="Previous day"
              >
                ←
              </button>
              <div className={styles.dayHeading}>
                <span className={styles.dayName}>{formatDay(day, "long")}</span>
                <span className={styles.dayMeta}>
                  {day === today ? "Today's challenge" : `Week ${isoWeek(day)}`} ·{" "}
                  {sheet.length === 1 ? "1 player" : `${sheet.length} players`}
                </span>
              </div>
              <button
                type="button"
                className={styles.navButton}
                onClick={() => setDay(addDays(day, 1))}
                disabled={day >= today}
                aria-label="Next day"
              >
                →
              </button>
            </div>

            <ol className={styles.strip} aria-label="Last two weeks">
              {strip.map((date) => {
                const count = countByDay.get(date) ?? 0;
                return (
                  <li key={date}>
                    <button
                      type="button"
                      className={styles.stripDay}
                      aria-current={date === day ? "date" : undefined}
                      data-weekend={isWeekend(date) || undefined}
                      data-today={date === today || undefined}
                      onClick={() => setDay(date)}
                      title={`${formatDay(date)} · ${count} ${count === 1 ? "result" : "results"}`}
                    >
                      <span className={styles.stripWeekday}>{formatDay(date).slice(0, 2)}</span>
                      <span className={styles.stripDate}>{Number(date.slice(8))}</span>
                      <span className={styles.stripDots} aria-hidden>
                        {Array.from({ length: Math.min(count, 4) }, (_, i) => (
                          <i key={i} />
                        ))}
                        {count > 4 ? <b>+</b> : null}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ol>

            {sheet.length === 0 ? (
              <p className={styles.empty}>
                {day === today
                  ? "Nobody has logged today's challenge yet. Still water, the lake is yours."
                  : "Nobody logged this day. Not a ripple."}
              </p>
            ) : (
              <>
                <div className={styles.entryHead} data-moderate={canModerate || undefined} aria-hidden>
                  <span />
                  <span>Player</span>
                  <span className={styles.roundHeads}>
                    {Array.from({ length: ROUNDS }, (_, index) => (
                      <span key={index}>R{index + 1}</span>
                    ))}
                  </span>
                  <span className={styles.totalHead}>Total</span>
                  {canModerate ? <span /> : null}
                </div>
                <ol className={styles.ranking} data-moderate={canModerate || undefined}>
                  {sheet.map((result) => {
                    const won = winners.get(day)?.has(result.playerKey) ?? false;
                    const gap = leaderTotal - result.total;
                    const seconds = result.rounds.every((round) => round.seconds !== null)
                      ? result.rounds.reduce((sum, round) => sum + (round.seconds ?? 0), 0)
                      : null;
                    const noteHidden = spoilersHidden && !revealed.has(result.id);

                    return (
                      <li
                        key={result.id}
                        className={styles.entry}
                        data-winner={won || undefined}
                        data-mine={result.playerKey === meKey || undefined}
                        data-fresh={result.id === fresh || undefined}
                      >
                        <span className={styles.place}>
                          {won ? <Pin title="Day winner" /> : placeOf(result.total, sheetTotals)}
                        </span>
                        <div className={styles.who}>
                          <span className={styles.name}>{result.player}</span>
                          {result.note ? (
                            noteHidden ? (
                              <button
                                type="button"
                                className={styles.note}
                                data-hidden
                                onClick={() => setRevealed((current) => new Set(current).add(result.id))}
                                title="Might be a spoiler. Click to read anyway."
                              >
                                <span aria-hidden>{result.note}</span>
                                <span className={styles.srOnly}>Hidden note, might be a spoiler. Show it</span>
                              </button>
                            ) : (
                              <span className={styles.note}>{result.note}</span>
                            )
                          ) : null}
                        </div>
                        <div className={styles.rounds}>
                          {result.rounds.map((round, index) => (
                            <RoundChip
                              key={index}
                              round={round}
                              index={index}
                              best={sheet.length > 1 && round.score > 0 && round.score === bestPerRound[index]}
                            />
                          ))}
                        </div>
                        <div className={styles.total}>
                          <b>{formatPoints(result.total)}</b>
                          <small>
                            {gap > 0 ? `−${formatPoints(gap)}` : seconds !== null ? formatDuration(seconds) : ""}
                          </small>
                        </div>
                        {canModerate ? (
                          <button
                            type="button"
                            className={styles.removeButton}
                            onClick={() => remove(result)}
                            aria-label={`Remove ${result.player}'s result`}
                            title="Remove (workspace login)"
                          >
                            ×
                          </button>
                        ) : null}
                      </li>
                    );
                  })}
                </ol>
              </>
            )}
          </section>

          <section className={`${styles.sheet} ${styles.areaStandings}`} aria-labelledby="geo-standings">
            <h2 id="geo-standings" className={styles.sheetTitle}>
              Standings
            </h2>

            <div className={styles.standingsHead}>
              <div className={styles.segmented} role="group" aria-label="Period">
                {PERIODS.map((option) => (
                  <button
                    key={option.id}
                    type="button"
                    aria-pressed={period === option.id}
                    onClick={() => setPeriod(option.id)}
                  >
                    {option.label}
                  </button>
                ))}
              </div>
              <p className={styles.caption}>
                {period === "week"
                  ? `Week ${isoWeek(today)}, ${formatDay(table.from!, "tiny")} to ${formatDay(table.to!, "tiny")}. Points add up; a missed day is a zero.`
                  : table.clubDays.length === 0
                    ? "Nothing logged yet."
                    : `Ranked by average over ${table.clubDays.length} ${table.clubDays.length === 1 ? "day" : "days"} played. ` +
                      `It takes ${table.minPlayed} of them to be ranked.`}
              </p>
            </div>

            {table.rows.length === 0 ? (
              <p className={styles.empty}>No results in this stretch yet.</p>
            ) : period === "week" ? (
              <div className={styles.tableWrap}>
                <table className={styles.table}>
                  <thead>
                    <tr>
                      <th scope="col" className={styles.numCol}>
                        #
                      </th>
                      <th scope="col">Player</th>
                      {weekDays.map((date) => (
                        <th key={date} scope="col" className={styles.figureCol} data-today={date === today || undefined}>
                          {formatDay(date).slice(0, 3)}
                        </th>
                      ))}
                      <th scope="col" className={styles.figureCol}>
                        Total
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {table.rows.map((row) => (
                      <tr key={row.key} data-mine={row.key === meKey || undefined}>
                        <td className={styles.numCol}>{placeOf(row.sum, sums)}</td>
                        <th scope="row">{row.name}</th>
                        {weekDays.map((date) => {
                          const value = row.days[date];
                          const won = value !== undefined && (winners.get(date)?.has(row.key) ?? false);
                          return (
                            <td key={date} className={styles.figureCol} data-win={won || undefined}>
                              {value === undefined ? (date < today ? "–" : "") : formatPoints(value)}
                            </td>
                          );
                        })}
                        <td className={`${styles.figureCol} ${styles.strong}`}>{formatPoints(row.sum)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className={styles.tableWrap}>
                <table className={styles.table}>
                  <thead>
                    <tr>
                      <th scope="col" className={styles.numCol}>
                        #
                      </th>
                      <th scope="col">Player</th>
                      <th scope="col" className={styles.figureCol}>
                        Average
                      </th>
                      <th scope="col" className={styles.figureCol}>
                        Days
                      </th>
                      <th scope="col" className={styles.figureCol}>
                        Wins
                      </th>
                      <th scope="col" className={styles.figureCol}>
                        Best
                      </th>
                      <th scope="col" className={styles.figureCol} title="Perfect rounds">
                        5,000s
                      </th>
                      <th scope="col" className={styles.figureCol} title="Days in a row; weekends do not break it">
                        Streak
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {table.rows.map((row) => (
                      <tr key={row.key} data-mine={row.key === meKey || undefined} data-unranked={!row.ranked || undefined}>
                        <td className={styles.numCol}>{row.ranked ? placeOf(row.average, rankedAverages) : "–"}</td>
                        <th scope="row">{row.name}</th>
                        <td className={`${styles.figureCol} ${styles.strong}`}>{formatPoints(row.average)}</td>
                        <td className={styles.figureCol}>{row.played}</td>
                        <td className={styles.figureCol}>{row.wins}</td>
                        <td className={styles.figureCol}>{formatPoints(row.best)}</td>
                        <td className={styles.figureCol}>{row.perfect}</td>
                        <td className={styles.figureCol}>{row.streak}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          {best.bestDay ? (
            <section className={`${styles.sheet} ${styles.areaRecords}`} aria-labelledby="geo-records">
              <h2 id="geo-records" className={styles.sheetTitle}>
                Lake records
              </h2>
              <dl className={styles.records}>
                <div>
                  <dt>Highest day</dt>
                  <dd>
                    <b>{formatPoints(best.bestDay.total)}</b>
                    <span>
                      {best.bestDay.player}, {formatDay(best.bestDay.date, "tiny")}
                    </span>
                  </dd>
                </div>
                {best.closest ? (
                  <div>
                    <dt>Closest guess</dt>
                    <dd>
                      <b>{formatDistance(best.closest.meters)}</b>
                      <span>
                        {best.closest.result.player}, round {best.closest.round},{" "}
                        {formatDay(best.closest.result.date, "tiny")}
                      </span>
                    </dd>
                  </div>
                ) : null}
                {best.mostWins ? (
                  <div>
                    <dt>Most day wins</dt>
                    <dd>
                      <b>{best.mostWins.count}</b>
                      <span>{best.mostWins.name}</span>
                    </dd>
                  </div>
                ) : null}
                {best.mostSummits ? (
                  <div>
                    <dt>Most 5,000s</dt>
                    <dd>
                      <b>{best.mostSummits.count}</b>
                      <span>{best.mostSummits.name}</span>
                    </dd>
                  </div>
                ) : null}
              </dl>
            </section>
          ) : null}

          <aside className={styles.aside}>
            <section className={styles.sheet} aria-labelledby="geo-log">
              <h2 id="geo-log" className={styles.sheetTitle}>
                Log a result
              </h2>
              <LogForm today={today} me={me} results={results} onSaved={onSaved} />
            </section>

            <section className={styles.sheet} aria-labelledby="geo-key">
              <h2 id="geo-key" className={styles.sheetTitle}>
                Depth chart
              </h2>
              <p className={styles.keyIntro}>
                Every round is placed in the picture. A perfect guess is up on the snow, half the
                points is the waterline, the wrong continent is down on the lake floor.
              </p>
              <ul className={styles.legend}>
                {BANDS.map((band) => (
                  <li key={band.id} data-below={band.min < 2500 || undefined}>
                    <span className={styles.swatch} data-band={band.id} />
                    <span className={styles.legendName}>{BAND_NAMES[band.id]}</span>
                    <span className={styles.legendRange}>{band.label}</span>
                  </li>
                ))}
                <li>
                  <span className={styles.swatch} data-ring />
                  Best guess of the day in that round
                </li>
                <li>
                  <Pin />
                  Day winner
                </li>
              </ul>
            </section>

            <section className={styles.sheet} aria-labelledby="geo-rules">
              <h2 id="geo-rules" className={styles.sheetTitle}>
                Cabin rules
              </h2>
              <ol className={styles.rules}>
                {RULES.map((rule, index) => (
                  <li key={index}>{rule}</li>
                ))}
              </ol>
            </section>
          </aside>
        </main>

        <footer className={styles.footer}>
          <span>Unlisted · not indexed</span>
          <span>Klarer See runs on lake time: a day there is 24 minutes, a year 48 days</span>
        </footer>
      </div>
    </div>
  );
}
