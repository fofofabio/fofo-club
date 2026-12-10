'use strict';
/* Klarer See · Figuren
   Jede Figur ist eine kleine Liste von Formen in Metern (x nach rechts, y nach oben, Ursprung am Fuss oder an der
   Wasserlinie). Gerastert wird erst, wenn sie gebraucht wird, in genau der Groesse, in der sie im Bild steht:
   ein Pixel je Bildpunkt, keine Kanten-Glaettung. Das Ergebnis landet in einem Atlas auf der Grafikkarte. */
(() => {
  const ATW = KS.ATW = 2048, ATH = KS.ATH = 2048;
  const F = KS.fig = {};
  const hx = s => { const n = parseInt(s.slice(1), 16); return [n >> 16 & 255, n >> 8 & 255, n & 255]; };
  const colc = new Map(); const col = c => { if (typeof c !== 'string') return c; let v = colc.get(c); if (!v) { v = hx(c); colc.set(c, v); } return v; };
  const h2 = (a, b) => { let h = Math.imul(a | 0, 374761393) + Math.imul(b | 0, 668265263) | 0; h = Math.imul(h ^ h >>> 13, 1274126177); return ((h ^ h >>> 16) >>> 0) / 4294967296; };
  F.h2 = h2;

  /* ---------- Formen ---------- */
  // e: Ellipse, l: Linie mit Radius, r: Rechteck, p: Vieleck. Optionen: sh (Schattierung oben/unten), em (leuchtet), pat (Muster)
  F.e = (cx, cy, rx, ry, c, o) => Object.assign({ t: 0, cx, cy, rx, ry, c: col(c), sh: .16, bb: [cx - rx, cy - ry, cx + rx, cy + ry] }, o);
  F.l = (xa, ya, xb, yb, r, c, o) => Object.assign({ t: 1, xa, ya, xb, yb, r, c: col(c), sh: .08, bb: [Math.min(xa, xb) - r, Math.min(ya, yb) - r, Math.max(xa, xb) + r, Math.max(ya, yb) + r] }, o);
  F.r = (x0, y0, x1, y1, c, o) => Object.assign({ t: 2, c: col(c), sh: .06, bb: [x0, y0, x1, y1] }, o);
  F.p = (pts, c, o) => { const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]); return Object.assign({ t: 3, pts, c: col(c), sh: .1, bb: [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)] }, o); };

  const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
  const inside = (q, x, y, px) => {
    switch (q.t) {
      case 0: {
        const rx = Math.max(q.rx, px * .55), ry = Math.max(q.ry, px * .55), a = (x - q.cx) / rx, b = (y - q.cy) / ry, rr = a * a + b * b;
        if (rr > 1) return false;
        if (!q.dith || rr < q.dith) return true;
        const ix = Math.floor(x / px) & 3, iy = Math.floor(y / px) & 3;          // weicher Rand: 4x4-Bayer-Raster
        return (BAYER[iy * 4 + ix] + .5) / 16 > (rr - q.dith) / (1 - q.dith);
      }
      case 1: { const dx = q.xb - q.xa, dy = q.yb - q.ya, L = dx * dx + dy * dy; let t = L > 0 ? ((x - q.xa) * dx + (y - q.ya) * dy) / L : 0; t = t < 0 ? 0 : t > 1 ? 1 : t; const ex = x - q.xa - dx * t, ey = y - q.ya - dy * t, r = Math.max(q.r, px * .5); return ex * ex + ey * ey <= r * r; }
      case 2: { const b = q.bb, m = px * .5; return x >= Math.min(b[0], (b[0] + b[2]) / 2 - m) && x <= Math.max(b[2], (b[0] + b[2]) / 2 + m) && y >= Math.min(b[1], (b[1] + b[3]) / 2 - m) && y <= Math.max(b[3], (b[1] + b[3]) / 2 + m); }
      case 3: { const P = q.pts; let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const a = P[i], b = P[j]; if ((a[1] > y) !== (b[1] > y) && x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0]) c = !c; } return c; }
    }
    return false;
  };

  /* Normale je Pixel im Figurenraum (x rechts, y oben, z zur Kamera): Ellipse wie eine Kugel, Linie wie ein Zylinder mit
     Kugelenden, Rechteck mit gerundeten Kanten, Vieleck wie ein Kissen (am Rand kippt die Flaeche nach aussen) */
  const normale = (q, x, y, px) => {
    switch (q.t) {
      case 0: { const rx = Math.max(q.rx, px * .55), ry = Math.max(q.ry, px * .55); let a = (x - q.cx) / rx, b = (y - q.cy) / ry; const rr = a * a + b * b; if (rr > 1) { const k = 1 / Math.sqrt(rr); a *= k; b *= k; } const z = Math.sqrt(Math.max(0, 1 - a * a - b * b)); return [a, b, z, Math.min(rx, ry) * z]; }
      case 1: { const dx = q.xb - q.xa, dy = q.yb - q.ya, L = dx * dx + dy * dy; let t = L > 0 ? ((x - q.xa) * dx + (y - q.ya) * dy) / L : 0; t = t < 0 ? 0 : t > 1 ? 1 : t;
        const r = Math.max(q.r, px * .5); let a = (x - q.xa - dx * t) / r, b = (y - q.ya - dy * t) / r; const rr = a * a + b * b; if (rr > 1) { const k = 1 / Math.sqrt(rr); a *= k; b *= k; } const z = Math.sqrt(Math.max(0, 1 - a * a - b * b)); return [a, b, z, r * z]; }
      case 2: { const b = q.bb, u = (x - (b[0] + b[2]) / 2) / Math.max((b[2] - b[0]) / 2, px), v = (y - (b[1] + b[3]) / 2) / Math.max((b[3] - b[1]) / 2, px); return [.7 * u * u * u, .7 * v * v * v, 1, Math.min(b[2] - b[0], b[3] - b[1]) * .25]; }
      case 3: {
        const P = q.pts; let dm = 1e9, ox = 0, oy = 0;
        for (let i = 0, j = P.length - 1; i < P.length; j = i++) {
          const ax = P[j][0], ay = P[j][1], ex = P[i][0] - ax, ey = P[i][1] - ay, L = ex * ex + ey * ey;
          let t = L > 0 ? ((x - ax) * ex + (y - ay) * ey) / L : 0; t = t < 0 ? 0 : t > 1 ? 1 : t;
          const qx = ax + ex * t - x, qy = ay + ey * t - y, dd = qx * qx + qy * qy;
          if (dd < dm) { dm = dd; ox = qx; oy = qy; }
        }
        const d = Math.sqrt(dm), b = q.bb, B = Math.max(q.bev || Math.min(b[2] - b[0], b[3] - b[1]) * .42, px * 1.2), u = Math.max(0, 1 - d / B);
        const k = d > 1e-9 ? u / d : 0, z = Math.sqrt(Math.max(0, 1 - u * u)); return [ox * k, oy * k, z, B * z];
      }
    }
    return [0, 0, 1, 0];
  };

  /* ---------- Atlas ---------- */
  let sx = 0, sy = 0, sh = 0, voll = false;
  const cache = new Map();
  const platz = (w, h) => {
    if (sx + w > ATW) { sy += sh + 1; sx = 0; sh = 0; }
    if (sy + h > ATH) { voll = true; sx = sy = sh = 0; }
    const r = [sx, sy]; sx += w + 1; sh = Math.max(sh, h); return r;
  };
  F.neuesBild = () => { if (voll || sy > ATH * .9) { cache.clear(); sx = sy = sh = 0; voll = false; } };

  /* Rastert eine Figur: def(fr, v) liefert { p: [Formen], rot? } in Metern; s = Pixel je Meter; flip spiegelt nach links */
  const raster = (prims, s, flip, rot, rand, nrm) => {
    let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    const cr = Math.cos(rot || 0), sr = Math.sin(rot || 0);
    for (const q of prims) { const b = q.bb; for (const [x, y] of [[b[0], b[1]], [b[2], b[1]], [b[0], b[3]], [b[2], b[3]]]) { const X = x * cr - y * sr, Y = x * sr + y * cr; x0 = Math.min(x0, X); x1 = Math.max(x1, X); y0 = Math.min(y0, Y); y1 = Math.max(y1, Y); } }
    if (flip) { const t = x0; x0 = -x1; x1 = -t; }
    const px = 1 / s;
    const ox = Math.floor(x0 * s) - 1, oy = Math.ceil(y1 * s) + 1;          // linker Rand und oberer Rand in Pixeln (y nach oben)
    const w = Math.max(1, Math.ceil(x1 * s) + 1 - ox), h = Math.max(1, oy - (Math.floor(y0 * s) - 1));
    const d = new Uint8Array(w * h * 4), pi = rand || nrm ? new Int16Array(w * h).fill(-1) : null, dn = nrm ? new Uint8Array(w * h * 4) : null, shk = nrm ? .4 : 1;
    const gbb = {};
    // nrm 2: Formen ohne eigene Gruppe verschmelzen mit gleichfarbigen (Tierkoerper aus mehreren Ellipsen werden eine Rundung)
    if (nrm === 2) for (const q of prims) if (q.grp === undefined && q.sh !== 0 && !q.flach && !q.em) q.grp = 'c' + q.c[0] + ',' + q.c[1] + ',' + q.c[2];
    if (nrm) for (const q of prims) if (q.grp !== undefined) { const b = q.bb, g = gbb[q.grp]; if (!g) gbb[q.grp] = b.slice(); else { g[0] = Math.min(g[0], b[0]); g[1] = Math.min(g[1], b[1]); g[2] = Math.max(g[2], b[2]); g[3] = Math.max(g[3], b[3]); } }
    for (let j = 0; j < h; j++) {
      const Y0 = (oy - j - .5) * px;
      for (let i = 0; i < w; i++) {
        let X0 = (ox + i + .5) * px; if (flip) X0 = -X0;
        const X = X0 * cr + Y0 * sr, Y = -X0 * sr + Y0 * cr;
        let hit = null, hk = -1;
        for (let k = prims.length - 1; k >= 0; k--) { const q = prims[k]; const b = q.bb; if (X < b[0] - px || X > b[2] + px || Y < b[1] - px || Y > b[3] + px) continue; if (inside(q, X, Y, px)) { hit = q; hk = k; break; } }
        if (!hit) continue;
        if (pi) pi[j * w + i] = hk;
        let c = hit.c;
        if (hit.pat) { const r = hit.pat(X, Y, px); if (r) c = col(r); }
        const b = hit.grp !== undefined && gbb[hit.grp] || hit.bb, my = (b[1] + b[3]) / 2, hy = Math.max((b[3] - b[1]) / 2, px);
        const f = 1 + hit.sh * shk * Math.max(-1, Math.min(1, (Y - my) / hy));
        const o = (j * w + i) * 4;
        d[o] = Math.min(255, c[0] * f); d[o + 1] = Math.min(255, c[1] * f); d[o + 2] = Math.min(255, c[2] * f); d[o + 3] = hit.em ? 160 : 255;
        if (dn) {
          // Einzelheiten ohne eigene Rundung (sh 0: Auge, Naehte, Saum) nehmen die Normale der Form darunter
          let q = hit;
          if (hit.sh === 0 || hit.flach) for (let k = hk - 1; k >= 0; k--) { const r = prims[k], b = r.bb; if (r.sh === 0 || r.flach || X < b[0] - px || X > b[2] + px || Y < b[1] - px || Y > b[3] + px) continue; if (inside(r, X, Y, px)) { q = r; break; } }
          let nn = normale(q, X, Y, px);
          if (q.nf) { const m = q.nf(X, Y); nn = [m[0], m[1], m[2], 0]; }                       // eigene Flaechennormale (Stoff)
          if (q.grp !== undefined) {                                                       // weiche Vereinigung: Normalen nach Hoehe gewichtet, keine Kanten
            const L_ = [[nn, nn[3] + (q.dz || 0), q]]; let hb = L_[0][1];
            for (let k = prims.length - 1; k >= 0; k--) { const r = prims[k]; if (r === q || r.grp !== q.grp || r.sh === 0 || r.flach) continue; const b = r.bb; if (X < b[0] - px || X > b[2] + px || Y < b[1] - px || Y > b[3] + px || !inside(r, X, Y, px)) continue;
              const m = normale(r, X, Y, px), hm = m[3] + (r.dz || 0); L_.push([m, hm, r]); if (hm > hb) { hb = hm; q = r; } }
            if (L_.length > 1) { let sx = 0, sy = 0, sz = 0; for (const [m, hm] of L_) { const wt = Math.exp((hm - hb) / .03), ml = Math.hypot(m[0], m[1], m[2]) || 1; sx += m[0] / ml * wt; sy += m[1] / ml * wt; sz += m[2] / ml * wt; } nn = [sx, sy, sz, hb]; } }
          const rd = q.rund === undefined ? .85 : q.rund;
          let nx = (nn[0] * cr - nn[1] * sr) * rd, ny = (nn[0] * sr + nn[1] * cr) * rd; if (flip) nx = -nx;
          const nl = Math.hypot(nx, ny, nn[2]) || 1;
          dn[o] = 128 + 127 * nx / nl; dn[o + 1] = 128 + 127 * ny / nl; dn[o + 2] = 128 + 127 * nn[2] / nl; dn[o + 3] = 128 + 127 * Math.min(1, hit.gl || q.gl || 0);
        }
      }
    }
    // Kontaktschatten: wo eine spaetere Form (Arm, vorderes Bein, Kopf) ueber einer frueheren liegt, wird der Rand darunter dunkler
    if (dn && s >= 9) {
      const d0 = d.slice();
      for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
        const o = j * w + i, k = pi[o]; if (k < 0) continue;
        const qa = prims[k]; if (qa.em) continue;
        let occ = 0;
        for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const a = i + di, c = j + dj; if (a < 0 || c < 0 || a >= w || c >= h) continue;
          const k2 = pi[c * w + a]; if (k2 <= k) continue;
          const qb = prims[k2]; if (qb.sh === 0 || qb.ol === 0 || qb.flach || qb.em) continue;
          if (qa.grp !== undefined ? qa.grp === qb.grp : k2 - k < 3 && qb.c === qa.c) continue;   // Teile einer Gruppe gehen ineinander ueber
          occ++;
        }
        if (occ) { const f = occ > 1 ? .7 : .78; d[o * 4] = d0[o * 4] * f; d[o * 4 + 1] = d0[o * 4 + 1] * f; d[o * 4 + 2] = d0[o * 4 + 2] * f; }
      }
    }
    // Kontur: freie Pixel neben der Figur bekommen die abgedunkelte Mischfarbe ihrer Nachbarn (nur ab 10 px/m, sonst wird die Figur zu fett)
    if (rand && s >= 10) {
      const d0 = d.slice();
      for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
        const o = j * w + i; if (d0[o * 4 + 3]) continue;
        let r = 0, gg = 0, b = 0, n = 0, ux = 0, uy = 0;
        for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const a = i + di, c = j + dj; if (a < 0 || c < 0 || a >= w || c >= h) continue;
          const q = c * w + a; if (d0[q * 4 + 3] !== 255 || pi[q] < 0 || prims[pi[q]].ol === 0) continue;
          r += d0[q * 4]; gg += d0[q * 4 + 1]; b += d0[q * 4 + 2]; n++; ux -= di; uy += dj;
        }
        if (!n) continue;
        d[o * 4] = r / n * rand; d[o * 4 + 1] = gg / n * rand; d[o * 4 + 2] = b / n * rand; d[o * 4 + 3] = 255;
        if (dn) { const ul = Math.hypot(ux, uy) || 1, nx = ux / ul * .92, ny = uy / ul * .92; dn[o * 4] = 128 + 127 * nx; dn[o * 4 + 1] = 128 + 127 * ny; dn[o * 4 + 2] = 128 + 127 * .39; dn[o * 4 + 3] = 128; }
      }
    }
    return { d, n: dn, w, h, ox, oy };
  };

  // Tiere ohne eigene Normalenbehandlung: gleichfarbige Formen verschmelzen zu einer Rundung (nrm 2), Licht kommt je Pixel
  const AUTO_N = new Set(['wapiti', 'taucher_v', 'renntaucher', 'fisch', 'fischadler', 'eisvogel', 'specht', 'schwalbe', 'fledermaus', 'gans', 'geier', 'pelikan', 'reiher', 'saeger', 'otter',
    'schellente', 'meise', 'haeher', 'kolibri', 'junko', 'drossel', 'moewe', 'kormoran', 'schildkroete', 'stockente', 'schwan', 'seeadler', 'rabe', 'biber', 'krebs', 'molch', 'sauger', 'sonnenbarsch']);
  /* Liefert Atlasplatz und Lage einer Figur; gleiche Figur in gleicher Groesse wird nur einmal gerastert */
  F.q = s => Math.exp(Math.round(Math.log(Math.max(s, .5)) / .035) * .035);
  F.hole = (name, fr, v, vk, s, flip) => {
    const sq = F.q(s), key = name + '|' + fr + '|' + vk + '|' + sq.toFixed(3) + (flip ? 'f' : '');
    let e = cache.get(key);
    if (!e) {
      const g = F.buch[name](fr, v || {}); const r = raster(g.p, sq, flip, g.rot, g.rand, g.nrm || (AUTO_N.has(name) ? 2 : 0));
      const [ax, ay] = platz(r.w, r.h);
      KS.R.atlasPut(ax, ay, r.w, r.h, r.d, r.n);
      e = { a: [ax, ay, r.w, r.h], ox: r.ox, oy: r.oy, s: sq };
      cache.set(key, e);
    }
    return e;
  };
  /* Figur an einen Weltpunkt stellen (X, h, Z) -> Eintrag fuer den Renderer */
  F.stelle = (name, fr, v, X, h, Z, o) => {
    const R = KS.R; o = o || {};
    const s = R.F / Z * (o.gross || 1);
    const ax = R.CX + R.F * X / Z, ay = R.YH + R.F * (R.C.EH - h) / Z;
    if (ax < -s * 4 - 80 || ax > R.W + s * 4 + 80) return null;
    const e = F.hole(name, fr, v, o.vk || (v ? JSON.stringify(v) : ''), s, o.flip);
    const x = Math.round(ax) + e.ox, y = Math.round(ay) - e.oy;
    if (x + e.a[2] < 0 || x > R.W || y + e.a[3] < 0 || y > R.H) return null;
    return { x, y, w: e.a[2], h: e.a[3], a: e.a, z: Z, mode: o.mode || 0, cut: o.cut || 0, alpha: o.alpha, wz: o.wz, keinSpiegel: o.keinSpiegel, nx: o.nx, ny: o.ny, nz: o.nz, em: o.em };
  };

  /* ---------- Figurenbuch ---------- */
  const { e, l, r, p } = F;
  const B = F.buch = {};
  const sw = (fr, n) => Math.sin(fr / n * 2 * Math.PI);
  const HAUT = F.HAUT = ['#d9a27c', '#b07850', '#7a4e34', '#e8bc98'];

  /* Mensch: v = { jacke, hose, haar, haut, arm (nackte Arme), hut, gr (Groesse), bade (Badezeug: Beine und Fuesse nackt),
     lang (Zopf), geh (beim Tragen), durch (letzter Hieb), muetze + bommel (Strickmuetze), schal, hand (Handschuhe), kurzarm (T-Shirt), kurz (kurze Hose), frisur ('kurz' | 'lang' | 'zopf' | 'dutt'), bart, rucksack, pose: 'steh' | 'geh' | 'sitz' | 'hock' | 'wurf' | 'angel' | 'trag' |
     'hack' | 'bombe' | 'kerze' | 'schwimm' }
     Gebaut aus einem kleinen Skelett (Huefte, Knie, Fuss, Schulter, Ellbogen, Hand): hinteres Bein und hinterer Arm dunkler,
     beim Gehen beugt sich das schwingende Knie und der Koerper wippt; Haende, Schuhe, taillierte Jacke mit Saum, Kragen und
     Reissverschlusskante; Kopf mit Haarkappe, Pony, Auge und Nase, auf Wunsch Zopf und Hut; farbige Kontur ab 10 px/m */
  const dunkel = (c, f) => col(c).map(x => Math.round(Math.min(255, x * f)));
  B.mensch = (fr, v) => {
    const g = v.gr || 1, ps = v.pose || 'steh', P = [];
    const J = v.jacke, K = v.haut || HAUT[0], Hh = v.haar || '#3a2a1e', A = v.arm || J;
    const Jd = dunkel(J, .72), Ad = dunkel(A, .74), Kd = dunkel(K, .84);
    const bein = v.bade ? K : v.hose, beinD = v.bade ? Kd : dunkel(v.hose, .72), schuh = v.bade ? Kd : '#2a2420', schuhD = v.bade ? dunkel(K, .7) : '#1c1814';
    const S = t => t * g, L = (p, q, r, c, o) => l(S(p[0]), S(p[1]), S(q[0]), S(q[1]), S(r), c, o);
    const E = (cx, cy, rx, ry, c, o) => e(S(cx), S(cy), S(rx), S(ry), c, o), Pg = (pts, c, o) => p(pts.map(([x, y]) => [S(x), S(y)]), c, o);
    const beinZ = (h, k, f, c, cs, cu, gr) => { const G = { grp: gr || 'b' }; P.push(L(h, k, .074, c, G), L(k, [f[0], f[1] + .05], .058, cu || c, G)); if (!v.bade || ps !== 'schwimm') P.push(E(f[0] + .045, f[1] - .01, v.bade ? .06 : .085, .038, cs, { sh: .25, gl: v.bade ? .08 : .3, grp: gr || 'b' })); };
    const Hc = v.hand || K, HcD = v.hand ? dunkel(v.hand, .78) : Kd;
    const ar = v.arm ? .9 : 1, arm = (s0, el, ha, c, kh, fern) => {
      const G = { grp: fern ? 'af' : 'an' };
      if (v.kurzarm && !v.arm) { const sk = fern ? Kd : K, m = [s0[0] + (el[0] - s0[0]) * .5, s0[1] + (el[1] - s0[1]) * .5];   // nackter Arm, kurzer Aermel
        P.push(L(s0, el, .048, sk, G), L(el, ha, .042, sk, G), L(s0, m, .062, c, { grp: G.grp, dz: .012 }), E(ha[0], ha[1], .044, .046, kh || Hc, { sh: 0 })); return; }
      P.push(L(s0, el, .056 * ar, c, G), L(el, ha, .048 * ar, c, G), E(ha[0], ha[1], v.hand ? .05 : .044, v.hand ? .05 : .046, kh || Hc, { sh: 0 })); };
    const rumpf = (h, s0) => {
      const dx = s0[0] - h[0], dy = s0[1] - h[1], L0 = Math.hypot(dx, dy), u = [dx / L0, dy / L0], n = [u[1], -u[0]];
      const Q = (al, of) => [h[0] + u[0] * al + n[0] * of, h[1] + u[1] * al + n[1] * of];
      P.push(Pg([Q(-.09, -.13), Q(L0 * .5, -.12), Q(L0 - .04, -.14), Q(L0 + .035, -.09), Q(L0 + .045, .05), Q(L0 - .03, .13), Q(L0 * .45, .115), Q(-.09, .125)], J, { sh: .14, grp: 't' }));
      if (!v.bade) {
        P.push(L(Q(L0 - .07, .1), Q(-.06, .1), .011, Jd, { sh: 0 }), L(Q(-.07, -.12), Q(-.07, .12), .014, Jd, { sh: 0 }), E(...Q(L0 + .035, 0), .065, .032, Jd, { sh: 0 }));
        if (v.kurzarm) P.push(L(Q(-.04, -.125), Q(-.04, .12), .02, '#3a2a1e', { sh: 0, gl: .25 }));                // Guertel
        else P.push(L(Q(.1, .02), Q(.1, .09), .012, Jd, { sh: 0 }));                                              // Taschenklappe
      }
      else if (v.jacke !== K) P.push(L(Q(L0 - .02, -.05), Q(L0 - .02, .06), .016, Kd, { sh: 0 }));                    // Ausschnitt am Badeanzug
      return [Q(L0 + .1, .02), u];
    };
    const kopf = (cx, cy) => {
      // Kinder: Kopf im Verhaeltnis groesser (skaliert um den Halsansatz), sonst wirken sie wie geschrumpfte Erwachsene
      const f = g < .9 ? 1 + (.9 - g) * 1.3 : 1, px = cx, py = cy - .17, X_ = x => px + (x - px) * f, Y_ = y => py + (y - py) * f;
      const Lk = (q0, q1, r, c, o) => L([X_(q0[0]), Y_(q0[1])], [X_(q1[0]), Y_(q1[1])], r * f, c, o), Ek = (x, y, rx, ry, c, o) => E(X_(x), Y_(y), rx * f, ry * f, c, o);
      const fz = v.frisur || (v.lang ? 'zopf' : 'kurz'), Hd = dunkel(Hh, .76), hg = { gl: .38 }, gehK = ps === 'geh' || !!v.geh;
      const sw2 = gehK ? Math.sin(fr / 8 * 2 * Math.PI) : 0, verdeckt = v.hut || v.muetze;
      P.push(Lk([cx - .04, cy - .17], [cx - .015, cy - .06], .045, Kd));                                       // Hals
      // Haar hinter dem Kopf: offen bis auf die Schultern, Pferdeschwanz (schwingt beim Gehen) oder Dutt
      if (fz === 'lang') P.push(Lk([cx - .055, cy + .03], [cx - .09, cy - .19], .072, Hd, hg), Lk([cx - .03, cy + .02], [cx - .06, cy - .16], .05, Hh, hg));
      if (fz === 'zopf') { const t = [cx - .2 - .025 * sw2, cy - .11 + .025 * Math.abs(sw2)];
        P.push(Ek(cx - .105, cy + .03, .038, .038, Hd, hg), Lk([cx - .115, cy + .025], t, .034, Hh, hg), Ek(t[0], t[1] - .01, .028, .036, Hd, hg)); }
      if (fz === 'dutt' && !verdeckt) P.push(Ek(cx - .1, cy + .085, .052, .05, Hh, Object.assign({ sh: .25 }, hg)));
      P.push(Ek(cx - .025, cy + .02, .102, .1, Hh, Object.assign({ sh: .22, grp: 'k' }, hg)));                // Haarkappe
      P.push(Ek(cx + .022, cy - .018, .084, .098, K, { sh: .1, gl: .08, grp: 'k', dz: .02 }));                 // Gesicht
      if (fz !== 'lang') P.push(Ek(cx - .018, cy - .016, .022, .032, Kd, { sh: .15 }));                       // Ohr
      else P.push(Lk([cx - .025, cy + .06], [cx - .04, cy - .1], .036, Hh, hg));                               // Straehne ueber dem Ohr
      if (v.bart) P.push(Ek(cx + .045, cy - .075, .062, .042, v.bart, { sh: .1, gl: .2 }), Lk([cx + .06, cy - .04], [cx + .1, cy - .042], .016, v.bart, { sh: 0 }));
      P.push(Ek(cx + .005, cy + .072, .086, .04, Hh, Object.assign({ sh: .1, grp: 'k', dz: .07 }, hg)));      // Pony
      P.push(Ek(cx + .098, cy - .012, .02, .022, K, { sh: 0 }), Ek(cx + .052, cy + .012, .012, .013, '#241a14', { sh: 0 }));
      if (v.hut) P.push(Lk([cx - .15, cy + .085], [cx + .16, cy + .08], .02, v.hut, { sh: 0 }), Ek(cx - .005, cy + .135, .098, .055, v.hut));
      else if (v.muetze) {
        P.push(Ek(cx - .012, cy + .075, .108, .078, v.muetze, { sh: .25, grp: 'm' }), Lk([cx - .115, cy + .05], [cx + .1, cy + .052], .026, dunkel(v.muetze, .76), { sh: 0 }));
        if (v.bommel) P.push(Ek(cx - .03, cy + .165, .046, .044, v.bommel, { sh: .2 }));
      }
    };
    // Schal: Wickel um den Hals, ein Ende vorn auf der Brust, eines flattert beim Gehen nach hinten
    const schal = (s0, geh) => {
      if (!v.schal) return;
      const sd = dunkel(v.schal, .74), w = geh ? .035 * Math.sin(fr / 8 * 4 * Math.PI) : 0;
      P.push(L([s0[0] - .05, s0[1] + .02], [s0[0] - .15 - (geh ? .05 : 0), s0[1] - .1 + w], .03, sd, { sh: 0 }));
      P.push(L([s0[0] - .075, s0[1] + .045], [s0[0] + .085, s0[1] + .05], .048, v.schal, { sh: .2 }));
      P.push(L([s0[0] + .055, s0[1] + .02], [s0[0] + .075, s0[1] - .2], .03, v.schal, { sh: .15 }), L([s0[0] + .06, s0[1] - .17], [s0[0] + .078, s0[1] - .2], .03, sd, { sh: 0 }));
    };
    if (ps === 'schwimm') {                                            // Kopf und Schultern im Wasser, Kraulzug
      const a = sw(fr, 8), b = Math.cos(fr / 8 * 2 * Math.PI);
      P.push(E(0, .03, .2, .07, J));
      if (b > 0) arm([.08, .06], [.16 + .12 * a, .14 + .1 * b], [.24 + .26 * a, .1 + .16 * b], A);
      kopf(.06, .17);
      return { p: P, rand: .5, nrm: 1 };
    }
    if (ps === 'bombe') {                                              // Arschbombe: Knie an der Brust, Arme drumherum
      P.push(L([0, .58], [.3, .72], .1, bein), L([.3, .72], [.24, .32], .085, bein), E(.06, .56, .15, .1, v.hose));
      rumpf([0, .6], [.05, 1.0]); arm([.06, .96], [.2, .78], [.32, .64], A); kopf(.14, 1.17);
      return { p: P, rand: .5, nrm: 1 };
    }
    if (ps === 'kerze') {                                              // gestreckt, Arme hoch
      P.push(L([-.03, .9], [-.05, .08], .072, beinD), L([.03, .9], [.05, .08], .072, bein));
      arm([-.02, 1.38], [-.06, 1.7], [-.1, 2.0], Ad); rumpf([0, .95], [0, 1.4]); P.push(E(0, .9, .13, .1, v.hose, { sh: .2 })); arm([.03, 1.38], [.07, 1.7], [.1, 2.0], A); kopf(.03, 1.6);
      return { p: P, rand: .5, nrm: 1 };
    }
    // Skelett je Pose: hu Huefte, sc Schulter, kp Kopf, BH/BV Bein hinten/vorn [Huefte, Knie, Fuss], AH/AV Arm hinten/vorn [Schulter, Ellbogen, Hand]
    let hu, sc, kp, BH, BV, AH, AV, vor = null, hinter = null;
    const gehBeine = (ph, bob) => {
      const leg = q => { const fx = .2 * Math.sin(q), sw0 = Math.max(0, Math.cos(q)); return [[0, .92 + bob], [fx * .45 + .045 + .07 * sw0, .5 + bob + .05 * sw0], [fx, .05 + .09 * Math.pow(sw0, 1.5)]]; };
      return [leg(ph + Math.PI), leg(ph)];
    };
    const ph = fr / 8 * 2 * Math.PI;
    if (ps === 'sitz') {
      const a = sw(fr, 16) * .04;
      hu = [0, .5]; sc = [.02, .97]; kp = [.06, 1.16];
      BH = [[-.02, .5], [.33, .53], [.35, .05]]; BV = [[.02, .5], [.36, .5], [.38, .05]];
      AH = [[0, .94], [.08, .74], [.26, .6]]; AV = [[.03, .94], [.13, .74], [.3, .6 + a]];
    } else if (ps === 'hock') {
      hu = [-.02, .42]; sc = [.16, .84]; kp = [.25, 1.02];
      BH = [[-.03, .42], [.2, .48], [.16, .03]]; BV = [[.0, .42], [.26, .44], [.22, .03]];
      AH = [[.14, .82], [.25, .62], [.36, .47]]; AV = [[.17, .82], [.3, .6], [.42, .45]];
    } else if (ps === 'hack') {                                        // Holzhacken (16 Bilder): ausholen bis hinter den Kopf, halten, durchziehen
      const HA = [-.42, -.3, .05, .55, 1.05, 1.5, 1.85, 2.05, 2.15, 2.15, .75, -.45, -.45, -.45, -.42, -.42];
      const hk = fr % 16, ha = v.durch && hk >= 11 && hk <= 13 ? -.72 : HA[hk];
      const lean = hk >= 10 && hk <= 13 ? .1 : hk >= 7 && hk <= 9 ? -.03 : .04;
      hu = [0, .9]; sc = [.02 + lean, 1.38]; kp = [.05 + lean * 1.3, 1.58];
      BH = [[-.03, .9], [-.11, .5], [-.19, .05]]; BV = [[.03, .9], [.12, .5], [.17, .05]];
      const ca = Math.cos(ha), sa = Math.sin(ha), h1 = [sc[0] + .44 * ca, 1.33 + .44 * sa], h2_ = [h1[0] - .11 * ca, h1[1] - .11 * sa];
      AH = [[sc[0] - .02, sc[1] - .02], [(sc[0] + h2_[0]) / 2 - .04, (sc[1] + h2_[1]) / 2 - .03], h2_]; AV = [[sc[0] + .02, sc[1] - .02], [(sc[0] + h1[0]) / 2 + .02, (sc[1] + h1[1]) / 2 - .05], h1];
      const ex = h1[0] + .6 * ca, ey = h1[1] + .6 * sa;
      vor = () => P.push(L([h2_[0] - .04 * ca, h2_[1] - .04 * sa], [ex, ey], .022, '#8a6a44', { sh: 0 }), L([ex, ey], [ex + .13 * sa, ey - .13 * ca], .045, '#8e959c', { sh: .1 }), L([ex, ey], [ex - .05 * sa, ey + .05 * ca], .04, '#55595e', { sh: 0 }));
    } else {
      const geh = ps === 'geh' || v.geh, s1 = Math.sin(ph), bob = geh ? -.025 * Math.abs(s1) : 0;
      hu = [0, .92 + bob]; sc = [geh ? .03 : .02, 1.39 + bob]; kp = [geh ? .065 : .045, 1.59 + bob];
      if (geh) [BH, BV] = gehBeine(ph, bob);
      else { BH = [[-.02, .92], [-.03, .5], [-.05, .05]]; BV = [[.03, .92], [.04, .5], [ps === 'wurf' ? .14 : .03, .05]]; }
      const hx = geh ? .2 * s1 : 0;
      AH = [[sc[0] - .02, sc[1] - .03], [sc[0] - .03 + hx * .4, 1.13 + bob], [sc[0] + hx, .9 + bob + .03 * Math.abs(s1)]];
      AV = [[sc[0] + .02, sc[1] - .03], [sc[0] + .04 - hx * .4, 1.13 + bob], [sc[0] + .05 - hx, .9 + bob + .03 * Math.abs(s1)]];
      if (ps === 'steh') {                                             // Stehen (32 Bilder): Bild 20-27 zeigt der vordere Arm auf etwas, sonst bei Frost Haende in den Taschen
        const k = fr % 32, a = k >= 20 && k < 28 ? Math.min(1, (k - 19) / 2, (28 - k) / 2) : 0;
        if (a > 0) AV = [AV[0], [sc[0] + .06 + .12 * a, 1.13 + .13 * a], [sc[0] + .06 + .34 * a, .9 + .44 * a]];
        else if (v.hand) AV = [AV[0], [sc[0] + .07, 1.13], [sc[0] + .03, .97]];
        if (v.hand) AH = [AH[0], [sc[0] + .03, 1.13], [sc[0] - .02, .97]];
      }
      if (ps === 'wurf') {
        const t = (fr % 12) / 12, a = t < .5 ? -2.4 + t * 2 : -1.4 + (t - .5) * 5.5, ha = [.02 + .5 * Math.cos(a), 1.35 + .5 * Math.sin(a)];
        AV = [AV[0], [(AV[0][0] + ha[0]) / 2 - .03, (AV[0][1] + ha[1]) / 2 - .06], ha]; AH = [AH[0], [.12, 1.18], [.26, 1.16]];
      }
      if (ps === 'angel') {
        AV = [AV[0], [.17, 1.13], [.32, 1.15]]; AH = [AH[0], [.12, 1.1], [.25, 1.12]];
        const t = (fr % 24) / 24, w = t < .15 ? -1.2 + t * 6 : t < .25 ? .6 - (t - .15) * 8 : .55;
        vor = () => P.push(L([.22, 1.1], [.32 + 2.2 * Math.cos(w), 1.15 + 2.2 * Math.sin(w)], .012, '#2a2a2a', { sh: 0, ol: 0 }));
      }
      if (ps === 'trag') {
        AV = [AV[0], [.15, 1.12], [.32, 1.12]]; AH = [AH[0], [.12, 1.08], [.26, 1.1]];
        vor = () => P.push(E(.27, 1.18, .22, .12, '#8a6440', { sh: .25 }), E(.12, 1.22, .05, .05, '#d8b484'), E(.25, 1.15, .05, .05, '#d2ac7c'), E(.38, 1.23, .05, .05, '#d8b484'));
      }
    }
    // Haende vom Aufrufer (Paddel): Ellbogen per IK, nach unten geknickt
    if (v.haende) {
      const ik = (S, Hd) => { const L1 = .23, L2 = .23, dx = Hd[0] - S[0], dy = Hd[1] - S[1], d0 = Math.hypot(dx, dy) || 1e-6, dd = Math.min(d0, L1 + L2 - .005);
        const a_ = (L1 * L1 - L2 * L2 + dd * dd) / (2 * dd), h = Math.sqrt(Math.max(0, L1 * L1 - a_ * a_)), ux = dx / d0, uy = dy / d0; return [S[0] + ux * a_ + uy * h, S[1] + uy * a_ - ux * h]; };
      AH = [AH[0], ik(AH[0], v.haende[0]), v.haende[0]]; AV = [AV[0], ik(AV[0], v.haende[1]), v.haende[1]];
    }
    arm(AH[0], AH[1], AH[2], Ad, HcD, true);
    if (hinter) hinter();
    beinZ(BH[0], BH[1], BH[2], beinD, schuhD, v.kurz ? Kd : null, 'bf');
    beinZ(BV[0], BV[1], BV[2], bein, schuh, v.kurz ? K : null, 'bn');
    const ruck = v.rucksack && !v.bade ? [hu[0] + (sc[0] - hu[0]) * .62 - .15, hu[1] + (sc[1] - hu[1]) * .62] : null;
    if (ruck) P.push(E(ruck[0], ruck[1], .1, .2, v.rucksack, { sh: .2, gl: .12, bev: .06 }), E(ruck[0] + .005, ruck[1] + .17, .09, .05, dunkel(v.rucksack, .75), { sh: .15 }),
      E(ruck[0] - .07, ruck[1] - .09, .04, .07, dunkel(v.rucksack, .85), { sh: .1 }));
    rumpf(hu, sc);
    if (ruck) P.push(L([sc[0] - .01, sc[1] - .02], [hu[0] + (sc[0] - hu[0]) * .45 + .04, hu[1] + (sc[1] - hu[1]) * .45], .02, dunkel(v.rucksack, .6), { sh: 0 }));
    if (v.bade) P.push(E(hu[0] + .005, hu[1] - .005, .135, .105, v.hose, { sh: .2 }));                 // Badehose ueber dem Rumpfansatz
    schal(sc, ps === 'geh' || !!v.geh);
    if (vor && ps === 'hack') vor();
    if (vor && ps === 'trag') vor();
    arm(AV[0], AV[1], AV[2], A);
    if (vor && ps === 'angel') vor();
    kopf(kp[0], kp[1]);
    return { p: P, rand: .5, nrm: 1 };
  };
  /* Reh (Kolumbianischer Schwarzwedelhirsch) und Kitz: v.pose 'geh' | 'aes' (grasen) | 'trink' | 'steh', v.winter (graues
     Winterfell), v.kitz (kleiner, gefleckt). Tiefe Brust, Keule, schlanke Laeufe mit Gelenk (Vorderfusswurzel knickt nach vorn,
     Sprunggelenk nach hinten, per IK zum Huf), Viertakt-Schritt mit gehobenem Huf, grosse Lauscher mit Ohrenspiel, schwarzer
     Wedel ueber hellem Spiegel, helle Kehle und Schnauzenband, nasse Nase */
  B.reh = (fr, v) => {
    const k = v.kitz ? .62 : 1, S = t => t * k, P = [];
    const c = col(v.winter ? '#7c7268' : v.kitz ? '#a8744a' : '#946642'), hl = col(v.winter ? '#b8b0a4' : '#d8bc96'), sw_ = '#241a14';
    const ps = v.pose || 'steh', geh = ps === 'geh', tief = ps === 'aes' || ps === 'trink';
    const E = (x, y, rx, ry, cc, o) => e(S(x), S(y), S(rx), S(ry), cc, o), Lq = (a, b, r, cc, o) => l(S(a[0]), S(a[1]), S(b[0]), S(b[1]), S(r), cc, o), Pq = (pts, cc, o) => p(pts.map(([x, y]) => [S(x), S(y)]), cc, o);
    const punkte = v.kitz ? (x, y) => (h2(Math.floor(x / k * 16), Math.floor(y / k * 16)) > .8 && y > S(.96) ? '#efe4cf' : null) : null;
    const KF = o => Object.assign({ grp: 'k', gl: .12, pat: punkte }, o);
    // Lauf: Ansatz A, Huf F; Gelenk dazwischen per IK (seite +1 nach vorn, -1 nach hinten)
    let gi = 0;
    const lauf = (A, F, L1, L2, seite, cc) => {
      const dx = F[0] - A[0], dy = F[1] - A[1], d0 = Math.hypot(dx, dy), ux = dx / d0, uy = dy / d0, dd = Math.min(d0, L1 + L2 - .01);
      const a = (L1 * L1 - L2 * L2 + dd * dd) / (2 * dd), h = Math.sqrt(Math.max(0, L1 * L1 - a * a)), J = [A[0] + ux * a - uy * h * seite, A[1] + uy * a + ux * h * seite];
      const F2 = [A[0] + ux * dd, A[1] + uy * dd], G = { grp: 'l' + gi++, gl: .1 };
      P.push(Lq(A, J, .048, cc, G), Lq(J, F2, .025, cc, G), E(F2[0] + .02, F2[1] - .008, .034, .024, sw_, { sh: 0, gl: .3 }));
    };
    // Viertakt: Huf steht 62 % der Zeit und gleitet nach hinten, schwingt dann angehoben nach vorn
    const huf = (x0, off) => {
      if (!geh) return [x0, .03];
      const f = ((fr / 8 + off) % 1 + 1) % 1, A = .42;
      if (f < .62) return [x0 + A * (.5 - f / .62), .03];
      const t = (f - .62) / .38; return [x0 - A / 2 + A * t, .03 + .11 * Math.sin(Math.PI * t)];
    };
    const by = geh ? .012 * Math.sin(fr / 8 * 4 * Math.PI) : 0, cF = dunkel(c, .66), cN = dunkel(c, .9);
    // ferne Laeufe
    lauf([.25, .8 + by], huf(.25, .75), .38, .38, 1, cF);
    lauf([-.37, .76 + by], huf(-.45, .5), .42, .36, -1, cF);
    // Rumpf, Brust, Keule, heller Bauch, Spiegel und schwarzer Wedel (zuckt ab und zu)
    const wed = (fr % 16) < 2 && !geh ? .06 : 0;
    P.push(E(-.56, .98 + by + wed * .6, .075, .12, hl, { sh: .1 }), E(-.6, 1.05 + by + wed, .045, .1, sw_, { sh: .15, gl: .2 }));
    P.push(E(-.04, .98 + by, .52, .215, c, KF({ sh: .2, dz: .035 })), E(.26, .95 + by, .24, .215, c, KF({ sh: .2 })), E(-.36, .995 + by, .22, .21, c, KF({ sh: .2, dz: .01 })));
    P.push(E(.0, .8 + by, .34, .045, hl, { sh: 0, flach: 1 }));
    // nahe Laeufe
    lauf([-.33, .74 + by], huf(-.41, 0), .42, .36, -1, cN);
    lauf([.3, .78 + by], huf(.3, .25), .38, .38, 1, cN);
    // Hals vom Widerrist zum Kopf, helle Kehle
    const [hx, hy] = ps === 'steh' ? [.8, 1.52] : geh ? [.9, 1.4 + .015 * Math.cos(fr / 8 * 4 * Math.PI)] : ps === 'trink' ? [1.0, .12] : [1.0, .22 + .03 * sw(fr, 6)];
    if (tief) P.push(Pq([[.14, 1.1], [.3, 1.17], [hx - .1, hy + .12], [hx + .05, hy + .01], [.64, .95], [.36, .84]], c, KF({ sh: .15, bev: .08 })));   // Hals beim Aesen: Ansatz quer zur Halsachse
    else P.push(Pq([[.14, 1.1 + by], [.34, 1.2 + by], [hx - .07, hy + .07], [hx + .02, hy - .05], [.52, .92 + by], [.34, .84 + by]], c, KF({ sh: .15, bev: .09 })));
    if (!tief) P.push(Lq([.52, 1.0 + by], [hx - .02, hy - .07], .03, hl, { sh: 0, flach: 1 }));
    // Kopf: Neigung th (Schnauze nach unten), Lauscher drehen mit; Ohrenspiel alle paar Bilder
    const th = tief ? -1.35 : geh ? -.4 : -.3, ct = Math.cos(th), st = Math.sin(th);
    const R = ([x, y]) => [hx + x * ct - y * st, hy + x * st + y * ct];
    const ohr = (dx, cc, wipp) => { const a = wipp, ca = Math.cos(a), sa = Math.sin(a), Q = ([x, y]) => R([dx + x * ca - y * sa, x * sa + y * ca]);
      P.push(Pq([Q([-.03, .05]), Q([-.13, .26]), Q([-.05, .31]), Q([.03, .09])], cc, { sh: .1, bev: .03, gl: .05 })); };
    const spiel = (fr % 12) < 2 ? .35 : (fr % 12) < 3 ? .15 : 0;
    ohr(-.05, dunkel(c, .7), .1);
    P.push(E(hx, hy, .11, .09, c, { sh: .15, grp: 'h', gl: .1 }), Pq([R([.03, .06]), R([.24, .0]), R([.26, -.05]), R([.05, -.085])], dunkel(c, .92), { sh: .1, bev: .03, grp: 'h', gl: .1 }));
    P.push(E(...R([.2, -.07]), .035, .02, hl, { sh: 0, flach: 1 }), E(...R([.255, -.03]), .03, .028, sw_, { sh: .1, gl: .9 }), E(...R([.07, .03]), .016, .016, sw_, { sh: 0, gl: 1 }));
    ohr(.0, c, -.15 + spiel);
    return { p: P, rand: .45, nrm: 1 };
  };
  /* Wapiti (Roosevelt-Wapiti), nur am fernen Ufer zu sehen, darum grob: v.pose 'geh' | 'steh' | 'aes' | 'trink', v.kalb, v.bulle */
  B.wapiti = (fr, v) => {
    const k = v.kalb ? .6 : v.bulle ? 1.08 : 1, S = t => t * k, P = [];
    const fell = v.kalb ? '#6a5034' : '#5a3e24', hals = v.kalb ? '#4a3622' : '#24170c', bein = '#1c140c';
    const s1 = v.pose === 'geh' ? sw(fr, 8) : 0;
    for (const [x, ph] of [[.62, 1], [.52, -1], [-.56, -1], [-.66, 1]]) P.push(l(S(x), S(1.2), S(x + .16 * s1 * ph), S(.04), S(.075), bein));
    P.push(e(0, S(1.38), S(.92), S(.38), fell, { sh: .22 }));
    P.push(e(S(-.8), S(1.42), S(.2), S(.3), '#ae966c'));                       // heller Spiegel am Hinterteil
    const tief = v.pose === 'aes' || v.pose === 'trink', hy = tief ? (v.pose === 'trink' ? .16 : .32) + .04 * sw(fr, 6) : 2.08, hx = tief ? 1.22 : 1.08;
    P.push(l(S(.55), S(1.5), S(hx - .12), S(hy + .05), S(.2), hals));          // dunkle Maehne
    P.push(e(S(hx), S(hy), S(.27), S(.13), hals), e(S(hx + .22), S(hy - .04), S(.1), S(.08), '#2e2018'), e(S(hx - .14), S(hy + .17), S(.05), S(.1), hals));
    if (v.bulle) {                                                             // Geweih: zwei Stangen weit nach hinten, Enden nach vorn
      const g = '#9c8c6e', bx = S(hx - .1), by = S(hy + .14);
      for (const o of [0, .13]) {
        P.push(l(bx - o, by, bx - .45 - o, by + .7, .05, g), l(bx - .45 - o, by + .7, bx - .95 - o, by + 1.12, .045, g));
        P.push(l(bx - .08 - o, by + .12, bx + .22 - o, by + .42, .035, g), l(bx - .42 - o, by + .64, bx - .22 - o, by + 1.0, .035, g));
      }
    }
    return { p: P };
  };
  /* Rotfuchs: v.pose 'trab' (fr 0..7, diagonaler Zweitakt) | 'schleich' (fr 0..7, tief, Viertakt) | 'lausch' (Kopf tief, schief, Ohren
     spielen) | 'sprung' (Maeusesprung, gestreckt) | 'stoss' (Kopf voran in den Boden) | 'fress' | 'sitz' (Lunte um die Pfoten); v.rot kippt.
     Schwarze Strumpflaeufe per IK, weisse Kehle und Lefze, schwarze Ohrrueckseiten, buschige Lunte mit weisser Spitze */
  B.fuchs = (fr, v) => {
    const o = col('#c8622a'), oD = dunkel(o, .66), bn = '#1e1612', bF = '#120d0a', ws = '#f0ebe2', P = [], ps = v.pose || 'trab';
    const KF = x => Object.assign({ grp: 'k', gl: .14 }, x), TF = x => Object.assign({ grp: 't', gl: .12 }, x), HF = x => Object.assign({ grp: 'h', gl: .12 }, x);
    let gi = 0;
    const lauf = (A, F, L1, L2, seite, cc, cs) => {
      const dx = F[0] - A[0], dy = F[1] - A[1], d0 = Math.hypot(dx, dy) || 1e-6, ux = dx / d0, uy = dy / d0, dd = Math.min(d0, L1 + L2 - .005);
      const a = (L1 * L1 - L2 * L2 + dd * dd) / (2 * dd), h = Math.sqrt(Math.max(0, L1 * L1 - a * a)), J = [A[0] + ux * a - uy * h * seite, A[1] + uy * a + ux * h * seite];
      const F2 = [A[0] + ux * dd, A[1] + uy * dd], G = { grp: 'l' + gi++, gl: .12 };
      P.push(l(A[0], A[1], J[0], J[1], .034, cc, Object.assign({ sh: .1 }, G)), l(J[0], J[1], F2[0], F2[1], .019, cs, Object.assign({ sh: .05 }, G)), e(F2[0] + .018, F2[1] - .004, .028, .017, cs, { sh: 0, gl: .2 }));
    };
    // Kopf an (hx, hy) mit Neigung th; ek laesst die Ohren spielen
    const kopf = (hx, hy, th, ek) => {
      const ct = Math.cos(th), st = Math.sin(th), R = ([x, y]) => [hx + x * ct - y * st, hy + x * st + y * ct];
      P.push(p([R([-.05, .03]), R([-.07 - ek, .15]), R([-.01, .05])], bF, { sh: .05, bev: .015 }));                                          // fernes Ohr
      P.push(e(hx, hy, .072, .062, o, HF({ sh: .15 })), p([R([.02, .035]), R([.17, -.015]), R([.185, -.035]), R([.03, -.05])], o, HF({ sh: .12, bev: .02 })));
      P.push(e(...R([.06, -.04]), .07, .022, ws, { sh: 0, flach: 1 }), e(...R([-.025, -.03]), .045, .035, ws, { sh: 0, flach: 1 }));        // Lefze, Wange
      P.push(e(...R([.18, -.028]), .016, .013, bn, { sh: .1, gl: .9 }), e(...R([.04, .012]), .013, .009, '#3a2410', { sh: 0, gl: 1 }), l(...R([.022, .016]), ...R([.07, .006]), .005, '#3a2410', { sh: 0, ol: 0 }));
      P.push(p([R([-.03, .035]), R([-.025 + ek, .16]), R([.025, .045])], bn, { sh: .05, bev: .02, grp: 'oh' }), p([R([-.015, .05]), R([-.018 + ek, .12]), R([.01, .055])], '#e0cdb8', { sh: 0, flach: 1 }));   // nahes Ohr
      if (v.maus) P.push(e(...R([.19, -.07]), .035, .022, '#6a625a', { sh: .2, gl: .2 }), l(...R([.16, -.08]), ...R([.1, -.12]), .006, '#6a625a', { sh: 0, ol: 0 }));
    };
    // Lunte: ein buschiger Umriss entlang der Kurve Wurzel w -> m -> Ende s (duenn an der Wurzel, am dicksten kurz vor der Spitze), weisse Spitze
    const lunte = (w, m, s) => {
      const A = [], B_ = [], N = 9, pt = t => [(1 - t) * (1 - t) * w[0] + 2 * t * (1 - t) * m[0] + t * t * s[0], (1 - t) * (1 - t) * w[1] + 2 * t * (1 - t) * m[1] + t * t * s[1]];
      let tx = 1, ty = 0;
      for (let i = 0; i <= N; i++) {
        const t = i / N, a = pt(t), b = pt(Math.min(1, t + .02)), c = pt(Math.max(0, t - .02)); tx = b[0] - c[0]; ty = b[1] - c[1]; const L = Math.hypot(tx, ty) || 1; tx /= L; ty /= L;
        const r = .026 + .05 * Math.sin(Math.PI * .5 * Math.min(1, t * 1.25)) - (t > .85 ? .02 * (t - .85) / .15 : 0);
        A.push([a[0] - ty * r, a[1] + tx * r]); B_.push([a[0] + ty * r, a[1] - tx * r]);
      }
      for (let k = 1; k < 5; k++) { const g = k / 5 * Math.PI, r = .056; A.push([s[0] + tx * Math.sin(g) * r * 1.1 - ty * Math.cos(g) * r, s[1] + ty * Math.sin(g) * r * 1.1 + tx * Math.cos(g) * r]); }
      const dx = s[0] + tx * .06 - w[0], dy = s[1] + ty * .06 - w[1], dl = dx * dx + dy * dy;
      const spitze = (x, y) => (((x - w[0]) * dx + (y - w[1]) * dy) / dl > .8 ? ws : null);
      P.push(p(A.concat(B_.reverse()), o, TF({ sh: .15, bev: .045, pat: spitze })));
    };
    if (ps === 'sitz') {
      lunte([-.12, .08], [.0, .03], [.18, .035]);
      lauf([.1, .26], [.13, .02], .13, .13, 1, oD, bF);
      P.push(e(-.06, .13, .13, .12, o, KF({ sh: .2 })), l(-.02, .16, .07, .34, .1, o, KF({ sh: .2 })), e(.1, .3, .065, .09, ws, KF({ sh: .1, dz: -.01 })));
      lauf([.06, .22], [.08, .02], .12, .12, 1, o, bn);
      P.push(e(-.04, .09, .1, .06, o, KF({ sh: .15, dz: .01 })), e(.04, .03, .05, .03, bn, { sh: .1, gl: .15 }));           // Hinterlauf, Pfote
      kopf(.12, .47, -.15, 0);
      return { p: P, rand: .45, nrm: 1, rot: v.rot || 0 };
    }
    const trab = ps === 'trab', schl = ps === 'schleich', gst = ps === 'sprung' || ps === 'stoss';
    const tief = schl ? .07 : ps === 'fress' ? .03 : 0, by = .34 - tief + (trab ? .012 * Math.abs(Math.cos(fr / 8 * 2 * Math.PI)) : 0);
    // Schritt: Trab diagonal (hinten nah + vorn fern gleichzeitig), Schleichen im Viertakt
    const pf = (x0, off) => {
      if (!trab && !schl) return [x0, .02];
      const f = ((fr / 8 + off) % 1 + 1) % 1, st = trab ? .45 : .62, A = trab ? .3 : .18, hb = trab ? .08 : .05;
      if (f < st) return [x0 + A * (.5 - f / st), .02];
      const t = (f - st) / (1 - st); return [x0 - A / 2 + A * t, .02 + hb * Math.sin(Math.PI * t)];
    };
    const ph = trab ? [0, .5, .5, 0] : [0, .25, .5, .75];
    if (gst) { lauf([.17, by - .05], [.42, by - .2], .15, .15, 1, oD, bF); lauf([-.2, by - .02], [-.46, by - .1], .15, .15, -1, oD, bF); }
    else { lauf([.17, by - .04], pf(.2, ph[2] + .25), .15, .15, 1, oD, bF); lauf([-.2, by - .02], pf(-.22, ph[2]), .16, .15, -1, oD, bF); }
    const sw_ = trab ? .02 * Math.sin(fr / 8 * 2 * Math.PI) : 0, hoch = ps === 'sprung' ? .1 : 0;
    lunte([-.27, by + .02], [-.42, by - .02 + hoch + sw_], [-.56, by - .07 + hoch * 1.4 + sw_ * 1.5]);
    P.push(l(-.2, by, .15, by + .005, .092, o, KF({ sh: .2 })), e(.17, by - .02, .105, .112, o, KF({ sh: .2, dz: -.01 })), e(-.2, by + .005, .105, .1, o, KF({ sh: .2, dz: -.01 })));
    P.push(e(.0, by - .078, .19, .022, '#dcc4a6', { sh: 0, flach: 1 }), e(.225, by - .04, .05, .062, ws, { sh: 0, flach: 1 }));                // Bauch, Brustlatz
    if (gst) { lauf([.13, by - .05], [.38, by - .24], .15, .15, 1, o, bn); lauf([-.22, by - .03], [-.5, by - .13], .16, .15, -1, o, bn); }
    else { lauf([-.22, by - .03], pf(-.25, 0), .16, .15, -1, o, bn); lauf([.14, by - .04], pf(.16, ph[1] + (trab ? 0 : .25)), .15, .15, 1, o, bn); }
    // Hals und Kopf je Pose
    const ek = ps === 'lausch' ? .02 * Math.sin(fr / 6 * 2 * Math.PI) : 0;
    const [hx, hy, th] = ps === 'stoss' ? [.42, by - .04, -.5] : ps === 'lausch' ? [.36, by + .03 + .012 * Math.sin(fr / 6 * 2 * Math.PI), -.65] : ps === 'fress' ? [.36, .08, -1.2]
      : schl ? [.38, by + .05, -.25] : ps === 'sprung' ? [.38, by + .02, -.5] : [.36, by + .11 + .008 * Math.cos(fr / 8 * 4 * Math.PI), -.12];
    P.push(l(.16, by + .03, hx - .04, hy - .01, .058, o, KF({ sh: .15 })), l(.22, by - .03, hx - .01, hy - .045, .024, ws, { sh: 0, flach: 1 }));
    kopf(hx, hy, th, ek);
    return { p: P, rand: .45, nrm: 1, rot: v.rot || 0 };
  };
  /* Seetaucher (Eistaucher): v.pose 'schwimm' | 'spaeh' (Gesicht ins Wasser, sucht Fische) | 'reck' (richtet sich auf, schlaegt
     mit den Fluegeln) | 'tauch' (kippt nach vorn) | 'unter' (unter Wasser, Fuesse rudern); v.winter = schlichtes Winterkleid.
     Prachtkleid: schwarzer Kopf mit gruenem Glanz, Dolchschnabel, rotes Auge, gestreifte Halsbaender, Schachbrettruecken */
  B.taucher_v = (fr, v) => {
    const wi = !!v.winter, sch = wi ? '#3a3c3e' : '#121518', kp = wi ? '#3e4042' : '#101a17', ws = '#e6e8e8', P = [];
    const schn = wi ? '#7a8088' : '#16181a', ps = v.pose || 'schwimm';
    // Schachbrett: Pixelraster, auf dem Mantel grosse helle Flecken, zum Schwanz und zur Flanke kleiner und seltener
    const schach = (x, y, px) => {
      if (wi) return h2(Math.floor(x / (px * 2.2)), Math.floor(y / (px * 1.6))) > .8 ? '#4c4e50' : null;
      const man = x > -.24 && x < .12 && y > .1, g = man ? Math.max(px * 2.4, .042) : Math.max(px * 2, .026);
      const i = Math.floor(x / g), j = Math.floor(y / (g * .8)), fu = x / g - i, fv = y / (g * .8) - j;
      const dicht = x > .2 ? 0 : man ? 1 : .5, gr = (fu > .2 && fu < .75 && fv > .25 && fv < .8);
      return gr && (i + j & 1) === 0 && h2(i, j + 7) < dicht ? '#dfe2e2' : null;
    };
    const halsband = y0 => (x, y, px) => {
      if (wi) return null;
      const d = y - y0, st = Math.floor(x / Math.max(px * 1.4, .012)) & 1;
      return Math.abs(d) < .022 && st ? '#d8dcdc' : Math.abs(d - .05) < .009 && st ? '#c8cccc' : null;
    };
    const vorn = (xa, ya, xb, yb) => (x, y) => x > xa + (xb - xa) * (y - ya) / (yb - ya) + .01 ? '#dcdcd8' : null;   // Winter: helle Vorderhals
    const kopf = (hx, hy, th, o) => {    // Kopf mit steiler Stirn, Neigung th, Dolchschnabel
      const c = Math.cos(th), s = Math.sin(th), R = ([x, y]) => [hx + x * c - y * s, hy + x * s + y * c], G = { grp: 'h', gl: wi ? .15 : .6 };
      P.push(e(hx, hy, .09, .072, kp, G), e(...R([.03, .024]), .058, .052, kp, G));
      if (wi) P.push(e(...R([.045, -.036]), .055, .03, '#e2e2de', { sh: .05, flach: 1 }));                    // weisse Kehle
      P.push(p([R([.06, .016]), R([.15, .002]), R([.235, -.016]), R([.15, -.024]), R([.06, -.034])], schn, { sh: .15, gl: .5, bev: .02 }));
      P.push(e(...R([.035, .012]), .011, .01, wi ? '#6a2a22' : '#8e1812', { sh: 0, gl: .8 }));
    };
    const rumpf = (b = 0) => {
      const V = pts => pts.map(([x, y]) => [x, y + b]);
      P.push(p(V([[-.44, .04], [-.36, .11], [-.18, .165], [.04, .18], [.18, .17], [.28, .12], [.32, .04], [.22, -.05], [-.2, -.06], [-.42, -.01]]), sch,
        { grp: 'k', sh: .25, bev: .09, rund: .6, gl: wi ? .2 : .4, pat: schach }));
      // Flanke an der Wasserlinie: schwarz-weiss gestreift (vorn) und Fluegelrand
      if (!wi) P.push(p(V([[.08, .0], [.26, .015], [.3, .06], [.14, .045]]), sch, { sh: .05, flach: 1, pat: (x, y, px) => Math.floor(y / Math.max(px * 1.3, .01)) & 1 ? ws : null }));
      P.push(l(-.36, .1 + b, .08, .13 + b, .012, wi ? '#2c2e30' : '#08090a', { sh: 0, flach: 1 }));
    };
    if (ps === 'unter') {
      // stromlinienfoermig, Hals gestreckt, Fluegel angelegt, Fuesse weit hinten schlagen gemeinsam
      const ph = fr / 6 * 2 * Math.PI, sk = Math.sin(ph), fuss = (dy, cc, z) => {
        const K = [-.36, -.02 + dy], Fp = [-.56 - .03 * Math.cos(ph), -.02 + dy + .07 * sk], auf = sk > 0 ? .9 : .35;
        P.push(l(K[0], K[1], Fp[0], Fp[1], .02, cc, { sh: .1, dz: z }));
        P.push(p([Fp, [Fp[0] - .11, Fp[1] + .045 * auf], [Fp[0] - .13, Fp[1]], [Fp[0] - .11, Fp[1] - .045 * auf]], cc, { sh: .1, dz: z }));
      };
      fuss(.012, '#1c1e20', -.02);
      P.push(p([[-.42, .02], [-.3, .075], [-.05, .105], [.2, .09], [.32, .05], [.34, .0], [.22, -.065], [-.1, -.085], [-.36, -.045]], sch,
        { grp: 'k', sh: .25, bev: .08, rund: .6, gl: .45, pat: (x, y, px) => y < -.035 + .02 * (x < 0 ? -x : 0) ? ws : schach(x, y, px) }));
      P.push(l(.28, .03, .44, .045, .06, kp, { grp: 'k', gl: .5, pat: halsband(.03) }));
      kopf(.5, .05, -.1);
      fuss(-.012, '#2a2c2e', .02);
      return { p: P, rand: .35, nrm: 1 };
    }
    if (ps === 'reck') {
      // richtet sich auf: weisser Bauch sichtbar, Fluegel schlagen hoch ueber dem Ruecken (8 Bilder)
      const a = .95 + 1.0 * (.5 + .5 * Math.cos(fr / 8 * 2 * Math.PI)), fl = (dx, cc, unten) => {
        const W0 = [.02 + dx, .15], c = Math.cos(a), s = Math.sin(a), Q = ([u, w]) => [W0[0] + u * c - w * s, W0[1] + u * s + w * c];
        P.push(p([Q([0, .04]), Q([.2, .08]), Q([.46, .06]), Q([.66, 0]), Q([.44, -.05]), Q([.18, -.07]), Q([0, -.04])], cc, { sh: .2, bev: .04, rund: .5, gl: .2,
          pat: unten ? null : (x, y, px) => { const u = (x - W0[0]) * c + (y - W0[1]) * s; return u < .2 && !wi && h2(Math.floor(x / (px * 2)), Math.floor(y / (px * 2))) > .78 ? '#cfd2d2' : null; } }));
      };
      fl(-.03, wi ? '#9a9c9c' : '#b8bcbc', 1);                                                                 // ferner Fluegel, helle Unterseite
      P.push(e(.08, .0, .3, .075, ws, { sh: .2, grp: 'k' }));                                                   // weisser Bauch
      rumpf();
      P.push(l(.22, .11, .3, .27, .07, kp, { grp: 'k', gl: .5, pat: wi ? vorn(.22, .11, .3, .27) : halsband(.19) }));
      kopf(.35, .31, .1);
      fl(.03, sch, 0);
      return { p: P, rand: .35, nrm: 1, rot: .5 };
    }
    const sp = ps === 'spaeh' || ps === 'tauch', bob = sp ? 0 : .012 * sw(fr, 16), nick = sp ? 0 : .01 * sw(fr + 3, 8);
    rumpf(bob);
    if (sp) {   // Hals vorgestreckt, Gesicht unter der Oberflaeche
      P.push(l(.24, .1, .38, .07, .062, kp, { grp: 'k', gl: .5, pat: halsband(.09) }));
      kopf(.44, .035, -.5);
    } else {
      P.push(l(.22, .11 + bob, .3, .26 + bob, .07, kp, { grp: 'k', gl: .5, pat: wi ? vorn(.22, .11 + bob, .3, .26 + bob) : halsband(.19 + bob) }));
      kopf(.34 + nick * .5, .3 + bob + nick, -.04 + nick * 2);
    }
    return { p: P, rand: .35, nrm: 1, rot: ps === 'tauch' ? -.45 : 0 };
  };
  /* Renntaucher (Western Grebe): v.pose 'schwimm' | 'reck' (Hals steil) | 'renn' (Balzlauf, aufrecht, Fluegel hinten) | 'tauch' | 'schlaf' */
  B.renntaucher = (fr, v) => {
    const sch = '#1e2126', gr = '#454a52', ws = '#eef0ef', gb = '#c6c23e', P = [], ps = v.pose || 'schwimm';
    const saum = (x, y, px) => { const g = Math.max(px * 1.6, .016), j = Math.floor(y / (g * .7)), fv = y / (g * .7) - j;
      return fv < .24 && h2(Math.floor(x / g + (j & 1) * .5), j) > .25 ? '#5c626a' : null; };            // feine helle Federsaeume
    // Kopf: schwarze Kappe bis unter das rote Auge, weisse Wangen, langer gelbgruener Dolchschnabel (leicht aufgebogen)
    const kopf = (hx, hy, th, G) => {
      const c = Math.cos(th), s = Math.sin(th), R = ([x, y]) => [hx + x * c - y * s, hy + x * s + y * c];
      P.push(e(hx, hy, .05, .031, ws, { grp: 'h', sh: .2, gl: .2, pat: (x, y) => ((y - hy) * c - (x - hx) * s > -.006 ? sch : null) }));
      P.push(e(...R([.03, .008]), .026, .022, sch, { grp: 'h', sh: .2, gl: .3 }));                              // steile Stirn
      P.push(p([R([.04, .01]), R([.12, .006]), R([.2, .009]), R([.125, -.004]), R([.04, -.012])], gb, { sh: .1, gl: .45, bev: .008 }));
      P.push(l(...R([.06, .004]), ...R([.18, .008]), .0018, '#6e6c24', { sh: 0, ol: 0 }));                    // dunkler First
      P.push(e(...R([.022, .002]), .008, .008, '#c81e18', { sh: 0, gl: .9 }), e(...R([.024, .002]), .0036, .0036, '#0a0a0a', { sh: 0, gl: 1 }));
    };
    // Hals: S-Kurve von der Brust zum Kopf, vorn weiss, hinten ein schmaler schwarzer Streifen
    const hals = (A, K, Bp, dick) => {
      const N = 7, pt = t => [(1 - t) * (1 - t) * A[0] + 2 * t * (1 - t) * K[0] + t * t * Bp[0], (1 - t) * (1 - t) * A[1] + 2 * t * (1 - t) * K[1] + t * t * Bp[1]];
      for (let i = 0; i < N; i++) { const a = pt(i / N), b = pt((i + 1) / N), r = dick * (1 - .35 * i / N);
        P.push(l(a[0], a[1], b[0], b[1], r, ws, { grp: 'n', sh: .2, gl: .2 })); }
      for (let i = 0; i < N; i++) { const a = pt(i / N), b = pt((i + 1) / N), dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy) || 1, r = dick * (1 - .35 * i / N), o = r * .62;
        P.push(l(a[0] + dy / L * o * -1, a[1] - dx / L * o * -1, b[0] + dy / L * o * -1, b[1] - dx / L * o * -1, r * .42, sch, { sh: 0, flach: 1 })); }
    };
    if (ps === 'renn') {
      // Balzlauf: aufrecht, Fluegel nach hinten gehalten, Hals vorgebogen, Fuesse trommeln
      const b = .012 * sw(fr, 4), fl = .03 * sw(fr, 2);
      P.push(p([[.0, .23 + b], [-.12, .29 + b], [-.27, .33 + b + fl], [-.22, .28 + b], [-.08, .19 + b]], sch, { sh: .2, bev: .025, gl: .2, pat: saum }));
      P.push(p([[-.03, .21 + b], [-.12, .26 + b], [-.2, .29 + b + fl], [-.1, .21 + b]], '#dcdedf', { sh: 0, flach: 1 }));   // weisses Fluegelband
      P.push(l(-.03, .06, .05, .28 + b, .058, gr, { grp: 'k', sh: .25, rund: .7, gl: .3, pat: (x, y, px) => (x > .012 + (y - .06) * .36 ? ws : saum(x, y, px)) }));
      hals([.07, .3 + b], [.09, .46 + b], [.17, .5 + b], .026);
      kopf(.2, .51 + b, .05);
      for (const k of [0, 1]) { const f = Math.sin(fr / 4 * 2 * Math.PI + k * Math.PI); P.push(l(-.02 + .02 * k, .04, .0 + .05 * f, -.01, .008, '#3a4038', { sh: .1 })); }
      return { p: P, rand: .35, nrm: 1 };
    }
    const bob = .012 * sw(fr, 16), Y = y => y + bob;
    // Rumpf: flach im Wasser, dunkelgrauer Ruecken mit Saeumen, weisse Flanke an der Wasserlinie, Schwanzbuerzel
    const rp = (x, y, px) => { const yb = y - bob;
      if (yb < .016 + .012 * Math.max(0, x - .1) * 4) return h2(Math.floor(x / (px * 2)), Math.floor(yb / (px * 2))) > .7 ? '#b4b8bc' : ws;   // weisse Flanke an der Wasserlinie
      return yb > .095 ? (saum(x, y, px) || sch) : saum(x, y, px); };
    const RK = { grp: 'k', sh: .25, rund: .7, gl: .3, pat: rp };
    P.push(e(-.3, Y(.07), .05, .03, gr, RK), e(-.05, Y(.05), .28, .072, gr, RK), e(.14, Y(.052), .11, .066, gr, RK));
    if (ps === 'schlaf') {                                                    // Kopf auf dem Ruecken, Schnabel nach vorn unter die Federn
      kopf(.1, Y(.165), .06);
      P.push(e(.18, Y(.15), .06, .022, gr, { sh: .15, pat: saum }));
      return { p: P, rand: .35, nrm: 1 };
    }
    const reck = ps === 'reck', hx = reck ? .22 : .27, hy = reck ? .52 : .41;
    hals([.17, Y(.09)], reck ? [.2, Y(.3)] : [.27, Y(.2)], [hx - .012, Y(hy - .018)], .028);
    kopf(hx, Y(hy), reck ? .45 : -.02);
    return { p: P, rand: .35, nrm: 1, rot: ps === 'tauch' ? -.6 : 0 };
  };
  /* Fischkoerper: Umriss aus Ruecken- und Bauchlinie ueber t (0 Schnauze .. 1 Schwanzstiel); der Koerper schlaengelt (die Welle laeuft
     zum Schwanz, waechst mit t^2), Flossen haengen an der gebogenen Kurve. o: L (halbe Laenge), H (halbe Hoehe), c {ruecken, seite,
     bauch, flosse}, gabel (Schwanzkerbe 0..1), muster, kype (Hakenkiefer), fettflosse, ru/rl (Ruecken-/Bauchwoelbung), maul 'unten' */
  const PROF = [[0, .16], [.05, .5], [.14, .8], [.28, .97], [.42, 1], [.58, .88], [.76, .6], [.9, .42], [1, .34]];
  const prof = t => { for (let i = 1; i < PROF.length; i++) if (t <= PROF[i][0]) { const [a, ha] = PROF[i - 1], [b, hb] = PROF[i], f = (t - a) / (b - a); return ha + (hb - ha) * (f * f * (3 - 2 * f)); } return PROF[PROF.length - 1][1]; };
  const fischBau = (P, fr, o) => {
    const { L, H, c } = o, ph = fr / 8 * 2 * Math.PI, A = H * .75, ru = o.ru || 1, rl = o.rl || .92, N = 16;
    const X = t => L - t * L * 1.85, mi = t => A * t * t * Math.sin(ph - t * 3.4), tv = x => Math.max(0, Math.min(1, (L - x) / (L * 1.85)));
    const oben = t => [X(t), mi(t) + prof(t) * H * ru], unten = t => [X(t), mi(t) - prof(t) * H * rl];
    const rauschen = (x, y, k) => h2(Math.floor(x * k), Math.floor(y * k));
    // Zeichnung je Art; v = Hoehe relativ zur Mittellinie (-1 Bauch .. 1 Ruecken)
    const muster = (x, y, px) => {
      const t = tv(x), m = mi(t), v = (y - m) / (prof(t) * H);
      let col = v > .35 ? c.ruecken : v > -.25 ? c.seite : c.bauch;
      if (o.muster === 'forelle') {
        if (v > -.12 && v < .22 && t > .12) col = '#c47a76';                                                // rosa Seitenband
        if (v > -.3 && rauschen(x, y, 1 / (px * 1.4)) > .86) col = '#1e2216';                               // schwarze Tupfen
      } else if (o.muster === 'seeforelle') {
        if (v > -.3 && rauschen(x, y, 1 / (px * 2.4)) > .83) col = '#bcc2b0';                               // helle Flecken
      } else if (o.muster === 'rot') { if (t < .2) col = v > -.3 ? '#3e5a36' : '#c8c0a8'; }                   // Laichkleid: gruener Kopf
      else if (o.muster === 'sauger') { if (v > -.4 && v < .5 && (Math.floor(x / px) + Math.floor(y / px * 1.5)) % 3 === 0) col = '#7a6c48'; }   // Schuppenreihen
      else if (v > -.25 && v < .15) col = '#d8e2ea';                                                       // silbern
      const tk = .175 + .035 * v * v; if (Math.abs(t - tk) < .011 && v > -.75 && v < .8) col = dunkel(col, .74);   // Kiemendeckel (Bogen)
      return col;
    };
    // Schwanzflosse: Ansatz am Stiel, folgt der Biegung und schlaegt nach
    const t1 = 1, mx = X(t1), my = mi(t1), sl = (mi(1) - mi(.95)) / (X(1) - X(.95)), aw = Math.atan(sl) + .35 * Math.cos(ph - 3.4);
    const ca = Math.cos(aw), sa = Math.sin(aw), Rs = ([a, b]) => [mx - a * ca - b * sa, my - a * sa + b * ca], hs = prof(1) * H, sp = L * .38, g = o.gabel;
    P.push(p([Rs([-.01, hs * .8]), Rs([sp * .75, H * .82]), Rs([sp, H * .9]), Rs([sp * (1 - .45 * g), 0]), Rs([sp, -H * .9]), Rs([sp * .75, -H * .82]), Rs([-.01, -hs * .8])], c.flosse, { sh: .08, bev: .012, gl: .15, pat: o.muster === 'forelle' ? (x, y, px) => (rauschen(x, y, 1 / (px * 1.4)) > .84 ? '#1e2216' : null) : null }));
    // ferne Brustflosse, Bauch- und Afterflosse, Ruecken- und Fettflosse
    const flosse = (t, hoch, lg, ob, cc, wink) => { const b0 = ob ? oben(t) : unten(t), b1 = ob ? oben(t + lg) : unten(t + lg), sg = ob ? 1 : -1;
      P.push(p([b0, [b0[0] - L * lg * .2 + wink, b0[1] + sg * hoch], [b0[0] - L * lg * .55 + wink, b0[1] + sg * hoch * .8], [b1[0] - L * lg * .4, b1[1] + sg * hoch * .3], b1], cc, { sh: .05, bev: .008, gl: .15 })); };
    const schlag = .015 * Math.sin(ph * 2);
    flosse(.3, H * .75, .18, 1, c.flosse, 0);                                                                // Rueckenflosse
    if (o.fettflosse) flosse(.74, H * .25, .06, 1, c.flosse, 0);
    flosse(.5, H * .5, .08, 0, c.flosse, 0); flosse(.7, H * .45, .1, 0, c.flosse, 0);                           // Bauch-, Afterflosse
    // Koerper
    const pts = []; for (let i = 0; i <= N; i++) pts.push(oben(i / N)); for (let i = N; i >= 0; i--) pts.push(unten(i / N));
    P.push(p(pts, c.seite, { grp: 'k', sh: .25, bev: H * .9, rund: .8, gl: .55, pat: muster }));
    // Seitenlinie, Brustflosse (schlaegt), Auge, Maul
    P.push(l(X(.2), mi(.2) + H * .2, X(.92), mi(.92) + H * .05, Math.max(.002, H * .04), dunkel(c.seite, .8), { sh: 0, flach: 1 }));
    const bf = unten(.22);
    P.push(p([[bf[0], bf[1] + H * .35], [bf[0] - L * .16, bf[1] + H * .1 - schlag], [bf[0] - L * .2, bf[1] - H * .12 - schlag], [bf[0] - L * .1, bf[1] - H * .2 - schlag], [bf[0] + .004, bf[1] + H * .12]], c.flosse, { sh: .05, bev: .006, gl: .2 }));
    if (o.muster === 'seeforelle') P.push(l(bf[0] - L * .01, bf[1] + H * .1, bf[0] - L * .09, bf[1] - H * .18 - schlag, Math.max(.0025, H * .03), '#e8e8e0', { sh: 0, ol: 0 }));   // weisse Flossenkante
    const ex = X(.075), ey = mi(.075) + H * .22, er = Math.max(H * .17, .006);
    P.push(e(ex, ey, er, er, '#d8c890', { sh: 0, gl: .6 }), e(ex + er * .15, ey, er * .62, er * .62, '#0a0a0a', { sh: 0, gl: 1 }));
    if (o.maul === 'unten') P.push(e(X(.04), mi(.04) - H * .45, H * .18, H * .12, '#a8987a', { sh: 0 }));
    else P.push(l(X(0), mi(0) - H * .06, X(.09), mi(.09) - H * .12, Math.max(.0025, H * .035), '#2a2620', { sh: 0, ol: 0 }));
    if (o.kype) P.push(p([[X(0) + .004, mi(0) - H * .05], [X(0) + .012, mi(0) - H * .3], [X(.03), mi(.03) - H * .25]], c.ruecken, { sh: .05 }));
  };
  /* Fische: v.art 'forelle' | 'kokanee' | 'kokanee_rot' */
  B.fisch = (fr, v) => {
    if (v.art === 'elritze' || v.art === 'elritze_blitz') {          // Jungfisch, ~10 cm; blitz: dreht die Flanke ins Licht
      const bl = v.art === 'elritze_blitz', L = .06, Hh = .013, t = sw(fr, 8) * Hh;
      return { p: [p([[-L * .8, 0], [-L * 1.4, Hh * 1.2 + t], [-L * 1.4, -Hh * 1.2 + t]], bl ? '#e2ecea' : '#8a9a8c'),
        e(0, 0, L, Hh, bl ? '#ffffff' : '#a8b8ac', { sh: bl ? .05 : .25, pat: bl ? null : (x, y) => (y < -Hh * .1 ? '#e4ece6' : Math.abs(y - Hh * .1) < Hh * .14 ? '#56625a' : null) }),
        e(L * .7, Hh * .2, .005, .005, '#101010', { sh: 0 })] };
    }
    const art = v.art || 'forelle', gr = art === 'seeforelle', rot = art === 'kokanee_rot', ko = art === 'kokanee' || rot, P = [];
    const L = gr ? .36 : ko ? .16 : .24, H = gr ? .075 : ko ? .036 : .05;
    const SP = art === 'forelle' ? { ruecken: '#56623e', seite: '#b4b8a0', bauch: '#e6e6dc', flosse: '#7a7a5a' }
      : gr ? { ruecken: '#46524c', seite: '#7e8880', bauch: '#d6d6ca', flosse: '#5e665e' }
      : rot ? { ruecken: '#a8321e', seite: '#c4402a', bauch: '#d8805a', flosse: '#8a3a24' }
      : { ruecken: '#34567a', seite: '#b8c8d4', bauch: '#eef0ee', flosse: '#6a7e8e' };
    fischBau(P, fr, { L, H, c: SP, gabel: gr ? 1 : ko ? .7 : .45, kype: rot ? 1 : 0,
      muster: art === 'forelle' ? 'forelle' : gr ? 'seeforelle' : rot ? 'rot' : 'silber', fettflosse: 1 });
    return { p: P, rot: v.rot || 0, nrm: 1, rand: .3 };
  };
  /* Kajak: glaenzender Kunststoffrumpf mit Deckleinen und Sitzluke, Paddler (Mensch, sitzt) mit Doppelpaddel: in der Seitenansicht
     steht das Paddel schraeg, das untere Blatt zieht im Wasser von vorn nach hinten, dann wechselt die Seite (fr 0..11) */
  B.kajak = (fr, v) => {
    const P = [], c = v.c || '#e0a028', W = v.weste || '#d24a2a', ph = fr / 12 * 2 * Math.PI, nah = Math.sin(ph) >= 0, u = (ph % Math.PI) / Math.PI;
    // Paddel in Menschen-Koordinaten (Huefte y .5): unteres Blatt B im Wasser, oberes T ueber dem Kopf
    const B_ = [.78 - .95 * u, .12], T_ = [.02 + .3 * u, 1.72], at = k => [B_[0] + (T_[0] - B_[0]) * k, B_[1] + (T_[1] - B_[1]) * k];
    const hU = at(.36), hO = at(.6), dy = -.36;
    const paddel = () => { const q = ([x, y]) => [x, y + dy];
      P.push(l(...q(B_), ...q(T_), .018, '#2a2a2a', { sh: 0, ol: 0, gl: .4 }), e(...q(at(-.02)), .07, .16, '#2a5a8a', { sh: .1, gl: .5 }), e(...q(at(1.02)), .07, .16, '#2a5a8a', { sh: .1, gl: .5 })); };
    if (!nah) paddel();
    P.push(...B.mensch(fr, { pose: 'sitz', jacke: W, hose: '#2a2e38', haut: v.haut || HAUT[3], haar: v.haar || '#5a3a22', hut: v.hut, haende: nah ? [hO, hU] : [hU, hO] }).p.filter(q => q.bb[1] > .3).map(q => verschiebe(q, 0, dy)));   // Beine stecken im Rumpf
    P.push(p([[-2.3, .03], [-2.15, .15], [-1.2, .19], [0, .21], [1.2, .19], [2.12, .15], [2.35, .05], [1.6, -.02], [0, -.04], [-1.6, -.02]], c, { grp: 'r', sh: .25, bev: .09, gl: .55 }));
    P.push(l(-2.2, .14, 2.25, .14, .012, dunkel(c, .7), { sh: 0, flach: 1 }), l(-1.9, .185, -.6, .2, .008, '#2a2a2a', { sh: 0, ol: 0 }), l(.6, .2, 1.9, .185, .008, '#2a2a2a', { sh: 0, ol: 0 }));   // Fuge, Deckleinen
    P.push(e(.02, .2, .36, .045, '#1e1e1e', { sh: .1, gl: .3 }));                                                              // Lukenrand
    if (nah) paddel();
    return { p: P, rand: .45, nrm: 1 };
  };
  /* Kanadier: Holzleisten-Rumpf mit Spantlinie, Duellen und Sprung, zwei Paddler (Stechpaddel): durchziehen am nahen Bord, dann das
     Blatt angehoben nach vorn; der hintere steuert mit leichtem J-Schlag (fr 0..11) */
  B.kanu = (fr, v) => {
    const P = [], c = v.c || '#2c6a4a', cd = dunkel(c, .72);
    const leute = [[-1.5, v.j1 || '#c83a2a', 0, HAUT[1]], [1.4, v.j2 || '#e0c040', 6, HAUT[0]]];
    const ruder = [];
    const paddler = ([x, j, off, haut], i) => {
      const t = ((fr + off) % 12) / 12, zug = t < .62, u = zug ? t / .62 : (t - .62) / .38, sr = zug ? 0 : Math.sin(Math.PI * u);
      // Blattspitze (Menschen-Koordinaten, Wasserlinie y .25): im Wasser von vorn nach hinten, dann knapp ueber dem Wasser vor
      const bx = zug ? .75 - 1.0 * u : -.25 + 1.0 * u, by = zug ? -.05 : .3 + .12 * sr, tx = bx - .22 - (zug ? .12 * u : .3 * sr), ty = by + 1.12 - .2 * sr;
      const at = k => [bx + (tx - bx) * k, by + (ty - by) * k], dy = -.25;
      P.push(...B.mensch(fr, { pose: 'sitz', jacke: j, hose: '#3a3a44', haut, haar: i ? '#7a4a24' : '#3a2a1e', frisur: i ? 'zopf' : 'kurz', haende: [at(.97), at(.5)] }).p.filter(q => q.bb[1] > .3).map(q => verschiebe(q, x, dy)));
      const q = ([a, b]) => [a + x, b + dy];
      ruder.push(() => P.push(l(...q([bx, by + .3]), ...q([tx, ty]), .016, '#8a6440', { sh: 0, ol: 0, gl: .3 }), p([q([bx - .05, by - .04]), q([bx + .05, by - .04]), q([bx + .045, by + .32]), q([bx - .045, by + .32])], '#9a7048', { sh: .1, bev: .02, gl: .35 }),
        l(...q(at(.97)), ...q([tx - .06, ty + .01]), .022, '#7a5434', { sh: 0, ol: 0 })));
    };
    paddler(leute[0], 0); paddler(leute[1], 1);
    P.push(p([[-2.55, .42], [-2.42, .2], [-2.1, .08], [-1.2, .02], [0, 0], [1.2, .02], [2.1, .08], [2.42, .2], [2.55, .42], [2.3, .3], [1.2, .23], [0, .21], [-1.2, .23], [-2.3, .3]], c, { grp: 'r', sh: .22, bev: .1, gl: .4 }));
    P.push(l(-2.45, .38, -1.2, .245, .028, '#9a7048', { sh: .1, gl: .4 }), l(-1.2, .245, 1.2, .245, .028, '#9a7048', { sh: .1, gl: .4 }), l(1.2, .245, 2.45, .38, .028, '#9a7048', { sh: .1, gl: .4 }));   // Duellen
    P.push(l(-2.2, .14, 2.2, .14, .008, cd, { sh: 0, flach: 1 }), l(-.02, .05, -.02, .23, .01, cd, { sh: 0, flach: 1 }));
    for (const f of ruder) f();
    return { p: P, rand: .45, nrm: 1 };
  };
  /* Kleine Segeljolle (weit draussen): Rumpf, Mast, Gross und Fock; v.heel krengt sie, die Fock flattert ein wenig */
  B.segelboot = (fr, v) => {
    const P = [], rumpf = v.rumpf || '#e8e6e0', sg = v.segel || '#f6f4ee', fl = sw(fr, 8) * .12;
    P.push(p([[-2.45, .42], [-2.2, .06], [0, -.02], [2.0, .08], [2.6, .46], [0, .4]], rumpf, { sh: .3 }));
    P.push(l(-2.3, .43, 2.5, .47, .05, v.streif || '#2a4a7a', { sh: 0 }));
    P.push(l(.35, .45, .35, 7.4, .07, '#8a8a88', { sh: 0 }));                           // Mast
    P.push(p([[.25, .95], [.25, 7.25], [-2.1, 1.0]], sg, { sh: -.18 }));                // Grosssegel
    P.push(l(.3, .95, -2.15, .95, .06, '#6a6a68', { sh: 0 }));                           // Baum
    P.push(p([[.48, .8], [.48, 6.1], [2.35 + fl, .62]], v.fock || sg, { sh: -.12 }));    // Fock
    P.push(e(-1.2, .72, .2, .24, v.jacke || '#d84a2a'), e(-1.2, 1.02, .1, .1, HAUT[0]));
    if (v.zwei) P.push(e(-.55, .7, .19, .22, '#2a5a8a'), e(-.55, .98, .095, .095, HAUT[3]));
    return { p: P, rot: -(v.heel || 0) };
  };
  /* Buschflieger auf Schwimmern, von der Seite (Nase nach +x, Ursprung Schwimmerunterkante). v.c Rumpf, v.st Zierstreifen,
     v.cowl Motorhaube, v.prop 1 Leerlauf (Blatt dreht mit fr) | 2 Vollgas (Scheibe), v.rot Nase hoch */
  B.wasserflieger = (fr, v) => {
    const P = [], c = v.c || '#e2b02c', st = v.st || '#7a2418', dk = '#2e3236', gl = '#1e2a36';
    P.push(l(-.4, .5, -.15, 1.5, .045, dk), l(2.0, .5, 1.75, 1.48, .045, dk), l(-.4, .5, 1.75, 1.48, .03, dk));      // Schwimmerstreben
    P.push(p([[-3.4, .2], [-3.15, .05], [-.2, 0], [.25, .02], [3.3, .06], [3.95, .28], [4.15, .5], [3.6, .56], [-3.4, .52]], '#a9adb0', { sh: .32 }));
    P.push(l(-3.3, .52, 3.65, .55, .03, '#8a8e92', { sh: 0 }));
    P.push(p([[-3.4, 2.45], [-4.85, 2.5], [-4.85, 2.62], [-3.6, 2.62]], c, { sh: .2 }));                           // Hoehenleitwerk
    P.push(p([[4.55, 1.55], [4.62, 2.55], [3.6, 2.76], [2.9, 3.0], [1.0, 3.03], [-.6, 2.86], [-4.4, 2.46], [-4.72, 2.3], [-4.62, 2.05], [-1.0, 1.6], [1.5, 1.42], [3.6, 1.46]], c, { sh: .26 }));
    P.push(p([[-3.55, 2.5], [-4.3, 3.8], [-4.78, 3.85], [-4.72, 2.35]], c, { sh: .18 }), p([[-4.12, 3.5], [-4.3, 3.8], [-4.78, 3.85], [-4.76, 3.5]], st, { sh: 0 }));
    P.push(l(4.5, 2.02, -4.65, 2.22, .075, st, { sh: 0 }));                                                         // Zierstreifen
    P.push(p([[4.56, 1.55], [4.63, 2.55], [3.62, 2.74], [3.55, 1.47]], v.cowl || dk, { sh: .2 }));                 // Motorhaube
    P.push(p([[3.48, 2.7], [2.88, 2.97], [2.58, 2.97], [2.62, 2.42], [3.42, 2.42]], gl, { sh: -.25 }));            // Frontscheibe
    P.push(e(2.95, 2.6, .12, .14, '#3a2c22', { sh: 0 }));                                                           // Pilot
    P.push(r(1.25, 2.36, 2.38, 2.84, gl, { sh: -.2 }), r(-.05, 2.32, 1.02, 2.8, gl, { sh: -.2 }), r(-1.1, 2.33, -.38, 2.7, gl, { sh: -.2 }));
    P.push(p([[.55, 3.0], [2.45, 3.0], [2.55, 3.08], [2.25, 3.24], [.6, 3.22]], c, { sh: .35 }));                 // Fluegel (Wurzelprofil)
    P.push(l(1.62, 1.6, 1.3, 3.0, .045, dk));                                                                       // Fluegelstrebe
    P.push(e(4.7, 2.05, .09, .12, '#262626', { sh: 0 }));
    if (v.prop === 2) P.push(e(4.74, 2.05, .05, 1.12, '#9ca2a6', { sh: 0, dith: .05 }));
    else { const a = v.prop === 1 ? fr / 8 * Math.PI : .35, k = Math.cos(a) * 1.08; P.push(l(4.74, 2.05 - k, 4.74, 2.05 + k, .05, '#1e1e1e', { sh: 0 })); }
    return { p: P, rot: v.rot || 0 };
  };
  B.ruderboot = (fr, v) => {
    const P = [];
    P.push(p([[-1.9, .5], [-1.6, .06], [1.4, .06], [1.85, .5]], '#7a5a3c', { sh: .25 }), r(-1.9, .44, 1.85, .52, '#c8b89a'));
    P.push(...B.mensch(fr, { pose: 'sitz', jacke: '#5a6a3a', hose: '#3a3a44', hut: '#8a7a56', haut: HAUT[0], haar: '#9a948a', bart: '#a8a298' }).p.map(q => verschiebe(q, -.1, .3, true)));
    if (v.rudern) { const a = sw(fr, 12); P.push(l(.3 + a * .3, .85, -.2 - a * .9, -.05 + .15 * Math.max(0, a), .025, '#8a6a46', { sh: 0, ol: 0 }), e(-.25 - a * .9, -.02 + .15 * Math.max(0, a), .16, .05, '#8a6a46')); }
    else if (v.biss) P.push(l(-.2, 1.05, -1.6, 1.9 + .1 * sw(fr, 4), .016, '#2a2a2a', { sh: 0, ol: 0 }), l(-1.6, 1.9 + .1 * sw(fr, 4), -2.2, 1.6, .014, '#2a2a2a', { sh: 0, ol: 0 }));
    else { const t = (fr % 24) / 24, w = t < .12 ? .5 + t * 5 : 1.1 - Math.min((t - .12) * 3, .5); P.push(l(-.2, 1.05, -.2 - 2.4 * Math.cos(w), 1.05 + 2.4 * Math.sin(w), .014, '#2a2a2a', { sh: 0, ol: 0 })); }
    return { p: P, rand: .5, nrm: 1 };
  };
  const verschiebe = (q, dx, dy, spiegeln) => {
    const m = x => spiegeln ? -x : x, n = Object.assign({}, q);
    if (q.t === 0) { n.cx = m(q.cx) + dx; n.cy = q.cy + dy; }
    if (q.t === 1) { n.xa = m(q.xa) + dx; n.ya = q.ya + dy; n.xb = m(q.xb) + dx; n.yb = q.yb + dy; }
    if (q.t === 3) n.pts = q.pts.map(([x, y]) => [m(x) + dx, y + dy]);
    const b = q.bb, xa = m(b[0]) + dx, xb = m(b[2]) + dx; n.bb = q.t === 2 ? [Math.min(xa, xb), b[1] + dy, Math.max(xa, xb), b[3] + dy] : [Math.min(xa, xb), b[1] + dy, Math.max(xa, xb), b[3] + dy];
    if (q.t === 2) n.bb = [Math.min(xa, xb), b[1] + dy, Math.max(xa, xb), b[3] + dy];
    return n;
  };
  F.verschiebe = verschiebe;
  /* Eisangler (Ole im Winter): sitzt auf dem Eimer vor seinem Loch, zupft die kurze Rute; v.biss: Rute krumm, v.fisch: Fisch am Haken */
  B.eisangler = (fr, v) => {
    const P = [];
    P.push(e(.8, .01, .22, .05, '#c4d0d8'), e(.8, .01, .14, .03, '#0c161e', { sh: 0 }));
    P.push(r(-.47, 0, -.38, .26, '#8a2e2a'), r(-.46, .26, -.39, .3, '#3a3a3a'));
    P.push(r(-.16, 0, .16, .38, '#3a6a9a', { sh: .2 }), r(-.18, .34, .18, .39, '#2a5a8a'));
    P.push(...B.mensch(fr, { pose: 'sitz', jacke: '#5a6a3a', hose: '#3a3a44', haut: HAUT[0], haar: '#9a948a', bart: '#a8a298', muetze: '#8a7a56', bommel: '#d8c8a8', schal: '#b83a2e', hand: '#3a3430' }).p.map(q => verschiebe(q, -.02, -.06)));
    const zupf = v.biss ? .12 * sw(fr, 4) : (fr % 8 < 2 ? .06 : 0), tx = .62, ty = v.biss ? .4 + zupf : .5 + zupf;
    P.push(l(.22, .66, tx, ty, .014, '#4a3a2a', { sh: 0, ol: 0 }));
    if (v.fisch) P.push(l(tx, ty, tx + .02, ty - .12, .006, '#2a2a2a', { sh: 0, ol: 0 }), e(tx + .02, ty - .26, .035, .13, '#7a8a80'), p([[tx - .03, ty - .38], [tx + .07, ty - .38], [tx + .02, ty - .44]], '#6a7a70'));
    else P.push(l(tx, ty, .8, .02, .006, '#2a2a2a', { sh: 0, ol: 0 }));
    return { p: P, rand: .5, nrm: 1 };
  };
  B.schlitten = (fr, v) => ({ p: [l(-.5, .03, .45, .03, .018, '#5a5a5a', { sh: 0 }), l(.45, .03, .55, .12, .018, '#5a5a5a', { sh: 0 }), r(-.45, .08, .4, .14, '#8a5a34'), r(-.35, .14, .2, .4, '#3a6a9a', { sh: .2 }), r(-.42, .14, -.36, .33, '#6a5a44'), v.liegt ? l(.5, .12, 1.1, .02, .008, '#4a4038', { sh: 0 }) : l(.5, .12, 1.0, .82, .008, '#4a4038', { sh: 0 })] });
  /* Schlittschuhlaeufer: vorgebeugt, Abstoss abwechselnd links und rechts; v = { jacke, hose, haut, muetze, bommel, schal, gr } */
  B.laeufer = (fr, v) => {
    const g = v.gr || 1, S = t => t * g, J = v.jacke, Hs = v.hose, K = v.haut || HAUT[0], P = [];
    const s = sw(fr, 8), as = Math.abs(s), xb = -.42 * as, yb = .06 + .14 * as;
    const kufe = (x, y) => P.push(l(S(x - .1), S(y + .04), S(x + .13), S(y + .04), S(.035), '#2a2420'), l(S(x - .13), S(y), S(x + .17), S(y), S(.012), '#d8dce0', { sh: 0 }));
    const arm = (a, c) => P.push(l(S(.17), S(1.27), S(.17 + .42 * Math.sin(a)), S(1.27 - .42 * Math.cos(a)), S(.055), c));
    arm(-s * .7, J);
    P.push(l(0, S(.86), S(xb * .55), S(.5), S(.08), Hs), l(S(xb * .55), S(.5), S(xb), S(yb + .04), S(.07), Hs)); kufe(xb, yb);
    P.push(l(0, S(.86), S(.12), S(.46), S(.08), Hs), l(S(.12), S(.46), S(.05), S(.07), S(.07), Hs)); kufe(.05, 0);
    P.push(l(0, S(.88), S(.2), S(1.31), S(.16), J));
    if (v.schal) P.push(l(S(.14), S(1.36), S(-.12 - .04 * as), S(1.28), S(.04), v.schal));
    arm(s * .7, J);
    P.push(e(S(.27), S(1.5), S(.1), S(.115), K), e(S(.25), S(1.58), S(.115), S(.075), v.muetze || '#c83a3a'), e(S(.22), S(1.66), S(.045), S(.045), v.bommel || '#f0f0f0'));
    return { p: P };
  };
  B.taucher = (fr, v) => {
    const P = [], k = sw(fr, 10) * .12;
    P.push(p([[-1.05, k + .02], [-1.38, k + .14], [-1.36, k - .1]], v.flosse || '#e0c020'), p([[-1.0, -k - .06], [-1.33, -k + .04], [-1.3, -k - .2]], v.flosse || '#e0c020'));
    P.push(l(-.4, 0, -1.02, k, .075, '#1a1c20'), l(-.4, -.03, -1.0, -k - .06, .075, '#22252a'));
    P.push(l(-.42, 0, .42, .02, .17, '#1e2024'), e(-.04, .2, .36, .085, v.flasche || '#d8c030', { sh: .3 }));
    P.push(e(.58, .05, .11, .1, '#1a1c20'), e(.66, .06, .05, .045, '#6a8aa8', { sh: 0 }));
    P.push(l(.36, -.04, .74, -.14, .05, '#1e2024'), e(.79, -.15, .05, .04, '#fff4d0', { em: 1, sh: 0 }));
    return { p: P };
  };
  B.fischadler = (fr, v) => {
    const f = sw(fr, 8), P = [];
    if (v.pose === 'stoss') { P.push(e(0, 0, .09, .3, '#e8e6e0'), p([[-.08, .2], [-.6, .55], [-.5, .4], [-.08, .05]], '#5a4434'), p([[.08, .2], [.6, .55], [.5, .4], [.08, .05]], '#5a4434'), e(0, .33, .07, .07, '#e8e6e0')); return { p: P }; }
    const ty = .12 * f;
    P.push(p([[0, .02], [-.35, .1 + ty * .5], [-.8, .02 + ty], [-.7, -.06 + ty * .8], [-.3, -.05], [0, -.04]], '#d8d4cc'));
    P.push(p([[-.4, .08 + ty * .5], [-.8, .02 + ty], [-.74, -.02 + ty], [-.45, .02]], '#4a3a2e'));
    P.push(e(0, 0, .26, .07, '#e6e4dc'), e(.27, .02, .07, .06, '#f0eee8'), p([[.33, .03], [.4, .0], [.33, -.01]], '#2a2a2a'), l(.25, .04, .31, .03, .015, '#3a2e26'));
    P.push(p([[-.24, .0], [-.42, .04], [-.42, -.05]], '#cfcac0'));
    if (v.fisch) P.push(e(.02, -.12, .14, .035, '#9aa8b0'));
    return { p: P };
  };
  B.eisvogel = (fr, v) => {
    const P = [];
    if (v.pose === 'flieg') { const f = sw(fr, 4); P.push(e(0, 0, .09, .03, '#3a5a7a'), p([[-.02, .01], [-.06, .12 * f + .02], [.04, .01]], '#3a5a7a'), e(.09, .02, .035, .03, '#3a5a7a'), p([[.12, .02], [.19, .01], [.12, 0]], '#1a1a1a')); return { p: P }; }
    P.push(l(-.02, .0, -.1, -.16, .025, '#3a5a7a'), e(0, .03, .05, .075, '#4a6a8a', { pat: (x, y) => (y < .0 ? '#b8643a' : y < .05 && y > .02 ? '#eeeeee' : null) }), e(.02, .12, .05, .045, '#3a5a7a'), p([[-.01, .14], [-.06, .19], [.02, .16]], '#3a5a7a'), p([[.06, .12], [.15, .11], [.06, .1]], '#1a1a1a'));
    return { p: P };
  };
  /* Heissluftballon (Meter, Korbboden = Fusspunkt, ~28 m hoch): v.c Farbsatz 0-3, v.brenn 1 = Brenner an (Flamme, Huelle glueht von innen) */
  const BALL = [['#d63a28', '#f2c23a'], ['#2c58a8', '#f0eee6', '#d63a28'], ['#3c9a4c', '#f0d040'], ['#7a3a9a', '#f29a2a', '#f0eee6']];
  const bhw = y => y >= 19 ? 8 * Math.sqrt(Math.max(0, 1 - ((y - 19) / 9.5) ** 2)) : 2.2 + 5.8 * Math.pow(Math.max(0, (y - 7.2) / 11.8), .7);
  const tonc = new Map(), ton = (h, f, w) => { const k = h + f.toFixed(2) + w; let r = tonc.get(k); if (r) return r;
    const c = [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)), wc = [255, 176, 96];
    r = '#' + c.map((x, i) => Math.round(Math.min(255, (w ? x * .55 + wc[i] * .6 : x) * f)).toString(16).padStart(2, '0')).join(''); tonc.set(k, r); return r; };
  const bahn = (pal, warm) => (x, y) => {
    if (y < 8.8) return warm ? '#c07040' : '#4a4440';
    const u = Math.max(-1, Math.min(1, x / Math.max(bhw(y), .1))), g = Math.floor((Math.asin(u) / Math.PI + .5) * 7);
    return ton(y > 26.6 ? pal[0] : pal[g % pal.length], warm ? 1 : .6 + .4 * Math.sqrt(1 - u * u), warm ? 1 : 0);
  };
  B.ballon = (fr, v) => {
    const pal = BALL[(v.c || 0) % BALL.length], pts = [], P = [];
    for (let i = 0; i <= 16; i++) { const y = 7.2 + 21.3 * i / 16; pts.push([bhw(y), y]); }
    for (let i = 16; i >= 0; i--) { const y = 7.2 + 21.3 * i / 16; pts.push([-bhw(y), y]); }
    P.push(l(-.6, 1.1, -2.1, 7.3, .06, '#2a2a2a', { sh: 0 }), l(.6, 1.1, 2.1, 7.3, .06, '#2a2a2a', { sh: 0 }));
    P.push(p(pts, pal[0], { sh: .22, pat: bahn(pal, false) }));
    if (v.brenn) P.push(e(0, 14.5, 6.6, 8.6, '#ffb060', { em: 1, sh: 0, dith: .35, pat: bahn(pal, true) }), e(0, 2.4, .5, 1.1, '#ffd070', { em: 1, sh: 0 }));
    P.push(r(-.65, 0, .65, 1.15, '#6e4c2c'));
    return { p: P };
  };
  /* Helmspecht (Pileated Woodpecker), krallt sich mit dem Bauch nach +x an einen Stamm (Fusspunkt = Halt am Stamm):
     v.pose 'kletter' (fr 0 Kopf zurueck, 1 Hieb, 2 schaut, 3 Hupfer) | 'flug' (fr 0-3 Fluegelschlag, 4 Fluegel angelegt: Bogenflug) */
  B.specht = (fr, v) => {
    const S = '#1c1c1e', W = '#eeeeea', RT = '#d8282a', P = [];
    if (v.pose === 'flug') {
      P.push(l(-.13, .0, -.27, -.01, .035, S, { sh: 0 }), e(0, 0, .15, .05, S, { sh: .2 }));
      if (fr % 8 < 4) {
        const w = [1, .35, -.7, .35][fr % 4];
        P.push(p([[-.06, .01], [.07, .01], [.02 - .04 * Math.abs(w), .3 * w + .01], [-.1, .26 * w + .01]], S));
        P.push(e(.01 - .02 * Math.abs(w), .12 * w + .01, .05, .025 + .02 * Math.abs(w), W, { sh: 0 }));   // weisses Feld unter dem Fluegel blitzt
      } else P.push(e(-.03, .015, .11, .03, '#2a2a2c', { sh: 0 }));
      P.push(l(.1, .03, .17, .03, .045, S), e(.2, .04, .045, .04, S), p([[.15, .07], [.24, .085], [.21, .055]], RT), l(.18, .025, .23, .02, .01, W, { sh: 0 }), l(.24, .04, .3, .035, .012, '#4a4a46', { sh: 0 }));
      return { p: P };
    }
    const k = fr % 4, hx = k === 0 ? -.045 : k === 1 ? .035 : 0, lift = k === 3 ? .05 : 0, ab = k === 3 ? -.03 : 0;
    P.push(p([[-.03 + ab, -.02 + lift], [.02 + ab, -.02 + lift], [-.01 + ab, -.17 + lift], [-.05 + ab, -.15 + lift]], S));          // steifer Stuetzschwanz
    P.push(e(-.02 + ab, .11 + lift, .065, .16, S, { sh: .18 }), e(-.045 + ab, .12 + lift, .045, .12, '#262628', { sh: 0 }));      // Koerper, Fluegel
    P.push(l(.02 + ab, .0 + lift, .055 + ab, -.01 + lift, .014, '#5a5a54', { sh: 0 }));                                              // Fuesse am Stamm
    const kx = hx + ab, ky = .31 + lift;
    P.push(l(-.005 + ab, .2 + lift, kx, ky - .02, .04, S));                                                                          // Hals
    P.push(l(-.03 + ab, .18 + lift, kx - .01, ky - .035, .01, W, { sh: 0 }));                                                        // weisser Halsstreif
    P.push(e(kx, ky, .052, .048, S), l(kx - .03, ky - .005, kx + .04, ky - .012, .011, W, { sh: 0 }));                              // Kopf, Gesichtsstreif
    P.push(p([[kx - .04, ky + .02], [kx + .035, ky + .05], [kx - .015, ky + .085], [kx - .085, ky + .055]], RT, { sh: .1 }));       // rote Haube, nach hinten spitz
    if (v.m) P.push(l(kx + .015, ky - .025, kx + .045, ky - .03, .009, RT, { sh: 0 }));                                             // Maennchen: roter Bartstreif
    P.push(p([[kx + .035, ky + .006], [kx + .115, ky - .006], [kx + .035, ky - .018]], '#5a5a52'));                                 // Meisselschnabel
    return { p: P };
  };
  B.schwalbe = (fr, v) => {
    const c = v.c || '#1e2430';
    if (v.sitz) return { p: [e(0, .03, .045, .026, c, { sh: .25 }), e(.04, .055, .02, .018, c, { sh: .2 }), p([[-.03, .03], [-.09, -.01], [-.08, .02]], c), e(.01, .02, .022, .012, '#e6dcc8', { sh: 0 })] };
    const f = sw(fr, 4); return { p: [e(0, 0, .07, .018, c), p([[-.02, 0], [-.08, .1 * f], [.03, 0]], c), p([[-.06, 0], [-.13, .025], [-.13, -.02]], c)] };
  };
  /* Libelle von der Seite: v.art 0 Koenigslibelle (gruen-blau), 1 Heidelibelle (rot), 2 Achtfleck (dunkel, Fluegel gefleckt); Bild 0 blitzt */
  B.libelle = (fr, v) => {
    const A = [['#4c8c3c', '#3c7cc0'], ['#9a4a2a', '#c43a22'], ['#4a4a44', '#5a5a52']][v.art || 0], P = [];
    const w = [1, .4, -.6, .4][fr % 4], fc = v.art === 2 ? '#a09888' : '#dfe9f2';
    for (const [x, s] of [[.006, 1], [-.01, .85]]) P.push(e(x, .013 * w * s, .029 * s, .009, fc, fr % 4 === 0 ? { em: 1, sh: 0 } : { sh: 0 }));
    P.push(l(-.002, 0, -.05, -.003, .005, A[1]), e(.01, 0, .011, .007, A[0]), e(.022, .001, .0065, .0065, '#2a2e26'));
    return { p: P };
  };
  B.fledermaus = (fr, v) => { const f = sw(fr, 4); return { p: [e(0, 0, .04, .03, '#141416'), p([[0, 0], [-.16, .08 * f], [-.1, -.02]], '#141416'), p([[0, 0], [.16, .08 * f], [.1, -.02]], '#141416')] }; };
  B.gans = (fr, v) => { const f = sw(fr, 6); return { p: [e(0, 0, .45, .11, '#6a6056'), l(.35, .03, .7, .06, .045, '#1a1a1a'), e(.74, .07, .07, .05, '#1a1a1a'), p([[-.15, .03], [.05, .8 * f + .05], [.2, .03]], '#5a5048')] }; };
  /* Lagerfeuer (fr 0..15): Steinring, gekreuzte Scheite mit glimmenden Enden und Glutbett, Flammenzungen als Tropfen, die weich
     schwanken (Sinus je Zunge, kein Zufallsflackern), gelb-weisser Kern, zwei Funken steigen auf */
  B.feuer = (fr, v) => {
    const P = [], ph = fr / 16 * 2 * Math.PI;
    const stein = (x, y, rx, ry, c) => P.push(e(x, y, rx, ry, c, { sh: .25, gl: .1 }));
    stein(-.38, .05, .09, .06, '#6a6660'); stein(.38, .05, .09, .06, '#76726a'); stein(-.2, .07, .08, .055, '#5e5a54'); stein(.2, .075, .08, .055, '#6e6a64');   // hinterer Ring
    P.push(e(0, .05, .3, .05, '#ff7a20', { em: 1, sh: 0 }), e(0, .05, .2, .035, '#ffc25a', { em: 1, sh: 0 }));                               // Glutbett
    P.push(l(-.32, .05, .18, .32, .04, '#3a2416', { sh: .1 }), l(.32, .05, -.16, .34, .04, '#2e1c12', { sh: .1 }), l(-.05, .04, .05, .38, .035, '#34200f', { sh: .1 }));   // Scheite als Pyramide
    // Flammenzungen: Tropfen mit Basis b, Breite w, Spitze t; drei Lagen (aussen orange, Mitte gelb, Kern hell)
    const zunge = (bx, w, hh, sx, c) => P.push(p([[bx - w, .06], [bx - w * .8, .06 + hh * .35], [bx + sx * .5 - w * .35, .06 + hh * .7], [bx + sx, .06 + hh], [bx + sx * .5 + w * .35, .06 + hh * .7], [bx + w * .8, .06 + hh * .35], [bx + w, .06]], c, { em: 1, sh: 0 }));
    const Z = [[-.14, .1, .45, 1.3, .2], [.0, .13, .7, .9, 1.4], [.13, .1, .5, 1.7, 3.1], [-.05, .07, .35, 2.3, 4.2], [.08, .07, .3, 2.9, 5.3]];
    for (const [x, w, h0, k, f0] of Z) { const hh = h0 * (.8 + .22 * Math.sin(ph * k + f0) + .06 * h2(fr, Math.round(f0 * 10))), sx = .06 * Math.sin(ph * k * .5 + f0 * 1.7); zunge(x, w, hh, sx, '#ff8a24'); }
    for (const [x, w, h0, k, f0] of Z.slice(0, 3)) { const hh = h0 * .6 * (.8 + .2 * Math.sin(ph * k + f0 + .6)), sx = .04 * Math.sin(ph * k * .5 + f0 * 1.7); zunge(x * .8, w * .62, hh, sx, '#ffc040'); }
    zunge(0, .07, .22 * (.85 + .15 * Math.sin(ph * 2)), .02 * Math.sin(ph), '#fff0b8');
    P.push(e(.18, .3, .03, .022, '#ff9a3a', { em: 1, sh: 0 }), e(-.15, .33, .026, .02, '#ff8a2a', { em: 1, sh: 0 }), e(.04, .37, .022, .018, '#ffb04a', { em: 1, sh: 0 }));   // glimmende Scheitenden
    for (let i = 0; i < 2; i++) { const t = (fr / 16 + i * .5) % 1; P.push(e(.08 * Math.sin(ph * 2 + i * 3) + (i - .5) * .12, .45 + .9 * t, .014, .014, t < .6 ? '#ffd070' : '#ff8a30', { em: 1, sh: 0 })); }   // Funken
    stein(-.3, .02, .1, .065, '#7a766e'); stein(.3, .02, .1, .065, '#827e76'); stein(0, .0, .11, .065, '#6e6a62');                             // vorderer Ring
    return { p: P, nrm: 1 };
  };
  /* Truthahngeier im Kreisen: Fluegel in flachem V, vorne schwarz, hinten silbern; fr = Richtung im Kreis (Verkuerzung) */
  B.geier = (fr, v) => {
    const a = fr / 16 * 2 * Math.PI, w = .22 + .78 * Math.abs(Math.cos(a)), s = .9 * w, P = [];
    for (const sg of [-1, 1]) {
      P.push(p([[0, .06], [sg * s * .55, .2], [sg * s, .26], [sg * s * .96, .1], [sg * s * .5, -.04], [0, -.1]], '#2c2824', { sh: .1 }));
      P.push(p([[sg * s * .12, -.08], [sg * s * .5, -.05], [sg * s * .95, .08], [sg * s * .5, -.11]], '#8e8a84', { sh: 0 }));
    }
    P.push(e(0, 0, .1, .09, '#2a2622'), e(.11 * Math.sin(a), .03, .045, .04, '#a8402e'));
    return { p: P, rot: v.kipp || 0 };
  };
  /* Nashornpelikan (American White Pelican): v.pose 'schwimm' | 'dip' (Kopf unter Wasser, Schwanz hoch) | 'flug' (fr 0..7, v.gleit, v.fuesse)
     | 'kreis' (fr = Richtung 0..15 wie beim Geier, Thermik), v.horn: Brutzeit-Hoecker auf dem Schnabel */
  B.pelikan = (fr, v) => {
    const W = '#f4f2ec', S = '#1c1c1f', gb = '#f0a838', pu = '#f0c458', P = [];
    if (v.pose === 'kreis') {
      const a = fr / 16 * 2 * Math.PI, w = .18 + .82 * Math.abs(Math.sin(a)), s = 1.4 * w;               // fr: Flugrichtung (cos = quer, sin = in die Tiefe)
      for (const sg of [-1, 1]) {
        P.push(p([[0, .08], [sg * s * .56, .12], [sg * s * .6, -.05], [0, -.1]], W, { sh: .12 }));
        P.push(p([[sg * s * .3, -.04], [sg * s * .6, -.055], [sg * s * .6, -.02], [sg * s * .3, -.015]], S, { sh: 0 }));
        P.push(p([[sg * s * .55, .12], [sg * s * .9, .16], [sg * s, .09], [sg * s * .94, -.01], [sg * s * .55, -.055]], S, { sh: .05 }));
      }
      P.push(e(0, 0, .16, .12, W), e(.3 * Math.cos(a), .03, .12, .07, W));
      return { p: P, rot: v.kipp || 0 };
    }
    if (v.pose === 'flug') {
      const f = v.gleit ? .08 : sw(fr, 8), ty = .1 + 1.05 * f, tx = v.fuesse ? -.42 - .12 * Math.abs(f) : -.2 + .25 * Math.abs(f);
      const fl = (an, col) => { const m = .08 + (ty - .08) * .52, mx = -.07 + (tx + .07) * .52; return an ? p([[mx + .17, m], [tx + .16, ty], [tx - .3, ty - .1 * Math.sign(f || 1)], [mx - .28, m]], col, { sh: .1 }) : p([[.12, .08], [mx + .17, m], [mx - .26, m], [-.28, .05]], col, { sh: .1 }); };
      if (f < 0) P.push(fl(false, W), fl(true, S));                                                   // Fluegel unten: hinter dem Koerper
      P.push(p([[-.5, .03], [-.78, .06], [-.75, -.05], [-.5, -.07]], W));
      if (v.fuesse) P.push(l(-.25, -.12, -.55, -.32, .03, '#e4903a'), l(-.2, -.12, -.48, -.34, .03, '#d8843a'));
      P.push(e(0, 0, .58, .17, W, { sh: .22 }), e(.46, .13, .14, .11, W));
      P.push(p([[.52, .16], [1.02, .07], [1.04, .03], [.54, .07]], gb, { sh: 0 }), p([[.56, .08], [.92, .04], [.6, -.03]], pu, { sh: .1 }));
      if (v.horn) P.push(e(.78, .135, .025, .035, gb));
      P.push(e(.5, .17, .016, .016, '#2a2016', { sh: 0 }));
      if (f >= 0) P.push(fl(false, W), fl(true, S));
      return { p: P };
    }
    const b = .012 * sw(fr, 12);
    if (v.pose === 'dip') {
      P.push(p([[-.5, .2], [-.86, .44], [-.78, .26]], W), p([[-.15, .28], [-.72, .34], [-.62, .18], [-.12, .18]], S, { sh: .05 }));
      P.push(e(0, .1, .62, .21, W, { sh: .22 }), l(.42, .16, .72, -.3, .1, W));
      return { p: P, rot: -.3 };
    }
    P.push(p([[-.52, .17 + b], [-.78, .25 + b], [-.74, .13 + b]], W));
    P.push(p([[-.12, .26 + b], [-.7, .22 + b], [-.62, .13 + b], [-.1, .16 + b]], S, { sh: .05 }));
    P.push(e(0, .1 + b, .62, .2, W, { sh: .22, pat: (x, y) => (y < .02 + b ? '#dcdad2' : null) }));
    P.push(l(.34, .22 + b, .4, .56 + b, .11, W), e(.45, .62 + b, .13, .1, W));
    P.push(p([[.5, .66 + b], [1.06, .4 + b], [1.07, .35 + b], [.53, .57 + b]], gb, { sh: 0 }), p([[.55, .58 + b], [.96, .37 + b], [.6, .45 + b]], pu, { sh: .1 }));
    if (v.horn) P.push(e(.76, .55 + b, .03, .04, gb));
    P.push(e(.5, .65 + b, .018, .018, '#2a2016', { sh: 0 }));
    return { p: P };
  };
  /* Herbstblatt: dreht sich im Fallen (Breite nach der Phase), v.liegt: flach auf dem Wasser */
  B.blatt = (fr, v) => {
    const c = v.c || '#d8a02a', L = .055;
    if (v.liegt) return { p: [e(0, 0, L * 1.1, L * .24, c, { sh: .15 }), e(-L * .2, L * .05, L * .5, L * .1, '#ffffff', { sh: 0, dith: .7 })] };
    const w = Math.max(.16, Math.abs(Math.cos(fr / 8 * Math.PI)));
    return { p: [e(0, 0, L * w, L * .72, c, { sh: .35 }), l(0, -L * .7, 0, -L * 1.05, .007, '#5a4020', { sh: 0 })], rot: (fr % 4 - 1.5) * .45 };
  };
  B.rauch = (fr, v) => { const c = v.c || '#b8bcc0'; return { p: [e(0, 0, .55, .42, c, { sh: .2, dith: .15 }), e(.22, .12, .34, .28, c, { sh: .2, dith: .3 }), e(-.2, .06, .3, .24, c, { sh: .2, dith: .3 })] }; };
  B.blase = (fr, v) => ({ p: [e(0, 0, .035 * (v.g || 1), .035 * (v.g || 1), '#e8f4f8', { em: 1, sh: .3 })] });
  B.stein = () => ({ p: [e(0, 0, .05, .035, '#4a4640')] });
  /* Brennholz: v.art 'stamm' (Rundling, steht auf dem Hackklotz) | sonst gespaltenes Scheit, fr 0..7 = Drehung in Achteln */
  B.scheit = (fr, v) => v.art === 'stamm'
    ? { p: [l(0, .02, 0, .36, .12, '#6e5238', { sh: .28 }), e(0, .37, .12, .03, '#d8b080', { sh: 0 })] }
    : { p: [l(-.16, .03, .16, .03, .05, '#d0a670', { sh: .15 }), l(-.16, -.02, .16, -.02, .028, '#5e4430', { sh: 0 }), e(.16, .015, .018, .055, '#e2c08c', { sh: 0 })], rot: (fr % 8) * Math.PI / 4 };
  B.span = () => ({ p: [e(0, 0, .03, .018, '#e4c898', { sh: 0 })] });
  B.spritzer = (fr, v) => { const P = []; for (let i = 0; i < 7; i++) { const a = (i / 6 - .5) * 2.2, rr = .2 + .5 * (fr / 6); P.push(e(Math.sin(a) * rr * .8, Math.cos(a) * rr * (1 - fr / 9) * .9, .05, .06, '#eef4f6', { em: 1 })); } return { p: P }; };
  /* Amerikanischer Schwarzbaer: v.pose 'geh' (fr 0..7, Viertakt: hinten nah, vorn nah, hinten fern, vorn fern) | 'trink' | 'lauer'
     (geduckt, Kopf vor) | 'sprung' (Vorderpranken voraus) | 'fang' (Fisch quer im Maul). Glaenzendes Fell mit Strich, Schulter,
     Keule, schwere Laeufe mit Ellbogen und Knie per IK, Sohlengaenger-Pranken, zimtfarbene Schnauze, runde Ohren; nass glaenzt er staerker */
  B.baer = (fr, v) => {
    const P = [], ps = v.pose || 'geh', geh = ps === 'geh', nass = ps === 'lauer' || ps === 'sprung' || ps === 'fang';
    const FE = col('#201c19'), FN = dunkel(FE, .9), FF = dunkel(FE, .62), SC = '#9c7852', NA = '#0b0908';
    const fell = (x, y, px) => { const h = h2(Math.floor(x / (px * 3)) + 31, Math.floor(y / (px * 1.3))); return h > .86 ? '#2b2521' : h < .1 ? '#14110f' : null; };   // Fellstrich
    const GL = nass ? .55 : .3, KF = o => Object.assign({ grp: 'k', gl: GL, pat: fell }, o);
    let gi = 0;
    const lauf = (A, F, L1, L2, seite, cc, r1, r2, vorn, nah) => {
      const dx = F[0] - A[0], dy = F[1] - A[1], d0 = Math.hypot(dx, dy), ux = dx / d0, uy = dy / d0, dd = Math.min(d0, L1 + L2 - .01);
      const a = (L1 * L1 - L2 * L2 + dd * dd) / (2 * dd), h = Math.sqrt(Math.max(0, L1 * L1 - a * a)), J = [A[0] + ux * a - uy * h * seite, A[1] + uy * a + ux * h * seite];
      const F2 = [A[0] + ux * dd, A[1] + uy * dd], G = { grp: 'l' + gi++, gl: GL * .8, pat: fell };
      P.push(l(A[0], A[1], J[0], J[1], r1, cc, Object.assign({ sh: .12 }, G, nah ? { grp: 'k' } : {})), l(J[0], J[1], F2[0], F2[1], r2, cc, Object.assign({ sh: .1 }, G)));
      // Pranke: vorn rund mit Zehenballen, hinten lange Sohle; angehoben kippt sie (Ferse hoch)
      const hoch = F2[1] > .06, k = vorn ? .1 : .13;
      P.push(e(F2[0] + (vorn ? .05 : .07), F2[1] - .015 + (hoch ? .02 : 0), k, .048, cc, Object.assign({ sh: .15 }, G)));
      P.push(l(F2[0] + (vorn ? .1 : .14), F2[1] - .045 + (hoch ? .015 : 0), F2[0] + (vorn ? .15 : .19), F2[1] - .05 + (hoch ? .01 : 0), .012, '#4a423a', { sh: 0, ol: 0 }));   // Krallen
    };
    // Viertakt-Schritt: Pranke steht 62 % und gleitet nach hinten, schwingt dann angehoben vor
    const tritt = (x0, off) => {
      if (!geh) return [x0, .05];
      const f = ((fr / 8 + off) % 1 + 1) % 1, A = .5;
      if (f < .62) return [x0 + A * (.5 - f / .62), .05];
      const t = (f - .62) / .38; return [x0 - A / 2 + A * t, .05 + .13 * Math.sin(Math.PI * t)];
    };
    const wog = geh ? .018 * Math.cos(fr / 8 * 4 * Math.PI) : 0, rl = geh ? .02 * Math.sin(fr / 8 * 2 * Math.PI) : 0;   // Gewicht wiegt, Schultern rollen
    const kr = ps === 'lauer' ? -.12 : ps === 'sprung' ? -.06 : 0;                                                  // geduckt: Vorderkoerper tief
    const yS = .66 + kr + wog + rl, yH = .66 + wog - rl * .6;
    // ferne Laeufe (dunkler)
    if (ps === 'sprung') { lauf([.36, yS], [.92, .1], .32, .32, -1, FF, .095, .072, 1); lauf([-.44, yH], [-.84, .1], .32, .28, 1, FF, .11, .07); }
    else { lauf([.36, yS], tritt(.42, .75), .32, .32, -1, FF, .095, .072, 1); lauf([-.44, yH], tritt(-.46, .5), .32, .28, 1, FF, .11, .07); }
    // Rumpf: Schulterpartie, Leib, Keule; zotteliger Bauchsaum; Stummelschwanz
    P.push(e(-.72, yH + .08, .055, .045, FE, KF({ sh: .1 })));
    // Leib als Walze (ein durchgehender Glanz entlang des Rueckens), Schulter und Keule formen nur den Umriss
    P.push(l(-.42, yH - .01, .3, yS - .01, .26, FE, KF({ sh: .22 })), e(.32, yS + .03, .29, .265, FE, KF({ sh: .22, dz: -.04 })), e(-.44, yH + .01, .28, .27, FE, KF({ sh: .22, dz: -.04 })));
    const by = (yS + yH) / 2 - .25, saum = [];
    for (let i = 0; i <= 10; i++) { const x = .34 - i * .08; saum.push([x, by - (i % 2 ? .035 : 0) + (i === 0 || i === 10 ? .08 : 0)]); }
    P.push(p([[.36, by + .18], ...saum, [-.46, by + .18]], FN, KF({ sh: .1, bev: .05 })));
    // nahe Laeufe
    if (ps === 'sprung') { lauf([.3, yS - .02], [.82, .05], .32, .32, -1, FE, .1, .078, 1, 1); lauf([-.4, yH], [-.76, .06], .32, .28, 1, FE, .115, .075, 0, 1); }
    else { lauf([-.4, yH], tritt(-.4, 0), .32, .28, 1, FE, .115, .075, 0, 1); lauf([.3, yS - .02], tritt(.36, .25), .32, .32, -1, FE, .1, .078, 1, 1); }
    // Kopf: Lage und Neigung je Pose; Hals als dicke Walze, die in den Rumpf uebergeht
    const nick = geh ? .02 * Math.cos(fr / 8 * 4 * Math.PI + 1) : 0;
    const [hx, hy, th] = ps === 'trink' ? [.86, .24, -1.05] : ps === 'lauer' ? [.92, .42, -.35] : ps === 'sprung' ? [.98, .3, -.6] : ps === 'fang' ? [.84, .66, -.05] : [.86, .66 + nick, -.18];
    P.push(l(.42, yS + .04, hx - .1, hy + .02, .17, FE, KF({ sh: .15 })));
    const ct = Math.cos(th), st = Math.sin(th), R = ([x, y]) => [hx + x * ct - y * st, hy + x * st + y * ct], H_ = { grp: 'h', gl: GL, pat: fell };
    P.push(e(...R([-.07, .13]), .052, .05, FF, { sh: .1, grp: 'o', gl: .1 }));                                                // fernes Ohr
    P.push(e(hx, hy, .155, .13, FE, Object.assign({ sh: .2 }, H_)), e(...R([.06, .045]), .1, .085, FE, Object.assign({ sh: .15, dz: .01 }, H_)));
    P.push(p([R([.05, .04]), R([.25, -.01]), R([.31, -.06]), R([.29, -.105]), R([.1, -.11]), R([.02, -.06])], SC, Object.assign({ sh: .15, bev: .045 }, H_)));   // Schnauze
    P.push(e(...R([.3, -.065]), .034, .03, NA, { sh: .1, gl: .95 }), l(...R([.27, -.105]), ...R([.13, -.1]), .008, '#2a1c14', { sh: 0, ol: 0 }));
    P.push(e(...R([.105, .025]), .017, .017, '#080605', { sh: 0, gl: 1 }), l(...R([.08, .05]), ...R([.13, .05]), .01, '#4a3a2c', { sh: 0, ol: 0 }));   // Auge, Braue
    P.push(e(...R([-.01, .14]), .058, .055, FE, { sh: .1, grp: 'o2', gl: .15 }), e(...R([.0, .135]), .03, .03, '#4a3c34', { sh: 0 }));                // nahes Ohr
    if (ps === 'fang') {                                                                                                   // Lachs quer im Maul
      const [fx, fy] = R([.22, -.12]);
      P.push(e(fx, fy, .2, .045, '#b4c2be', { sh: .35, gl: .8 }), p([[fx + .18, fy + .02], [fx + .3, fy + .08], [fx + .29, fy - .05]], '#8e9c98', { sh: .1, gl: .5 }),
        l(fx - .17, fy - .01, fx + .1, fy + .015, .012, '#d88a7a', { sh: 0, ol: 0 }), e(fx - .16, fy + .005, .012, .012, '#101010', { sh: 0, gl: 1 }));
    }
    return { p: P, rand: .4, nrm: 1 };
  };
  /* Kanadareiher: v.pose 'steh' | 'geh' | 'lauer' | 'stoss' | 'schluck' | 'flug' (fr = Fluegelschlag 0..7) | 'land' */
  B.reiher = (fr, v) => {
    const KO = '#6c7884', FL = '#56616d', HA = '#a4aab0', WE = '#e6e6e0', SW = '#1e1e22', SN = '#d4a43c', BE = '#5c5444', P = [];
    const pose = v.pose || 'steh';
    if (pose === 'flug' || pose === 'land') {
      const f = pose === 'land' ? .55 + .25 * sw(fr, 8) : sw(fr, 8), lw = pose === 'land' ? .3 : 0;
      P.push(l(-.22, .0, -.68, -.06 - lw * .9, .016, BE, { sh: 0 }), l(-.2, -.01, -.66, -.03 - lw * .9, .016, BE, { sh: 0 }));
      P.push(p([[-.3, .02], [-.1, .09], [.18, .07], [.24, .0], [.06, -.08], [-.24, -.05]], KO, { sh: .2 }));
      P.push(l(.2, .03, .3, .1, .05, HA), e(.33, .07, .055, .045, WE), l(.3, .1, .22, .11, .012, SW, { sh: 0 }), l(.37, .06, .52, .03, .016, SN, { sh: 0 }));
      const ty = .95 * f, ax = .02;
      P.push(p([[ax - .2, .05], [ax - .05, .45 * f + .06], [ax - .3, ty], [ax - .52, ty * .92], [ax - .3, .4 * f], [ax - .28, .03]], FL, { sh: .15 }));
      P.push(p([[ax - .38, ty * .88], [ax - .3, ty], [ax - .56, ty * .95]], SW, { sh: 0 }));
      return { p: P };
    }
    // stehend / schreitend: Laeufe mit Fersengelenk nach hinten (IK), rostbraune Schenkel, Schmuckfedern an Brust und Ruecken,
    // gestrichelte Halsvorderseite, weisses Gesicht mit schwarzem Ueberaugenstreif und Nackenschmuck, Dolchschnabel
    let gi = 0;
    const lauf = (A, F, cc) => {
      const L1 = .24, L2 = .3, dx = F[0] - A[0], dy = F[1] - A[1], d0 = Math.hypot(dx, dy) || 1e-6, ux = dx / d0, uy = dy / d0, dd = Math.min(d0, L1 + L2 - .005);
      const a = (L1 * L1 - L2 * L2 + dd * dd) / (2 * dd), h = Math.sqrt(Math.max(0, L1 * L1 - a * a)), J = [A[0] + ux * a + uy * h, A[1] + uy * a - ux * h];
      const F2 = [A[0] + ux * dd, A[1] + uy * dd], G = { grp: 'l' + gi++, gl: .25, sh: .05 };
      P.push(l(A[0], A[1], J[0], J[1], .016, cc, G), l(J[0], J[1], F2[0], F2[1], .014, cc, G));
      const hoch = F2[1] > .015;
      P.push(l(F2[0], F2[1], F2[0] + .1, F2[1] - (hoch ? .03 : 0), .009, cc, { sh: 0 }), l(F2[0], F2[1], F2[0] - .045, F2[1] + (hoch ? .02 : 0), .008, cc, { sh: 0 }));
    };
    const tritt = (x0, off) => {
      if (pose !== 'geh') return [x0, .005];
      const f = ((fr / 8 + off) % 1 + 1) % 1;
      if (f < .55) return [x0 + .2 * (.5 - f / .55), .005];
      const t = (f - .55) / .45; return [x0 - .1 + .2 * t, .005 + .1 * Math.sin(Math.PI * t)];
    };
    const tief = pose === 'lauer' ? -.06 : 0, bw = pose === 'geh' ? .012 * Math.cos(fr / 8 * 4 * Math.PI) : 0, by = tief + bw;
    lauf([-.01, .52 + by], tritt(.0, .5), dunkel(BE, .7));                                                                      // ferner Lauf
    const streif = (x, y, px) => (Math.floor(y / px) % 3 === 0 && h2(Math.floor(x / px), Math.floor(y / px)) > .3 ? '#c8ccd0' : null);
    P.push(p([[-.34, .5 + by], [-.42, .44 + by], [-.3, .47 + by], [-.2, .5 + by]], HA, { grp: 'k', sh: .1, bev: .02, pat: streif }));   // Rueckenschmuck ueber dem Schwanz
    P.push(p([[-.34, .5 + by], [-.2, .62 + by], [.04, .74 + by], [.17, .72 + by], [.15, .58 + by], [-.04, .49 + by], [-.26, .47 + by]], KO, { grp: 'k', sh: .25, bev: .08, gl: .12 }));
    P.push(p([[-.32, .52 + by], [-.12, .645 + by], [.06, .67 + by], [.0, .55 + by], [-.18, .5 + by]], FL, { grp: 'f', sh: .1, bev: .05, dz: .01, gl: .1 }));
    P.push(e(.09, .665 + by, .03, .018, '#2a2e38', { sh: 0, flach: 1 }), e(.02, .5 + by, .035, .045, '#8a5a3c', { sh: .1, grp: 'k' }));          // Schulterfleck, Schenkel
    lauf([.03, .52 + by], tritt(.04, 0), BE);                                                                                    // naher Lauf
    let hals, kopf, schn;
    if (pose === 'lauer') { hals = [[.14, .64], [.3, .66], [.42, .58]]; kopf = [.46, .56]; schn = [.62, .5]; }
    else if (pose === 'stoss') { hals = [[.14, .62], [.34, .36], [.44, .1]]; kopf = [.46, .05]; schn = [.53, -.1]; }
    else if (pose === 'schluck') { hals = [[.14, .7], [.18, .92], [.15, 1.08]]; kopf = [.16, 1.14]; schn = [.22, 1.31]; }
    else { const nk = pose === 'geh' ? .025 * Math.sin(fr / 8 * 4 * Math.PI) : 0; hals = [[.14, .7], [.2 + nk, .88], [.12 + nk * 1.6, 1.0]]; kopf = [.15 + nk * 1.6, 1.05]; schn = [.33 + nk * 1.6, 1.025]; }
    hals = hals.map(([x, y]) => [x, y + by]); kopf = [kopf[0], kopf[1] + by]; schn = [schn[0], schn[1] + by];
    // Brustschmuck: zottige Federn am Halsansatz
    P.push(p([[hals[0][0] - .03, hals[0][1] + .02], [hals[0][0] + .06, hals[0][1] - .01], [hals[0][0] + .07, hals[0][1] - .12], [hals[0][0] + .045, hals[0][1] - .09], [hals[0][0] + .035, hals[0][1] - .14], [hals[0][0] + .015, hals[0][1] - .09], [hals[0][0] - .01, hals[0][1] - .12]], HA, { grp: 'h', sh: .1, bev: .02, pat: streif }));
    P.push(l(hals[0][0], hals[0][1], hals[1][0], hals[1][1], .046, HA, { grp: 'h', sh: .1, gl: .08 }), l(hals[1][0], hals[1][1], hals[2][0], hals[2][1], .038, HA, { grp: 'h', sh: .1, gl: .08 }));
    // Halsvorderseite: weiss mit schwarzen Strichen
    const vx = (a, b, k) => { const dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy) || 1; return [dy / L * k, -dx / L * k]; };
    const v1 = vx(hals[0], hals[1], .03), v2 = vx(hals[1], hals[2], .026);
    P.push(l(hals[0][0] + v1[0], hals[0][1] + v1[1], hals[1][0] + v1[0], hals[1][1] + v1[1], .012, '#ece8e0', { sh: 0, flach: 1, pat: (x, y, px) => (Math.floor(y / px) % 3 === 0 && h2(Math.floor(x / px), Math.floor(y / px)) > .35 ? '#4a4a54' : null) }),
      l(hals[1][0] + v2[0], hals[1][1] + v2[1], hals[2][0] + v2[0] * .7, hals[2][1] + v2[1] * .7, .01, '#ece8e0', { sh: 0, flach: 1 }));
    // Kopf und Schnabel
    const bx = schn[0] - kopf[0], byy = schn[1] - kopf[1], bl = Math.hypot(bx, byy), ux = bx / bl, uy = byy / bl;
    P.push(e(kopf[0], kopf[1], .052, .04, WE, { grp: 'h', sh: .15, gl: .1 }));
    P.push(l(kopf[0] - .035, kopf[1] + .022, kopf[0] + .03, kopf[1] + .02, .008, SW, { sh: 0, flach: 1 }), l(kopf[0] - .03, kopf[1] + .022, kopf[0] - .15, kopf[1] + .002, .005, SW, { sh: 0, ol: 0 }),
      l(kopf[0] - .03, kopf[1] + .016, kopf[0] - .11, kopf[1] - .012, .004, SW, { sh: 0, ol: 0 }));                                 // Ueberaugenstreif und Nackenfedern
    P.push(p([[kopf[0] + .025 - uy * .02, kopf[1] + ux * .02 + uy * .02], [schn[0], schn[1]], [kopf[0] + .025 + uy * .016, kopf[1] - ux * .016 + uy * .02]], SN, { sh: .1, bev: .008, gl: .45 }));
    P.push(l(kopf[0] + .03 - uy * .012, kopf[1] + ux * .012 + uy * .03, schn[0] - ux * .06, schn[1] - uy * .06, .005, '#6a5a3a', { sh: 0, ol: 0 }));   // dunkler Oberschnabel
    P.push(e(kopf[0] + .022, kopf[1] + .01, .009, .009, '#e8c040', { sh: 0, gl: 1 }), e(kopf[0] + .024, kopf[1] + .01, .004, .004, '#101010', { sh: 0 }));
    if (pose === 'schluck' && v.fisch) P.push(e(schn[0] - .02, schn[1] - .05, .025, .05, '#c8d4d8', { sh: .4, gl: .8 }));
    return { p: P, nrm: 1, rand: .4 };
  };
  /* Mueckenschwarm im Gegenlicht: tanzende Lichtpuenktchen in einer Saeule (12 Bilder) */
  B.muecken = (fr, v) => {
    const P = [], n = v.n || 26, hf = (i, k) => KW.hash(i, k, 4711 + (v.s || 0));
    for (let i = 0; i < n; i++) {
      const ph = hf(i, 1) * 6.283, sp = 1 + Math.floor(hf(i, 2) * 3), a = fr / 12 * 6.283 * sp + ph;
      const x = (hf(i, 3) + hf(i, 6) - 1) * .5 + Math.sin(a * .5 + ph) * .05;
      const y = .2 + (hf(i, 4) + hf(i, 7)) * .7 + Math.sin(a) * .14;
      P.push(e(x, y, .006, .006, hf(i, 5) < .25 ? '#ffe6a8' : '#e8b060', { em: 1 }));
    }
    return { p: P };
  };
  B.schnur = (fr, v) => ({ p: [l(0, 0, v.dx || 0, -(v.len || 3), .006, v.c || '#8a8a80', { sh: 0 }), e(v.dx || 0, -(v.len || 3), .03, .03, v.koeder || '#c8a040', { em: v.leucht ? 1 : 0 })] });
  B.schnurL = (fr, v) => ({ p: [l(0, 0, v.dx, v.dy, .006, '#3a3a36', { sh: 0 })] });
  B.kopf = (fr, v) => ({ p: [e(0, .1, .11, .12, HAUT[0]), e(-.01, .17, .115, .08, v.haar || '#5a3a22')] });
  /* Stand-Up-Paddler: Brett, stehende Person, Paddel zieht von vorn nach hinten */
  B.sup = (fr, v) => {
    const J = v.jacke || '#3a8a6a', P = [p([[-1.6, .03], [-1.45, .11], [1.45, .11], [1.62, .05], [1.5, 0], [-1.5, 0]], v.brett || '#e8e2d0', { sh: .2 })];
    P.push(...B.mensch(0, { pose: 'steh', jacke: J, hose: v.hose || '#2a2a3a', haar: v.haar, haut: v.haut }).p.map(q => verschiebe(q, 0, .1)));
    const a = sw(fr, 14), x0 = .3 + a * .5;
    P.push(l(x0 + .12, 1.8, x0 - .28, -.05, .02, '#2a2a2a', { sh: 0, ol: 0 }), e(x0 - .3, -.02, .05, .14, '#2a2a2a'));
    P.push(l(.02, 1.45, x0 + .05, 1.5, .05, J), l(.02, 1.3, x0 - .1, 1.0, .05, J));
    return { p: P, rand: .5, nrm: 1 };
  };
  /* Gaensesaeger: Mutter mit rostrotem Schopf, Kueken braun-weiss */
  B.saeger = (fr, v) => {
    const b = .01 * sw(fr, 12), P = [];
    if (v.klein) {
      P.push(e(0, .03 + b, .085, .04, '#5a4a3a'), e(-.01, .012 + b, .07, .02, '#c8c0b0'), e(.07, .075 + b, .036, .032, '#7a4a2a'), e(.083, .068 + b, .02, .01, '#e8e0d0'), p([[.1, .08 + b], [.13, .075 + b], [.1, .07 + b]], '#c86a3a'));
      return { p: P };
    }
    P.push(e(0, .05 + b, .26, .075, '#8a9098'), e(.02, .005 + b, .24, .035, '#d8dadc'), e(.15, .1 + b, .035, .045, '#f0eee8'));
    P.push(l(.14, .08 + b, .2, .17 + b, .045, '#a04a24'), e(.22, .19 + b, .06, .05, '#a04a24'), p([[.18, .21 + b], [.07, .2 + b], [.13, .16 + b]], '#a04a24'), p([[.27, .2 + b], [.37, .18 + b], [.27, .17 + b]], '#c8502a'));
    return { p: P, rot: v.tauch ? -.6 : 0 };
  };
  /* Fischotter: v.pose 'schwimm' | 'tauch' (Buckel mit Schwanz) | 'unter' | 'sitz' | 'lauf' */
  B.otter = (fr, v) => {
    const c = '#4a3828', hell = '#8a765e', P = [];
    if (v.pose === 'tauch') {
      const a = fr / 6;
      P.push(l(.25 - a * .2, -.05, .05 - a * .2, .16, .075, c), l(.05 - a * .2, .16, -.18 - a * .2, .1, .065, c), l(-.18 - a * .2, .1, -.42 - a * .2, -.02 + a * .1, .035, c));
      return { p: P };
    }
    if (v.pose === 'unter') {
      const w = sw(fr, 8);
      P.push(e(0, 0, .36, .075, c, { pat: (x, y) => (y < -.03 ? hell : null) }), e(.4, .01, .085, .06, c), e(.47, .0, .03, .025, '#2a2018'));
      P.push(l(-.3, 0, -.62, .05 * w, .04, c), l(.18, -.05, .26, -.1 + .03 * w, .025, c), l(-.2, -.05, -.3, -.1 - .03 * w, .025, c));
      return { p: P };
    }
    if (v.pose === 'sitz') {
      const k = .02 * sw(fr, 16);
      P.push(l(-.04, .04, -.46, .02, .045, c), e(0, .2, .13, .2, c), e(.05, .24, .07, .14, hell), e(.05 + k, .48, .085, .075, c), e(.12 + k, .47, .035, .03, '#2a2018'), e(.06 + k, .52, .012, .012, '#101010', { sh: 0 }));
      if (v.fisch) P.push(e(.14, .3, .1, .03, '#8a9aa0'));
      return { p: P };
    }
    if (v.pose === 'lauf') {
      const s = sw(fr, 8);
      P.push(l(.18, .1, .22 + .08 * s, 0, .03, c), l(-.18, .1, -.2 - .08 * s, 0, .03, c), e(0, .15, .3, .09, c), l(-.28, .14, -.62, .04, .04, c), e(.33, .18, .085, .07, c), e(.4, .17, .03, .026, '#2a2018'));
      return { p: P };
    }
    const b = .012 * sw(fr, 12);
    P.push(e(.04, .015 + b, .2, .035, c), e(-.3, .0, .09, .015, c), e(.33, .055 + b, .08, .06, c), e(.4, .05 + b, .03, .025, '#2a2018'), e(.34, .08 + b, .01, .01, '#101010', { sh: 0 }), e(.3, .1 + b, .018, .015, c));
    return { p: P };
  };
  /* Schellente: v.w = Weibchen; v.tauch kippt nach vorn */
  B.schellente = (fr, v) => {
    const b = .01 * sw(fr, 12), P = [];
    if (v.w) P.push(e(0, .05 + b, .2, .065, '#8a8a86'), e(.02, .01 + b, .18, .03, '#c8c6c0'), e(.13, .14 + b, .04, .04, '#e8e6e0'), e(.16, .19 + b, .07, .065, '#6a4430'), p([[.22, .2 + b], [.27, .18 + b], [.22, .17 + b]], '#3a3a3a'));
    else P.push(e(0, .05 + b, .2, .07, '#f2f2f0'), p([[-.2, .07 + b], [.04, .11 + b], [.08, .06 + b], [-.18, .03 + b]], '#1a1c1e'), e(.15, .18 + b, .075, .075, '#1a2a24'), e(.19, .16 + b, .02, .018, '#f6f6f4'), e(.16, .2 + b, .01, .01, '#e0c020', { sh: 0 }), p([[.22, .19 + b], [.27, .17 + b], [.22, .15 + b]], '#1a1a1a'));
    return { p: P, rot: v.tauch ? -.7 : 0 };
  };
  /* Stockente: v.w = Weibchen; v.gruendel = Kopf unter Wasser, Schwanz hoch */
  /* Treibstamm: liegt verankert im See, ein Drittel ueber Wasser, oben silbrig ausgebleicht, Wurzelteller links */
  /* Fahne am Stegkopf (Sternenbanner): v.k Windstaerke in Zehnteln (schlaff haengend .. waagrecht), v.lx Verkuerzung, wenn der
     Wind schraeg zum Blick weht; fr 0..11 laeuft die Welle von der Stange zum Ende. Stange 5.2 m ueber dem Steg */
  const FROT = [178, 40, 48], FWEISS = [232, 228, 218], FBLAU = [40, 54, 108];
  /* Wetterfahne auf dem Huettenfirst: Kupferlachs mit Gruenspan ueber einer kleinen Windrose; v.lx = Verkuerzung (der Lachs dreht in den Wind) */
  B.wetterfahne = (fr, v) => {
    const lx = v.lx || 1, K = '#5e9c88', KD = '#3f7062', ST = '#2c2a28', P = [], fx = x => x * lx;
    P.push(l(0, 0, 0, .86, .018, ST, { sh: 0 }), l(-.2, .42, .2, .42, .012, ST, { sh: 0 }), e(-.2, .42, .024, .024, ST, { sh: 0 }), e(.2, .42, .024, .024, ST, { sh: 0 }));
    P.push(e(0, .58, .042, .042, '#b8863e', { sh: .3 }));
    P.push(p([[fx(-.25), .76], [fx(-.43), .88], [fx(-.36), .76], [fx(-.43), .64]], KD, { sh: .1 }));
    P.push(e(fx(.04), .76, Math.max(.3 * lx, .03), .075, K, { sh: .28 }));
    P.push(p([[fx(-.03), .82], [fx(.09), .9], [fx(.14), .82]], KD, { sh: 0 }));
    if (lx > .35) P.push(e(fx(.26), .78, .013, .013, '#e8d89a', { sh: 0 }));
    return { p: P };
  };
  B.fahne = (fr, v) => {
    const P = [], HS = 5.4, w = (v.k || 0) / 10, th = (8 + 80 * (1 - Math.exp(-w * 5))) * Math.PI / 180, Lf = 1.65, fh = .9;
    const st = Math.sin(th), ct = Math.cos(th), amp = .04 + .11 * w + .05 * (1 - st), nw = 1.1 + .9 * w, lx = v.lx || 1, NU = 10;
    const pt = (u, q) => { const ph = 2 * Math.PI * (u * nw - fr / 12), A = amp * Math.pow(u, .8) * Math.sin(ph);
      return [(u * Lf * st + A * ct) * lx, HS - q * fh - u * Lf * ct + A * st]; };
    const hell = u => 1 + .1 * Math.cos(2 * Math.PI * (u * nw - fr / 12) + .7) * Math.pow(u, .5);
    // Stoffnormale: die Welle hebt das Tuch zum Betrachter und weg; Steigung entlang der Fahnenlaenge kippt die Normale
    const nf = qm => (X, Y) => {
      const u = Math.max(.002, Math.min(1, (X * lx * st - (Y - HS) * ct - qm * fh * ct) / Lf)), ph = 2 * Math.PI * (u * nw - fr / 12);
      const k = 1.6 * amp * (.8 * Math.pow(u, -.2) * Math.sin(ph) + Math.pow(u, .8) * Math.cos(ph) * 2 * Math.PI * nw) / Lf;
      const sx = -k * st * lx, sy = k * ct, z = 1, n = Math.hypot(sx, sy, z); return [sx / n, sy / n, z / n];
    };
    const quad = (u0, u1, q0, q1, c, o) => { const f = hell((u0 + u1) / 2); P.push(p([pt(u0, q0), pt(u1, q0), pt(u1, q1), pt(u0, q1)], c.map(x => x * f), Object.assign({ sh: 0, nf: nf((q0 + q1) / 2), gl: .18 }, o))); };
    for (let i = 0; i < NU; i++) {
      const u0 = i / NU, u1 = (i + 1) / NU;
      if (u0 < .399) {
        quad(u0, u1, 0, 7 / 13, FBLAU, { pat: (x, y, px) => ((Math.floor(x / px) & 1) && (Math.floor(y / px) & 1) ? '#d6d6dc' : null) });
        for (let j = 7; j < 13; j++) quad(u0, u1, j / 13, (j + 1) / 13, j % 2 ? FWEISS : FROT);
      } else for (let j = 0; j < 13; j++) quad(u0, u1, j / 13, (j + 1) / 13, j % 2 ? FWEISS : FROT);
    }
    P.push(l(0, 0, 0, HS + .08, .045, '#d4d2c8', { sh: 0, gl: .55 }), e(0, HS + .14, .075, .075, '#c8a446', { sh: .3, gl: .9 }));
    return { p: P, nrm: 1 };
  };
  /* Ohrenscharbe (Double-crested Cormorant): v.pose 'sitz' (aufrecht, v.putz Kopf zur Brust), 'trocken' (Fluegel gespreizt
     zum Trocknen, fr 0-7 atmen, 8-11 schuetteln), 'schwimm' (tief im Wasser, Schnabel schraeg hoch; v.fisch quer im Schnabel),
     'schluck' (Kopf senkrecht), 'unter' (gestreckt, Fuesse rudern), 'flieg' (v.lauf Fuesse unten) */
  /* Ringschnabelmoewe: v.pose 'steh' (fr 0..15: schaut, ab 12 Kopf eingezogen), 'ruf' (Kopf hoch, Schnabel offen), sonst Flug (fr 0..7) */
  /* Schwarzkopfmeise: v.pose 'sitz' | 'pick'; sonst Flug (Bild 0..3 Schlag, 4 angelegt) */
  B.meise = (fr, v) => {
    const G = '#8c908e', SW = '#141416', WS = '#f4f2ea', BU = '#dcc49c', BA = '#eee6d4', FG = '#6e7472', P = [];
    if (v.pose) {
      const pk = v.pose === 'pick', hx = pk ? .05 : .04, hy = pk ? .052 : .08;
      P.push(l(-.005, .025, -.01, 0, .004, '#3c3c40'), l(.012, .025, .016, 0, .004, '#3c3c40'));
      P.push(p([[-.03, .055], [-.1, .03], [-.098, .045], [-.03, .068]], G, { sh: .1 }));
      P.push(e(0, .05, .045, .03, G, { sh: .25 }), e(.01, .04, .034, .022, BA, { sh: .1 }), e(-.008, .036, .024, .014, BU, { sh: 0 }));
      P.push(p([[-.028, .064], [.012, .062], [0, .046], [-.04, .05]], FG, { sh: 0 }), l(-.03, .052, .004, .054, .003, '#d8dcd8'));
      P.push(e(hx, hy, .024, .022, SW, { sh: .1 }), e(hx + .004, hy - .005, .015, .01, WS, { sh: 0 }), e(hx + .01, hy - .017, .011, .009, SW, { sh: 0 }));
      P.push(l(hx + .02, hy + .002, hx + .033, hy - (pk ? .008 : 0), .0035, '#202020'));
      return { p: P };
    }
    const f = fr === 4 ? -.2 : sw(fr, 4);
    P.push(p([[-.03, .004], [-.09, -.01], [-.09, .008]], G));
    P.push(e(0, 0, .042, .02, G, { sh: .25 }), e(.006, -.006, .03, .012, BA, { sh: 0 }));
    P.push(e(.038, .01, .02, .018, SW), e(.042, .006, .013, .008, WS, { sh: 0 }));
    P.push(p([[.012, .006], [-.02, .015 + .07 * f], [-.06, .012 + .06 * f], [-.03, 0]], FG, { sh: .1 }));
    return { p: P };
  };
  /* Diademhaeher: schwarzer Kopf mit hoher Haube, tiefblauer Koerper, Fluegel und Schwanz mit schwarzen Binden;
     v.pose 'sitz' | 'ruf' | 'pick'; sonst Flug (Bild 0..5) */
  B.haeher = (fr, v) => {
    const K = '#1a1a22', B1 = '#1d4a94', B2 = '#2c66bf', B3 = '#3a7ad6', P = [];
    const bind = (x, y) => (Math.floor((x + y * .3) * 75) & 1 ? null : '#10224a');
    if (v.pose) {
      const pk = v.pose === 'pick', ruf = v.pose === 'ruf', hx = pk ? .1 : .075, hy = pk ? .1 : .165;
      P.push(l(0, .06, -.01, 0, .008, '#2a2a2e'), l(.03, .06, .036, 0, .008, '#2a2a2e'));
      P.push(p([[-.06, .1], [-.22, .02], [-.2, 0], [-.05, .08]], B2, { sh: .1, pat: bind }));
      P.push(e(0, .11, .085, .05, B1, { sh: .3 }), e(.02, .09, .06, .03, B2, { sh: .1 }));
      P.push(p([[-.07, .13], [.04, .135], [.03, .1], [-.1, .085]], B3, { sh: .1, pat: bind }));
      P.push(e(hx - .025, hy - .03, .035, .03, K, { sh: .2 }), e(hx, hy, .035, .032, K, { sh: .15 }));
      P.push(p([[hx - .02, hy + .02], [hx - .05, hy + (ruf ? .12 : .09)], [hx - .03, hy + (ruf ? .115 : .085)], [hx + .015, hy + .025]], K, { sh: .1 }));
      P.push(e(hx + .014, hy + .01, .005, .004, '#9ab4d8', { sh: 0 }));
      if (ruf) P.push(p([[hx + .03, hy + .002], [hx + .075, hy + .02], [hx + .072, hy + .01], [hx + .03, hy - .004]], K, { sh: 0 }), p([[hx + .03, hy - .01], [hx + .07, hy - .022], [hx + .068, hy - .03], [hx + .03, hy - .016]], K, { sh: 0 }));
      else P.push(p([[hx + .03, hy + .002], [hx + .075, hy - .008 - (pk ? .02 : 0)], [hx + .03, hy - .014]], K, { sh: 0 }));
      return { p: P };
    }
    const f = sw(fr, 6);
    P.push(p([[-.08, .01], [-.24, .02], [-.24, -.02], [-.08, -.01]], B2, { pat: bind }));
    P.push(e(0, 0, .09, .035, B1, { sh: .3 }));
    P.push(e(.09, .015, .035, .03, K), p([[.07, .03], [.03, .085], [.055, .08], [.1, .035]], K), p([[.12, .018], [.165, .008], [.12, 0]], K));
    P.push(p([[.04, .01], [-.02, .02 + .2 * f], [-.12, .03 + .3 * f], [-.2, .015 + .28 * f], [-.06, -.005]], B3, { sh: .1, pat: bind }));
    return { p: P };
  };
  /* Annakolibri im Schwirrflug: Ursprung in der Koerpermitte, gruen, rosa Kehle, Fluegel als Unschaerfe (Bild 0/1) */
  B.kolibri = (fr, v) => {
    const GR = '#3f8a52', GD = '#2a6438';
    return { p: [
      e(-.014, .024 + (fr ? .012 : -.004), .034, .026, '#cfdcd8', { sh: 0, dith: .02 }),
      p([[-.026, -.012], [-.06, -.04], [-.05, -.046], [-.02, -.024]], GD),
      l(-.02, -.014, .012, .006, .016, GR, { sh: .3 }), e(-.006, -.012, .014, .008, '#c4ccbc', { sh: 0 }),
      e(.024, .014, .014, .013, GR, { sh: .2 }), e(.028, .004, .012, .01, '#d42a78', { sh: .1 }),
      l(.036, .016, .078, .02, .0025, '#1a1a1a')] };
  };
  /* Junko (Oregon-Form): schwarze Kapuze, rostbrauner Ruecken, weisser Bauch, rosa Schnabel; v.pose 'sitz' | 'pick' | 'hupf'; sonst Flug mit weissen Schwanzkanten */
  B.junko = (fr, v) => {
    const KO = '#26262a', RU = '#7a5a40', FL = '#c8a07a', WB = '#f2f0ea', BI = '#e6b8a8', P = [];
    if (v.pose) {
      const pk = v.pose === 'pick', hp = v.pose === 'hupf' ? .03 : 0, hx = pk ? .05 : .04, hy = (pk ? .042 : .072) + hp;
      if (!hp) P.push(l(0, .02, -.004, 0, .004, '#6a5a58'), l(.014, .02, .018, 0, .004, '#6a5a58'));
      P.push(p([[-.03, .05 + hp], [-.1, .045 + hp], [-.1, .058 + hp], [-.03, .064 + hp]], KO));
      P.push(e(0, .045 + hp, .045, .028, RU, { sh: .25 }), e(.008, .035 + hp, .034, .018, WB, { sh: 0 }), e(-.006, .04 + hp, .025, .014, FL, { sh: 0 }));
      P.push(e(hx - .012, hy - .012, .024, .022, KO, { sh: .1 }), e(hx, hy, .022, .02, KO, { sh: .15 }));
      P.push(p([[hx + .018, hy + .003], [hx + .036, hy - .003], [hx + .018, hy - .008]], BI, { sh: 0 }));
      return { p: P };
    }
    const f = fr === 4 ? -.2 : sw(fr, 4);
    P.push(p([[-.03, .004], [-.1, -.009], [-.1, .013]], '#ecece8'), p([[-.03, .004], [-.096, -.003], [-.096, .007]], KO));
    P.push(e(0, 0, .042, .02, RU, { sh: .25 }), e(.006, -.006, .03, .012, WB, { sh: 0 }), e(.038, .008, .02, .018, KO));
    P.push(p([[.055, .01], [.072, .006], [.055, .002]], BI, { sh: 0 }));
    P.push(p([[.01, .006], [-.02, .015 + .07 * f], [-.06, .012 + .06 * f], [-.03, 0]], '#5a4a3e', { sh: .1 }));
    return { p: P };
  };
  /* Wanderdrossel: v.pose 'steh' | 'pick' | 'schuettel' | 'bad' (geduckt im Wasser, Fluegel schlagen, Bild 0..3); sonst Flug (Bild 0..5) */
  B.drossel = (fr, v) => {
    const RG = '#4e4a46', KO = '#232120', OR = '#c8582a', GE = '#e2b23a', WB = '#f0ece4', P = [];
    const kopf = (x, y) => { P.push(e(x, y, .03, .027, KO, { sh: .15 }), e(x + .01, y + .006, .005, .005, WB, { sh: 0 }), p([[x + .025, y + .004], [x + .06, y - .004], [x + .025, y - .008]], GE, { sh: 0 })); };
    if (v.pose === 'bad') {
      const f = sw(fr, 4);
      P.push(e(0, .02, .065, .035, RG, { sh: .25 }), e(.03, .015, .04, .025, OR, { sh: .1 }));
      P.push(p([[-.03, .04], [-.1, .06 + .06 * f], [-.12, .03 + .05 * f], [-.01, .02]], RG, { sh: .1 }), p([[-.04, .03], [-.12, .045], [-.12, .022]], KO));
      kopf(.06, .045 + .01 * f);
      return { p: P };
    }
    if (v.pose) {
      const pk = v.pose === 'pick';
      P.push(l(0, .05, -.01, 0, .006, '#6a5040'), l(.025, .05, .03, 0, .006, '#6a5040'));
      P.push(p([[-.04, .1], [-.15, .05], [-.14, .04], [-.04, .08]], KO));
      P.push(e(0, .095, .065, .045, RG, { sh: .25 }), e(.025, .085, .045, .036, OR, { sh: .15 }), e(0, .062, .025, .014, WB, { sh: 0 }));
      if (v.pose === 'schuettel') P.push(p([[-.05, .11], [-.02, .17 + .03 * sw(fr, 2)], [.02, .12]], RG, { sh: .1 }));
      kopf(pk ? .075 : .055, pk ? .08 : .15);
      return { p: P };
    }
    const f = sw(fr, 6);
    P.push(p([[-.06, .01], [-.17, .015], [-.17, -.01], [-.06, -.008]], KO));
    P.push(e(0, 0, .07, .03, RG, { sh: .3 }), e(.02, -.01, .05, .018, OR, { sh: .1 }));
    kopf(.075, .012);
    P.push(p([[.03, .01], [-.02, .02 + .18 * f], [-.1, .02 + .22 * f], [-.06, 0]], RG, { sh: .15 }));
    return { p: P };
  };
  B.moewe = (fr, v) => {
    const W = '#f4f4f0', G = '#aeb6be', SW = '#18181a', GE = '#e8c440', BE = '#d0b44a', P = [];
    // Kopf: runde Stirn, helles Auge mit dunkler Pupille, gelber Schnabel mit schwarzem Ring (Ringschnabelmoewe)
    const kopf = (x, y, auf) => {
      P.push(e(x, y, .046, .04, W, { grp: 'h', sh: .2, gl: .15 }), e(x + .018, y + .012, .03, .03, W, { grp: 'h', sh: .2, gl: .15 }));
      if (auf) P.push(p([[x + .03, y + .012], [x + .1, y + .047], [x + .1, y + .034], [x + .04, y + .002]], GE, { sh: .1, gl: .4 }), p([[x + .03, y - .004], [x + .095, y + .006], [x + .093, y - .006], [x + .03, y - .014]], GE, { sh: .1, gl: .4 }),
        e(x + .07, y + .028, .005, .009, SW, { sh: 0 }), p([[x + .035, y + .004], [x + .09, y + .018], [x + .09, y + .006]], '#c0303a', { sh: 0 }));
      else P.push(p([[x + .034, y + .008], [x + .076, y + .002], [x + .104, y - .004], [x + .1, y - .016], [x + .072, y - .012], [x + .034, y - .012]], GE, { sh: .1, gl: .45, bev: .008 }),
        e(x + .074, y - .005, .006, .011, SW, { sh: 0 }), e(x + .094, y - .012, .004, .003, '#d04a2a', { sh: 0 }));
      P.push(e(x + .016, y + .012, .0075, .0075, '#e8e0b0', { sh: 0, gl: .6 }), e(x + .017, y + .012, .0038, .0038, '#141414', { sh: 0, gl: 1 }));
    };
    // Handschwingen: schwarz mit weissen Spitzenflecken (Spiegel), uebereinander gestaffelt
    const spitzen = (x0, y0, ux, uy, L) => { for (let i = 0; i < 3; i++) { const o = i * .012, a = [x0 + ux * o, y0 + uy * o - i * .006], b = [a[0] + ux * L, a[1] + uy * L];
      P.push(l(a[0], a[1], b[0], b[1], .014, SW, { sh: .1, gl: .3 }), e(b[0] - ux * .012, b[1] - uy * .012, .007, .006, W, { sh: 0 })); } };
    if (v.pose === 'steh' || v.pose === 'ruf') {
      P.push(l(-.01, .11, -.018, .0, .011, BE, { sh: .1, gl: .3 }), e(-.008, .002, .03, .007, BE, { sh: .1 }));
      // Schwanz und Handschwingen hinten, Rumpf, Brust, Fluegel mit weissem Schirmfedersaum
      spitzen(-.13, .19, -1, -.12, .11);
      P.push(e(0, .16, .15, .068, W, { grp: 'k', sh: .25, rund: .7, gl: .15 }), e(.08, .17, .075, .065, W, { grp: 'k', sh: .25, rund: .7, gl: .15 }));
      P.push(l(.03, .11, .04, .0, .011, BE, { sh: .1, gl: .3 }), e(.052, .002, .03, .007, BE, { sh: .1 }));
      P.push(p([[.08, .21], [-.02, .222], [-.12, .2], [-.17, .175], [-.1, .16], [.02, .155], [.08, .17]], G, { sh: .2, bev: .03, rund: .55, gl: .2,
        pat: (x, y, px) => (y < .162 + (x + .17) * .02 && x < .0 ? W : Math.abs(y - .195 + x * .1) < Math.max(px * .6, .004) && x < .04 && x > -.1 ? '#c4ccd2' : null) }));
      const t = fr % 16;
      if (v.pose === 'ruf') { P.push(l(.1, .2, .13, .32, .036, W, { grp: 'k', sh: .2 })); kopf(.14, .355, true); }
      else if (t >= 12) { P.push(l(.08, .2, .1, .23, .04, W, { grp: 'k', sh: .2 })); kopf(.115, .255, false); }
      else { const nk = t > 6 ? .01 : 0; P.push(l(.09, .2, .115, .28, .036, W, { grp: 'k', sh: .2 })); kopf(.13 + nk, .3, false); }
      return { p: P, rand: .35, nrm: 1 };
    }
    // Flug: Fluegel schlagen, oben grau mit schwarzer Spitze und weissen Spiegeln, weisser Hinterrand
    const f = sw(fr, 8), fl = (fern) => {
      const k = fern ? .8 : 1, c = fern ? '#9ea6ae' : G;
      const A = [.04, .012], E = [-.06, .02 + .22 * f * k], S = [-.2, .04 + .44 * f * k], T = [-.33, .02 + .42 * f * k];
      P.push(p([A, E, S, T, [-.2, .01 + .3 * f * k], [-.1, -.004], [-.02, -.012]], c, { sh: .2, bev: .02, rund: .5, gl: .15,
        pat: (x, y) => { const u = (A[0] - x) / (A[0] - T[0]); return u > .72 ? SW : null; } }));
    };
    fl(1);
    P.push(p([[-.15, .012], [-.25, .022], [-.25, -.02], [-.15, -.014]], W, { sh: .1 }), e(0, 0, .17, .045, W, { grp: 'k', sh: .3, rund: .7, gl: .15 }));
    kopf(.19, .022, false);
    fl(0);
    return { p: P, rand: .35, nrm: 1 };
  };
  B.kormoran = (fr, v) => {
    const K = '#1e1c1a', KS_ = '#141210', SB = '#4e4c44', OR = '#e0902c', FS = '#202020', P = [];
    const back = (x, y) => (h2(Math.floor(x * 45), Math.floor(y * 45)) > .7 ? '#3e3628' : null);
    const kopf = (x, y, up) => {   // Kopf mit Hakenschnabel nach +x (up: Schnabel schraeg nach oben)
      P.push(e(x, y, .055, .04, K), e(x + .035, y - .012, .022, .016, OR));
      P.push(up ? p([[x + .04, y + .012], [x + .16, y + .06], [x + .168, y + .045], [x + .15, y + .04], [x + .04, y - .012]], SB)
                : p([[x + .04, y + .012], [x + .17, y + .002], [x + .18, y - .014], [x + .16, y - .016], [x + .04, y - .012]], SB));
      P.push(e(x + .012, y + .012, .008, .008, '#4ab0b0', { sh: 0 }));
    };
    // Schuppenmuster des Rueckens und der Fluegeldecken: bronzebraune Federn mit schwarzem Saum, versetzt wie Dachziegel
    const schuppe = (x, y, px) => { const w = px * 3, hh = px * 2.2, j = Math.floor(y / hh), u = x / w + (j & 1) * .5, fu = u - Math.floor(u) - .5, fv = y / hh - j;
      return fv < .22 + 1.6 * fu * fu ? '#1e1a14' : fv > .7 && Math.abs(fu) < .25 ? '#62533a' : '#4c4130'; };                    // runde Federspitzen nach unten, dunkel gesaeumt
    const KG = o => Object.assign({ grp: 'k', gl: .35 }, o);
    // Kopf im Profil nach +x: Hakenschnabel, orange Kehlhaut, tuerkises Auge; ny/nx = Schnabelrichtung
    const kopfP = (x, y, ux, uy) => {
      const R = ([a, b]) => [x + a * ux - b * uy, y + a * uy + b * ux];
      P.push(e(x, y, .05, .04, K, { grp: 'h', sh: .2, gl: .35 }), p([R([.02, -.005]), R([.06, -.03]), R([.075, -.055]), R([.03, -.045]), R([-.01, -.03])], OR, { grp: 'h', sh: .1, bev: .015, gl: .2 }));
      P.push(p([R([.035, .012]), R([.17, .006]), R([.185, -.002]), R([.182, -.022]), R([.17, -.012]), R([.04, -.016])], SB, { sh: .1, bev: .01, gl: .45 }));
      P.push(e(...R([.018, .012]), .009, .009, '#38c2c0', { sh: 0, gl: 1 }), e(...R([.018, .012]), .004, .004, '#0a0a0a', { sh: 0 }));
    };
    if (v.pose === 'trocken') {
      // Fluegel trocknen, Brust zum Betrachter: beide Fluegel weit offen, Handschwingen gefingert; fr 8..11 schlagen sie
      const dy = fr < 8 ? .025 * sw(fr, 8) : .11 * sw(fr - 8, 4);
      P.push(p([[-.07, .12], [.07, .12], [.1, -.1], [0, -.13], [-.1, -.1]], KS_, { grp: 's', sh: .1, bev: .04, gl: .2 }));             // Schwanzfaecher
      P.push(l(-.035, .07, -.045, .005, .018, FS), l(.035, .07, .045, .005, .018, FS), e(-.05, .005, .045, .016, FS, { sh: 0 }), e(.05, .005, .045, .016, FS, { sh: 0 }));
      for (const sg of [-1, 1]) {
        const ab = [[sg * .07, .42], [sg * .24, .51 + dy * .5], [sg * .44, .54 + dy], [sg * .6, .5 + dy * .95]];
        // Handschwingen als fuenf Finger am aeusseren Rand
        for (let i = 0; i < 5; i++) { const t = i / 4, x0 = sg * (.5 + .08 * t), y0 = .5 + dy * .9 - .2 * t;
          const x1 = x0 + sg * (.16 - .03 * t), y1 = y0 - .03 - .05 * t + dy * .2;
          P.push(p([[x0, y0 + .022], [x1, y1 + .006], [x1 + sg * .012, y1 - .004], [x0, y0 - .02]], '#16130f', { grp: 'w' + sg, sh: .1, gl: .3, bev: .012, rund: .6 })); }
        P.push(p([...ab, [sg * .66, .44 + dy * .9], [sg * .58, .32 + dy * .7], [sg * .4, .2 + dy * .3], [sg * .2, .16], [sg * .06, .2]], '#2a2620', { grp: 'w' + sg, sh: .18, bev: .1, rund: .5, gl: .3, pat: (x, y, px) => { const ax = Math.abs(x); return ax < .5 && y > .42 + (ax - .07) / .37 * (.12 + dy) - .13 - .04 * h2(Math.floor(x / px / 2), 7) ? schuppe(x, y, px) : null; } }));   // Decken entlang der Vorderkante
      }
      P.push(l(0, .14, 0, .36, .1, K, KG({ sh: .25 })), e(0, .3, .095, .09, '#2c2822', KG({ sh: .2, dz: -.01 })));
      P.push(l(0, .4, .01, .5, .035, K, KG({ sh: .15 })), l(.01, .5, .03, .56, .03, K, KG({ sh: .15 })));
      kopfP(.05, .6, 1, -.08);
      return { p: P, nrm: 1, rand: .4 };
    }
    if (v.pose === 'sitz') {
      // aufrecht auf dem Ast: steifer Stuetzschwanz, Schwimmfuesse greifen, Fluegel mit Schuppen, S-Hals; putz = Kopf zur Brust
      P.push(p([[-.06, .14], [-.02, .1], [-.11, -.13], [-.16, -.12]], KS_, { grp: 's', sh: .1, bev: .025, gl: .25 }));
      P.push(l(-.01, .06, 0, .01, .016, FS), l(.035, .06, .05, .01, .016, FS), e(.0, .005, .05, .016, FS, { sh: 0, gl: .2 }), e(.06, .005, .045, .016, FS, { sh: 0, gl: .2 }));
      P.push(l(-.03, .12, .03, .34, .09, K, KG({ sh: .25 })), e(.035, .2, .075, .12, K, KG({ sh: .2, dz: -.02 })));
      P.push(p([[.04, .39], [.0, .41], [-.07, .3], [-.11, .1], [-.09, .05], [-.04, .1], [.03, .22]], '#3a3226', { grp: 'f', sh: .15, bev: .06, rund: .6, dz: .01, gl: .3, pat: schuppe }));
      P.push(l(-.1, .1, -.04, .12, .01, '#100e0b', { sh: 0, flach: 1 }));                                                       // Schwingenspitzen
      if (v.putz) { P.push(l(.04, .38, .11, .34, .032, K, KG({ sh: .15 })), l(.11, .34, .12, .27, .028, K, KG({ sh: .15 }))); kopfP(.115, .25, .25, -.97); }
      else {
        const nk = .01 * sw(fr, 8), dreh = (fr % 8) >= 5 ? .35 : 0;                                                              // schaut ab und zu zur Seite (Kopf leicht gehoben)
        P.push(l(.03, .37, .05, .5, .042, K, KG({ sh: .15 })), l(.05, .5, .09, .58 + nk, .034, K, KG({ sh: .15 })));
        kopfP(.11, .615 + nk, Math.cos(dreh), Math.sin(dreh));
      }
      return { p: P, nrm: 1, rand: .4 };
    }
    if (v.pose === 'schwimm' || v.pose === 'schluck') {
      const bob = .01 * sw(fr, 16);
      P.push(l(-.28, .03 + bob, -.42, .05 + bob, .025, KS_), e(0, .02 + bob, .3, .065, K, { sh: .3, pat: back }));
      if (v.pose === 'schluck') { P.push(l(.22, .05 + bob, .25, .34 + bob, .034, K), e(.255, .38 + bob, .045, .05, K), e(.27, .37 + bob, .016, .02, OR), p([[.24, .41 + bob], [.26, .53 + bob], [.278, .52 + bob], [.272, .41 + bob]], SB), e(.262, .56 + bob, .022, .03, '#9aa8ac')); }
      else { P.push(l(.22, .05 + bob, .27, .28 + bob, .035, K)); kopf(.3, .31 + bob, true); if (v.fisch) P.push(e(.42, .355 + bob, .075, .018, '#b8c4c8'), p([[.49, .355 + bob], [.53, .38 + bob], [.53, .33 + bob]], '#8a9aa0')); }
      return { p: P };
    }
    if (v.pose === 'unter' || v.pose === 'tauch') {
      const k = sw(fr, 6);
      P.push(l(-.3, -.01, -.46, -.02 + .07 * k, .022, FS), e(-.49, -.02 + .07 * k, .028, .022 + .02 * Math.abs(k), FS));
      P.push(e(0, 0, .32, .07, K, { sh: .3, pat: back }), p([[-.2, .03], [.12, .055], [.18, .02], [-.16, -.01]], '#2a2620'));
      P.push(l(.28, .01, .46, .03, .034, K)); kopf(.5, .035, false);
      return { p: P, rot: v.pose === 'tauch' ? -.6 : (v.rot || 0) };
    }
    const f = sw(fr, 8);   // flieg
    if (v.lauf) P.push(l(-.12, -.03, -.16, -.2, .02, FS), l(-.06, -.03, -.1, -.19, .02, FS));
    P.push(l(-.26, 0, -.42, .005, .03, KS_), e(0, 0, .3, .055, K, { sh: .3, pat: back }), l(.26, .015, .44, .03, .03, K)); kopf(.47, .035, false);
    P.push(p([[.08, .02], [-.02, .03 + .22 * f], [-.18, .06 + .5 * f], [-.34, .04 + .46 * f], [-.2, -.01], [-.04, -.02]], '#2a2620', { pat: (x, y) => (Math.abs(x + .26) < .08 && Math.floor(x * 34) % 2 === 0 ? '#141210' : null) }));
    return { p: P };
  };
  /* Hunde, Seitenansicht nach +x, Ursprung an den Pfoten: v.rasse 'golden' (Retriever der Huette, Standard) | 'lab' (schwarzer
     Labrador) | 'collie' (Border Collie, schwarz mit weissem Kragen, Brust, Pfoten, Blesse, Rutenspitze);
     v.pose 'steh' | 'geh' | 'lauf' | 'sitz' | 'lieg' (Kopf hoch, v.wedel) | 'schlaf' | 'schnupper' | 'trink' | 'schuettel' | 'sprung'
     (v.rot) | 'schwimm' (v.stock); ohne pose (alte Aufrufe) v.steh ? 'steh' : 'geh'; v.nass dunkler und glatt.
     Tiefe Brust, eingezogene Flanke, gewinkelte Hinterlaeufe, Befederung an Bauch, Laeufen und Rute, breite Schnauze, Schlappohr */
  const RASSE = {
    golden: { g: '#c89a48', gd: '#9c702c', gh: '#e4c07c', fed: 1, rute: 'fahne', hb: '#c0302a', gl: .2 },
    lab: { g: '#2e2a26', gd: '#1c1a18', gh: '#514a44', fed: 0, rute: 'otter', hb: '#e8862a', gl: .32 },
    collie: { g: '#2a2623', gd: '#191715', gh: '#45403b', fed: 1, w: '#ece8e0', rute: 'buerste', hb: '#2e64c0', gl: .16 }
  };
  B.hund = (fr, v) => {
    const R0 = RASSE[v.rasse] || RASSE.golden, n = v.nass, ps = v.pose || (v.steh ? 'steh' : 'geh'), P = [], na = '#1a1210';
    const g = n ? dunkel(R0.g, .8) : col(R0.g), gd = n ? dunkel(R0.gd, .82) : col(R0.gd), gh = n ? dunkel(R0.gh, .8) : col(R0.gh), W = R0.w ? (n ? dunkel(R0.w, .85) : col(R0.w)) : null;
    const fed = R0.fed && !n ? (x, y) => (h2(Math.floor(x * 60), Math.floor(y * 60)) > .87 ? gh : null) : null;
    const zunge = !n && (ps === 'lauf' || (v.hechel && ps !== 'schlaf' && ps !== 'schnupper' && ps !== 'trink'));
    const fell = { gl: n ? .65 : R0.gl }, ph = fr / 8 * 2 * Math.PI, cph = Math.cos(ph), lauf = ps === 'lauf';
    const F_ = o => Object.assign({}, fell, o);
    // Halsband quer ueber den Hals (Hals von a nach b, bei Anteil t)
    const halsband = (ax, ay, bx, by, t, r) => { const dx = bx - ax, dy = by - ay, L0 = Math.hypot(dx, dy), nx = -dy / L0 * r, ny = dx / L0 * r, cx = ax + dx * t, cy = ay + dy * t;
      P.push(l(cx - nx, cy - ny, cx + nx, cy + ny, .026, R0.hb, { sh: 0, gl: .3 })); };
    // Kopf: Schaedel, Schnauze, Nase und Auge mit Glanz, Ohr dreht um seinen Ansatz (ohr < 0: nach hinten, beim Rennen fliegt es)
    const kopf = (hx, hy, ohr) => {
      const oa = ohr || 0, ca = Math.cos(oa), sa = Math.sin(oa), px = hx - .03, py = hy + .06;
      const dreh = pts => pts.map(([x, y]) => [px + (x - px) * ca - (y - py) * sa, py + (x - px) * sa + (y - py) * ca]);
      if (W) P.push(p(dreh([[hx - .07, hy + .05], [hx - .02, hy + .07], [hx - .05, hy + .15], [hx - .09, hy + .1]]), gd, F_({ sh: .1 })));   // halb stehendes Ohr
      P.push(e(hx, hy, .1, .085, g, F_({ sh: .2, grp: 'h' })), p([[hx + .035, hy + .02], [hx + .165, hy - .015], [hx + .172, hy - .068], [hx + .05, hy - .08]], W || g, F_({ sh: .1, bev: .03, grp: 'h', dz: .012 })));
      P.push(e(hx + .02, hy + .045, .055, .022, dunkel(g, .9), { sh: 0, flach: 1 }));                     // Stirnabsatz
      if (W) P.push(l(hx + .03, hy + .08, hx + .12, hy - .0, .018, W, { sh: 0 }));
      P.push(e(hx + .168, hy - .038, .024, .021, na, { sh: .1, gl: .9 }), e(hx + .045, hy + .022, .013, .013, na, { sh: 0, gl: 1 }));
      if (zunge) P.push(l(hx + .1, hy - .075, hx + .12, hy - .115, .024, '#d86a78', { sh: .1, gl: .5 }));       // Hechelzunge
      if (!W) P.push(p(dreh([[hx - .05, hy + .062], [hx + .01, hy + .06], [hx - .005, hy - .085], [hx - .055, hy - .095], [hx - .075, hy - .05]]), gd, F_({ sh: .15, bev: .025 })));   // Schlappohr
    };
    const rute = (x, y, wag) => {
      if (R0.rute === 'otter') { P.push(l(x, y, x - .2, y + .02 + wag, .05, g, F_({ grp: 'r' })), l(x - .2, y + .02 + wag, x - .36, y - .02 + wag * 1.5, .03, g, F_({ grp: 'r' }))); return; }
      if (R0.rute === 'buerste') { P.push(l(x, y, x - .18, y - .1 + wag, .045, g, F_({ grp: 'r' })), l(x - .18, y - .1 + wag, x - .3, y - .14 + wag * 1.4, .04, g, F_({ grp: 'r' })), e(x - .31, y - .15 + wag * 1.4, .04, .035, W)); return; }
      P.push(l(x - .03, y - .04, x - .26, y - .07 + wag, .04, gh, F_({ pat: fed, grp: 'r' })));                     // Fahne: hell befedert
      P.push(l(x, y, x - .2, y + .03 + wag, .05, g, F_({ pat: fed, grp: 'r' })), l(x - .2, y + .03 + wag, x - .34, y - .03 + wag * 1.4, .04, g, F_({ pat: fed, grp: 'r' })));
    };
    if (ps === 'lieg' || ps === 'schlaf') {
      const wag = v.wedel ? .05 * sw(fr, 4) : 0;
      rute(-.3, .09, wag);
      P.push(e(-.04, .14, .36, .125, g, F_({ sh: .22, pat: fed, grp: 'k' })), e(-.22, .14, .15, .11, g, F_({ sh: .25, grp: 'k', dz: .02 })), e(-.25, .1, .09, .05, gd));
      P.push(l(.2, .04, .5, .03, .035, gd), l(.18, .06, .47, .055, .033, g), e(.5, .03, .04, .024, W || g), e(.48, .055, .04, .024, W || g));
      P.push(e(.24, .14, .1, .1, W || gh, F_({ grp: 'k' })));
      if (ps === 'lieg') { P.push(l(.22, .17, .33, .33, .085, g, F_({ grp: 'k' }))); if (W) P.push(e(.27, .24, .07, .08, W)); halsband(.22, .17, .33, .33, .8, .085); kopf(.38, .38); }
      else kopf(.42, .12);
      return { p: P, rand: .45, nrm: 1 };
    }
    if (ps === 'sitz') {
      rute(-.16, .06, 0);
      P.push(e(-.06, .2, .16, .18, g, F_({ sh: .2, pat: fed, grp: 'k' })), e(-.1, .12, .12, .1, g, F_({ sh: .25, grp: 'k', dz: .02 })), e(.08, .3, .09, .16, W || gh, F_({ grp: 'k' })));
      P.push(l(.1, .2, .12, .02, .035, gd), l(.16, .2, .18, .02, .036, g, fell), e(.2, .02, .04, .022, W || g), e(-.04, .03, .1, .03, gd));
      P.push(l(.06, .38, .1, .52, .085, g, F_({ grp: 'k' }))); if (W) P.push(e(.08, .44, .07, .07, W)); halsband(.06, .38, .1, .52, .8, .085); kopf(.15, .59, .04 * sw(fr, 16));
      return { p: P, rand: .45, nrm: 1 };
    }
    if (ps === 'schwimm') {
      const k = sw(fr, 8);
      P.push(l(-.32, .0, -.6, .02, .04, gd), e(0, -.01, .34, .1, g, F_({ grp: 'k' })), l(.24, .02, .34, .19, .085, g, F_({ grp: 'k' }))); kopf(.4, .24, -.15);
      if (v.stock) P.push(l(.36, .17, .7, .2, .018, '#8a6a46', { ol: 0 }));
      P.push(l(.22, -.06, .34 + .06 * k, -.12, .03, gd));
      return { p: P, rand: .45, nrm: 1 };
    }
    const by = .45, f = ps === 'geh' ? sw(fr, 8) : 0, am = .09, ext = Math.sin(ph);
    const y0 = lauf ? by + .015 + .03 * Math.max(0, -ext) : by;
    const wag = (ps === 'steh' || ps === 'geh') ? .06 * sw(fr, 4) : lauf ? .03 + .03 * ext : 0;
    // Trab: diagonale Paare, der vorschwingende Fuss hebt sich
    let gi = 0;
    const vlauf = (x, sx, c, cw, hb) => { const LG = F_({ grp: 'l' + gi++ }), fy = .04 + (hb || 0); P.push(l(x, y0 - .08, x + sx, fy, .036, c, LG)); P.push(e(x + sx + .02, fy - .015, .042, .026, cw || c, { sh: 0 })); if (cw) P.push(l(x + sx * .6, .17 + (hb || 0) * .5, x + sx, fy, .034, cw, LG)); };
    const hlauf = (x, sx, c, cw, hb) => { const LG = F_({ grp: 'l' + gi++ }), fy = .04 + (hb || 0); P.push(l(x, y0 - .07, x - .07 + sx * .6, .17 + (hb || 0) * .6, .044, c, LG), l(x - .07 + sx * .6, .17 + (hb || 0) * .6, x - .03 + sx, fy, .032, c, LG)); P.push(e(x - .01 + sx, fy - .015, .04, .025, cw || c, { sh: 0 })); };
    // Galopp: Vorderlaeufe und Hinterlaeufe paarweise, leicht versetzt; gestreckte und gesammelte Phase, Pfote klappt beim Vorschwingen ein
    const gv = (xs, a, hb, c, cw) => { const LG = F_({ grp: 'l' + gi++ }), ys = y0 - .08, k = [xs + Math.sin(a) * .19, ys - Math.cos(a) * .19], b = a - hb * 9, pw = [k[0] + Math.sin(b) * .2, Math.max(.035, k[1] - Math.cos(b) * .2)];
      P.push(l(xs, ys, k[0], k[1], .04, c, LG), l(k[0], k[1], pw[0], pw[1], .033, cw || c, LG), e(pw[0] + .02, pw[1] - .012, .04, .025, cw || c, { sh: 0 })); };
    const gh_ = (xs, a, hb, c, cw) => { const LG = F_({ grp: 'l' + gi++ }), ys = y0 - .07, k = [xs + Math.sin(a + .5) * .2, ys - Math.cos(a + .5) * .2], b = a - .55 + hb * 6, pw = [k[0] + Math.sin(b) * .25, Math.max(.035, k[1] - Math.cos(b) * .25)];
      P.push(l(xs, ys, k[0], k[1], .05, c, LG), l(k[0], k[1], pw[0], pw[1], .032, cw || c, LG), e(pw[0] + .01, pw[1] - .012, .04, .025, cw || c, { sh: 0 })); };
    const wF = W ? dunkel(R0.w, .8) : null, hbG = q => ps === 'geh' ? .055 * Math.max(0, q) : 0;
    // ferne Seite (dunkler)
    if (ps === 'sprung') { P.push(l(.22, y0 - .06, .48, y0 - .2, .034, gd), l(-.24, y0 - .05, -.5, y0 - .14, .036, gd)); }
    else if (lauf) { gv(.18, .75 * Math.sin(ph - .55), .11 * Math.max(0, Math.cos(ph - .55)), gd, wF); gh_(-.2, -.62 * Math.sin(ph - .45), .1 * Math.max(0, -Math.cos(ph - .45)), gd, wF); }
    else { vlauf(.18, -am * f, gd, wF, hbG(-cph)); hlauf(-.2, am * f, gd, wF, hbG(cph)); }
    if (ps === 'schuettel') {
      const q = sw(fr, 4);
      for (const s0 of [-1, 1]) P.push(e(.05 * q * s0, y0 + .02, .4, .17, s0 < 0 ? gd : g, F_({ sh: .1, grp: 'k' })));
      rute(-.32, y0 + .04, .08 * q); P.push(l(.26, y0 + .05, .38, y0 + .2, .09, g, F_({ grp: 'k' }))); halsband(.26, y0 + .05, .38, y0 + .2, .78, .09); kopf(.43 + .03 * q, y0 + .24, .5 * q);
      return { p: P, rand: .45, nrm: 1 };
    }
    rute(-.32, y0 + .05, wag);
    P.push(e(-.03, y0 + .01, .31, .125, g, F_({ sh: .22, pat: fed, grp: 'k' })), e(-.22, y0 + .02, .13, .14, g, F_({ sh: .22, pat: fed, grp: 'k' })), e(.19, y0 - .03, .15, .155, g, F_({ sh: .2, grp: 'k' })));
    P.push(e(-.05, y0 + .085, .25, .045, dunkel(g, .88), { sh: 0, flach: 1, pat: fed }));            // dunklerer Ruecken (Sattel)
    if (R0.fed) P.push(e(-.04, y0 - .115, .19, .035, W ? g : gh, { sh: 0, pat: fed }));          // befederter Bauch
    P.push(e(.28, y0 - .04, .075, .12, W || gh, F_({ sh: .1, grp: 'k', dz: .01 })));                                     // helle Brust
    if (ps === 'sprung') { P.push(l(.2, y0 - .06, .46, y0 - .24, .034, g), l(-.28, y0 - .05, -.54, y0 - .1, .036, g)); }
    else {
      P.push(e(-.21, y0 - .05, .1, .12, g, F_({ sh: .25, grp: 'k', dz: .035 })));                                          // Keule
      if (lauf) { gh_(-.22, -.62 * Math.sin(ph), .1 * Math.max(0, -cph), g, W); gv(.24, .75 * Math.sin(ph), .11 * Math.max(0, cph), g, W); }
      else { hlauf(-.22, -am * f, g, W, hbG(-cph)); vlauf(.24, am * f, g, W, hbG(cph)); }
      if (R0.fed && !n && !W && !lauf) P.push(l(.21, y0 - .1, .22 + am * f * .7, .14, .018, gh, { sh: 0 }));     // Befederung am Vorderlauf
    }
    const tief = ps === 'trink' || ps === 'schnupper';
    const hx = tief ? .52 : lauf ? .47 : .43, hy = ps === 'trink' ? .1 + .015 * (fr % 2) : ps === 'schnupper' ? .14 + .02 * sw(fr, 4) : lauf ? y0 + .19 + .025 * cph : y0 + .25 + (ps === 'geh' ? .012 * Math.cos(ph * 2) : 0);
    P.push(l(.22, y0 + .05, hx - .07, hy - .03, .088, g, F_({ sh: .15, grp: 'k' })));
    if (W) P.push(e((.24 + hx) / 2 - .02, (y0 + hy) / 2, .075, .085, W));                              // weisser Kragen
    halsband(.22, y0 + .05, hx - .07, hy - .03, .74, .088);
    kopf(hx, hy, lauf ? -.7 - .25 * ext : ps === 'geh' ? -.08 * Math.abs(Math.sin(ph)) : tief ? .2 : 0);
    return { p: P, rot: v.rot || 0, rand: .45, nrm: 1 };
  };
  /* Treibstamm: gebleichter, verankerter Stamm (3.2 m), links der Wurzelteller mit abgebrochenen Wurzeln, rechts ein gesplittertes
     Ende. Silbernes Holz mit Laengsrissen und Aesten, Rindenreste und nasse, veralgte Zone an der Wasserlinie, Moospolster und
     ein Seggenbuschen am rechten Ende (v.herbst: strohfarben). Oberkante r(x) = .155 - .01875 x (Schildkroeten sitzen darauf) */
  B.treibstamm = (fr, v) => {
    const P = [], r = x => .155 - .01875 * x, hb = !!(v && v.herbst);
    const holz = (x, y, px) => {
      const rr = r(Math.max(-1.6, Math.min(1.6, x))), q = y / rr, s = Math.floor(x / .22);
      const ri = q * 7 + .35 * Math.sin(x * 2.3 + s) + .2 * Math.sin(x * 7.1);                       // Fasern laufen laengs, leicht gewellt
      const fi = ri - Math.floor(ri);
      if (y < -.01) return h2(Math.floor(x / (px * 2)), Math.floor(y / (px * 2)) + 40) > .7 ? '#3e4430' : '#454634';   // unter Wasser: Algenfilm
      if (y < .035) return h2(Math.floor(x / (px * 2)), 9) > .6 ? '#4e4a3a' : '#5a5242';                    // nasse Zone
      // Aeste: dunkle Augen mit hellem Hof
      const kc = Math.floor(x / .5), kx = kc * .5 + .12 + .26 * h2(kc, 31), ky = rr * (.2 + .5 * h2(kc, 32)), kd = Math.hypot((x - kx) / .036, (y - ky) / .028);
      if (h2(kc, 33) > .35 && kd < 1) return kd < .55 ? '#3c3228' : '#6a5e4e';
      if (fi < .07 && h2(Math.floor(x / .3), Math.floor(ri)) > .45) return '#4a4036';                       // Laengsriss
      if (q > .45 && h2(Math.floor(x / .16), Math.floor(q * 4) + 5) > .78 + .1 * Math.sin(x)) return h2(Math.floor(x / (px * 2)), Math.floor(y / (px * 2))) > .4 ? '#5e6e36' : '#4e5e2e';   // Moos
      if (q < .5 && h2(Math.floor(x / .4), 12) > .72 && fi > .2) return '#56483a';                          // Rindenreste unten
      const t = h2(Math.floor(ri), Math.floor(x / .35) + 3);
      return t > .66 ? '#b2aa9a' : t > .3 ? '#a19887' : '#8e8576';
    };
    // Wurzelteller links: abgebrochene Wurzeln strahlen aus, hinten die fernen
    const wz = '#6e6354', wd = '#564a3c';
    P.push(l(-1.6, .1, -1.78, .4, .03, wd, { sh: .2 }), l(-1.62, -.02, -1.86, .05, .028, wd, { sh: .2 }));
    P.push(e(-1.58, .02, .085, .25, wd, { sh: .3, grp: 'w', pat: (x, y, px) => (h2(Math.floor(Math.atan2(y - .02, x + 1.58) * 7), 3) > .7 ? '#3e352a' : null) }));
    // Stamm: verjuengt, rechts gesplittert
    const top = [-1.5, -1, -.5, 0, .5, 1, 1.45].map(x => [x, r(x)]), bot = [1.45, 1, .5, 0, -.5, -1, -1.5].map(x => [x, -r(x) * .9]);
    P.push(p([...top, [1.52, .1], [1.6, .075], [1.54, .045], [1.64, .02], [1.55, -.015], [1.6, -.05], ...bot, [-1.58, -.12], [-1.62, .02], [-1.58, .17]], '#a19887',
      { grp: 'k', sh: .3, bev: .15, rund: .75, gl: .12, pat: holz }));
    P.push(l(-1.48, .03, 1.5, .022, .01, '#433c30', { flach: 1, gl: .7 }));                                   // nasser Glanz an der Wasserlinie
    // Wurzeln vorn
    P.push(l(-1.6, .12, -1.86, .3, .032, wz, { sh: .2, grp: 'w' }), l(-1.62, .2, -1.7, .44, .026, wz, { sh: .2, grp: 'w' }), l(-1.6, .02, -1.92, .14, .03, wz, { sh: .2, grp: 'w' }));
    P.push(l(-1.86, .3, -1.96, .34, .014, wz, { sh: .1 }), l(-1.7, .44, -1.66, .52, .012, wz, { sh: .1 }));
    // Aststuempfe mit hellen Bruchkanten
    const ast = (x0, x1, y1, rr) => { const y0 = r(x0) - .02; P.push(l(x0, y0, x1, y1, rr, '#8a8070', { sh: .25, gl: .1 }), e(x1, y1 + rr * .3, rr * .9, rr * .55, '#c4bcaa', { sh: 0 })); };
    ast(.62, .78, .34, .034); ast(-.42, -.5, .28, .027); ast(1.08, 1.2, .24, .022);
    // Seggenbuschen am rechten Ende, ein paar Halme ueberhaengend
    const gr = hb ? ['#a08a52', '#8a7444', '#b49c62'] : ['#5a7a3a', '#6e8c44', '#48682e'], x0 = 1.28, y0 = r(1.28) - .01;
    [[-.16, .26], [-.08, .34], [-.02, .4], [.05, .36], [.12, .3], [.2, .2], [-.24, .14], [.26, .1]].forEach(([dx, hh], i) => {
      const k = i % 3, m = [x0 + dx * .45, y0 + hh * .6];
      P.push(l(x0 + dx * .1, y0, m[0], m[1], .011, gr[k], { sh: 0, flach: 1 }), l(m[0], m[1], x0 + dx, y0 + hh - Math.abs(dx) * .25, .008, gr[k], { sh: 0, flach: 1 }));
    });
    return { p: P, rand: .4, nrm: 1 };
  };
  /* Pazifische Sumpfschildkroete (Western Pond Turtle): v.pose 'sonne' (auf dem Stamm, Hals gestreckt, Beine gespreizt),
     'schwimm' (unter Wasser, rudert; v.rot), 'ruht' (am Grund, eingezogen) */
  B.schildkroete = (fr, v) => {
    const pz = '#3a3826', ht = '#4c4a36', ge = '#c8b850', P = [];
    const fleck = (x, y) => (h2(Math.floor(x * 140), Math.floor(y * 140)) > .88 ? '#7a7a46' : null);
    if (v.pose === 'schwimm' || v.pose === 'ruht') {
      const k = v.pose === 'ruht' ? 0 : sw(fr, 8);
      P.push(l(-.05, -.01, -.11, -.03 - .025 * k, .018, ht), l(.05, -.01, .11, -.025 + .025 * k, .018, ht));
      P.push(e(0, 0, .1, .038, pz, { sh: .35, pat: fleck }), e(0, -.028, .085, .012, '#9a8a48'));
      if (v.pose === 'schwimm') P.push(l(.09, 0, .13, .004, .016, ht), e(.145, .006, .024, .015, ht, { pat: (x, y) => (Math.abs(y - .008) < .003 ? ge : null) }));
      else P.push(e(.1, -.004, .014, .011, ht));
      P.push(l(-.09, -.004, -.13, -.012, .007, ht));
      return { p: P, rot: v.rot || 0 };
    }
    const kh = .012 * sw(fr, 40);
    P.push(l(-.06, .012, -.11, .002, .016, ht), l(.05, .012, .1, .002, .016, ht));
    P.push(e(0, .042, .1, .046, pz, { sh: .45, pat: fleck }), e(0, .01, .1, .012, '#8a7a40'));
    P.push(l(.08, .03, .14, .062 + kh, .018, ht), e(.158, .068 + kh, .026, .017, ht, { pat: (x, y) => (Math.abs(y - .068 - kh) < .004 ? ge : null) }));
    P.push(l(-.09, .02, -.13, .012, .007, ht));
    return { p: P };
  };
  /* Stockente schwimmend (Wasserlinie y 0): Erpel mit schillernd gruenem Kopf, weissem Halsring, kastanienbrauner Brust, fein
     gewellten grauen Flanken, schwarzem Heck mit Erpellocke; v.w = Ente, braun geschuppt mit Augenstreif und orangem Schnabel mit
     dunklem Sattel. Beide mit blauem, weiss gesaeumtem Spiegel. fr 0..11 wippt; v.gruendel kippt (Hinterteil hoch) */
  B.stockente = (fr, v) => {
    const b = .01 * sw(fr, 12), P = [], w = !!v.w, kn = sw(fr + 3, 12) * .012;
    const K = o => Object.assign({ grp: 'k', gl: .12 }, o);
    const wellen = (x, y, px) => (Math.floor(y / px + Math.floor(x / (px * 3)) * .5) % 2 ? '#aeaca6' : null);                    // Flanken des Erpels
    const schuppe = (x, y, px) => { const h = h2(Math.floor(x / (px * 1.6)), Math.floor(y / (px * 1.3))); return h > .7 ? '#5e432c' : h < .12 ? '#b8986e' : null; };
    const cK = w ? '#8c6c4a' : '#bcbab4', cB = w ? '#8a6a48' : '#6e3424';
    // Heck: Erpel schwarz mit weissen Schwanzfedern und Locke, Ente braun
    if (!w) P.push(p([[-.15, .05 + b], [-.27, .1 + b], [-.25, .05 + b], [-.16, .02 + b]], '#f0eee8', { sh: .1, bev: .02 }), e(-.17, .07 + b, .065, .05, '#18181a', K({ gl: .4 })),
      l(-.17, .115 + b, -.15, .145 + b, .01, '#18181a', { sh: 0 }), e(-.135, .145 + b, .013, .013, '#18181a', { sh: 0 }));
    else P.push(p([[-.15, .05 + b], [-.28, .1 + b], [-.26, .05 + b], [-.16, .02 + b]], '#7a5c40', K({ pat: schuppe, bev: .02 })));
    // Rumpf und Brust
    P.push(e(-.01, .055 + b, .2, .072, cK, K({ sh: .18, pat: w ? schuppe : wellen })), e(.12, .07 + b, .085, .07, cB, K({ sh: .15, pat: w ? schuppe : null, gl: w ? .12 : .25 })));
    // gefalteter Fluegel mit Spiegel (blau, weiss gesaeumt) und dunklen Schirmfedern
    P.push(e(-.05, .088 + b, .13, .038, w ? '#6e5236' : '#8e8a82', { grp: 'f', sh: .15, dz: .01, gl: .15, pat: w ? schuppe : null }));
    P.push(l(-.12, .086 + b, -.06, .085 + b, .016, '#f4f4f0', { sh: 0, flach: 1 }), l(-.116, .086 + b, -.064, .085 + b, .01, '#2c48b0', { sh: 0, gl: .9 }));
    P.push(l(-.17, .1 + b, -.07, .108 + b, .012, w ? '#4a3624' : '#3a3632', { sh: 0, flach: 1 }));
    // Hals, Kopf, Schnabel
    const hx = .165 + kn, hy = .175 + b;
    P.push(l(.12, .1 + b, hx - .01, hy - .03, .032, w ? '#9c7c58' : '#1a5236', { grp: 'h', sh: .1, gl: w ? .1 : .9 }));
    if (!w) P.push(l(.128, .118 + b, .146, .113 + b, .012, '#f4f4f0', { sh: 0, flach: 1 }));                                       // Halsring
    P.push(e(hx, hy, .056, .05, w ? '#a2825e' : '#1a5838', { grp: 'h', sh: .2, gl: w ? .1 : .8, pat: w ? (x, y, px) => (y > hy + .02 ? '#5a4028' : null) : null }));
    if (w) P.push(l(hx - .045, hy + .003, hx + .05, hy + .006, .007, '#4a3220', { sh: 0, flach: 1 }));                           // Augenstreif
    const sb = w ? '#c8802e' : '#e0c63c';
    P.push(p([[hx + .04, hy + .005], [hx + .115, hy - .012], [hx + .12, hy - .025], [hx + .04, hy - .02]], sb, { sh: .1, bev: .01, gl: .3 }));
    if (w) P.push(l(hx + .06, hy - .005, hx + .09, hy - .012, .007, '#3a2a1a', { sh: 0, flach: 1 }));                            // Sattel
    P.push(e(hx + .018, hy + .008, .009, .009, '#0c0a08', { sh: 0, gl: 1 }));
    return { p: P, rot: v.gruendel ? -1.25 : 0, rand: .4, nrm: 1 };
  };
  /* Singschwan (Tundra Swan): weiss, schwarzer Schnabel (der gelbe Zuegelfleck ist zu klein fuer das Bild); v.jung = graubraunes Junges mit rosa Schnabel.
     v.pose: 'schwimm' (Hals senkrecht), 'gruendel' (Kopf unter Wasser, Hinterteil hoch), 'flatter' (richtet sich auf und
     schlaegt mit den Fluegeln), 'flug' (Hals lang gestreckt), 'lauf' (Anlauf/Landung: Fuesse im Wasser) */
  B.schwan = (fr, v) => {
    const w = v.jung ? '#bab0a4' : '#f6f6f2', w2 = v.jung ? '#a2988c' : '#e2e2dc', sn = v.jung ? '#c4948a' : '#1c1c1c', P = [];
    const G = (g, o) => Object.assign({ grp: g, gl: .15 }, o);
    // Federsaeume auf den Fluegeldecken: feine Bogenreihen, kaum dunkler
    const saum = (x, y, px) => { const ww = px * 4, hh = px * 3, j = Math.floor(y / hh), u = x / ww + (j & 1) * .5, fu = u - Math.floor(u) - .5, fv = y / hh - j;
      return fv < .18 + 1.2 * fu * fu ? (v.jung ? '#968c80' : '#d2d2cc') : null; };
    // Kopf: gewoelbte Stirn, Schnabel lang und flach (schwarz, beim Jungen rosa), dunkles Auge im Zuegel
    const kopf = (x, y, dx, dy) => {
      const R = ([a, b]) => [x + a * dx - b * dy, y + a * dy + b * dx];
      P.push(e(x, y, .08, .056, w, G('h', { sh: .15 })), e(...R([.03, .02]), .055, .04, w, G('h', { sh: .1, dz: .005 })));
      P.push(p([R([.04, .03]), R([.2, -.01]), R([.215, -.03]), R([.2, -.045]), R([.05, -.04])], sn, { sh: .1, bev: .015, gl: v.jung ? .2 : .5 }));
      if (!v.jung) P.push(e(...R([.04, .0]), .012, .01, '#d8b830', { sh: 0, flach: 1 }));
      P.push(e(...R([.025, .012]), .009, .009, '#0a0a0a', { sh: 0, gl: 1 }));
    };
    const pose = v.pose || 'schwimm';
    if (pose === 'gruendel') {
      const b = .02 * sw(fr, 12);
      // kopfueber: Hinterteil steil hoch, Schwanz als Spitze, Fluegel hochgewoelbt, Paddelfuss strampelt hinten
      const fu = sw(fr, 6);
      P.push(l(-.4, .35 + b, -.5 + .05 * fu, .46 + b, .02, '#1a1a1a', { sh: 0 }), e(-.52 + .05 * fu, .48 + b, .05, .025, '#1a1a1a', { sh: 0 }));
      P.push(l(-.34, .2 + b, .2, -.1 + b, .17, w, G('k', { sh: .25 })), p([[-.38, .3 + b], [-.58, .6 + b], [-.46, .58 + b], [-.28, .38 + b]], w, G('k', { sh: .1, bev: .05 })));
      P.push(p([[-.4, .36 + b], [-.1, .2 + b], [.12, .02 + b], [-.02, .0 + b], [-.32, .2 + b]], w2, G('f', { sh: .15, bev: .06, dz: .015, pat: saum })));
      return { p: P, nrm: 1, rand: .35 };
    }
    if (pose === 'schwimm' || pose === 'flatter') {
      const b = .012 * sw(fr, 12), auf = pose === 'flatter';
      if (auf) {
        const f = sw(fr, 6);
        // richtet sich auf, Brust aus dem Wasser, beide Fluegel schlagen; Handschwingen gefingert
        const fl = (dx, k, cc, g) => P.push(p([[-.1 + dx, .34], [-.7 - .15 * f + dx, .78 + .3 * f], [-.66 - .15 * f + dx, .9 + .33 * f], [-.55 - .1 * f + dx, .96 + .34 * f], [-.4 + dx, 1.06 + .37 * f * k], [-.1 + dx, .86 + .2 * f], [.1 + dx, .5]], cc, G(g, { sh: .2, bev: .1, rund: .6, pat: saum })));
        fl(-.05, 1, w2, 'f0');
        P.push(l(-.3, .1, .2, .36, .2, w, G('k', { sh: .25 })), e(.3, .38, .14, .14, w, G('k', { sh: .2, dz: -.01 })));
        P.push(l(.36, .4, .44, .98, .05, w, G('k', { sh: .12 }))); kopf(.48, 1.0, .93, -.36);
        fl(.1, 1.1, w, 'f1');
        return { p: P, nrm: 1, rand: .35 };
      }
      // schwimmend: flacher langer Rumpf, Schultern und Fluegeldecken leicht gewoelbt, Schwanz aufgestellt, Hals gerade
      P.push(p([[-.48, .17 + b], [-.66, .28 + b], [-.6, .3 + b], [-.4, .24 + b]], w, G('k', { sh: .1, bev: .04 })));
      P.push(e(-.03, .11 + b, .55, .15, w, G('k', { sh: .28 })), e(.3, .15 + b, .17, .155, w, G('k', { sh: .25, dz: -.01 })));
      // die gefalteten Fluegel bilden die Oberlinie: hinten zum "Buckel" aufgestellt, vorn in die Schulter auslaufend
      P.push(p([[-.58, .2 + b], [-.44, .31 + b], [-.18, .37 + b], [.08, .34 + b], [.25, .26 + b], [.22, .19 + b], [-.08, .14 + b], [-.42, .13 + b]], w2, G('f', { sh: .15, bev: .1, rund: .55, dz: .015, pat: saum })));
      P.push(l(.36, .26 + b, .42, .5 + b, .06, w, G('k', { sh: .12 })), l(.42, .5 + b, .45, .73 + b, .048, w, G('k', { sh: .12 })));
      kopf(.49, .76 + b, .96, -.28);
      return { p: P, nrm: 1, rand: .35 };
    }
    const f = sw(fr, 10);                                       // Flug und Anlauf: Seitenansicht, Hals nach vorn
    const flg = (k, cc, g) => P.push(p([[.3, .03], [.16, .03 + .55 * f * k], [.02, .05 + 1.1 * f * k], [-.05, .04 + 1.06 * f * k], [-.08, .05 + 1.02 * f * k], [-.14, .04 + .94 * f * k], [-.17, .04 + .86 * f * k],
      [-.22, .03 + .55 * f * k], [-.3, .03 + .2 * f * k], [-.32, .03]], cc, G(g, { sh: .2, bev: .1, rund: .55 })));          // Arm breit, Hand spitz mit Fingern
    flg(.88, w2, 'f0');                                                                                                         // ferner Fluegel
    P.push(l(-.42, 0, .36, .01, .14, w, G('k', { sh: .3 })), l(.42, .04, .98, .09, .045, w, G('k', { sh: .12 })), l(-.48, -.04, -.74, pose === 'lauf' ? -.3 : -.07, .02, '#1a1a1a', { sh: 0 }));
    kopf(1.04, .1, 1, -.08);
    flg(1, w, 'f1');                                                                                                            // naher Fluegel
    return { p: P, rot: pose === 'lauf' ? .2 : 0, nrm: 1, rand: .35 };
  };
  /* Weisskopfseeadler: wie der Fischadler, dunkel mit weissem Kopf und Schwanz; v.pose 'sitz' auf dem Ast */
  B.seeadler = (fr, v) => {
    const f = sw(fr, 8), P = [], br = '#3a2a1e';
    if (v.pose === 'sitz') {
      P.push(p([[-.05, .12], [-.14, -.12], [.02, -.12], [.06, .1]], '#f0eee8'), e(0, .33, .15, .26, br), e(-.04, .32, .1, .22, '#2e2218'), e(.05, .66, .085, .085, '#f2f0ea'), p([[.12, .68], [.2, .64], [.12, .6]], '#e0b020'), l(.0, .06, .02, -.02, .02, '#d8b030'), l(.06, .06, .08, -.02, .02, '#d8b030'));
      return { p: P };
    }
    if (v.pose === 'frisst') {          // steht aufrecht auf der Beute: fr 0/1 reisst, fr 2 schaut auf; v.droh = Fluegel hoch gegen die Raben
      const auf = fr === 2 || v.droh, gb = '#d8b030', ws = '#f2f0ea';
      if (v.beute) P.push(e(.17, .025, .17, .03, '#8a9aa0'), e(.12, .035, .06, .022, '#9a3e34'));
      if (v.droh) P.push(p([[-.08, .58], [-.58, .98], [-.72, .7], [-.2, .42]], '#2a1e14'));
      P.push(p([[-.14, .24], [-.36, .04], [-.22, .02], [-.04, .2]], ws));                                   // Schwanz
      P.push(l(-.02, .2, -.04, .01, .03, gb), l(.07, .2, .1, .02, .03, gb), l(.1, .02, .18, .01, .014, '#2a2018'));
      P.push(p([[-.14, .18], [-.2, .4], [-.1, .63], [.06, .67], [.17, .52], [.17, .3], [.06, .16]], br));     // Rumpf
      P.push(p([[-.19, .3], [-.17, .58], [-.03, .63], [.02, .36], [-.1, .2]], '#2a1e14'));                  // Fluegel angelegt
      if (v.droh) P.push(p([[.04, .6], [.36, 1.0], [.54, .78], [.14, .48]], br));
      if (auf) P.push(l(.06, .6, .1, .7, .075, ws), e(.11, .75, .095, .085, ws), p([[.19, .77], [.29, .72], [.19, .68]], '#e0b020'), e(.14, .78, .013, .013, '#101010', { sh: 0 }));
      else { const k = fr === 1 ? .03 : 0;
        P.push(l(.1, .56, .22, .3 + k, .07, ws), e(.25, .25 + k, .085, .075, ws), p([[.28, .22 + k], [.32, .11 + k], [.22, .19 + k]], '#e0b020'), e(.28, .29 + k, .012, .012, '#101010', { sh: 0 })); }
      return { p: P };
    }
    if (v.pose === 'stoss') { P.push(e(0, 0, .11, .34, br), p([[-.09, .22], [-.75, .6], [-.6, .44], [-.09, .05]], br), p([[.09, .22], [.75, .6], [.6, .44], [.09, .05]], br), e(0, .38, .08, .08, '#f2f0ea'), p([[-.06, -.3], [.06, -.3], [0, -.48]], '#f0eee8')); return { p: P }; }
    const ty = .14 * f;
    P.push(p([[0, .02], [-.4, .1 + ty * .5], [-1.0, .03 + ty], [-.9, -.08 + ty * .8], [-.35, -.06], [0, -.05]], br));
    P.push(e(0, 0, .3, .08, br), e(.32, .02, .08, .07, '#f2f0ea'), p([[.38, .03], [.47, .0], [.38, -.01]], '#e0b020'));
    P.push(p([[-.28, .0], [-.5, .06], [-.5, -.06]], '#f0eee8'));
    if (v.fisch) P.push(e(.02, -.13, .16, .04, '#9aa8b0'));
    return { p: P };
  };
  /* Atemwolke bei Frost: fr 0..3 waechst */
  B.hauch = fr => ({ p: [e(0, 0, .06 + fr * .035, .045 + fr * .025, '#eef2f6', { dith: .3, sh: 0 })] });
  /* Kolkrabe: v.pose 'steh' (fr 0/1 Kopf), 'hupf', 'pick' (fr 0 Kopf unten), 'flieg' (fr 0..3, v.roll = Rueckenflug).
     Blauschwarz glaenzend, Keilschwanz, gefingerte Handschwingen, dicker Schnabel, zottige Kehle */
  B.rabe = (fr, v) => {
    const c = '#15151b', sn = '#202027', cF = '#0e0e12', P = [], G = o => Object.assign({ grp: 'k', gl: .3 }, o);
    if (v.pose === 'reste') return { p: [e(0, .012, .14, .02, '#7a3a30', { dith: .5 }), e(.08, .02, .05, .015, '#9aa4a8'), e(-.12, .01, .04, .01, '#5a2a24')] };
    if (v.pose === 'flieg') {
      const s = [.9, .35, -.45, .35][fr % 4];
      const fluegel = (k, cc, dx) => { const y = t => .02 + t * s * k;                                                          // Hand mit fuenf Fingern
        P.push(p([[.08 + dx, .02], [.03 + dx, y(.62)], [-.01 + dx, y(1.04)], [-.04 + dx, y(.94)], [-.06 + dx, y(1.02)], [-.09 + dx, y(.9)], [-.12 + dx, y(.96)], [-.15 + dx, y(.84)], [-.18 + dx, y(.86)],
          [-.2 + dx, y(.62)], [-.1 + dx, .02]], cc, { grp: 'w' + dx, gl: .25, sh: .12, bev: .07 })); };
      fluegel(.42, cF, -.03);                                                                                                     // ferner Fluegel
      P.push(p([[-.15, .02], [-.29, .06], [-.37, .005], [-.29, -.05], [-.15, -.02]], c, G({ sh: .1, bev: .03 })));                  // Keilschwanz
      P.push(e(0, 0, .19, .052, c, G({ sh: .18 })), e(.2, .022, .062, .048, c, G({ sh: .15 })), p([[.24, .04], [.35, .014], [.34, -.002], [.24, .002]], sn, { sh: .1, bev: .012, gl: .4 }));
      P.push(e(.215, .03, .008, .008, '#2a2a30', { sh: 0, gl: 1 }));
      fluegel(.5, c, 0);
      return { p: P, rot: v.roll ? Math.PI : 0, nrm: 1, rand: .4 };
    }
    const hb = v.pose === 'hupf' ? .07 : 0, unten = v.pose === 'pick' && fr === 0, kd = fr === 1 && v.pose === 'steh' ? .015 : 0;
    P.push(l(0, .11 + hb, -.01, hb, .013, '#26262c', { gl: .3 }), l(.05, .11 + hb, .07, hb + (hb ? .01 : 0), .013, '#26262c', { gl: .3 }));
    P.push(l(-.03, .004 + hb, .03, .004 + hb, .006, '#26262c', { sh: 0 }), l(.04, .004 + hb + (hb ? .01 : 0), .1, .004 + hb + (hb ? .01 : 0), .006, '#26262c', { sh: 0 }));   // Zehen
    P.push(p([[-.1, .215 + hb], [-.26, .18 + hb], [-.3, .145 + hb], [-.26, .11 + hb], [-.1, .135 + hb]], c, G({ sh: .1, bev: .04 })));
    P.push(e(0, .175 + hb, .15, .09, c, G({ sh: .2 })), e(-.035, .195 + hb, .125, .05, sn, { grp: 'f', sh: .15, dz: .01, gl: .35, bev: .03 }));
    P.push(l(-.14, .175 + hb, -.04, .165 + hb, .006, cF, { sh: 0, flach: 1 }));                                               // Schwingenkante
    if (unten) P.push(l(.1, .17, .16, .1, .042, c, G({ sh: .15 })), e(.17, .08, .056, .046, c, G({ sh: .15 })), p([[.2, .085], [.29, .02], [.27, .01], [.18, .05]], sn, { sh: .1, bev: .012, gl: .4 }));
    else {
      const y = .27 + hb + kd;
      P.push(p([[.07, y - .02], [.17, y - .03], [.16, y - .085], [.14, y - .065], [.125, y - .095], [.105, y - .07], [.085, y - .09], [.06, y - .06]], c, G({ sh: .1, bev: .025 })));   // zottige Kehle
      P.push(e(.13, y, .062, .054, c, G({ sh: .18 })), p([[.17, y + .022], [.3, y - .008], [.29, y - .026], [.17, y - .032]], sn, { sh: .1, bev: .012, gl: .4 }));
      P.push(l(.17, y + .012, .21, y + .008, .008, cF, { sh: 0, ol: 0 }), e(.15, y + .02, .009, .009, '#4a4a52', { sh: 0, gl: 1 }));
    }
    return { p: P, nrm: 1, rand: .4 };
  };
  /* Biber: nur Kopf und Ruecken schauen heraus; v.schlag = Abtauchen mit Kelle */
  B.biber = (fr, v) => {
    const c = '#4a3020', P = [];
    if (v.schlag) { P.push(e(0, .04, .26, .09, c), p([[-.22, .06], [-.5, .2], [-.58, .14], [-.3, .02]], '#2a221c')); return { p: P, rot: -.4 }; }
    const b = .008 * sw(fr, 8);
    P.push(e(-.08, .0 + b, .26, .035, c), e(.2, .045 + b, .1, .06, c), e(.29, .035 + b, .04, .035, '#3a261a'), e(.17, .1 + b, .018, .016, c), e(.23, .07 + b, .01, .01, '#0c0c0c', { sh: 0 }));
    return { p: P };
  };
  /* Signalkrebs (Pacifastacus leniusculus) am Grund, ~15 cm: olivbrauner Panzer mit Nackenfurche und Dorn, gegliederter Hinterleib,
     Schwanzfaecher, grosse Scheren mit rotem Innenrand und dem weissen Signalfleck am Gelenk, vier Laufbeinpaare im Wechsel,
     lange Fuehler; fr 0..5 laufen, bei fr 0 tasten die Scheren */
  B.krebs = (fr, v) => {
    const c = '#64583c', cd = '#4a4030', rt = '#9a3e2a', s = sw(fr, 6), ph = fr / 6 * 2 * Math.PI, P = [];
    // ferne Fuehler und ferne Schere
    P.push(l(.06, .036, .1, .07 + .006 * s, .0018, cd, { sh: 0 }), l(.1, .07 + .006 * s, .2, .062 + .01 * s, .0012, cd, { sh: 0 }));
    const schere = (dx, dy, cc, zu) => {
      const A = [.042 + dx, .02 + dy], K = [.07 + dx, .034 + dy], H = [.106 + dx, .04 + dy];
      P.push(l(A[0], A[1], K[0], K[1], .0085, cc, { grp: 'sc' + dx, sh: .2, gl: .4 }), l(K[0], K[1], H[0] - .012, H[1], .0095, cc, { grp: 'sc' + dx, sh: .2, gl: .4 }));
      P.push(e(H[0], H[1], .028, .0155, cc, { grp: 'sc' + dx, sh: .25, gl: .45, pat: (x, y, px) => (y < H[1] - .006 ? rt : h2(Math.floor(x / (px * 2)), Math.floor(y / (px * 2))) > .85 ? '#7a6c4a' : null) }));
      const o = .005 + .009 * zu;
      P.push(p([[H[0] + .018, H[1] + .009], [H[0] + .055, H[1] + .008 + o], [H[0] + .06, H[1] + .004 + o], [H[0] + .02, H[1] + .001]], cc, { sh: .15, gl: .45 }));
      P.push(p([[H[0] + .018, H[1] - .002], [H[0] + .052, H[1] - .004 - o * .3], [H[0] + .055, H[1] - .008 - o * .3], [H[0] + .014, H[1] - .012]], rt, { sh: .15, gl: .45 }));
      P.push(e(H[0] + .016, H[1] + .003, .0055, .005, '#e4eeea', { sh: 0, gl: .3 }));                       // Signalfleck
    };
    schere(-.008, .006, cd, fr === 0 ? 1 : 0);
    // Laufbeine: fern dunkler, Kreuzgang
    const bein = (x0, i, fern) => { const f = Math.sin(ph + i * 1.6 + (fern ? Math.PI : 0)), K = [x0 + .008 + .006 * f, .028 + (fern ? .006 : 0)], F = [x0 + .014 + .012 * f, -.002 + .004 * Math.max(0, Math.cos(ph + i * 1.6 + (fern ? Math.PI : 0)))];
      P.push(l(x0, .014, K[0], K[1], .0022, fern ? cd : c, { sh: .1 }), l(K[0], K[1], F[0], F[1], .0018, fern ? cd : c, { sh: .1 })); };
    for (let i = 0; i < 4; i++) bein(.02 - i * .016, i, 1);
    // Schwanzfaecher und Hinterleib (Segmente mit hellen Raendern)
    P.push(p([[-.084, .016], [-.112, .03], [-.12, .016], [-.114, -.002], [-.084, .006]], cd, { sh: .1, gl: .3, pat: (x, y) => (Math.floor(Math.atan2(y - .012, -.084 - x) * 12) & 1 ? '#5a4e36' : null) }));
    P.push(p([[-.025, .034], [-.05, .031], [-.072, .024], [-.088, .016], [-.088, .006], [-.07, .004], [-.045, .006], [-.025, .008]], c, { grp: 'h', sh: .25, bev: .012, rund: .7, gl: .45, pat: (x, y, px) => {
      const k = (-.025 - x) / .0135; return k - Math.floor(k) < Math.max(.14, px / .0135) ? '#8a7a54' : y < .01 ? '#7a6a48' : null; } }));
    // Kopfbrust: Panzer mit Nackenfurche, Dorn, Auge
    P.push(e(.01, .022, .046, .022, c, { grp: 'k', sh: .25, rund: .75, gl: .5, pat: (x, y, px) => {
      if (Math.abs(x - .008 - (y - .024) * .5) < Math.max(.0016, px * .5) && y > .016) return cd;            // Nackenfurche
      return h2(Math.floor(x / (px * 2)), Math.floor(y / (px * 2))) > .85 ? '#766848' : y < .012 ? '#7c6c4a' : null; } }));
    P.push(p([[.055, .03], [.075, .028], [.055, .022]], cd, { sh: .1, gl: .4 }));
    P.push(e(.053, .034, .004, .004, '#141210', { sh: 0, gl: 1 }));
    for (let i = 0; i < 4; i++) bein(.022 - i * .016, i, 0);
    // nahe Schere und Fuehler
    schere(0, 0, c, fr === 0 ? 1 : 0);
    P.push(l(.062, .032, .11, .06 - .006 * s, .002, cd, { sh: 0 }), l(.11, .06 - .006 * s, .22, .05 + .012 * Math.sin(ph + 1), .0013, cd, { sh: 0 }));
    P.push(l(.066, .03, .085, .036, .0015, cd, { sh: 0 }), l(.085, .036, .1, .03, .0012, cd, { sh: 0 }));
    return { p: P, rand: .3, nrm: 1 };
  };
  /* Rauhaeutiger Gelbbauchmolch (Taricha granulosa), ~18 cm: dunkelbraune koernige Haut, leuchtend oranger Bauch bis unter den
     Ruderschwanz, gelbes Auge. v.pose 'lauf' (Beine im Kreuzgang, Zehen) | 'schwimm' (Beine angelegt, Welle laeuft durch den
     Schwanz); v.rot kippt ihn beim Steigen */
  B.molch = (fr, v) => {
    const c = '#4a3626', o = '#ee7a1c', s = sw(fr, 8), sch = v.pose === 'schwimm', ph = fr / 8 * 2 * Math.PI, P = [];
    const korn = (x, y, px) => { const g = Math.max(px * 1.2, .0025), hh = h2(Math.floor(x / g), Math.floor(y / g) + 17); return hh > .72 ? '#5c4632' : hh < .12 ? '#2e2218' : null; };
    const mitte = x => (sch ? .008 : .003) * Math.sin(ph - (-.05 - x) * 40) * Math.min(1, (-.04 - x) / .05);   // Welle im Schwanz
    // Schwanz: seitlich flach, oben dunkel mit Saum, unten orange
    const ob = [], un = [];
    for (let i = 0; i <= 8; i++) { const x = -.045 - i / 8 * .105, hw = .0085 * (1 - i / 8) + .0012, m = .013 + mitte(x) - i / 8 * .003; ob.push([x, m + hw]); un.unshift([x, m - hw]); }
    P.push(p([...ob, ...un], c, { grp: 's', sh: .15, bev: .006, rund: .6, gl: .35, pat: (x, y, px) => {
      const m = .013 + mitte(x) - (-.045 - x) / .105 * .003; return y < m - .0028 ? o : korn(x, y, px); } }));
    // Beine: Oberarm/Schenkel, Unterarm, Hand mit vier Fingern
    const bein = (A, F, dunk) => {
      const cc = dunk ? '#3a2a1c' : c, K = [(A[0] + F[0]) / 2 + .004, Math.min(A[1], F[1]) + .006];
      P.push(l(A[0], A[1], K[0], K[1], .0032, cc, { sh: .15 }), l(K[0], K[1], F[0], F[1], .0026, cc, { sh: .15 }));
      for (const d of [-.006, -.002, .002, .006]) P.push(l(F[0], F[1], F[0] + d + .002, F[1] - .0025, .0011, dunk ? '#4a3420' : '#a86030', { sh: 0 }));
    };
    const schritt = (x0, off) => { const f = ((fr / 8 + off) % 1 + 1) % 1; return f < .55 ? [x0 + .012 - .024 * f / .55, -.008] : [x0 - .012 + .024 * (f - .55) / .45, -.008 + .006 * Math.sin(Math.PI * (f - .55) / .45)]; };
    if (sch) { bein([.03, .008], [.008, .004], 1); bein([-.038, .008], [-.06, .006], 1); }
    else { bein([.03, .008], schritt(.034, .5), 1); bein([-.038, .008], schritt(-.034, 0), 1); }
    // Rumpf und Kopf: dunkle koernige Oberseite, oranger Bauch, orange Unterlippe
    const rumpfPat = (x, y, px) => (y < .0055 + .0015 * Math.sin(x * 120) ? o : korn(x, y, px));
    P.push(l(-.05, .012, .042, .014, .0125, c, { grp: 'k', sh: .25, rund: .75, gl: .35, pat: rumpfPat }));
    P.push(e(.064, .0145, .021, .0115, c, { grp: 'k', sh: .25, rund: .75, gl: .35, pat: (x, y, px) => (y < .008 ? o : korn(x, y, px)) }));
    P.push(e(.069, .0205, .0048, .0042, '#d8b23a', { sh: 0, gl: .9 }), e(.0695, .0205, .0026, .0026, '#0c0a08', { sh: 0, gl: 1 }));
    P.push(l(.084, .0118, .07, .0105, .0012, '#2a1c12', { sh: 0, ol: 0 }));
    if (sch) { bein([.03, .009], [.006, .006], 0); bein([-.036, .009], [-.058, .008], 0); }
    else { bein([.032, .009], schritt(.03, 0), 0); bein([-.036, .009], schritt(-.038, .5), 0); }
    return { p: P, rot: v.rot || 0, rand: .3, nrm: 1 };
  };
  /* Grossschuppen-Sauger (Catostomus macrocheilus), ~45 cm: olivbraun, heller Bauch, Maul unten; weidet den Grund ab */
  B.sauger = (fr, v) => {
    const P = [];
    fischBau(P, fr * .8, { L: .22, H: .05, c: { ruecken: '#4c4634', seite: '#8a7a52', bauch: '#ddd2b0', flosse: '#6a5a40' }, gabel: .6, muster: 'sauger', maul: 'unten', rl: .8 });
    return { p: P, rot: v.rot || 0, nrm: 1, rand: .3 };
  };
  /* Sonnenbarsch (Lepomis gibbosus), ~14 cm: hochrueckig, olivgruener Ruecken mit Tuerkisschimmer, orange getupfte Flanken mit
     dunklen Querbinden, gelboranger Bauch, tuerkise Wellenlinien auf der Wange, schwarzer Kiemendeckellappen mit rotem Saum,
     stachlige Rueckenflosse geht in die weiche ueber, runde Schwanzflosse (6 Bilder Flossenschlag) */
  B.sonnenbarsch = (fr, v) => {
    const s = sw(fr, 6), P = [], ph = fr / 6 * 2 * Math.PI, bieg = x => x < -.015 ? .006 * s * ((-.015 - x) / .04) ** 1.5 : 0;
    const B_ = pts => pts.map(([x, y]) => [x, y + bieg(x)]);
    // Schwanzflosse: rund, leicht gekerbt, schlaegt mit
    const tw = .3 * Math.sin(ph - 1.2), ct = Math.cos(tw), st = Math.sin(tw), S0 = [-.052, bieg(-.052)];
    const Rt = ([a, b]) => [S0[0] - a * ct - b * st, S0[1] - a * st + b * ct];
    P.push(p([Rt([0, .011]), Rt([.016, .021]), Rt([.027, .019]), Rt([.024, .002]), Rt([.022, 0]), Rt([.024, -.002]), Rt([.027, -.019]), Rt([.016, -.021]), Rt([0, -.011])], '#7a7444',
      { sh: .05, bev: .006, gl: .2, pat: (x, y, px) => Math.floor(Math.atan2(y - S0[1], S0[0] - x) * 30) % 3 === 0 ? '#5e5a34' : null }));
    // ferne Bauchflosse, Afterflosse, weiche und stachlige Rueckenflosse
    P.push(p(B_([[.018, -.028], [.004, -.046 + .002 * s], [.0, -.042], [.008, -.028]]), '#a08a3c', { sh: .05, gl: .15 }));
    P.push(p(B_([[-.004, -.031], [-.022, -.042], [-.04, -.03], [-.048, -.013], [-.04, -.016]]), '#8a7c42', { sh: .05, bev: .006, gl: .15,
      pat: (x, y) => (h2(Math.floor(x * 400), Math.floor(y * 400)) > .8 ? '#5a5030' : null) }));
    P.push(p(B_([[-.006, .036], [-.018, .05], [-.034, .045], [-.047, .024], [-.05, .012], [-.04, .02]]), '#6e7444', { sh: .05, bev: .006, gl: .15,
      pat: (x, y) => (h2(Math.floor(x * 380), Math.floor(y * 380)) > .78 ? '#3e4228' : null) }));
    P.push(p([[.026, .031], [.022, .046], [.016, .04], [.01, .049], [.004, .043], [-.002, .05], [-.008, .04], [-.006, .035]], '#5e6a3e', { sh: .05, gl: .15 }));
    // Koerper
    // Koerper: ovale Scheibe und Schwanzstiel, eine Rundung
    const muster = (x, y, px) => {
      const yb = y, g = Math.max(px * 1.5, .004), hs = h2(Math.floor(x / g), Math.floor(yb / g));
      if (x > .029) {                                                                                     // Kopf: Wange mit Wellenlinien
        if (yb < -.013) return '#e8b048';
        for (const k of [-.006, .002]) if (Math.abs(Math.sin(x * 240) * .0035 - (yb - k)) < Math.max(.0022, px * .55)) return '#46c6c2';
        return yb > .016 ? '#4e6838' : '#b88a40';
      }
      let c = yb < -.014 + .004 * Math.sin(x * 90) ? (yb < -.024 ? '#f0c050' : '#eea438') : yb > .02 ? '#4a6436' : '#7c8a4a';
      if (yb > -.016 && hs > .74) c = '#e4882c';                                                           // orange Tupfen
      else if (yb > -.014 && hs < .07) c = '#5ab4aa';                                                     // tuerkise Schuppen
      if (yb > -.02 && x < .026 && (Math.floor((x + .006) / .012) & 1)) c = dunkel(c, .84);               // dunkle Querbinden
      return c; };
    P.push(e(.002, .002, .057, .036, '#7c8a4a', { grp: 'k', sh: .25, rund: .8, gl: .6, pat: muster }));
    // Kiemendeckel: Bogen, schwarzer Lappen mit rotem Saum
    P.push(l(.03, .016, .028, -.012, .0016, '#5a5a30', { sh: 0, flach: 1 }));
    P.push(e(.023, .007, .0075, .006, '#141412', { sh: .1, gl: .6 }), e(.0175, .007, .003, .0048, '#e0301c', { sh: 0, gl: .4 }));
    // Brustflosse (bernstein, schlaegt), nahe Bauchflosse, Auge, Maul
    const bs = .006 * Math.sin(ph * 2);
    P.push(p([[.028, -.004], [.008, .006 + bs], [-.004, -.002 + bs], [.004, -.012 + bs], [.026, -.01]], '#d2ac5a', { sh: 0, flach: 1, gl: .3,
      pat: (x, y) => Math.floor(Math.atan2(y + .007, .028 - x) * 40) % 3 === 0 ? '#b08a40' : null }));
    P.push(p(B_([[.022, -.028], [.01, -.047 - .002 * s], [.005, -.043], [.012, -.028]]), '#c4a248', { sh: .05, gl: .15 }));
    P.push(e(.045, .011, .0058, .0058, '#c86428', { sh: 0, gl: .8 }), e(.0458, .011, .0034, .0034, '#080808', { sh: 0, gl: 1 }));
    P.push(l(.059, .001, .053, -.001, .0014, '#3a2e1c', { sh: 0, ol: 0 }));
    return { p: P, rand: .3, nrm: 1 };
  };
  /* Zelt: steht nur, wenn Camper da sind; v.l = Licht innen 0..4 (Stoff leuchtet warm durch) */
  B.zelt = (fr, v) => {
    const w = v.w / 2, hz = v.hz, xc = .1 * w, wt = .28 * w, c = hx(v.c), li = v.l || 0;
    const glo = q => q.map((x, i) => Math.min(255, x * [1, .78, .5][i] * (.25 + .19 * li)));
    const hex = q => '#' + q.map(x => Math.max(0, Math.min(255, Math.round(x))).toString(16).padStart(2, '0')).join('');
    const hell = c.map(q => q * 1.13), dkl = c.map(q => q * .66);
    const stoff = li ? glo(c) : c, sH = hex(li ? glo(hell) : hell), sD = hex(li ? glo(dkl) : dkl), em = li ? 1 : 0, P = [];
    P.push(p([[-w - .08, -.02], [w + .1, -.02], [w + .1, .05], [-w - .08, .05]], '#3a3e44', { sh: 0 }));                       // Bodenplane
    if (v.dome) {
      // Kuppelzelt: Halbkuppel mit zwei Gestaengebogen, davor die Apsis mit runder Tuer
      const K = []; for (let i = 0; i <= 14; i++) { const a = i / 14 * Math.PI; K.push([Math.cos(a) * w, Math.pow(Math.sin(a), .8) * hz]); }
      P.push(p(K, stoff, { sh: .16, em, pat: (x, y) => { const q = y / hz, sx = w * .62 * Math.pow(Math.max(0, 1 - q), .75); if (Math.abs(Math.abs(x) - sx) < .035) return sD; if (y < .07) return sD; return x > w * .1 ? sH : null; } }));
      const A = []; for (let i = 0; i <= 10; i++) { const a = i / 10 * Math.PI; A.push([xc + Math.cos(a) * w * .52, Math.pow(Math.sin(a), .9) * hz * .66]); }
      P.push(p(A, li ? glo(dkl.map(q => q * 1.25)) : dkl.map(q => q * 1.2), { sh: .1, em }));
      const T = []; for (let i = 0; i <= 8; i++) { const a = i / 8 * Math.PI; T.push([xc + Math.cos(a) * w * .26, Math.pow(Math.sin(a), .9) * hz * .5]); }
      P.push(p(T, li ? '#ffc070' : (v.t || '#3e2418'), { sh: 0, em }));
      P.push(l(0, hz - .02, 0, hz + .06, .025, '#2a2a2a', { sh: 0 }));
    } else {
      // Firstzelt: Ueberzelt mit hellerer Seitenbahn, dunkler Saum, Firststange, aufgerollte Tuerplane, Abspannleinen
      P.push(p([[-w, 0], [w, 0], [0, hz]], stoff, { sh: .12, em, pat: (x, y) => (y < .07 ? sD : x < xc ? null : sH) }));
      P.push(p([[xc - wt, 0], [xc + wt, 0], [xc, hz * .72]], li ? '#ffb060' : (v.t || '#3e2418'), { sh: 0, em }));
      if (!li) { P.push(l(xc - wt + .02, .05, xc - .02, hz * .7, .045, sH, { sh: .1 })); P.push(e(xc - wt * .55, hz * .36, .04, .03, sD, { sh: 0 })); }
      else P.push(l(xc, .04, xc, hz * .68, .012, '#c07a30', { sh: 0, em: 1 }));
      P.push(l(0, hz - .02, 0, hz + .13, .022, '#2c2c2c', { sh: 0 }));
      for (const s of [-1, 1]) P.push(l(s * w * .3, hz * .72, s * (w + .55), 0, .01, '#d8d0b8', { sh: 0 }));
      if (!li) P.push(e(xc + wt + .12, .045, .06, .045, '#4a3424', { sh: .2 }), e(xc + wt + .26, .045, .06, .045, '#3a2a1e', { sh: .2 }));
    }
    return { p: P };
  };
  B.laterne = () => ({ p: [l(0, .05, 0, .12, .006, '#2a2a2a', { sh: 0 }), e(0, 0, .05, .065, '#ffd890', { em: 1 }), r(-.04, -.07, .04, -.05, '#2a2a2a')] });
})();
