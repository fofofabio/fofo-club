/* The clock of the Klarer See wallpaper behind the Geo Club, ported from its
   js/core.js so the page knows the time and light on the lake without running
   the scene (phones, reduced motion, the paused still).

   The wallpaper runs on real time: everyone who opens the page sees the same
   moment. A lake day lasts 24 real minutes, the night hours run faster than
   the day ones, and a lake year is 48 days. No imports, so the test can load
   it on its own. Keep the constants in step with the wallpaper's core.js and
   main.js if they change there. */

const DAY = 1440; // real seconds in a lake day
const D0 = 136; // lake day at the reference moment R0
const LOOP = 336; // lake days before everything repeats
const R0 = 1795678965; // real Unix seconds at which lake day D0 began
const YEAR = 48; // lake days in a lake year
const Y0 = 28; // lake day 0 sits this far into its year
const LATITUDE = 44; // the Cascades in Oregon (main.js sets KW.lat = 44)

const RAD = Math.PI / 180;

export type LakeMoment = {
  /** Hour on the lake, 0 to 24 with fraction. */
  hour: number;
  /** Sun height above the horizon in degrees, negative at night. */
  sunElevation: number;
  /** 0 by day, 1 at night, the same fade the scene uses. */
  dark: number;
};

function smooth(a: number, b: number, x: number) {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

/** Lake hour from the second of the lake day: 32 s per night hour, 70.4 s per day hour. */
function hourOfSecond(s: number) {
  return s < 160 ? s / 32 : s < 1392 ? 5 + (s - 160) / 70.4 : 22.5 + (s - 1392) / 32;
}

/** Lake seconds since the founding, for a real moment in milliseconds. */
function lakeSeconds(realMs: number) {
  const loop = LOOP * DAY;
  let q = (realMs / 1000 - R0) % loop;
  if (q < 0) q += loop;
  return D0 * DAY + q;
}

export function lakeMoment(realMs: number): LakeMoment {
  const T = lakeSeconds(realMs);
  const day = Math.floor(T / DAY);
  const hours = day * 24 + hourOfSecond(T - day * DAY);
  const ms = hours * 36e5;

  const yearFraction = (ms / 864e5 + Y0) / YEAR;
  const dayOfYear = (yearFraction - Math.floor(yearFraction)) * 365.25;
  const declination = Math.asin(0.3978 * Math.sin(((dayOfYear - 80.5) / 365.25) * 2 * Math.PI));
  const q = ((((ms / 36e5) % 24) - 12.4) / 24) * 2 * Math.PI;
  let H = q - 0.35 * Math.sin(q);
  H = Math.atan2(Math.sin(H), Math.cos(H));
  const lat = LATITUDE * RAD;
  const altitude = Math.asin(
    Math.sin(lat) * Math.sin(declination) + Math.cos(lat) * Math.cos(declination) * Math.cos(H),
  );
  const sunElevation = altitude / RAD;

  return {
    hour: (ms - Math.floor(ms / 864e5) * 864e5) / 36e5,
    sunElevation,
    dark: smooth(2, -5, sunElevation),
  };
}

export function formatLakeTime(hour: number) {
  const minutes = Math.floor(hour * 60) % 60;
  return `${Math.floor(hour)}:${String(minutes).padStart(2, "0")}`;
}
