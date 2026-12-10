"use client";

import { useEffect, useMemo, useState } from "react";

import {
  addDays,
  BANDS,
  bandOf,
  dayOfYear,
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

import LogForm from "./LogForm";
import Terrain from "./Terrain";
import styles from "./geo.module.css";

const NAME_KEY = "geo-club:player";
const STRIP_DAYS = 14;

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

function Compass() {
  return (
    <svg className={styles.compass} viewBox="-50 -50 100 100" aria-hidden>
      <circle r="44" className={styles.compassRing} />
      <circle r="38" className={styles.compassRingThin} />
      {Array.from({ length: 32 }, (_, i) => (
        <line
          key={i}
          x1="0"
          y1={i % 8 === 0 ? -38 : -41}
          x2="0"
          y2="-44"
          transform={`rotate(${i * 11.25})`}
          className={styles.compassTick}
        />
      ))}
      <path d="M0-34 7 0 0 34-7 0Z" className={styles.compassStarLight} transform="rotate(45)" />
      <path d="M0-34 7 0 0 34-7 0Z" className={styles.compassStarLight} transform="rotate(-45)" />
      <path d="M0-36 6 0H-6Z" className={styles.compassNorth} />
      <path d="M0 36 6 0H-6Z" className={styles.compassSouth} />
      <path d="M36 0 0 6V-6Z M-36 0 0 6V-6Z" className={styles.compassSouth} />
      <text y="-23" className={styles.compassN}>
        N
      </text>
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
      title={[`Round ${index + 1}: ${formatPoints(round.score)} points`, ...extra].join(" · ")}
      style={{ "--fill": round.score / MAX_ROUND_SCORE } as React.CSSProperties}
    >
      <span className={styles.chipValue}>{formatPoints(round.score)}</span>
      <span className={styles.chipMeta}>{round.meters === null ? "" : formatDistance(round.meters)}</span>
    </span>
  );
}

export default function GeoBoard({ initialResults, today, canModerate }: Props) {
  const [results, setResults] = useState(initialResults);
  const [day, setDay] = useState(today);
  const [period, setPeriod] = useState<Period>("week");
  const [me, setMe] = useState("");
  const [fresh, setFresh] = useState<string | null>(null);
  const [revealed, setRevealed] = useState<Set<string>>(() => new Set());

  useEffect(() => {
    setMe(window.localStorage.getItem(NAME_KEY) ?? "");
  }, []);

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
    <div className={styles.root}>
      <Terrain seed={today} />

      <div className={styles.frame}>
        <header className={styles.masthead}>
          <div className={styles.titleBlock}>
            <p className={styles.kicker}>An office survey of the GeoGuessr daily challenge</p>
            <h1 className={styles.wordmark}>Geo Club</h1>
          </div>
          <div className={styles.mastRight}>
            <dl className={styles.sheetInfo}>
              <div>
                <dt>Sheet</dt>
                <dd>
                  {dayOfYear(today)}/{today.slice(0, 4)}
                </dd>
              </div>
              <div>
                <dt>Week</dt>
                <dd>{isoWeek(today)}</dd>
              </div>
              <div>
                <dt>Position</dt>
                <dd>??°??′ N &nbsp;??°??′ E</dd>
              </div>
            </dl>
            <Compass />
          </div>
        </header>

        <main className={styles.layout}>
          <section className={`${styles.sheet} ${styles.areaDay}`} aria-labelledby="geo-day">
            <h2 id="geo-day" className={styles.sheetTitle}>
              Daily sheet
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
                  {day === today ? "Today's challenge" : `Sheet ${dayOfYear(day)}`} ·{" "}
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
                  ? "Nobody has logged today's challenge yet. The sheet is blank, the field is open."
                  : "Nobody logged this day. Uncharted."}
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
                Survey records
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
                Key
              </h2>
              <p className={styles.keyIntro}>
                Every round is drawn as height. A perfect guess is a snow-capped summit, the wrong
                continent is deep water.
              </p>
              <ul className={styles.legend}>
                {BANDS.map((band) => (
                  <li key={band.id}>
                    <span className={styles.swatch} data-band={band.id} />
                    {band.label}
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
                House rules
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
          <span>Unlisted sheet · not indexed</span>
          <span>Scale 1 : 25,000 points</span>
        </footer>
      </div>
    </div>
  );
}
