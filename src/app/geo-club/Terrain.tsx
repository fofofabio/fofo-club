"use client";

import { useEffect, useState } from "react";

import styles from "./geo.module.css";

/* The backdrop is a contour map of terrain that does not exist, grown from the
   date: every day of the challenge gets its own sheet. Value noise gives the
   height field and marching squares draws the lines; every fifth one is an
   index contour, drawn heavier the way survey maps do it.

   It is drawn after mount rather than on the server. It is decoration, and it
   keeps hydration out of any argument about floating point. */

const WIDTH = 1600;
const HEIGHT = 1000;
const CELL = 20;
const COLS = WIDTH / CELL;
const ROWS = HEIGHT / CELL;
const LEVELS = 18;
const INDEX_EVERY = 5;

function hash(text: string) {
  let h = 2166136261;
  for (const char of text) {
    h ^= char.codePointAt(0) ?? 0;
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function mulberry32(seed: number) {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const smooth = (t: number) => t * t * (3 - 2 * t);
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

function valueNoise(rand: () => number, cellsX: number, cellsY: number) {
  const stride = cellsX + 1;
  const lattice = Array.from({ length: stride * (cellsY + 1) }, rand);

  return (x: number, y: number) => {
    const fx = x * cellsX;
    const fy = y * cellsY;
    const ix = Math.min(cellsX - 1, Math.floor(fx));
    const iy = Math.min(cellsY - 1, Math.floor(fy));
    const tx = smooth(fx - ix);
    const ty = smooth(fy - iy);
    const at = (cx: number, cy: number) => lattice[cy * stride + cx];

    return lerp(
      lerp(at(ix, iy), at(ix + 1, iy), tx),
      lerp(at(ix, iy + 1), at(ix + 1, iy + 1), tx),
      ty,
    );
  };
}

function heightField(seed: string) {
  const rand = mulberry32(hash(seed));
  const octaves = [
    { noise: valueNoise(rand, 4, 3), weight: 1 },
    { noise: valueNoise(rand, 8, 5), weight: 0.5 },
    { noise: valueNoise(rand, 16, 10), weight: 0.22 },
    { noise: valueNoise(rand, 32, 20), weight: 0.08 },
  ];
  const sum = octaves.reduce((total, octave) => total + octave.weight, 0);

  const field: number[][] = [];
  let low = Infinity;
  let high = -Infinity;

  for (let row = 0; row <= ROWS; row += 1) {
    const line: number[] = [];
    for (let col = 0; col <= COLS; col += 1) {
      const value =
        octaves.reduce((total, octave) => total + octave.noise(col / COLS, row / ROWS) * octave.weight, 0) /
        sum;
      line.push(value);
      low = Math.min(low, value);
      high = Math.max(high, value);
    }
    field.push(line);
  }

  return { field, low, high };
}

type Point = [number, number];

/* Which cell edges a contour crosses, by which corners are above the level.
   Corners: top-left 8, top-right 4, bottom-right 2, bottom-left 1.
   Edges: 0 top, 1 right, 2 bottom, 3 left. */
const SEGMENTS: number[][][] = [
  [],
  [[3, 2]],
  [[2, 1]],
  [[3, 1]],
  [[0, 1]],
  [[3, 0], [2, 1]],
  [[0, 2]],
  [[3, 0]],
  [[3, 0]],
  [[0, 2]],
  [[3, 2], [0, 1]],
  [[0, 1]],
  [[3, 1]],
  [[2, 1]],
  [[3, 2]],
  [],
];

function contours(seed: string) {
  const { field, low, high } = heightField(seed);
  let minor = "";
  let index = "";

  for (let level = 1; level < LEVELS; level += 1) {
    const threshold = low + ((high - low) * level) / LEVELS;
    let d = "";

    for (let row = 0; row < ROWS; row += 1) {
      for (let col = 0; col < COLS; col += 1) {
        const tl = field[row][col];
        const tr = field[row][col + 1];
        const br = field[row + 1][col + 1];
        const bl = field[row + 1][col];
        const shape =
          (tl > threshold ? 8 : 0) |
          (tr > threshold ? 4 : 0) |
          (br > threshold ? 2 : 0) |
          (bl > threshold ? 1 : 0);

        if (shape === 0 || shape === 15) continue;

        const x = col * CELL;
        const y = row * CELL;
        const cut = (a: number, b: number) => (threshold - a) / (b - a);
        const edge = (which: number): Point => {
          if (which === 0) return [x + cut(tl, tr) * CELL, y];
          if (which === 1) return [x + CELL, y + cut(tr, br) * CELL];
          if (which === 2) return [x + cut(bl, br) * CELL, y + CELL];
          return [x, y + cut(tl, bl) * CELL];
        };

        for (const [from, to] of SEGMENTS[shape]) {
          const [x1, y1] = edge(from);
          const [x2, y2] = edge(to);
          d += `M${x1.toFixed(1)} ${y1.toFixed(1)}L${x2.toFixed(1)} ${y2.toFixed(1)}`;
        }
      }
    }

    if (level % INDEX_EVERY === 0) index += d;
    else minor += d;
  }

  return { minor, index };
}

export default function Terrain({ seed }: { seed: string }) {
  const [paths, setPaths] = useState<{ minor: string; index: string } | null>(null);

  useEffect(() => {
    setPaths(contours(seed));
  }, [seed]);

  return (
    <svg
      className={styles.terrain}
      viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
      preserveAspectRatio="xMidYMid slice"
      aria-hidden
    >
      {paths ? (
        <g className={styles.terrainLines}>
          <path d={paths.minor} className={styles.contour} />
          <path d={paths.index} className={styles.contourIndex} />
        </g>
      ) : null}
    </svg>
  );
}
