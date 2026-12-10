"use client";

import { useEffect, useId, useState } from "react";

import {
  addDays,
  BACKFILL_DAYS,
  bandOf,
  formatDay,
  formatDistance,
  formatDuration,
  formatPoints,
  type GeoResult,
  type GeoRound,
  MAX_ROUND_SCORE,
  NAME_MAX,
  NOTE_MAX,
  parseResultText,
  parseWhole,
  playerKey,
  ROUNDS,
} from "@/lib/geoDaily";

import styles from "./geo.module.css";

type Details = Omit<GeoRound, "score">;

type Props = {
  today: string;
  /** The name this browser logged with last time. */
  me: string;
  results: GeoResult[];
  onSaved: (result: GeoResult, replaced: boolean) => void;
};

const EMPTY_SCORES = Array.from({ length: ROUNDS }, () => "");

type PasteState = "idle" | "read" | "failed";

export default function LogForm({ today, me, results, onSaved }: Props) {
  const id = useId();
  const [name, setName] = useState("");
  const [date, setDate] = useState(today);
  const [paste, setPaste] = useState("");
  const [pasteState, setPasteState] = useState<PasteState>("idle");
  const [scores, setScores] = useState<string[]>(EMPTY_SCORES);
  const [details, setDetails] = useState<Details[] | null>(null);
  const [claimed, setClaimed] = useState<number | null>(null);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // The remembered name only arrives after mount; never overwrite what was typed.
  useEffect(() => {
    if (me) setName((current) => current || me);
  }, [me]);

  const values = scores.map((raw) => (raw.trim() === "" ? null : parseWhole(raw)));
  const complete = values.every((value) => value !== null && value <= MAX_ROUND_SCORE);
  const total = values.reduce<number>((sum, value) => sum + (value ?? 0), 0);
  const existing = name.trim()
    ? results.find((result) => result.playerKey === playerKey(name) && result.date === date)
    : undefined;

  function readPaste(text: string) {
    setPaste(text);
    setNotice(null);

    if (!text.trim()) {
      setPasteState("idle");
      return;
    }

    const parsed = parseResultText(text);
    if (!parsed) {
      setPasteState("failed");
      return;
    }

    setScores(parsed.rounds.map((round) => String(round.score)));
    setDetails(
      parsed.rounds.map((round) => ({ meters: round.meters, seconds: round.seconds, steps: round.steps })),
    );
    setClaimed(parsed.total);
    setPasteState("read");
  }

  function setScore(index: number, raw: string) {
    setNotice(null);
    setScores((current) => current.map((value, i) => (i === index ? raw.replace(/[^\d.,\s]/g, "") : value)));
  }

  function reset() {
    setPaste("");
    setPasteState("idle");
    setScores(EMPTY_SCORES);
    setDetails(null);
    setClaimed(null);
    setNote("");
    setError(null);
  }

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setNotice(null);

    if (!name.trim()) return setError("Add your name.");
    if (!complete) return setError("Every round needs its points, 0 to 5,000.");

    setBusy(true);

    try {
      const response = await fetch("/api/geo/results", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          player: name,
          date,
          note,
          rounds: values.map((score, index) => ({
            score,
            ...(details?.[index] ?? { meters: null, seconds: null, steps: null }),
          })),
        }),
      });
      const payload = await response.json().catch(() => ({}));

      if (!response.ok) {
        setError(payload.error ?? "That did not go through. Try again.");
        return;
      }

      const saved = payload.result as GeoResult;
      onSaved(saved, Boolean(payload.replaced));
      setNotice(
        `${payload.replaced ? "Replaced" : "Logged"} ${formatPoints(saved.total)} for ${
          saved.date === today ? "today" : formatDay(saved.date, "tiny")
        }.`,
      );
      reset();
      setName(saved.player);
    } catch {
      setError("No connection to the board. Try again.");
    } finally {
      setBusy(false);
    }
  }

  const pasteHint =
    pasteState === "read"
      ? claimed !== null && claimed !== total
        ? `Read five rounds, but they add up to ${formatPoints(total)}, not the ${formatPoints(claimed)} in the text. Check them.`
        : `Read all five rounds${details?.some((d) => d.meters !== null) ? " with distances and times" : ""}.`
      : pasteState === "failed"
        ? "Could not find five round scores in that. Type them in below instead."
        : "Select the results panel from round 1 down to the total, copy it and paste it here. Or just type the points below.";

  return (
    <form className={styles.logForm} onSubmit={submit} noValidate>
      <div className={styles.fieldPair}>
        <label className={styles.field}>
          <span className={styles.label}>Name</span>
          <input
            className={styles.input}
            value={name}
            maxLength={NAME_MAX}
            autoComplete="nickname"
            onChange={(event) => setName(event.target.value)}
            placeholder="Who played"
          />
        </label>
        <label className={styles.field}>
          <span className={styles.label}>Challenge of</span>
          <input
            className={styles.input}
            type="date"
            value={date}
            min={addDays(today, -BACKFILL_DAYS)}
            max={today}
            onChange={(event) => setDate(event.target.value || today)}
          />
        </label>
      </div>

      <label className={styles.field}>
        <span className={styles.label}>Paste the results</span>
        <textarea
          className={styles.paste}
          value={paste}
          rows={3}
          spellCheck={false}
          onChange={(event) => readPaste(event.target.value)}
          placeholder={"Runde 1\n150 Pkt\n5.227 km …"}
          aria-describedby={`${id}-paste`}
        />
        <span
          id={`${id}-paste`}
          className={styles.hint}
          data-state={pasteState === "read" && claimed !== null && claimed !== total ? "warn" : pasteState}
          aria-live="polite"
        >
          {pasteHint}
        </span>
      </label>

      <fieldset className={styles.roundsField}>
        <legend className={styles.label}>Points per round</legend>
        <div className={styles.roundInputs}>
          {scores.map((raw, index) => {
            const value = values[index];
            const detail = details?.[index];
            const valid = value !== null && value <= MAX_ROUND_SCORE;

            return (
              <label key={index} className={styles.roundInput}>
                <span className={styles.roundNo}>{index + 1}</span>
                <input
                  className={styles.input}
                  inputMode="numeric"
                  value={raw}
                  onChange={(event) => setScore(index, event.target.value)}
                  aria-label={`Round ${index + 1} points`}
                  aria-invalid={raw.trim() !== "" && !valid}
                  data-band={valid ? bandOf(value) : undefined}
                  placeholder="0"
                />
                <span className={styles.roundMeta}>
                  {detail ? [formatDistance(detail.meters), formatDuration(detail.seconds)].filter(Boolean).join(" · ") : ""}
                </span>
              </label>
            );
          })}
        </div>
      </fieldset>

      <div className={styles.totalLine}>
        <span className={styles.label}>Total</span>
        <span className={styles.totalFigure} data-empty={!complete || undefined}>
          {formatPoints(total)}
        </span>
        <span className={styles.totalOf}>/ 25,000</span>
      </div>

      <label className={styles.field}>
        <span className={styles.label}>
          Note <i>optional · hidden from anyone who has not played that day</i>
        </span>
        <input
          className={styles.input}
          value={note}
          maxLength={NOTE_MAX}
          onChange={(event) => setNote(event.target.value)}
          placeholder="Round 4 was not Portugal."
        />
      </label>

      {existing && !notice ? (
        <p className={styles.formNote}>
          {existing.player} already has {formatPoints(existing.total)} for{" "}
          {date === today ? "today" : formatDay(date, "tiny")}. Logging again replaces it.
        </p>
      ) : null}

      {error ? (
        <p className={styles.formError} role="alert">
          {error}
        </p>
      ) : null}
      {notice ? (
        <p className={styles.formNotice} role="status">
          {notice}
        </p>
      ) : null}

      <div className={styles.formActions}>
        <button type="button" className={styles.ghostButton} onClick={reset} disabled={busy}>
          Clear
        </button>
        <button type="submit" className={styles.button} disabled={busy}>
          {busy ? "Logging…" : existing ? "Replace result" : "Log result"}
        </button>
      </div>
    </form>
  );
}
