'use strict';
/* Kleine Welt · Grundlagen: Zufall, Rauschen, Kalender, Sonne, Mond */
var KW = window.KW || {}; window.KW = KW;

KW.COS = Math.cos(Math.PI / 6);  // Kamera blickt 30 Grad nach unten
KW.SIN = 0.5;
KW.VH = 75;                      // Bildhoehe in Metern
KW.VW = 128;                     // Breite eines 16:9-Monitors in Metern

KW.clamp = (x, a, b) => x < a ? a : x > b ? b : x;
KW.mix = (a, b, t) => a + (b - a) * t;
KW.smooth = (a, b, x) => { const t = KW.clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
KW.mix3 = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

KW.hash = (x, y, s) => {
  let h = (Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(s | 0, 2147483647 ^ 0x5bd1e995)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177); h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
};
KW.rng = seed => {
  let a = seed >>> 0;
  const f = () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  f.get = () => a; f.set = v => { a = v | 0; };
  f.range = (p, q) => p + (q - p) * f();
  f.int = n => Math.floor(f() * n);
  f.pick = arr => arr[Math.floor(f() * arr.length)];
  return f;
};
KW.noise = (x, y, s) => {
  const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi;
  const u = fx * fx * fx * (fx * (fx * 6 - 15) + 10), v = fy * fy * fy * (fy * (fy * 6 - 15) + 10);
  const a = KW.hash(xi, yi, s), b = KW.hash(xi + 1, yi, s), c = KW.hash(xi, yi + 1, s), d = KW.hash(xi + 1, yi + 1, s);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
};
KW.fbm = (x, y, s, o) => { let a = 0.5, r = 0, n = 0; for (let i = 0; i < (o || 4); i++) { r += a * KW.noise(x, y, s + i * 17); n += a; a *= 0.5; x = x * 2.03 + 11.3; y = y * 2.03 + 5.7; } return r / n; };
KW.ridged = (x, y, s, o) => { let a = 0.5, r = 0, n = 0, w = 1; for (let i = 0; i < (o || 5); i++) { let v = 1 - Math.abs(2 * KW.noise(x, y, s + i * 31) - 1); v *= v; v *= w; w = KW.clamp(v * 2, 0, 1); r += a * v; n += a; a *= 0.5; x = x * 2.07 + 3.1; y = y * 2.07 + 7.9; } return r / n; };

/* ---------- Weltzeit: ein Tag dauert 24 Minuten, die Nacht laeuft schneller durch ----------
   T      = echte Sekunden seit der Gruendung (alles, was sich bewegt, rechnet damit)
   s      = Sekunde im Tag, 0..1440
   h      = Uhrzeit im Dorf, 0..24 (tags 70,4 s je Stunde, nachts 32 s)
   ms     = Dorfzeit in Millisekunden (nur fuer Himmel, Wetter und Jahreszeit)                 */
KW.DAY = 1440; KW.HR = 70.4; KW.HN = 32;
KW.hOf = s => s < 160 ? s / 32 : s < 1392 ? 5 + (s - 160) / 70.4 : 22.5 + (s - 1392) / 32;
KW.sOf = h => h < 5 ? h * 32 : h < 22.5 ? 160 + (h - 5) * 70.4 : 1392 + (h - 22.5) * 32;
KW.GH = T => { const d = Math.floor(T / 1440); return d * 24 + KW.hOf(T - d * 1440); };          // Dorfstunden seit der Gruendung
KW.Tg = g => { const d = Math.floor(g / 24); return d * 1440 + KW.sOf(g - d * 24); };
KW.msOf = T => KW.GH(T) * 36e5; KW.Tof = ms => KW.Tg(ms / 36e5);
KW.YEAR = 48; KW.Y0 = 28; KW.D0 = 136; KW.LOOP = 336;                                             // Jahr in Tagen, Tag 0 = Anfang August, nach 336 Tagen beginnt alles von vorn
KW.R0 = 1795678965;                                                   // echter Zeitpunkt, an dem Tag D0 begann
KW.Treal = t => { const L = KW.LOOP * KW.DAY; let q = (t / 1000 - KW.R0) % L; if (q < 0) q += L; return KW.D0 * KW.DAY + q; };
/* Datum im Dorf: 48 Tage ergeben ein Jahr; Festtage fallen immer genau auf einen dieser Tage */
KW.cal = (() => {
  const ML = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31], SP = [0, 171, 226, 346, 357, 364], L = [];
  for (let k = 0; k < KW.YEAR; k++) { const p = k * 365 / KW.YEAR, q = (k + 1) * 365 / KW.YEAR; let D = Math.floor((p + q) / 2); for (const x of SP) if (x >= p && x < q) D = x; let m = 0, d = D; while (d >= ML[m]) d -= ML[m++]; L.push([m, d + 1]); }
  return L;
})();
KW.Date = class {
  constructor(ms) { this.ms = ms; this.n = Math.floor(ms / 864e5); const q = this.n + KW.Y0; this.y = Math.floor(q / KW.YEAR); this.k = q - this.y * KW.YEAR; this.hr = (ms - this.n * 864e5) / 36e5; }
  getTime() { return this.ms; } getDay() { return ((this.n % 7) + 7) % 7; } getMonth() { return KW.cal[this.k][0]; } getDate() { return KW.cal[this.k][1]; } getFullYear() { return 1 + this.y; }
  getHours() { return Math.floor(this.hr); } getMinutes() { return Math.floor(this.hr * 60) % 60; } getSeconds() { return Math.floor(this.hr * 3600) % 60; } getMilliseconds() { return 0; }
};
KW.dayOf = ms => Math.floor(ms / 864e5);
KW.dateOfDay = n => new KW.Date(n * 864e5);
KW.doy = ms => { const f = (ms / 864e5 + KW.Y0) / KW.YEAR; return (f - Math.floor(f)) * 365.25; };

