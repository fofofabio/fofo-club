"use client";

import { useEffect, useRef, useState } from "react";

import { lakeMoment } from "@/lib/lakeClock";

import styles from "./geo.module.css";

/* Klarer See, the live wallpaper, as the page background. It runs from
   public/geo-club/lake (scripts/sync-klarer-see.mjs) in a frame of its own: the
   scene keeps its globals to itself, and the frame is always 16:9, the one
   shape the scene draws in, scaled to cover the window. A still of the lake
   sits underneath for the first paint, for phones and for anyone who pauses
   it; pausing keeps the very frame that was showing. */

const SCENE_SRC = "/geo-club/lake/index.html?fps=30";
const STILL_DAY = "/geo-club/still-day.webp";
const STILL_NIGHT = "/geo-club/still-night.webp";

export type LakeWeather = { temperature: number; sky: string };

type SceneEnv = {
  rain: number;
  snowFall: number;
  cover: number;
  fog?: number;
  w?: { temp?: number; thunder?: number | boolean };
};

type SceneWindow = Window & {
  KW?: { ready?: boolean; err?: string; E?: SceneEnv; shot?: () => string };
};

type Props = {
  live: boolean;
  night: boolean;
  onNight: (night: boolean) => void;
  onWeather: (weather: LakeWeather | null) => void;
  onFailure: () => void;
};

function skyOf(env: SceneEnv, night: boolean) {
  if (env.w?.thunder) return "thunder";
  if (env.snowFall > 0.15) return "snow";
  if (env.rain > 0.15) return "rain";
  if ((env.fog ?? 0) > 0.5) return "fog";
  if (env.cover > 0.75) return "overcast";
  if (env.cover > 0.4) return "cloudy";
  return night ? "clear night" : "fair";
}

/** Whether this browser can run the scene at all. */
export function lakeCanRun() {
  try {
    const canvas = document.createElement("canvas");
    const gl = canvas.getContext("webgl2");
    gl?.getExtension("WEBGL_lose_context")?.loseContext();
    return Boolean(gl) && typeof DecompressionStream !== "undefined";
  } catch {
    return false;
  }
}

/** Live by default only where it is cheap to: a desktop window, no reduced motion, no data saver. */
export function lakeLiveByDefault() {
  const saveData = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData;
  return (
    !saveData &&
    !window.matchMedia("(prefers-reduced-motion: reduce)").matches &&
    window.matchMedia("(min-width: 761px) and (pointer: fine)").matches
  );
}

export default function LakeScene({ live, night, onNight, onWeather, onFailure }: Props) {
  const frame = useRef<HTMLIFrameElement>(null);
  const readyRef = useRef(false);
  const pollRef = useRef(0);
  const [frameOn, setFrameOn] = useState(false);
  const [ready, setReady] = useState(false);
  const [paused, setPaused] = useState<string | null>(null);

  // Day or night on the lake, from its own clock. Checked often enough to
  // catch dusk, which takes about a real minute.
  useEffect(() => {
    const check = () => onNight(lakeMoment(Date.now()).dark > 0.5);
    check();
    const timer = window.setInterval(check, 5000);
    return () => window.clearInterval(timer);
  }, [onNight]);

  // Turning live off keeps the frame that was showing, then lets the scene go.
  useEffect(() => {
    if (live) {
      setFrameOn(true);
      return;
    }
    window.clearInterval(pollRef.current);
    const scene = frame.current?.contentWindow as SceneWindow | null | undefined;
    if (readyRef.current && scene?.KW?.shot) {
      try {
        setPaused(scene.KW.shot());
      } catch {
        // A lost GL context; the plain still will do.
      }
    }
    readyRef.current = false;
    setReady(false);
    setFrameOn(false);
    onWeather(null);
  }, [live, onWeather]);

  // Once the frame has loaded, wait for the scene to finish unpacking.
  function onLoad() {
    let tries = 0;
    window.clearInterval(pollRef.current);
    pollRef.current = window.setInterval(() => {
      const scene = frame.current?.contentWindow as SceneWindow | null | undefined;
      tries += 1;
      if (!scene) {
        window.clearInterval(pollRef.current);
      } else if (scene.KW?.ready) {
        window.clearInterval(pollRef.current);
        readyRef.current = true;
        setReady(true);
      } else if (scene.KW?.err || tries > 150) {
        window.clearInterval(pollRef.current);
        onFailure();
      }
    }, 200);
  }

  useEffect(() => () => window.clearInterval(pollRef.current), []);

  // The weather in the scene, for the station readout.
  useEffect(() => {
    if (!ready) return;
    let last = "";
    const read = () => {
      const env = (frame.current?.contentWindow as SceneWindow | null | undefined)?.KW?.E;
      if (!env || typeof env.w?.temp !== "number") return;
      const weather = { temperature: Math.round(env.w.temp), sky: skyOf(env, night) };
      const key = `${weather.temperature}|${weather.sky}`;
      if (key !== last) {
        last = key;
        onWeather(weather);
      }
    };
    read();
    const timer = window.setInterval(read, 3000);
    return () => window.clearInterval(timer);
  }, [ready, night, onWeather]);

  // The paused frame has done its job once the live scene is back.
  useEffect(() => {
    if (ready) setPaused(null);
  }, [ready]);

  return (
    <div className={styles.lake} aria-hidden>
      <div className={styles.lakeBox}>
        <div
          className={styles.lakeStill}
          style={{ backgroundImage: `url(${paused ?? (night ? STILL_NIGHT : STILL_DAY)})` }}
        />
        {frameOn ? (
          <iframe
            ref={frame}
            className={styles.lakeFrame}
            src={SCENE_SRC}
            title="Klarer See"
            tabIndex={-1}
            onLoad={onLoad}
            data-ready={ready || undefined}
          />
        ) : null}
      </div>
    </div>
  );
}
