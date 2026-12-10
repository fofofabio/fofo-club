'use strict';
/* Klarer See · Leben
   Alles, was sich bewegt, ist eine Rechnung aus der Weltzeit T (echte Sekunden) – kein gespeicherter Zustand.
   So zeigen beide Monitore dieselbe Welt, und ein Kajak, das links aus dem Bild faehrt, kommt rechts genau richtig an.
   Wer da ist, haengt von Tag, Stunde, Jahreszeit und Wetter ab; vieles passiert nur an manchen Tagen. */
(() => {
  const L = KS.leben = {};
  const { clamp, mix, smooth } = KW;
  const fig = KS.fig, R = KS.R, B = fig.buch, HAUT = fig.HAUT;
  const H = (a, b, c) => KW.hash(a | 0, b | 0, (c | 0) + 977);
  const TAG = KW.DAY, PI = Math.PI;
  let HF = null;
  L.init = async () => {
    const m = KS.HOEHE, u8 = await R.inflate(m.z);
    HF = { x0: m.x0, z0: m.z0, res: m.res, nx: m.nx, nz: m.nz, d: new Int16Array(u8.buffer, u8.byteOffset, u8.byteLength >> 1) };
  };
  const aL = Z => -1.62 + .86 * Math.exp(-(((Z - 58) / 19) ** 2));
  const aR = Z => 1.62 - .80 * Math.exp(-(((Z - 82) / 24) ** 2));
  /* Gelaendehoehe in m: positiv Land, negativ Wassertiefe */
  /* mit Buckeln aus js/welt3d.js, sobald die 3D-Welt gebaut wird (Fuesse stehen dann auf dem echten Gelaende) */
  const boden = L.boden = (X, Z) => { const b = boden0(X, Z); return KS.W3 && KS.W3.an ? b + KS.W3.relief(X, Z, b) : b; };
  const boden0 = (X, Z) => {
    const fx = (X - HF.x0) / HF.res, fz = (Z - HF.z0) / HF.res;
    if (!(fx >= 0 && fz >= 0 && fx < HF.nx - 1 && fz < HF.nz - 1)) { const d = Math.min(X - aL(Z) * Z, aR(Z) * Z - X); return d > 0 ? -Math.min(6.6 + .11 * (Z - 30), 24) : Math.min(-d * .11, 2.4); }
    const i = Math.floor(fx), j = Math.floor(fz), a = fx - i, b = fz - j, n = HF.nx, D = HF.d, o = j * n + i;
    return ((D[o] * (1 - a) + D[o + 1] * a) * (1 - b) + (D[o + n] * (1 - a) + D[o + n + 1] * a) * b) / 100;
  };
  /* Boden fuer Figuren; vor der Huette tragen die Dielen der Veranda und die Stufen (js/welt3d.js W3.veranda) */
  const land = (X, Z) => {
    const g = Math.max(boden(X, Z), 0);
    if (X < 79.6 || X > 86 || Z < 78.6 || Z > 83 || !(KS.W3 && KS.W3.ready)) return g;
    const v = KS.W3.veranda();
    if (X > v.xa && X < v.xb && Z > v.za) return Math.max(g, v.y);
    if (Math.abs(X - v.sx) < v.sw / 2 + .2 && Z <= v.za) { const i = Math.floor((v.za - Z) / v.tief); if (i < v.n - 1) return Math.max(g, v.y - (i + 1) * (v.y - v.g) / v.n); }
    return g;
  };
  const uhr = T => { const d = Math.floor(T / TAG); return { d, h: KW.hOf(T - d * TAG) }; };
  const Tum = (d, h) => d * TAG + KW.sOf(h);
  const sTag = new Map();
  const sonne = d => {
    let r = sTag.get(d); if (r) return r;
    let auf = 6, unter = 18, prev = null;
    for (let h = 0; h <= 24; h += .05) { const el = KW.sun((d * 24 + h) * 36e5).alt; if (prev !== null) { if (prev < 0 && el >= 0) auf = h; if (prev >= 0 && el < 0) unter = h; } prev = el; }
    r = { auf, unter }; sTag.set(d, r); if (sTag.size > 6) sTag.delete(sTag.keys().next().value); return r;
  };
  const wTag = new Map();
  const wetterUm = (d, h) => { const k = d * 100 + Math.round(h * 2); let w = wTag.get(k); if (!w) { w = KW.weatherAt((d * 24 + h) * 36e5); wTag.set(k, w); if (wTag.size > 40) wTag.delete(wTag.keys().next().value); } return w; };
  const fein = w => w.rain < .12 && w.snow < .05 && w.wind < .62;
  const zwischen = (x, a, b) => x >= a && x < b;
  const glatt = t => t * t * (3 - 2 * t);
  const cr = (a, b, c, d, t) => .5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);   // Catmull-Rom

  /* ---------- Ausgabe ---------- */
  let F, C;
  const put = (name, fr, v, X, h, Z, o) => { const s = fig.stelle(name, fr, v, X, h, Z, o); if (s) { s.n = name; F.figuren.push(s); } return s; };
  /* Fisch knapp unter der Oberflaeche, von oben durch das klare Wasser gesehen: der gebrochene Blick faellt steil ein, darum
     erscheint er ein Stueck naeher auf der Flaeche, flach gedrueckt, je tiefer desto blasser (Modus 4, em = Tiefe) */
  const vonOben = (name, fr, v, X, h, Z, o) => {
    const t = -h; if (t <= .02 || t > 2.6) return;
    const Zs = Z - t * 1.13; if (Zs < 30.4) return;
    const s = fig.stelle(name, fr, v, X, 0, Zs, Object.assign({}, o, { mode: 4, keinSpiegel: true, em: t }));
    if (!s) return;
    const hn = Math.max(1, Math.round(s.h * (o.quetsch || .42))); s.y += Math.round((s.h - hn) / 2); s.h = hn;
    s.n = name + '_oben'; F.figuren.push(s);
  };
  const ring = (X, Z, age, st) => { if (age >= 0 && age < 9) F.ringe.push([X, Z, age, st]); };
  const glut = (X, h, Z, rm, st, c, ys) => {
    const s = R.F / Z, x = R.CX + R.F * X / Z, y = R.YH + R.F * (R.C.EH - h) / Z, rp = Math.max(1.5, rm * s);
    if (x < -rp * 5 || x > R.W + rp * 5) return;
    F.glut.push([x, y, rp, st, c[0], c[1], c[2], ys || 1]);
  };
  /* Punktlicht, das die Umgebung beleuchtet (nur wenn es im Bild in der Naehe von etwas ist) */
  const punkt = (X, h, Z, st, c, rad) => {
    const x = R.CX + R.F * X / Z, rp = R.F * rad / Z;
    if (st <= .003 || x < -rp || x > R.W + rp) return;
    F.punkt.push([X, h, Z, st, c[0], c[1], c[2], rad]);
  };
  const wl = Z => R.wlinie(Z);
  /* Seeeis: auf dem Eis heisst eisKante > m (Meter hinter der Eiskante); gleiche Formel wie im Shader */
  const eisAn = (X, Z, m) => C.eisR > 0 && R.eisKante(X, Z, C.eisR, C.graben) > (m || 0);
  const eisTag = new Map();                                    // Eisreichweite am Morgen eines Tages (fuer Ortswahl, die nicht springen soll)
  const eisMorgen = d => { let r = eisTag.get(d); if (r === undefined) { r = R.eisReich(KW.snowCover((d * 24 + 6) * 36e5)[3]); eisTag.set(d, r); if (eisTag.size > 8) eisTag.delete(eisTag.keys().next().value); } return r; };
  const imWasser = (X, h, Z, name, fr, v, o) => put(name, fr, v, X, h, Z, Object.assign({ cut: wl(Z) }, o));

  /* ---------- Menschen ---------- */
  const VATER = { jacke: '#b8402e', hose: '#3a3e4a', haar: '#4a3020', haut: HAUT[0], bart: '#5a3a24' };
  const MUTTER = { jacke: '#2e7a7a', hose: '#4a4038', haar: '#7a4a24', haut: HAUT[3], lang: 1 };
  const KIND = { jacke: '#e0b830', hose: '#3a4a6a', haar: '#8a5a2a', haut: HAUT[3], gr: .7 };
  const RUTH = { jacke: '#6a5a8a', hose: '#4a4a4a', haar: '#c8c4bc', haut: HAUT[0], hut: '#6a5a3e', frisur: 'dutt' };
  const RUTH_W = Object.assign({}, RUTH, { jacke: '#7a2e2e', hut: '#3a3a5a' });
  const PAAR = [{ jacke: '#2a4a6a', hose: '#3a3a3a', haar: '#8a8a88', haut: HAUT[0], hut: '#b83a3a', bart: '#9a9a96', rucksack: '#8a4a2a' }, { jacke: '#c8a040', hose: '#4a4438', haar: '#5a3a22', haut: HAUT[3], hut: '#2a6a5a', lang: 1, frisur: 'lang', rucksack: '#3a5a4a' }];
  /* Atem: bei Frost alle paar Sekunden eine kleine Wolke vor dem Mund (mx, hm: Mund vor und ueber dem Fusspunkt) */
  const atem = (X, h, Z, flip, mx, hm, seed) => {
    const E = C.E, tp = E.w ? E.w.temp : 5;
    if (tp > -1 || E.rain > .2) return;
    const P = 3.3 + H(seed, 5, 300) * 1.3, ph = (C.T + H(seed, 6, 300) * 9) % P, a = ph / 1.6;
    if (a >= 1) return;
    const dx = flip ? -1 : 1, wx = (E.windD ? E.windD[0] : 0) * (.1 + E.wind) * .6 * a;
    put('hauch', Math.min(3, Math.floor(a * 4)), {}, X + dx * (mx + .08 + .2 * a) + wx, h + hm + .02 + .1 * a, Z - .03,
      { alpha: (1 - a * a) * (.3 + .35 * smooth(-1, -10, tp)), keinSpiegel: true, ny: .6 });
  };
  const samen = p => { let s = 7; for (const c of (p.jacke || '') + (p.hose || '')) s = (s * 31 + c.charCodeAt(0)) | 0; return s; };
  /* Kleidung nach dem Wetter des Tages (zieht man einmal an, wechselt nicht mitten im Spaziergang): Morgen unter 5 Grad
     Schal und Handschuhe, unter 0 Grad Strickmuetze (wer einen Hut traegt, bekommt sie in Hutfarbe); Nachmittag ueber
     19 Grad T-Shirt, ueber 22 Grad bei zwei von drei Leuten auch kurze Hosen */
  const SCHAL = ['#c83a3a', '#e0b030', '#2e6a9a', '#3a7a4a', '#ece6da', '#8a3a6a'], MUETZE = ['#b8322e', '#2e4a7a', '#3a6a4a', '#d8a030', '#6a3a5a'];
  const HANDS = ['#3a3430', '#5a3a2a', '#2a2a3a', '#7a2a2a'], BOMMEL = ['#f0ece4', '#e8c040', '#c83a3a', null];
  const warm = p => {
    if (p.bade || p.arm) return p;
    const t = wetterUm(C.d, 8).temp, s = samen(p) >>> 0;
    if (t >= 5) {
      const t14 = wetterUm(C.d, 14).temp; if (t14 <= 19) return p;
      return Object.assign({}, p, { kurzarm: 1, kurz: t14 > 22 && (s >>> 3) % 3 !== 0 ? 1 : 0 });
    }
    const q = Object.assign({}, p, { schal: p.schal || SCHAL[s % 6], hand: p.hand || HANDS[(s >>> 4) % 4] });
    if (t < 0) { q.muetze = p.muetze || p.hut || MUETZE[(s >>> 8) % 5]; q.hut = null; q.bommel = p.bommel !== undefined ? p.bommel : BOMMEL[(s >>> 12) % 4]; }
    return q;
  };
  const heiss = () => (C.E.w ? C.E.w.temp : 10) > 21;                   // Hunde hecheln an heissen Nachmittagen
  const mensch = (p, pose, fr, X, Z, flip, h) => {
    p = warm(p);
    const y = h === undefined ? land(X, Z) : h, s = put('mensch', fr, Object.assign({ pose }, p), X, y, Z, { flip, ny: .2 }), g = p.gr || 1;
    if (s) { const [mx, hm] = pose === 'sitz' ? [.13, 1.12] : pose === 'hock' ? [.29, 1.02] : [.12, 1.55]; atem(X, y, Z, flip, mx * g, hm * g, samen(p)); }
    return s;
  };
  /* Gehen entlang eines Weges [[X, Z], ...]; liefert Lage und Richtung nach s Metern */
  const wegLaenge = w => { let s = 0; for (let i = 1; i < w.length; i++) s += Math.hypot(w[i][0] - w[i - 1][0], w[i][1] - w[i - 1][1]); return s; };
  const aufWeg = (w, s) => {
    for (let i = 1; i < w.length; i++) { const a = w[i - 1], b = w[i], d = Math.hypot(b[0] - a[0], b[1] - a[1]); if (s <= d || i === w.length - 1) { const t = clamp(s / d, 0, 1); return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, b[0] - a[0]]; } s -= d; }
    return [w[0][0], w[0][1], 1];
  };

  /* Zwischen festen Plaetzen hin und her: alle P Sekunden ein neuer Platz [X, Z, pose, flip] */
  const streune = (seed, orte, T, P, sp) => {
    const k = Math.floor(T / P), t = T - k * P;
    const a = orte[Math.floor(H(k - 1, seed, 9) * orte.length)], b = orte[Math.floor(H(k, seed, 9) * orte.length)];
    const dau = Math.hypot(b[0] - a[0], b[1] - a[1]) / sp;
    if (t < dau) { const f = t / dau; return { X: mix(a[0], b[0], f), Z: mix(a[1], b[1], f), geh: true, fl: b[0] < a[0], ort: b }; }
    return { X: b[0], Z: b[1], geh: false, fl: b[3], ort: b };
  };
  /* Angeln: Wurf alle 16 s, Schnur bis zum Koeder, Ring wo er einschlaegt; dir +1 = nach rechts */
  const angeln = (p, X, Z, hh, dir, t) => {
    const tc = ((t % 16) + 16) % 16, fr = tc < 3.6 ? Math.floor(tc / 3.6 * 6) : 6 + Math.floor((tc - 3.6) / 12.4 * 17);
    const w = (fr % 24) / 24, ww = w < .15 ? -1.2 + w * 6 : w < .25 ? .6 - (w - .15) * 8 : .55;
    const tx = X + dir * (.32 + 2.2 * Math.cos(ww)), th = hh + 1.15 + 2.2 * Math.sin(ww);
    if (fr >= 6) { const ex = X + dir * 9; put('schnurL', 0, { dx: ex - tx, dy: -th }, tx, th, Z, { keinSpiegel: true, vk: (ex - tx).toFixed(1) + ',' + th.toFixed(1) }); ring(ex, Z, tc - 3.4, .3); }
    mensch(p, 'angel', fr, X, Z, dir < 0, hh);
  };

  /* ---------- Orte ---------- */
  const HUETTE = [81.4, 82.2], KAMIN = [84.3, 5.9, 85.4], TUER = [84.2, 82.5];   // gleiche Lage wie die 3D-Huette in js/welt3d.js
  const STEG = [[84.2, 82.6], [84.35, 80.6], [84.5, 79.3], [80, 79.6], [76, 80.4], [71, 79.8], [67.2, 79.3], [56.2, 79.3]];   // ueber Veranda und Stufen
  const FEUER = [-46.2, 55.2], TISCH = [-48.45, 51.3], CAMPER = [-68.3, 67], ZELT1 = [-49, 57], ZELT2 = [-58.6, 61];
  const PFAD = [[-49.5, 50.5], [-48.6, 52], [-49.3, 56], [-54, 60], [-62.7, 64], [-72, 68]];
  const MORTE = [[-48.55, 51.7, 'sitz', false], [-45.6, 53.6, 'sitz', false], [-66.6, 65.2, 'steh', false], [-51.5, 57.4, 'hock', true]];
  const KORTE = [[-43.9, 54.6, 'hock', false], [-44.8, 52.2, 'hock', true], [-50.2, 55.8, 'sitz', false], [-47, 50.2, 'steh', true]];
  const QUELLE = [26, 52], AST = [0.26 * 34, 2.62, 34], ZWEIG = [0.26 * 34 + .62, 1.62, 34], TURM = [470];

  /* ---------- Lichter in Huette, Camper, Zelten, Turm ---------- */
  const lichter = () => {
    const { E, d, h, so, camp } = C, dk = smooth(.12, .55, E.dark);
    const auf = 5.5 + H(d, 1, 3) * .6, bett = 22.1 + H(d, 2, 3) * 1.5;
    const g = land(HUETTE[0], HUETTE[1]), fy = KS.W3 && KS.W3.orte && KS.W3.orte.fensterY ? KS.W3.orte.fensterY : g + 1.6;
    const a0 = (h > auf && h < so.auf + .7) || (h > so.unter - .9 && h < bett), a1 = h > so.unter - .2 && h < bett - .4 - H(d, 4, 3) * .8;
    F.licht[0] = a0 ? dk : 0; F.licht[1] = a1 ? dk : 0;
    if (a0 && dk > .05) glut(79.0, fy, 82.1, .9, .12 * dk, [1, .62, .28], 1.3);
    if (a1 && dk > .05) glut(82.4, fy, 82.1, .9, .12 * dk, [1, .62, .28], 1.3);
    if (a0) punkt(79.0, fy - .9, 80.4, .4 * dk, [1.2, .78, .4], 4.5);                         // Fensterschein vor der Huette
    if (a1) punkt(82.4, fy - .9, 80.4, .4 * dk, [1.2, .78, .4], 4.5);
    // Laterne an der Tuer (7), Lichterkette unter dem Verandagiebel (10), Leselicht in der Gaube (12)
    const lat = (h > auf - .2 && h < so.auf + .4) || (h > so.unter - .5 && h < bett + .25);
    F.licht[7] = lat ? dk : 0;
    const kette = (zwischen(C.doy, 140, 285) && H(d, 14, 3) < .8 && E.rain < .4) || C.doy >= 332 || C.doy <= 6;
    const ka = kette && h > so.unter - .25 && h < 22.7 + H(d, 15, 3) * .9 ? smooth(.04, .35, E.dark) : 0;
    F.licht[10] = ka;
    const lese = h > bett - 1.4 - H(d, 16, 3) * .8 && h < bett + .3 && H(d, 17, 3) < .75;
    F.licht[12] = lese ? dk : 0;
    if (lat && dk > .05) { punkt(83.4, fy + .1, 81.6, .26 * dk, [1.25, .82, .42], 3.2); glut(83.43, fy + .17, 82.0, .22, .2 * dk, [1, .7, .35], 1); }
    if (ka > .02) { punkt(82.8, fy + .45, 79.9, .3 * ka, [1.15, .86, .6], 5); glut(82.8, fy + .4, 80.0, 2.6, .05 * ka, [1, .72, .45], .5); }
    if (lese && dk > .05) glut(78.97, fy + 2.4, 82.6, .5, .07 * dk, [1, .66, .32], 1.2);
    // Steglaternen (13): abends bis gegen Mitternacht, frueh bis Sonnenaufgang
    const sl = (h > so.unter - .35 && h < 23 + H(d, 18, 3) * .8) || (h > auf - .1 && h < so.auf + .2);
    F.licht[13] = sl ? dk : 0;
    const SL = KS.W3 && KS.W3.orte && KS.W3.orte.stegLaterne, WL = KS.W3 && KS.W3.orte && KS.W3.orte.wegLichter;
    if (sl && dk > .05 && WL && R.side === 'R') for (const [X, y, Z, g] of WL) { glut(X, y, Z, .22, .26 * dk, [1, .74, .4], 1); glut(X, y - .1, Z, .9, .05 * dk, [1, .68, .34], .45); }
    const BL = KS.W3 && KS.W3.orte && KS.W3.orte.baerLaterne;   // Laterne in der Tatze des Holzbaeren, mit Spiegelbild
    if (sl && dk > .05 && BL) { glut(BL[0], BL[1], BL[2], .2, .24 * dk, [1, .74, .4], 1); glut(BL[0], BL[1] - .05, BL[2], .75, .055 * dk, [1, .68, .34], .6); glut(BL[0], -BL[1] + .05, BL[2], .26, (.12 + .03 * Math.sin(C.T * 1.7 + 4)) * dk, [1, .74, .4], .28); }
    // Baumhaus (14): an trockenen Sommerabenden, bis die Kinder gegen zehn hineingerufen werden; um Weihnachten mit Lichterkette
    const BH = KS.W3 && KS.W3.orte && KS.W3.orte.baumhaus;
    const bhS = zwischen(C.doy, 150, 262) && H(d, 62, 3) < .72 && E.rain < .4 && h > so.unter - .45 && h < 21.9 + H(d, 63, 3) * .9;
    const bhW = (C.doy >= 335 || C.doy <= 5) && h > so.unter - .3 && h < 22.4;
    const bh = bhS || bhW ? smooth(.04, .35, E.dark) : 0;
    F.licht[14] = bh;
    if (bh > .02 && BH) { glut(...BH.fenster, .35, .12 * bh, [1, .66, .3], 1); glut(...BH.luke, .2, .1 * bh, [1, .7, .35], 1); glut(...BH.kette, 1.9, .045 * bh, [1, .74, .5], .5); punkt(BH.boden[0], BH.boden[1] + .6, BH.boden[2] - .8, .18 * bh, [1.2, .82, .5], 3.2); }
    if (sl && dk > .05 && SL) { punkt(SL[1][0], SL[1][1], SL[1][2], .32 * dk, [1.2, .82, .45], 3.6); for (const [k, q] of SL.entries()) { glut(q[0], q[1] + .12, q[2], .2, .22 * dk, [1, .72, .38], 1); glut(q[0], q[1] + .1, q[2], .7, .06 * dk, [1, .66, .32], 1); glut(q[0], -q[1] + .05, q[2], .3, (.15 + .04 * Math.sin(C.T * 2.1 + k * 2)) * dk, [1, .74, .4], .28); } }
    if (camp) {
      const cv = zwischen(h, 19.8, 23.1 + H(d, 5, 3) * .5) ? dk : 0; F.licht[2] = cv;
      if (cv > .05) glut(CAMPER[0], land(...CAMPER) + 1.7, CAMPER[1], .9, .1 * cv, [1, .7, .35], 1.3);
      punkt(CAMPER[0] + .4, land(...CAMPER) + 1.3, CAMPER[1] - 1.4, .1 * cv, [1.2, .8, .42], 4);
      const z = zwischen(h, 21.9 + H(d, 6, 3) * .4, 23.2 + H(d, 7, 3) * .6) ? dk : 0, z2 = zwischen(h, 22.3, 22.9 + H(d, 8, 3)) ? dk : 0;
      F.licht[8] = z; F.licht[9] = z2;
      if (z > .05) glut(ZELT1[0], land(...ZELT1) + .6, ZELT1[1], 1.4, .16 * z, [1, .55, .2], 1);
      if (z2 > .05) glut(ZELT2[0], land(...ZELT2) + .6, ZELT2[1], 1.3, .12 * z2, [.7, .9, .4], 1);
      punkt(ZELT1[0], land(...ZELT1) + .5, ZELT1[1] - .9, .08 * z, [1.2, .66, .26], 3);          // Laterne im Zelt scheint durch die Plane
      punkt(ZELT2[0], land(...ZELT2) + .5, ZELT2[1] - .9, .06 * z2, [.8, 1, .5], 3);
      put('zelt', 0, { w: 2.6, hz: 1.45, c: '#d9803a', l: Math.round(z * 4) }, ZELT1[0], land(...ZELT1), ZELT1[1], { ny: .45 });
      put('zelt', 0, { w: 2.5, hz: 1.3, c: '#3f8aa0', t: '#152c34', dome: 1, l: Math.round(z2 * 4) }, ZELT2[0], land(...ZELT2), ZELT2[1], { ny: .45 });
      // Lichterkette ueber dem Tisch und Laterne (Slot 11): ab der Daemmerung, bis die Camper schlafen gehen
      const kl = zwischen(h, so.unter - .3, 23.2 + H(d, 19, 3) * .6) && E.rain < .4 ? smooth(.04, .35, E.dark) : 0;
      F.licht[11] = kl;
      if (kl > .02) { const gT = land(...TISCH); punkt(TISCH[0] + .35, gT + 1.1, TISCH[1], .3 * kl, [1.2, .86, .55], 4.2); glut(-49.3, gT + 2.25, 51.2, 3.4, .045 * kl, [1, .74, .5], .45); glut(TISCH[0] + .35, gT + .95, TISCH[1], .25, .2 * kl, [1, .75, .4], 1); }
    }
    const turm = zwischen(C.doy, 165, 280) && H(d, 9, 3) < .75 && (h > so.unter + .3 && h < 23.6 + H(d, 10, 3) * .3);
    F.licht[3] = turm ? dk : 0;
    if (turm && R.side === 'L') { const x = (TURM[0] - R.u0) * R.k, y = 89.5 * R.k; F.glut.push([x, y, 2.5, .25 * dk, 1, .65, .3, 1]); }
  };

  /* ---------- Rauch: Kamin und Lagerfeuer ---------- */
  const rauch = (X, h, Z, seed, dichte, dunkel) => {
    const { T, E } = C, P = 1.0, n = 15;
    const k0 = Math.floor(T / P), wx = E.windD[0] * (.25 + E.wind * 1.6), wz = E.windD[1] * (.2 + E.wind * 1.2);
    for (let i = 0; i < n; i++) {
      const k = k0 - i, age = T - k * P, f = age / (P * n);
      const dr = (H(k, seed, 1) - .5) * .4;
      const x = X + wx * age + dr * age * .3, hh = h + .55 * age * (1 - f * .35) + H(k, seed, 2) * .2, z = Z + wz * age * .5;
      const a = dichte * (1 - f) * Math.min(1, age * 1.5);
      if (a < .02) continue;
      put('rauch', 0, { c: dunkel ? '#8e9296' : '#b8bcc0' }, x, hh, z, { gross: .5 + age * .11, alpha: a * .75, keinSpiegel: true, ny: .5, flip: H(k, seed, 3) < .5 });
    }
  };
  const kamin = () => {
    const { E, h, so, d } = C, temp = E.w.temp;
    const an = temp < 11 || (temp < 17 && (h < so.auf + 1.5 || h > so.unter - 1)) || (H(d, 12, 3) < .3 && h > 17);
    const K = KS.W3 && KS.W3.ready && KS.W3.orte.kaminFertig ? KS.W3.orte.kamin : [KAMIN[0], land(HUETTE[0], HUETTE[1]) + KAMIN[1], KAMIN[2]];
    if (an && !(h > 0.8 && h < 4.5 && temp > 2)) rauch(K[0], K[1], K[2], 3, .5 * (temp < 2 ? 1 : .75), false);
  };

  /* ---------- Fasssauna am linken Ufer (Licht 15): an vielen kalten Abenden geheizt, seltener im Sommer; Rauch ab gut
     einer Stunde vorher, dann gluehen Glastuer, Rundfenster und Laterne bis gegen zehn ---------- */
  const sauna = () => {
    const SA = KS.W3 && KS.W3.orte && KS.W3.orte.sauna; if (!SA) return;
    const { E, d, h, so, doy } = C, dk = smooth(.12, .55, E.dark);
    const kalt = doy >= 288 || doy <= 105, ja = H(d, 72, 3) < (kalt ? .55 : .18) && E.rain < .5;
    const s0 = Math.min(so.unter + .3, 18.6) + H(d, 73, 3) * .6, s1 = 21.2 + H(d, 74, 3) * 1.1;
    const an = ja && h > s0 && h < s1, heiz = ja && h > s0 - 1.4 && h < s1 - .4;
    F.licht[15] = an ? Math.max(dk, .15) : 0;
    if (heiz) rauch(...SA.kamin, 5, heiz && !an ? .55 : .35, false);
    if (an && dk > .05) {
      glut(...SA.tuer, .55, .16 * dk, [1, .55, .22], 1); glut(...SA.laterne, .2, .2 * dk, [1, .72, .36], 1); glut(...SA.fenster, .3, .08 * dk, [1, .55, .22], 1);
      glut(SA.tuer[0], -SA.tuer[1] + .1, SA.tuer[2], .4, .1 * dk, [1, .6, .3], .3); punkt(SA.deck[0], SA.deck[1] + .7, SA.deck[2], .6 * dk, [1.25, .72, .36], 3.0);
    }
    if (!an || h < s0 + .25 || h > s1 - .15 || !SA.aussen) return;
    // Zwei Saunagaeste kommen nach jedem Gang zum Abkuehlen heraus: ueber die Badeleiter in den See, eine kleine Runde, wieder
    // hinauf; ist der See zugefroren (oder will einer nicht), bleiben sie dampfend am Gelaender oder auf der Bank
    const tp = E.w ? E.w.temp : 5, yb = SA.yb, eis = eisAn(SA.bad[0], SA.bad[2], .5), Pz = 33;
    const fl = (a, b) => b[0] < a[0];
    const dampf = (X, y, Z, k) => { if (tp > 12) return;                // heisse Haut in kalter Luft: Dampf steigt von Schultern und Kopf
      for (let j = 0; j < 3; j++) { const ph = ((C.T * .9 + j / 3 + k * .37) % 1); put('hauch', Math.min(3, Math.floor(ph * 4)), {}, X + (j - 1) * .12 + .1 * ph, y + 1.25 + .7 * ph, Z - .04, { alpha: (1 - ph) * (.25 + .3 * smooth(12, -5, tp)), keinSpiegel: true, ny: .6 }); } };
    SAUNI.forEach((p, i) => {
      const tt = C.T - i * 14.5, n = Math.floor(tt / Pz), z = tt - n * Pz, art = H(d * 31 + n, 80 + i, 3), bade = !eis && art < .62 && tp > -12;
      if (z < 19) return;                                                 // drinnen
      const u = z - 19, wg = (a, b, f) => mensch(p, 'geh', Math.floor(C.T * 8) % 8, mix(a[0], b[0], f), mix(a[2], b[2], f), fl(a, b), yb);
      if (u < 1.4) return wg(SA.aussen, SA.ende, u / 1.4);
      if (u > 12.6) return u < 14 ? wg(SA.ende, SA.aussen, (u - 12.6) / 1.4) : undefined;
      if (!bade) {
        if (art > .85) { if (u < 2.2) return wg(SA.ende, SA.bank, (u - 1.4) / .8); if (u > 11.8) return wg(SA.bank, SA.ende, (u - 11.8) / .8);
          dampf(SA.bank[0], yb - .3, SA.bank[2], i); return mensch(p, 'sitz', 0, SA.bank[0], SA.bank[2], true, yb - .06); }
        dampf(SA.ende[0], yb, SA.ende[2], i); return mensch(p, 'steh', 0, SA.ende[0], SA.ende[2], false, yb);
      }
      const L = SA.leiter, B = SA.bad;
      if (u < 2.0) return mensch(p, 'steh', 0, L[0], L[2], false, yb);
      if (u < 3.2) return put('mensch', 0, Object.assign({ pose: 'steh' }, p), L[0], mix(yb, -1.05, (u - 2) / 1.2), L[2], { flip: true, ny: .2, cut: wl(L[2]) });
      if (u < 3.5) { ring(L[0], L[2], (u - 3.2) * 2, .6); return put('mensch', 0, Object.assign({ pose: 'steh' }, p), L[0], -1.05, L[2], { flip: true, ny: .2, cut: wl(L[2]) }); }
      if (u < 9.0) { const f = (u - 3.5) / 5.5, a = Math.sin(f * Math.PI), X = mix(L[0], B[0], a) + .4 * Math.sin(f * 6.3), Z = mix(L[2], B[2], a);
        ring(X, Z, (u * 1.4) % 2.6, .35);
        return imWasser(X, -.02 + .02 * Math.sin(C.T * 3 + i), Z, 'mensch', Math.floor(C.T * 7) % 8, Object.assign({ pose: 'schwimm' }, p), { flip: f > .5, ny: .2 }); }
      if (u < 10.4) return put('mensch', 0, Object.assign({ pose: 'steh' }, p), L[0], mix(-1.05, yb, (u - 9) / 1.4), L[2], { flip: false, ny: .2, cut: wl(L[2]) });
      dampf(L[0], yb, L[2], i); return mensch(p, 'steh', 0, L[0], L[2], true, yb);
    });
  };
  const SAUNI = [{ jacke: HAUT[1], arm: HAUT[1], hose: '#ece8e0', haut: HAUT[1], haar: '#4a3428', gr: 1, bade: 1 },
                 { jacke: '#2a6a8a', arm: HAUT[3], hose: '#2a6a8a', haut: HAUT[3], haar: '#a8582e', gr: .95, bade: 1, lang: 1, frisur: 'dutt' }];

  /* ---------- Haeuser am fernen Ufer (Bake: FERNHAUS): Fenster am Abend, Kaminrauch an kalten Tagen ---------- */
  const FERNHAUS = [[536, 4, 0], [752, 5, 1], [1006, 6, 0]];   // u im Panorama, Lichtnummer, ganzjaehrig bewohnt
  const fernRauch = (X, h, Z, seed, dichte) => {
    const { T, E } = C, P = 1.5, n = 27;
    const k0 = Math.floor(T / P), wx = E.windD[0] * (.35 + E.wind * 2.2), wz = E.windD[1] * (.3 + E.wind * 1.5);
    for (let i = 0; i < n; i++) {
      const k = k0 - i, age = T - k * P, f = age / (P * n);
      const x = X + wx * age + (H(k, seed, 1) - .5) * age * .35, hh = h + 1.1 * age * (1 - f * .45) + H(k, seed, 2) * .5, z = Z - 2 + wz * age * .4;
      const a = dichte * (1 - f * f) * Math.min(1, age * .8);
      if (a < .02) continue;
      put('rauch', 0, { c: '#d0d4d8' }, x, hh, z, { gross: 1.3 + age * .12, alpha: Math.min(.9, a * 1.5), keinSpiegel: true, ny: .5, flip: H(k, seed, 3) < .5 });
    }
  };
  const fernufer = () => {
    const { E, h, so, d, doy } = C, dk = smooth(.12, .55, E.dark), temp = E.w.temp, sommer = zwischen(doy, 150, 262);
    FERNHAUS.forEach(([u, li, ganz], i) => {
      const xs = (u - R.u0) * R.k, X = (xs - R.CX) / R.F * 600;
      const da = ganz || (sommer ? H(d, 30 + i, 3) < .8 : H(d, 30 + i, 3) < .22);
      if (!da) return;
      const ins = 21.4 + H(d, 33 + i, 3) * 2.4, frueh = 5.8 + H(d, 36 + i, 3) * .9;
      const an = (h > so.unter - .6 && h < ins) || (h > frueh && h < so.auf + .3);
      F.licht[li] = an ? dk : 0;
      if (xs < -40 || xs > R.W + 40) return;
      if (an && dk > .05) {                                                    // Schein und Lichtbahn im Wasser (nachrangig: kommen zuletzt in die Liste)
        const q = (X0, h, rm, st, ys) => { const x = R.CX + R.F * X0 / 600, y = R.YH + R.F * (R.C.EH - h) / 600; F.glutFern.push([x, y, Math.max(1.5, rm * R.F / 600), st, 1, .66, .32, ys]); };
        q(X - .9, 2.1, 1.2, .07 * dk, 1);
        if (!(C.eisR > 0 && eisAn(X, 590, 0))) q(X - .9, -2.4, .9, .04 * dk * (1 - E.rain * .6), .5 - E.wind * .3);
      }
      const heizt = temp < 6 || (temp < 13 && (h < so.auf + 2 || h > so.unter - 1.5));
      if (heizt && h > frueh - .3 && h < ins + .5 && E.rain < .5) fernRauch(X + 1.65, 6.3, 600, 40 + i, .6 * (temp < 2 ? 1 : .75));
    });
  };

  /* ---------- Zeltplatz ---------- */
  const zeltplatz = () => {
    const { T, E, d, h, camp } = C;
    if (!camp) return;
    const fr8 = Math.floor(T * 7) % 8, regen = E.rain > .25;
    const gF = land(...FEUER);
    // Fruehstueck
    if (zwischen(h, 6.9 + H(d, 20, 3) * .4, 8.6)) {
      mensch(MUTTER, 'sitz', Math.floor(T * 2) % 16, TISCH[0] - .1, TISCH[1] + .4, false);
      if (zwischen(h, 7.4, 8.6)) mensch(VATER, 'sitz', Math.floor(T * 2 + 5) % 16, TISCH[0] + .8, TISCH[1] + .5, true);
      put('hund', 0, { pose: 'sitz', rasse: 'collie', hechel: heiss() }, TISCH[0] + 3.25, land(TISCH[0] + 3.25, TISCH[1] - .7), TISCH[1] - .7, { flip: true });
    }
    // Steine springen lassen
    if (zwischen(h, 8.7, 9.9) && !regen && E.wind < .6) steine();
    // Spaziergang mit Hund auf dem Pfad
    if (zwischen(h, 10.2, 11.6)) {
      const t0 = Tum(d, 10.2), Lw = wegLaenge(PFAD), sp = .9, dauer = Lw / sp;
      const t = T - t0, hin = t < dauer, s = hin ? t * sp : Math.max(0, Lw - (t - dauer - 120) * sp);
      if (hin || t > dauer + 120) {
        const [X, Z, dx] = aufWeg(PFAD, s), rueck = !hin, fl = rueck ? dx > 0 : dx < 0;
        mensch(VATER, 'geh', fr8, X, Z, fl);
        const [X2, Z2] = aufWeg(PFAD, Math.max(0, s + (rueck ? -1.8 : 1.6)));
        put('hund', Math.floor(T * 9) % 8, { pose: 'lauf', rasse: 'collie' }, X2, land(X2, Z2 - .4), Z2 - .4, { flip: fl });
      }
    }
    // Tagsueber gehen alle drei ihren Dingen nach
    const badet = zwischen(h, 13.5, 15.5) && E.w.temp > 19 && !regen && H(d, 21, 3) < .7;
    if (badet) baden();
    if (!regen && zwischen(h, 11.7, 19.2)) {
      const m = streune(1, MORTE, T, 95, .8);
      mensch(MUTTER, m.geh ? 'geh' : m.ort[2], m.geh ? fr8 : Math.floor(T * 1.5) % 16, m.X, m.Z, m.fl);
      if (!badet && h < 18.6) { const k = streune(2, KORTE, T, 55, 1.3); mensch(KIND, k.geh ? 'geh' : k.ort[2], k.geh ? Math.floor(T * 9) % 8 : Math.floor(T * 2) % 16, k.X, k.Z, k.fl); }
      if (zwischen(h, 15.3 + H(d, 25, 3) * .5, 18.8)) angeln(VATER, -43.3, 55.6, land(-43.3, 55.6), 1, T - Tum(d, 15.3));
      else if (h < 15.3) mensch(VATER, 'sitz', Math.floor(T * 1.2) % 16, TISCH[0] + .8, TISCH[1] + .5, true);
    }
    // Lagerfeuer
    const feuerAn = zwischen(h, 19.4 + H(d, 22, 3) * .5, 23.3 + H(d, 23, 3) * .5) && !regen;
    if (feuerAn) {
      const fr = Math.floor(T * 9) % 16, fl = .8 + .2 * Math.sin(T * 11) * Math.sin(T * 7.3);
      put('feuer', fr, {}, FEUER[0], gF + .02, FEUER[1], { em: 1.2, ny: .2 });
      glut(FEUER[0], gF + .5, FEUER[1], 2.4, .5 * fl * (.25 + .75 * smooth(.05, .5, E.dark)), [1, .5, .16], 1);
      const fz = .9 + .1 * Math.sin(T * 17.3 + Math.sin(T * 5.1) * 2);                         // Flackern
      punkt(FEUER[0], gF + .45, FEUER[1], 1.5 * fl * fz * smooth(.03, .5, E.dark), [1.5, .7, .26], 11);
      rauch(FEUER[0], gF + 1.0, FEUER[1], 7, .4, true);
      const sp = Math.floor(T * 1.3);
      mensch(VATER, 'sitz', sp % 16, FEUER[0] - 1.5, FEUER[1] + .7, false);
      mensch(MUTTER, 'sitz', (sp + 7) % 16, FEUER[0] + 1.5, FEUER[1] + .5, true);
      if (h < 21.6) mensch(KIND, 'sitz', (sp + 3) % 16, FEUER[0] - .3, FEUER[1] - 1.2, H(d, 24, 3) < .5);
      put('hund', Math.floor(T * 2) % 8, { pose: 'lieg', wedel: 0, rasse: 'collie' }, FEUER[0] + 2.3, land(FEUER[0] + 2.3, FEUER[1] + 1.6), FEUER[1] + 1.6, { flip: true });
    }
  };
  /* Das Kind wirft flache Steine: jeder Wurf ein paar Spruenge mit Ringen */
  const steine = () => {
    const { T } = C, P = 13, k = Math.floor(T / P), t = T - k * P;
    const KX = -44.4, KZ = 54.6, g = land(KX, KZ);
    const werfen = t < 1.4;
    mensch(KIND, werfen ? 'wurf' : (t > 6 && t < 11 ? 'hock' : 'steh'), werfen ? Math.min(11, Math.floor(t / 1.4 * 12)) : 0, KX, KZ, false, g);
    const n = 2 + Math.floor(H(k, 31, 3) * 5);
    let x = KX + .5, tt = .55, dist = 3.2 + H(k, 32, 3), dur = .42;
    const z = i => KZ + .6 + i * .5;
    if (t < tt) return;
    for (let i = 0; i <= n; i++) {
      const t1 = tt + dur;
      if (t < t1) { const f = (t - tt) / dur, hh = (i === 0 ? 1.1 * (1 - f) : 0) + 4 * f * (1 - f) * (i === 0 ? .9 : .5 * Math.pow(.72, i)); put('stein', 0, {}, x + dist * f, hh + .02, z(i), { keinSpiegel: true }); }
      x += dist; if (i > 0 || true) ring(x, z(i), t - t1, i === n ? .9 : .55);
      tt = t1; dist *= .7; dur *= .78;
    }
  };
  const baden = () => {
    const { T } = C, BX = -41.5 + 3 * Math.sin(T / 23), BZ = 47.5 + 1.5 * Math.sin(T / 31);
    const fr = Math.floor(T * 4) % 8;
    put('kopf', 0, { haar: KIND.haar }, BX, -.06, BZ, { cut: wl(BZ) });
    ring(BX, BZ, (T % 2.3), .25);
    // unter Wasser: Koerper schraeg im Wasser
    put('mensch', fr, Object.assign({ pose: 'geh' }, KIND, { jacke: '#c83a5a', hose: '#d8a07c' }), BX - .2, -1.15, BZ, { mode: 1, flip: Math.cos(T / 23) < 0, ny: .3 });
  };

  /* ---------- Huette: Ruth angelt am Steg ---------- */
  /* wann heute jemand auf dem Steg ist: [nr, von, bis] */
  const stegTermine = (d, so, doy, temp) => {
    const saison = zwischen(doy, 115, 295), mittag = zwischen(doy, 150, 255) && temp > 16, winter = !zwischen(doy, 105, 300), r = [];
    for (const [nr, a, b] of [[0, so.auf + .15, so.auf + 1.7], [2, 11.3 + H(d, 45, 3) * .8, 14.4 + H(d, 46, 3) * 1.2], [3, 11.4 + H(d, 47, 3) * .8, 13.6 + H(d, 47, 3) * .8], [1, so.unter - 1.7, so.unter - .1]]) {
      if (nr === 2 ? !mittag : nr === 3 ? !winter : !saison) continue;
      if (H(d, 40 + nr, 3) > (nr >= 2 ? .55 : .45) || !fein(wetterUm(d, a))) continue;
      r.push([nr, a, b]);
    }
    return r;
  };
  const steg = () => {
    const { T, d, h, so, doy, E } = C;
    const R0 = E.w.temp < 7 ? RUTH_W : RUTH;
    for (const [nr, a, b] of stegTermine(d, so, doy, E.w.temp)) {
      if (!zwischen(h, a, b)) continue;
      const t0 = Tum(d, a), t1 = Tum(d, b), Lw = wegLaenge(STEG), sp = 1.05, dau = Lw / sp, t = T - t0;
      let X, Z, fl;
      if (t < dau) { [X, Z] = aufWeg(STEG, t * sp); fl = true; }
      else if (T > t1 - dau) { [X, Z] = aufWeg(STEG, Math.max(0, (t1 - T) * sp)); fl = false; }
      else if (nr === 2) { mensch(R0, 'sitz', Math.floor(T * .8) % 16, 55.4, 79.3, true, .38); continue; }
      else if (nr === 3) { mensch(R0, 'steh', Math.floor(T * 1.1) % 32, 56.0, 79.3, true, .86); continue; }
      else { angeln(R0, STEG[STEG.length - 1][0], STEG[STEG.length - 1][1], .86, -1, t - dau); continue; }
      mensch(R0, 'geh', Math.floor(T * 7) % 8, X, Z, fl, X < 67 ? .86 : land(X, Z));
    }
  };
  /* ---------- Holz hacken: an Herbst- und Winternachmittagen kommt Ruth mit der Axt aus der Huette, stellt Rundlinge auf den
     Hackklotz und spaltet sie (1-3 Hiebe, Spaene; beim letzten fliegen zwei Scheite), schichtet je vier gespaltene an den Stapel
     unter dem Vordach und traegt zum Schluss einen Arm voll hinein ---------- */
  const KLOTZ = [76.35, 82.2], HSTAND = [77.3, 81.88], HSTAPEL = [76.2, 83.1];   // Hackklotz wie in js/welt3d.js (x0 - 1.05, cz)
  const HWEG = [[84.2, 82.6], [84.35, 80.6], [84.5, 79.3], [79.6, 79.7], [78.3, 80.9], HSTAND], HHEIM = [HSTAPEL, HSTAND, [78.3, 80.9], [79.6, 79.7], [84.5, 79.3], [84.35, 80.6], [84.2, 82.6]];
  const HOLZ_Q = new URLSearchParams(location.search).get('holz');
  const holz = () => {
    const { T, d, h, so, doy, E } = C;
    let t, dauer;
    if (HOLZ_Q !== null) { t = +HOLZ_Q || 0; dauer = 300; }
    else {
      if (!(doy > 262 || doy < 105) || H(d, 1, 481) > (doy > 320 || doy < 60 ? .6 : .42)) return;
      let a = clamp(13.6 + H(d, 2, 481) * 1.6, so.auf + 3, so.unter - 2.4);
      const b = Math.min(a + 1.7 + H(d, 3, 481) * .8, so.unter - .15);
      for (const [, x, y] of stegTermine(d, so, doy, E.w.temp)) if (x < b + .5 && y > a - .3) a = Math.max(a, y + .4);   // erst nach dem Steg
      if (b - a < 1 || !zwischen(h, a - .1, b + .4) || E.rain > .3 || !fein(wetterUm(d, a))) return;
      t = T - Tum(d, a); dauer = Tum(d, b) - Tum(d, a);
    }
    if (t < 0) return;
    const R0 = E.w.temp < 7 ? RUTH_W : RUTH, fr8 = Math.floor(T * 7) % 8, KX = KLOTZ[0], KZ = KLOTZ[1], kTop = land(KX, KZ) + .5;
    const SW = 2.0, HIT = 11 / 16 * SW, FL = .54, dW = wegLaenge(HWEG), dP = Math.hypot(HSTAPEL[0] - HSTAND[0], HSTAPEL[1] - HSTAND[1]);
    const hiebe = k => 1 + Math.floor(H(k, 11, 481) * 2.6), logDur = k => 1.4 + hiebe(k) * SW + .5;
    const grpDur = g => { let s = 0; for (let i = 0; i < 4; i++) s += logDur(g * 4 + i); return s + 1 + dP + 1.6; };
    const geh = (w, s, trag) => { const [X, Z, dx] = aufWeg(w, s); mensch(trag ? Object.assign({ geh: 1 }, R0) : R0, trag ? 'trag' : 'geh', fr8, X, Z, dx < 0); };
    /* die zwei Scheite eines Rundlings k: fliegen tt Sekunden nach dem Spalten, liegen danach neben dem Klotz */
    const scheite = (k, tt) => {
      for (const s of [-1, 1]) {
        const lx = s * (.42 + H(k, s + 5, 481) * .3), lz = (H(k, s + 7, 481) - .5) * .6, base = H(k, s + 9, 481) < .5 ? 0 : 4;
        if (tt < FL) { const f = tt / FL; put('scheit', (base + Math.floor((FL - tt) * 16) * s) & 7, {}, KX + lx * f, kTop + .2 + 1.4 * tt - 4.9 * tt * tt, KZ - .3 + lz * f, { ny: .3, keinSpiegel: true }); }
        else put('scheit', base, {}, KX + lx, land(KX + lx, KZ - .3 + lz) + .03, KZ - .3 + lz, { ny: .3, keinSpiegel: true });
      }
    };
    const spaene = (k, j, tau) => {
      if (tau < 0 || tau > .42) return;
      for (let i = 0; i < 3; i++) { const vx = (H(k * 7 + j, i, 482) - .5) * 2.4, vy = 1 + H(k * 7 + j, i + 3, 482) * 1.5; put('span', 0, {}, KX + vx * tau, kTop + .36 + vy * tau - 4.9 * tau * tau, KZ - .35, { keinSpiegel: true }); }
    };
    if (t < dW) { geh(HWEG, t); return; }
    /* Arbeit in Vierergruppen; die letzte Gruppe, nach der keine weitere mehr in die Zeit passt, endet am Stapel */
    const tw = t - dW, tEnde = dauer - dW - wegLaenge(HHEIM) - 2;
    let g = 0, t0 = 0;
    for (;;) {
      const gd = grpDur(g), letzte = t0 + gd + dP + grpDur(g + 1) > tEnde;
      if (letzte && tw >= t0 + gd) {                                  // Schluss: Arm voll aufnehmen, hineintragen
        const te = tw - t0 - gd;
        if (te < 1.5) mensch(R0, 'hock', 0, HSTAPEL[0], HSTAPEL[1], false);
        else if (te - 1.5 < wegLaenge(HHEIM)) geh(HHEIM, te - 1.5, true);
        return;
      }
      if (letzte || tw < t0 + gd + dP) break;
      t0 += gd + dP; g++;
    }
    let u = tw - t0, spalt = 0;
    for (let i = 0; i < 4; i++) spalt += logDur(g * 4 + i);
    if (u >= spalt + 1) u -= spalt;                                  // schon beim Aufschichten
    else for (let i = 0; i < 4; i++) {                               // spalten; bis zum Aufsammeln liegen die Scheite neben dem Klotz
      const k = g * 4 + i, n = hiebe(k), ld = logDur(k);
      if (u >= ld) { scheite(k, 9); u -= ld; continue; }
      if (u < 1.4) { mensch(R0, 'hock', 0, HSTAND[0], HSTAND[1], true); if (u > 1.1) put('scheit', 0, { art: 'stamm' }, KX, kTop - .01, KZ - .3, { ny: .3, keinSpiegel: true }); return; }
      const us = u - 1.4, j = Math.min(n - 1, Math.floor(us / SW)), ts = us - j * SW, durch = j === n - 1;
      const fr = u >= 1.4 + n * SW ? 15 : Math.floor(ts / SW * 16);
      mensch(durch ? Object.assign({ durch: 1 }, R0) : R0, 'hack', fr, HSTAND[0], HSTAND[1], true);
      if (!(durch && ts >= HIT)) put('scheit', 0, { art: 'stamm' }, KX, kTop - .01, KZ - .3, { ny: .3, keinSpiegel: true });
      else scheite(k, ts - HIT);
      spaene(k, j, ts - HIT);
      return;
    }
    if (u < 1) { mensch(R0, 'hock', 0, HSTAND[0], HSTAND[1], true); return; }                                             // Scheite aufsammeln
    u -= 1;
    if (u < dP) { geh([HSTAND, HSTAPEL], u, true); return; }
    u -= dP;
    if (u < 1.6) { mensch(R0, 'hock', 0, HSTAPEL[0], HSTAPEL[1], false); return; }                                             // aufschichten
    geh([HSTAPEL, HSTAND], Math.min(u - 1.6, dP));
  };
  /* ---------- Baden am Steg: an heissen Sommernachmittagen kommen zwei Kinder, springen vom Stegende (Arschbombe oder Kerze),
     schwimmen zur Leiter, klettern hinauf und laufen wieder nach vorn; zum Schluss gehen sie tropfnass zurueck ---------- */
  const KINDER = [{ jacke: HAUT[0], arm: HAUT[0], hose: '#2a5ab0', haut: HAUT[0], haar: '#6a4a2a', gr: .74, bade: 1 },
                  { jacke: '#d8304a', arm: HAUT[3], hose: '#d8304a', haut: HAUT[3], haar: '#c8a060', gr: .7, bade: 1 }];
  const BADEN_Q = new URLSearchParams(location.search).get('baden');
  const SEND = [55.7, 79.3], SLEIT = [55.4, 78.45], SPRUNG = [51.3, 77.0], SKEHR = [49.6, 75.4], SANLAUF = 61.2;
  const GROSSE = { jacke: '#1f8a8a', arm: HAUT[1], hose: '#1f8a8a', haut: HAUT[1], haar: '#2a1a12', gr: .9, bade: 1, lang: 1 };
  /* Badefloss (welt3d O.floss = [x, z, Deckhoehe], 0.18 rad gedreht): lokale Lage -> Welt */
  const flossOrt = () => { const FL = KS.W3 && KS.W3.orte && KS.W3.orte.floss; if (!FL) return null; const c = Math.cos(.18), s = Math.sin(.18); return { dy: FL[2], W: (lx, lz) => [FL[0] + lx * c - lz * s, FL[1] + lx * s + lz * c] }; };
  const flossZeit = doy => zwischen(doy, 122, 305);
  const stegBaden = () => {
    const { T, d, doy, E } = C;
    C.badeAn = null;
    let t0, t1;
    if (C.badenTest !== undefined) { t0 = C.badenTest; t1 = t0 + 400; }
    else {
      if (!zwischen(doy, 168, 245) || H(d, 170, 3) > .6 || C.eisR > 0) return;
      const a = 14.4 + H(d, 171, 3) * 1.2, w = wetterUm(d, a);
      if (w.temp < 23 || w.rain > .05 || w.wind > .5) return;
      t0 = Tum(d, a); t1 = Tum(d, a + 2.4 + H(d, 172, 3) * 1.2);
    }
    C.badeAn = [t0, t1 + 80];
    const t = T - t0; if (t < 0 || T > t1 + 80) return;
    const weg = STEG.slice(0, -1).concat([[SANLAUF, 79.3]]), Lw = wegLaenge(weg), ein = Lw / 1.2, P = 23;
    const nZ = Math.max(1, Math.floor((t1 - t0 - ein - 12) / P));
    KINDER.forEach((k, i) => {
      const tau = t - ein - i * 10.5, kfl = H(d, 175 + i, 3) < .5;
      if (t < i * 2.2) return;
      if (tau < 0) {                                                       // kommen ueber den Steg und warten
        const s = Math.min((t - i * 2.2) * 1.2, Lw - i * 1.1), [X, Z] = aufWeg(weg, s);
        return mensch(k, s < Lw - i * 1.1 ? 'geh' : 'steh', Math.floor(T * 8) % 8, X, Z, true, X < 67 ? .86 : land(X, Z));
      }
      if (tau >= nZ * P) {                                                 // nass zurueck zum Ufer
        const s = Lw - (tau - nZ * P) * 1.1; if (s < 0) return;
        const [X, Z] = aufWeg(weg, s); return mensch(k, 'geh', Math.floor(T * 8) % 8, X, Z, false, X < 67 ? .86 : land(X, Z));
      }
      const z = tau % P, n = Math.floor(tau / P), kerze = H(d * 7 + n, 177 + i, 3) < .35;
      if (z < 4.7) { if (n === 0) return mensch(k, 'steh', 0, SANLAUF, 79.3, true, .86); return mensch(k, 'geh', Math.floor(T * 9) % 8, mix(SLEIT[0], SANLAUF, z / 4.7), 79.3, false, .86); }
      if (z < 5.3) return mensch(k, 'steh', 0, SANLAUF, 79.3, true, .86);
      if (z < 7.1) return mensch(k, 'geh', Math.floor(T * 16) % 8, mix(SANLAUF, SEND[0], (z - 5.3) / 1.8), 79.3, true, .86);   // Anlauf
      const tj = z - 7.1;
      if (tj < .95) {                                                      // Flug: Absprung nach vorn, landet gut 4 m weiter im See
        const f = tj / .95, X = mix(SEND[0], SPRUNG[0], f), Z = mix(SEND[1], SPRUNG[1], f), h = .86 + 3.1 * tj - 4.9 * tj * tj;
        return put('mensch', 0, Object.assign({ pose: kerze ? 'kerze' : 'bombe' }, k), X, h - (kerze ? 0 : .15), Z, { flip: true, ny: .2, cut: wl(Z) });
      }
      const tw = tj - .95;
      ring(SPRUNG[0], SPRUNG[1], tw * 1.6, kerze ? .8 : 1.3);
      if (tw < 1.2) return put('spritzer', Math.min(6, Math.floor(tw * 6)), {}, SPRUNG[0], 0, SPRUNG[1] - .1, { em: .3, gross: kerze ? 1.1 : 1.9 });
      const sw = tw - 1.2;
      if (sw < 12) {                                                       // ein Bogen hinaus und zurueck zur Leiter am Stegkopf
        const f = sw / 12, a1 = smooth(0, .45, f), a2 = smooth(.45, 1, f);
        const X = mix(mix(SPRUNG[0], SKEHR[0], a1), SLEIT[0], a2), Z = mix(mix(SPRUNG[1], SKEHR[1], a1), SLEIT[1] - .2, a2);
        ring(X + (f < .45 ? .3 : -.3), Z, (sw * 1.3) % 3, .3);
        return imWasser(X, -.02 + .02 * Math.sin(T * 3 + i), Z, 'mensch', Math.floor(T * 7) % 8, Object.assign({ pose: 'schwimm' }, k), { flip: f < .45, ny: .2 });
      }
      const kl = Math.min((sw - 12) / 1.6, 1);                             // an der Leiter hinauf
      return put('mensch', 0, Object.assign({ pose: 'steh' }, k), SLEIT[0], mix(-1.05, .86, kl), SLEIT[1], { flip: kfl, ny: .2, cut: wl(SLEIT[1]) });
    });
    // Die Grosse: springt vom Stegende, schwimmt zum Badefloss, sitzt auf der Kante, springt seitlich ab, schwimmt ums Floss und klettert
    // wieder hinauf; zum Schluss schwimmt sie zur Stegleiter zurueck und geht mit den anderen
    const FO = flossOrt(); if (!FO || !flossZeit(doy)) return;
    const G = GROSSE, dy = FO.dy, LEI = FO.W(1.62, 0), KANTE = FO.W(-1.15, -.55), SPR2 = FO.W(-4.2, -.9), UM1 = FO.W(-2.2, -2.9), UM2 = FO.W(1.9, -1.9);
    const L2 = wegLaenge(STEG), tA = L2 / 1.1, SP0 = [52.4, 78.5], tg = t - 5;
    if (tg < 0) return;
    const schwimm = (W, f, LL, sw) => { const [X, Z, dx] = aufWeg(W, f * LL); ring(X + (dx < 0 ? .3 : -.3), Z, (sw * 1.3) % 3, .3); imWasser(X, -.02 + .02 * Math.sin(T * 3 + 2), Z, 'mensch', Math.floor(T * 7) % 8, Object.assign({ pose: 'schwimm' }, G), { flip: dx < 0, ny: .2 }); };
    const sprung = (A, B, h0, tj, kerze) => { const f = tj / .95, X = mix(A[0], B[0], f), Z = mix(A[1], B[1], f), h = h0 + 3.1 * tj - 4.9 * tj * tj; put('mensch', 0, Object.assign({ pose: kerze ? 'kerze' : 'bombe' }, G), X, h - (kerze ? 0 : .15), Z, { flip: B[0] < A[0], ny: .2, cut: wl(Z) }); };
    const spritz = (A, tw, gr) => { ring(A[0], A[1], tw * 1.6, gr > 1.5 ? 1.3 : .8); if (tw < 1.2) put('spritzer', Math.min(6, Math.floor(tw * 6)), {}, A[0], 0, A[1] - .1, { em: .3, gross: gr }); };
    const W1 = [SP0, LEI], L1 = wegLaenge(W1), WR = [SPR2, UM1, UM2, LEI], LR = wegLaenge(WR), WH = [SPR2, UM1, UM2, [SLEIT[0], SLEIT[1] - .2]], LH = wegLaenge(WH);
    const tE0 = tA + .5 + .95 + 1.2 + 11 + 1.6 + 2.5, P3 = 52, nE = Math.max(1, Math.floor((t1 - t0 - 20 - tE0) / P3)), tR = tE0 + nE * P3;
    if (tg < tA) { const [X, Z] = aufWeg(STEG, tg * 1.1); return mensch(G, 'geh', Math.floor(T * 8 + 3) % 8, X, Z, true, X < 67 ? .86 : land(X, Z)); }
    let r = tg - tA;
    if (r < .5) return mensch(G, 'steh', 0, STEG[STEG.length - 1][0], 79.3, true, .86);
    if ((r -= .5) < .95) return sprung([56.2, 79.3], SP0, .86, r, true);
    if ((r -= .95) < 1.2) return spritz(SP0, r, 1.1);
    if ((r -= 1.2) < 11) return schwimm(W1, r / 11, L1, r);
    if ((r -= 11) < 1.6) return put('mensch', 0, Object.assign({ pose: 'steh' }, G), LEI[0], mix(-1.05, dy, r / 1.6), LEI[1], { flip: true, ny: .2, cut: wl(LEI[1]) });
    if ((r -= 1.6) < 2.5) return mensch(G, 'geh', Math.floor(T * 8) % 8, mix(LEI[0], KANTE[0], r / 2.5), mix(LEI[1], KANTE[1], r / 2.5), true, dy);
    if (tg < tR) {
      const z = (tg - tE0) % P3, n = Math.floor((tg - tE0) / P3), kerze = H(d * 5 + n, 181, 3) < .5;
      if (z < 31) return mensch(G, 'sitz', Math.floor(T * .7) % 16, KANTE[0], KANTE[1], true, dy - .48);
      if (z < 33) return mensch(G, 'steh', 0, KANTE[0], KANTE[1], true, dy);
      if (z < 33.95) return sprung(KANTE, SPR2, dy, z - 33, kerze);
      if (z < 35.15) return spritz(SPR2, z - 33.95, kerze ? 1.1 : 1.9);
      if (z < 48.15) return schwimm(WR, (z - 35.15) / 13, LR, z - 35.15);
      if (z < 49.75) return put('mensch', 0, Object.assign({ pose: 'steh' }, G), LEI[0], mix(-1.05, dy, (z - 48.15) / 1.6), LEI[1], { flip: true, ny: .2, cut: wl(LEI[1]) });
      return mensch(G, 'geh', Math.floor(T * 8) % 8, mix(LEI[0], KANTE[0], (z - 49.75) / 2.25), mix(LEI[1], KANTE[1], (z - 49.75) / 2.25), true, dy);
    }
    r = tg - tR;
    if (r < 2) return mensch(G, 'steh', 0, KANTE[0], KANTE[1], true, dy);
    if ((r -= 2) < .95) return sprung(KANTE, SPR2, dy, r, false);
    if ((r -= .95) < 1.2) return spritz(SPR2, r, 1.9);
    if ((r -= 1.2) < 24) return schwimm(WH, r / 24, LH, r);
    if ((r -= 24) < 1.6) return put('mensch', 0, Object.assign({ pose: 'steh' }, G), SLEIT[0], mix(-1.05, .86, r / 1.6), SLEIT[1], { flip: false, ny: .2, cut: wl(SLEIT[1]) });
    const s = L2 - (r - 1.6) * 1.1; if (s < 0) return;
    const [X, Z] = aufWeg(STEG, s); return mensch(G, 'geh', Math.floor(T * 8 + 3) % 8, X, Z, false, X < 67 ? .86 : land(X, Z));
  };
  /* Ringschnabelmoewen auf dem Badefloss: stehen, putzen sich, rufen, fliegen ab und kommen wieder; nicht waehrend gebadet wird */
  const moewen = () => {
    const { T, d, h, so, doy, E } = C, FO = flossOrt();
    if (R.side !== 'R' || !FO || !flossZeit(doy) || E.rain > .5 || !zwischen(h, so.auf + .4, so.unter - .3)) return;
    if (C.badeAn && T > C.badeAn[0] - 60 && T < C.badeAn[1]) return;
    const PL = [[-.95, -.95], [.25, -1.05], [-1.0, .45]], n = 1 + Math.floor(H(d, 620, 3) * 3);
    for (let i = 0; i < n; i++) {
      const P = 260 + 70 * i, u = T / P + H(i, 621, 5), k = Math.floor(u), f = (u - k) * P, da = j => H(k + j, i, 622) < .7;
      if (!da(0)) continue;
      const [x, z] = FO.W(...PL[i]), fa = 9, an = !da(-1) && f < fa, ab = !da(1) && f > P - fa;
      if (an || ab) {
        const q = an ? 1 - f / fa : (f - (P - fa)) / fa, dir = H(k, i, 624) < .5 ? -1 : 1;
        put('moewe', Math.floor(T * (q < .2 ? 9 : 6) + i * 3) % 8, {}, x + dir * (26 * q * q + 2 * q), FO.dy + .02 + 9 * q * q + .6 * Math.sin(q * Math.PI), z + 14 * q * q, { flip: an ? dir > 0 : dir < 0, gross: 1.25 });
        continue;
      }
      const pose = (T + i * 17) % 53 < 1.4 ? 'ruf' : 'steh';
      put('moewe', Math.floor(T * 1.3 + i * 5) % 16, { pose }, x, FO.dy, z, { flip: H(k, i, 623) < .5, gross: 1.25 });
    }
  };
  /* ---------- Spaziergaenger an der Landzunge, wenn kein Camper da ist ---------- */
  const WINTERWEG = [[-72, 68], [-62.7, 64], [-54, 60], [-49.3, 56.4], [-47, 56.4], [-44.6, 54.9]];
  const spaziergang = () => {
    const { T, d, E, camp } = C;
    if (camp || H(d, 230, 3) > .55) return;
    const hs = 10.4 + H(d, 231, 3) * 3.5; if (!fein(wetterUm(d, hs))) return;
    const Lw = wegLaenge(WINTERWEG), sp = .75, gehen = Lw / sp, bleib = 100, t = T - Tum(d, hs);
    if (t < 0 || t > gehen * 2 + bleib + 3) return;
    let s0, steht = false, rueck = false;
    if (t < gehen) s0 = t * sp; else if (t < gehen + bleib) { s0 = Lw; steht = true; } else { s0 = Math.max(0, Lw - (t - gehen - bleib) * sp); rueck = true; }
    const fr = Math.floor(T * 6) % 8;
    for (let i = 0; i < 2; i++) {
      const s = Math.max(0, s0 - (rueck ? -1 : 1) * i * 1.1), [X, Z, dx] = aufWeg(WINTERWEG, s), z = Z + i * .7;
      mensch(PAAR[i], steht ? 'steh' : 'geh', steht ? Math.floor(T * 1.2 + i * 13) % 32 : (fr + i * 3) % 8, X - (steht ? i * .8 : 0), z, steht ? false : rueck ? dx > 0 : dx < 0);
    }
    const sh = steht ? Lw - 1.5 + 1.2 * Math.sin(T / 3) : Math.min(Lw, s0 + (rueck ? -2.2 : 2.2) + .8 * Math.sin(T / 2)), [HX, HZ, hdx] = aufWeg(WINTERWEG, Math.max(0, sh));
    put('hund', steht ? Math.floor(T * 3) % 8 : Math.floor(T * 9) % 8, steht ? { pose: Math.sin(T / 5) > .3 ? 'steh' : 'schnupper', rasse: 'lab' } : { pose: 'geh', rasse: 'lab' }, HX + (steht ? 1.0 : 0), land(HX + (steht ? 1.0 : 0), HZ - .5), HZ - .5, { flip: steht ? Math.sin(T / 3) < 0 : rueck ? hdx > 0 : hdx < 0 });
  };

  /* ---------- Ole im Ruderboot vor der Scheibe ---------- */
  const OZ = 37.2, OX = -9.5;
  const ole = () => {
    const { T, d, h, so, doy } = C;
    if (!zwischen(doy, 105, 300)) return eisangeln();
    if (H(d, 50, 3) > .62) return null;
    const ta = Tum(d, so.auf - .35), tl = Tum(d, 9.6 + H(d, 51, 3) * 1.8);
    if (!fein(wetterUm(d, so.auf))) return null;
    const sp = .85, X0 = -2.0 * OZ, dau = (OX - X0) / sp;
    if (T < ta || T > tl + dau) return null;
    const bob = .03 * Math.sin(T * 1.3);
    let X, rud = false, fl = false;
    if (T < ta + dau) { X = X0 + (T - ta) * sp; rud = true; }
    else if (T > tl) { X = OX - (T - tl) * sp; rud = true; fl = true; }
    else X = OX;
    const fr = rud ? Math.floor(T * 5) % 12 : 0;
    if (rud) { imWasser(X, bob, OZ, 'ruderboot', fr, { rudern: 1 }, { flip: fl }); F.kiele.push([X, OZ, fl ? -1 : 1, 0, 9, .6, .15, .35]); return null; }
    // beim Angeln: Wurf, Warten, manchmal ein Biss
    const P = 230, k = Math.floor(T / P), tk = T - k * P, biss = H(k, 52, 3) < .4, tb = 150;
    const imBiss = biss && tk > tb && tk < tb + 22;
    const tc = T % 24;
    const frA = imBiss ? Math.floor(T * 4) % 4 : (tc < 2.9 ? Math.floor(tc / 2.9 * 3) : 3 + Math.floor((tc - 2.9) / 21.1 * 20));
    imWasser(X, bob, OZ, 'ruderboot', frA, imBiss ? { biss: 1 } : {}, {});
    const KX = X - 2.6, KH = -4.3 - .3 * Math.sin(T / 7);
    let kh = KH, kx = KX;
    if (imBiss) { const f = clamp((tk - tb - 3) / 13, 0, 1); kh = mix(KH, -.15, glatt(f)); kx = KX + .3 * Math.sin(T * 9) * (1 - f); }
    const t24 = (frA % 24) / 24, w = t24 < .12 ? .5 + t24 * 5 : 1.1 - Math.min((t24 - .12) * 3, .5);
    const tipX = imBiss ? X - 2.2 : X - .2 - 2.4 * Math.cos(w), tipH = bob + (imBiss ? 1.6 : 1.05 + 2.4 * Math.sin(w));
    const lx = Math.round((kx - tipX) * 10) / 10, lh = Math.round(tipH * 10) / 10;
    if (imBiss || tc > 2.6) put('schnurL', 0, { dx: lx, dy: -lh }, kx - lx, lh, OZ, { keinSpiegel: true, vk: lx + ',' + lh });
    const kq = Math.round(kh * 10) / 10;
    put('schnur', 0, { dx: 0, len: Math.max(.1, -kq), koeder: '#d8b040' }, kx, 0, OZ + .05, { mode: 1, keinSpiegel: true, vk: '' + kq });
    if (imBiss) {
      if (tk - tb < 16) put('fisch', Math.floor(T * 14) % 8, { art: 'forelle' }, kx - .2, kh - .1, OZ + .1, { mode: 1, flip: Math.sin(T * 5) > 0 });
      ring(kx, OZ, tk - tb - 15.5, 1.0); ring(kx - 1, OZ, tk - tb - 19.5, .8);
    } else if (tc > 2.6) ring(KX, OZ, tc - 2.6, .45);
    return { X: KX, h: KH, Z: OZ, biss, tk, tb };
  };

  /* ---------- Ole im Winter: geht mit dem Schlitten aufs Eis, sitzt am Loch und zupft ---------- */
  const LOCH = [-11.2, 37.2], OLE_W = { jacke: '#5a6a3a', hose: '#3a3a44', haut: HAUT[0], hut: '#8a7a56' };
  const eisangeln = () => {
    const { T, d, E } = C;
    if ((E.seeEis || 0) < .45 || !eisAn(LOCH[0], LOCH[1], 12) || H(d, 55, 3) > .72) return null;
    const hs = 9.4 + H(d, 56, 3) * 1.6, he = 14.2 + H(d, 57, 3) * 1.6;
    if (!fein(wetterUm(d, hs))) return null;
    const ta = Tum(d, hs), te = Tum(d, he), X0 = aL(LOCH[1]) * LOCH[1] - 2, Xs = LOCH[0] - .8, sp = .95, dau = (Xs - X0) / sp, Z = LOCH[1];
    if (T < ta || T > te + dau) return null;
    F.spur = [X0, Z + .15, T < ta + dau ? X0 + (T - ta) * sp : Xs, Z + .15];
    if (T < ta + dau || T > te) {                               // hin oder zurueck, den Schlitten an der Leine
      const hin = T < ta + dau, X = hin ? X0 + (T - ta) * sp : Xs - (T - te) * sp;
      mensch(OLE_W, 'geh', Math.floor(T * 6) % 8, X, Z, !hin, 0);
      put('schlitten', 0, {}, hin ? X - 1.25 : X + 1.25, 0, Z + .1, { flip: !hin, ny: .4 });
      return null;
    }
    put('schlitten', 0, { liegt: 1 }, Xs - 1.9, 0, Z + .3, { ny: .4 });
    const P = 230, k = Math.floor(T / P), tk = T - k * P, biss = H(k, 58, 3) < .45, tb = 150;
    const imBiss = biss && tk > tb && tk < tb + 22, raus = imBiss && tk > tb + 14;
    put('eisangler', imBiss ? Math.floor(T * 4) % 4 : Math.floor(T * 2) % 8, { biss: imBiss && !raus, fisch: raus }, Xs, 0, Z, { ny: .3 });
    atem(Xs, 0, Z, false, .11, 1.06, 55);
    const KX = LOCH[0], KH = -3.4 - .25 * Math.sin(T / 6) + (Math.floor(T * 2) % 8 < 2 ? .1 : 0);
    let kh = KH;
    if (imBiss) kh = mix(KH, -.1, glatt(clamp((tk - tb - 2) / 12, 0, 1)));
    const kq = Math.round(kh * 10) / 10;
    if (!raus) put('schnur', 0, { dx: 0, len: Math.max(.1, -kq), koeder: '#d8b040' }, KX, 0, Z + .05, { mode: 1, keinSpiegel: true, vk: '' + kq });
    if (imBiss && !raus) put('fisch', Math.floor(T * 14) % 8, { art: 'forelle' }, KX - .2, kh - .1, Z + .1, { mode: 1, flip: Math.sin(T * 5) > 0 });
    return { X: KX, h: KH, Z, biss, tk, tb };
  };

  /* ---------- Schlittschuhlaeufer vor der Huette, wenn das Eis blank und dick ist ---------- */
  const LAEUFER = [{ jacke: '#2e5a9a', hose: '#2a2a34', haut: HAUT[3], muetze: '#c8402e', bommel: '#f2efe8', schal: '#e0c040' },
    { jacke: '#d8a028', hose: '#3a3a5a', haut: HAUT[3], muetze: '#2e7a5a', bommel: '#f2efe8', gr: .72 },
    { jacke: '#a83a5a', hose: '#2a2a34', haut: HAUT[1], muetze: '#3a3a6a', bommel: '#e8c040', gr: .82 }];
  const schlittschuh = () => {
    const { T, d, h, E } = C;
    if ((E.seeEis || 0) < .55 || H(d, 240, 3) > .55) return;
    const hs = 12.6 + H(d, 241, 3) * 1.4, dauer = KW.sOf(hs + 2.4) - KW.sOf(hs);
    if (!fein(wetterUm(d, hs))) return;
    const cz = 50 + H(d, 242, 3) * 14, cx = cz * (.42 + H(d, 243, 3) * .12), rx = 9 + H(d, 244, 3) * 4, rz = 5.5;
    if (!eisAn(cx, cz, rx + 4)) return;
    if (h > 7.5 && E.snow > .04) F.bahn = [cx, cz, rx + 2.6, rz + 2];   // im Schnee haben sie sich eine Bahn freigeschaufelt
    const t = T - Tum(d, hs); if (t < 0 || t > dauer) return;
    const n = 2 + (H(d, 245, 3) < .5 ? 1 : 0), ein = 26, Xe = aR(cz) * cz - 1;
    const auf = a => [cx + rx * Math.cos(a), cz + rz * Math.sin(a)];
    for (let i = 0; i < n; i++) {
      const ti = t - i * 2.2, w = .3 - i * .025, a0 = i * 2.1, tr = dauer - ti;
      if (ti < 0) continue;
      let X, Z, vx;
      if (ti < ein || tr < ein) {                              // hin zur Runde oder zurueck zum Ufer
        const g = ti < ein ? ti / ein : tr / ein, [Xa, Za] = auf(a0 + (ti < ein ? 0 : (dauer - 2 * ein) * w));
        X = mix(Xe, Xa, g); Z = mix(cz + 2, Za, g); vx = ti < ein ? -1 : 1;
      } else { const a = a0 + (ti - ein) * w; [X, Z] = auf(a); vx = -Math.sin(a); X += .4 * Math.sin(ti * 1.3 + i); }
      if (!eisAn(X, Z, 1)) continue;
      put('laeufer', Math.floor(T * (3.2 + i * .4) + i * 3) % 8, LAEUFER[i], X, 0, Z, { flip: vx < 0, ny: .25 });
      const g = LAEUFER[i].gr || 1; atem(X, 0, Z, vx < 0, .36 * g, 1.46 * g, 70 + i);
    }
  };

  /* ---------- Weisskopfseeadler frisst auf dem Eis, Kolkraben warten auf die Reste ---------- */
  const ADLER_DAU = 170, adlerTag = new Map();
  const adlerEisTag = d => {
    if (adlerTag.has(d)) return adlerTag.get(d);
    let r = null;
    const doy = KW.doy((d * 24 + 12) * 36e5), em = eisMorgen(d), hs = 12 + H(d, 261, 3) * 2.5;
    if (!zwischen(doy, 90, 285) && H(d, 260, 3) < .42 && em > 25 && fein(wetterUm(d, hs))) {
      const bahn = KW.snowCover((d * 24 + 12) * 36e5)[3] >= .55 && H(d, 240, 3) <= .55 ? [(50 + H(d, 242, 3) * 14) * (.42 + H(d, 243, 3) * .12), 50 + H(d, 242, 3) * 14] : null;
      for (let i = 0; i < 10 && !r; i++) {
        const Z = 46 + H(d, 262 + i, 3) * 64, X = Z * (H(d, 275 + i, 3) * 1.8 - .9);
        if (R.eisKante(X, Z, em, 0) < 7) continue;
        if (Math.hypot(X - LOCH[0], Z - LOCH[1]) < 26) continue;
        if (bahn && Math.hypot(X - bahn[0], Z - bahn[1]) < 26) continue;
        r = { X, Z, ta: Tum(d, hs), dir: H(d, 263, 3) < .5 ? 1 : -1, n: 1 + (H(d, 264, 3) < .65 ? 1 : 0) + (H(d, 265, 3) < .25 ? 1 : 0) };
      }
    }
    adlerTag.set(d, r); if (adlerTag.size > 6) adlerTag.delete(adlerTag.keys().next().value);
    return r;
  };
  const adlerEis = () => {
    const { T, d } = C, a = adlerEisTag(d);
    if (!a) return;
    const t = T - a.ta, { X, Z, dir } = a;
    if (t < -24 || t > ADLER_DAU + 80 || !eisAn(X, Z, 2)) return;
    C.adlerFrisst = t < ADLER_DAU + 26;
    /* Raben: kommen nacheinander, huepfen im Halbkreis, einer wagt sich manchmal zu nah heran */
    let droh = false;
    const rabe = i => {
      const ti = t - (24 + i * 26 + H(d, 266 + i, 3) * 12), ab = ADLER_DAU + 58 + i * 4;
      if (ti < -10 || t > ab + 12) return;
      const seite = (i % 2 ? -1 : 1) * dir;
      const ort = c => { if (c < 0) return [X + seite * 3.2, Z + .8]; const an = c * 1 + i * 2.1 + (H(c, i, 290) - .5) * 1.4, rr = H(c, i, 291) < .22 ? 1.25 : 2.3 + H(c, i, 292) * 1.3;
        return [X + Math.cos(an) * rr, Z + Math.sin(an) * rr * .7, rr]; };
      if (ti < 0) {                                                   // Anflug vom Ufer her
        const f = (ti + 10) / 10, [x1, z1] = ort(-1);
        put('rabe', Math.floor(T * 9 + i) % 4, { pose: 'flieg' }, mix(x1 + seite * 30, x1, f), mix(9, .25, f * f * (3 - 2 * f)), mix(z1 + 14, z1, f), { flip: seite > 0, ny: 0 });
        return;
      }
      if (t > ab) {                                                   // Abflug
        const f = (t - ab) / 12, [x0, z0] = [X + .5 * seite, Z + .2];
        put('rabe', Math.floor(T * 9 + i) % 4, { pose: 'flieg' }, x0 - seite * 35 * f, .2 + 14 * f * f, z0 + 18 * f, { flip: seite > 0, ny: 0 });
        return;
      }
      let x, z, pose = 'steh', fr = Math.floor(T * 1.3 + i) % 2;
      if (t > ADLER_DAU + 6) {                                      // der Adler ist weg: an die Reste
        const f = clamp((t - ADLER_DAU - 6) / 3, 0, 1), [x0, z0] = ort(Math.floor((ADLER_DAU + 6 - (t - ti)) / 7));
        x = mix(x0, X + .45 * seite * (i ? .7 : 1), f); z = mix(z0, Z + .2 + i * .25, f);
        if (f < 1) pose = 'hupf'; else { pose = 'pick'; fr = Math.floor(T * 2.5 + i) % 3 === 0 ? 1 : 0; }
      } else {
        const c = Math.floor(ti / 7), tc = ti - c * 7, [x1, z1, r1] = ort(c);
        if (tc < .7) { const [x0, z0] = ort(c - 1), f = tc / .7; x = mix(x0, x1, f); z = mix(z0, z1, f); pose = 'hupf'; }
        else { x = x1; z = z1; if (H(c, i, 293) < .3 && tc > 3.5 && tc < 5.5) { pose = 'pick'; fr = Math.floor(T * 2.5) % 3 === 0 ? 1 : 0; } }
        if (r1 < 1.5 && tc > .5 && tc < 2.4 && t < ADLER_DAU) droh = true;
      }
      put('rabe', fr, { pose }, x, 0, z, { flip: x > X, ny: .3 });
    };
    for (let i = 0; i < a.n; i++) rabe(i);
    /* der Adler */
    if (t < 0) {                                                      // gleitet mit dem Fisch in den Faengen heran
      const f = (t + 24) / 24, g = 1 - (1 - f) * (1 - f);
      put('seeadler', Math.floor(T * (f > .8 ? 7 : 2)) % 8, { fisch: 1 }, mix(X + dir * 90, X, g), mix(32, .45, g), mix(Z + 60, Z, g), { flip: dir > 0, ny: -.2 });
    } else if (t < ADLER_DAU) {
      const c = Math.floor(t / 6), tc = t - c * 6, schaut = tc > 3.6 || H(c, 7, 295) < .2;
      put('seeadler', schaut ? 2 : Math.floor(T * 3) % 2, { pose: 'frisst', beute: 1, droh }, X, 0, Z, { flip: dir > 0, ny: .3, gross: 1.15 });
    } else if (t < ADLER_DAU + 26) {                                 // fliegt mit dem Rest davon
      const f = (t - ADLER_DAU) / 26;
      put('seeadler', Math.floor(T * (f < .25 ? 8 : 3)) % 8, { fisch: 1 }, X - dir * 110 * f, .3 + 36 * f * f + 4 * f, Z + 70 * f, { flip: dir > 0, ny: -.2 });
    }
    if (t > 30 && t < ADLER_DAU + 70) put('rabe', 0, { pose: 'reste' }, X + .15 * dir, 0, Z + .05, { flip: dir < 0, ny: .3 });
  };

  /* ---------- Fische hinter der Scheibe ---------- */
  const fischOrt = (i, j) => {
    const Z = 31.5 + H(i, j, 61) * 26, X = (H(i, j, 62) - .5) * 1.9 * Z;
    let g = boden(X, Z); if (g > -2) return [X * .5, -2.5, Z];
    return [X, -(1.0 + H(i, j, 63) * (-g - 1.8)), Z];
  };
  const forellen = koeder => {
    const { T, doy, E } = C;
    const akt = smooth(95, 135, doy) * (1 - smooth(285, 318, doy)) * (.2 + .8 * Math.exp(-(((E.el - 1) / 7) ** 2))) * (1 - smooth(.3, .6, E.wind)) * (1 - smooth(.08, .35, E.rain));
    for (let i = 0; i < 8; i++) {
      const D = 15 + i * 1.7, k = Math.floor(T / D + i * .37), t = T / D + i * .37 - k;
      const P = [-1, 0, 1, 2].map(o => fischOrt(i, k + o));
      const at = (tt) => [0, 1, 2].map(c => cr(P[0][c], P[1][c], P[2][c], P[3][c], tt));
      let [X, h, Z] = at(t); const [X2, , Z2] = at(Math.min(1, t + .02));
      if (koeder && i === 0) {                                // eine Forelle interessiert sich fuer den Koeder
        const k2 = Math.floor((T + 60) / 230), w = koeder.biss ? smooth(koeder.tb - 40, koeder.tb - 2, koeder.tk) * (1 - smooth(koeder.tb + 1, koeder.tb + 2, koeder.tk)) : .35 * (.5 + .5 * Math.sin(T / 17));
        X = mix(X, koeder.X + 1.2 * Math.sin(T / 3), w); h = mix(h, koeder.h - .2, w); Z = mix(Z, koeder.Z + .5, w);
        if (koeder.biss && koeder.tk > koeder.tb && koeder.tk < koeder.tb + 22) continue;
        k2;
      }
      const sx = (X2 / Z2 - X / Z), fl = sx < 0;
      let rot = 0;
      if (!(koeder && i === 0) && H(k, i, 64) < .12 + .6 * akt) {        // die Forelle steigt nach einer Fliege: hoch zur Oberflaeche, Ring, wieder hinab
        const [Xp, , Zp] = at(.5), bump = u => glatt(Math.max(0, 1 - Math.abs(u - .5) / .2));
        if (Zp < 37 && !eisAn(Xp, Zp, -1)) {
          const hb = h, ht = mix(hb, -.12, bump(t)), h2 = mix(at(Math.min(1, t + .02))[1], -.12, bump(t + .02));
          rot = clamp(Math.atan2(h2 - ht, Math.max(.02, Math.hypot(X2 - X, Z2 - Z))) * .8, -1, 1);
          h = ht;
          if (t > .5) ring(Xp, Zp, (t - .5) * D, .6);
        }
      }
      const fo = { mode: 1, flip: fl, ny: .5, keinSpiegel: true, gross: 1.25 + .35 * H(i, 7, 61) }, fv = { art: 'forelle', rot: Math.round(rot * 8) / 8 };
      put('fisch', Math.floor(T * (6 + i)) % 8, fv, X, h, Z, fo);
      if (!C.eisR) vonOben('fisch', Math.floor(T * (6 + i)) % 8, { art: 'forelle' }, X, h, Z, fo);
    }
  };
  const schwarm = () => {
    const { T, doy } = C, D = 21, k = Math.floor(T / D), t = T / D - k;
    const P = [-1, 0, 1, 2].map(o => { const Z = 33 + H(k + o, 1, 71) * 20, X = (H(k + o, 2, 71) - .5) * 1.7 * Z, g = boden(X, Z); return [g > -3 ? X * .4 : X, -(2 + H(k + o, 3, 71) * Math.max(1, -Math.max(g, -12) - 3.5)), Z]; });
    const at = tt => [0, 1, 2].map(c => cr(P[0][c], P[1][c], P[2][c], P[3][c], tt));
    const [X, h, Z] = at(t), [X2, , Z2] = at(Math.min(1, t + .02)), fl = X2 / Z2 < X / Z;
    const art = zwischen(doy, 248, 300) ? 'kokanee_rot' : 'kokanee';
    for (let i = 0; i < 18; i++) {
      const ox = (H(i, 4, 72) - .5) * 3.4 + .25 * Math.sin(T * .9 + i), oy = (H(i, 5, 72) - .5) * 1.1 + .1 * Math.sin(T * 1.3 + i * 2), oz = (H(i, 6, 72) - .5) * 2.2;
      put('fisch', Math.floor(T * 9 + i) % 8, { art }, X + ox, h + oy, Z + oz, { mode: 1, flip: fl, ny: .5, keinSpiegel: true });
    }
  };

  /* ---------- Truthahngeier: an warmen Nachmittagen kreisen ein paar ueber dem fernen Ufer in der Thermik und ziehen mit dem Wind ---------- */
  const geier = () => {
    const { T, d, h, doy, E } = C;
    if (!zwischen(doy, 70, 292) || !zwischen(h, 10.8, 17.8) || E.rain > .05 || E.snowFall > 0) return;
    const warm = Math.max(E.cumulus || 0, smooth(13, 22, E.w ? E.w.temp : 10) * (1 - E.cover) * .8);
    if (warm < .12) return;
    const P = 230, k0 = Math.floor(T / P);
    for (let j = 0; j < 2; j++) {
      const k = k0 - j, age = T - k * P;
      if (H(k, 1, 401) > warm * 1.1 || age > P * 1.6) continue;
      const Z0 = 330 + H(k, 2, 401) * 240, X0 = (H(k, 3, 401) - .5) * 2.2 * Z0, n = 2 + Math.floor(H(k, 4, 401) * 6 * warm);
      const sx = E.windD[0] * (1 + E.wind * 5), sz = E.windD[1] * (.6 + E.wind * 3);
      const ein = smooth(0, 30, age) * smooth(P * 1.6, P * 1.25, age);                     // kommen nach und nach, gleiten wieder weg
      for (let i = 0; i < n; i++) {
        if (H(k, 10 + i, 402) > ein * 1.1) continue;
        const r = 14 + 22 * H(k, 20 + i, 402), om = (H(k, 30 + i, 402) < .5 ? 1 : -1) * 2 * PI / (24 + 12 * H(k, 40 + i, 402));
        const a = age * om + H(k, 50 + i, 402) * 6.283;
        const X = X0 + sx * age + Math.cos(a) * r, Z = Z0 + sz * age + Math.sin(a) * r * .8;
        const hh = 34 + 30 * H(k, 60 + i, 402) + 20 * smooth(0, P, age) + 4 * Math.sin(age * .2 + i);
        const fr = (Math.round((a * Math.sign(om) + PI / 2) / (2 * PI) * 16) % 16 + 16) % 16;
        const kipp = Math.round(Math.sin(T * 1.3 + i * 2.1) * Math.sin(T * .37 + i) * 4) * .06;   // Geier wackeln
        put('geier', fr, { kipp }, X, hh, Z, { ny: -.3, gross: 2.1, keinSpiegel: Z > 500 });
      }
    }
  };

  /* ---------- Herbstlaub: Boeen tragen Blaetter von Erlen und Ahornen am Ufer auf den See, dort treiben sie noch eine Weile ---------- */
  let laubB = null;
  const BLATT = { erle: ['#a08a3a', '#8a7a32', '#b0983e'], weinahorn: ['#d0401e', '#e06a1c', '#b8281a'], grossahorn: ['#e8b42a', '#dc9a1c', '#d0a640'] };
  const herbstlaub = () => {
    const { T, doy, E } = C;
    const rate = smooth(266, 290, doy) * (1 - smooth(318, 334, doy));
    if (rate <= 0 || !KS.W3 || !KS.W3.baeume) return;
    if (!laubB) laubB = KS.W3.baeume.filter(b => BLATT[b.typ]);
    const wind = E.wind, wx = E.windD[0], wz = E.windD[1], P = 2.5, k0 = Math.floor(T / P);
    for (let bi = 0; bi < laubB.length; bi++) {
      const b = laubB[bi], g0 = boden(b.X, b.Z), farben = BLATT[b.typ];
      for (let j = 0; j < 32; j++) {
        const k = k0 - j, t0 = (k + H(k, bi, 301)) * P, age = T - t0;
        if (age < 0) continue;
        const boe = .25 + .75 * smooth(.48, .68, KW.noise(t0 / 22, bi * .07, 302));            // in Boeen fallen viel mehr
        if (H(k, bi, 303) > rate * boe * (.25 + wind * 1.2)) continue;
        const a = H(k, bi, 304) * 6.283, r = (.3 + .7 * H(k, bi, 305)) * (1.2 + b.H * .14), ph = H(k, bi, 306) * 6.283;
        const x0 = b.X + Math.cos(a) * r, z0 = b.Z + Math.sin(a) * r * .7, y0 = g0 + b.H * (.45 + .45 * H(k, bi, 307));
        const vs = .5 + .4 * H(k, bi, 308), vx = wx * (.4 + wind * 3.4) + (H(k, bi, 309) - .5) * .5, vz = wz * (.3 + wind * 2.2) + (H(k, bi, 310) - .5) * .5;
        const tl = y0 / vs, c = farben[Math.floor(H(k, bi, 311) * 3)];
        if (age < tl) {
          const x = x0 + vx * age + .35 * Math.sin(age * 2.1 + ph), z = z0 + vz * age, y = y0 - vs * age + .12 * Math.sin(age * 3.3 + ph);
          if (y < boden(x, z) + .05) continue;                                                // am Land gelandet
          put('blatt', Math.floor(age * 9 + ph * 3) % 8, { c }, x, y, z, { ny: .3 });
        } else {
          const xl = x0 + vx * tl, zl = z0 + vz * tl, tw = age - tl;
          if (tw > 55 || boden(xl, zl) > -.08 || eisAn(xl, zl, -1)) continue;                 // nur auf offenem Wasser
          if (tw < 3 && H(k, bi, 312) < .3) ring(xl, zl, tw, .22);
          imWasser(xl + wx * tw * (.12 + wind * .3), .01, zl + wz * tw * (.1 + wind * .2), 'blatt', 0, { c, liegt: 1 }, { ny: .95, alpha: Math.min(1, (55 - tw) / 12) });
        }
      }
    }
  };

  /* ---------- Jungfische dicht an der Scheibe: der Schwarm wendet wie ein Koerper, die Wende laeuft als silberner Blitz durch ---------- */
  const brut = () => {
    const { T, doy, h, so } = C;
    if (!zwischen(doy, 140, 292) || h < so.auf + .3 || h > so.unter + .2 || C.eisR > 0) return;
    const D = 24, memo = {}, hell = smooth(-1, 14, C.E.el) * (1 - C.E.over * .6);
    const pts = k => memo[k] || (memo[k] = [-1, 0, 1, 2].map(o => {
      const Z = 31.3 + H(k + o, 1, 74) * 2.4, X = (H(k + o, 2, 74) - .5) * .95 * Z, g = boden(X, Z);
      return [X, Math.min(-.55, Math.max(g + .45, -(.7 + H(k + o, 3, 74) * 2.6))), Z]; }));
    const pfad = Tq => { const k = Math.floor(Tq / D), t = Tq / D - k, P = pts(k); return [0, 1, 2].map(c => cr(P[0][c], P[1][c], P[2][c], P[3][c], t)); };
    const links = Tq => pfad(Tq + .06)[0] < pfad(Tq)[0];
    for (let i = 0; i < 44; i++) {
      const di = .1 + H(i, 1, 75) * .7 + H(i, 2, 75) * .3, Tq = T - di;
      const [X, hh, Z] = pfad(Tq), fl = links(Tq);
      const ox = (H(i, 3, 75) - .5) * 1.7 + .05 * Math.sin(T * 1.7 + i), oy = (H(i, 4, 75) - .5) * .6 + .04 * Math.sin(T * 2.3 + i * 3), oz = (H(i, 5, 75) - .5) * 1.1;
      const blitz = fl !== links(Tq - .35) || H(Math.floor(T * 4), i, 76) < .012;
      put('fisch', Math.floor(T * 10 + i * 3) % 8, { art: blitz ? 'elritze_blitz' : 'elritze' }, X + ox, hh + oy, Z + oz, { mode: 1, flip: fl, ny: .5, keinSpiegel: true, em: blitz ? 1.3 * hell : 0 });
    }
  };

  /* ---------- Seetaucher (Paar) ---------- */
  const TAUCH_D = 46;
  const vogelOrt = (k, i) => {
    const c = [((KW.fbm(k * .017, 3.1, 81, 2) - .5) * 2.6) * 70, 62 + KW.fbm(k * .013, 7.7, 82, 2) * 70];
    const r = 26, a = H(k, 1, 83) * 2 * PI, q = Math.sqrt(H(k, 2, 83)) * r;
    let X = c[0] + Math.cos(a) * q + i * (4 + 6 * H(k, 3, 83)), Z = clamp(c[1] + Math.sin(a) * q * .6, 40, 150);
    const lo = aL(Z) * Z + 10, hi = aR(Z) * Z - 10; X = clamp(X, lo, hi);
    return [X, Z];
  };
  const seetaucher = () => {
    const { T, doy } = C;
    if (!zwischen(doy, 75, 315)) return;
    for (let i = 0; i < 2; i++) {
      const tt = T / TAUCH_D + i * .31, k = Math.floor(tt), f = tt - k;
      const A = vogelOrt(k, i), Bp = vogelOrt(k + 1, i);
      if (eisAn(A[0], A[1], -3) || eisAn(Bp[0], Bp[1], -3)) continue;
      const taucht = H(k, 10 + i, 84) < .48, fl = Bp[0] / Bp[1] < A[0] / A[1];
      const tE = (k + .16 - i * .31) * TAUCH_D, tA = (k + .84 - i * .31) * TAUCH_D, wi = doy < 108 || doy > 282;
      // Alltag an der Oberflaeche: ab und zu das Gesicht ins Wasser (Fische suchen), manchmal aufrichten und Fluegel schlagen
      const alltag = (a, b) => {
        if (H(k, 30 + i, 84) < .45 && f > a && f < a + .12) return [{ pose: 'spaeh', winter: wi }, 0];
        if (H(k, 40 + i, 84) < .32 && f > b && f < b + .06) return [{ pose: 'reck', winter: wi }, Math.floor(T * 7) % 8];
        return [{ pose: 'schwimm', winter: wi }, Math.floor(T * 2 + i * 5) % 16];
      };
      if (!taucht) {
        const g = glatt(f), X = mix(A[0], Bp[0], g), Z = mix(A[1], Bp[1], g), [pv, pf] = alltag(.3, .6);
        imWasser(X, .0, Z, 'taucher_v', pf, pv, { flip: fl, ny: .4 });
        F.kiele.push([X, Z, (Bp[0] - A[0]) / (Math.hypot(Bp[0] - A[0], Bp[1] - A[1]) + 1e-3), (Bp[1] - A[1]) / (Math.hypot(Bp[0] - A[0], Bp[1] - A[1]) + 1e-3), 4, .3, .05, .18]);
        continue;
      }
      if (f < .16) { const ab = f > .13 ? (f - .13) / .03 : 0; imWasser(A[0], -ab * .3, A[1], 'taucher_v', 0, { pose: ab > 0 ? 'tauch' : f > .1 ? 'spaeh' : 'schwimm', winter: wi }, { flip: fl, ny: .4 }); }
      else if (f > .84) { const auf = f < .87 ? (f - .84) / .03 : 1, [pv, pf] = alltag(2, .9); imWasser(Bp[0], -(1 - auf) * .3, Bp[1], 'taucher_v', pf, pv, { flip: fl, ny: .4 }); }
      else {
        const u = (f - .16) / .68, X = mix(A[0], Bp[0], glatt(u)), Z = mix(A[1], Bp[1], glatt(u));
        const tief = 2.2 + H(k, 20 + i, 84) * 4.5, hh = -tief * Math.sin(PI * Math.min(1, u * 1.25));
        put('taucher_v', Math.floor(T * 5) % 6, { pose: 'unter', winter: wi }, X, hh, Z, { mode: 1, flip: fl, keinSpiegel: true });
      }
      ring(A[0], A[1], T - tE, .7); ring(Bp[0], Bp[1], T - tA, .7);
    }
  };

  /* ---------- Renntaucher: Paare von April bis Oktober; im Fruehling laufen sie zur Balz Seite an Seite uebers Wasser ---------- */
  const RENN_P = 170, RENN_D = 6.4, RENN_S = 19;
  const rennOrt = (k, j) => {
    const c = [((KW.fbm(k * .021 + j * 7.3, 1.7, 87, 2) - .5) * 2.4) * 70, 40 + KW.fbm(k * .017, 4.1 + j * 3.1, 88, 2) * 70];
    let Z = clamp(c[1] + (H(k, j, 89) - .5) * 20, 38, 115), X = c[0] + (H(k, j + 9, 89) - .5) * 30;
    return [clamp(X, aL(Z) * Z + 9, aR(Z) * Z - 9), Z];
  };
  const renntaucher = () => {
    const { T, d, h, doy, so, E } = C;
    if (!zwischen(doy, 100, 292) || H(d, 1, 741) > .88) return;
    const np = 2 + (H(d, 2, 741) < .4 ? 1 : 0), D = 95, nacht = h < so.auf - .4 || h > so.unter + .4;
    const balz = smooth(100, 112, doy) * (1 - smooth(168, 182, doy)), ruhig = E.wind < .6 && E.rain < .2;
    for (let j = 0; j < np; j++) {
      const pfad = t => { const tt = t / D + j * .37, k = Math.floor(tt), f = tt - k, P4 = [-1, 0, 1, 2].map(q => rennOrt(k + q, j)); return [cr(P4[0][0], P4[1][0], P4[2][0], P4[3][0], f), cr(P4[0][1], P4[1][1], P4[2][1], P4[3][1], f)]; };
      let [X, Z] = pfad(T), fl = pfad(T + 3)[0] < X;
      if (eisAn(X, Z, -3)) continue;
      /* Balzlauf: Anlauf mit steilen Haelsen, 6 s Rennen, gemeinsames Abtauchen, Auftauchen ein Stueck weiter, langsam zurueck */
      const ts = T + j * 61, kr = Math.floor(ts / RENN_P), tr = ts - kr * RENN_P - (25 + H(kr, j, 742) * 70);
      const lauf = !nacht && ruhig && H(kr, j + 4, 742) < .62 * balz && tr > -7 && tr < 70;
      let off = 0, pose = nacht ? 'schlaf' : 'schwimm', zeig = true, dir = H(kr, j + 8, 742) < .5 ? 1 : -1;
      if (lauf) {
        if (tr < 0) pose = tr > -5 ? 'reck' : 'schwimm';
        else if (tr < RENN_D) { const u = tr / RENN_D; off = RENN_S * (u < .12 ? u * u / .24 : u - .06) / .94; pose = 'renn'; C.rennLauf = (C.rennLauf || '') + ' z' + Z.toFixed(0) + ' x' + (X / Z).toFixed(2); }   // C.rennLauf nur fuer Tests
        else if (tr < RENN_D + .5) { off = RENN_S + (tr - RENN_D) * 1.5; pose = 'tauch'; }
        else if (tr < RENN_D + 4.5) { off = RENN_S + 1; zeig = false; }
        else off = (RENN_S + 2.5) * (1 - glatt(clamp((tr - RENN_D - 4.5) / 60, 0, 1)));
        if (tr > -5) fl = dir < 0;
        const [X0, Z0] = pfad(T - tr - 7), g = glatt(clamp((tr - RENN_D - 4.5) / 60, 0, 1));   // waehrend des Laufs bleibt der Grundort stehen
        X = mix(X0, X, g); Z = mix(Z0, Z, g);
        const xd = X0 + dir * (RENN_S + .6);
        X += dir * off;
        ring(xd, Z, tr - RENN_D - .2, .7); ring(xd + dir * 1.4, Z + .4, tr - RENN_D - 4.5, .5);
      }
      for (let i = 0; i < 2; i++) {
        const x = X + (pose === 'renn' ? i * .42 : (i - .5) * .9 + .25 * Math.sin(T * .13 + j * 3 + i)), z = Z + i * .75 + (pose === 'renn' ? 0 : .2 * Math.sin(T * .11 + i * 2 + j));
        if (!zeig) continue;
        const fr = pose === 'renn' ? Math.floor(T * 9) % 4 : Math.floor(T * 2 + i * 5 + j * 3) % 16;
        imWasser(x, pose === 'tauch' ? -(tr - RENN_D) * .5 : 0, z, 'renntaucher', fr, { pose }, { flip: fl, ny: .4, gross: 1.3 });   // etwas groesser, sonst ist der weisse Hals nur ein Punkt
        if (pose === 'renn') {
          for (let q = 0; q < 5; q++) put('spritzer', Math.floor(T * 13 + q * 2.3 + i * 3) % 7, {}, x - dir * (.06 + q * .3 + .05 * Math.sin(T * 17 + q)), 0, z - .05, { em: .4, gross: .75 - q * .12 });
        }
      }
      if (pose === 'renn') F.kiele.push([X + .2, Z + .35, dir, 0, 9, .45, .2, .35]);
    }
  };

  /* ---------- Kajak und Kanu, die ueber den See ziehen ---------- */
  const boote = () => {
    const { T, d, doy } = C;
    if (zwischen(doy, 135, 285)) {
      for (let n = 0; n < 2; n++) {
        if (H(d, 60 + n, 3) > .6) continue;
        const hs = n ? 14.5 + H(d, 62, 3) * 3 : 8.5 + H(d, 63, 3) * 2.5;
        if (!fein(wetterUm(d, hs))) continue;
        const Z = 102 + H(d, 64 + n, 3) * 70, dir = H(d, 66 + n, 3) < .5 ? 1 : -1, sp = 1.5, X0 = -dir * 1.35 * Z, t = T - Tum(d, hs), X = X0 + dir * sp * t;
        if (t < 0 || Math.abs(X) > 1.36 * Z) continue;
        imWasser(X, .02 * Math.sin(T * 2), Z, 'kajak', Math.floor(T * 5) % 12, { c: n ? '#c83c2c' : '#e0a028', weste: n ? '#2a6a8a' : '#d24a2a' }, { flip: dir < 0 });
        F.kiele.push([X - dir * 2.2, Z, dir, 0, 26, .5, .25, .5]);
        if (Math.floor(T * 5) % 12 === 3) ring(X + dir * 1.2, Z + .6, .1, .3);
      }
      if (H(d, 70, 3) < .55) {
        const hs = 10 + H(d, 71, 3) * 5;
        if (fein(wetterUm(d, hs))) {
          const Z = 220 + H(d, 72, 3) * 90, dir = H(d, 73, 3) < .5 ? 1 : -1, sp = 1.15, X0 = -dir * 1.25 * Z, t = T - Tum(d, hs), X = X0 + dir * sp * t;
          if (t > 0 && Math.abs(X) < 1.26 * Z) { imWasser(X, 0, Z, 'kanu', Math.floor(T * 4) % 12, { c: '#2c6a4a' }, { flip: dir < 0 }); F.kiele.push([X - dir * 2.5, Z, dir, 0, 40, .7, .2, .4]); }
        }
      }
    }
  };

  /* ---------- Segeljollen draussen auf dem See: Sommertage mit Wind, bis zu drei am Tag ---------- */
  const SEGEL = [{ segel: '#f6f4ee', rumpf: '#e8e6e0', streif: '#2a4a7a', jacke: '#d84a2a' },
                 { segel: '#f2e8cc', rumpf: '#2e4a6a', streif: '#e8e2d0', jacke: '#e0c040', zwei: 1 },
                 { segel: '#f6f4ee', fock: '#c8503a', rumpf: '#f0eee8', streif: '#c8503a', jacke: '#2a6a5a' }];
  const segler = () => {
    const { T, d, doy, E } = C;
    if (!zwischen(doy, 145, 275) || C.eisR > 0) return;
    for (let n = 0; n < 3; n++) {
      if (H(d, 80 + n, 3) > .5) continue;
      const hs = 9.4 + n * 2.1 + H(d, 83 + n, 3) * 1.8, w = wetterUm(d, hs);
      if (w.rain > .1 || w.snow > 0 || w.wind < .14 || w.wind > .85) continue;
      const Z = 250 + H(d, 86 + n, 3) * 290, dir = H(d, 89 + n, 3) < .5 ? 1 : -1, sp = 2.2 + E.wind * 2;
      const t = T - Tum(d, hs), X = -dir * 1.42 * Z + dir * sp * t;
      if (t < 0 || Math.abs(X) > 1.43 * Z) continue;
      const heel = Math.round((.05 + E.wind * .22) * 20) / 20;
      imWasser(X, .03 * Math.sin(T * .9 + n), Z, 'segelboot', Math.floor(T * 2.5) % 8, Object.assign({ heel }, SEGEL[n]), { flip: dir < 0, ny: .2 });
      F.kiele.push([X - dir * 2.4, Z, dir, 0, 46, .8, .15, .35 + E.wind * .3]);
    }
  };

  /* ---------- Buschflieger: an schoenen Sommertagen landet ein Wasserflugzeug auf dem See, rollt aus und weiter zum Fernufer;
     ein paar Stunden spaeter kommt es zurueck, laeuft warm, gibt Gas, gleitet auf und hebt ab ---------- */
  const FLIEGER = [{ c: '#e2b02c', st: '#7a2418', cowl: '#2e3034' }, { c: '#eeeeea', st: '#2a4c8a', cowl: '#2a4c8a' }, { c: '#b8322a', st: '#f0ece2', cowl: '#2e3034' }];
  const FLIEGER_Q = new URLSearchParams(location.search).get('flieger');
  const FLIEGER_Z = new URLSearchParams(location.search).get('fliegerz');
  const flieger = () => {
    const { T, d, doy, E } = C, test = C.fliegerTest;
    if (!test && (!zwischen(doy, 135, 285) || H(d, 160, 3) > .55 || C.eisR > 0)) return;
    const v = FLIEGER[Math.floor(H(d, 161, 3) * 3)], Z = FLIEGER_Z ? +FLIEGER_Z : 230 + H(d, 162, 3) * 150, dir = H(d, 163, 3) < .5 ? 1 : -1, rand = 1.5 * Z;
    const Xtd = (H(d, 164, 3) - .5) * 1.1 * Z, hL = 9.5 + H(d, 165, 3) * 5, hS = hL + 1.5 + H(d, 166, 3) * 2.5;
    const bob = .03 * Math.sin(T * 1.3);
    const zeig = (X, h, md, prop, rot, vv) => {
      const nass = h < .5, o = { flip: md < 0, ny: .25 };
      if (nass) imWasser(X, h + bob, Z, 'wasserflieger', Math.floor(T * 14) % 8, Object.assign({ prop, rot }, v), o);
      else put('wasserflieger', Math.floor(T * 14) % 8, Object.assign({ prop, rot }, v), X, h, Z, o);
      if (!nass) return;
      const g = clamp(vv / 28, 0, 1);
      F.kiele.push([X - md * 3, Z, md, 0, 34 + 50 * g, 1.3 + .6 * g, .2 + .7 * g, .35 + .5 * g]);
      if (vv > 8) for (let q = 0; q < 3; q++) put('spritzer', Math.floor(T * 12 + q * 2.3) % 7, {}, X - md * (2.8 + q * 1.1), 0, Z - .1 - q * .3, { em: .5, gross: (1.1 + g * 1.6) * (1 - q * .22) });
    };
    // Landung: Anflug quer durchs Bild, Abfangen, Aufsetzen mit Gischt, Ausrollen, dann im Leerlauf weiter hinaus
    const tL = test ? (test[0] === 'L' ? test[1] : -1e9) : Tum(d, hL), t = T - tL, ta = (dir * Xtd + rand) / 30;
    if (t >= 0 && t < ta + 160 && (test || fein(wetterUm(d, hL)))) {
      if (t < ta) { const tau = ta - t; zeig(-dir * rand + dir * 30 * t, .15 + 1.6 * tau + .02 * tau * tau, dir, 2, .03 + .07 * smooth(7, .5, tau), 30); }
      else {
        const tb = t - ta, vv = 4 + 26 * Math.exp(-tb / 6), X = Xtd + dir * (4 * tb + 156 * (1 - Math.exp(-tb / 6)));
        if (Math.abs(X) < rand) zeig(X, .15 - .27 * smooth(0, 2.5, tb), dir, vv > 7 ? 2 : 1, .1 * Math.exp(-tb / 1.5) + .03 * smooth(8, 3, vv) * smooth(0, 3, tb), vv);
      }
    }
    // Abflug: rollt von der Seite herein, laeuft warm, Startlauf mit wachsender Gischt, hebt ab und steigt aus dem Bild
    const tS = test ? (test[0] === 'S' ? test[1] : -1e9) : Tum(d, hS), u = T - tS;
    const Xr = dir * (.5 + .4 * H(d, 167, 3)) * Z, tt = (rand - dir * Xr) / 4;
    if (u >= 0 && u < tt + 50 && (test || fein(wetterUm(d, hS)))) {
      if (u < tt) zeig(dir * rand - dir * 4 * u, -.12, -dir, 1, 0, 4);
      else if (u < tt + 9) zeig(Xr, -.12, -dir, u > tt + 4 ? 2 : 1, .02 * smooth(tt + 4, tt + 6, u), 0);
      else {
        const r = u - tt - 9, roll = Math.min(r, 12), s = 3 * roll + 1.1 * roll * roll, vv = 3 + 2.2 * roll;
        const fl = Math.max(r - 12, 0), X = Xr - dir * (s + 29.4 * fl + .3 * fl * fl);
        const h = r < 12 ? -.12 + .27 * smooth(3, 9, r) : .15 + 2.6 * fl + .05 * fl * fl;
        if (Math.abs(X) < rand) zeig(X, h, -dir, 2, r < 12 ? .07 * smooth(5, 9, r) - .03 * smooth(9, 12, r) + .08 * smooth(10.5, 12, r) : .1, r < 12 ? vv : 0);
      }
    }
  };

  /* ---------- Stand-Up-Paddler am Nachmittag ---------- */
  const sup = () => {
    const { T, d, doy } = C;
    if (!zwischen(doy, 160, 250) || H(d, 150, 3) > .5) return;
    const hs = 12 + H(d, 151, 3) * 3.5; if (!fein(wetterUm(d, hs))) return;
    const Z = 58 + H(d, 152, 3) * 50, dir = H(d, 153, 3) < .5 ? 1 : -1, sp = .8, lo = aL(Z) * Z, hi = aR(Z) * Z;
    const t = T - Tum(d, hs), X = (dir > 0 ? lo : hi) + dir * sp * t;
    if (t < 0 || X < lo - 5 || X > hi + 5) return;
    imWasser(X, .02 * Math.sin(T * 1.6), Z, 'sup', Math.floor(T * 5) % 14, { jacke: '#d8583a' }, { flip: dir < 0 });
    F.kiele.push([X - dir * 1.5, Z, dir, 0, 14, .4, .1, .3]);
  };
  /* ---------- Gaensesaeger-Familie entlang eines Ufers ---------- */
  const saeger = () => {
    const { T, d, h, doy, so } = C;
    if (!zwischen(doy, 150, 238) || H(d, 160, 3) > .75 || h < so.auf + .5 || h > so.unter - .3) return;
    const rechts = H(d, 161, 3) < .5, Zc = 44 + H(d, 162, 3) * 26, D = 75;
    const ort = k => { const Z = Zc + (H(k, 1, 163) - .5) * 24, u = H(k, 2, 163) * .2, lo = aL(Z) * Z + 3.5, hi = aR(Z) * Z - 3.5; return [mix(lo, hi, rechts ? 1 - u : u), Z]; };
    const pfad = t => { const tt = t / D, k = Math.floor(tt), f = tt - k, P = [ort(k - 1), ort(k), ort(k + 1), ort(k + 2)]; return [cr(P[0][0], P[1][0], P[2][0], P[3][0], f), cr(P[0][1], P[1][1], P[2][1], P[3][1], f)]; };
    const f = clamp((doy - 150) / 88, 0, 1), n = Math.round(mix(9, 5, f)), gr = mix(1.0, 1.6, f);
    const [X, Z] = pfad(T), [X2, Z2] = pfad(T + 1), fl = X2 < X, v = Math.hypot(X2 - X, Z2 - Z) + 1e-3;
    const P = 50, k = Math.floor(T / P), tk = T - k * P, taucht = H(k, 164, 3) < .35;
    if (taucht && tk > 20 && tk < 28) put('saeger', 0, { tauch: 1 }, X + (fl ? -.4 : .4), -1.0, Z, { mode: 1, flip: fl, keinSpiegel: true });
    else imWasser(X, 0, Z, 'saeger', Math.floor(T * 3) % 12, {}, { flip: fl, ny: .4 });
    if (taucht) { ring(X, Z, tk - 20, .45); ring(X, Z, tk - 28, .4); }
    for (let i = 0; i < n; i++) {
      const [x, z] = pfad(T - 1.4 - i * .95 - H(i, 165, 3) * .4);
      imWasser(x + .12 * Math.sin(T * 1.7 + i * 2.1), 0, z + .15 * Math.sin(T * 1.1 + i), 'saeger', Math.floor(T * 4 + i) % 12, { klein: 1 }, { flip: fl, gross: gr, ny: .4 });
    }
    F.kiele.push([X, Z, (X2 - X) / v, (Z2 - Z) / v, 3 + n * .9, .3, .03, .14]);
  };

  /* ---------- Fischotter: kleine Gruppe am Ufer, taucht, ruht auf Steg oder Landzunge ---------- */
  const otter = () => {
    const { T, d, h, so, doy, camp } = C;
    const winter = doy < 105 || doy > 300;
    if (H(d, 170, 3) > (winter ? .75 : .5)) return;
    const mi = winter && zwischen(h, 10.5, 14.5);
    if (!zwischen(h, so.auf - .4, so.auf + 3) && !zwischen(h, so.unter - 2.5, so.unter + .4) && !mi) return;
    const rechts = H(d, 172, 3) < .5, n = 2 + (H(d, 171, 3) < .45 ? 1 : 0), D = 32;
    const Zlo = rechts ? 66 : 45, Zhi = rechts ? 96 : 70;
    const ort = (k, i) => { const Z = mix(Zlo, Zhi, H(k, 1, 173) * .85) + i * 1.6, w = 2.5 + H(k, i + 2, 173) * 8; return [rechts ? aR(Z) * Z - w : aL(Z) * Z + w, Z]; };
    const schw = (X, Z, fl, i) => eisAn(X, Z, -.4) ? put('otter', Math.floor(T * 7 + i * 5) % 16, { pose: 'lauf' }, X, 0, Z, { flip: fl, ny: .3 })
      : imWasser(X, 0, Z, 'otter', Math.floor(T * 3 + i * 5) % 12, { pose: 'schwimm' }, { flip: fl, ny: .4 });
    for (let i = 0; i < n; i++) {
      const tt = T / D - i * .025, k = Math.floor(tt), fi = tt - k;
      const A = ort(k, i), Bp = ort(k + 1, i), fl = Bp[0] < A[0];
      if (!mi && H(k, 40, 174) < .22 && (rechts ? winter : !camp)) {
        const L0 = rechts ? [55.5 + i * .75, .86, 79.1 - i * .15] : [-43.7 - i * .6, 0, 54.9 - i * .45];
        if (!rechts) L0[1] = land(L0[0], L0[2]);
        const W0 = rechts ? [54.3, 79.6] : [-42.4, 55.4];
        if (fi < .12) { const g = fi / .12; schw(mix(A[0], W0[0], g), mix(A[1], W0[1], g), W0[0] < A[0], i); }
        else if (fi < .88) { const ph = (T / 9 + i * 1.7) % 4; put('otter', Math.floor(T * (ph < 1 ? 8 : 1.2) + i * 3) % 16, { pose: ph < 1 ? 'lauf' : 'sitz', fisch: i === 0 && ph > 2.5 ? 1 : 0 }, L0[0] + (ph < 1 ? .3 * Math.sin(T) : 0), L0[1], L0[2], { flip: rechts ? i % 2 === 0 : i % 2 === 1, ny: .3 }); }
        else { const g = (fi - .88) / .12; schw(mix(W0[0], Bp[0], g), mix(W0[1], Bp[1], g), Bp[0] < W0[0], i); }
        ring(W0[0], W0[1], (fi - .12) * D, .5); ring(W0[0], W0[1], (fi - .88) * D, .5);
        continue;
      }
      if (H(k, 10 + i, 174) > .55 || eisAn(A[0], A[1], -2) || eisAn(Bp[0], Bp[1], -2)) { const g = glatt(fi); schw(mix(A[0], Bp[0], g), mix(A[1], Bp[1], g), fl, i); continue; }
      if (fi < .2) schw(A[0], A[1], fl, i);
      else if (fi < .24) imWasser(A[0], 0, A[1], 'otter', Math.min(5, Math.floor((fi - .2) / .04 * 6)), { pose: 'tauch' }, { flip: fl, ny: .4 });
      else if (fi > .8) schw(Bp[0], Bp[1], fl, i);
      else { const u = (fi - .24) / .56; put('otter', Math.floor(T * 8) % 8, { pose: 'unter' }, mix(A[0], Bp[0], u), -.2 - 1.2 * Math.sin(PI * u), mix(A[1], Bp[1], u), { mode: 1, flip: fl, keinSpiegel: true }); }
      ring(A[0], A[1], (fi - .22) * D, .6); ring(Bp[0], Bp[1], (fi - .8) * D, .45);
    }
  };
  /* ---------- Kolkraben ziehen ueber den See, das ganze Jahr; manchmal rollt einer im Flug auf den Ruecken ---------- */
  const raben = () => {
    const { T, h, so, E } = C;
    if (h < so.auf - .3 || h > so.unter + .3 || E.rain > .45 || E.snowFall > .5) return;
    const P = 115, k = Math.floor(T / P), t = T - k * P;
    if (H(k, 1, 310) > .55) return;
    const paar = H(k, 2, 310) < .6, Z = 52 + H(k, 3, 310) * 120, y0 = 7 + H(k, 4, 310) * 24, dir = H(k, 5, 310) < .5 ? 1 : -1;
    const v = 9 + H(k, 6, 310) * 4, Xa = -1.35 * Z * dir, dau = 2.7 * Z / v;
    for (let i = 0; i < (paar ? 2 : 1); i++) {
      const ti = t - i * (1.2 + H(k, 7, 310) * 1.5);
      if (ti < 0 || ti > dau) continue;
      const X = Xa + dir * v * ti, y = y0 + 1.5 * Math.sin(ti / 3.1) + i * (.8 + 1.2 * Math.sin(ti / 2.3)), z = Z + i * 2.5;
      const gleit = Math.floor(ti / 2.2 + i) % 3 === 2, tr = ti - dau * (.3 + .3 * H(k, 9 + i, 310));
      const roll = H(k, 8 + i, 310) < .35 && tr > 0 && tr < .45;
      put('rabe', roll || gleit ? 1 : Math.floor(T * 6 + i * 2) % 4, { pose: 'flieg', roll }, X, y + (roll ? -.6 * Math.sin(PI * tr / .45) : 0), z, { flip: dir < 0, ny: 0, gross: 1.3 });
    }
  };
  /* ---------- Stockenten: ein, zwei Paare gruendeln am Ufer, das ganze Jahr, wo offenes Wasser ist ---------- */
  const stockenten = () => {
    const { T, d, h, so } = C;
    if (h < so.auf - .3 || h > so.unter + .3) return;
    for (let q = 0; q < 2; q++) {
      if (H(d, 320 + q, 3) > (q ? .35 : .65)) continue;
      const rechts = H(d, 322 + q, 3) < .55, D = 70, Zlo = rechts ? 44 : 36, Zhi = rechts ? 84 : 68;
      const ort = k => { const Z = mix(Zlo, Zhi, H(k, 1 + q * 7, 323)), w = 2.2 + H(k, 2 + q * 7, 323) * 7; return [rechts ? aR(Z) * Z - w : aL(Z) * Z + w, Z]; };
      const pfad = t => { const tt = t / D + q * .37, k = Math.floor(tt), f = tt - k, A = [ort(k - 1), ort(k), ort(k + 1), ort(k + 2)];
        return [cr(A[0][0], A[1][0], A[2][0], A[3][0], f), cr(A[0][1], A[1][1], A[2][1], A[3][1], f)]; };
      for (let i = 0; i < 2; i++) {                                   // Erpel vorn, Ente dahinter
        const [X, Z] = pfad(T - i * 2.2), [X2, Z2] = pfad(T - i * 2.2 + 1), fl = X2 < X;
        if (eisAn(X, Z, -1.5)) continue;
        const G = 9 + H(i, q, 324) * 5, tg = (T + H(i, q + 3, 324) * 20) % G, gr = tg < 2.4;
        imWasser(X, 0, Z, 'stockente', gr ? 0 : Math.floor(T * 2 + i * 5) % 12, i ? { w: 1, gruendel: gr } : { gruendel: gr }, { flip: fl, ny: .4 });
        if (gr) ring(X, Z, tg, .3); else ring(X, Z, tg - 2.4, .3);
        const vv = Math.hypot(X2 - X, Z2 - Z) + 1e-3;
        if (vv > .05 && i === 0) F.kiele.push([X, Z, (X2 - X) / vv, (Z2 - Z) / vv, 2.4, .2, .02, .1]);   // eine Kielwelle je Paar, das Feld hat nur 6
      }
    }
  };

  /* ---------- Schellenten: Wintergaeste, tauchen staendig ---------- */
  const schellenten = () => {
    const { T, d, doy } = C;
    if (!(doy > 292 || doy < 100) || H(d, 180, 3) > .8) return;
    const n = 5 + Math.floor(H(d, 181, 3) * 7);
    let cz = 62 + KW.fbm(T / 900, 3.3, 182, 2) * 110, cx = (KW.fbm(T / 1100, 9.1, 183, 2) - .5) * 1.8 * cz;
    const em = eisMorgen(d);
    if (em > 0 && R.eisKante(cx, cz, em) > -14) {              // zugefroren: der Schwarm sucht sich offenes Wasser weiter draussen
      let ok = false;
      for (let z = cz; z < 330 && !ok; z += 3) { const x = clamp(cx * z / cz, aL(z) * z + 10, aR(z) * z - 10); if (R.eisKante(x, z, em) < -16) { cx = x; cz = z; ok = true; } }
      if (!ok) return;
    }
    for (let i = 0; i < n; i++) {
      const Z = cz + (H(i, 2, 184) - .5) * 12 + 1.5 * Math.sin(T / 40 + i);
      const X = clamp(cx + (H(i, 1, 184) - .5) * 18 + 2 * Math.sin(T / 33 + i * 2), aL(Z) * Z + 6, aR(Z) * Z - 6);
      const P = 28 + H(i, 3, 184) * 12, tc = (T + H(i, 4, 184) * 40) % P, unter = 15 + H(i, 5, 184) * 5;
      if (eisAn(X, Z, -1)) continue;
      if (tc < unter) { ring(X, Z, tc + .4, .55); continue; }
      imWasser(X, 0, Z, 'schellente', Math.floor(T * 2 + i) % 12, i % 3 === 0 ? { w: 1, tauch: tc > P - .6 } : { tauch: tc > P - .6 }, { flip: Math.cos(T / 33 + i * 2) < 0, ny: .4 });
      ring(X, Z, tc - unter, .4);
    }
  };
  /* Singschwaene (Tundra Swans): Wintergaeste (Nov-Maerz) auf offenem Wasser, Familien mit graubraunen Jungen. Vormittags kommt
     der Trupp im Keil, landet mit Schleifspur, gruendelt, ab und zu richtet sich einer auf und schlaegt mit den Fluegeln;
     am Nachmittag laufen sie nacheinander ueber das Wasser an und ziehen weiter */
  const SCHWAN_Q = new URLSearchParams(location.search).get('schwan');
  const schwaene = () => {
    const { T, d, doy, h, so, E } = C;
    if (SCHWAN_Q === null && (!(doy > 305 || doy < 75) || H(d, 1, 461) > .5 || E.wind > .75)) return;
    const an = so.auf + 1.2 + H(d, 2, 461) * 2.5, ab = so.unter - 1.3 - H(d, 3, 461) * 2;
    const FL = 75, LAUF = 9, tq = SCHWAN_Q && SCHWAN_Q.length > 1 ? +SCHWAN_Q.slice(1) : null;   // Test: schwan=a<tA> Anflug, b<tB> Abflug
    const tA = tq !== null && SCHWAN_Q[0] === 'a' ? tq : tq !== null ? 999 : T - Tum(d, an), tB = tq !== null && SCHWAN_Q[0] === 'b' ? tq : tq !== null ? -999 : T - Tum(d, ab);
    const n = 5 + Math.floor(H(d, 4, 461) * 8), jung = Math.floor(H(d, 5, 461) * 3.4);
    if (tA < -FL || tB > LAUF + FL + n * 1.6) return;
    let cz = 72 + KW.fbm(T / 1300, 4.1, 462, 2) * 90, cx = (KW.fbm(T / 1500, 8.3, 463, 2) - .5) * 1.3 * cz;
    const em = eisMorgen(d);
    if (em > 0 && R.eisKante(cx, cz, em) > -20) {              // Eis: weiter draussen offenes Wasser suchen, sonst bleiben sie weg
      let ok = false;
      for (let z = cz; z < 360 && !ok; z += 3) { const x = clamp(cx * z / cz, aL(z) * z + 14, aR(z) * z - 14); if (R.eisKante(x, z, em) < -22) { cx = x; cz = z; ok = true; } }
      if (!ok) return;
    }
    const din = H(d, 6, 461) < .5 ? 1 : -1, dab = H(d, 7, 461) < .5 ? 1 : -1;
    const flatterK = Math.floor(T / 200), flatterI = Math.floor(H(d * 31 + flatterK, 8, 461) * n), tf = T - flatterK * 200 - 90;
    for (let i = 0; i < n; i++) {
      const jg = i >= n - jung, r = Math.ceil(i / 2), sd = i % 2 ? 1 : -1;
      const Zw = cz + (H(i, 1, 464) - .5) * 16 + 1.2 * Math.sin(T / 50 + i);
      const Xw = clamp(cx + (H(i, 2, 464) - .5) * 26 + 2.5 * Math.sin(T / 41 + i * 2.3), aL(Zw) * Zw + 10, aR(Zw) * Zw - 10);
      const fr = Math.floor(T * 14 + i * 3.7) % 10, v = jg ? { jung: 1 } : {};
      if (tA < 0) {                                              // Anflug im Keil, sinkt zur Landestelle
        const f = -tA / FL, ke = Math.min(1, f / .12);
        const X = Xw - din * (f * 230 + r * 4.2 * ke), Z = Zw + f * 380 + sd * r * 3 * ke, hh = .25 + 85 * Math.pow(f, 1.5) + sd * r * .9 * ke;
        const land = f < .05;
        put('schwan', fr, Object.assign({ pose: land ? 'lauf' : 'flug' }, v), X, hh, Z, { flip: din < 0, ny: -.2 });
        if (land) { ring(X, Z, (.05 - f) * FL * .4, .5); put('spritzer', Math.floor(T * 12 + i) % 7, {}, X - din * .5, 0, Z - .1, { em: .3, gross: .9 }); }
        continue;
      }
      if (tA < 7) ring(Xw, Zw, tA, .55);                         // Schleifspur der Landung laeuft aus
      const tb = tB - i * 1.6;                                   // Abflug: einer nach dem anderen
      if (tb > LAUF + FL) continue;
      if (tb > 0) {
        const lauf = tb < LAUF, s = lauf ? tb * tb * .42 : LAUF * LAUF * .42 + (tb - LAUF) * 5, f = lauf ? 0 : (tb - LAUF) / FL;
        const X = Xw + dab * s, Z = Zw + f * 420, hh = lauf ? .1 : .1 + 80 * Math.pow(f, 1.3);
        put('schwan', Math.floor(T * (lauf ? 16 : 14) + i * 3.7) % 10, Object.assign({ pose: lauf ? 'lauf' : 'flug' }, v), X, hh, Z, { flip: dab < 0, ny: -.2 });
        if (lauf) { ring(X, Z, (tb * 2) % 1.5, .35); put('spritzer', Math.floor(T * 13 + i) % 7, {}, X - dab * .6, 0, Z - .1, { em: .3, gross: .8 }); }
        continue;
      }
      if (eisAn(Xw, Zw, -1)) continue;
      const P = 48 + H(i, 3, 464) * 34, tc = (T + H(i, 4, 464) * 60) % P;
      let pose = 'schwimm';
      if (tc < 8 + H(i, 5, 464) * 6) pose = 'gruendel';
      if (i === flatterI && tf > 0 && tf < 4.2) { pose = 'flatter'; ring(Xw, Zw, tf % 1.4, .45); }
      imWasser(Xw, 0, Zw, 'schwan', pose === 'flatter' ? Math.floor(T * 9) % 6 : Math.floor(T * 2 + i) % 12, Object.assign({ pose }, v), { flip: Math.cos(T / 41 + i * 2.3) < 0, ny: .4 });
      if (pose === 'gruendel') ring(Xw - .3, Zw, tc % 3, .25);
    }
  };
  /* ---------- Biber in der Daemmerung: Kopf, V-Welle, manchmal Kellenschlag ---------- */
  const biber = () => {
    const { T, d, h, so, doy } = C;
    if (!zwischen(doy, 70, 320) || H(d, 200, 3) > .65) return;
    if (!(zwischen(h, so.unter - .4, 23.9) || zwischen(h, 3, so.auf + .4))) return;
    const D = 110, swim = 80, k = Math.floor(T / D), t = T - k * D, rechts = H(k, 1, 201) < .5;
    const zr = u => rechts ? 66 + u * 32 : 45 + u * 26, Z0 = zr(H(k, 2, 201)), Z1 = zr(H(k, 3, 201)), w = 4 + 7 * H(k, 4, 201);
    const pos = (Z, f) => (rechts ? aR(Z) * Z - w : aL(Z) * Z + w) + Math.sin(f * 5 + k) * 1.5;
    const fl = pos(Z1, 1) < pos(Z0, 0);
    if (eisAn(pos(Z0, 0), Z0, -3) || eisAn(pos(Z1, 1), Z1, -3)) return;
    if (t > swim) {
      const schlag = H(k, 5, 201) < .35, X1 = pos(Z1, 1);
      if (schlag && t < swim + .8) imWasser(X1, 0, Z1, 'biber', 0, { schlag: 1 }, { flip: fl });
      if (schlag && t < swim + 1.2) put('spritzer', Math.min(6, Math.floor((t - swim) * 5)), {}, X1, 0, Z1, { em: .2 });
      ring(X1, Z1, t - swim, schlag ? 1.3 : .5);
      return;
    }
    const f = t / swim, Z = mix(Z0, Z1, f), X = pos(Z, f), Z2 = mix(Z0, Z1, f + .01), X2 = pos(Z2, f + .01), v = Math.hypot(X2 - X, Z2 - Z) + 1e-4;
    imWasser(X, 0, Z, 'biber', Math.floor(T * 2) % 8, {}, { flip: fl, ny: .3, gross: 1.15 });
    F.kiele.push([X, Z, (X2 - X) / v, (Z2 - Z) / v, 16, .45, .03, .85]);
  };
  /* ---------- Kanu mit Laterne in Sommernaechten ---------- */
  const laternenkanu = () => {
    const { T, d, doy, E } = C;
    if (!zwischen(doy, 155, 255) || H(d, 210, 3) > .3) return;
    const hs = 21.0 + H(d, 211, 3) * .8, w = wetterUm(d, hs); if (!fein(w) || w.wind > .4) return;
    const Z = 95 + H(d, 212, 3) * 30, dir = H(d, 213, 3) < .5 ? 1 : -1, sp = 1.3, t = T - Tum(d, hs), lo = aL(Z) * Z, hi = aR(Z) * Z;
    const X = (dir > 0 ? lo : hi) + dir * sp * t;
    if (t < 0 || X < lo - 3 || X > hi + 3) return;
    imWasser(X, 0, Z, 'kanu', Math.floor(T * 3) % 12, { c: '#8a5a3a', j1: '#5a6a7a', j2: '#7a5a4a' }, { flip: dir < 0 });
    put('laterne', 0, {}, X + dir * 2.1, .62, Z, { em: 1, keinSpiegel: true });
    const dk = smooth(.1, .6, E.dark);
    glut(X + dir * 2.1, .62, Z, .5, .3 * dk, [1, .72, .38], 1);
    glut(X + dir * 2.1, -2.0, Z, .28, (.2 + .06 * Math.sin(C.T * 2.3)) * dk, [1, .74, .4], .26);
    F.kiele.push([X - dir * 2.5, Z, dir, 0, 30, .6, .1, .3]);
  };
  /* ---------- Unter Wasser: Krebse am Grund, eine grosse Seeforelle an der Scheibe ---------- */
  const krebse = () => {
    const { T } = C;
    for (let i = 0; i < 7; i++) {
      const Z = 30.7 + H(i, 1, 240) * 3, x0 = (H(i, 2, 240) - .5) * 2.2 * Z, P = 40 + H(i, 3, 240) * 30, tt = T / P + H(i, 4, 240), k = Math.floor(tt), t = tt - k;
      const xa = x0 + (H(k, i, 241) - .5) * 3, xb = x0 + (H(k + 1, i, 241) - .5) * 3, X = mix(xa, xb, t < .4 ? glatt(t / .4) : 1), b = boden(X, Z);
      if (b > -1.5) continue;
      put('krebs', t < .4 ? Math.floor(T * 8) % 6 : 0, {}, X, b + .01, Z, { mode: 1, flip: xb < xa, gross: 1.8, ny: .6, keinSpiegel: true });
    }
  };
  const seeforelle = () => {
    const { T } = C, D = 210, k = Math.floor(T / D), t = T - k * D;
    if (H(k, 1, 250) > .55 || t > 145) return;
    const dir = H(k, 2, 250) < .5 ? 1 : -1, Z = 30.9 + H(k, 3, 250) * 1.8, X = dir * (-1.2 * Z + .55 * t), hh = -2.2 - H(k, 4, 250) * 3 + .4 * Math.sin(t / 9);
    if (boden(X, Z) > hh - .4) return;
    put('fisch', Math.floor(T * 3) % 8, { art: 'seeforelle' }, X, hh, Z, { mode: 1, flip: dir < 0, ny: .5, keinSpiegel: true, gross: 1.3 });
  };

  /* ---------- Rauhaeutige Gelbbauchmolche an der Scheibe: laufen in Etappen ueber den Grund und steigen alle paar Minuten
     zum Luftholen auf (ein kleiner Ring an der Oberflaeche), dann gleiten sie schraeg wieder hinab ---------- */
  const molche = () => {
    const { T, doy } = C;
    if (!zwischen(doy, 55, 322)) return;
    for (let i = 0; i < 4; i++) {
      const P = 170 + 90 * H(i, 1, 260), tt = T / P + H(i, 2, 260), k = Math.floor(tt), t = (tt - k) * P;
      const Z = 31.2 + H(k, i, 261) * 3.4, x0 = (H(k, i + 9, 261) - .5) * 1.9 * Z, dir = H(k, i + 20, 261) < .5 ? -1 : 1;
      const g0 = boden(x0, Z);
      if (g0 > -2.2) continue;
      const luft = !eisAn(x0, Z, -1), ta = luft ? -g0 / .14 : 0, tb = luft ? 2.5 : 0, v = .035;
      const lauf = tt0 => { const n = Math.floor(tt0 / 10), r = tt0 - n * 10; return (n * 6 + Math.min(r, 6)) * v; };
      const tw0 = Math.max(30, P - ta - tb - 60), xE = x0 + dir * lauf(tw0) * .5;        // Laufstrecke um x0 herum
      const xa = xE + dir * .9, xe = xa + dir * 1.4, ge = boden(xe, Z), td = luft ? Math.max(8, -ge / .2) : 0;
      const tw = Math.max(30, P - ta - tb - td - 12), xA = xE - dir * lauf(tw);
      let X, hh, rot = 0, pose = 'lauf', fr = 0;
      if (t < tw) {                                                      // Etappen ueber den Grund: 6 s laufen, 4 s still
        X = xA + dir * lauf(t); hh = boden(X, Z) + .01; fr = (t % 10) < 6 ? Math.floor(T * 7) % 8 : 0;
      } else if (t < tw + ta) {                                          // Aufstieg, fast senkrecht, der Schwanz schlaegt
        const u = (t - tw) / ta;
        X = xE + dir * .9 * glatt(u); hh = mix(boden(xE, Z) + .02, -.06, glatt(u)); rot = 1.1; pose = 'schwimm'; fr = Math.floor(T * 9) % 8;
      } else if (t < tw + ta + tb) {                                     // Luft holen
        X = xa; hh = -.06; rot = .9; pose = 'schwimm'; fr = Math.floor(T * 4) % 8;
        ring(X + dir * .06, Z, t - tw - ta, .2);
      } else if (t < tw + ta + tb + td) {                                // schraeg hinabgleiten, Beine angelegt
        const u = (t - tw - ta - tb) / td;
        X = mix(xa, xe, u); hh = mix(-.06, ge + .02, u); rot = -.45; pose = 'schwimm'; fr = u < .2 ? Math.floor(T * 6) % 8 : 0;
        if (t - tw - ta < 5) ring(xa + dir * .06, Z, t - tw - ta, .14);
      } else {                                                           // am Grund ausruhen
        X = luft ? xe : xE; hh = boden(X, Z) + .01;
      }
      if (hh < boden(X, Z) - .05) hh = boden(X, Z) + .01;
      put('molch', fr, { pose, rot: Math.round(rot * 8) / 8 }, X, hh, Z, { mode: 1, flip: dir < 0, ny: .5, keinSpiegel: true, gross: 2.6 });
    }
  };

  /* ---------- Grossschuppen-Sauger weiden den Grund ab: ein Stueck schwimmen, Maul auf den Grund, eine Schlammwolke steigt auf ---------- */
  const sauger = () => {
    const { T } = C;
    for (let i = 0; i < 3; i++) {
      const D = 44 + 16 * H(i, 1, 270), tt = T / D + H(i, 2, 270), k = Math.floor(tt), t = tt - k;
      if (H(k, i, 272) > .75) continue;
      const pt = kk => { const Z = 31.4 + H(kk, i, 271) * 3.8, X = (H(kk, i + 7, 271) - .5) * 1.9 * Z; return [X, Z]; };
      const A = pt(k), B = pt(k + 1), j = Math.floor(t * 4), r = t * 4 - j;
      const pr = (j + glatt(Math.min(1, r / .55))) / 4, X = mix(A[0], B[0], pr), Z = mix(A[1], B[1], pr), g = boden(X, Z);
      if (g > -2 || boden(A[0], A[1]) > -2 || boden(B[0], B[1]) > -2) continue;
      const fl = B[0] < A[0], weid = r > .6, dip = weid ? Math.sin((r - .6) / .4 * PI) : 0;
      const ein = smooth(0, .04, t) * smooth(1, .96, t);
      put('sauger', Math.floor(T * (weid ? 3 : 7) + i * 3) % 10, { rot: weid ? -.375 : 0 }, X, g + .14 - .05 * dip, Z, { mode: 1, flip: fl, ny: .5, keinSpiegel: true, gross: 1.6, alpha: ein });
      if (r > .7) {                                                     // die Schlammwolke vom letzten Weiden steigt und verweht
        const a = (r - .7) * D / 4, xn = X + (fl ? -.45 : .45);
        put('rauch', 0, { c: '#a89e7c' }, xn + a * .05, g + .04 + a * .06, Z - .05, { mode: 1, keinSpiegel: true, gross: .22 + a * .16, alpha: .75 * smooth(0, .3, a) * smooth(3.2, 1, a), ny: .5 });
      }
    }
  };

  /* ---------- Sonnenbarsche stehen im Sommer zwischen den Laichkraut-Horsten an der Scheibe: kurzer Spurt, dann wieder stillstehen ---------- */
  let BARSCH = null;
  const sonnenbarsche = () => {
    const { T, doy, h, so } = C;
    if (!zwischen(doy, 125, 282) || C.eisR > 0) return;
    if (!BARSCH) {
      BARSCH = [];
      for (let j = 0; j < 600 && BARSCH.length < 7; j++) {
        const Z = 30.9 + H(j, 1, 280) * 2.2, X = (H(j, 2, 280) - .5) * 2.3 * Z, g = boden(X, Z);
        if (g < -2.5 && g > -12 && KW.noise(X * .07 + 30, Z * .07, 552) > .58 && !BARSCH.some(b => Math.abs(b[0] - X) < 3)) BARSCH.push([X, Z, g]);
      }
    }
    const ruhe = h < so.auf - .2 || h > so.unter + .4;                  // nachts stehen sie still dicht ueber dem Grund
    for (let i = 0; i < BARSCH.length; i++) {
      const [X0, Z0, g] = BARSCH[i], D = 6 + 6 * H(i, 3, 281), tt = T / D + H(i, 4, 281), k = Math.floor(tt), t = tt - k;
      const at = kk => ruhe ? [X0 + (H(i, 6, 282) - .5), g + .25, Z0] : [X0 + (H(kk, i, 282) - .5) * 1.8, g + .5 + H(kk, i + 5, 282) * 1.6, Z0 + (H(kk, i + 9, 282) - .5) * .6];
      const A = at(k), B = at(k + 1), m = smooth(0, .16, t), dart = t < .16 && !ruhe;
      const X = mix(A[0], B[0], m) + .025 * Math.sin(T * 1.3 + i * 2), hh = mix(A[1], B[1], m) + .018 * Math.sin(T * .9 + i * 3), Z = mix(A[2], B[2], m);
      const fl = Math.abs(B[0] - A[0]) > .08 ? B[0] < A[0] : H(k, i, 283) < .5;
      put('sonnenbarsch', Math.floor(T * (dart ? 14 : ruhe ? 2 : 5) + i * 2) % 6, {}, X, hh, Z, { mode: 1, flip: fl, ny: .5, keinSpiegel: true, gross: 2.5 });
    }
  };

  /* ---------- Taucher im versunkenen Wald ---------- */
  const taucher = () => {
    const { T, d, doy, h, E } = C;
    if (!zwischen(doy, 150, 275)) return;
    for (const [nr, hs] of [[0, 10.6 + H(d, 80, 3)], [1, 21.8 + H(d, 81, 3) * .6]]) {
      if (H(d, 82 + nr, 3) > (nr ? .18 : .32) || !fein(wetterUm(d, hs))) continue;
      const t0 = Tum(d, hs), sp = .32, dir = H(d, 84 + nr, 3) < .5 ? 1 : -1;
      for (let i = 0; i < 2; i++) {
        const Z = 36 + i * 4.5 + H(d, 86 + i, 3) * 3, t = T - t0 - i * 9, X = -dir * 1.3 * Z + dir * sp * t;
        if (t < 0 || Math.abs(X) > 1.32 * Z) continue;
        const pos = tt => { const x = -dir * 1.3 * Z + dir * sp * tt; return [x, -4.8 - i * 1.2 + .7 * Math.sin(tt / 9 + i) + .4 * Math.sin(tt / 3.1), Z + .8 * Math.sin(tt / 13 + i)]; };
        const [x, hh, z] = pos(t);
        put('taucher', Math.floor(T * 3 + i * 4) % 10, { flasche: i ? '#d8c030' : '#c84a3a', flosse: i ? '#e0c020' : '#2a6aa8' }, x, hh, z, { mode: 1, flip: dir < 0, keinSpiegel: true });
        const lampe = .14 + .5 * smooth(.1, .7, E.dark);
        glut(x + dir * .8, hh - .15, z, nr ? 1.6 : 1.1, lampe * (nr ? 1 : .6), [.75, .9, 1], 1);
        // Atemblasen steigen auf
        const P = 3.6, k0 = Math.floor((t + i) / P);
        for (let j = 0; j < 4; j++) {
          const kb = k0 - j, tb = kb * P - i; if (tb < 0) continue;
          const [bx, bh, bz] = pos(tb), age = t - tb, yy = bh + .3 + .75 * age;
          if (yy < -.1) for (let q = 0; q < 3; q++) put('blase', 0, { g: .7 + q * .35 }, bx + dir * .55 + .12 * Math.sin(age * 4 + q * 2) + q * .05, yy + q * .13, bz, { mode: 1, keinSpiegel: true });
          else ring(bx + dir * .55, bz, (yy + .1) / .75, .35);
        }
      }
    }
  };
  /* ---------- Die Quelle am Grund ---------- */
  const quelle = () => {
    const { T } = C, g = boden(QUELLE[0], QUELLE[1]), P = 1.25;
    const k0 = Math.floor(T / P);
    for (let j = 0; j < 22; j++) {
      const k = k0 - j, age = T - k * P, yy = g + .1 + .42 * age;
      const x = QUELLE[0] + (H(k, 1, 91) - .5) * 1.4 + .08 * Math.sin(age * 3 + k), z = QUELLE[1] + (H(k, 2, 91) - .5) * 1.0;
      if (yy < -.05) put('blase', 0, { g: .6 + H(k, 3, 91) * .5 }, x, yy, z, { mode: 1, keinSpiegel: true });
      else if (yy < 1.5) ring(x, z, (yy + .05) / .42, .2);
    }
  };

  /* ---------- Rehe am rechten Ufer ---------- */
  const REHWEG = [[138, 118], [112, 104], [96, 96], [84.2, 91.6]];
  const rehe = () => {
    const { T, d, h, so, E, doy } = C;
    if (E.snow > .6) return;
    for (const [nr, hs] of [[0, so.auf - .4 + H(d, 100, 3) * .6], [1, so.unter - 1.0 + H(d, 101, 3) * .5]]) {
      if (H(d, 102 + nr, 3) > .5) continue;
      const t0 = Tum(d, hs), Lw = wegLaenge(REHWEG), sp = .55, gehen = Lw / sp, bleib = 140;
      const kitz = zwischen(doy, 150, 265);
      for (let i = 0; i < (kitz ? 2 : 1); i++) {
        const t = T - t0 - i * 3.5;
        if (t < 0 || t > gehen * 2 + bleib + 20) continue;
        let s, pose = 'geh', fl = true, fr = Math.floor(T * 5 + i * 3) % 8;
        if (t < gehen) { s = t * sp; const pz = Math.floor(t / 15); if (H(pz, 103, d) < .35 && (t % 15) > 9) { pose = 'aes'; s = (pz * 15 + 9) * sp; } }
        else if (t < gehen + bleib) { s = Lw - (i ? 1.8 : 0); pose = (t - gehen) % 40 < 26 ? 'trink' : 'steh'; fr = Math.floor(T * 1.5) % 6; }
        else { s = Math.max(0, Lw - (t - gehen - bleib) * sp * 1.4); fl = false; }
        const [X, Z] = aufWeg(REHWEG, s);
        put('reh', fr, { pose, kitz: i === 1 ? 1 : 0 }, X + (i ? .9 : 0), land(X + (i ? .9 : 0), Z + (i ? -.6 : 0)), Z + (i ? -.6 : 0), { flip: fl, ny: .3 });
      }
    }
  };
  /* Maultierhirsche queren im Hochwinter den zugefrorenen See: ein Trupp im Gaensemarsch im graubraunen Winterfell, haelt
     alle 53 s kurz an und sichert; im Schnee bleibt bis Mitternacht eine Trittspur (uSpur2) */
  const REHEIS_Q = new URLSearchParams(location.search).get('reheis');
  const reheEis = () => {
    const { T, d, doy, so } = C;
    if (REHEIS_Q === null && (!(doy > 335 || doy < 65) || H(d, 1, 471) > .35)) return;
    const Z0 = 92 + H(d, 2, 471) * 90, Z1 = Z0 + (H(d, 3, 471) - .3) * 90, re = H(d, 4, 471) < .5;
    const XA = aL(Z0) * Z0 + 2, XB = aR(Z1) * Z1 - 2;
    const [xs, zs, xe, ze] = re ? [XA, Z0, XB, Z1] : [XB, Z1, XA, Z0];
    if (!eisAn(xs, zs, 4) || !eisAn(xe, ze, 4) || !eisAn((xs + xe) / 2, (zs + ze) / 2, 4)) return;
    const Lw = Math.hypot(xe - xs, ze - zs), sp = 1.25, n = 3 + Math.floor(H(d, 7, 471) * 5);
    const hs = H(d, 5, 471) < .5 ? so.auf + .3 + H(d, 6, 471) * 1.5 : so.unter - 2.8 + H(d, 6, 471) * 1.5;
    const t = REHEIS_Q !== null ? +REHEIS_Q : T - Tum(d, hs);
    if (t < 0) return;
    const geh = t - 8 * Math.floor(t / 53) - clamp(t % 53 - 45, 0, 8), steht = t % 53 > 45;
    const sV = Math.min(geh * sp, Lw);
    F.spur2 = [xs, zs, xs + (xe - xs) * sV / Lw, zs + (ze - zs) * sV / Lw];
    for (let i = 0; i < n; i++) {
      const s = geh * sp - i * 3.4 - H(i, 8, 471) * 2.5 * Math.min(i, 1);
      if (s < -10 || s > Lw + 12) continue;                      // kommen aus dem Uferwald und verschwinden wieder darin
      const f = s / Lw, X = xs + (xe - xs) * f + Math.sin(s * .07 + i) * .8, Z = zs + (ze - zs) * f;
      const al = clamp((s + 10) / 8, 0, 1) * clamp((Lw + 12 - s) / 8, 0, 1);
      const fr = steht ? Math.floor(T * 1.5 + i) % 6 : Math.floor(T * 5 + i * 3) % 8;
      put('reh', fr, { pose: steht && (i + Math.floor(t / 53)) % 3 === 0 ? 'aes' : steht ? 'steh' : 'geh', winter: 1 }, X, s < 0 || s > Lw ? land(X, Z) : .06, Z, { flip: xe < xs, ny: .3, alpha: al });
    }
  };

  /* ---------- Wapiti-Rudel am fernen Ufer (600 m): in der Daemmerung treten sie aus dem Wald, aesen, trinken, waten, ziehen weiter ---------- */
  const WZ = 598.6;
  const WAPITI_Q = (q => q === null ? null : +q)(new URLSearchParams(location.search).get('wapiti'));
  const wapiti = () => {
    const { T, d, so, E, doy } = C;
    if (E.rain > .5) return;
    for (const [nr, hs] of [[0, so.auf - .7 + H(d, 110, 3) * .5], [1, so.unter - 1.7 + H(d, 111, 3) * .5]]) {
      if (C.wapitiTest === undefined ? H(d, 112 + nr, 3) > .42 : nr > 0) continue;
      const t0 = C.wapitiTest !== undefined ? C.wapitiTest : Tum(d, hs), v = d * 2 + nr;
      if (T < t0 || T > t0 + 280) continue;
      const nahHaus = H(v, 1, 640) < .35, uc = nahHaus ? 738 + H(v, 2, 640) * 30 : 800 + H(v, 2, 640) * 190;
      const Xc = (uc - R.C.CX0) / R.C.F0 * WZ, dir = H(v, 3, 640) < .5 ? 1 : -1;
      const n = 4 + Math.floor(H(v, 4, 640) * 5), kalbZeit = zwischen(doy, 150, 262);
      const bulle = zwischen(doy, 245, 300) ? H(v, 5, 640) < .8 : H(v, 5, 640) < .15, eis = eisAn(Xc, WZ - 3, 0);
      const herde = [];                                                       // Kuehe vorneweg, Kaelber hinter der Mutter, der Bulle zuletzt
      for (let i = 0; i < n; i++) {
        const tx = Xc + (H(v, 10 + i, 641) - .5) * 22, wat = !eis && H(v, 50 + i, 641) < .3;
        const tz = wat ? WZ - 3.2 : WZ + H(v, 30 + i, 641) * 2.2 - .6;
        herde.push({ tx, tz, wat });
        if (kalbZeit && H(v, 70 + i, 641) < .55) herde.push({ kalb: 1, tx: tx - dir * (1.2 + H(v, 90 + i, 641) * 1.5), tz: wat ? WZ - .2 : tz + .4, wat: false });
      }
      if (bulle) herde.push({ bulle: 1, tx: Xc + (H(v, 6, 640) - .5) * 26, tz: WZ + 1.2, wat: false });
      C.wapitiDa = (C.wapitiDa || 0) + herde.length;
      const ende = t0 + 150;
      herde.forEach((a, i) => {
        const ti = t0 + i * 2.8, t = T - ti, sx = a.tx - dir * 28, sz = WZ + 1.4, ex = a.tx + dir * 32;
        const Dw = Math.hypot(a.tx - sx, a.tz - sz) / .9, Dl = Math.hypot(ex - a.tx, sz - a.tz) / .9, tl = T - (ende + i * 2.8);
        if (t < 0 || tl > Dl) return;
        let X, Z, pose = 'geh', fl = dir < 0, al = 1, fr = Math.floor(T * 4 + i * 3) % 8;
        if (t < Dw) { const f = t / Dw; X = mix(sx, a.tx, f); Z = mix(sz, a.tz, f); al = smooth(0, 5, t); }
        else if (tl < 0) {
          const sl = Math.floor((t - Dw) / 11 + H(v, 110 + i, 641) * 3), r = H(sl, i, v);
          X = a.tx + dir * .04 * (t - Dw); Z = a.tz;
          pose = a.wat ? (r < .55 ? 'trink' : 'steh') : (r < .55 ? 'aes' : r < .85 ? 'steh' : (a.tz < WZ ? 'trink' : 'aes'));
          if (a.kalb && r > .8) pose = 'trink';
          fl = H(sl >> 1, i + 7, v) < .5; fr = Math.floor(T * 1.2 + i) % 6;
        } else { const f = tl / Dl, X0 = a.tx + dir * .04 * (ende + i * 2.8 - ti - Dw); X = mix(X0, ex, f); Z = mix(a.tz, sz, f); al = 1 - smooth(Dl - 5, Dl, tl); }
        const nass = Z < WZ - .3, hh = nass ? mix(.1, -.55, smooth(WZ - .3, WZ - 2.6, Z)) : .1;
        const vv = { pose }; if (a.kalb) vv.kalb = 1; if (a.bulle) vv.bulle = 1;
        const o = { flip: fl, ny: .3, gross: 1.6, em: -1, alpha: al < 1 ? al : undefined };
        if (nass) imWasser(X, hh, Z, 'wapiti', fr, vv, o); else put('wapiti', fr, vv, X, hh, Z, o);
        if (nass && (pose === 'trink' || pose === 'geh')) ring(X + (fl ? -1 : 1) * (pose === 'trink' ? 1.9 : 0), Z, (T + i * 1.3) % 3, pose === 'trink' ? .35 : .55);
        if (pose !== 'aes' && pose !== 'trink') atem(X, hh, Z, fl, 1.75 * (a.kalb ? .6 : 1), 3.2 * (a.kalb ? .6 : 1), v * 31 + i);
      });
    }
  };

  /* ---------- Rotfuchs: maust in der Daemmerung auf der Wiese vor der Huette, im Schneewinter auch mittags ---------- */
  const fuchsOrt = (v, k) => {
    const Z = 72 + H(v, k, 621) * 8.5, lo = aR(Z) * Z + 3, hi = Z * 1.1;
    let X = mix(lo, hi, H(v, k + 40, 621));
    for (let i = 0; i < 6 && land(X, Z) < .05; i++) X += 1.5;
    return [X, Z];
  };
  const fuchsPlan = v => {                                       // Abschnitte eines Besuchs: [Dauer, Art, von, nach, Erfolg]
    const S = [], n = 3 + Math.floor(H(v, 1, 622) * 4);
    let p = fuchsOrt(v, 0); const ein = [p[1] * 1.2, p[1] + 2];
    S.push([Math.hypot(p[0] - ein[0], p[1] - ein[1]) / 1.5, 'trab', ein, p]);
    for (let k = 1; k <= n; k++) {
      const q = fuchsOrt(v, k);
      S.push([Math.hypot(q[0] - p[0], q[1] - p[1]) / .35 + .5, 'schleich', p, q]);
      S.push([3.5 + H(v, k, 623) * 4, 'lausch', q, q]);
      const dir = H(v, k, 624) < .5 ? -1 : 1, z = [q[0] + dir * 1.5, q[1] + (H(v, k, 625) - .5)];
      S.push([.85, 'sprung', q, z]);
      S.push([1.3, 'stoss', z, z]);
      const ok = H(v, k, 626) < .38;
      S.push([ok ? 6 + H(v, k, 627) * 4 : 2 + H(v, k, 627) * 2, ok ? 'fress' : 'lausch', z, z, ok]);
      p = z;
    }
    if (H(v, 3, 622) < .5) S.push([8 + H(v, 4, 622) * 8, 'sitz', p, p]);
    const aus = [p[1] * 1.2, p[1] - 3];
    S.push([Math.hypot(p[0] - aus[0], p[1] - aus[1]) / 1.6, 'trab', p, aus]);
    return S;
  };
  const fuchs = () => {
    const { T, d, so, E } = C;
    const schnee = E.snow > .3;
    for (const [nr, hs] of [[0, so.auf - .2 + H(d, 600, 3) * 1.4], [1, so.unter - 1.9 + H(d, 601, 3) * 1.4], [2, 11.2 + H(d, 602, 3) * 2]]) {
      if (H(d, 603 + nr, 3) > (nr === 2 ? (schnee ? .55 : 0) : .38)) continue;
      const v = d * 3 + nr, S = fuchsPlan(v);
      let t = T - Tum(d, hs);
      if (t < 0) continue;
      let i = 0; while (i < S.length && t >= S[i][0]) { t -= S[i][0]; i++; }
      if (i >= S.length) continue;
      const [dur, art, a, b, ok] = S[i], f = clamp(t / dur, 0, 1);
      let X = mix(a[0], b[0], art === 'sprung' ? f : glatt(f)), Z = mix(a[1], b[1], f), hh = land(X, Z), rot = 0, cut = 0, pose = art, fr = 0;
      const fl = b[0] < a[0] || (a[0] === b[0] && H(v, i, 628) < .5);
      if (art === 'trab') fr = Math.floor(T * 16) % 8;                 // Schrittfrequenz passend zum Tempo: Pfoten rutschen nicht
      else if (art === 'schleich') fr = Math.floor(T * 8) % 8;
      else if (art === 'lausch') fr = Math.floor(T * 1.3) % 6;
      else if (art === 'sprung') { hh += 3.2 * .8 * f * (1 - f); rot = Math.round(mix(.45, -1.1, f) * 10) / 10; }
      else if (art === 'stoss') { rot = -1.2; hh -= schnee ? .22 : .08; if (t < .45) put('spritzer', Math.min(6, Math.floor(t * 14)), {}, X + (fl ? -.35 : .35), land(X, Z), Z - .05, { em: .15, gross: schnee ? 1 : .5 }); }
      if (art === 'stoss') cut = R.YH + R.F * (R.C.EH - land(X, Z) - .02) / Z;   // Kopf und Brust stecken im Schnee oder im Gras
      const s = put('fuchs', fr, { pose, rot, maus: art === 'fress' && ok ? 1 : 0 }, X, hh, Z, { flip: fl, ny: .3, gross: 1.15, cut });
      if (s && art !== 'stoss') atem(X, hh, Z, fl, .5, art === 'fress' ? .1 : .4, 77 + nr);
      if (s) C.fuchsDa = art;
    }
  };

  /* ---------- Voegel ---------- */
  const fischadler = () => {
    const { T, d, h, so, doy } = C;
    const winter = !zwischen(doy, 90, 285), art = winter ? 'seeadler' : 'fischadler';
    if ((winter && (H(d, 190, 3) > .7 || C.adlerSitzt || C.adlerFrisst)) || h < so.auf + 1 || h > so.unter - 1) return;
    const P = 300, k = Math.floor(T / P), t = T - k * P;
    const cx = (H(k, 2, 111) - .5) * 150, cz = 130 + H(k, 3, 111) * 50, rr = 45, hh = 34;
    const kreis = tt => { const a = tt / 70 * 2 * PI + k; return [cx + Math.cos(a) * rr, hh + 3 * Math.sin(tt / 9), cz + Math.sin(a) * rr * .35, -Math.sin(a)]; };
    const k190 = kreis(190), em = eisMorgen(d), stoss = H(k, 1, 111) < .45 && !(em > 0 && R.eisKante(k190[0] + 18, Math.max(60, k190[2] - 25), em) > -4);
    let X, Y, Z, fr = Math.floor(T * 2) % 8, pose = 'segel', fisch = 0, dir;
    if (!stoss || t < 190) { [X, Y, Z, dir] = kreis(t); if (Math.floor(t / 11) % 3 === 0) fr = Math.floor(T * 8) % 8; }
    else {
      const [x0, y0, z0] = kreis(190), zx = x0 + 18, zz = Math.max(60, z0 - 25);
      if (t < 199) { const f = (t - 190) / 9; X = mix(x0, zx, f); Y = mix(y0, .2, f * f); Z = mix(z0, zz, f); pose = 'stoss'; }
      else if (t < 201) { X = zx; Y = .1; Z = zz; pose = 'stoss'; }
      else { const f = (t - 201) / 40; X = zx - f * 260; Y = .3 + f * 40; Z = zz + f * 60; fr = Math.floor(T * 7) % 8; fisch = 1; }
      ring(zx, zz, t - 199, 1.0); dir = -1;
      if (t > 199 && t < 200.2) put('spritzer', Math.floor((t - 199) * 6), {}, zx, 0, zz, { em: .3 });
    }
    put(art, fr, { pose, fisch }, X, Y, Z, { flip: dir < 0, ny: -.2 });
  };
  const eisvogel = () => {
    const { T, d, h, E } = C;
    if (C.adlerSitzt) { const [AX, AH, AZ] = AST; put('seeadler', 0, { pose: 'sitz' }, AX - .04, AH + .02, AZ - .2, { flip: H(d, 192, 3) < .5, ny: .3 }); return; }
    if (E.rain > .3 || H(d, 120, 3) > .7 || eisAn(AST[0] + 2.4, AST[2] - .2, -4)) return;
    if (!(zwischen(h, 6.4, 10.4) || zwischen(h, 16, 19.4))) return;
    const P = 38, k = Math.floor(T / P), t = T - k * P, stoss = H(k, 121, 3) < .3;
    const [AX, AH, AZ] = ZWEIG;                                    // sitzt auf dem unteren Aststummel
    if (stoss && t > 20 && t < 26) {
      const f = (t - 20) / 6, ziel = AX + 2.4, x = f < .5 ? mix(AX, ziel, f * 2) : mix(ziel, AX, (f - .5) * 2), y = f < .5 ? mix(AH + .1, 0, (f * 2) ** 2) : mix(0, AH + .1, 1 - (1 - (f - .5) * 2) ** 2);
      put('eisvogel', Math.floor(T * 14) % 4, { pose: 'flieg' }, x, y, AZ - .2, { flip: f > .5 });
      ring(ziel, AZ - .2, t - 23, .5);
    } else put('eisvogel', 0, {}, AX, AH + .04, AZ - .2, { flip: (k % 2) === 1, ny: .3 });
  };
  /* ---------- Heissluftballone: an ruhigen Sommermorgen steigen 1-4 Ballone 1-2 km entfernt hinter den fernen Huegeln auf, treiben
     mit dem Wind, gluehen in der Daemmerung bei jedem Brennerstoss auf und spiegeln sich im glatten See; nach 4 Minuten landen sie ---------- */
  const BALLON_Q = new URLSearchParams(location.search).get('ballon');
  const ballone = () => {
    const { T, d, so, doy, E } = C;
    let t;
    if (BALLON_Q !== null) t = +BALLON_Q;
    else {
      if (!zwischen(doy, 140, 275) || H(d, 1, 501) > .45) return;
      const w = wetterUm(d, so.auf); if (w.rain > .05 || w.wind > .35) return;
      t = T - Tum(d, so.auf - .5);
    }
    if (t < 0 || t > 340 || E.rain > .15) return;
    const n = 1 + Math.floor(H(d, 2, 501) * 4), wd = H(d, 3, 501) < .5 ? 1 : -1, dk = smooth(.05, .5, E.dark), DAU = 240;
    for (let i = 0; i < n; i++) {
      const ti = t - i * (9 + H(d, 10 + i, 501) * 25);
      if (ti < 0 || ti > DAU) continue;
      const Z = 1100 + H(d, 20 + i, 501) * 900, X = ((H(d, 30 + i, 501) - .5) * 1.9 - wd * .15) * Z + wd * (2.2 + H(d, 40 + i, 501) * 2) * ti;
      const hc = 55 + H(d, 50 + i, 501) * 110, auf = glatt(clamp(ti / 55, 0, 1)), ab = glatt(clamp((DAU - ti) / 45, 0, 1));
      const y = -8 + (hc + 8) * Math.min(auf, ab) + 9 * Math.sin(ti / 31 + i * 2) * auf * ab;
      const P = ti < 55 ? 7 : 26 + 6 * H(d, 60 + i, 501), brenn = ((ti + i * 5.3) % P) < (ti < 55 ? 3.2 : 3.8) && ab > .3;
      put('ballon', 0, { c: Math.floor(H(d, 70 + i, 501) * 4), brenn: brenn ? 1 : 0 }, X, y, Z, { em: -1, ny: .2 });
      if (brenn && dk > .05) glut(X, y + 3, Z, 9, .25 * dk, [1, .6, .26], 1);
    }
  };
  /* ---------- Helmspecht: ganzjaehrig, an den meisten Tagen 2-4 Besuche am toten Stamm vorn (links am Stamm, gegenueber dem
     Eisvogelast). Kommt im Bogenflug, hakt sich an, hupft in Rucken hoch, hackt in Serien; Spaene fallen ins Wasser ---------- */
  const SPECHT_Q = new URLSearchParams(location.search).get('specht');
  const SNAG = [0.26 * 34, 34], snagR = y => .3 * (1 - .38 * clamp(y / 2.7, 0, 1));   // wie stamm(... r .3, verj .38, 2.7 m) in bake/backe.py
  const specht = () => {
    const { T, d, so, E } = C;
    if (C.adlerSitzt || E.rain > .45 || E.wind > .8) return;
    let t = -1, D = 0, v = 0;
    if (SPECHT_Q !== null) { t = +SPECHT_Q; D = 150; v = 3; }
    else {
      if (H(d, 1, 491) > .72) return;
      const n = 2 + Math.floor(H(d, 2, 491) * 3), span = so.unter - so.auf - 2.4;
      for (let i = 0; i < n; i++) {
        const hs = so.auf + 1 + span * (i + .15 + H(d, 10 + i, 491) * .7) / n, Di = 80 + H(d, 20 + i, 491) * 70, ti = T - Tum(d, hs);
        if (ti >= 0 && ti < Di) { t = ti; D = Di; v = d * 8 + i; break; }
      }
      if (t < 0) return;
    }
    if (t >= D) return;
    const [X0, Z] = SNAG, ZB = Z - .05, m = H(v, 1, 492) < .5 ? 1 : 0, y0 = .75 + H(v, 2, 492) * .35;
    const flugFr = () => Math.floor(T * 10) % 7 < 4 ? Math.floor(T * 15) % 4 : 4;             // Bogenflug: ein paar Schlaege, dann Fluegel anlegen
    const hupf = j => H(v, j, 493) < .42;
    const tA = 8, tB = D - 7, xr = y => X0 - snagR(y) - .05;
    // Hoehe am Stamm am Ende der Kletterei (fuer den Abflug) und jetzt
    const amStamm = tt => {
      const j = Math.floor(tt / 5), ts = tt - j * 5; let y = y0;
      for (let i = 0; i < j; i++) if (hupf(i) && y < 2.25) y += .18;
      return { j, ts, y, hop: hupf(j) && y < 2.25 };
    };
    if (t < tA) {                                                    // Anflug von links hinten, zuletzt bremsen
      const f = t / tA, e2 = 1 - (1 - f) * (1 - f), X = mix(X0 - 26, xr(y0), e2), Zf = mix(Z + 12, ZB, e2);
      const y = mix(4.2, y0, e2) + .28 * Math.sin(f * Math.PI * 6) * (1 - f);
      put('specht', f > .9 ? Math.floor(T * 15) % 4 : flugFr(), { pose: 'flug' }, X, y, Zf, { flip: false, ny: .3 });
      return;
    }
    if (t >= tB) {                                                   // Abflug: faellt ab, dann nach links in den Wald
      const st = amStamm(tB - tA), f = (t - tB) / (D - tB), X = mix(xr(st.y), X0 - 30, f * f), y = st.y - .6 * Math.sin(Math.min(f * 3, 1) * Math.PI / 2) + f * f * 5;
      put('specht', flugFr(), { pose: 'flug' }, X, y + .28 * Math.sin(f * Math.PI * 5) * f, mix(ZB, Z + 20, f * f), { flip: true, ny: .3 });
      return;
    }
    const st = amStamm(t - tA), ts = st.ts;
    let y = st.y, fr = 2;
    if (st.hop) {
      const h1 = clamp((ts - .4) / .15, 0, 1), h2 = clamp((ts - 1.1) / .15, 0, 1);
      y += .09 * (h1 + h2);
      fr = (h1 > 0 && h1 < 1) || (h2 > 0 && h2 < 1) ? 3 : ts > 2.6 && ts < 3.4 ? 0 : 2;
    } else {
      if (ts < 3.2) fr = Math.floor(ts * 18) % 2;                     // Trommelserie
      for (let c = 0; c < 6; c++) {                                   // Spaene: alle 0,55 s einer, fallen bis aufs Wasser
        const tc = c * .55 + H(v * 31 + st.j, c, 494) * .3; if (tc > 3.2) break;
        const a = ts - tc; if (a < 0) continue;
        const vx = -(.3 + H(v * 31 + st.j, c + 9, 494) * .6), vy = H(v * 31 + st.j, c + 19, 494) * .7, hy = y + .3;
        const yc = hy + vy * a - 4.9 * a * a, xc = xr(y) + .1 + vx * a;
        if (yc > 0) put('span', 0, {}, xc, yc, ZB - .08, {});
        else if (!(C.eisR > 0 && eisAn(xc, Z, -.3))) { const tl = (vy + Math.sqrt(vy * vy + 19.6 * hy)) / 9.8; ring(X0 - snagR(y) - .05 + .1 + vx * tl, Z - .3, a - tl, .12); }
      }
    }
    put('specht', fr, { pose: 'kletter', m }, xr(y), y, ZB, { flip: false, ny: .3 });
  };
  /* ---------- Libellen: an warmen Sommertagen patrouillieren sie vorn ueber dem Wasser: stehen in der Luft, schiessen weiter, legen Eier ---------- */
  const libellen = () => {
    const { T, d, h, doy, E } = C;
    if (!zwischen(doy, 150, 285) || !zwischen(h, 9.6, 18.2) || E.rain > .05 || E.wind > .45 || E.over > .5 || C.eisR > 0) return;
    if ((E.w ? E.w.temp : 18) < 15) return;
    const n = 2 + Math.floor(H(d, 130, 3) * 4);
    for (let i = 0; i < n; i++) {
      const art = doy > 225 ? (H(d, 131 + i, 3) < .7 ? 1 : 0) : (H(d, 131 + i, 3) < .55 ? 0 : 2);
      const cx = -10 + H(d, 140 + i, 3) * 34, cz = 31.5 + H(d, 150 + i, 3) * 6, P = 1.3 + H(d, 160 + i, 3) * .9;
      const pt = k => [cx + (H(k, i, 170) - .5) * 4.4, .25 + H(k, i, 171) * 1.1, cz + (H(k, i, 172) - .5) * 3];
      const tt = T / P + i * .37, k = Math.floor(tt), ts = (tt - k) * P;
      const a = pt(k - 1), b = pt(k), g = Math.min(1, ts / .22), e2 = g * g * (3 - 2 * g);
      let X = mix(a[0], b[0], e2), y = mix(a[1], b[1], e2), Z = mix(a[2], b[2], e2);
      if (g >= 1) { X += .03 * Math.sin(T * 7 + i); y += .025 * Math.sin(T * 5.3 + i * 2); }
      if (art !== 2 && H(k, i, 173) < .14 && ts > .22) {                     // Eiablage: tippt mit dem Hinterleib aufs Wasser
        const q = Math.min(1, (ts - .22) / .5); y = mix(y, .02, Math.sin(Math.PI * q));
        if (ts > .47) ring(b[0] - .04, b[2], ts - .47, .2);
      }
      put('libelle', Math.floor(T * 30 + i) % 4, { art }, X, y, Z, { flip: b[0] < a[0], gross: 3, ny: .5 });
    }
  };
  /* Sommerabend auf der Veranda: nach Sonnenuntergang kommt Ruth aus der Tuer, setzt sich unter der Lichterkette in den
     Schaukelstuhl, der Hund schlaeft ihr zu Fuessen; vor dem Zubettgehen geht sie wieder hinein */
  const VERANDA_Q = new URLSearchParams(location.search).get('veranda');
  const veranda = () => {
    const { T, d, h, so, doy, E } = C;
    if (R.side !== 'R' || (VERANDA_Q === null && (!zwischen(doy, 140, 262) || H(d, 60, 3) > .62 || E.w.temp < 11 || E.rain > .15))) return;
    const bett = 22.1 + H(d, 2, 3) * 1.5, a = so.unter + .1 + H(d, 61, 3) * .3, b = Math.min(a + 1.0 + H(d, 62, 3) * 1.2, bett - .35);
    if (b - a < .5 || !zwischen(h, a, b) || (VERANDA_Q === null && !fein(wetterUm(d, a)))) return;
    const TUER = [84.2, 81.95], STUHL = [82.45, 81.32], t = T - Tum(d, a), tE = Tum(d, b) - T, L = Math.hypot(TUER[0] - STUHL[0], TUER[1] - STUHL[1]), dau = L / .8;
    const fr8 = Math.floor(T * 7) % 8;
    if (t < dau) { const q = t / dau; mensch(RUTH, 'geh', fr8, mix(TUER[0], STUHL[0], q), mix(TUER[1], STUHL[1], q), true); }
    else if (tE < dau) { const q = tE / dau; mensch(RUTH, 'geh', fr8, mix(TUER[0], STUHL[0], q), mix(TUER[1], STUHL[1], q), false); }
    else mensch(RUTH, 'sitz', Math.floor(T * .7) % 16, STUHL[0], STUHL[1], true);
    if (t > dau * .6 && tE > dau * .6) { const HX = 83.05, HZ = 81.05; put('hund', Math.floor(T * 2) % 8, { pose: Math.sin(T / 23) > .4 ? 'lieg' : 'schlaf', wedel: 0 }, HX, land(HX, HZ), HZ, { flip: true, ny: .3, gross: 1.15 }); }
  };
  /* Purpurschwalben am Schwalbenhaus: sitzen auf der Leiste, schluepfen ins Flugloch, drehen Runden ueber Wiese und Ufer */
  const purpurschwalben = () => {
    const { T, h, doy, E } = C, SH = KS.W3 && KS.W3.orte && KS.W3.orte.schwalbenhaus;
    if (!SH || !zwischen(doy, 100, 215) || !zwischen(h, 6.4, 20.4) || E.rain > .5 || R.side !== 'R') return;
    const [hx0, hy0, hz0, W2, D2] = SH;
    for (let i = 0; i < 5; i++) {
      const P = 11 + i * 3.3, tt = T / P + H(i, 7, 401), k = Math.floor(tt), s = tt - k;
      const st = i % 2, fx = (i % 3 - 1) * .2, px = hx0 + fx, py = hy0 + .03 + st * .34 + .02, pz = hz0 - D2 / 2 - .07;
      const sitzt = s < .32, drin = s > .26 && s < .32 && H(k, i, 402) < .5;
      if (sitzt) { if (!drin) put('schwalbe', 0, { sitz: 1, c: '#2a2740' }, px, py, pz, { flip: H(k, i, 403) < .5, gross: 1.5, keinSpiegel: true }); continue; }
      const u = (s - .32) / .68, R1 = 4 + 5 * H(k, i, 404), a = u * Math.PI * 2 * (H(k, i, 405) < .5 ? 1 : -1);
      const X = px + R1 * Math.sin(a) * 1.2, Z = pz - R1 * (1 - Math.cos(a)) * .55, y = py - 1.6 * Math.sin(Math.PI * u) * (.6 + .4 * Math.sin(T * .9 + i)) + .25 * Math.sin(u * 19 + i);
      const vx = Math.cos(a) * (a > 0 ? 1 : -1);
      put('schwalbe', Math.floor(T * 13 + i * 3) % 4, { c: '#2a2740' }, X, y, Z, { flip: vx < 0, gross: 1.5, keinSpiegel: y > 1.5 });
    }
  };
  /* Futterstation an der Huette: Schwarzkopfmeisen holen sich einen Kern und fliegen damit in die Zeder oder den Ahorn,
     ab und zu ein Diademhaeher (erst aufs Dach, ruft, dann auf die Stange), von Mai bis September ein Annakolibri am roten
     Spender, im Winter Junkos am Boden darunter; Wanderdrosseln baden in der Steintraenke. Alles nur aus T und Hash. */
  const futter = () => {
    const { T, h, doy, so, E } = C, OR = KS.W3 && KS.W3.orte, FU = OR && OR.futter, TR = OR && OR.traenke;
    if (!FU || R.side !== 'R' || E.rain > .6 || h < so.auf + .25 || h > so.unter - .15) return;
    const [fx, fy, fz] = FU, ty = fy + .05, winter = E.snow > .2 || doy < 80 || doy > 318, o = (fl, g) => ({ flip: fl, gross: g, keinSpiegel: true });
    const bahn = (A, B, u, bog) => [A[0] + (B[0] - A[0]) * u, A[1] + (B[1] - A[1]) * u + bog * Math.sin(Math.PI * u), A[2] + (B[2] - A[2]) * u];
    const sm = u => u * u * (3 - 2 * u), ZEDER = [fx + 4.3, fy + 1.4, fz + 6.5], AHORN = [fx + 6.2, fy + 3.4, fz - 7.2];
    const flugFr = i => Math.floor(T * 9 + i) % 7 < 4 ? Math.floor(T * 16 + i) % 4 : 4;      // Wellenflug: ein paar Schlaege, dann angelegt
    // Meisen: jede hat ihre eigenen Plaetze (Brett, Stange, Talgkorb, Rand), damit sie sich nicht stapeln
    const SP = [[-.17, ty, -.12], [.15, ty, -.14], [-.1, fy + .077, -.27], [.12, fy + .077, -.27], [-.46, fy - .234, -.04], [-.27, ty + .025, -.05], [.27, ty + .025, -.02]];
    const MEIN = winter ? [[2], [3], [4, 5], [6]] : [[0, 2], [1, 3], [4, 5], [6]];
    for (let i = 0; i < (winter ? 4 : 3); i++) {
      const P = 8.5 + i * 2.3, tt = T / P + H(i, 3, 702), k = Math.floor(tt), s = (tt - k) * P;
      if (H(k, i, 703) > (winter ? .8 : .55)) continue;
      const sp = SP[MEIN[i][Math.floor(H(k, i, 704) * MEIN[i].length)]], S = [fx + sp[0], sp[1], fz + sp[2]];
      const A = H(k, i, 705) < .65 ? ZEDER : AHORN, B = H(k, i, 706) < .6 ? ZEDER : AHORN, tS = 3.1 + 2.6 * H(k, i, 707);
      if (s < 1.1) { const q = bahn(A, S, sm(s / 1.1), -.35); put('meise', flugFr(i), {}, q[0], q[1], q[2], o(S[0] < A[0], 1.4)); }
      else if (s < tS) { const j = Math.floor((s - 1.1) / .45); put('meise', 0, { pose: H(k * 7 + j, i, 708) < .4 ? 'pick' : 'sitz' }, S[0], S[1], S[2], o(H(k * 3 + (j >> 2), i, 709) < .5, 1.4)); }
      else if (s < tS + 1.1) { const q = bahn(S, B, sm((s - tS) / 1.1), -.25); put('meise', flugFr(i), {}, q[0], q[1], q[2], o(B[0] < S[0], 1.4)); }
    }
    // Diademhaeher: landet auf dem Kupferfirst, ruft, huepft auf die Sitzstange, pickt, fliegt ab
    { const P = 43, tt = T / P + .37, k = Math.floor(tt), s = (tt - k) * P;
      if (H(k, 1, 711) < (winter ? .7 : .45) && s < 13) {
        const RI = [fx - .04, fy + .5, fz], TA = [fx + .02, fy + .077, fz - .29], A = H(k, 2, 711) < .5 ? AHORN : ZEDER, B = H(k, 3, 711) < .5 ? ZEDER : AHORN;
        if (s < 1.6) { const q = bahn(A, RI, sm(s / 1.6), -.5); put('haeher', Math.floor(T * 11) % 6, {}, q[0], q[1], q[2], o(RI[0] < A[0], 1.2)); }
        else if (s < 4.4) put('haeher', 0, { pose: s > 2.3 && s < 3.1 ? 'ruf' : 'sitz' }, RI[0], RI[1], RI[2], o(s > 3.4, 1.2));
        else if (s < 4.8) { const q = bahn(RI, TA, (s - 4.4) / .4, .08); put('haeher', 2, {}, q[0], q[1], q[2], o(false, 1.2)); }
        else if (s < 11.4) { const j = Math.floor((s - 4.8) / .6); put('haeher', 0, { pose: H(k * 5 + j, 4, 711) < .45 ? 'pick' : 'sitz' }, TA[0], TA[1], TA[2], o(j % 4 === 3, 1.2)); }
        else { const q = bahn(TA, B, sm((s - 11.4) / 1.6), -.3); put('haeher', Math.floor(T * 11) % 6, {}, q[0], q[1], q[2], o(B[0] < TA[0], 1.2)); }
      }
    }
    // Annakolibri am roten Spender: schwirrt heran, trinkt, weicht zurueck, trinkt noch einmal, schiesst davon
    if (zwischen(doy, 118, 258) && !winter) {
      const P = 21, tt = T / P + .61, k = Math.floor(tt), s = (tt - k) * P;
      if (H(k, 1, 713) < .6 && s < 8) {
        const PO = [fx + .46 - .072 - .14, fy - .43, fz - .01], ZU = [PO[0] - .22, PO[1] + .08, PO[2] - .1], A = [fx - 1.8, fy + 1.4, fz - 2.2], B = [fx + 2.5, fy + 2.8, fz + 1.5];
        let q;
        if (s < .55) q = bahn(A, ZU, sm(s / .55), 0);
        else if (s < 1.1) q = bahn(ZU, PO, sm((s - .55) / .55), 0);
        else if (s < 3.6) q = PO;
        else if (s < 4.2) q = bahn(PO, ZU, sm((s - 3.6) / .6), 0);
        else if (s < 5.2) q = ZU;
        else if (s < 5.8) q = bahn(ZU, PO, sm((s - 5.2) / .6), 0);
        else if (s < 7.4) q = PO;
        else q = bahn(PO, B, sm((s - 7.4) / .6), 0);
        put('kolibri', Math.floor(T * 40) % 2, {}, q[0], q[1] + .012 * Math.sin(T * 9), q[2], o(false, 1.8));
      }
    }
    // Junkos im Winter auf dem Futterbrett (die Meisen weichen dann auf Stange, Talg und Rand aus): huepfen, picken
    if (winter) for (let i = 0; i < 2; i++) {
      const P = 29 + i * 8, tt = T / P + H(i, 4, 715), k = Math.floor(tt), s = (tt - k) * P, D = 9 + 9 * H(k, i, 717);
      if (H(k, i, 716) > .75 || s > D + 1) continue;
      const at = j => { const X = fx + (i ? .13 : -.13) + .085 * Math.sin(j * 1.9 + i * 2 + k), Z = fz - .16 + .035 * Math.cos(j * 1.3 + i); return [X, ty, Z]; };
      const jE = Math.floor((D - .9) / 1.6);
      if (s < .9) { const G = at(0), q = bahn(ZEDER, G, sm(s / .9), -.3); put('junko', flugFr(i + 3), {}, q[0], q[1], q[2], o(G[0] < ZEDER[0], 1.4)); continue; }
      if (s > D) { const G = at(jE), q = bahn(G, ZEDER, sm(s - D), -.2); put('junko', flugFr(i + 3), {}, q[0], q[1], q[2], o(ZEDER[0] < G[0], 1.4)); continue; }
      const j = Math.min(jE, Math.floor((s - .9) / 1.6)), w = s - .9 - j * 1.6, G = at(j), G0 = at(Math.max(0, j - 1)), fl = j > 0 ? G[0] < G0[0] : i === 1;
      if (w < .18 && j > 0) { const u = w / .18; put('junko', 0, { pose: 'hupf' }, G0[0] + (G[0] - G0[0]) * u, ty + .03 * Math.sin(Math.PI * u), G0[2] + (G[2] - G0[2]) * u, o(fl, 1.4)); }
      else put('junko', 0, { pose: H(k * 11 + j, i, 720) < .5 ? 'pick' : 'sitz' }, G[0], G[1], G[2], o(fl, 1.4));
    }
    // Wanderdrossel badet in der Traenke: Rand, Umschauen, hinein, Flattern mit Spritzern, Schuetteln, ab in die Zeder
    if (TR && zwischen(doy, 85, 262) && E.snow < .1) {
      const [bx, by, bz] = TR, P = 53, tt = T / P + .21, k = Math.floor(tt), s = (tt - k) * P;
      if (H(k, 1, 722) < .6 && s < 15.5) {
        const RIM = [bx - .31, by + .05, bz], IN = [bx - .06, by - .012, bz - .05], A = H(k, 2, 722) < .5 ? ZEDER : AHORN;
        if (s < 1.3) { const q = bahn(A, RIM, sm(s / 1.3), -.4); put('drossel', Math.floor(T * 10) % 6, {}, q[0], q[1], q[2], o(RIM[0] < A[0], 1.2)); }
        else if (s < 3.6) put('drossel', 0, { pose: s > 2.5 && s < 2.9 ? 'pick' : 'steh' }, RIM[0], RIM[1], RIM[2], o(s > 2.9 && s < 3.3, 1.2));
        else if (s < 3.9) { const q = bahn(RIM, IN, (s - 3.6) / .3, .06); put('drossel', 0, { pose: 'steh' }, q[0], q[1], q[2], o(false, 1.2)); }
        else if (s < 10) {
          put('drossel', Math.floor(T * 12) % 4, { pose: 'bad' }, IN[0], IN[1], IN[2], o(false, 1.2));
          const w = (s * 2.6) % 1; if (w < .7) put('spritzer', Math.min(6, Math.floor(w * 10)), {}, IN[0] - .02, by, IN[2] - .03, { em: .2, gross: .22, keinSpiegel: true });
        }
        else if (s < 10.3) { const q = bahn(IN, RIM, (s - 10) / .3, .06); put('drossel', 0, { pose: 'steh' }, q[0], q[1], q[2], o(true, 1.2)); }
        else if (s < 13.8) put('drossel', Math.floor(T * 14) % 2, { pose: s < 11.8 && Math.floor(s * 3) % 3 < 2 ? 'schuettel' : 'steh' }, RIM[0], RIM[1], RIM[2], o(s < 12.5, 1.2));
        else { const q = bahn(RIM, ZEDER, sm((s - 13.8) / 1.7), -.3); put('drossel', Math.floor(T * 10) % 6, {}, q[0], q[1], q[2], o(ZEDER[0] < RIM[0], 1.2)); }
      }
    }
  };
  const schwalben = () => {
    const { T, h, doy, E } = C;
    if (!zwischen(doy, 120, 250) || !zwischen(h, 17.3, 20.6) || E.rain > .2) return;
    for (let i = 0; i < 6; i++) {
      const Z = 44 + i * 13, w = T / (4.2 + i * .7) + i * 1.3, X = Z * .95 * Math.sin(w), vx = Math.cos(w);
      const y = .25 + 2.6 * (.5 + .5 * Math.sin(T / 2.1 + i * 1.7)) ** 2;
      put('schwalbe', Math.floor(T * 12 + i) % 4, {}, X, y, Z, { flip: vx < 0, keinSpiegel: y > 1.5 });
      if (y < .3) ring(X, Z, .05, .25);
    }
  };
  /* Schwarzbaer: selten frueh oder spaet an der Landzunge (nur ohne Camper): Strand entlang, trinkt, fischt, zurueck in den Wald */
  const BAER_A = [[-56, 46], [-49.4, 47.1], [-46.8, 49.2], [-44.8, 52.1], [-43.7, 55.1]];
  const BAER_B = [[-43.7, 55.1], [-45.2, 58.2], [-48.4, 60.1], [-51, 61.2], [-55.2, 64.1], [-63.4, 67.1], [-70.5, 69.6], [-79, 72]];
  const baerFen = (so, w) => w ? so.unter - 2.4 : so.auf + .4;
  const baerDa = (d, w, doy) => zwischen(doy, 110, 300) && !C.camp && H(d, w, 611) < .33;
  const baer = () => {
    const { T, d, h, so, doy } = C;
    if (C.eisR > 0) return;
    for (const w of [0, 1]) {
      if (!baerDa(d, w, doy)) continue;
      const hs = baerFen(so, w) + H(d, w + 2, 611) * 1.4;
      if (!fein(wetterUm(d, hs))) continue;
      const t = T - Tum(d, hs), sp = .85, LA = wegLaenge(BAER_A), LB = wegLaenge(BAER_B), tA = LA / sp, tB = LB / sp;
      if (t < 0 || t > tA + 18 + 3 + 26 + 3 + tB) continue;
      const fr = Math.floor(T * 5) % 8, frL = Math.floor(T * 8.4) % 8, [Xs, Zs] = BAER_A[BAER_A.length - 1], Xw = Xs + 1.6;   // frL: Pranken stehen beim Gehen still am Boden
      if (t < tA) { const [X, Z, dx] = aufWeg(BAER_A, t * sp); put('baer', frL, { pose: 'geh' }, X, land(X, Z), Z, { flip: dx < 0, ny: .4 }); return; }
      let u = t - tA;
      if (u < 18) { put('baer', 0, { pose: 'trink' }, Xs, land(Xs, Zs), Zs, { ny: .4 }); if (u % 3 < 1.2) ring(Xs + 1.05, Zs, u % 3, .2); return; }
      u -= 18;
      const wat = (X, pose, f, o) => { const g = boden(X, Zs); imWasser(X, Math.max(g, -.45), Zs, 'baer', f, { pose }, Object.assign({ ny: .4 }, o)); };
      if (u < 3) { wat(Xs + 1.6 * u / 3, 'geh', fr); ring(Xs + 1.6 * u / 3, Zs, u % 1, .25); return; }
      u -= 3;
      if (u < 26) {
        const k = Math.floor(u / 6.5), v = u - k * 6.5, fang = k === 3 && H(d, w + 7, 611) < .6;
        const pose = fang && v > .6 ? 'fang' : v < .55 && v > .05 ? 'sprung' : 'lauer';
        wat(Xw, pose, 0);
        if (v < 1.2) put('spritzer', Math.min(6, Math.floor(v * 7)), {}, Xw + .85, 0, Zs - .1, { em: .2, gross: 1.2 });
        ring(Xw + .85, Zs, v - .1, .5);
        return;
      }
      u -= 26;
      if (u < 3) { wat(Xw - 1.6 * u / 3, 'geh', fr, { flip: true }); ring(Xw - 1.6 * u / 3, Zs, u % 1, .25); return; }
      u -= 3;
      const [X, Z, dx] = aufWeg(BAER_B, u * sp);
      put('baer', frL, { pose: 'geh' }, X, land(X, Z), Z, { flip: dx < 0, ny: .4 });
      return;
    }
  };
  /* Kanadareiher: kommt morgens und abends an eine flache Uferstelle, watet, lauert, stoesst zu */
  const uferX = (Z, re, tiefe) => {                           // X auf der Tiefenlinie am linken (re=false) oder rechten Ufer
    let a = re ? .4 * Z : -.4 * Z, b = re ? 1.2 * Z : -1.2 * Z;
    for (let i = 0; i < 14; i++) { const m = (a + b) / 2; if (boden(m, Z) < tiefe) a = m; else b = m; }
    return (a + b) / 2;
  };
  const reiher = () => {
    const { T, E, d, h, so } = C;
    if (E.rain > .4 || E.wind > .7 || C.eisR > 0) return;
    const fen = [[so.auf + .2, so.auf + 4, 0], [so.unter - 3.4, so.unter + .2, 1]];
    for (const [h0, h1, w] of fen) {
      if (!zwischen(h, h0, h1) || H(d, w, 321) > .72) continue;
      const re = C.camp || baerDa(d, w, C.doy) || H(d, w + 2, 321) < .5;
      if (re && stegTermine(d, so, C.doy, E.w.temp).some(([, a, b]) => a < h1 + .3 && b > h0 - .3)) continue;
      const Z0 = 47 + H(d, w + 4, 321) * 20;
      const t = T - Tum(d, h0), dauer = (h1 - h0) * 60, k = Math.floor(t / 36), tz = t - k * 36;
      const off = q => (re ? 1.3 + 1.3 * Math.sin(q * 1.7 + d) : 2.6 * Math.sin(q * 1.7 + d)), gehen = zwischen(tz, 12, 20);
      const wo = gehen ? mix(off(k), off(k + 1), glatt((tz - 12) / 8)) : tz < 12 ? off(k) : off(k + 1);
      const Zc = re ? 79.3 : Z0 + wo;
      const X = re ? 56.9 + wo : uferX(Zc, false, -.24 - .05 * Math.sin(k * 2.3 + w)), g = re ? .86 : boden(X, Zc);
      if (eisAn(X, Zc, -2)) return;
      const ankunft = 22, ab = dauer - 22;
      if (t < ankunft || t > ab) {
        const f = t < ankunft ? 1 - t / ankunft : (t - ab) / 22, ff = f * f;
        const Xs = X + (re ? -1 : 1) * 45 * f, Zs = Zc + 70 * f, hs = g + 14 * ff + .1;
        const nah = f < .08 && t < ankunft;
        put('reiher', Math.floor(T * (nah ? 5 : 3.2)) % 8, { pose: nah ? 'land' : 'flug' }, Xs, hs, Zs, { flip: t < ankunft ? !re : re, ny: .4 });
        if (nah && !re) ring(X, Zc, (1 - f / .08) * 1.2, .3);
        return;
      }
      let pose = 'steh', fisch = false;
      if (re) {                                                  // auf dem Steg: lauert, stoesst aber nicht (zu hoch)
        if (gehen) pose = 'geh'; else if (zwischen(tz, 22, 33)) pose = 'lauer';
        put('reiher', Math.floor(T * 2.2) % 8, { pose }, X, g, Zc, { flip: off(k + 1) < off(k) || !gehen, ny: .4 });
        return;
      }
      if (gehen) pose = 'geh'; else if (zwischen(tz, 20, 31)) pose = 'lauer'; else if (zwischen(tz, 31, 31.4)) pose = 'stoss';
      else if (zwischen(tz, 31.4, 34)) { pose = 'schluck'; fisch = H(d * 50 + k, w, 322) < .45; }
      imWasser(X, g, Zc, 'reiher', Math.floor(T * 2.2) % 8, fisch ? { pose, fisch } : { pose }, { flip: re, ny: .4 });
      if (zwischen(tz, 31, 31.8)) put('spritzer', Math.min(6, Math.floor((tz - 31) * 9)), {}, X + (re ? -.48 : .48), 0, Zc, { em: .2, gross: .5 });
      ring(X + (re ? -.48 : .48), Zc, tz - 31, .35);
      if (gehen) ring(X, Zc, (tz - 12) % 2, .12);
      return;
    }
  };
  /* Mueckenschwaerme: nur im Gegenlicht tiefer Sonne sichtbar, tanzende goldene Puenktchen */
  const muecken = () => {
    const { T, E, d, doy } = C;
    if (!zwischen(doy, 125, 256) || E.el < -.8 || E.el > 22 || E.wind > .55 || E.rain > .03 || E.w.temp < 9 || C.eisR > 0) return;
    const su = KW.sun(E.ms), as = (R.himmelsort(su.alt, su.H, su.dec)[0] - 640) / 560, tag = .55 + .45 * H(d, 1, 515);
    const lit0 = smooth(-.8, 1.5, E.el) * smooth(22, 10, E.el) * (1 - smooth(.3, .55, E.wind)) * (1 - E.over) * (1 - smooth(.6, .9, E.cover));
    if (lit0 < .02) return;
    const j0 = Math.floor((as - .7) / .075), j1 = Math.ceil((as + .7) / .075);
    for (let j = j0; j <= j1; j++) {
      if (H(j, d, 516) > tag) continue;
      const a = j * .075 + (H(j, 2, 516) - .5) * .05, Z = 33 + H(j, 3, 516) ** 1.3 * 32, X = a * Z;
      const lit = lit0 * Math.exp(-(((a - as) / .3) ** 2));
      if (lit < .06) continue;
      const g = land(X, Z), h = g + .5 + H(j, 4, 516) * 2.4 + .25 * Math.sin(T * .6 + j * 1.9);
      put('muecken', Math.floor(T * 11 + j * 5) % 12, { s: j & 7, n: 28 + (j & 3) * 8 }, X + .3 * Math.sin(T * .23 + j), h, Z, { em: .3 + 1.5 * lit, alpha: Math.min(1, lit * 2.5), keinSpiegel: true });
    }
  };
  const fledermaeuse = () => {
    const { T, E, doy } = C;
    if (!zwischen(doy, 120, 265) || E.el > -1 || E.el < -11) return;
    const orte = [[-64, 7, 58], [-75, 9, 63], [112, 8, 100], [124, 10, 108]];
    orte.forEach(([x0, y0, z0], i) => put('fledermaus', Math.floor(T * 14 + i) % 4, {}, x0 + 6 * Math.sin(T * 1.1 + i * 2) + 2.5 * Math.sin(T * 3.3 + i), y0 + 2.5 * Math.sin(T * 1.7 + i), z0, { keinSpiegel: true, ny: 0 }));
  };
  const gaense = () => {
    const { T, d, doy } = C, fr = zwischen(doy, 55, 115), hb = zwischen(doy, 255, 320);
    if (!fr && !hb) return;
    for (const n of [0, 1]) {
      if (H(d, 130 + n, 3) > .45) continue;
      const hs = 8 + n * 7 + H(d, 132 + n, 3) * 4, t = T - Tum(d, hs), dir = hb ? -1 : 1, Z = 170 + H(d, 134 + n, 3) * 90, sp = 12;
      const X = -dir * 1.35 * Z + dir * sp * t;
      if (t < 0 || Math.abs(X) > 1.4 * Z + 120) continue;
      const anz = 7 + Math.floor(H(d, 136 + n, 3) * 9), hG = 5 + Z * (.07 + H(d, 138 + n, 3) * .06);
      for (let i = 0; i < anz; i++) {
        const r = Math.ceil(i / 2), side = i % 2 ? 1 : -1;
        put('gans', Math.floor(T * 5 + i * 1.7) % 6, {}, X - dir * r * 6.5, hG + side * r * 1.6 + 1.2 * Math.sin(T + i), Z + side * r * 5, { flip: dir < 0, ny: -.3 });
      }
    }
  };
  /* Steigende Fische am Abend: nur Ringe */
  const steigen = () => {
    const { T, h, doy, E } = C;
    if (!zwischen(doy, 120, 285) || !zwischen(h, 18.3, 21.8) || E.wind > .4) return;
    const P = 2.7, k0 = Math.floor(T / P);
    for (let j = 0; j < 4; j++) {
      const k = k0 - j; if (H(k, 1, 141) > .6) continue;
      const Z = 40 + H(k, 2, 141) ** 1.6 * 200, X = (H(k, 3, 141) - .5) * 2.2 * Z;
      if (X < aL(Z) * Z + 3 || X > aR(Z) * Z - 3) continue;
      ring(X, Z, T - k * P, .6);
    }
    // ab und zu schnellt eine Forelle ganz heraus: Bogen, Spritzer beim Auftauchen und beim Eintauchen
    const P2 = 8, k2 = Math.floor(T / P2), t2 = T - k2 * P2;
    if (H(k2, 1, 142) > .5 || t2 > 5) return;
    const Z = 33 + H(k2, 2, 142) ** 1.8 * 62, X = (H(k2, 3, 142) - .5) * 2 * Z;
    if (X < aL(Z) * Z + 4 || X > aR(Z) * Z - 4 || eisAn(X, Z, -3)) return;
    const dir = H(k2, 4, 142) < .5 ? 1 : -1, D = .62 + .2 * H(k2, 5, 142), hoch = .4 + .45 * H(k2, 6, 142), weit = .8 + .6 * H(k2, 7, 142);
    const xa = X - dir * weit / 2, xe = X + dir * weit / 2;
    if (t2 < D) {
      const f = t2 / D, y = 4 * hoch * f * (1 - f), rot = Math.atan2(4 * hoch * (1 - 2 * f), weit) * .85;
      imWasser(mix(xa, xe, f), y - .06, Z, 'fisch', Math.floor(T * 14) % 8, { art: 'forelle', rot: Math.round(rot * 8) / 8 }, { flip: dir < 0, ny: .4, gross: 1.3, em: .12 });
    }
    if (t2 < .55) put('spritzer', Math.min(6, Math.floor(t2 * 12)), {}, xa, 0, Z, { em: .3, gross: 1.1 });
    if (t2 > D && t2 < D + .6) put('spritzer', Math.min(6, Math.floor((t2 - D) * 11)), {}, xe, 0, Z, { em: .3, gross: 1.5 });
    ring(xa, Z, t2, .45); ring(xe, Z, t2 - D, .75);
  };

  /* ---------- Nashornpelikane ----------
     An manchen Sommertagen wassert morgens ein Trupp mitten auf dem See, schwimmt als Hufeisen und taucht die Koepfe alle zugleich ein;
     gegen Mittag laufen sie uebers Wasser an und ziehen ab. An warmen Nachmittagen kreisen Trupps weit draussen in der Thermik:
     auf der fernen Seite des Kreises zeigen sie die besonnte Oberseite und blitzen weiss auf, auf der nahen Seite werden sie grau. */
  const pelZiel = (d, i, n, t) => {                                   // Platz im Hufeisen t Sekunden nach der Landung: [X, Z, Richtung x, z]
    const z0 = 68 + H(d, 5, 731) * 44, q0 = -.78 + H(d, 6, 731) * 1.22;
    const cz = z0 + 9 * Math.sin(t / 230 + d * 1.7), cx = clamp(q0 * z0 + 14 * Math.sin(t / 170 + d), aL(cz) * cz + 16, aR(cz) * cz - 20);
    const vx = 14 / 170 * Math.cos(t / 170 + d) + .02, vz = 9 / 230 * Math.cos(t / 230 + d * 1.7), v = Math.hypot(vx, vz);
    const fx = vx / v, fz = vz / v, rr = 4 + n * .6, th = (n > 1 ? i / (n - 1) - .5 : 0) * 3;
    const jx = .5 * Math.sin(t * .21 + i * 2.3), jz = .4 * Math.sin(t * .17 + i * 1.3);
    return [cx - fx * rr * Math.cos(th) - fz * rr * Math.sin(th) + jx, cz - fz * rr * Math.cos(th) + fx * rr * Math.sin(th) + jz, fx, fz];
  };
  const pelFlug = (T, i) => (T * .4 + i * .37) % 1 < .45 ? { fr: 2, gleit: 1 } : { fr: Math.floor(T * 7 + i * 3) % 8 };   // Schlagen und Gleiten im Wechsel
  const pelikane = () => {
    const { T, d, doy, so, E } = C, h = C.h;
    if (!zwischen(doy, 108, 282) || C.eisR > 0) return;
    const horn = doy < 172 ? 1 : 0, w9 = wetterUm(d, 9);
    if (H(d, 1, 731) < .32 && w9.rain < .3 && w9.wind < .62) {
      const n = 5 + Math.floor(H(d, 2, 731) * 7), ta = Tum(d, so.auf + 2.2 + H(d, 3, 731) * 1.6), tb = Tum(d, 11.8 + H(d, 4, 731) * 2.4);
      const sd = H(d, 7, 731) < .5 ? 1 : -1, Pd = 24 + H(d, 8, 731) * 10, ux = sd * .75, uz = .66, vx = -sd * .55, vz = .83;
      for (let i = 0; i < n; i++) {
        const tl = ta + i * 1.3, tf = tb + i * .8;
        if (T < tl - 24 || T > tf + 112) continue;
        if (T < tl) {                                                 // Anflug tief uebers Wasser, Wasserung mit Spritzern
          const [Lx, Lz] = pelZiel(d, i, n, 0), Px = Lx + ux * 9, Pz = Lz + uz * 9;
          if (T < tl - 2) {
            const f = (T - tl + 24) / 22, X = mix(Lx + ux * 250, Px, f), Z = mix(Lz + uz * 250, Pz, f), fl = f > .86 ? { fr: 2, gleit: 1, fuesse: 1 } : pelFlug(T, i);
            put('pelikan', fl.fr, Object.assign({ pose: 'flug', horn }, fl), X, .35 + 13 * (1 - f) ** 1.7, Z, { flip: ux > 0, ny: .5, gross: 1 + .6 * smooth(120, 330, Z) });
          } else {
            const s = (T - tl + 2) / 2, g = 1 - (1 - s) * (1 - s), X = mix(Px, Lx, g), Z = mix(Pz, Lz, g);
            imWasser(X, .06, Z, 'pelikan', 2, { pose: 'flug', fuesse: 1, horn }, { flip: ux > 0, ny: .5 });
            put('spritzer', Math.min(6, Math.floor(s * 7)), {}, X, 0, Z, { em: .3, gross: 2.2 });
            F.kiele.push([X, Z, -ux, -uz, 9, .5, .2, .5 * (1 - s)]);
          }
          continue;
        }
        if (T < tf) {                                                 // auf dem Wasser: Hufeisen, alle tauchen zugleich ein
          const [X, Z, fx] = pelZiel(d, i, n, T - tl), alle = T > ta + n * 1.3 + 6;
          const tc = alle ? (T - ta + H(d, 20 + i, 731) * .7) % Pd : 9;
          const dip = tc < 2.6, hx = X + (fx < 0 ? -.7 : .7); if (dip) C.pelDip = 1;
          imWasser(X, 0, Z, 'pelikan', Math.floor(T * 2 + i * 3) % 12, { pose: dip ? 'dip' : 'schwimm', horn }, { flip: fx < 0, ny: .4, gross: 1.15 });
          if (tc < .6) put('spritzer', Math.min(6, Math.floor(tc * 11)), {}, hx, 0, Z, { em: .3, gross: .9 });
          ring(hx, Z, tc, .5); ring(hx, Z, tc - 2.6, .3); ring(X, Z, T - tl, .6);
          if (i === 0 || i === n - 1) F.kiele.push([X, Z, fx, 0, 3, .3, .03, .12]);
          continue;
        }
        const [Sx, Sz] = pelZiel(d, i, n, tf - tl), tr = T - tf;  // Anlauf uebers Wasser mit klatschenden Fuessen, dann Steigflug
        if (tr < 3.6) {
          C.pelAb = 1;
          const s = 1.25 * tr * tr, X = Sx + vx * s, Z = Sz + vz * s;
          imWasser(X, .1, Z, 'pelikan', Math.floor(T * 12 + i) % 8, { pose: 'flug', fuesse: 1, horn }, { flip: vx < 0, ny: .5 });
          const k = Math.floor(tr / .3), tk = tr - k * .3, sk = 1.25 * (k * .3) ** 2;
          put('spritzer', Math.min(6, Math.floor(tk * 20)), {}, Sx + vx * sk, 0, Sz + vz * sk, { em: .3, gross: 1.3 });
          ring(Sx + vx * sk, Sz + vz * sk, tk, .45);
          F.kiele.push([X, Z, vx, vz, 7, .4, .15, .4]);
        } else {
          const tc = tr - 3.6, X = Sx + vx * (16.2 + 9 * tc), Z = Sz + vz * (16.2 + 9 * tc), fl = pelFlug(T, i);
          put('pelikan', fl.fr, Object.assign({ pose: 'flug', horn }, fl), X, .4 + .25 * tc ** 1.3, Z, { flip: vx < 0, ny: .5, gross: 1 + .8 * smooth(150, 650, Z), alpha: smooth(108, 88, tc) });
          if (tc < 1.5) ring(Sx + vx * 16.2, Sz + vz * 16.2, tc, .5);
        }
      }
    }
    // Thermik: Trupps kreisen weit draussen und schrauben sich hoch, dann gleiten sie einer nach dem anderen davon
    const warm = Math.max(E.cumulus || 0, smooth(14, 23, E.w ? E.w.temp : 10) * (1 - E.cover) * .9);
    if (!zwischen(h, 11.4, 17.2) || E.rain > .04 || E.snowFall > 0 || warm < .15 || H(d, 9, 731) > .6) return;
    const P = 260, k0 = Math.floor(T / P), be = .5, sb = Math.sin(be), cb = Math.cos(be);
    for (let j = 0; j < 2; j++) {
      const k = k0 - j, age = T - k * P;
      if (H(k, 1, 732) > .55 * warm + .12) continue;
      const Z0 = 360 + H(k, 2, 732) * 300, X0 = (H(k, 3, 732) - .5) * 2.1 * Z0, n = 6 + Math.floor(H(k, 4, 732) * 12);
      const sg = H(k, 5, 732) < .5 ? 1 : -1, sx = E.windD[0] * (1 + E.wind * 4), sz = E.windD[1] * (.6 + E.wind * 2.5);
      const ga = H(k, 6, 732) * 2 * PI, gx = Math.cos(ga), gz = Math.sin(ga) * .6 + .4;
      for (let i = 0; i < n; i++) {
        const r = 15 + 12 * H(k, 20 + i, 732), om = sg * 2 * PI / (26 + 8 * H(k, 40 + i, 732)), a0 = H(k, 50 + i, 732) * 2 * PI;
        const kreis = t => { const a = t * om + a0; return [X0 + sx * t + Math.cos(a) * r, 26 + 26 * smooth(0, P, t) + 10 * H(k, 60 + i, 732) + 3 * Math.sin(t * .15 + i), Z0 + sz * t + Math.sin(a) * r, a]; };
        const tw = P + i * 4 + 6 * H(k, 70 + i, 732), ein = smooth(i * 2.5, i * 2.5 + 14, age);
        if (ein <= 0 || age > tw + 90) continue;
        let X, hh, Z, ph, kipp = 0, nx = 0, ny = 1, nz = 0;
        if (age < tw) {
          const [x, y, z, a] = kreis(age); X = x; hh = y; Z = z; ph = Math.atan2(om * Math.cos(a), -om * Math.sin(a));
          kipp = Math.round(be * .8 * Math.cos(a) / .1) * .1; nx = -Math.cos(a) * sb; ny = cb; nz = -Math.sin(a) * sb;
        } else {
          const [x, y, z] = kreis(tw), t = age - tw; X = x + gx * 11 * t; hh = y - .35 * t; Z = z + gz * 11 * t; ph = Math.atan2(gz, gx);
        }
        if (Z < 60 || hh < 4) continue;
        const EH = R.C.EH, dl = Math.hypot(X, hh - EH, Z), sv = (-nx * X + ny * (EH - hh) - nz * Z) / dl < 0 ? -1 : 1;  // sieht man die Ober- oder die Unterseite?
        const fr = ((Math.round(ph / (2 * PI) * 16) % 16) + 16) % 16;
        put('pelikan', fr, { pose: 'kreis', kipp }, X, hh, Z, { nx: nx * sv, ny: ny * sv, nz: nz * sv, gross: 2.4, keinSpiegel: Z > 450, alpha: ein });
      }
    }
  };

  /* ---------- Bild ---------- */
  /* ---------- Treibstamm mit Sumpfschildkroeten: ein verankerter Stamm vor der Scheibe. Von Fruehling bis Herbst liegen tagsueber
     bis zu vier Western Pond Turtles darauf in der Sonne; ab und zu rutscht eine ins Wasser, taucht an der Scheibe entlang und
     klettert wieder hinauf. Nachts und im Winter ruhen sie am Grund vor dem Glas ---------- */
  const STAMM = [24.5, 35.2], KROETE = [[-1.05, 1], [-.48, 1.08], [.22, .88], [.86, .96]];
  const pfad = (pts, u) => { const n = pts.length - 1, f = clamp(u, 0, 1) * n, j = Math.min(n - 1, Math.floor(f)), t = glatt(f - j); return [0, 1, 2].map(c => mix(pts[j][c], pts[j + 1][c], t)); };
  const schildkroeten = () => {
    const { T, E, d, doy, so } = C, [SX, SZ] = STAMM;
    const eis = eisAn(SX, SZ, -.5);
    const bob = eis ? 0 : .012 * Math.sin(T * .7) + .02 * E.wind * Math.sin(T * 1.9);
    imWasser(SX, bob, SZ, 'treibstamm', 0, { herbst: doy > 262 || doy < 105 ? 1 : 0 }, { ny: .55 });
    const aktiv = zwischen(doy, 100, 295) && !eis;
    const t0 = d * TAG + KW.sOf(so.auf + 2.2), t1 = d * TAG + KW.sOf(so.unter - 2.4);
    KROETE.forEach(([dx, g], i) => {
      const XL = SX + dx, ZL = SZ - .05, hL = bob + .155 - .01875 * dx - .012, flL = H(i, 9, 81) < .5;
      const Xr = SX + (H(i, d, 81) - .5) * 6, Zr = 31.3 + H(i, d, 83) * .8, hr = boden(Xr, Zr) + .05;
      const unten = { mode: 1, keinSpiegel: true, gross: 2.3 * g };
      const ruhe = () => put('schildkroete', 0, { pose: 'ruht' }, Xr, hr, Zr, Object.assign({ flip: H(i, d, 84) < .5 }, unten));
      const a = t0 + i * 22, b = t1 + i * 27;
      if (!aktiv || T < a || T >= b + 80 || t1 - t0 < 400) return ruhe();
      // Tauchgang: Punkte (X, h, Z) ueber die Dauer D; Rutschen vom Stamm bzw. Hinaufklettern an den Enden
      const schwimm = (pts, u, D, fr) => {
        const [X, h, Z] = pfad(pts, u), [X2, h2, Z2] = pfad(pts, Math.min(1, u + .02));
        const rot = clamp(Math.atan2(h2 - h, Math.max(.02, Math.hypot(X2 - X, Z2 - Z))) * .7, -1, 1);
        const o = Object.assign({ flip: X2 < X }, unten), v = { pose: 'schwimm', rot: Math.round(rot * 8) / 8 };
        put('schildkroete', fr, v, X, h, Z, o);
        vonOben('schildkroete', fr, v, X, h, Z, o);
      };
      const korb = (X, h, Z, z) => put('schildkroete', Math.floor(T * 2 + i * 7) % 40, { pose: 'sonne' }, X, h, Z, { flip: flL, ny: .6, gross: 1.5 * g });
      const fr = Math.floor(T * 7 + i * 3) % 8;
      if (T < a + 80) {                                                   // morgens: vom Grund hinauf auf den Stamm
        const u = (T - a) / 75;
        if (u < 1) return schwimm([[Xr, hr, Zr], [mix(Xr, XL, .4), mix(hr, -1.5, .5), 32.3], [XL + .4, -1.3, ZL - .5], [XL, -.12, ZL]], u, 75, fr);
        ring(XL, ZL, T - a - 75, .35);
        return korb(XL, mix(-.05, hL, glatt((T - a - 75) / 5)), ZL);
      }
      if (T >= b) {                                                       // abends: hinab zum Grund
        const u = (T - b - 3) / 75;
        if (u < 0) return korb(mix(XL, XL + (flL ? -.3 : .3), glatt((T - b) / 3)), mix(hL, -.1, glatt((T - b) / 3)), ZL);
        ring(XL, ZL, T - b - 3, .35);
        return schwimm([[XL, -.12, ZL], [XL + .4, -1.3, ZL - .5], [mix(Xr, XL, .4), mix(hr, -1.5, .5), 32.3], [Xr, hr, Zr]], u, 75, fr);
      }
      // tagsueber: in der Sonne, je Runde vielleicht ein Ausflug ins Wasser (85 s)
      const Pd = 260 + 140 * H(i, 5, 81), tt = T - a - 80, k = Math.floor(tt / Pd), u = tt - k * Pd, D = 85;
      const aus = H(k, i, 82) < .55 && u > Pd - D && T - u + Pd < b;
      if (!aus) return korb(XL, hL, ZL);
      const w = u - (Pd - D), q1 = (H(k, i, 85) - .5) * 5, q2 = (H(k, i, 86) - .5) * 6;
      if (w < 2.5) return korb(mix(XL, XL + (flL ? -.3 : .3), glatt(w / 2.5)), mix(hL, -.1, glatt(w / 2.5)), ZL);   // rutscht ab
      ring(XL, ZL, w - 2.5, .4);
      if (w > D - 5) { ring(XL, ZL, w - (D - 5), .3); return korb(XL, mix(-.05, hL, glatt((w - D + 5) / 5)), ZL); }   // klettert hinauf
      schwimm([[XL, -.12, ZL], [XL + q1 * .4, -1.4, 33.2], [XL + q1, -2.2 - 2 * H(k, i, 87), 31.6 + .8 * H(k, i, 88)], [XL + q2, -1.6, 32.2], [XL + .3, -.5, ZL - .6], [XL, -.1, ZL]], (w - 2.5) / (D - 7.5), D, fr);
    });
  };
  /* ---------- Fahne am Stegkopf: weht den ganzen Tag in Windrichtung; Boeen heben und senken sie. Die Welle laeuft in fuenf
     Windstufen schneller (Phase rein aus T, kein Verlauf; springt nur beim seltenen Stufenwechsel) ---------- */
  const fahne = () => {
    const { T, E } = C;
    const g = 1 + .28 * Math.sin(T * .83) * Math.sin(T * .21 + 2) + .12 * Math.sin(T * 2.3 + 1);
    const wE = Math.min(1, Math.max(0, (E.wind + .03) * g)), f = .6 + 2 * Math.round(E.wind * 5) / 5;
    const wd = E.windD || [1, 0], lx = Math.round((.35 + .65 * Math.abs(wd[0])) * 10) / 10;
    put('fahne', Math.floor((T * f % 1) * 12) % 12, { k: Math.round(wE * 10), lx }, 55.4, .86, 79.73, { flip: wd[0] < 0 });
    // Wetterfahne auf dem Huettenfirst: der Kupferlachs dreht den Kopf in den Wind und pendelt in den Boeen
    const Fi = KS.W3 && KS.W3.orte && KS.W3.orte.first;
    if (Fi) {
      const a = Math.atan2(wd[1], wd[0]) + (.08 + .3 * (1 - Math.min(1, E.wind * 2))) * Math.sin(T * .53) * Math.sin(T * .19 + 1) + .06 * Math.sin(T * 1.7);
      const kx = -Math.cos(a);
      put('wetterfahne', 0, { lx: Math.max(.2, Math.round(Math.abs(kx) * 10) / 10) }, Fi[0], Fi[1], Fi[2], { flip: kx < 0 });
    }
    const dk = smooth(.15, .55, E.dark);                                 // nachts: kleiner Strahler am Stegpfosten leuchtet die Fahne an
    if (dk > .01) { punkt(55.7, 2.9, 79.3, 1.1 * dk, [1.15, 1.02, .82], 4.4); glut(55.55, 1.0, 79.55, .12, .45 * dk, [1, .9, .7], 1); }
  };
  /* ---------- Kormoran (Ohrenscharbe) am toten Stamm vorn, April bis Oktober: kommt morgens angeflogen, sitzt oben auf dem Stamm,
     putzt sich; etwa jede 6 Minuten ein Jagdausflug: gleitet aufs Wasser, schwimmt tief, taucht mit Sprung, jagt 30 s unter Wasser
     (in der Scheibe zu sehen, von oben als Schatten), taucht mit oder ohne Fisch auf, schluckt, laeuft zum Start uebers Wasser und
     fliegt zurueck - dann zwei Minuten Fluegel spreizen zum Trocknen. Abends fliegt er weg. Test: kormoran=<s im Ausflug> ---------- */
  const KORM_Q = new URLSearchParams(location.search).get('kormoran');
  const KORM_P = 360, KORM_D = 67;
  const kormoran = () => {
    const { T, d, so, doy, E } = C, [AX, AH, AZ] = AST, sitzP = [AX, AH + .02, AZ - .2];
    let tA, tB;
    if (KORM_Q !== null) { if (L.kT0 === undefined) L.kT0 = T - +KORM_Q; tA = T - 1e4; tB = T + 1e4; }
    else {
      if (!zwischen(doy, 95, 290) || H(d, 1, 611) > .82 || C.adlerSitzt || C.eisR > 0) return;
      tA = Tum(d, so.auf + .7); tB = Tum(d, so.unter - .5);
      if (T < tA || T > tB + 14) return;
    }
    const fl = (pts, u, fr, o) => { const [X, Y, Z] = pfad(pts, u); put('kormoran', fr, Object.assign({ pose: 'flieg' }, o || {}), X, Y, Z, { flip: pts[pts.length - 1][0] < pts[0][0], ny: -.1 }); };
    if (T < tA + 12) { fl([[AX - 32, 10, 62], [AX - 7, 4.2, 42], sitzP], (T - tA) / 12, Math.floor(T * 7) % 8); return; }
    if (T > tB) { fl([sitzP, [AX + 8, 4.5, 44], [AX + 44, 12, 74]], (T - tB) / 14, Math.floor(T * 7) % 8); return; }
    const trip = k => {
      if (KORM_Q !== null) return k === 0 ? L.kT0 : null;
      if (H(k, 2, 612) > .72) return null;
      const s = k * KORM_P + 15 + H(k, 3, 612) * (KORM_P - 100);
      return s > tA + 14 && s + KORM_D < tB ? s : null;
    };
    const k = KORM_Q !== null ? 0 : Math.floor(T / KORM_P), s0 = trip(k);
    if (s0 !== null && T >= s0 && T < s0 + KORM_D) {
      const u = T - s0, kk = KORM_Q !== null ? 7 : k, dir = H(kk, 4, 612) < .5 ? 1 : -1;
      const W1 = [AX + dir * (1.2 + 2 * H(kk, 5, 612)), 33.2 + 2.2 * H(kk, 6, 612)], W2 = [W1[0] + dir * 1.6, W1[1] + .4];
      const W3 = [W2[0] - dir * 1.1, Math.max(31.6, W2[1] - 1.2)], W4 = [W3[0] - dir * 1.3, W3[1] + .3];
      const W5 = [mix(W4[0], AX, .4), mix(W4[1], AZ, .4)];
      const tief = 2.4 + 1.4 * H(kk, 7, 612), fang = H(kk, 8, 612) < .62;
      const fr6 = Math.floor(T * 6) % 6, fr16 = Math.floor(T * 2) % 16;
      ring(W1[0], W1[1], u - 4, .8); ring(W2[0], W2[1], u - 14.6, .7); ring(W3[0], W3[1], u - 45, .6);
      [58.5, 59.3, 60.1].forEach((tr, i) => ring(mix(W4[0], W5[0], (tr - 58) / 3), mix(W4[1], W5[1], (tr - 58) / 3), u - tr, .3 + i * .05));
      const schwimm = (A, B, f, v) => {
        const X = mix(A[0], B[0], f), Z = mix(A[1], B[1], f), dx = B[0] - A[0], dz = B[1] - A[1], n = Math.hypot(dx, dz) + 1e-3;
        imWasser(X, 0, Z, 'kormoran', fr16, Object.assign({ pose: 'schwimm' }, v), { flip: dx < 0, ny: .4 });
        F.kiele.push([X, Z, dx / n, dz / n, 4, .3, .05, .16]);
      };
      if (u < 4) fl([sitzP, [mix(AX, W1[0], .55), 1.1, mix(AZ, W1[1], .55)], [W1[0], .05, W1[1]]], u / 4, Math.floor(T * 5) % 8);
      else if (u < 14) schwimm(W1, W2, glatt((u - 4) / 10), {});
      else if (u < 15) put('kormoran', fr6, { pose: 'tauch' }, W2[0], -.15 + .25 * Math.sin(PI * (u - 14)), W2[1], { flip: dir < 0, cut: wl(W2[1]), ny: .3 });
      else if (u < 45) {
        const lo = b => Math.max(-tief, boden(W2[0], W2[1]) + .3);
        const pts = [[W2[0], -.35, W2[1]], [W2[0] + dir * 1.3, -1.5, W2[1] - .5], [W2[0] + dir * 2.4, -tief, Math.max(31.5, W2[1] - 1.2)],
          [W2[0] + dir * .6, -tief * .8, 31.7], [W3[0] - dir * .5, -1.4, W3[1] + .1], [W3[0], -.3, W3[1]]];
        const w = (u - 15) / 30, [X, Y0, Z] = pfad(pts, w), Yn = pfad(pts, Math.min(1, w + .02))[1], Xn = pfad(pts, Math.min(1, w + .02))[0];
        const Y = Math.max(Y0, boden(X, Z) + .3), rot = Math.round(Math.atan2(Yn - Y0, Math.abs(Xn - X) + 1e-3) * 5) / 5;
        const fd = Xn < X;
        put('kormoran', Math.floor(T * 7) % 6, { pose: 'unter', rot: Math.max(-.6, Math.min(.6, rot)) }, X, Y, Z, { mode: 1, flip: fd, keinSpiegel: true });
        vonOben('kormoran', 0, { pose: 'unter' }, X, Y, Z, { flip: fd });
      }
      else if (u < 58) {
        const g = (u - 45) / 13;
        if (fang && u > 49 && u < 51.5) imWasser(mix(W3[0], W4[0], g), 0, mix(W3[1], W4[1], g), 'kormoran', fr16, { pose: 'schluck' }, { flip: W4[0] < W3[0], ny: .4 });
        else schwimm(W3, W4, g, { fisch: fang && u < 49 ? 1 : 0 });
      }
      else if (u < 61) { const g = (u - 58) / 3, X = mix(W4[0], W5[0], g), Z = mix(W4[1], W5[1], g); put('kormoran', Math.floor(T * 9) % 8, { pose: 'flieg', lauf: 1 }, X, .12 + .25 * g * g, Z, { flip: W5[0] < W4[0], cut: wl(Z), ny: -.1 }); }
      else fl([[W5[0], .37, W5[1]], [mix(W5[0], AX, .6), 1.9, mix(W5[1], AZ, .6)], sitzP], (u - 61) / 6, Math.floor(T * 7) % 8);
      return;
    }
    // sitzt: nach einem Ausflug zwei Minuten Fluegel trocknen, sonst putzen und umschauen
    let le = -1e9; for (const q of [k - 1, k]) { const s = trip(q); if (s !== null && s + KORM_D <= T) le = Math.max(le, s + KORM_D); }
    const fl2 = H(Math.floor(T / 23), 8, 612) < .5;
    if (T - le < 115) { const q = (T + 5) % 13; put('kormoran', q < 1.3 ? 8 + Math.floor(q / 1.3 * 4) : Math.floor(T * 1.2) % 8, { pose: 'trocken' }, ...sitzP, { flip: fl2, ny: .3 }); }
    else { const q = T % 47, putz = q < 9 && H(Math.floor(T / 47), 7, 612) < .6; put('kormoran', putz ? 0 : Math.floor(T * .8) % 8, { pose: 'sitz', putz: putz ? 1 : 0 }, ...sitzP, { flip: fl2, ny: .3 }); }
  };
  /* ---------- Hund der Huette (Golden Retriever): kommt morgens aus der Tuer, liegt auf dem Steg und doest; dazwischen Runden:
     im Sommer springt er vom Stegkopf, schwimmt eine Schleife, steigt am Ufer aus und schuettelt sich; sonst schnuppert er am
     Ufer entlang und trinkt. Abends trottet er zurueck ins Haus. Plan rein aus dem Tag (Wetter um Mittag); Test: hund=<s> ---------- */
  const HUND_Q = new URLSearchParams(location.search).get('hund');
  const hundPlaene = new Map();
  const hundUfer = Z => { for (let X = 58; X < 76; X += .1) if (boden(X, Z) > .03) return X; return 66; };
  const hundPlan = d => {
    if (hundPlaene.has(d)) return hundPlaene.get(d);
    if (hundPlaene.size > 3) hundPlaene.clear();
    let plan = null;
    const so = sonne(d), w = wetterUm(d, 13), doy = C.doy;
    const hO = 8.4 + H(d, 1, 701) * .8, hI = Math.min(19.3, so.unter - .4), t0 = Tum(d, hO), t1 = Tum(d, hI);
    if ((w.rain < .3 || HUND_Q !== null) && t1 - t0 > 300) {
      const S = [], P3 = (X, Z) => [X, X < 67.3 && Math.abs(Z - 79.05) < .8 ? .86 : land(X, Z), Z];
      const LIE = P3(58.5, 78.75), WURZEL = P3(67.6, 78.95), KOPF = P3(55.9, 78.9);
      const add = (S_, dur, pose, A, B, o) => S_.push([dur, pose, A, B, o || {}]);
      const geh = (S_, pts, sp, pose, o) => { for (let i = 1; i < pts.length; i++) add(S_, Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][2] - pts[i - 1][2]) / sp, pose, pts[i - 1], pts[i], o); };
      const weg = [[84.2, 82.2], [84.35, 80.6], [84.5, 79.3], [80, 79.6], [76, 80.3], [71, 79.5], [67.6, 78.95]].map(([x, z]) => P3(x, z));
      geh(S, [...weg, LIE], 1.1, 'geh');
      const heim = []; geh(heim, [LIE, ...weg.slice().reverse()], 1.1, 'geh');
      const dauer = A => A.reduce((s_, q) => s_ + q[0], 0), heimD = dauer(heim);
      const steg = stegTermine(d, so, doy, w.temp).map(([, a, b]) => [Tum(d, a) - t0 - 30, Tum(d, b) - t0 + 30]);
      const sommer = zwischen(doy, 150, 262) && w.temp > 14;
      for (let i = 0; i < 40; i++) {
        add(S, 45 + H(d, 10 + i, 701) * 85, 'ruh', LIE, LIE, { fl: true, seed: i });
        const E_ = [], tS = dauer(S), r = H(d, 30 + i, 701);
        const frei = !steg.some(([a, b]) => tS < b && tS + 150 > a);
        if (sommer && frei && r < .55) {
          const ue = hundUfer(76.4), ua = [ue - .45, 0, 76.4], ub = P3(ue + .8, 76.6);
          geh(E_, [LIE, KOPF], 1.1, 'geh'); add(E_, 1.4, 'steh', KOPF, KOPF, { fl: true });
          add(E_, .9, 'sprung', [55.6, .86, 78.9], [53.9, 0, 78.7], { platsch: 1 });
          geh(E_, [[53.9, 0, 78.7], [51.6, 0, 77.2], [50.2, 0, 74.8], [52.8, 0, 73.0], [57.2, 0, 73.6], [62, 0, 75.2], ua], .62, 'schwimm', { nass: 1 });
          add(E_, 1.6, 'geh', [ua[0], -.15, ua[2]], ub, { nass: 1 }); add(E_, 2.6, 'schuettel', ub, ub, { nass: 1, fl: false });
          geh(E_, [ub, WURZEL, LIE], 2.2, 'lauf', { nass: 1 });
          E_.push([60 + H(d, 50 + i, 701) * 50, 'ruh', LIE, LIE, { fl: true, nass: 1, seed: i + 7 }]);
        } else if (r < .85) {
          const a = P3(hundUfer(76) + .6, 76), b = P3(hundUfer(74.6) + .14, 74.6);
          geh(E_, [LIE, WURZEL, a], 1.0, 'geh'); add(E_, 4.5, 'schnupper', a, a, { fl: true });
          geh(E_, [a, b], .8, 'geh'); add(E_, 5, 'trink', b, b, { fl: true });
          geh(E_, [b, a, WURZEL, LIE], 1.0, 'geh');
        } else { add(E_, 3, 'steh', LIE, LIE, { fl: true }); add(E_, 18 + H(d, 60 + i, 701) * 14, 'sitz', LIE, LIE, { fl: true }); }
        if (tS + dauer(E_) + 60 + heimD > t1 - t0) break;
        S.push(...E_);
      }
      const rest = t1 - t0 - heimD - dauer(S); if (rest > 0) add(S, rest, 'ruh', LIE, LIE, { fl: true, seed: 99 });
      S.push(...heim);
      plan = { t0, S };
    }
    hundPlaene.set(d, plan);
    return plan;
  };
  L.hundPlan = hundPlan;
  const hund = () => {
    const { T, d } = C;
    const plan = hundPlan(d); if (!plan) return;
    let t = HUND_Q !== null ? +HUND_Q : T - plan.t0;
    if (t < 0) return;
    let i = 0; while (i < plan.S.length && t >= plan.S[i][0]) { t -= plan.S[i][0]; i++; }
    if (i >= plan.S.length) return;
    const [dur, art, A, B, o] = plan.S[i], f = clamp(t / dur, 0, 1);
    let X = mix(A[0], B[0], f), h = mix(A[1], B[1], f), Z = mix(A[2], B[2], f), pose = art, fr = 0, rot = 0, wedel = 0;
    const fl = A[0] === B[0] && A[2] === B[2] ? !!o.fl : B[0] < A[0], nass = o.nass ? 1 : 0;
    if (art === 'geh') { fr = Math.floor(T * 8) % 8; if (A[1] <= 0 && B[1] > 0) h = mix(-.15, B[1], f); }
    else if (art === 'lauf') fr = Math.floor(T * 12) % 8;
    else if (art === 'ruh') { const q = (t + o.seed * 13) % 75; pose = q > 52 ? 'schlaf' : 'lieg'; wedel = (t + o.seed * 5) % 17 < 2.2 ? 1 : 0; fr = Math.floor(T * 7) % 4; }
    else if (art === 'steh') fr = Math.floor(T * 7) % 4;
    else if (art === 'schnupper') fr = Math.floor(T * 5) % 4;
    else if (art === 'trink') { fr = Math.floor(T * 6) % 2; ring(X + (fl ? -.62 : .62), Z - .05, t % 1.3, .1); }
    else if (art === 'sprung') { h += 1.1 * f * (1 - f); rot = Math.round(mix(.35, -.7, f) * 10) / 10; }
    else if (art === 'schuettel') {
      fr = Math.floor(T * 14) % 4;
      if (t < 2.2) for (let q = 0; q < 2; q++) put('spritzer', Math.floor(T * 11 + q * 3) % 7, {}, X + (q ? .35 : -.35), h + .25, Z - .1, { em: .3, gross: .55 });
    }
    else if (art === 'schwimm') {
      fr = Math.floor(T * 4) % 8; const dx = B[0] - A[0], dz = B[2] - A[2], n = Math.hypot(dx, dz) + 1e-3;
      F.kiele.push([X, Z, dx / n, dz / n, 3, .25, .05, .14]);
      if (i > 0 && plan.S[i - 1][1] === 'sprung') { ring(A[0], A[2], t, .9); if (t < 1.1) put('spritzer', Math.min(6, Math.floor(t * 6)), {}, A[0], 0, A[2] - .1, { em: .3, gross: 1.3 }); }
      imWasser(X, -.04, Z, 'hund', fr, { pose, nass }, { flip: fl, ny: .4, gross: 1.15 });
      return;
    }
    if (art === 'geh' && h < 0) { imWasser(X, h, Z, 'hund', fr, { pose, nass }, { flip: fl, ny: .3, gross: 1.15 }); return; }
    put('hund', fr, { pose, nass, rot, wedel, hechel: heiss() }, X, h, Z, { flip: fl, ny: .3, gross: 1.15 });
  };
  const AKTEURE = [lichter, kamin, sauna, fernufer, zeltplatz, steg, stegBaden, moewen, spaziergang, schlittschuh, holz, adlerEis, seetaucher, renntaucher, boote, segler, flieger, ballone, sup, saeger, stockenten, otter, schellenten, schwaene, biber, laternenkanu, taucher, quelle, krebse, seeforelle, molche, sauger, sonnenbarsche, schildkroeten, fahne, kormoran, hund, rehe, reheEis, fuchs, wapiti, fischadler, raben, eisvogel, specht, libellen, schwalben, purpurschwalben, futter, veranda, fledermaeuse, gaense, steigen, herbstlaub, geier, muecken, reiher, baer, pelikane];
  L.frame = (T, E) => {
    if (!HF) return null;
    fig.neuesBild();
    F = { figuren: [], ringe: [], kiele: [], glut: [], glutFern: [], licht: new Float32Array(16), punkt: [] };
    const { d, h } = uhr(T), doy = E.S.doy, so = sonne(d);
    const wc = wetterUm(d, 12);
    const camp = (zwischen(doy, 145, 265) ? H(d, 1, 5) < .85 : H(d, 1, 5) < .12) && wc.rain < .35 && wc.snow < .05;
    const adlerSitzt = !zwischen(doy, 90, 285) && H(d, 191, 3) < .5 && zwischen(h, so.auf + .3, 11.8) && E.rain < .3;
    C = { T, E, d, h, doy, so, camp, adlerSitzt, eisR: R.eisReich(E.seeEis || 0), graben: R.eisGraben(E) };
    if (KS.W3) KS.W3.camp = camp;                                       // Haengematte, Waescheleine & Co. stehen nur mit Campern
    if (BADEN_Q !== null) { if (L.bT0 === undefined) L.bT0 = T - +BADEN_Q; C.badenTest = L.bT0; }   // Test: baden=<Sekunden seit Beginn>
    if (FLIEGER_Q !== null) { if (L.fT0 === undefined) L.fT0 = T - +FLIEGER_Q.slice(1); C.fliegerTest = [FLIEGER_Q[0], L.fT0]; }   // Test: flieger=L<s> Landung, S<s> Start
    if (WAPITI_Q !== null) { if (L.wT0 === undefined) L.wT0 = T - WAPITI_Q; C.wapitiTest = L.wT0; }   // Test: wapiti=<Sekunden seit Auftritt>
    for (const a of AKTEURE) a();
    F.glut.push(...F.glutFern);
    const k = ole();
    forellen(k); schwarm(); brut();
    if (C.eisR > 0) { F.ringe = F.ringe.filter(r => !eisAn(r[0], r[1], -.3)); F.kiele = F.kiele.filter(q => !eisAn(q[0], q[1], -.3)); }
    F.figuren.sort((a, b) => b.z - a.z);
    F.kiele.sort((a, b) => a[1] - b[1]);
    F.ringe.sort((a, b) => b[3] * Math.exp(-b[2] * .45) - a[3] * Math.exp(-a[2] * .45));
    L.letzte = F; L.C = C;
    return F;
  };
})();