/* ---------- Himmel ---------- */
KW.lat = 42;                     // Sonne und Mond ziehen hier ein wenig anders als in echt: der Tag ist laenger als die Nacht
KW.altaz = (H, dec) => { const lat = KW.lat * Math.PI / 180; H = Math.atan2(Math.sin(H), Math.cos(H)); return { alt: Math.asin(Math.sin(lat) * Math.sin(dec) + Math.cos(lat) * Math.cos(dec) * Math.cos(H)), H }; };
KW.hourA = ms => ((ms / 36e5) % 24 - 12.4) / 24 * 2 * Math.PI;
KW.sun = ms => { const L = (KW.doy(ms) - 80.5) / 365.25 * 2 * Math.PI, dec = Math.asin(.3978 * Math.sin(L)), q = KW.hourA(ms); return Object.assign(KW.altaz(q - .35 * Math.sin(q), dec), { dec }); };
KW.moon = ms => {
  let ph = ms / 864e5 / 10 + .31; ph -= Math.floor(ph);          // 0 Neumond, 0.5 Vollmond; ein Umlauf in zehn Tagen
  const L = (KW.doy(ms) - 80.5) / 365.25 * 2 * Math.PI + ph * 2 * Math.PI, dec = Math.asin(.3978 * Math.sin(L)) * .8, q = KW.hourA(ms) - ph * 2 * Math.PI;
  return Object.assign(KW.altaz(q, dec), { phase: ph, lit: (1 - Math.cos(ph * 2 * Math.PI)) / 2 });
};
/* Jahreszeit: 0..1 Anteile, aus dem Tag im Jahr */
KW.season = ms => {
  const doy = KW.doy(ms);
  const leaf = doy < 100 ? 0 : doy < 135 ? (doy - 100) / 35 : doy < 293 ? 1 : doy < 327 ? 1 - (doy - 293) / 34 : 0;
  const autumn = KW.smooth(255, 300, doy) * 1;                  // Verfaerbung
  const bloom = KW.smooth(95, 115, doy) * (1 - KW.smooth(128, 142, doy));
  const summer = KW.smooth(120, 170, doy) * (1 - KW.smooth(225, 265, doy));
  const green = KW.smooth(75, 125, doy) * (1 - KW.smooth(285, 325, doy));
  const temp = 8.5 - 11 * Math.cos((doy - 18) / 365.25 * 2 * Math.PI);   // Tagesmittel
  const fruit = KW.smooth(205, 228, doy) * (1 - KW.smooth(282, 298, doy));   // reife Aepfel
  return { doy, leaf, autumn, bloom, summer, green, temp, fruit };
};
