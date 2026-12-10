'use strict';
/* Klarer See · 3D-Welt ueber dem Wasser
   Gelaende, Baeume, Huette, Steg und Lager sind echte Dreiecke, gebaut wie in der Kleinen Welt: Baeume aus vielen
   kleinen Nadel- und Blattkarten, die sich im Wind wiegen, Schatten aus einer Schattenkarte.
   Jedes Bild: Schattenkarte aus Sonnenrichtung -> die gebackenen G-Puffer (g0 Hauptbild, g1 Spiegelband) werden mit
   Tiefe in eigene Puffer kopiert -> die Netze werden hineingezeichnet. Alles danach (Licht, Wasser, Spiegel, Figuren)
   liest diese lebenden Puffer. Unter Wasser bleibt alles gebacken (Bruchstuecke unter h = 0 werden verworfen). */
(() => {
  const W3 = KS.W3 = { ready: false };
  const { clamp, mix, smooth } = KW;
  const R = KS.R, EH = R.C.EH;
  const ART = { PLAIN: 0, NADEL: 1, ZEDER: 2, LAUB: 3, GRAS: 4, FARN: 5, RINDE: 6, BLOCK: 7, SCHINDEL: 8, BRETT: 9, STEIN: 10, BODEN: 11, FENSTER: 12, LACK: 13, HIRN: 14, BLUME: 15, BUSCH: 16, SCHILF: 17, ASCHE: 18, KRAUT: 19,
    LADEN: 20, BLUMEN: 21, BIRNE: 22, STOFF: 23, FAECHER: 24, KUERBIS: 25, GITTER: 26, KRANZ: 27 };
  const TAU = Math.PI * 2;

  /* ---------- Orte (gleiche Zahlen nutzt leben.js) ---------- */
  const aL = Z => -1.62 + .86 * Math.exp(-(((Z - 58) / 19) ** 2));
  const aR = Z => 1.62 - .80 * Math.exp(-(((Z - 82) / 24) ** 2));
  const O = W3.orte = {
    huette: [81.4, 82.2], tisch: [-48.45, 51.3], feuer: [-46.2, 55.2], camper: [-68.3, 67], zelt1: [-49, 57], zelt2: [-58.6, 61],
    holzL: [-53.6, 54.4], stegX: [55, 67.2], stegZ: 79.05, stegH: .86, boot: [59.2, 77.35], kamin: [84.3, 6.2, 85.4]
  };
  /* Flaechen, die eben bleiben (kein Buckelrelief): [X, Z, Radius] */
  const FLACH = [[81.4, 84.7, 6.5], [-49.5, 55, 8], [-68.3, 67, 5], [-58.6, 61, 3], [66.5, 79.2, 3], [73.3, 81.4, 2.5]];
  const flach = (X, Z) => { let f = 0; for (const [x, z, r] of FLACH) { const d = Math.hypot(X - x, Z - z); f = Math.max(f, smooth(r + 2.5, r, d)); } return f; };
  /* Buckel und Mulden auf dem Land; an der Uferlinie 0, damit das Ufer bleibt, wo es ist */
  W3.relief = (X, Z, b) => {
    if (b <= 0) return 0;
    const inl = smooth(0, 1.1, b);
    let r = (KW.noise(X * .28, Z * .28, 501) - .5) * 1.0 + (KW.noise(X * .9, Z * .9, 502) - .5) * .32;
    r *= inl * (1 - flach(X, Z));
    return Math.max(r, -b * .5);
  };
  const PFADE = [
    [[-45.6, 48.6], [-49.5, 50.5], [-48.6, 52], [-49.3, 56], [-54, 60], [-62.7, 64], [-72, 68]],
    [[84.5, 79.5], [80, 79.6], [76, 80.4], [71, 79.8], [67.2, 79.3]]       // von den Verandastufen zum Steg
  ];
  const segAbst = (X, Z, a, b) => { const dx = b[0] - a[0], dz = b[1] - a[1], t = clamp(((X - a[0]) * dx + (Z - a[1]) * dz) / (dx * dx + dz * dz), 0, 1); return Math.hypot(X - a[0] - dx * t, Z - a[1] - dz * t); };
  const pfadAbst = (X, Z) => { let d = 99; for (const P of PFADE) for (let i = 0; i < P.length - 1; i++) d = Math.min(d, segAbst(X, Z, P[i], P[i + 1])); return d; };

  /* ---------- Netz (wie KW.Mesh, 32 Byte je Ecke) ----------
     pos f32x3 | Normale i8x3 + Wiegen u8 | Farbe u8x3 + Art u8 | uv f32x2 | slot, rnd, flags, kind u8 */
  class Mesh {
    constructor(cap) { this.cap = cap || 8192; this.n = 0; this.buf = new ArrayBuffer(this.cap * 32); this.views(); this.reset(); }
    views() { this.f = new Float32Array(this.buf); this.b = new Uint8Array(this.buf); this.sb = new Int8Array(this.buf); }
    reset() { this.tx = this.ty = this.tz = 0; this.c = 1; this.s = 0; this.sway = 0; this.kind = 0; this.fl = 0; return this; }
    at(x, y, z, rot) { this.tx = x; this.ty = y; this.tz = z; this.c = Math.cos(rot || 0); this.s = Math.sin(rot || 0); return this; }
    grow() { this.cap *= 2; const nb = new ArrayBuffer(this.cap * 32); new Uint8Array(nb).set(this.b); this.buf = nb; this.views(); }
    v(x, y, z, nx, ny, nz, col, art, u, w, slot, rnd, flags) {
      if (this.n >= this.cap) this.grow();
      const o = this.n++ * 8, q = o * 4, c = this.c, s = this.s, nl = Math.hypot(nx, ny, nz) || 1;
      this.f[o] = this.tx + x * c - z * s; this.f[o + 1] = this.ty + y; this.f[o + 2] = this.tz + x * s + z * c;
      this.sb[q + 12] = Math.round((nx * c - nz * s) / nl * 127); this.sb[q + 13] = Math.round(ny / nl * 127); this.sb[q + 14] = Math.round((nx * s + nz * c) / nl * 127); this.b[q + 15] = clamp(Math.round(this.sway), 0, 127);
      this.b[q + 16] = col[0]; this.b[q + 17] = col[1]; this.b[q + 18] = col[2]; this.b[q + 19] = art;
      this.f[o + 5] = u; this.f[o + 6] = w;
      this.b[q + 28] = slot || 0; this.b[q + 29] = rnd || 0; this.b[q + 30] = (flags || 0) | this.fl; this.b[q + 31] = this.kind;
    }
    quad(p, nrm, col, art, uv, slot, rnd, flags) { for (const i of [0, 1, 2, 0, 2, 3]) this.v(p[i][0], p[i][1], p[i][2], nrm[0], nrm[1], nrm[2], col, art, uv[i][0], uv[i][1], slot, rnd, flags); }
    tri(p, nrm, col, art, uv, slot, rnd) { for (let i = 0; i < 3; i++) this.v(p[i][0], p[i][1], p[i][2], nrm[0], nrm[1], nrm[2], col, art, uv[i][0], uv[i][1], slot, rnd); }
    /* Quader: Mitte unten (x, y, z), Groesse w h d; uv in Metern */
    box(x, y, z, w, h, d, col, art, o) {
      o = o || {}; const a = x - w / 2, b = x + w / 2, e = z - d / 2, f = z + d / 2, t = y + h, r = o.rnd === undefined ? 128 : o.rnd, sl = o.slot;
      const uvq = (W, H) => [[0, 0], [W, 0], [W, H], [0, H]], top = o.top || col, ta = o.topArt === undefined ? art : o.topArt;
      this.quad([[a, y, e], [b, y, e], [b, t, e], [a, t, e]], [0, 0, -1], col, art, uvq(w, h), sl, r);
      this.quad([[b, y, f], [a, y, f], [a, t, f], [b, t, f]], [0, 0, 1], col, art, uvq(w, h), sl, r);
      this.quad([[b, y, e], [b, y, f], [b, t, f], [b, t, e]], [1, 0, 0], o.seite || col, o.seiteArt === undefined ? art : o.seiteArt, uvq(d, h), sl, r);
      this.quad([[a, y, f], [a, y, e], [a, t, e], [a, t, f]], [-1, 0, 0], o.seite || col, o.seiteArt === undefined ? art : o.seiteArt, uvq(d, h), sl, r);
      if (!o.offen) this.quad([[a, t, e], [b, t, e], [b, t, f], [a, t, f]], [0, 1, 0], top, ta, [[0, 0], [w, 0], [w, d], [0, d]], sl, r);
    }
    /* Prisma um die y-Achse: Radien unten/oben, uv = (Bogen m, Hoehe m) */
    cyl(x, y, z, r0, r1, h, seg, col, art, o) {
      o = o || {}; const rnd = o.rnd === undefined ? 128 : o.rnd, sl = Math.hypot(h, r0 - r1) || 1, ny = (r0 - r1) / sl, nh = h / sl;
      for (let i = 0; i < seg; i++) {
        const a = (i + (o.off || 0)) / seg * TAU, b = (i + 1 + (o.off || 0)) / seg * TAU, m = (a + b) / 2, ca = Math.cos(a), sa = Math.sin(a), cb = Math.cos(b), sb = Math.sin(b);
        const u0 = a * Math.max(r0, r1), u1 = b * Math.max(r0, r1);
        this.quad([[x + ca * r0, y, z + sa * r0], [x + cb * r0, y, z + sb * r0], [x + cb * r1, y + h, z + sb * r1], [x + ca * r1, y + h, z + sa * r1]], [Math.cos(m) * nh, ny, Math.sin(m) * nh], col, art, [[u0, 0], [u1, 0], [u1, sl], [u0, sl]], 0, rnd);
        if (r1 > .01 && !o.open) this.tri([[x, y + h, z], [x + ca * r1, y + h, z + sa * r1], [x + cb * r1, y + h, z + sb * r1]], [0, 1, 0], o.top || col, o.topArt === undefined ? art : o.topArt, [[0, 0], [ca * r1, sa * r1], [cb * r1, sb * r1]], 0, rnd);
      }
    }
    /* Karte, zur Kamera gedreht (im Schattendurchgang zur Sonne) */
    leaf(x, y, z, nx, ny, nz, size, col, art, rnd, asp) {
      const s = size, h = size * (asp || 1);
      for (const [u, w] of [[-s, -h], [s, -h], [s, h], [-s, -h], [s, h], [-s, h]]) this.v(x, y, z, nx, ny, nz, col, art, u, w, 0, rnd, 1);
    }
  }
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const norm = a => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  /* Zweig: schmales Band von a nach b */
  const twig = (m, a, b, w, col, art) => {
    const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2];
    let wx = dy * .866 + dz * .5, wy = -dx * .866, wz = -dx * .5; const l = Math.hypot(wx, wy, wz) || 1; wx *= w / l / 2; wy *= w / l / 2; wz *= w / l / 2;
    const e = .55;
    m.quad([[a[0] - wx, a[1] - wy, a[2] - wz], [a[0] + wx, a[1] + wy, a[2] + wz], [b[0] + wx * e, b[1] + wy * e, b[2] + wz * e], [b[0] - wx * e, b[1] - wy * e, b[2] - wz * e]], [0, .6, -.8], col, art === undefined ? ART.RINDE : art, [[0, 0], [w, 0], [w, 1], [0, 1]]);
  };
  /* Rohr von p nach q (Stamm, Pfosten, Rad); Deckel optional */
  const rohr = (m, p, q, r0, r1, seg, col, art, o) => {
    o = o || {};
    const d = sub(q, p), L = Math.hypot(d[0], d[1], d[2]); if (L < 1e-5) return;
    const a = d.map(v => v / L), e1 = norm(cross(a, Math.abs(a[1]) < .9 ? [0, 1, 0] : [1, 0, 0])), e2 = cross(a, e1);
    const ka = (r0 - r1) / L, um = Math.max(r0, r1);
    const P = (t, r, b) => { const c = Math.cos(t), s = Math.sin(t); return [b[0] + (e1[0] * c + e2[0] * s) * r, b[1] + (e1[1] * c + e2[1] * s) * r, b[2] + (e1[2] * c + e2[2] * s) * r]; };
    for (let i = 0; i < seg; i++) {
      const t0 = i / seg * TAU, t1 = (i + 1) / seg * TAU, tm = (t0 + t1) / 2, c = Math.cos(tm), s = Math.sin(tm);
      const n = [e1[0] * c + e2[0] * s + a[0] * ka, e1[1] * c + e2[1] * s + a[1] * ka, e1[2] * c + e2[2] * s + a[2] * ka];
      m.quad([P(t0, r0, p), P(t1, r0, p), P(t1, r1, q), P(t0, r1, q)], n, col, art, [[t0 * um, 0], [t1 * um, 0], [t1 * um, L], [t0 * um, L]], 0, o.rnd === undefined ? 128 : o.rnd);
      if (o.deckel) {
        m.tri([q, P(t0, r1, q), P(t1, r1, q)], a, o.dcol || col, o.dart === undefined ? art : o.dart, [[0, 0], [Math.cos(t0) * r1, Math.sin(t0) * r1], [Math.cos(t1) * r1, Math.sin(t1) * r1]]);
        m.tri([p, P(t1, r0, p), P(t0, r0, p)], a.map(v => -v), o.dcol || col, o.dart === undefined ? art : o.dart, [[0, 0], [Math.cos(t1) * r0, Math.sin(t1) * r0], [Math.cos(t0) * r0, Math.sin(t0) * r0]]);
      }
    }
  };
  /* Fels: verbeulte Kugel mit flachen Facetten */
  const fels = (m, x, y, z, sx, sy, sz, seed, col, o) => {
    o = o || {}; const r = KW.rng(seed), S = 7, N = 4, rad = [], lo = o.lo || .76, hi = o.hi || 1.14, art = o.art === undefined ? ART.STEIN : o.art;
    for (let i = 0; i <= N; i++) { rad.push([]); for (let j = 0; j < S; j++) rad[i].push(r.range(lo, hi)); }
    const P = (i, j) => { const th = i / N * Math.PI, ph = (j + (i % 2) * .5) / S * TAU, f = (i === 0 || i === N) ? 1 : rad[i][j % S]; return [x + Math.sin(th) * Math.cos(ph) * sx * f, y + Math.cos(th) * sy * f, z + Math.sin(th) * Math.sin(ph) * sz * f]; };
    const rnd = r() * 255 | 0;
    for (let i = 0; i < N; i++) for (let j = 0; j < S; j++) {
      const p = [P(i, j), P(i, j + 1), P(i + 1, j + 1), P(i + 1, j)];
      let n = norm(cross(sub(p[2], p[0]), sub(p[3], p[1])));
      const c = [(p[0][0] + p[2][0]) / 2 - x, (p[0][1] + p[2][1]) / 2 - y, (p[0][2] + p[2][2]) / 2 - z];
      if (n[0] * c[0] + n[1] * c[1] + n[2] * c[2] < 0) n = n.map(v => -v);
      const k = r.range(.88, 1.1);
      m.quad(p, n, col.map(v => clamp(v * k, 0, 255) | 0), art, [[0, 0], [1, 0], [1, 1], [0, 1]], 0, rnd);
    }
  };

  /* ---------- Baumvorlagen ---------- */
  const BORKE = { doug: [84, 64, 52], zeder: [138, 92, 70], erle: [178, 176, 166], ahorn: [112, 102, 86], tot: [96, 78, 64] };
  /* Douglasie: kahler Stamm unten, Etagen aus Zweigen, jede Karte ein Nadelzweig (oben hell, unten dunkel) */
  const douglasie = (seed, H, Rm, haengen) => {
    const m = new Mesh(), r = KW.rng(seed);
    const kb = H * r.range(.16, .3), r0 = .1 + H * .014;
    m.kind = 0;
    m.cyl(0, -.5, 0, r0 * 1.5, r0, 1.1, 7, BORKE.doug, ART.RINDE);
    m.cyl(0, .6, 0, r0, .05, H - .6, 7, BORKE.doug, ART.RINDE, { open: true });
    const nt = Math.round(kb * 1.3);
    for (let i = 0; i < nt; i++) {
      const y = r.range(1.3, kb + .3), a = r() * TAU, L = r.range(.4, 1.1) * (.6 + H * .025);
      twig(m, [Math.cos(a) * r0 * .7, y, Math.sin(a) * r0 * .7], [Math.cos(a) * L, y - L * r.range(.05, .45), Math.sin(a) * L], .05 + H * .002, BORKE.tot);
    }
    const dy = clamp(H * .024, .32, .64), n = Math.max(5, Math.floor((H - kb) / dy));
    const sz0 = H > 16 ? .4 : H < 7 ? .27 : .34;
    for (let i = 0; i < n; i++) {
      const t = i / n, y = kb + (H - kb) * t + r.range(-.15, .15) * dy;
      const Rt = (Rm * Math.pow(1 - t, .95) * (.5 + .5 * smooth(0, .12, t)) + .12) * r.range(.75, 1.1);
      const nb = Rt < .5 ? 3 : 4 + r.int(3);
      const droop = mix(.05, haengen ? .5 : .32, Math.pow(1 - t, 1.4)) * r.range(.7, 1.3);
      const sz = sz0 * mix(1, .66, t);
      for (let j = 0; j < nb; j++) {
        if (r() < .12 && t < .7) continue;                                     // Luecke in der Krone
        const a = (j + r() * .6) / nb * TAU + i * 2.39, ca = Math.cos(a), sa = Math.sin(a);
        const L = Rt * r.range(.75, 1.1);
        if (L > 1) { m.sway = 5; twig(m, [ca * r0 * .5, y, sa * r0 * .5], [ca * L * .8, y + L * (.08 - droop * .7), sa * L * .8], .05 + .02 * L, BORKE.tot); }
        const st = sz * 1.3;
        for (let f = L; f > .2; f -= st * r.range(.8, 1.15)) {
          const q = f / L, yy = y + f * (.1 - droop * q);
          const g = 128 * mix(.6, 1.08, q) * mix(.84, 1.08, t) * r.range(.9, 1.08);
          m.sway = 8 + 70 * q * (.35 + .65 * t) + 6 * f;
          m.leaf(ca * f + r.range(-.08, .08), yy + r.range(-.05, .05), sa * f + r.range(-.08, .08), ca * .72, .62, sa * .72, sz * r.range(.86, 1.14), [g, g, g].map(Math.round), ART.NADEL, r() * 255 | 0, .6);
        }
      }
    }
    m.sway = 110;
    for (let k = 0; k < 3; k++) m.leaf(r.range(-.04, .04), H - .12 - k * .32, 0, 0, 1, 0, .1 + k * .03, [150, 150, 150], ART.NADEL, r() * 255 | 0, 1.6);
    m.H = H; return m;
  };
  /* Riesenlebensbaum (Western Red Cedar): Brettwurzeln, rote Faserborke, J-foermige Aeste mit haengenden Wedeln */
  const zeder = (seed, H, Rm) => {
    const m = new Mesh(), r = KW.rng(seed);
    const kb = H * r.range(.06, .16), r0 = .13 + H * .017;
    m.kind = 2;
    m.cyl(0, -.5, 0, r0 * 2.1, r0 * 1.05, 1.5, 8, BORKE.zeder, ART.RINDE);
    m.cyl(0, 1, 0, r0 * 1.05, .06, H - 1.1, 7, BORKE.zeder, ART.RINDE, { open: true });
    const dy = clamp(H * .03, .38, .7), n = Math.max(5, Math.floor((H - kb) / dy));
    for (let i = 0; i < n; i++) {
      const t = i / n, y = kb + (H - kb) * t + r.range(-.15, .15) * dy;
      const Rt = (Rm * Math.pow(1 - t, .8) * (.62 + .38 * smooth(0, .1, t)) + .2) * r.range(.8, 1.1);
      const nb = Rt < .6 ? 3 : 4 + r.int(3), sz = mix(.34, .22, t) * (H > 14 ? 1.1 : 1);
      for (let j = 0; j < nb; j++) {
        if (r() < .1) continue;
        const a = (j + r() * .6) / nb * TAU + i * 2.39, ca = Math.cos(a), sa = Math.sin(a), L = Rt * r.range(.78, 1.08);
        if (L > 1.1) { m.sway = 5; twig(m, [ca * r0 * .5, y, sa * r0 * .5], [ca * L * .7, y - L * .2, sa * L * .7], .06 + .02 * L, BORKE.zeder); }
        for (let f = L; f > .25; f -= sz * 1.25 * r.range(.8, 1.15)) {
          const q = f / L, yy = y - L * (.42 * q - .32 * q * q * q);
          const g = 128 * mix(.62, 1.1, q) * mix(.86, 1.06, t) * r.range(.9, 1.08);
          m.sway = 10 + 80 * q * (.4 + .6 * t);
          m.leaf(ca * f, yy, sa * f, ca * .7, .6, sa * .7, sz * r.range(.86, 1.14), [g, g, g].map(Math.round), ART.ZEDER, r() * 255 | 0, 1.15);
        }
      }
    }
    m.sway = 120;
    for (let k = 0; k < 4; k++) m.leaf(.12 * k * k * .3, H - .15 - k * .3, 0, .3, 1, 0, .12 + k * .03, [150, 150, 150], ART.ZEDER, r() * 255 | 0, 1.4);
    m.H = H; return m;
  };
  /* Laubbaum aus Kronenbuescheln (wie broad() in der Kleinen Welt): Erle, Weinahorn, Grossblattahorn */
  const laubbaum = (seed, H, o) => {
    const m = new Mesh(), r = KW.rng(seed);
    m.kind = o.kind;
    const stems = o.stems || 1;
    for (let s = 0; s < stems; s++) {
      const a0 = r() * TAU + s * 2.1, lean = stems > 1 ? r.range(.18, .42) : r.range(0, .05);
      const sh = H * r.range(...(o.sh || [.5, .62])) * (stems > 1 ? r.range(.8, 1) : 1);
      const top = [Math.cos(a0) * lean * sh, sh, Math.sin(a0) * lean * sh];
      const mid = [top[0] * .45 + r.range(-.12, .12) * sh * .1, sh * .5, top[2] * .45 + r.range(-.12, .12) * sh * .1];
      m.sway = 0;
      rohr(m, [0, -.4, 0], mid, o.trunk * (stems > 1 ? .7 : 1), o.trunk * (stems > 1 ? .6 : .82), 6, o.bark, ART.RINDE);
      rohr(m, mid, top, o.trunk * (stems > 1 ? .6 : .82), o.trunk * .5, 6, o.bark, ART.RINDE);
      const nb = o.blobs, bl = [], Ht = H * (stems > 1 ? .92 : 1);
      for (let i = 0; i < nb; i++) {
        const t = i === 0 ? 1 : r.range(.05, .9), a = i * 2.4 + r() * .8;
        const breit = Math.sin(Math.PI * mix(.25, 1, t)) * (stems > 1 ? 1 : .9);           // in der Mitte am breitesten
        const q = o.rad * (i === 0 ? .1 : r.range(.3, .72) * breit) / Math.sqrt(stems);
        const y = mix(sh + o.rad * .2, Ht - o.rad * .3, t);
        bl.push([top[0] + Math.cos(a) * q, y, top[2] + Math.sin(a) * q, o.rad * r.range(.4, .58) * mix(.75, 1, breit) / Math.pow(stems, .3)]);
      }
      for (const b of bl) {
        m.sway = 6; rohr(m, top, [b[0], b[1] - b[3] * .3, b[2]], o.trunk * .38, o.trunk * .16, 4, o.bark, ART.RINDE);
        const c0 = [b[0], b[1] - b[3] * .3, b[2]];
        for (let j = 0; j < 7; j++) {                                          // Zweige: im Winter sichtbar
          const a = (j + r() * .8) * .9, u = r.range(-.2, .95), sq = Math.sqrt(1 - u * u), q = b[3] * r.range(.75, 1.02);
          const e = [b[0] + Math.cos(a) * sq * q, b[1] + u * q, b[2] + Math.sin(a) * sq * q], h = r.range(.35, .6);
          const mid = [mix(c0[0], e[0], h), mix(c0[1], e[1], h) + .06, mix(c0[2], e[2], h)];
          m.sway = 14; twig(m, c0, mid, .09, o.bark); m.sway = 30; twig(m, mid, e, .06, o.bark);
        }
      }
      for (const b of bl) for (let j = 0; j < o.per; j++) {
        const u = r() * 2 - 1, a = r() * TAU, sq = Math.sqrt(1 - u * u), nx = Math.cos(a) * sq, ny = u, nz = Math.sin(a) * sq, q = b[3] * r.range(.72, 1.02);
        const cy = clamp((b[1] + ny * q - H * .45) / (H * .6), 0, 1), g = 128 * mix(.74, 1.12, cy) * r.range(.9, 1.08) * mix(.8, 1, (ny + 1) / 2);
        m.sway = 14 + 50 * cy + 30 * (q / b[3]);
        m.leaf(b[0] + nx * q, b[1] + ny * q, b[2] + nz * q, nx * .6, ny * .6 + .4, nz * .6, o.size * r.range(.8, 1.22), [g, g, g].map(Math.round), ART.LAUB, r() * 255 | 0, .88);
      }
    }
    m.H = H; return m;
  };
  /* Strauch (Salal immergruen, Heidelbeere sommergruen) */
  const strauch = (seed, kind, rad, hoch, n) => {
    const m = new Mesh(), r = KW.rng(seed); m.kind = kind;
    for (let j = 0; j < 6; j++) { const a = r() * TAU, q = rad * r.range(.4, .9); m.sway = 20; twig(m, [0, 0, 0], [Math.cos(a) * q, hoch * r.range(.5, 1), Math.sin(a) * q], .04, [86, 66, 50]); }
    for (let j = 0; j < n; j++) {
      const u = Math.pow(r(), .7), a = r() * TAU, q = rad * Math.sqrt(1 - u * u * .5) * r.range(.5, 1.05), g = 128 * mix(.72, 1.12, u) * r.range(.9, 1.08);
      m.sway = 16 + 40 * u;
      m.leaf(Math.cos(a) * q, .12 + u * hoch, Math.sin(a) * q, Math.cos(a) * .55, .4 + u * .5, Math.sin(a) * .55, .2 * r.range(.8, 1.2), [g, g, g].map(Math.round), ART.BUSCH, r() * 255 | 0, .9);
    }
    m.H = hoch; return m;
  };
  /* Schwertfarn: Wedel als gebogene Baender mit Fiedern (im Shader) */
  const farn = (seed, n, L) => {
    const m = new Mesh(), r = KW.rng(seed); m.kind = 0;
    for (let i = 0; i < n; i++) {
      const a = i / n * TAU + r.range(-.25, .25), el = r.range(.55, 1.15), Lf = L * r.range(.75, 1.1), ca = Math.cos(a), sa = Math.sin(a);
      const side = [-sa, 0, ca], N = 6;
      const pt = t => [ca * Lf * t * Math.cos(el), Lf * t * Math.sin(el) - .55 * Lf * t * t, sa * Lf * t * Math.cos(el)];
      const g = Math.round(128 * r.range(.85, 1.1));
      for (let k = 0; k < N; k++) {
        const t0 = k / N, t1 = (k + 1) / N, p0 = pt(t0), p1 = pt(t1), w0 = Lf * .13, w1 = Lf * .13;
        m.sway = 20 + 90 * t1;
        const q = [[p0[0] - side[0] * w0, p0[1], p0[2] - side[2] * w0], [p0[0] + side[0] * w0, p0[1], p0[2] + side[2] * w0], [p1[0] + side[0] * w1, p1[1], p1[2] + side[2] * w1], [p1[0] - side[0] * w1, p1[1], p1[2] - side[2] * w1]];
        const nn = norm(cross(sub(q[1], q[0]), sub(q[3], q[0])));
        m.quad(q, nn[1] < 0 ? nn.map(v => -v) : nn, [g, g, g], ART.FARN, [[-1, t0], [1, t0], [1, t1], [-1, t1]], 0, r() * 255 | 0);
      }
    }
    m.H = L * .6; return m;
  };

  /* ---------- Boote ---------- */
  /* Rumpf als Spanten-Netz: q laeuft von Heck (-1) zu Bug (1); kopf: kieloben (Kanu am Strand) */
  const rumpf = (m, L, B, D, col, innen, o) => {
    o = o || {};
    const N = 14, M = 5, kopf = o.kopf ? -1 : 1, y0 = o.y0 || 0;
    const sec = [];
    for (let i = 0; i <= N; i++) {
      const q = -1 + 2 * i / N, w = Math.max(.012, B / 2 * Math.sqrt(Math.max(0, 1 - Math.pow(Math.abs(q), o.spitz || 2.4)))), sheer = D + (o.spring || .14) * q ** 4, kiel = -(o.tief || .06) * (1 - q * q);
      const pts = [];
      for (let j = 0; j <= M; j++) { const a = j / M * Math.PI / 2; pts.push([q * L / 2, kiel + (sheer - kiel) * (1 - Math.cos(a)), w * Math.sin(a), -w * Math.cos(a), (sheer - kiel) * Math.sin(a)]); }
      sec.push(pts);
    }
    const P = (p, sg, dy) => [p[0], y0 + kopf * (p[1] + (dy || 0)), sg * p[2]];
    for (const sg of [-1, 1]) for (let i = 0; i < N; i++) for (let j = 0; j < M; j++) {
      const a = sec[i][j], b = sec[i + 1][j], c = sec[i + 1][j + 1], d = sec[i][j + 1];
      const nn = (p) => norm([0, kopf * p[3], sg * p[4]]);
      const n0 = nn(sec[i][j]), n1 = nn(sec[i][j + 1]);
      const n = norm([0, (n0[1] + n1[1]) / 2, (n0[2] + n1[2]) / 2]);
      m.quad([P(a, sg), P(b, sg), P(c, sg), P(d, sg)], n, col, ART.LACK, [[0, 0], [1, 0], [1, 1], [0, 1]]);
      if (!o.kopf) m.quad([P(a, sg * .93, .04), P(b, sg * .93, .04), P(c, sg * .93, .0), P(d, sg * .93, .0)], n.map((v, k) => k === 1 ? Math.abs(v) + .4 : -v), innen, ART.BRETT, [[0, 0], [.4, 0], [.4, 1], [0, 1]]);
    }
    for (const sg of [-1, 1]) for (let i = 0; i < N; i++) {                   // Duellbord, weiss
      const a = sec[i][M], b = sec[i + 1][M];
      m.quad([P(a, sg * 1.02, -.07), P(b, sg * 1.02, -.07), P(b, sg * 1.02, .015), P(a, sg * 1.02, .015)], [0, 0, sg], o.bord || [236, 228, 212], ART.LACK, [[0, 0], [1, 0], [1, 1], [0, 1]]);
    }
  };

  /* ---------- Gebaeude und Dinge ---------- */
  const H0 = (X, Z) => Math.max(KS.leben.boden(X, Z), 0);
  /* Veranda vor der Huette; leben.js braucht sie auch (Figuren gehen ueber die Dielen und die Stufen) */
  let VER = null;
  W3.veranda = () => {
    if (VER) return VER;
    const [cx, cz] = O.huette, D = 5, x0 = cx - 4, x1 = cx + 4, z0 = cz, z1 = cz + D;
    const fl = Math.max(...[[x0, z0], [x1, z0], [x0, z1], [x1, z1], [cx, z0], [cx, cz + D / 2]].map(([x, z]) => H0(x, z))) + .22;
    const xa = cx - 1.5, xb = x1 + .25, za = z0 - 2, y = fl - .08, sx = 84.5, sw = 1.4, tief = .3;
    const g = H0(sx, za - .6), n = Math.max(1, Math.round((y - g) / .19));
    const v = { fl, xa, xb, za, zb: z0, y, sx, sw, g, n, tief };
    if (W3.an) VER = v;
    return v;
  };
  /* Kunstrichtung: Bilderbuch-Blockhaus am Bergsee. Honigfarbene Balken mit hellen Balkenkoepfen, cremeweisse Zierleisten,
     tannengruene Klappladen mit ausgesaegtem Herz, rote Akzente (Tuer, Blumenkaesten, Kissen; wie Ruderboot und Stuehle),
     ein Ziergiebel mit Sonnenfaecher ueber der Veranda, Gaube, Laterne und Lichterkette fuer die Abende */
  const huette = m => {
    const [cx, cz] = O.huette, D = 5, x0 = cx - 4, x1 = cx + 4, z0 = cz, z1 = cz + D, wh = 2.85;
    const V = W3.veranda(), fl = V.fl;
    const gs = [[x0, z0], [x1, z0], [x0, z1], [x1, z1], [cx, z0], [cx, cz + D / 2]].map(([x, z]) => H0(x, z));
    const gmin = Math.min(...gs);
    O.fensterY = fl + 1.35;
    m.reset();
    const holz = [150, 108, 72], kopf = [204, 166, 118], creme = [226, 212, 182], gruen = [50, 92, 70], rot = [164, 56, 42], eisen = [38, 36, 34];
    const dach = [70, 54, 42], stange = [166, 126, 88], schind = [104, 92, 82];
    m.box(cx, gmin - .5, cz + D / 2, 8.3, fl - gmin + .5, D + .3, [118, 112, 104], ART.STEIN);       // Steinsockel
    // Blockwaende; an den Ecken kreuzen sich die Balken (Sattelkerbe): abwechselnd ragt ein Kopf nach vorn und zur Seite
    m.box(cx, fl, z0 + .15, 8, wh, .3, holz, ART.BLOCK);
    m.box(cx, fl, z1 - .15, 8, wh, .3, holz, ART.BLOCK);
    m.box(x0 + .15, fl, cz + D / 2, .3, wh, D - .02, holz, ART.BLOCK);
    m.box(x1 - .15, fl, cz + D / 2, .3, wh, D - .02, holz, ART.BLOCK);
    m.kind = 4;
    for (const [xc, zc, sx, sz] of [[x0, z0, -1, -1], [x1, z0, 1, -1], [x0, z1, -1, 1], [x1, z1, 1, 1]])
      for (let k = 0; k < 9; k++) {
        const y = fl + .15 + k * .3, r = .15 + .014 * Math.sin(k * 2.3 + xc), lang = .36 + .09 * Math.sin(k * 1.7 + zc * 3.1);
        const o = { deckel: true, dart: ART.PLAIN, dcol: kopf.map(v => v * (.92 + .1 * Math.sin(k * 4.1 + xc)) | 0) };
        if ((k & 1) === 0) rohr(m, [xc - sx * .3, y, zc - sz * .15], [xc + sx * lang, y, zc - sz * .15], r, r * .96, 7, holz, ART.RINDE, o);
        else rohr(m, [xc - sx * .15, y, zc - sz * .3], [xc - sx * .15, y, zc + sz * lang], r, r * .96, 7, holz, ART.RINDE, o);
      }
    m.kind = 0;

    /* Fenster: Rahmen mit Sprossen, Vorhaenge, cremeweisse Zarge mit Gesims, offene Klappladen, Blumenkasten.
       Lokal: Wand in z = 0, Front nach -z (m.at setzt Ort und Drehung) */
    const fenster = (xa, xb, ya, yb, slot, o) => {
      o = o || {};
      const xm = (xa + xb) / 2, w = xb - xa, f = -.02;
      m.kind = 1; m.quad([[xa, ya, f], [xb, ya, f], [xb, yb, f], [xa, yb, f]], [0, 0, -1], o.vorhang || [178, 60, 50], ART.FENSTER, [[0, 0], [1, 0], [1, 1], [0, 1]], slot); m.kind = 0;
      m.box(xm, yb, f - .03, w + .26, .13, .07, creme, ART.PLAIN);                                   // Sturz
      m.box(xm, yb + .13, f - .06, w + .38, .05, .13, creme, ART.PLAIN);                             // Gesims
      for (const s of [-1, 1]) m.box(xm + s * (w / 2 + .065), ya - .02, f - .03, .11, yb - ya + .04, .06, creme, ART.PLAIN);
      m.box(xm, ya - .1, f - .07, w + .34, .09, .17, creme, ART.PLAIN);                               // Fensterbank
      if (o.laden !== false) for (const s of [-1, 1]) {
        const xi = xm + s * (w / 2 + .14), xo = xi + s * w * .5, xl = Math.min(xi, xo), xr = Math.max(xi, xo);
        m.quad([[xl, ya - .02, f - .01], [xr, ya - .02, f - .01], [xr, yb + .02, f - .01], [xl, yb + .02, f - .01]], [0, 0, -1], gruen, ART.LADEN, [[0, 0], [1, 0], [1, 1], [0, 1]]);
        for (const yy of [ya + .12, yb - .14]) m.box((xl + xr) / 2 - s * .06, yy, f - .02, w * .5 - .1, .03, .01, eisen, ART.PLAIN);   // Beschlaege
      }
      if (o.kasten !== false) {
        m.box(xm, ya - .4, f - .19, w + .12, .26, .24, o.kastenFarbe || rot, ART.BRETT);
        for (const s of [-1, 1]) m.box(xm + s * (w / 2 - .1), ya - .5, f - .09, .05, .14, .14, eisen, ART.PLAIN);
        const n = Math.max(3, Math.round(w * 5));
        for (let i = 0; i < n; i++) {
          const t = (i + .5) / n, c = (o.bluete || [[222, 48, 58], [236, 112, 150], [214, 40, 70]])[i % 3];
          m.leaf(xa - .02 + t * (w + .04), ya - .1 + .035 * Math.sin(i * 2.1 + slot), f - .3, 0, .4, -1, .13 + .02 * Math.sin(i * 3.3), c, ART.BLUMEN, (i * 53 + slot * 17 + 5) & 255);
        }
      }
    };
    m.at(0, 0, z0, 0);
    fenster(cx - 2.9, cx - 1.9, fl + .9, fl + 1.8, 0);
    fenster(cx + .5, cx + 1.5, fl + .9, fl + 1.8, 1);
    // Stockrosen vor der Blockwand und an der Seitenwand: Blueten in Etagen, im Winter eingezogen (BLUMEN kind 3)
    { const ST = [[77.62, z0 - .32, 1.75, [236, 128, 178]], [77.93, z0 - .45, 2.05, [168, 30, 62]], [78.24, z0 - .3, 1.5, [244, 236, 232]],
        [79.62, z0 - .3, 1.65, [244, 168, 120]], [79.8, z0 - .42, 1.35, [236, 128, 178]], [x0 - .32, z0 + .45, 1.85, [168, 30, 62]], [x0 - .4, z0 + .95, 1.5, [236, 128, 178]]];
      m.reset(); m.kind = 3; m.fl = 8;
      for (const [k, [x, z, hh, c]] of ST.entries()) {
        const g = H0(x, z);
        twig(m, [x, g, z], [x + .03 * Math.sin(k * 2.3), g + hh, z], .045, [84, 112, 60], ART.PLAIN);
        for (const s of [-1, 1]) m.leaf(x + s * .12, g + .28 + .06 * (k & 1), z - .02, 0, .4, -1, .2, [70, 108, 54], ART.BLUMEN, (k * 37 + s * 11 + 40) & 255);
        for (let y = .55, i = 0; y < hh; y += .16, i++) { const t = (y - .55) / Math.max(.1, hh - .55); m.leaf(x + .04 * Math.sin(i * 2.1 + k), g + y, z - .03, 0, .3, -1, .13 - .055 * t, c, ART.BLUMEN, (k * 53 + i * 29 + 7) & 255); }
      }
      // Sonnenblumen an der vorderen linken Ecke: ab Juni Stengel und Blaetter, ab Juli Koepfe (kind 4), im Herbst welk, im Winter weg (Flag 8)
      const SB = [[76.7, z0 - .55, 2.25], [76.15, z0 + .05, 2.55], [76.6, z0 + .75, 1.95], [75.85, z0 - 1.0, 1.75]];
      for (const [k, [x, z, hh]] of SB.entries()) {
        const g = H0(x, z), bx = .07 * Math.sin(k * 2.1 + 1), mid = [x + bx * .4, g + hh * .55, z], top = [x + bx, g + hh, z - .04];
        m.kind = 0; twig(m, [x, g - .05, z], mid, .065, [94, 126, 58], ART.PLAIN); twig(m, mid, top, .05, [94, 126, 58], ART.PLAIN);
        m.kind = 5; for (let j = 0; j < 4; j++) { const s = (j + k) % 2 ? 1 : -1; m.leaf(x + s * .17 + bx * j / 6, g + .4 + j * (hh - .7) / 4, z - .02, 0, .3, -1, .18 - .022 * j, [66, 106, 46], ART.BLUMEN, (k * 41 + j * 23 + 11) & 255); }
        m.kind = 4; m.leaf(top[0] + .05, top[1] - .03, top[2] - .05, 0, .3, -1, .22 + .02 * (k & 1), [240, 190, 40], ART.BLUMEN, (k * 67 + 5) & 255);
      }
      m.kind = 0; m.fl = 0; m.at(0, 0, z0, 0); }
    // Tuer: rote Brettertuer mit Guckfenster, Beschlaegen und Klinke; Zarge mit kleinem Ziergiebel
    { const ta = cx + 2.35, tb = cx + 3.25, th = 2.05;
      m.quad([[ta, fl, -.02], [tb, fl, -.02], [tb, fl + th, -.02], [ta, fl + th, -.02]], [0, 0, -1], rot, ART.BRETT, [[0, 0], [.9, 0], [.9, th], [0, th]]);
      m.quad([[ta + .27, fl + 1.42, -.03], [tb - .27, fl + 1.42, -.03], [tb - .27, fl + 1.82, -.03], [ta + .27, fl + 1.82, -.03]], [0, 0, -1], [226, 212, 182], ART.FENSTER, [[0, 0], [1, 0], [1, 1], [0, 1]], 0);
      for (const yy of [fl + .35, fl + 1.65]) m.box(ta + .22, yy, -.04, .4, .06, .02, eisen, ART.PLAIN);
      m.box(tb - .12, fl + 1.0, -.06, .05, .13, .05, [190, 160, 90], ART.LACK);
      for (const s of [-1, 1]) m.box((ta + tb) / 2 + s * .5, fl - .02, -.05, .12, th + .06, .08, creme, ART.PLAIN);
      m.box((ta + tb) / 2, fl + th + .04, -.06, 1.16, .12, .1, creme, ART.PLAIN);
      m.quad([[ta - .12, fl + th + .16, -.1], [tb + .12, fl + th + .16, -.1], [(ta + tb) / 2, fl + th + .44, -.1], [(ta + tb) / 2, fl + th + .44, -.1]], [0, 0, -1], creme, ART.PLAIN, [[0, 0], [1, 0], [.5, 1], [.5, 1]]);
      m.leaf((ta + tb) / 2, fl + 1.55, -.09, 0, 0, -1, .2, [40, 80, 50], ART.KRANZ, 77);                 // Tuerkranz im Winter
      // Laterne links neben der Tuer: Glas leuchtet abends (Licht 7)
      const lx = ta - .32, ly = fl + 1.5, lz = -.2;
      m.box(lx, ly - .06, -.1, .05, .05, .2, eisen, ART.PLAIN);
      m.box(lx, ly, lz, .15, .02, .15, eisen, ART.PLAIN);
      m.box(lx, ly + .02, lz, .12, .19, .12, [255, 222, 160], ART.BIRNE, { slot: 7 });
      for (const [ax, az] of [[-.065, -.065], [.065, -.065], [-.065, .065], [.065, .065]]) m.box(lx + ax, ly + .02, lz + az, .02, .19, .02, eisen, ART.PLAIN);
      m.cyl(lx, ly + .21, lz, .12, .02, .1, 4, eisen, ART.PLAIN, { off: .5 });
      m.box(lx, ly + .3, lz, .03, .05, .03, eisen, ART.PLAIN);
    }
    m.reset();
    // Seitenfenster links (zur Kamera) mit Laeden; darueber gekreuzte Paddel an der Wand
    m.at(x0, 0, cz + 2.6, -Math.PI / 2); fenster(-.5, .5, fl + .9, fl + 1.8, 0, { kasten: false }); m.reset();
    const paddel = (za_, ya_, zb_, yb_, col) => {
      const X = x0 - .05, dz = zb_ - za_, dy = yb_ - ya_, L = Math.hypot(dz, dy), uz = dz / L, uy = dy / L;
      rohr(m, [X, ya_, za_], [X, ya_ + uy * L * .7, za_ + uz * L * .7], .022, .022, 4, [184, 150, 104], ART.PLAIN);
      rohr(m, [X, ya_ - uy * .02 - uz * .09, za_ - uz * .02 + uy * .09], [X, ya_ - uy * .02 + uz * .09, za_ - uz * .02 - uy * .09], .025, .025, 4, [184, 150, 104], ART.PLAIN);
      const P = (t, s) => [X - .01, ya_ + uy * t + uz * s, za_ + uz * t - uy * s];
      m.quad([P(.66 * L, -.06), P(.66 * L, .06), P(.86 * L, .1), P(.86 * L, -.1)], [-1, 0, 0], col, ART.LACK, [[0, 0], [1, 0], [1, 1], [0, 1]]);
      m.quad([P(.86 * L, -.1), P(.86 * L, .1), P(L, .07), P(L, -.07)], [-1, 0, 0], col, ART.LACK, [[0, 0], [1, 0], [1, 1], [0, 1]]);
    };
    paddel(82.75, fl + 1.32, 83.95, fl + 2.62, [176, 54, 42]);
    paddel(83.95, fl + 1.32, 82.75, fl + 2.62, [46, 112, 122]);

    /* ----- Veranda ----- */
    const { xa, xb, za, zb } = V, dy = V.y, pm = (xa + xb) / 2;
    const gu = Math.min(H0(xa, za), H0(xb, za), H0(pm, za), H0(xa, zb)) - .2;
    m.box(pm, gu, (za + zb) / 2 + .06, xb - xa - .16, dy - .19 - gu, zb - za - .1, [92, 72, 54], ART.GITTER);   // Lattengitter
    m.box(pm, dy - .2, (za + zb) / 2, xb - xa, .2, zb - za, [126, 94, 66], ART.BRETT, { top: [170, 138, 104], topArt: ART.BRETT });
    const yb = fl + 1.98, pz = za + .14, PX = [xa + .1, xa + 1.85, V.sx - 1.05, xb - .1];
    m.kind = 4;
    for (const x of PX) {
      rohr(m, [x, dy - .02, pz], [x, yb + .02, pz], .1, .09, 7, stange, ART.RINDE);
      for (const s of [-1, 1]) if ((s < 0 && x > PX[0]) || (s > 0 && x < PX[3])) rohr(m, [x, yb - .48, pz], [x + s * .48, yb, pz], .04, .04, 4, [150, 112, 78], ART.RINDE);   // Kopfbaender
      rohr(m, [x, yb - .48, pz], [x, yb, pz + .48 > zb ? zb : pz + .48], .035, .035, 4, [150, 112, 78], ART.RINDE);
    }
    m.box(pm, yb, pz, xb - xa + .3, .2, .2, [128, 94, 64], ART.BRETT);                                // Pfette vorn
    // Kletterrosen an den linken Pfosten und die Pfette entlang (im Winter Tannengirlande mit Ilexbeeren)
    { const RC = [[232, 112, 152], [196, 42, 64]];
      for (const [j, x] of [PX[0], PX[1]].entries())
        for (let y = dy + .25, i = 0; y < yb + .1; y += .17, i++) m.leaf(x + .07 * Math.sin(i * 1.9 + j * 2), y, pz - .12, 0, .3, -1, .12 + .02 * Math.sin(i * 1.3), RC[(i + j) & 1], ART.BLUMEN, (j * 71 + i * 37 + 90) & 255);
      for (let x = PX[0] - .25, i = 0; x < PX[1] + .7; x += .21, i++) if (((i * 7) % 5) < 4) m.leaf(x, yb + .06 + .05 * Math.sin(i * 2.7) - .12 * Math.sin(Math.PI * clamp((x - PX[0]) / (PX[1] - PX[0]), 0, 1)) * .8, pz - .13, 0, .3, -1, .12, RC[i & 1], ART.BLUMEN, (i * 43 + 17) & 255); }
    for (const x of [PX[0], PX[3]]) m.box(x, yb, (pz + zb) / 2, .18, .2, zb - pz, [128, 94, 64], ART.BRETT);
    // Gelaender: Handlauf, Fussleiste, Andreaskreuze aus Aesten
    const gel = (a, b) => {
      const yo = dy + .86, yu = dy + .14, L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.round(L / .95));
      rohr(m, [a[0], yo, a[1]], [b[0], yo, b[1]], .05, .05, 5, [182, 142, 100], ART.RINDE);
      rohr(m, [a[0], yu, a[1]], [b[0], yu, b[1]], .035, .035, 4, [150, 112, 78], ART.RINDE);
      const p = (t, y) => [mix(a[0], b[0], t), y, mix(a[1], b[1], t)];
      for (let i = 0; i < n; i++) { const t0 = i / n, t1 = (i + 1) / n; rohr(m, p(t0, yu), p(t1, yo), .026, .026, 4, [150, 112, 78], ART.RINDE); rohr(m, p(t0, yo), p(t1, yu), .026, .026, 4, [150, 112, 78], ART.RINDE); if (i) rohr(m, p(t0, yu), p(t0, yo), .03, .03, 4, [150, 112, 78], ART.RINDE); }
    };
    gel([PX[0], pz], [PX[1], pz]); gel([PX[1], pz], [PX[2], pz]); gel([PX[0], pz], [PX[0], zb - .06]);
    m.kind = 0;
    // Stufen hinab zum Weg, mit Wangen
    { const { sx, sw, g, n, tief } = V, hs = (dy - g) / n;
      for (let i = 0; i < n - 1; i++) { const top = dy - (i + 1) * hs; m.box(sx, g - .2, za - (i + .5) * tief, sw, top - g + .2, tief, [122, 92, 64], ART.BRETT, { top: [168, 138, 104], topArt: ART.BRETT }); }
      if (n > 1) for (const s of [-1, 1]) m.box(sx + s * (sw / 2 + .04), g - .2, za - (n - 1) * tief / 2, .08, dy - g + .1, (n - 1) * tief + .1, [104, 78, 54], ART.BRETT);
    }
    // Ziergiebel ueber der Veranda: Querdach, das aus dem Hauptdach waechst, Sonnenfaecher, cremeweisse Ortbretter, Knauf
    const ry = fl + wh, rt = ry + 1.8, ov = .65, ex = .5, zm = cz + D / 2;
    { const s = .5, ys = yb + .25, xL = xa - .25, xR = xb + .25, yr = ys + (pm - PX[0]) * s, ye = ys - (PX[0] - xL) * s, zf = za - .35, zr = z0 + 1.3;
      const Ls = Math.hypot(pm - xL, yr - ye);
      m.quad([[xL, ye, zf], [pm, yr, zf], [pm, yr, zr], [xL, ye, zr]], [-s, 1, 0], schind, ART.SCHINDEL, [[0, Ls], [0, 0], [zr - zf, 0], [zr - zf, Ls]]);
      m.quad([[pm, yr, zf], [xR, ye, zf], [xR, ye, zr], [pm, yr, zr]], [s, 1, 0], schind, ART.SCHINDEL, [[0, 0], [0, Ls], [zr - zf, Ls], [zr - zf, 0]]);
      m.box(pm, yr - .04, (zf + zr) / 2, .16, .1, zr - zf, [84, 68, 56], ART.PLAIN);                     // Firstbrett
      // Ortbretter vorn (mit Tropfnase) und Traufkanten
      for (const sg of [-1, 1]) {
        const xe = sg < 0 ? xL : xR;
        m.quad([[xe, ye - .2, zf - .02], [pm, yr - .2, zf - .02], [pm, yr + .03, zf - .02], [xe, ye + .03, zf - .02]], [0, 0, -1], creme, ART.PLAIN, [[0, 0], [1, 0], [1, 1], [0, 1]]);
        m.box(xe, ye - .34, zf + .02, .09, .2, .09, creme, ART.PLAIN);
        m.quad([[xe, ye - .16, zf], [xe, ye - .16, zr], [xe, ye + .02, zr], [xe, ye + .02, zf]], [sg, 0, 0], dach, ART.PLAIN, [[0, 0], [1, 0], [1, 1], [0, 1]]);
      }
      const gb = yb + .2, gz = za + .02;
      m.quad([[PX[0] - .12, gb, gz], [PX[3] + .12, gb, gz], [pm, yr - .1, gz], [pm, yr - .1, gz]], [0, 0, -1], [228, 206, 160], ART.FAECHER, [[PX[0] - .12 - pm, 0], [PX[3] + .12 - pm, 0], [0, yr - .1 - gb], [0, yr - .1 - gb]]);
      m.box(pm, gb - .02, gz - .03, PX[3] - PX[0] + .3, .07, .06, creme, ART.PLAIN);
      rohr(m, [pm, yr - .02, zf - .03], [pm, yr + .42, zf - .03], .045, .012, 6, creme, ART.PLAIN);   // Knauf
      m.cyl(pm, yr + .1, zf - .03, .07, .07, .08, 6, creme, ART.PLAIN);
      rohr(m, [pm, yr - .2, zf - .03], [pm, yr - .5, zf - .03], .05, .01, 6, creme, ART.PLAIN);        // Zapfen
    }
    // Lichterkette unter der Pfette: in Boegen von Pfosten zu Pfosten, bunte Birnen (Licht 10)
    { const BC = [[255, 214, 150], [255, 160, 70], [236, 76, 64], [120, 200, 110], [100, 140, 236], [255, 214, 150], [240, 120, 190]];
      let k = 0;
      for (let j = 0; j < 3; j++) {
        const a = PX[j], b = PX[j + 1], n = Math.max(3, Math.round((b - a) / .36));
        for (let i = 1; i < n; i++) { const t = i / n, x = mix(a, b, t), y = yb - .06 - .26 * 4 * t * (1 - t); m.box(x, y - .05, pz - .13, .06, .07, .06, BC[k++ % BC.length], ART.BIRNE, { slot: 10 }); }
      }
    }
    // Blumenampeln an der Pfette
    for (const [x, c1, c2] of [[xa + 1.0, [216, 76, 160], [244, 244, 236]], [xb - .55, [126, 92, 214], [236, 120, 170]]]) {
      rohr(m, [x, yb, pz - .02], [x, yb - .42, pz - .02], .01, .01, 3, eisen, ART.PLAIN);
      m.cyl(x, yb - .62, pz - .02, .09, .17, .17, 6, [120, 84, 54], ART.BRETT);
      for (let i = 0; i < 4; i++) m.leaf(x + (i - 1.5) * .09, yb - .5 - .1 * (i & 1), pz - .1, 0, .3, -1, .14, i & 1 ? c2 : c1, ART.BLUMEN, 140 + i * 31);
    }
    // Moebel: Bank an der Wand, Schaukelstuhl mit Decke, Fussmatte, Fass mit Blumen, Kuerbisse im Herbst, Blumentoepfe an den Stufen
    { m.at(cx - .45, dy, z0 - .32, 0);
      m.box(0, .42, 0, 1.4, .05, .4, [140, 100, 66], ART.BRETT);
      for (const s of [-1, 1]) m.box(s * .6, 0, 0, .08, .42, .36, [110, 80, 54], ART.PLAIN);
      m.box(0, .5, .17, 1.4, .36, .05, [140, 100, 66], ART.BRETT);
      m.kind = 2; m.box(-.25, .47, -.02, .55, .07, .34, [196, 70, 52], ART.STOFF); m.kind = 0;
      m.reset(); }
    { m.at(cx + 1.0, dy, z0 - 1.05, .45); const hz = [130, 90, 58];
      for (const s of [-.24, .24]) { let prev = null; for (let i = 0; i <= 6; i++) { const t = -1 + i / 3, p = [s, .05 + .09 * t * t, t * .42]; if (prev) rohr(m, prev, p, .025, .025, 4, hz, ART.PLAIN); prev = p; } }
      for (const s of [-.24, .24]) { rohr(m, [s, .08, -.24], [s, .45, -.21], .025, .025, 4, hz, ART.PLAIN); rohr(m, [s, .08, .24], [s, .45, .21], .025, .025, 4, hz, ART.PLAIN); }
      m.box(0, .43, 0, .54, .04, .5, hz, ART.BRETT);
      m.box(0, .47, .0, .46, .07, .44, [186, 60, 48], ART.PLAIN);
      for (let i = 0; i < 5; i++) { const x = -.2 + i * .1; rohr(m, [x, .46, .23], [x, 1.08, .4], .02, .02, 4, hz, ART.PLAIN); }
      for (const s of [-.27, .27]) { rohr(m, [s, .46, .23], [s, 1.12, .41], .028, .028, 4, hz, ART.PLAIN); rohr(m, [s, .7, -.22], [s, .72, .3], .028, .028, 4, hz, ART.PLAIN); }
      rohr(m, [-.29, 1.1, .41], [.29, 1.1, .41], .035, .035, 4, hz, ART.PLAIN);
      m.kind = 1; m.quad([[-.2, 1.04, .38], [.2, 1.04, .38], [.22, .58, .28], [-.22, .58, .28]], [0, .25, -1], [52, 96, 136], ART.STOFF, [[0, 0], [.44, 0], [.44, .48], [0, .48]]); m.kind = 0;
      m.reset(); }
    m.kind = 1; m.quad([[cx + 2.4, dy + .012, z0 - .9], [cx + 3.2, dy + .012, z0 - .9], [cx + 3.2, dy + .012, z0 - .35], [cx + 2.4, dy + .012, z0 - .35]], [0, 1, 0], [120, 70, 44], ART.STOFF, [[0, 0], [.8, 0], [.8, .55], [0, .55]]); m.kind = 0;
    { const x = xb - .45, z = z0 - .45; m.cyl(x, dy, z, .26, .3, .52, 8, [118, 84, 56], ART.BRETT); for (const yy of [.1, .42]) m.cyl(x, dy + yy, z, .29, .29, .04, 8, eisen, ART.PLAIN, { open: true });
      for (let i = 0; i < 5; i++) m.leaf(x + (i - 2) * .1, dy + .62 + .05 * (i & 1), z - .15, 0, .4, -1, .15, i & 1 ? [250, 248, 240] : [92, 120, 220], ART.BLUMEN, 60 + i * 23); }
    for (const [x, y, z, r] of [[V.sx - .62, dy, za + .3, .17], [V.sx - .95, dy, za + .45, .12], [V.sx + .66, dy, za + .28, .15]]) {
      rohr(m, [x, y, z], [x, y + r * .55, z], r * .62, r, 8, [214, 104, 34], ART.KUERBIS); rohr(m, [x, y + r * .55, z], [x, y + r * 1.1, z], r, r * .62, 8, [214, 104, 34], ART.KUERBIS);
      twig(m, [x, y + r * 1.05, z], [x + .03, y + r * 1.4, z - .02], .03, [90, 110, 50], ART.KUERBIS);
    }
    { const { sx, sw, g } = V; for (const s of [-1, 1]) { const x = sx + s * (sw / 2 + .32), z = za - .3, gg = H0(x, z);
      m.cyl(x, gg - .02, z, .13, .18, .3, 7, [176, 92, 62], ART.PLAIN);
      for (let i = 0; i < 3; i++) m.leaf(x + (i - 1) * .1, gg + .42 + .04 * (i & 1), z - .05, 0, .4, -1, .16, s < 0 ? [230, 60, 64] : [244, 200, 60], ART.BLUMEN, 200 + i * 17 + s * 9); } void g; }

    /* ----- Dach ----- */
    m.quad([[x0 - ex, ry - .38, z0 - ov], [x1 + ex, ry - .38, z0 - ov], [x1 + ex, rt, zm], [x0 - ex, rt, zm]], [0, .8, -.6], schind, ART.SCHINDEL, [[0, 3.4], [9, 3.4], [9, 0], [0, 0]]);
    m.quad([[x1 + ex, ry - .38, z1 + ov], [x0 - ex, ry - .38, z1 + ov], [x0 - ex, rt, zm], [x1 + ex, rt, zm]], [0, .8, .6], schind, ART.SCHINDEL, [[0, 3.4], [9, 3.4], [9, 0], [0, 0]]);
    m.box(cx, rt - .05, zm, 9 + 2 * ex, .11, .26, [84, 68, 56], ART.PLAIN);                            // Firstbrett
    for (const s of [-1, 1]) {
      const z = s < 0 ? z0 - ov : z1 + ov;
      m.quad([[x0 - ex, ry - .56, z], [x1 + ex, ry - .56, z], [x1 + ex, ry - .38, z], [x0 - ex, ry - .38, z]], [0, 0, s], dach, ART.PLAIN, [[0, 0], [1, 0], [1, 1], [0, 1]]);
    }
    for (const [xg, s] of [[x0, -1], [x1, 1]]) {
      m.quad([[xg, ry, z0], [xg, ry, z1], [xg, rt - .1, zm], [xg, rt - .1, zm]], [s, 0, 0], [128, 92, 62], ART.BRETT, [[0, 0], [D, 0], [D / 2, 1.7], [D / 2, 1.7]]);
      for (const zz of [[z0 - ov, zm], [z1 + ov, zm]]) {
        const ya = ry - .38, za_ = zz[0];
        m.quad([[xg + s * ex, ya - .04, za_], [xg + s * ex, rt - .02, zm], [xg + s * ex, rt + .17, zm], [xg + s * ex, ya + .17, za_]], [s, 0, 0], creme, ART.PLAIN, [[0, 0], [1, 0], [1, 1], [0, 1]]);
      }
      m.box(xg + s * ex, ry - .56, z0 - ov, .08, .26, .08, creme, ART.PLAIN);
      m.box(xg + s * ex, ry - .56, z1 + ov, .08, .26, .08, creme, ART.PLAIN);
    }
    // Rundfenster im linken Giebel (Dachboden)
    { m.at(x0, 0, zm, -Math.PI / 2); const yc = ry + .62;
      m.kind = 0; m.quad([[-.24, yc - .24, -.03], [.24, yc - .24, -.03], [.24, yc + .24, -.03], [-.24, yc + .24, -.03]], [0, 0, -1], [60, 70, 80], ART.FENSTER, [[0, 0], [1, 0], [1, 1], [0, 1]], 0);
      for (let i = 0; i < 10; i++) { const a = i / 10 * TAU, b = (i + 1) / 10 * TAU; rohr(m, [Math.cos(a) * .3, yc + Math.sin(a) * .3, -.05], [Math.cos(b) * .3, yc + Math.sin(b) * .3, -.05], .045, .045, 4, creme, ART.PLAIN); }
      m.reset(); }
    // Gaube ueber dem linken Fenster: Schindelwaende, eigenes Satteldach, Fenster mit Vorhang (Licht 12) und Blumenkasten
    { const xd = cx - 2.4, hd = .75, zg = z0 + .45, k = (rt - ry + .38) / (zm - z0 + ov), yg = ry - .38 + (zg - z0 + ov) * k;
      const yw = yg + .78, s2 = .72, yp = yw + hd * s2;
      m.box(xd, yg - .25, (zg + zm) / 2, 2 * hd, yw - yg + .25, zm - zg, [146, 114, 84], ART.SCHINDEL, { offen: true });
      m.quad([[xd - hd, yw, zg], [xd + hd, yw, zg], [xd, yp, zg], [xd, yp, zg]], [0, 0, -1], [146, 114, 84], ART.SCHINDEL, [[0, 0], [2 * hd, 0], [hd, yp - yw], [hd, yp - yw]]);
      const eL = xd - hd - .2, Ld = Math.hypot(hd + .2, (hd + .2) * s2), zf = zg - .28;
      m.quad([[eL, yp - (hd + .2) * s2, zf], [xd, yp + .03, zf], [xd, yp + .03, zm], [eL, yp - (hd + .2) * s2, zm]], [-s2, 1, 0], schind, ART.SCHINDEL, [[0, Ld], [0, 0], [zm - zf, 0], [zm - zf, Ld]]);
      m.quad([[xd, yp + .03, zf], [xd + hd + .2, yp - (hd + .2) * s2, zf], [xd + hd + .2, yp - (hd + .2) * s2, zm], [xd, yp + .03, zm]], [s2, 1, 0], schind, ART.SCHINDEL, [[0, 0], [0, Ld], [zm - zf, Ld], [zm - zf, 0]]);
      for (const sg of [-1, 1]) m.quad([[xd + sg * (hd + .2), yp - (hd + .2) * s2 - .14, zf - .01], [xd, yp - .11, zf - .01], [xd, yp + .05, zf - .01], [xd + sg * (hd + .2), yp - (hd + .2) * s2 + .02, zf - .01]], [0, 0, -1], creme, ART.PLAIN, [[0, 0], [1, 0], [1, 1], [0, 1]]);
      rohr(m, [xd, yp + .02, zf - .02], [xd, yp + .3, zf - .02], .03, .008, 5, creme, ART.PLAIN);
      m.at(0, 0, zg, 0); fenster(xd - .3, xd + .3, yg + .14, yg + .66, 12, { laden: false, kasten: false, vorhang: [236, 226, 204] }); m.reset();
    }
    // Kamin aus Feldsteinen mit Kragen, Abdeckplatte und Tonaufsatz
    const kx = O.kamin[0], kz = O.kamin[2];
    m.box(kx, ry, kz, .84, rt + .78 - ry, .84, [128, 120, 112], ART.STEIN);
    m.box(kx, rt + .62, kz, .98, .1, .98, [108, 102, 96], ART.STEIN);
    m.box(kx, rt + .78, kz, .94, .1, .94, [96, 92, 88], ART.PLAIN);
    m.cyl(kx, rt + .88, kz, .13, .11, .3, 7, [168, 92, 62], ART.PLAIN, { open: true });
    O.kamin[1] = rt + 1.22; O.kaminFertig = true; O.first = [x0 + .7, rt + .02, zm];                             // absolute Hoehe der Rauchquelle
    // Holzstapel unter dem Vordach an der linken Seite, Hackklotz mit Axt, Regentonne
    { const gw = Math.min(H0(x0 - .55, cz + 1), H0(x0 - .55, cz + 3.6)); m.box(x0 - .55, gw - .1, cz + 2.3, .5, fl + 1.2 - gw, 2.6, [176, 140, 96], ART.HIRN, { top: [110, 84, 60], topArt: ART.RINDE, seite: [176, 140, 96] }); }
    { const gh = H0(x0 - 1.05, cz), X = x0 - 1.05; rohr(m, [X, gh - .1, cz], [X, gh + .5, cz], .28, .27, 7, [120, 92, 66], ART.RINDE, { deckel: true, dart: ART.HIRN, dcol: [180, 148, 106] });
      rohr(m, [X + .05, gh + .52, cz - .04], [X - .3, gh + .86, cz - .22], .022, .02, 4, [176, 138, 90], ART.PLAIN);
      m.at(X + .04, gh + .5, cz - .03, .55); m.box(0, 0, 0, .18, .07, .04, [96, 96, 100], ART.LACK); m.reset(); }
    { const gt = H0(x1 + .5, z0 + .4); rohr(m, [x1 + .5, gt - .05, z0 + .4], [x1 + .5, gt + .95, z0 + .4], .32, .34, 8, [74, 92, 70], ART.LACK, { deckel: true, dcol: [40, 52, 56] }); }
    // Trittsteine von den Stufen zum Steg
    { const P = PFADE[1]; let s = .5, i = 0;
      const Lw = []; for (let j = 0; j < P.length - 1; j++) Lw.push(Math.hypot(P[j + 1][0] - P[j][0], P[j + 1][1] - P[j][1]));
      const tot = Lw.reduce((a, b) => a + b, 0);
      while (s < tot - .8) {
        let j = 0, r = s; while (r > Lw[j]) { r -= Lw[j]; j++; }
        const t = r / Lw[j], X = mix(P[j][0], P[j + 1][0], t) + .18 * Math.sin(i * 2.7), Z = mix(P[j][1], P[j + 1][1], t) + .14 * Math.cos(i * 1.9);
        const c = [150, 144, 132].map(v => v * (.9 + .12 * Math.sin(i * 3.1)) | 0);
        fels(m, X, H0(X, Z) - .03, Z, .27 + .05 * Math.sin(i * 1.3), .06, .22 + .04 * Math.cos(i * 2.2), 900 + i, c);
        s += .82 + .14 * Math.sin(i * 4.3); i++;
      }
      // Wegleuchten: kleine Laternen mit Kupferhut auf Eisenstaeben, abwechselnd links und rechts des Pfads; glimmen mit den Steglaternen (Licht 13)
      O.wegLichter = [];
      for (let k = 0, sl = 1.5; sl < tot - .6; k++, sl += 3.1) {
        let j = 0, r = sl; while (r > Lw[j]) { r -= Lw[j]; j++; }
        const t = r / Lw[j], dx = P[j + 1][0] - P[j][0], dz = P[j + 1][1] - P[j][1], L = Math.hypot(dx, dz), sd = k % 2 ? .62 : -.62;
        const X = mix(P[j][0], P[j + 1][0], t) - dz / L * sd, Z = mix(P[j][1], P[j + 1][1], t) + dx / L * sd, g = H0(X, Z), hl = .44;
        const ei = [42, 40, 38], ku = [86, 146, 120];
        rohr(m, [X, g - .1, Z], [X, g + hl, Z], .022, .018, 5, ei, ART.LACK);
        m.box(X, g + hl, Z, .12, .015, .12, ei, ART.LACK);
        m.box(X, g + hl + .015, Z, .09, .11, .09, [255, 214, 150], ART.BIRNE, { slot: 13 });
        for (const [ax, az] of [[-.045, -.045], [.045, -.045], [-.045, .045], [.045, .045]]) m.box(X + ax, g + hl + .015, Z + az, .015, .11, .015, ei, ART.LACK);
        m.cyl(X, g + hl + .125, Z, .11, .015, .08, 6, ku, ART.LACK);
        m.box(X, g + hl + .2, Z, .02, .03, .02, ku, ART.LACK);
        O.wegLichter.push([X, g + hl + .07, Z, g]);
      }
    }
  };
  const steg = m => {
    const [xa, xb] = O.stegX, z = O.stegZ, top = O.stegH, B = 1.55;
    m.reset();
    m.box((xa + xb) / 2, top - .16, z, xb - xa, .16, B, [136, 112, 88], ART.BRETT, { top: [168, 150, 128], topArt: ART.BRETT });
    m.box((xa + xb) / 2, top - .3, z - B / 2 + .08, xb - xa, .14, .1, [92, 74, 58], ART.PLAIN);
    m.box((xa + xb) / 2, top - .3, z + B / 2 - .08, xb - xa, .14, .1, [92, 74, 58], ART.PLAIN);
    for (let i = 0; ; i++) {
      const X = xa + .4 + i * 2.6; if (X > xb - .5) break;
      for (const s of [-1, 1]) rohr(m, [X, -.6, z + s * (B / 2 - .1)], [X, top + (i === 0 ? .22 : -.02), z + s * (B / 2 - .1)], .12, .115, 6, [98, 80, 64], ART.RINDE, { deckel: true, dart: ART.HIRN, dcol: [150, 126, 98] });
    }
    // Leiter am Ende
    for (const s of [-.28, .28]) rohr(m, [xa - .08, -.8, z + s], [xa - .08, top + .55, z + s], .035, .035, 5, [170, 172, 176], ART.LACK);
    for (let k = 0; k < 4; k++) rohr(m, [xa - .08, top - .3 - k * .33, z - .28], [xa - .08, top - .3 - k * .33, z + .28], .025, .025, 4, [170, 172, 176], ART.LACK);
    // Uebergang zum Land
    const gx = xb + .9; m.box(gx, Math.max(H0(gx, z) - .3, 0), z, 1.8, Math.max(top - Math.max(H0(gx, z) - .3, 0), .2), 1.4, [128, 120, 110], ART.STEIN);
    // Ruderboot am Steg
    m.at(O.boot[0], 0, O.boot[1], .03); rumpf(m, 4.1, 1.32, .44, [196, 74, 56], [150, 118, 84], { y0: -.2 });
    m.box(.2, .04, 0, .32, .06, 1.2, [150, 118, 84], ART.BRETT); m.box(-1.1, .04, 0, .3, .06, .9, [150, 118, 84], ART.BRETT);
    rohr(m, [-1.3, .22, -.3], [1.2, .14, .25], .03, .03, 4, [196, 172, 130], ART.PLAIN);
    m.reset();
    // Kajak auf dem Steg, kieloben
    m.at(62.2, top + .02, z + .35, .02); rumpf(m, 3.6, .62, .22, [226, 182, 52], [60, 60, 60], { kopf: true, y0: .24, spitz: 1.6, spring: .05, tief: .02, bord: [40, 40, 40] }); m.reset();
    const eisen = [38, 36, 34], zv = z - B / 2;
    // Laternenpfosten an beiden Enden des Stegs, Glas leuchtet abends (Licht 13); Spiegelbild im Wasser
    for (const [X, kurz] of [[xa + .22, false], [xb - .55, true]]) {
      const H = kurz ? 1.45 : 1.75;
      rohr(m, [X, -.4, zv + .05], [X, top + H, zv + .05], .07, .06, 6, [110, 88, 66], ART.RINDE, { deckel: true, dart: ART.PLAIN, dcol: [150, 126, 98] });
      rohr(m, [X, top + H - .12, zv + .05], [X, top + H - .04, zv - .32], .02, .02, 4, eisen, ART.PLAIN);
      const lx = X, ly = top + H - .44, lz = zv - .3;
      rohr(m, [lx, ly + .34, lz], [lx, ly + .26, lz], .008, .008, 3, eisen, ART.PLAIN);
      m.box(lx, ly, lz, .15, .02, .15, eisen, ART.PLAIN);
      m.box(lx, ly + .02, lz, .12, .2, .12, [255, 222, 160], ART.BIRNE, { slot: 13 });
      for (const [ax, az] of [[-.065, -.065], [.065, -.065], [-.065, .065], [.065, .065]]) m.box(lx + ax, ly + .02, lz + az, .02, .2, .02, eisen, ART.PLAIN);
      m.cyl(lx, ly + .22, lz, .12, .02, .1, 4, eisen, ART.PLAIN, { off: .5 });
    }
    O.stegLaterne = [[xa + .22, top + 1.75 - .34, zv - .3], [xb - .55, top + 1.45 - .34, zv - .3]];
    // Mit der Kettensaege geschnitzter Schwarzbaer am landseitigen Stegende, sitzend auf einer Stammscheibe: dunkel geflammt, Bauch, Schnauze
    // und Sohlen hell abgebuerstet, runde Ohren, Knopfaugen; die rechte Tatze haelt eine Laterne zum See hin, die mit den Steglaternen glimmt (Licht 13)
    { const X = xb - .62, Z = z + B / 2 - .32, rot = -.32, dk = [74, 48, 32], hl = [188, 138, 88], sw = [24, 20, 18], C = Math.cos(rot), S = Math.sin(rot);
      const F = { art: ART.RINDE, lo: .9, hi: 1.08 };
      m.at(X, top, Z, rot);
      m.cyl(0, 0, 0, .3, .28, .1, 10, [150, 112, 76], ART.RINDE, { top: [186, 150, 108], topArt: ART.HIRN });
      m.kind = 5;
      for (const s of [-1, 1]) { fels(m, s * .14, .27, .04, .16, .17, .19, 1301 + s, dk, F); fels(m, s * .17, .16, -.17, .075, .06, .1, 1311 + s, dk, F); fels(m, s * .17, .16, -.255, .045, .045, .02, 1315 + s, hl, F); }
      fels(m, 0, .55, 0, .24, .3, .19, 1321, dk, F);
      fels(m, 0, .5, -.12, .15, .2, .09, 1322, hl, F);
      fels(m, 0, .93, -.05, .17, .15, .16, 1323, dk, F);
      fels(m, 0, .89, -.2, .08, .065, .09, 1324, hl, F);
      for (const s of [-1, 1]) { fels(m, s * .125, 1.05, -.03, .06, .06, .04, 1331 + s, dk, F); fels(m, s * .125, 1.05, -.06, .032, .034, .012, 1335 + s, hl, F); }
      rohr(m, [-.13, .68, -.08], [-.1, .16, -.17], .075, .062, 6, dk, ART.RINDE);
      fels(m, -.1, .15, -.19, .07, .05, .07, 1341, dk, F);
      rohr(m, [.18, .7, -.05], [.3, .78, -.21], .075, .062, 6, dk, ART.RINDE);
      fels(m, .31, .79, -.23, .065, .06, .065, 1342, dk, F);
      m.kind = 0;
      m.box(0, .875, -.3, .06, .045, .035, sw, ART.LACK);
      for (const s of [-1, 1]) m.box(s * .068, .955, -.19, .03, .03, .02, sw, ART.LACK);
      const lx = .32, lz = -.25, ly = .5;
      twig(m, [lx, .77, lz], [lx, ly + .21, lz], .012, eisen, ART.PLAIN);
      m.box(lx, ly, lz, .11, .015, .11, eisen, ART.PLAIN);
      m.box(lx, ly + .015, lz, .08, .11, .08, [255, 218, 154], ART.BIRNE, { slot: 13 });
      for (const [ax, az] of [[-.04, -.04], [.04, -.04], [-.04, .04], [.04, .04]]) m.box(lx + ax, ly + .015, lz + az, .016, .11, .016, eisen, ART.PLAIN);
      m.cyl(lx, ly + .125, lz, .085, .012, .07, 4, eisen, ART.PLAIN, { off: .5 });
      m.reset();
      O.baerLaterne = [X + lx * C - lz * S, top + ly + .07, Z + lx * S + lz * C]; }
    // Rettungsring an einem Pfahl, rot-weiss
    { const X = xa + .4 + 2 * 2.6, yc = top + .42, zr = zv - .1;
      rohr(m, [X, top - .1, zr + .08], [X, top + .82, zr + .08], .05, .05, 5, [120, 96, 72], ART.RINDE, { deckel: true, dart: ART.PLAIN, dcol: [160, 132, 100] });
      for (let i = 0; i < 12; i++) { const a = i / 12 * TAU, b = (i + 1) / 12 * TAU, c = Math.floor(i / 1.5) % 2 ? [236, 234, 228] : [206, 44, 40];
        rohr(m, [X + Math.cos(a) * .25, yc + Math.sin(a) * .25, zr], [X + Math.cos(b) * .25, yc + Math.sin(b) * .25, zr], .065, .065, 6, c, ART.LACK); }
    }
    // Fender zwischen Boot und Steg, Festmacher vom Bug und Heck
    for (const X of [58.5, 60.0]) { rohr(m, [X, top - .1, zv - .02], [X, top - .3, zv - .04], .008, .008, 3, [200, 190, 160], ART.PLAIN); rohr(m, [X, top - .3, zv - .05], [X, top - .62, zv - .05], .075, .075, 7, [232, 232, 226], ART.LACK, { deckel: true }); }
    rohr(m, [61.2, .2, 77.5], [60.6, top + .05, zv + .1], .018, .018, 3, [214, 196, 150], ART.PLAIN);
    rohr(m, [57.2, .22, 77.25], [58.0, top + .05, zv + .1], .018, .018, 3, [214, 196, 150], ART.PLAIN);
    // Tauwerk, Eimer und Angelkasten
    m.cyl(64.4, top, z + .4, .21, .21, .05, 9, [200, 180, 134], ART.PLAIN); m.cyl(64.4, top + .05, z + .4, .1, .1, .006, 7, [120, 104, 76], ART.PLAIN);
    m.cyl(57.6, top, z + .5, .13, .16, .26, 8, [156, 160, 164], ART.LACK, { open: true }); m.cyl(57.6, top + .02, z + .5, .12, .12, .2, 8, [70, 72, 74], ART.PLAIN);
    m.at(58.3, top, z + .45, .3); m.box(0, 0, 0, .42, .2, .22, [46, 98, 74], ART.LACK); m.box(0, .2, 0, .12, .03, .03, [200, 200, 196], ART.LACK); m.reset();
    // Badefloss draussen vor dem Steg (nur Mai bis Oktober, Flag 4): Bretterdeck auf blauen Faessern, Chromleiter zur Stegseite, Ankerboje
    { const x = 47.6, zf = 73.4, dy = .36; m.fl = 4; m.at(x, 0, zf, .18);
      m.box(0, dy - .08, 0, 2.5, .08, 2.5, [178, 168, 150], ART.BRETT, { top: [210, 202, 184], topArt: ART.BRETT });
      for (const s of [-1, 1]) { m.box(0, dy - .2, s * 1.12, 2.5, .12, .14, [112, 94, 76], ART.PLAIN); m.box(s * 1.12, dy - .2, 0, .14, .12, 2.3, [112, 94, 76], ART.PLAIN); }
      for (const sx of [-.72, .72]) rohr(m, [sx, .02, -1.08], [sx, .02, 1.08], .27, .27, 10, [46, 92, 148], ART.LACK, { deckel: true, dcol: [60, 110, 168] });
      for (const s of [-.27, .27]) {
        rohr(m, [1.17, dy, s], [1.17, dy + .58, s], .022, .022, 5, [206, 210, 214], ART.LACK);
        rohr(m, [1.17, dy + .58, s], [1.34, dy + .64, s], .022, .022, 5, [206, 210, 214], ART.LACK);
        rohr(m, [1.34, dy + .64, s], [1.45, dy + .5, s], .022, .022, 5, [206, 210, 214], ART.LACK);
        rohr(m, [1.45, dy + .5, s], [1.45, -.6, s], .022, .022, 5, [206, 210, 214], ART.LACK);
      }
      for (const y of [.12, -.22]) rohr(m, [1.45, y, -.27], [1.45, y, .27], .02, .02, 4, [206, 210, 214], ART.LACK);
      m.reset(); m.fl = 4;
      m.cyl(45.1, -.05, 71.6, .15, .13, .24, 8, [238, 236, 230], ART.LACK); m.cyl(45.1, .1, 71.6, .155, .155, .06, 8, [226, 108, 40], ART.LACK);
      m.fl = 0;
      O.floss = [x, zf, dy]; }
  };
  const lager = m => {
    m.reset();
    // Picknicktisch
    { const [x, z] = O.tisch, g = H0(x, z); m.at(x, g, z, 0);
      m.box(0, .72, 0, 1.9, .06, .8, [152, 120, 86], ART.BRETT, { top: [168, 136, 100] });
      for (const s of [-1, 1]) m.box(0, .42, s * .66, 1.9, .05, .28, [140, 108, 76], ART.BRETT);
      for (const sx of [-.72, .72]) for (const s of [-1, 1]) { twig(m, [sx, -.05, s * .78], [sx, .74, 0], .09, [110, 82, 58], ART.PLAIN); }
      m.reset(); }
    // Feuerstelle: Steinring, Asche, Sitzstaemme
    { const [x, z] = O.feuer, g = H0(x, z);
      for (let i = 0; i < 12; i++) { const a = i / 12 * TAU, r = .72; fels(m, x + Math.cos(a) * r, g + .04, z + Math.sin(a) * r, .17, .13, .15, 700 + i, [124, 118, 110]); }
      m.quad([[x - .55, g + .03, z - .55], [x + .55, g + .03, z - .55], [x + .55, g + .03, z + .55], [x - .55, g + .03, z + .55]], [0, 1, 0], [56, 52, 48], ART.ASCHE, [[-.55, -.55], [.55, -.55], [.55, .55], [-.55, .55]]);
      rohr(m, [x - 1.55, H0(x - 1.5, z + .7) + .2, z + .2], [x - 1.45, H0(x - 1.5, z + .7) + .2, z + 1.3], .21, .2, 7, [104, 82, 62], ART.RINDE, { deckel: true, dart: ART.HIRN, dcol: [184, 150, 110] });
      rohr(m, [x + 1.5, H0(x + 1.5, z + .5) + .2, z], [x + 1.6, H0(x + 1.5, z + .5) + .2, z + 1.1], .2, .19, 7, [104, 82, 62], ART.RINDE, { deckel: true, dart: ART.HIRN, dcol: [184, 150, 110] }); }
    // Holzschuppen: Stapel unter einem Satteldach mit bemoosten Schindeln, Laterne an der Ecke, Buegelsaege, Hackklotz mit Axt
    { const [x, z] = O.holzL, g = H0(x, z); m.at(x, g, z, .5);
      m.box(0, 0, 0, 2.1, 1.2, .6, [176, 140, 96], ART.HIRN, { top: [104, 80, 58], topArt: ART.RINDE, seite: [176, 140, 96] });
      m.box(-.3, 1.2, .04, 1.25, .19, .5, [168, 132, 90], ART.HIRN, { top: [100, 78, 56], topArt: ART.RINDE });
      const pf = [104, 82, 62], PX = 1.2, PZ = .42, ye = 1.62, yr = 2.3, ox = 1.47, oz = .74;
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) rohr(m, [sx * PX, -.15, sz * PZ], [sx * PX, ye, sz * PZ], .065, .058, 6, pf, ART.RINDE);
      for (const sz of [-1, 1]) m.box(0, ye - .12, sz * PZ, 2 * PX + .22, .13, .11, pf, ART.RINDE);
      for (const sx of [-1, 1]) m.tri([[sx * PX, ye, -PZ - .06], [sx * PX, ye, PZ + .06], [sx * PX, yr - .04, 0]], [sx, 0, 0], [150, 118, 84], ART.BRETT, [[0, 0], [.96, 0], [.48, .68]]);
      m.kind = 1;
      m.quad([[-ox, ye - .1, -oz], [ox, ye - .1, -oz], [ox, yr, 0], [-ox, yr, 0]], [0, .72, -.7], [112, 98, 84], ART.SCHINDEL, [[0, 0], [2 * ox, 0], [2 * ox, 1.02], [0, 1.02]]);
      m.quad([[ox, ye - .1, oz], [-ox, ye - .1, oz], [-ox, yr, 0], [ox, yr, 0]], [0, .72, .7], [112, 98, 84], ART.SCHINDEL, [[0, 0], [2 * ox, 0], [2 * ox, 1.02], [0, 1.02]]);
      m.kind = 0;
      m.box(0, yr - .05, 0, 2 * ox + .06, .08, .16, [86, 76, 66], ART.PLAIN);
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) twig(m, [sx * ox, ye - .13, sz * oz], [sx * ox, yr + .02, 0], .09, [126, 96, 68], ART.BRETT);
      // Sturmlaterne am vorderen rechten Pfosten (leuchtet mit der Lagerkette, Slot 11)
      { const lx = PX + .16, lz = -PZ - .05, ly = ye - .5;
        twig(m, [PX + .03, ye - .25, lz], [lx, ye - .25, lz], .03, [40, 40, 38], ART.PLAIN); twig(m, [lx, ye - .25, lz], [lx, ly + .26, lz], .015, [40, 40, 38], ART.PLAIN);
        m.box(lx, ly, lz, .13, .03, .13, [44, 52, 46], ART.LACK); m.box(lx, ly + .03, lz, .1, .14, .1, [255, 190, 110], ART.BIRNE, { slot: 11 }); m.box(lx, ly + .17, lz, .14, .05, .14, [44, 52, 46], ART.LACK); }
      // Buegelsaege an der rechten Seite unter dem Dach
      { const sx = PX + .08, S = [150, 116, 80];
        for (const s of [-1, 1]) twig(m, [sx, .98, s * .34], [sx, 1.4, s * .3], .045, S, ART.PLAIN);
        twig(m, [sx, 1.2, -.32], [sx, 1.2, .32], .035, S, ART.PLAIN);
        twig(m, [sx, 1.0, -.36], [sx, 1.0, .36], .05, [190, 194, 198], ART.LACK);
        twig(m, [sx, 1.39, -.3], [sx, 1.39, .3], .012, [214, 200, 160], ART.PLAIN); }
      // Hackklotz mit Axt, Spaltholz daneben
      rohr(m, [1.85, -.1, .25], [1.85, .48, .25], .25, .24, 7, [110, 86, 62], ART.RINDE, { deckel: true, dart: ART.HIRN, dcol: [184, 150, 110] });
      twig(m, [1.8, .5, .25], [2.08, .9, .38], .05, [168, 128, 84], ART.PLAIN);
      m.box(1.78, .44, .25, .16, .1, .05, [70, 72, 76], ART.LACK);
      for (const [px, pz, a] of [[1.55, -.35, .3], [2.2, -.15, -.5], [2.0, .62, 1.2]]) rohr(m, [px, .07, pz], [px + .34 * Math.cos(a), .09, pz + .34 * Math.sin(a)], .07, .07, 3, [188, 152, 106], ART.HIRN);
      m.reset(); }
    // Schwengelpumpe am Weg zum Strand: rot lackiert, Steinsockel, Blecheimer unter dem Auslauf
    { const x = -50.6, z = 48.7, g = H0(x, z); m.at(x, g, z, Math.PI / 2);
      const rp = [156, 56, 40], dk = [38, 34, 32];
      m.box(0, -.17, 0, .64, .26, .64, [138, 132, 122], ART.STEIN);
      rohr(m, [0, .05, 0], [0, .5, 0], .05, .045, 7, rp, ART.LACK);
      rohr(m, [0, .48, 0], [0, 1.02, 0], .088, .08, 8, rp, ART.LACK, { deckel: true });
      m.cyl(0, .48, 0, .11, .1, .05, 8, dk, ART.LACK); m.cyl(0, 1.0, 0, .105, .1, .05, 8, dk, ART.LACK);
      rohr(m, [0, .88, -.05], [0, .82, -.3], .034, .028, 6, rp, ART.LACK); rohr(m, [0, .83, -.3], [0, .74, -.33], .03, .03, 5, rp, ART.LACK);
      twig(m, [0, 1.08, .06], [0, 1.3, .58], .05, dk, ART.LACK); m.box(0, 1.27, .6, .06, .07, .1, [196, 160, 72], ART.LACK);
      m.box(0, 1.05, .0, .05, .14, .05, dk, ART.LACK);
      m.cyl(0, .09, -.4, .11, .135, .27, 8, [170, 174, 178], ART.LACK, { open: true }); m.cyl(0, .11, -.4, .1, .12, .22, 8, [58, 72, 84], ART.PLAIN);
      twig(m, [0, .36, -.53], [0, .46, -.4], .012, [120, 120, 124], ART.PLAIN); twig(m, [0, .46, -.4], [0, .36, -.27], .012, [120, 120, 124], ART.PLAIN);
      m.reset(); }
    // Camper (Bus, zweifarbig)
    { const [x, z] = O.camper, g = Math.min(H0(x - 2, z), H0(x + 2, z), H0(x, z - 1), H0(x, z + 1)); m.at(x, g, z, -.3);
      const weiss = [222, 220, 212], blau = [86, 120, 132], orange = [204, 98, 56];
      m.box(0, .34, 0, 4.9, .74, 2.0, blau, ART.LACK);
      m.box(0, 1.08, 0, 4.9, .12, 2.0, orange, ART.LACK);
      m.box(0, 1.2, 0, 4.8, 1.05, 1.96, weiss, ART.LACK);
      m.box(-.1, 2.25, 0, 4.5, .2, 1.8, weiss, ART.LACK);
      for (const s of [-1, 1]) {
        const zf = s * 1.0 + s * .015, nf = [0, 0, s];
        for (const [xa, xb, sl] of [[-2.05, -1.2, 0], [-.7, .6, 2], [1.0, 1.75, 0]]) {
          const p = [[xa, 1.38, zf], [xb, 1.38, zf], [xb, 2.02, zf], [xa, 2.02, zf]];
          if (sl === 2 && s < 0) m.quad(p, nf, [60, 70, 80], ART.FENSTER, [[0, 0], [1, 0], [1, 1], [0, 1]], 2);
          else m.quad(p, nf, [50, 58, 66], ART.PLAIN, [[0, 0], [1, 0], [1, 1], [0, 1]]);
        }
        for (const wx of [-1.55, 1.55]) rohr(m, [wx, .36, s * .86], [wx, .36, s * 1.03], .37, .37, 9, [30, 30, 32], ART.PLAIN, { deckel: true, dcol: [170, 170, 172] });
      }
      m.quad([[2.46, 1.35, -.9], [2.46, 1.35, .9], [2.46, 2.05, .9], [2.46, 2.05, -.9]], [1, 0, 0], [56, 66, 76], ART.PLAIN, [[0, 0], [1, 0], [1, 1], [0, 1]]);
      m.box(2.5, .5, 0, .08, .16, 1.9, [200, 200, 200], ART.LACK);
      m.reset();
      // Klappstuhl neben dem Bus
      m.at(x + 1.2, H0(x + 1.2, z - 2.4), z - 2.4, .6);
      m.box(0, .42, 0, .5, .05, .5, [60, 98, 132], ART.LACK); m.box(0, .45, .24, .5, .5, .05, [60, 98, 132], ART.LACK);
      for (const sx of [-.22, .22]) twig(m, [sx, 0, -.25], [sx, .45, .22], .03, [150, 150, 150], ART.PLAIN);
      m.reset(); }
    // Kanu kieloben am Strand
    { const Z = 46.9, X = aL(Z) * Z - 1.8, g = H0(X, Z), d = (aL(Z + 1) * (Z + 1) - aL(Z - 1) * (Z - 1)) / 2;
      m.at(X, g, Z, Math.atan2(1, d));
      rumpf(m, 4.6, .86, .36, [200, 64, 48], [150, 118, 84], { kopf: true, y0: .4, spitz: 1.7, spring: .18 });
      // zwei Stechpaddel lehnen am Rumpf, die orange Schwimmweste liegt obenauf (nur mit Campern)
      for (const [px, c] of [[-.9, [196, 150, 84]], [-.45, [70, 120, 150]]]) { twig(m, [px, 0, -.55], [px + .25, 1.05, -.36], .05, [176, 140, 96], ART.PLAIN); m.box(px - .02, 0, -.6, .2, .45, .05, c, ART.LACK); }
      m.fl = 2; m.box(.6, .78, 0, .5, .09, .42, [230, 112, 40], ART.STOFF); m.fl = 0;
      m.reset(); }
    // Fasssauna am Wasser: Zedernfass auf zwei Wiegen, Edelstahlbaender, bemooster Schindelsattel, Glastuer zur Seeseite
    // (Licht 15, glimmt orange an Saunaabenden), Rundfenster hinten, Blechkamin; Plattform auf Pfaehlen ueber dem Ufer mit
    // Bank, Holzkuebel und Kelle, Handtuch am Gelaender, Badeleiter in den See; Holzstapel unter dem hinteren Ende
    { const X = -44.8, Z = 58.2, rot = 2.835, c = Math.cos(rot), s = Math.sin(rot), yb = .5, R = .95, Lh = 1.2, yc = yb + R;
      const welt = (x, y, z) => [X + x * c - z * s, y, Z + x * s + z * c];
      const ced = [172, 112, 74], dk = [96, 70, 50], st = [176, 178, 180], gb = (x, z) => { const w = welt(x, 0, z); return KS.leben.boden(w[0], w[2]); };
      m.reset(); m.at(X, 0, Z, rot);
      // Plattform: von hinter dem Fass bis vor die Tuer, auf Pfaehlen
      m.box(-.55, yb - .1, 0, 3.9, .1, 2.0, [150, 118, 86], ART.BRETT, { top: [176, 146, 110] });
      for (const z of [-.95, .95]) m.box(-.55, yb - .26, z, 3.9, .16, .1, dk, ART.BRETT);
      for (const x of [-2.4, -1.1, .3, 1.3]) for (const z of [-.9, .9]) rohr(m, [x, Math.min(gb(x, z), 0) - .4, z], [x, yb - .1, z], .07, .065, 6, dk, ART.RINDE, { deckel: true, dart: ART.HIRN, dcol: [150, 126, 98] });
      // Wiegen und Fass
      for (const x of [-.75, .75]) { m.box(x, yb, 0, .16, .22, 1.5, dk, ART.BRETT); }
      rohr(m, [-Lh, yc, 0], [Lh, yc, 0], R, R, 18, ced, ART.BRETT);
      for (const x of [-Lh + .12, 0, Lh - .12]) rohr(m, [x - .025, yc, 0], [x + .025, yc, 0], R + .02, R + .02, 18, st, ART.LACK);
      // Stirnseiten: Bretterscheiben (Faecher), vorne Glastuer mit Rahmen und Griff, hinten Rundfenster
      for (const e of [-1, 1]) { const x = e * (Lh - .03);
        for (let i = 0; i < 18; i++) { const a0 = i / 18 * TAU, a1 = (i + 1) / 18 * TAU;
          m.tri([[x, yc, 0], [x, yc + Math.sin(a0) * R, Math.cos(a0) * R], [x, yc + Math.sin(a1) * R, Math.cos(a1) * R]], [e, 0, 0], [184, 126, 86], ART.BRETT, [[0, 0], [Math.cos(a0) * R, Math.sin(a0) * R], [Math.cos(a1) * R, Math.sin(a1) * R]]); } }
      { const x = -Lh - .01, za = -.3, zb = .3, ya = yb + .12, yt = yb + 1.62;
        m.quad([[x, ya, zb], [x, ya, za], [x, yt, za], [x, yt, zb]], [-1, 0, 0], [238, 150, 70], ART.FENSTER, [[0, 0], [1, 0], [1, 1], [0, 1]], 15);
        for (const z of [za, zb]) m.box(x - .02, ya, z, .05, yt - ya, .06, dk, ART.BRETT);
        m.box(x - .02, yt, 0, .05, .06, zb - za + .06, dk, ART.BRETT);
        rohr(m, [x - .06, ya + .7, za + .08], [x - .06, ya + .98, za + .08], .015, .015, 4, st, ART.LACK); }
      { const x = Lh + .01; m.kind = 0;
        m.quad([[x, yc - .22, -.22], [x, yc - .22, .22], [x, yc + .22, .22], [x, yc + .22, -.22]], [1, 0, 0], [238, 150, 70], ART.FENSTER, [[0, 0], [1, 0], [1, 1], [0, 1]], 15);
        for (let i = 0; i < 12; i++) { const a = i / 12 * TAU, b = (i + 1) / 12 * TAU; rohr(m, [x + .02, yc + Math.sin(a) * .27, Math.cos(a) * .27], [x + .02, yc + Math.sin(b) * .27, Math.cos(b) * .27], .04, .04, 4, dk, ART.BRETT); } }
      // Schindelsattel oben, leicht bemoost
      m.kind = 1;
      for (let i = 0; i < 5; i++) { const a0 = Math.PI * (.24 + i * .104), a1 = Math.PI * (.24 + (i + 1) * .104), r = R + .07;
        const p0 = [Math.cos(a0) * r, yc + Math.sin(a0) * r], p1 = [Math.cos(a1) * r, yc + Math.sin(a1) * r], am = (a0 + a1) / 2;
        m.quad([[-Lh - .12, p0[1], p0[0]], [Lh + .12, p0[1], p0[0]], [Lh + .12, p1[1], p1[0]], [-Lh - .12, p1[1], p1[0]]], [0, Math.sin(am), Math.cos(am)], [116, 98, 80], ART.SCHINDEL, [[0, 0], [2.6 * 1.5, 0], [2.6 * 1.5, .32 * 1.5], [0, .32 * 1.5]].map((q, k) => [q[0], q[1] + i * .48])); }
      m.kind = 0;
      // Blechkamin hinten oben mit Funkenhut
      m.cyl(.62, yc + R - .05, -.18, .075, .075, 1.05, 8, st, ART.LACK, { open: true });
      m.cyl(.62, yc + R + 1.0, -.18, .17, .03, .1, 8, [150, 150, 152], ART.LACK);
      // Bank an der Tuer, Kuebel mit Kelle, Handtuch ueber dem Gelaender, Laterne neben der Tuer
      m.box(-1.75, yb, .6, .4, .42, .7, [160, 126, 90], ART.BRETT, { top: [182, 150, 110] });
      m.cyl(-1.55, yb, -.62, .14, .17, .24, 9, [160, 112, 72], ART.BRETT);
      for (const y of [.06, .18]) m.cyl(-1.55, yb + y, -.62, .175 - y * .1, .175 - y * .1, .025, 9, st, ART.LACK, { open: true });
      twig(m, [-1.55, yb + .22, -.62], [-1.78, yb + .5, -.5], .03, [196, 160, 110], ART.PLAIN);
      for (const z of [-.95, .95]) { rohr(m, [-2.45, yb - .1, z], [-2.45, yb + .9, z], .04, .035, 5, dk, ART.RINDE); rohr(m, [-2.45, yb + .88, z], [-1.3, yb + .88, z], .03, .03, 4, dk, ART.RINDE); }
      { const G = []; for (let i = 0; i < 2; i++) { const row = []; for (let j = 0; j < 4; j++) { const x = -2.25 + j * .17; row.push([x, yb + .9 - i * .55, -.98 - .015 * i, j * .17, i * .55, 20 * i]); } G.push(row); } netz(m, G, [60, 110, 160], ART.STOFF, [0, 0, -1]); }
      m.box(-Lh - .08, yb + 1.55, -.48, .1, .14, .1, [255, 196, 120], ART.BIRNE, { slot: 15 });
      m.box(-Lh - .08, yb + 1.69, -.48, .13, .02, .13, [40, 38, 36], ART.LACK);
      // Badeleiter am Plattformende in den See
      for (const z of [-.25, .25]) { rohr(m, [-2.45, yb + .45, z], [-2.45, yb - .02, z], .022, .022, 5, st, ART.LACK); rohr(m, [-2.45, yb - .02, z], [-2.62, -.9, z], .022, .022, 5, st, ART.LACK); }
      for (let k = 0; k < 3; k++) { const t = (k + 1) / 4; rohr(m, [-2.45 - .17 * t, yb - .02 - (yb + .88) * t, -.25], [-2.45 - .17 * t, yb - .02 - (yb + .88) * t, .25], .018, .018, 4, st, ART.LACK); }
      // Holzstapel vor der Plattform, Hirnholz zur Kamera
      { const g0 = gb(.75, 1.3);
        for (let r = 0; r < 3; r++) for (let k = 0; k < 4 - r; k++) { const x = .4 + (k + r * .5) * .2, y = g0 + .07 + r * .13;
          rohr(m, [x, y, 1.08], [x + .02 * Math.sin(k * 3 + r), y, 1.52], .07, .068, 6, [128, 98, 70], ART.RINDE, { deckel: true, dart: ART.HIRN, dcol: [196, 160, 112] }); } }
      m.reset();
      O.sauna = { tuer: welt(-Lh - .15, yb + .9, 0), fenster: welt(Lh + .1, yc, 0), kamin: welt(.62, yc + R + 1.1, -.18), deck: welt(-1.8, yb + .3, 0), laterne: welt(-Lh - .08, yb + 1.6, -.48),
        yb, aussen: welt(-1.45, yb, .1), ende: welt(-2.2, yb, -.2), leiter: welt(-2.55, yb, 0), bank: welt(-1.75, yb, .6), bad: welt(-4.3, 0, .9) }; }
    lagerLeben(m);
  };
  /* Gitternetz mit Wiegen je Ecke: G[i][j] = [x, y, z, u, w, wiegen]; Normale zeigt zur Seite von 'zu' */
  const netz = (m, G, col, art, zu, slot) => {
    for (let i = 0; i < G.length - 1; i++) for (let j = 0; j < G[i].length - 1; j++) {
      const q = [G[i][j], G[i + 1][j], G[i + 1][j + 1], G[i][j + 1]];
      let n = norm(cross(sub(q[2], q[0]), sub(q[3], q[1]))); if (n[0] * zu[0] + n[1] * zu[1] + n[2] * zu[2] < 0) n = n.map(v => -v);
      for (const k of [0, 1, 2, 0, 2, 3]) { m.sway = q[k][5] || 0; m.v(q[k][0], q[k][1], q[k][2], n[0], n[1], n[2], col, art, q[k][3], q[k][4], slot || 0, 128); }
    }
    m.sway = 0;
  };
  /* Durchhaengende Leine von a nach b: Punkt bei t */
  const leine = (a, b, sag) => t => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - sag * 4 * t * (1 - t), a[2] + (b[2] - a[2]) * t];
  /* Das Lager lebt: Lichterkette, Wimpel, Haengematte, Tischdecke, Stuehle, Kuehlbox, Markise am Bus (alles nur mit Campern) */
  const lagerLeben = m => {
    m.reset(); m.fl = 2;
    const Hb = (x, z) => H0(x, z);
    // Pfosten fuer Kette und Wimpel
    const P1 = [-45.9, 52.6], P2 = [-50.9, 56.9];
    for (const [[x, z], hh] of [[P1, 2.45], [P2, 2.75]]) { const g = Hb(x, z); rohr(m, [x, g - .2, z], [x, g + hh, z], .045, .04, 5, [122, 96, 70], ART.RINDE, { deckel: true }); }
    // Lichterkette: vom Douglasienstamm ueber den Tisch zum Pfosten, bunte Kugeln (Slot 11)
    { const a = [-52.66, Hb(-53, 49.7) + 2.85, 49.86], b = [P1[0], Hb(...P1) + 2.35, P1[1]], f = leine(a, b, .5), n = 27;
      const FB = [[255, 96, 70], [255, 206, 96], [120, 222, 130], [96, 164, 255], [255, 238, 196], [236, 120, 220]];
      for (let i = 1; i < n; i++) { const t = i / n, q = f(t); m.sway = 14 * Math.sin(Math.PI * t); m.box(q[0], q[1] - .1, q[2], .075, .08, .075, FB[(i * 5) % FB.length], ART.BIRNE, { slot: 11 }); m.box(q[0], q[1] - .03, q[2], .035, .03, .035, [40, 40, 40], ART.PLAIN); }
      m.sway = 0; }
    // Wimpelkette: Baum B bis Pfosten P2, bunte Dreiecke flattern im Wind
    { const a = [-56.75, Hb(-57.1, 56.5) + 3.0, 56.55], b = [P2[0], Hb(...P2) + 2.65, P2[1]], f = leine(a, b, .38), n = 22;
      const WF = [[198, 58, 48], [226, 174, 64], [56, 140, 136], [238, 228, 204], [64, 100, 164], [100, 152, 74], [224, 122, 52]];
      for (let i = 0; i < n; i++) {
        const t0 = (i + .2) / n, t1 = (i + .8) / n, tm = (t0 + t1) / 2, q0 = f(t0), q1 = f(t1), qm = f(tm);
        const s0 = 14 * Math.sin(Math.PI * t0), s1 = 14 * Math.sin(Math.PI * t1), col = WF[i % WF.length];
        const G = [[[...q0, 0, 0, s0], [...q1, .3, 0, s1]], [[qm[0] - .01, qm[1] - .3, qm[2], .15, .3, 60], [qm[0] + .01, qm[1] - .3, qm[2], .15, .3, 60]]];
        netz(m, G, col, ART.STOFF, [0, 0, -1]);
      } }
    // Haengematte zwischen den Douglasien B und D: rot-gelb gestreift, haengt durch und wiegt sich
    { const a = [-57.44, Hb(-57.1, 56.5) + 1.55, 56.5], b = [-60.52, Hb(-61, 56.5) + 1.55, 56.5];
      const t0 = .2, t1 = .8, nL = 10, B2 = .46, G = [];
      for (let i = 0; i <= nL; i++) {
        const t = t0 + (t1 - t0) * i / nL, k = Math.sin(Math.PI * i / nL), x = a[0] + (b[0] - a[0]) * t, yc = a[1] + (b[1] - a[1]) * t - .95 * Math.sin(Math.PI * t) - .1;
        const row = [];
        for (const [dz, dy, u] of [[-B2 * (.35 + .65 * k), .16 * k + .05, 0], [-B2 * .3 * k, .02, .3], [B2 * .3 * k, .02, .6], [B2 * (.35 + .65 * k), .16 * k + .05, .9]]) row.push([x, yc + dy, a[2] + dz, u, i / nL * 2.2, 30 * k]);
        G.push(row);
      }
      m.kind = 1; netz(m, G, [196, 54, 44], ART.STOFF, [0, 1, 0]); m.kind = 0;
      for (const [e, t] of [[a, t0], [b, t1]]) { const yc = a[1] + (b[1] - a[1]) * t - .95 * Math.sin(Math.PI * t) - .1, x = a[0] + (b[0] - a[0]) * t; for (const dz of [-.16, .16]) twig(m, e, [x, yc + .06, a[2] + dz], .035, [206, 194, 160], ART.PLAIN); }
      m.box(-59.0, Hb(-59, 56.4) + .75, 56.4, .5, .12, .3, [236, 228, 208], ART.STOFF);
    }
    // Tischdecke rot kariert, Laterne, Kaffeekanne, Becher, Kuehlbox
    { const [x, z] = O.tisch, g = H0(x, z); m.at(x, g, z, 0);
      m.kind = 4; m.box(0, .78, 0, 1.98, .015, .86, [204, 52, 44], ART.STOFF);
      for (const s of [-1, 1]) { m.quad([[-.99, .6, s * .435], [.99, .6, s * .435], [.99, .795, s * .435], [-.99, .795, s * .435]], [0, 0, s], [204, 52, 44], ART.STOFF, [[0, 0], [1.98, 0], [1.98, .2], [0, .2]]); m.quad([[s * .995, .6, -.43], [s * .995, .6, .43], [s * .995, .795, .43], [s * .995, .795, -.43]], [s, 0, 0], [204, 52, 44], ART.STOFF, [[0, 0], [.86, 0], [.86, .2], [0, .2]]); }
      m.kind = 0;
      m.box(.35, .795, .05, .13, .04, .13, [40, 40, 38], ART.LACK); m.box(.35, .835, .05, .12, .15, .12, [255, 196, 120], ART.BIRNE, { slot: 11 }); m.box(.35, .985, .05, .15, .045, .15, [40, 40, 38], ART.LACK); twig(m, [.29, 1.03, .05], [.41, 1.03, .05], .02, [40, 40, 38], ART.PLAIN);
      m.cyl(-.45, .795, -.05, .08, .065, .2, 7, [58, 104, 150], ART.LACK); m.box(-.2, .795, .1, .09, .1, .09, [236, 236, 230], ART.LACK);
      m.at(x + 1.55, H0(x + 1.55, z - .35), z - .35, .25); m.box(0, 0, 0, .56, .3, .38, [200, 52, 44], ART.LACK); m.box(0, .3, 0, .58, .08, .4, [240, 240, 234], ART.LACK); m.box(0, .38, 0, .3, .03, .05, [240, 240, 234], ART.LACK);
      m.reset(); m.fl = 2; }
    // Dreibein ueber der Feuerstelle mit Kessel an der Kette
    { const [x, z] = O.feuer, g = H0(x, z), top = [x, g + 1.55, z];
      for (let i = 0; i < 3; i++) { const a = i / 3 * TAU + .5; rohr(m, [x + Math.cos(a) * .92, g - .05, z + Math.sin(a) * .92], top, .028, .022, 5, [86, 68, 50], ART.RINDE); }
      rohr(m, [x, g + 1.6, z], [x, g + .86, z], .008, .008, 3, [36, 36, 36], ART.PLAIN);
      m.cyl(x, g + .58, z, .13, .155, .14, 9, [36, 34, 32], ART.LACK, { open: true }); m.cyl(x, g + .72, z, .155, .1, .07, 9, [36, 34, 32], ART.LACK);
      m.box(x, g + .79, z, .05, .04, .05, [36, 34, 32], ART.LACK);
      for (const s of [-1, 1]) twig(m, [x + s * .15, g + .72, z], [x, g + .87, z], .014, [50, 50, 50], ART.PLAIN); }
    // Campingstuehle: gelb (Mutters Platz), rot (Kinderplatz), tuerkis
    const klapp = (x, z, rot, col, k) => {
      const g = H0(x, z); m.at(x, g, z, rot); const sc = k || 1, d = col.map(v => v * .72 | 0);
      m.box(0, .36 * sc, 0, .5 * sc, .06, .46 * sc, col, ART.LACK, { top: col });
      m.quad([[-.25 * sc, .4 * sc, .22 * sc], [.25 * sc, .4 * sc, .22 * sc], [.27 * sc, .92 * sc, .32 * sc], [-.27 * sc, .92 * sc, .32 * sc]], [0, .25, -1], col, ART.LACK, [[0, 0], [.5, 0], [.5, .5], [0, .5]]);
      for (const s of [-1, 1]) { m.box(s * .28 * sc, .6 * sc, 0, .05, .04, .46 * sc, d, ART.LACK); twig(m, [s * .26 * sc, 0, -.22 * sc], [s * .26 * sc, .62 * sc, .2 * sc], .035, [176, 176, 178], ART.PLAIN); twig(m, [s * .26 * sc, 0, .22 * sc], [s * .26 * sc, .62 * sc, -.2 * sc], .035, [176, 176, 178], ART.PLAIN); }
      m.reset(); m.fl = 2;
    };
    klapp(-45.6, 53.75, .1, [232, 182, 52]); klapp(-50.2, 55.95, .3, [204, 60, 50], .8); klapp(-44.7, 53.3, -.35, [52, 150, 150]);
    // Markise am Bus: orange-weiss gestreift, zwei Stangen, gruene Matte darunter
    { const [x, z] = O.camper, g = Math.min(H0(x - 2, z), H0(x + 2, z), H0(x, z - 1), H0(x, z + 1)); m.at(x, g, z, -.3);
      const G = []; for (const [zz, yy, w] of [[-1.02, 2.2, 0], [-1.9, 2.02, .8], [-2.5, 1.86, 1.4], [-2.56, 1.62, 1.66]]) G.push([[-1.7, yy, zz, 0, w, zz < -2.4 ? 10 : 0], [1.3, yy, zz, 3.0, w, zz < -2.4 ? 10 : 0]]);
      m.kind = 2; netz(m, G, [214, 104, 48], ART.STOFF, [0, 1, 0]); m.kind = 0;
      for (const px of [-1.6, 1.2]) twig(m, [px, 0, -2.5], [px, 1.88, -2.5], .045, [196, 196, 196], ART.PLAIN);
      m.quad([[-1.3, .03, -2.3], [.9, .03, -2.3], [.9, .03, -1.15], [-1.3, .03, -1.15]], [0, 1, 0], [70, 120, 86], ART.STOFF, [[0, 0], [2.2, 0], [2.2, 1.15], [0, 1.15]]);
      m.reset(); }
    m.fl = 0;
  };
  /* Rote Adirondack-Stuehle auf der Wiese vor der Huette */
  const stuehle = m => {
    for (const [x, z, rot] of [[72.6, 81.7, .3], [74.0, 81.3, .08]]) {
      const g = H0(x, z); m.at(x, g, z, rot);
      m.box(0, .32, 0, .62, .05, .62, [176, 58, 44], ART.BRETT);
      const lehne = [[-.28, .32, .26], [.28, .32, .26]];
      m.quad([[-.3, .34, .28], [.3, .34, .28], [.3, .95, .5], [-.3, .95, .5]], [0, .35, -.94], [176, 58, 44], ART.BRETT, [[0, 0], [.6, 0], [.6, .65], [0, .65]]);
      for (const s of [-1, 1]) m.box(s * .36, .58, 0, .1, .04, .72, [176, 58, 44], ART.BRETT);
      for (const s of [-1, 1]) for (const zz of [-.25, .2]) m.box(s * .3, 0, zz, .06, .58, .06, [150, 48, 36], ART.PLAIN);
      void lehne;
      m.reset();
    }
  };

  /* Hof rechts: Schwalbenhaus (Purpurschwalben) auf der Stange in der Wiese */
  const hof = m => {
    m.reset();
    // Schwalbenhaus: weisse Stange, zwei Stockwerke mit runden Fluglochern, rote Daecher, Sitzleisten
    { const x = 73.3, z = 79.05, g = H0(x, z), y0 = g + 3.35; m.at(x, 0, z, .12);
      rohr(m, [0, g - .3, 0], [0, y0, 0], .035, .035, 5, [226, 226, 222], ART.LACK);
      const weiss = [238, 236, 226], rot = [182, 56, 44], W2 = .62, D2 = .5;
      for (let k = 0; k < 2; k++) {
        const yy = y0 + k * .34;
        m.box(0, yy, 0, W2 + .12, .03, D2 + .12, weiss, ART.LACK);
        m.box(0, yy + .03, 0, W2, .28, D2, weiss, ART.LACK);
        for (const hx of [-.16, .16]) m.box(hx, yy + .1, -D2 / 2 - .01, .085, .1, .02, [26, 24, 30], ART.PLAIN);
        for (const hz of [-.12, .12]) m.box(-W2 / 2 - .01, yy + .1, hz, .02, .1, .085, [26, 24, 30], ART.PLAIN);
      }
      const yt = y0 + .68, yr = yt + .26;
      m.quad([[-W2 / 2 - .1, yt, -D2 / 2 - .1], [W2 / 2 + .1, yt, -D2 / 2 - .1], [W2 / 2 + .1, yr, 0], [-W2 / 2 - .1, yr, 0]], [0, .9, -.45], rot, ART.LACK, [[0, 0], [.8, 0], [.8, .4], [0, .4]]);
      m.quad([[W2 / 2 + .1, yt, D2 / 2 + .1], [-W2 / 2 - .1, yt, D2 / 2 + .1], [-W2 / 2 - .1, yr, 0], [W2 / 2 + .1, yr, 0]], [0, .9, .45], rot, ART.LACK, [[0, 0], [.8, 0], [.8, .4], [0, .4]]);
      for (const s of [-1, 1]) m.tri([[s * (W2 / 2), yt, -D2 / 2 - .02], [s * (W2 / 2), yt, D2 / 2 + .02], [s * (W2 / 2), yr - .02, 0]], [s, 0, 0], weiss, ART.LACK, [[0, 0], [.5, 0], [.25, .25]]);
      rohr(m, [0, yr - .02, 0], [0, yr + .2, 0], .015, .015, 4, [60, 60, 60], ART.PLAIN); m.box(0, yr + .2, 0, .06, .06, .06, [196, 160, 70], ART.LACK);
      m.reset();
      O.schwalbenhaus = [x, y0, z, W2, D2]; }
    // Futterstation vor der Zeder: Zedernpfosten mit gruener Glocke gegen Eichhoernchen, Brett mit Rand, Saat und Sitzstange,
    // Haeuschen mit Saatfenster und bemoostem Schindeldach unter einem Kupferfirst, Talgkorb links, roter Kolibri-Spender rechts (Mai bis Oktober, Flag 4)
    { const x = 67.9, z = 78.6, g = H0(x, z), yp = 1.55, ced = [150, 104, 70], lei = [118, 80, 54], dk = [44, 42, 40]; m.at(x, g, z, 0);
      m.box(0, -.3, 0, .09, yp + .3, .09, ced, ART.BRETT);
      m.cyl(0, .9, 0, .28, .05, .22, 12, [58, 104, 82], ART.LACK, { open: true });
      m.cyl(0, .88, 0, .285, .285, .03, 12, [44, 82, 64], ART.LACK, { open: true });
      twig(m, [-.46, yp - .1, 0], [.46, yp - .1, 0], .025, dk, ART.LACK);
      for (const s of [-1, 1]) { twig(m, [s * .46, yp - .1, 0], [s * .46, yp - .18, 0], .02, dk, ART.LACK); twig(m, [0, yp - .36, 0], [s * .3, yp - .1, 0], .018, dk, ART.LACK); }
      m.box(0, yp, 0, .58, .035, .46, ced, ART.BRETT, { top: [178, 132, 90] });
      m.box(0, yp + .035, 0, .52, .014, .4, [176, 146, 98], ART.BODEN);
      for (const s of [-1, 1]) { m.box(0, yp + .035, s * .215, .58, .04, .03, lei, ART.BRETT); m.box(s * .275, yp + .035, 0, .03, .04, .46, lei, ART.BRETT); }
      twig(m, [-.31, yp + .07, -.27], [.31, yp + .07, -.27], .016, [104, 74, 50], ART.PLAIN);
      for (const s of [-1, 1]) twig(m, [s * .29, yp + .035, -.22], [s * .3, yp + .075, -.27], .014, [104, 74, 50], ART.PLAIN);
      const hb = yp + .05, hw = .26, hd = .2, hh = .24, ye = hb + hh - .03, yr = hb + hh + .2, ox = .24, oz = .24;
      m.box(0, hb, 0, hw, hh, hd, [198, 160, 110], ART.BRETT);
      m.box(0, hb + .05, -hd / 2 - .006, .17, .14, .012, [210, 176, 118], ART.BODEN);
      for (const y of [hb + .035, hb + .19]) m.box(0, y, -hd / 2 - .009, .2, .02, .016, lei, ART.PLAIN);
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) m.box(sx * hw / 2, hb, sz * hd / 2, .022, hh, .022, lei, ART.PLAIN);
      for (const s of [-1, 1]) m.tri([[s * hw / 2, hb + hh, -hd / 2], [s * hw / 2, hb + hh, hd / 2], [s * hw / 2, yr - .02, 0]], [s, 0, 0], [198, 160, 110], ART.BRETT, [[0, 0], [.2, 0], [.1, .18]]);
      m.kind = 1;
      m.quad([[-ox, ye, -oz], [ox, ye, -oz], [ox, yr, 0], [-ox, yr, 0]], [0, .7, -.71], [128, 92, 70], ART.SCHINDEL, [[0, 0], [6 * ox, 0], [6 * ox, 1.05], [0, 1.05]]);
      m.quad([[ox, ye, oz], [-ox, ye, oz], [-ox, yr, 0], [ox, yr, 0]], [0, .7, .71], [128, 92, 70], ART.SCHINDEL, [[0, 0], [6 * ox, 0], [6 * ox, 1.05], [0, 1.05]]);
      m.kind = 0;
      m.box(0, yr - .025, 0, 2 * ox + .03, .035, .05, [82, 142, 118], ART.LACK);
      for (const s of [-1, 1]) m.cyl(s * (ox + .01), yr, 0, .02, .012, .05, 6, [82, 142, 118], ART.LACK);
      // Talgkorb an der Kette links: Rahmen dunkel, Talg mit Koernern
      twig(m, [-.46, yp - .18, 0], [-.46, yp - .25, 0], .008, dk, ART.PLAIN);
      m.box(-.46, yp - .43, 0, .14, .17, .05, dk, ART.LACK);
      m.box(-.46, yp - .41, -.026, .11, .13, .008, [228, 214, 166], ART.BODEN);
      m.box(-.46, yp - .26, 0, .155, .016, .065, dk, ART.LACK);
      // Kolibri-Spender rechts: rote Flasche ueber der Schale mit drei gelben Bluetenoeffnungen
      m.fl = 4;
      twig(m, [.46, yp - .18, 0], [.46, yp - .23, 0], .008, dk, ART.PLAIN);
      m.cyl(.46, yp - .25, 0, .022, .014, .025, 6, [196, 32, 44], ART.LACK);
      m.cyl(.46, yp - .42, 0, .048, .036, .17, 9, [226, 64, 80], ART.LACK);
      m.cyl(.46, yp - .47, 0, .05, .085, .05, 10, [198, 30, 42], ART.LACK);
      for (const a of [Math.PI, -Math.PI / 2, 0]) m.box(.46 + .072 * Math.cos(a), yp - .42, .072 * Math.sin(a), .026, .012, .026, [248, 208, 60], ART.LACK);
      m.fl = 0;
      m.reset();
      O.futter = [x, g + yp, z]; }
    // Vogeltraenke aus Stein: Fuss, Saeule, flache Schale mit Wasser
    { const x = 68.6, z = 76.5, g = H0(x, z), st = [160, 156, 144]; m.at(x, g, z, 0);
      m.cyl(0, -.12, 0, .2, .16, .16, 10, st, ART.STEIN);
      m.cyl(0, .04, 0, .1, .075, .62, 10, st, ART.STEIN);
      m.cyl(0, .5, 0, .07, .1, .16, 10, st, ART.STEIN);
      m.cyl(0, .66, 0, .1, .34, .12, 12, st, ART.STEIN, { open: true });
      m.cyl(0, .75, 0, .35, .35, .04, 12, [146, 142, 130], ART.STEIN, { open: true });
      m.cyl(0, .72, 0, .31, .31, .02, 12, [116, 150, 162], ART.LACK, { top: [124, 164, 184] });
      m.reset();
      O.traenke = [x, g + .74, z]; }
    // Baumhaus in der grossen Douglasie rechts der Huette: Plattform um den Stamm auf Kopfbaendern und zwei Stelzen, Huettchen aus
    // Flickwerk-Brettern (bunte Restbretter), Tuer mit Herz, Sprossenfenster mit Laeden und Blumenkasten, Rundluke im Giebel,
    // steiles bemoostes Schindeldach mit Blechkamin und Wimpel, Gelaender aus Aesten, Strickleiter, Seilzug mit Eimer,
    // Wimpelkette und bunte Lichterkette (Licht 14: Sommerabende und um Weihnachten)
    { const BT = W3.baeume || [], bt = BT.reduce((a, b) => (Math.hypot(b.X - 82.9, b.Z - 75.6) < Math.hypot(a.X - 82.9, a.Z - 75.6) ? b : a), BT[0] || { X: 82.9, Z: 75.6, lean: [0, 0] });
      const gt = KS.leben.boden(bt.X, bt.Z), yd = 2.3, rot = -.45, C = Math.cos(rot), S = Math.sin(rot), tz = .78;
      const tx0 = bt.X + bt.lean[0] * yd, tz0 = bt.Z + bt.lean[1] * yd;
      const cx = tx0 + tz * S, cz = tz0 - tz * C, y0 = gt + yd;                          // Plattformmitte: vor dem Stamm (lokal z = -tz)
      const welt = (x, y, z) => [cx + x * C - z * S, y0 + y, cz + x * S + z * C];
      const holz = [150, 116, 84], dkl = [104, 80, 58], ast = [112, 88, 64], seil = [206, 186, 140], ei = [40, 38, 36];
      m.reset(); m.at(cx, y0, cz, rot);
      // Plattform, Randbohlen, Balken
      m.box(0, -.1, .05, 2.8, .1, 3.1, holz, ART.BRETT, { top: [172, 146, 112] });
      for (const s of [-1, 1]) { m.box(0, -.13, s * 1.56, 2.84, .14, .06, dkl, ART.BRETT); m.box(s * 1.41, -.13, .05, .06, .14, 3.1, dkl, ART.BRETT); }
      for (const z of [-1.25, 1.3]) m.box(0, -.32, z, 2.9, .19, .16, dkl, ART.BRETT);
      for (const x of [-1.2, 1.2]) m.box(x, -.3, .05, .14, .17, 3.0, dkl, ART.BRETT);
      // Kopfbaender vom Stamm und Stelzen vorne bis zum Boden
      for (const s of [-1, 1]) rohr(m, [s * .36, -1.25, tz], [s * 1.2, -.3, tz - .1], .06, .055, 5, ast, ART.RINDE);
      rohr(m, [0, -1.3, tz - .4], [0, -.32, -1.2], .065, .06, 5, ast, ART.RINDE);
      for (const s of [-1, 1]) { const w = welt(s * 1.25, 0, -1.3), gb = KS.leben.boden(w[0], w[2]) - y0;
        rohr(m, [s * 1.25, gb - .25, -1.3], [s * 1.25, -.1, -1.3], .085, .08, 6, ast, ART.RINDE);
        rohr(m, [s * 1.25, gb + .9, -1.3], [s * .6, -.3, -1.25], .04, .04, 4, ast, ART.RINDE); }
      // Huettchen: Waende, Giebel, Flickwerk-Bretter
      const xa = -.85, xb = .75, za = -1.05, zb = .25, hw = 1.4, xm = (xa + xb) / 2, yf = 2.15;
      m.box(xm, 0, (za + zb) / 2, xb - xa, hw, zb - za, [190, 150, 106], ART.BRETT);
      for (const z of [za, zb]) m.tri([[xa, hw, z], [xb, hw, z], [xm, yf - .05, z]], [0, 0, z < 0 ? -1 : 1], [190, 150, 106], ART.BRETT, [[0, 0], [1.6, 0], [.8, .7]]);
      for (const [x, y, w, c] of [[.38, .18, .62, [92, 126, 150]], [-.12, 1.22, .7, [178, 82, 62]], [.42, 1.26, .5, [128, 168, 136]], [-.6, .3, .42, [206, 184, 120]]])
        m.box(x, y, za - .008, w, .12, .014, c, ART.BRETT);
      m.box(-.78, .2, -1.06 - .01, .06, .06, .01, [200, 196, 186], ART.LACK);
      // Tuer mit ausgesaegtem Herz (Laden-Art), Klinke, Schwelle
      const lad = (x0, x1, y0, y1, z, c) => m.quad([[x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z]], [0, 0, -1], c, ART.LADEN, [[0, 0], [1, 0], [1, 1], [0, 1]]);
      lad(-.67, -.17, .03, 1.07, za - .012, [178, 62, 48]);
      for (const x of [xa, xb]) m.box(x, 0, za, .07, hw, .07, [226, 220, 204], ART.LACK);
      m.box(-.24, .52, za - .03, .04, .03, .03, ei, ART.LACK);
      m.box(-.42, 0, za - .06, .6, .05, .12, dkl, ART.BRETT);
      // Fenster mit Laeden und Blumenkasten
      const fx = .33, fy = .8;
      m.kind = 1; m.quad([[fx - .19, fy - .19, za - .012], [fx + .19, fy - .19, za - .012], [fx + .19, fy + .19, za - .012], [fx - .19, fy + .19, za - .012]], [0, 0, -1], [214, 168, 72], ART.FENSTER, [[0, 0], [1, 0], [1, 1], [0, 1]], 14); m.kind = 0;
      for (const s of [-1, 1]) lad(fx + s * .28 - .08, fx + s * .28 + .08, fy - .2, fy + .2, za - .016, [70, 120, 96]);
      m.box(fx, fy - .3, za - .02, .46, .035, .07, dkl, ART.BRETT);
      m.fl = 4; m.box(fx, fy - .42, za - .08, .44, .12, .12, [168, 92, 62], ART.BRETT);
      for (let i = 0; i < 5; i++) m.leaf(fx - .17 + i * .085, fy - .26 + .03 * (i & 1), za - .12, 0, .3, -1, .085, i & 1 ? [236, 82, 96] : [250, 214, 86], ART.BLUMEN, 60 + i * 37);
      m.fl = 0;
      // Rundluke im Giebel
      m.box(xm, 1.62, za - .012, .2, .2, .014, [255, 214, 140], ART.BIRNE, { slot: 14 });
      for (let i = 0; i < 10; i++) { const a = i / 10 * TAU, b = (i + 1) / 10 * TAU; rohr(m, [xm + Math.cos(a) * .14, 1.72 + Math.sin(a) * .14, za - .02], [xm + Math.cos(b) * .14, 1.72 + Math.sin(b) * .14, za - .02], .025, .025, 4, [196, 178, 140], ART.PLAIN); }
      // Dach: steil, bemoost, mit Ueberstand; First mit Blechkappe; Blechkamin
      const ye = 1.3, ov = .22, zf = za - .28, zh = zb + .22, LS = Math.hypot(xm - xa + ov, yf - ye);
      m.kind = 1;
      m.quad([[xa - ov, ye, zf], [xa - ov, ye, zh], [xm, yf, zh], [xm, yf, zf]], [-(yf - ye), xm - xa + ov, 0], [176, 104, 70], ART.SCHINDEL, [[0, 0], [(zh - zf) * 1.7, 0], [(zh - zf) * 1.7, LS * 1.7], [0, LS * 1.7]]);
      m.quad([[xb + ov, ye, zh], [xb + ov, ye, zf], [xm, yf, zf], [xm, yf, zh]], [yf - ye, xb - xm + ov, 0], [176, 104, 70], ART.SCHINDEL, [[0, 0], [(zh - zf) * 1.7, 0], [(zh - zf) * 1.7, LS * 1.7], [0, LS * 1.7]]);
      m.kind = 0;
      m.box(xm, yf - .04, (zf + zh) / 2, .09, .05, zh - zf + .04, [96, 104, 100], ART.LACK);
      for (const xe of [xa - ov, xb + ov]) rohr(m, [xe, ye - .02, zf - .02], [xm, yf + .02, zf - .02], .04, .04, 4, [230, 224, 208], ART.LACK);
      m.cyl(xm, yf, zf - .02, .045, .01, .16, 5, [230, 224, 208], ART.LACK);
      for (const z of [zf, zh]) m.box(xm, ye - .02, z, xb - xa + 2 * ov, .03, .03, dkl, ART.BRETT);
      m.cyl(.42, 1.45, -.05, .055, .055, .95, 7, [140, 140, 136], ART.LACK, { open: true });
      m.cyl(.42, 2.4, -.05, .12, .02, .08, 7, [120, 120, 116], ART.LACK);
      // Wimpel am Giebel
      rohr(m, [xm, yf - .1, zf + .02], [xm, yf + .62, zf + .02], .016, .014, 4, ast, ART.PLAIN);
      m.tri([[xm, yf + .6, zf + .02], [xm, yf + .36, zf + .02], [xm - .46, yf + .47, zf - .05]], [0, 0, -1], [214, 62, 48], ART.LACK, [[0, 0], [0, 1], [1, .5]]);
      // Gelaender aus Aesten: vorne (mit Luecke fuer die Leiter links) und an den Seiten
      const ry = .72, PF = [[-.6, -1.5], [.2, -1.5], [1.35, -1.5], [1.35, -.4], [1.35, .7], [-1.35, -.55], [-1.35, .5], [-1.35, 1.5], [1.35, 1.5]];
      for (const [x, z] of PF) rohr(m, [x, -.05, z], [x, ry + .03, z], .032, .028, 4, ast, ART.RINDE);
      const RL = [[[-.6, -1.5], [1.35, -1.5]], [[1.35, -1.5], [1.35, 1.5]], [[-1.35, -.55], [-1.35, 1.5]]];
      for (const [p, q] of RL) { rohr(m, [p[0], ry, p[1]], [q[0], ry + .02, q[1]], .028, .026, 4, ast, ART.RINDE);
        twig(m, [p[0], .05, p[1]], [mix(p[0], q[0], .5), ry - .05, mix(p[1], q[1], .5)], .035, ast); twig(m, [mix(p[0], q[0], .5), .05, mix(p[1], q[1], .5)], [q[0], ry - .05, q[1]], .035, ast); }
      // Strickleiter von der Plattformkante zum Boden
      { const la = -1.22, lb = -.86, lz = -1.6, w0 = welt(-1.04, 0, -1.9), gl = KS.leben.boden(w0[0], w0[2]) - y0;
        for (const x of [la, lb]) rohr(m, [x, .05, lz + .04], [x + (x < -1 ? -.05 : .05), gl + .05, lz - .25], .016, .016, 3, seil, ART.PLAIN);
        for (let y = -.25, k = 0; y > gl + .25; y -= .32, k++) { const t = y / gl, x0 = la - .05 * t, x1 = lb + .05 * t, z = lz - .25 * t;
          rohr(m, [x0, y, z], [x1, y + .015 * Math.sin(k * 2.3), z], .024, .024, 4, [152, 116, 80], ART.RINDE); } }
      // Seilzug: Ausleger rechts unter der Traufe, Rolle, Seil, Eimer auf halber Hoehe
      rohr(m, [xb, 1.15, -.5], [1.68, 1.22, -.5], .04, .035, 5, ast, ART.RINDE);
      rohr(m, [xb, .55, -.5], [1.3, 1.17, -.5], .025, .025, 4, ast, ART.RINDE);
      m.cyl(1.58, 1.08, -.5, .07, .07, .03, 8, [70, 66, 62], ART.LACK);
      rohr(m, [1.65, 1.12, -.5], [1.65, -.95, -.5], .01, .01, 3, seil, ART.PLAIN);
      m.cyl(1.65, -1.22, -.5, .11, .14, .22, 9, [92, 118, 150], ART.LACK, { open: true });
      m.cyl(1.65, -1.21, -.5, .1, .1, .17, 9, [52, 48, 44], ART.PLAIN);
      twig(m, [1.52, -1.0, -.5], [1.78, -1.0, -.5], .012, ei, ART.PLAIN);
      // Wimpelkette ueber dem vorderen Gelaender
      { const a = [-.62, ry + .05, -1.53], b = [1.36, ry + .07, -1.53], f = leine(a, b, .16), n = 9;
        const WF = [[198, 58, 48], [226, 174, 64], [56, 140, 136], [238, 228, 204], [64, 100, 164], [100, 152, 74], [224, 122, 52]];
        for (let i = 0; i < n; i++) {
          const t0 = (i + .15) / n, t1 = (i + .85) / n, tm = (t0 + t1) / 2, q0 = f(t0), q1 = f(t1), qm = f(tm);
          const G = [[[...q0, 0, 0, 8], [...q1, .2, 0, 8]], [[qm[0] - .01, qm[1] - .2, qm[2], .1, .2, 40], [qm[0] + .01, qm[1] - .2, qm[2], .1, .2, 40]]];
          netz(m, G, WF[(i * 3) % WF.length], ART.STOFF, [0, 0, -1]);
        } }
      // Lichterkette: von der linken Traufe in zwei Boegen zum Kaminausleger und zum rechten Pfosten
      { const FB = [[255, 96, 70], [255, 206, 96], [120, 222, 130], [96, 164, 255], [255, 238, 196], [236, 120, 220]];
        const BO = [[[xa - ov + .05, ye - .04, zf + .05], [xb + ov - .05, ye - .04, zf + .05], .2, 9], [[xb + ov - .05, ye - .04, zf + .05], [1.35, ry + .02, -1.5], .12, 4]];
        let k = 0;
        for (const [a, b, sg, n] of BO) { const f = leine(a, b, sg);
          for (let i = 1; i < n; i++) { const q = f(i / n); m.sway = 6; m.box(q[0], q[1] - .08, q[2], .06, .065, .06, FB[(k++ * 5) % FB.length], ART.BIRNE, { slot: 14 }); } }
        m.sway = 0; }
      m.reset();
      O.baumhaus = { fenster: welt(fx, fy, za - .05), luke: welt(xm, 1.72, za - .05), kette: welt(.2, ye - .2, zf), boden: welt(0, 0, -.3) }; }
  };

  /* ---------- Pflanzen verteilen ---------- */
  const TINT = {
    doug: [56, 86, 62], doug2: [50, 80, 66], zeder: [84, 112, 60], erle: [86, 118, 58], weinahorn: [100, 138, 62], grossahorn: [92, 126, 56],
    salal: [54, 86, 50], heidel: [96, 132, 64], farn: [62, 104, 52]
  };
  const SPERR = {                                                     // keine Baeume hier (Seitenpixel x, Z) wie im alten Bild
    L: [[85, 225, 0, 66], [35, 110, 60, 68], [60, 135, 0, 53], [20, 70, 0, 48]],
    R: [[1140, 1238, 0, 88], [1092, 1140, 0, 85], [0, 1100, 0, 82]]
  };
  const DINGE = { L: [[...O.tisch, 3], [...O.feuer, 3.2], [...O.camper, 4.5], [...O.zelt1, 2.6], [...O.zelt2, 2.6], [...O.holzL, 2], [aL(46.9) * 46.9 - 1.8, 46.9, 2.9]], R: [[81.4, 84.7, 6], [82.8, 80.6, 3.4], [84.5, 79.2, 1.4], [66, 79.1, 2], [73.3, 81.5, 1.6], [67.9, 78.6, 1.1], [68.6, 76.5, .8]] };
  const pflanzen = side => {
    const r = KW.rng(side === 'L' ? 9101 : 9202), B = [], S = [];
    const frei = (X, Z, rad) => !DINGE[side].some(([x, z, q]) => Math.hypot(X - x, Z - z) < q + rad) && pfadAbst(X, Z) > rad + .6;
    const ufer = Z => side === 'L' ? aL(Z) * Z : aR(Z) * Z;
    const inl = (X, Z) => side === 'L' ? ufer(Z) - X : X - ufer(Z);
    const gesperrt = (x, Z) => SPERR[side].some(([a, b, z0, z1]) => x > a && x < b && Z > z0 && Z < z1);
    const decke = x => side === 'L' ? mix(420, 24, smooth(40, 245, x)) : mix(420, 24, smooth(1240, 1035, x));
    const N = side === 'L' ? 82 : 70;
    for (let i = 0; i < 2600 && B.length < N; i++) {
      const Z = side === 'L' ? r.range(38, 95) : r.range(63, 140), a = side === 'L' ? r.range(-1.34, -.62) : r.range(.74, 1.32), X = a * Z, x = 640 + 560 * a;
      const d = inl(X, Z); if (d < 1.3 || gesperrt(x, Z) || !frei(X, Z, 1.2)) continue;
      const e = side === 'L' ? Math.pow(clamp(1 - (x - 10) / 190, 0, 1), 1.4) : Math.pow(clamp((x - 1100) / 170, 0, 1), 1.4);
      const luft = side === 'R' ? 3.2 * e : 0;                                   // rechter Rahmen: Luecken zwischen den Kronen
      if (B.some(b => Math.hypot(b.X - X, b.Z - Z) < 1.7 + .02 * Math.min(b.H, 20) + luft * Math.min(b.H, 30) / 30)) continue;
      let H = Math.min(4 + 22 * e + r.range(0, 7) * (.4 + .6 * e) + (Z > 80 ? r.range(0, 6) : 0), 33);
      H = Math.min(H, EH + decke(x) * Z / 560);
      if (H < 2.4) continue;
      let typ;
      const u = r();
      if (d < 6 && u < .42) typ = H > 7 ? 'erle' : 'weinahorn';
      else if (H > 9 && u > .93) typ = 'grossahorn';
      else typ = r() < .66 ? 'doug' : 'zeder';
      if (typ !== 'doug' && typ !== 'zeder') H = Math.min(H, typ === 'weinahorn' ? 6.5 : typ === 'erle' ? 16 : 19);
      B.push({ X, Z, H, typ, rot: r() * TAU, seed: r(), lean: [r.range(-.02, .02) + (d < 4 ? (side === 'L' ? .03 : -.03) : 0), r.range(-.02, .02)] });
    }
    // Unterholz: Farne und Straeucher am Waldrand und unter Baeumen, nicht auf Wegen
    const wald = (X, Z) => { let w = 0; for (const b of B) { const q = Math.hypot(X - b.X, Z - b.Z) / (1.2 + b.H * .12); w += Math.exp(-q * q); } return w; };
    for (let i = 0; i < 1800 && S.length < (side === 'L' ? 110 : 90); i++) {
      const Z = side === 'L' ? r.range(38, 92) : r.range(64, 130), a = side === 'L' ? r.range(-1.3, -.64) : r.range(.76, 1.3), X = a * Z;
      const d = inl(X, Z); if (d < .8 || !frei(X, Z, .6)) continue;
      if (side === 'R' && Z < 82.6 && 640 + 560 * X / Z > 1158 && 640 + 560 * X / Z < 1230) continue;   // freie Sicht auf die Huettenfront
      const w = wald(X, Z); if (w < .25 && r() > .25) continue;
      if (B.some(b => Math.hypot(b.X - X, b.Z - Z) < .7)) continue;
      const u = r(), typ = w > .6 ? (u < .6 ? 'farn' : 'salal') : (u < .35 ? 'farn' : u < .7 ? 'salal' : 'heidel');
      S.push({ X, Z, typ, rot: r() * TAU, seed: r(), s: r.range(.75, 1.3) });
    }
    const S2 = side === 'L' ? S.filter(b => !(b.X > -61.6 && b.X < -56.4 && b.Z > 52.6 && b.Z < 57.2)) : S;   // Blick auf die Haengematte
    return { B, S: S2, wald };
  };

  /* ---------- Gelaende ---------- */
  const gelaende = (side, wald) => {
    const m = new Mesh(1 << 16), Lb = KS.leben.boden;
    const c = side === 'L' ? { a0: -1.36, a1: -.6, da: .0055, z0: 36, z1: 100, dz: .42 } : { a0: .58, a1: 1.36, da: .0045, z0: 58, z1: 146, dz: .5 };
    const na = Math.ceil((c.a1 - c.a0) / c.da), nz = Math.ceil((c.z1 - c.z0) / c.dz), V = [];
    for (let j = 0; j <= nz; j++) {
      const Z = c.z0 + j * c.dz, row = [];
      for (let i = 0; i <= na; i++) {
        const X = (c.a0 + i * c.da) * Z, h = Lb(X, Z), e = .3;
        if (h < -.6) { row.push({ X, Z, h }); continue; }
        const n = norm([-(Lb(X + e, Z) - Lb(X - e, Z)) / (2 * e), 1, -(Lb(X, Z + e) - Lb(X, Z - e)) / (2 * e)]);
        const pf = smooth(1.1, .35, pfadAbst(X, Z)), wd = clamp(wald(X, Z) * .8, 0, 1);
        row.push({ X, Z, h, n, col: [Math.round(pf * 255), Math.round(wd * 255), 0] });
      }
      V.push(row);
    }
    const put = p => m.v(p.X, p.h, p.Z, p.n[0], p.n[1], p.n[2], p.col, ART.BODEN, p.X, p.Z, 0, 0, 0);
    for (let j = 0; j < nz; j++) for (let i = 0; i < na; i++) {
      const a = V[j][i], b = V[j][i + 1], cc = V[j + 1][i + 1], d = V[j + 1][i];
      if (Math.max(a.h, b.h, cc.h, d.h) < -.04 || !a.n || !b.n || !cc.n || !d.n) continue;
      put(a); put(b); put(cc); put(a); put(cc); put(d);
    }
    return m;
  };
  /* Gras, Blumen, Schilf: Karten auf dem Boden (werfen keinen Schatten) */
  const wiese = (side, wald) => {
    const m = new Mesh(1 << 15), r = KW.rng(side === 'L' ? 4411 : 4422), Lb = KS.leben.boden;
    const c = side === 'L' ? { a0: -1.3, a1: -.62, z0: 38, z1: 80 } : { a0: .62, a1: 1.3, z0: 64, z1: 120 };
    const dinge = DINGE[side];
    for (let i = 0; i < 26000; i++) {
      const Z = r.range(c.z0, c.z1), a = r.range(c.a0, c.a1), X = a * Z, g = Lb(X, Z);
      const k = r(), sz = r.range(.2, .3), asp = r.range(.7, 1.05), rnd = r() * 255 | 0;
      if (k > 1.7 * 30 / Z || g < .3) continue;                                  // nah dichter
      if (dinge.some(([x, z, q]) => Math.hypot(X - x, Z - z) < q * .8)) continue;
      const w = wald(X, Z); if (w > .5 + r() * .3) continue;
      const pf = pfadAbst(X, Z); if (pf < .5) continue;
      if (Math.abs(X - 81.4) < 4.7 && Z > 81.7 && Z < 87.7) continue;
      m.sway = 60;
      m.leaf(X, g + sz * asp - .03, Z, 0, 1, 0, sz, [128, 128, 128], ART.GRAS, rnd, asp);
      if (r() < .045 && w < .3) { m.kind = r() < .6 ? 0 : 1; m.sway = 70; m.leaf(X + .1, g + .38, Z + .05, 0, 1, 0, .1, [128, 128, 128], ART.BLUME, r() * 255 | 0, 3.6); m.kind = 0; }
    }
    // Schilf in ruhigen Buchten
    const ufer = Z => side === 'L' ? aL(Z) * Z : aR(Z) * Z, sg = side === 'L' ? 1 : -1;
    const buchten = side === 'L' ? [[60, 72, 14], [76, 84, 8]] : [[70, 76, 8], [88, 100, 14]];
    for (const [za, zb, n] of buchten) for (let i = 0; i < n * 3; i++) {
      const Z = r.range(za, zb), X = ufer(Z) + sg * r.range(-.4, .9); if (Lb(X, Z) < -.5) continue;
      m.sway = 90; m.leaf(X, Math.max(Lb(X, Z), -.3) + .55, Z, 0, 1, 0, .34, [128, 128, 128], ART.SCHILF, r() * 255 | 0, 2.2);
    }
    return m;
  };
  /* Wasserpflanzen hinter der Scheibe: Laichkraut-Horste, die sich in der Stroemung wiegen, und Armleuchteralgen-Rasen.
     Nur was in den Unterwasser-Zeilen liegt (hinter der Scheibe, tiefer als die Sichtlinie zur Wasserlinie). */
  const kraut = side => {
    const m = new Mesh(1 << 14), r = KW.rng(side === 'L' ? 5511 : 5522), Lb = KS.leben.boden;
    const [a0, a1] = side === 'L' ? [-1.2, .03] : [-.03, 1.2];
    const sicht = (Z, h) => -h > EH * (Z / 30 - 1) + .4;
    for (let i = 0; i < 12000; i++) {
      const Z = r.range(30.8, 66), a = r.range(a0, a1), X = a * Z, g = Lb(X, Z);
      if (r() > (34 / Z) ** 1.6) continue;
      if (g > -4 || !sicht(Z, g)) continue;
      if (Z < 54 && KW.noise(X * .13, Z * .13, 551) > .56) {                                  // Armleuchteralgen in Flecken
        const sz = r.range(.16, .3);
        m.kind = 1; m.leaf(X, g + sz * .8 - .05, Z, 0, .5, -1, sz, [128, 128, 128], ART.KRAUT, r() * 255 | 0, .8);
      }
      if (KW.noise(X * .07 + 30, Z * .07, 552) > .64 && g > -15 && r() < .05) {       // Laichkraut-Horst
        const n = 1 + (r() * 3 | 0);
        for (let k = 0; k < n; k++) {
          const x = X + r.range(-.6, .6), z = Z + r.range(-.5, .5), gg = Lb(x, z), sz = r.range(.22, .34), asp = r.range(1.8, 4.2);
          if (!sicht(z, gg)) continue;
          m.kind = 0; m.leaf(x, gg + sz * asp - .08, z, 0, .3, -1, sz, [128, 128, 128], ART.KRAUT, r() * 255 | 0, asp);
        }
      }
    }
    m.kind = 0;
    return m;
  };
  /* Felsen am Ufer und im Wald, Treibholz */
  const steine = (side, m) => {
    const r = KW.rng(side === 'L' ? 3301 : 3302), Lb = KS.leben.boden, sg = side === 'L' ? 1 : -1;
    const ufer = Z => side === 'L' ? aL(Z) * Z : aR(Z) * Z;
    const zr = side === 'L' ? [38, 78] : [64, 104];
    for (let i = 0; i < 30; i++) {
      const Z = r.range(zr[0], zr[1]), X = ufer(Z) + sg * r.range(-2.4, .6), s = r.range(.22, .7) * (r() < .15 ? 1.5 : 1);
      if (DINGE[side].some(([x, z, q]) => Math.hypot(X - x, Z - z) < q + s)) continue;
      if (side === 'R' && Math.abs(Z - O.stegZ) < 2.4 && X > O.stegX[0] - 2) continue;
      const g = Lb(X, Z); const grau = 108 + r() * 40;
      fels(m, X, g + s * .2, Z, s * r.range(.9, 1.25), s * r.range(.6, .9), s * r.range(.9, 1.25), 900 + i * 7 + (side === 'L' ? 0 : 500), [grau, grau * .97, grau * .92]);
    }
    for (let i = 0; i < 9; i++) {                                              // Findlinge im Wald, bemoost
      const Z = r.range(zr[0] + 4, zr[1] + 20), X = ufer(Z) - sg * r.range(4, 22), s = r.range(.5, 1.15);
      if (DINGE[side].some(([x, z, q]) => Math.hypot(X - x, Z - z) < q + s)) continue;
      fels(m, X, Lb(X, Z) + s * .1, Z, s * 1.2, s * .7, s, 1300 + i * 11 + (side === 'L' ? 0 : 500), [112, 112, 104]);
    }
    for (let i = 0; i < 3; i++) {                                              // Treibholz
      const Z = r.range(zr[0], zr[1]), X = ufer(Z) - sg * r.range(.2, 1.4), a = r.range(-.6, .6), L = r.range(3, 6.5), g = Math.max(Lb(X, Z), -.1);
      const p = [X - Math.sin(a) * L / 2 * sg, g + .12, Z - Math.cos(a) * L / 2], q = [X + Math.sin(a) * L / 2 * sg, g + .18, Z + Math.cos(a) * L / 2];
      m.kind = 4; rohr(m, p, q, .2, .13, 6, [176, 168, 154], ART.RINDE, { deckel: true, dart: ART.HIRN, dcol: [190, 180, 160] });
      for (let k = 0; k < 4; k++) { const ra = r() * TAU; twig(m, p, [p[0] + Math.cos(ra) * .7, p[1] + r.range(-.1, .5), p[2] + Math.sin(ra) * .7], .07, [168, 160, 146]); }
      m.kind = 0;
    }
  };

  /* ---------- Shader ---------- */
  const VS = `#version 300 es
precision highp float; precision highp int;
layout(location=0) in vec3 aPos; layout(location=1) in vec4 aNrm; layout(location=2) in vec4 aCol; layout(location=3) in vec2 aUV; layout(location=4) in uvec4 aAux;
layout(location=5) in vec4 iPos; layout(location=6) in vec4 iTint; layout(location=7) in vec4 iMisc;
uniform vec4 uPj;   // F, CX, YH - Zeilenversatz, Vorzeichen (+1 Bild, -1 Spiegel); interne Pixel
uniform vec4 uVp;   // Breite, Hoehe des Ziels, Tiefe A, B
uniform int uPass;  // 0 G-Puffer, 1 Schattenkarte
uniform mat4 uLVP; uniform vec3 uBR, uBU; uniform float uSPPM;
uniform float uT, uWind, uCamp, uLaub, uBluete, uDuerr; uniform vec2 uWindD;
const float EH = ${EH.toFixed(3)};
out vec3 vW, vN, vC; out vec2 vUV, vBC; out float vPPM;
flat out ivec4 vA; flat out vec4 vI; flat out vec2 vS;
void main() {
  if (((aAux.z & 2u) != 0u && uCamp < .5) || ((aAux.z & 4u) != 0u && uLaub < .6) || ((aAux.z & 8u) != 0u && (uLaub < .45 || (uBluete < .3 && uDuerr < .04)))) { gl_Position = vec4(0., 0., 2., 1.); return; }   // Lagersachen nur mit Campern, Badefloss nur im Sommerhalbjahr
  vec3 p = aPos, n = aNrm.xyz;
  float c = cos(iMisc.x), s = sin(iMisc.x);
  p = vec3(p.x * c - p.z * s, p.y, p.x * s + p.z * c); n = vec3(n.x * c - n.z * s, n.y, n.x * s + n.z * c);
  p *= iPos.w;
  p.xz += iMisc.yz * max(p.y, 0.);
  vec3 w = iPos.xyz + p;
  float sw = aNrm.w * iMisc.w;
  if (sw > 0.) {
    float q = uT * 1.7 + w.x * .21 + w.z * .13;
    float g = sin(q) + .5 * sin(q * 2.3 + 1.3) + .35 * sin(uT * 5.1 + w.x * 1.7 + w.z);
    float gust = .5 + .5 * sin(uT * .37 - w.x * .045 + w.z * .02);
    float a = (.05 + uWind * (.3 + gust * 1.1)) * .8 * sw;                // auch bei Flaute ein leises Atmen, Boeen kraeftig
    w.xz += uWindD * a * (g * .55 + .5 * uWind) + vec2(-uWindD.y, uWindD.x) * a * .25 * sin(q * 1.3 + 2.);
    w.y -= a * .12 * abs(g);
  }
  bool bb = (aAux.z & 1u) != 0u;
  vBC = vec2(0.); vS = abs(aUV) * iPos.w;
  if (bb) {
    vec3 Rr = uBR, Uu = uBU;
    if (uPass == 0) { vec3 d = w - vec3(0., EH * uPj.w, 0.); Rr = normalize(vec3(d.z, 0., -d.x)); Uu = vec3(0., 1., 0.); }
    w += (Rr * aUV.x + Uu * aUV.y) * iPos.w; vBC = sign(aUV);
    if (int(aCol.a * 255. + .5) == 19 && uPass == 0) {        // Wasserpflanze: Stroemung, oben staerker
      float hb = (aUV.y + abs(aUV.y)) * iPos.w;
      float ph = uT * .45 + w.x * .19 + w.z * .23;
      float cur = sin(ph) + .45 * sin(ph * 2.3 + 1.1) + .2 * sin(uT * 1.3 + float(aAux.y) * .1);
      w.x += hb * .1 * cur; w.z += hb * .04 * cos(ph * .7); w.y -= hb * .015 * abs(cur);
    }
  }
  vW = w; vN = n; vC = aCol.rgb; vUV = aUV * iPos.w;
  vA = ivec4(int(aCol.a * 255. + .5), int(aAux.x), int(aAux.y), int(aAux.w)); vI = iTint;
  if (uPass == 1) { gl_Position = uLVP * vec4(w, 1.); vPPM = uSPPM; return; }
  float Z = max(w.z, .2);
  vPPM = uPj.x / Z;
  gl_Position = vec4(2. * (uPj.y * Z + uPj.x * w.x) / uVp.x - Z, 2. * (uPj.z * Z + uPj.x * (EH - uPj.w * w.y)) / uVp.y - Z, uVp.z * Z + uVp.w, Z);
}`;
  const FS = `#version 300 es
precision highp float; precision highp int;
in vec3 vW, vN, vC; in vec2 vUV, vBC; in float vPPM;
flat in ivec4 vA; flat in vec4 vI; flat in vec2 vS;
uniform int uPass;
uniform float uLaub, uHerbstV, uBluete, uDuerr, uSnow, uReif, uT, uUW;
uniform int uNull;   // immer 0 (nie gesetzt): Schleifengrenzen "N + uNull", damit D3D die Schleifen nicht aufrollt
layout(location=0) out vec4 o0; layout(location=1) out vec4 o1;
float h21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float h11(float x) { return h21(vec2(x, x * .37 + 1.3)); }
float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y); }
vec3 lin(vec3 c) { return pow(c, vec3(2.2)); }
vec3 C(int r, int g, int b) { return lin(vec3(float(r), float(g), float(b)) / 255.); }
const vec3 SCHNEE = vec3(.74, .79, .88);
void main() {
  if (vW.y < -.01 && (uPass == 1 || gl_FragCoord.y < uUW || vW.z < 30.3)) discard;
  int art = vA.x, kind = vA.w;
  float rn = float(vA.z) / 255., seed = vI.w;
  vec3 n = normalize(vN), alb = lin(vC), tint = lin(vI.rgb);
  float shade = vC.r * 1.992;
  int gm = 10;
  vec2 cell = floor(vUV * vPPM), q = (cell + .5) / vPPM / max(vS, vec2(1e-3));
  float hn = h21(cell + rn * 91. + seed * 17.);
  float fk = h21(floor(gl_FragCoord.xy) + 3.);
  bool blatt = false;
  if (art == 1) {                                             // Nadelzweig der Douglasie
    float hc = h21(vec2(cell.x, rn * 37. + 3.));
    float yc = .3 - .6 * q.x * q.x, th = .52 * (1. - .4 * q.x * q.x), d = (q.y - yc) / th;
    if (d > .95 - .45 * hn || d < -1. - .75 * hc * hc + .3 * hn || abs(q.x) > 1. - .3 * hn) discard;
    if (uPass == 1) return;
    float k = mix(.66, 1.2, smoothstep(-.9, .75, d)) * (d > .55 - .35 * hn ? 1.1 : 1.);
    alb = tint * shade * k * (.88 + .24 * hn);
    float sn = uSnow * smoothstep(-.1, .45, d + (hn - .5) * .5) * step(h21(floor(cell * .5) + rn * 13.), uSnow * 1.25);
    alb = mix(alb, SCHNEE * (.92 + .1 * hn), clamp(sn, 0., 1.));
    alb = mix(alb, vec3(.7, .76, .84), uReif * (.16 + .4 * step(.62, hn)) * smoothstep(-.2, .8, d));
    gm = 8; blatt = true;
  } else if (art == 2) {                                      // haengender Wedel des Lebensbaums
    float hc = h21(vec2(cell.x, rn * 41. + 7.));
    float top = .62 - .3 * q.x * q.x, len = 1.05 + .9 * hc, d = top - q.y;
    if (d < -.2 + .3 * hn || d > len * (1. - .35 * abs(q.x)) || abs(q.x) > .95 - .25 * hn || (hn > .9 && d > .35)) discard;
    if (uPass == 1) return;
    float k = mix(1.18, .7, clamp(d / 1.6, 0., 1.)) * (.88 + .24 * hn);
    alb = tint * shade * k;
    alb = mix(alb, alb * vec3(1.18, 1.12, .7), smoothstep(.75, 1., d / len) * .6);   // gelbliche Spitzen
    float sn = uSnow * smoothstep(.45, -.05, d + (hn - .5) * .4) * step(h21(floor(cell * .5) + rn * 7.), uSnow * 1.3);
    alb = mix(alb, SCHNEE * (.92 + .1 * hn), clamp(sn, 0., 1.));
    alb = mix(alb, vec3(.7, .76, .84), uReif * (.16 + .4 * step(.62, hn)));
    gm = 8; blatt = true;
  } else if (art == 3 || art == 16) {                         // Laubbueschel, Strauch
    float L = length(q);
    if (L > .66 + .36 * hn + .13 * sin(atan(q.y, q.x) * 4. + rn * 20.)) discard;
    bool immer = (art == 16 && kind == 0);
    float dens = immer ? 1. : uLaub;
    if (h11(rn * 255. + seed * 13.) > dens) discard;
    if (uPass == 1) return;
    alb = tint * shade * (.88 + .24 * h21(cell * .75 + rn * 61.)) * (.9 + .18 * q.y);
    if (immer && hn > .86) alb *= 1.25;                        // Salal glaenzt
    if (!immer && uLaub < .999) alb = mix(alb, alb * vec3(1.15, 1.3, .8), (1. - uLaub) * .7);   // junges Laub
    float hv = h11(rn * 77. + seed * 5.);
    if (!immer && hv < uHerbstV * 1.25) {
      float h2 = h11(rn * 33. + seed);
      vec3 hc = kind == 1 ? mix(C(122, 112, 52), C(150, 120, 62), h2)
              : kind == 2 ? (h2 < .5 ? C(204, 52, 30) : h2 < .8 ? C(228, 112, 34) : C(236, 182, 52))
              : kind == 3 ? mix(C(224, 178, 62), C(196, 136, 46), h2)
              : mix(C(176, 48, 40), C(206, 96, 50), h2);
      alb = hc * shade * (.85 + .25 * hn);
    }
    if (art == 16 && kind == 1 && uDuerr > .3 && hn > .93 && L < .5) alb = C(70, 80, 150);   // Heidelbeeren
    float sn = uSnow * step(h21(floor(cell * .5) + rn * 5.), uSnow) * smoothstep(-.3, .4, q.y);
    alb = mix(alb, SCHNEE, clamp(sn * .8, 0., 1.));
    gm = 8; blatt = true;
  } else if (art == 4) {                                      // Gras: Halmspalten im Pixelraster
    float cx = floor((vUV.x + vS.x) * vPPM), hh = h21(vec2(cx, rn * 37.)), k = (vUV.y + vS.y) / (2. * vS.y);
    float top = mix(.2, 1., hh);
    if (k > top || hh < .16) discard;
    if (uSnow > .45 && rn < uSnow * 1.1) discard;
    if (uPass == 1) return;
    float nb = vn(vW.xz * 1.6), gr = h21(floor(vW.xz / .35));
    vec3 g0 = mix(C(62, 96, 50), C(126, 150, 80), clamp(nb * .9 + gr * .3 - .15, 0., 1.));
    alb = g0 * mix(.8, 1.22, k / top) * (.9 + .2 * hh);
    if (hh > .94 && k > top - .12 && uBluete > .2) alb = hh > .975 ? C(244, 236, 200) : C(236, 200, 80);
    n = vec3(0., 1., 0.); gm = 7;
  } else if (art == 5) {                                      // Schwertfarn
    float t = vUV.y, x = vUV.x, N = 13.;
    float seg = fract(t * N + (x > 0. ? .5 : 0.));
    float w = (1. - t * t * .9) * (.5 + .5 * sin(seg * 3.1416));
    if (abs(x) > w && abs(x) > .09) discard;
    if (uSnow > .6 && h11(rn * 9.) < uSnow) discard;
    if (uPass == 1) return;
    alb = tint * shade * (.78 + .38 * t) * (.9 + .2 * fk);
    if (abs(x) < .09) alb *= .7;
    alb = mix(alb, vec3(.7, .76, .84), uReif * .4);
    gm = 8; blatt = true;
  } else if (art == 15) {                                     // Lupine / Weidenroeschen
    if (h11(rn * 3.) > (kind == 0 ? uBluete : uDuerr) * 1.1) discard;
    float k = (q.y + 1.) * .5, wd = k > .35 ? .5 * (1. - (k - .35) * .9) : .14;
    if (abs(q.x) > wd + .15 * (hn - .5)) discard;
    if (uPass == 1) return;
    alb = k > .35 ? (kind == 0 ? mix(C(96, 84, 190), C(168, 156, 226), step(.88, k + hn * .1)) : mix(C(200, 64, 150), C(228, 120, 190), hn)) : C(70, 104, 54);
    gm = 8;
  } else if (art == 17) {                                     // Schilf: einzelne gebogene Blaetter und Rohrkolben, Pixel fuer Pixel;
    // im Herbst Stroh, im Winter (und bis das neue Laub kommt) blass, viele Blaetter geknickt, Schneehauben auf Kolben und Knicken
    vec2 N = max(floor(2. * vS * vPPM + .5), vec2(2.)), P = floor((vUV + vS) * vPPM);
    float kk = (P.y + .5) / N.y, win = clamp(uSnow * 1.4 + (1. - uLaub) * 1.1, 0., 1.), id = -1., typ = 0., hTop = 1., hKn = 9.;
    for (int i = 0; i < 8 + uNull; i++) {
      float fi = float(i), r1 = h11(rn * 71. + fi * 3.1), r2 = h11(rn * 13. + fi * 7.7), r3 = h11(rn * 29. + fi * 5.3);
      bool kol = i == 0 && r3 > .35;
      if (win > .5 && !kol && r3 < win - .55) continue;
      float top = kol ? .84 + .16 * r2 : .4 + .52 * r2, lean = kol ? (r1 - .5) * .1 : (r1 - .5) * 2.3, base = .12 + .76 * h11(rn * 41. + fi * 2.3);
      float kn = (win > .3 && !kol && r3 > .45) ? top * (.5 + .3 * r2) : 9.;
      float t = min(kk, kn) / top, x = base + lean * t * t * top, sl = abs(2. * lean * t) * N.x / N.y;
      bool kopf = kol && kk > top - .24 && kk <= top - .05;
      float dx = x * N.x - P.x - .5;
      if (kk <= min(top, kn) && abs(dx) < .5 + .5 * sl) { id = fi; hTop = top; hKn = kn; typ = kopf ? 2. : kol && kk > top - .05 ? 3. : 1.; break; }
      if (kn < 2. && kk < kn && kk > kn - (top - kn) * .8) {
        float xk = base + lean * (kn / top) * kn, xh = xk + sign(lean + 1e-3) * (kn - kk) * .8 * N.y / N.x;
        if (floor(xh * N.x) == P.x) { id = fi; hTop = top; hKn = kn; typ = 4.; break; }
      }
    }
    if (id < 0.) discard;
    if (uPass == 1) return;
    float r2 = h11(rn * 13. + id * 7.7);
    vec3 gr = mix(C(76, 114, 50), C(134, 156, 74), r2) * mix(.68, 1.14, kk);
    gr = mix(gr, mix(C(172, 136, 80), C(206, 172, 110), r2) * mix(.8, 1.05, kk), clamp(uHerbstV * 1.4, 0., 1.));
    alb = mix(gr, mix(C(176, 158, 116), C(216, 200, 158), r2) * mix(.78, 1.06, kk), win) * (.8 + .34 * h11(rn * 5. + id * 1.7)) * (.94 + .12 * hn);
    if (typ == 2.) alb = mix(C(80, 52, 32), C(110, 72, 44), hn);
    if (typ == 3.) alb = mix(C(116, 124, 68), C(150, 132, 92), win);
    if (uSnow > .25 && ((typ == 2. && kk > hTop - .05 - 1.1 / N.y) || (typ == 1. && hKn < 2. && kk > hKn - 1.1 / N.y))) alb = SCHNEE;
    gm = 8;
  } else if (art == 6) {                                      // Borke
    vec2 u = vUV;
    if (kind == 0) { float f = fract(u.x / .15 + vn(vec2(u.x * 5., u.y * .9)) * .6); float ri = smoothstep(.0, .35, f) * smoothstep(1., .65, f); alb *= mix(.5, 1.18, ri) * (.9 + .2 * hn); }
    else if (kind == 2) { float f = fract(u.x / .065 + vn(vec2(u.x * 9., u.y * .5)) * .8); alb *= mix(.7, 1.15, f) * (.92 + .16 * hn); alb = mix(alb, C(150, 142, 132), smoothstep(.6, .8, vn(u * vec2(2., .4))) * .5); }
    else if (kind == 1) { float b = vn(u * vec2(3., 1.4)); alb = mix(alb, C(222, 222, 212), smoothstep(.5, .7, b) * .7); alb = mix(alb, C(120, 122, 110), smoothstep(.35, .2, b) * .5); if (h21(floor(u * vec2(14., 30.))) > .96) alb *= .6; }
    else if (kind == 3) { alb *= .9 + .2 * hn; alb = mix(alb, C(92, 124, 54), smoothstep(.45, .62, vn(u * 1.6 + 3.)) * .85); }
    else if (kind == 5) { vec3 p = vW * 12.; float cu = fract(p.y * .8 + vn(vec2(p.x + p.z, p.y) * .5) * 2.4); alb *= mix(.66, 1.12, smoothstep(.0, .45, cu)) * (.9 + .16 * hn); }
    else { alb *= .9 + .18 * vn(vec2(u.x * 12., u.y * 1.5)); }
    if (vW.y < .5) alb = mix(alb, C(80, 104, 52), smoothstep(.5, .0, vW.y) * .4 * vn(u * 4.));
    gm = 9;
  } else if (art == 7) {                                      // Blockbohlen
    float bh = .3, v = vUV.y / bh, row = floor(v), f = fract(v);
    float sh = .66 + .48 * pow(sin(f * 3.1416), .6);
    vec3 wood = alb * (.84 + .32 * h11(row * 7.1 + 3.)) * (.9 + .16 * vn(vec2(vUV.x * 2.5, row * 9.)));
    alb = mix(wood * sh, C(186, 178, 160), clamp(smoothstep(.09, .0, f) + smoothstep(.93, 1., f), 0., 1.) * .85);
    if (h21(floor(vUV * vec2(3., 1. / bh))) > .93) alb *= .8;   // Astloecher
    gm = 9;
  } else if (art == 8) {                                      // Zedernschindeln; kind 1: dick bemoost (Schuppen)
    float rh = .22, rr = floor(vUV.y / rh), f = fract(vUV.y / rh);
    float sx = vUV.x / .26 + h11(rr) * 3., ci = floor(sx), fx = fract(sx);
    alb *= .74 + .36 * h21(vec2(ci, rr));
    if (f > .8) alb *= .55;
    if (fx < .07) alb *= .7;
    float mo = kind == 1 ? .4 : .6;
    alb = mix(alb, C(98, 116, 60) * (kind == 1 ? .9 + .3 * hn : 1.), smoothstep(mo, mo + .12, vn(vUV * (kind == 1 ? 2.4 : .9) + 4.)) * .8);
    gm = 10;
  } else if (art == 9) {                                      // Bretter
    float s = vUV.x / .16, i = floor(s), f = fract(s);
    alb *= (.82 + .3 * h11(i * 3.7 + rn * 9.)) * (.9 + .16 * vn(vec2(i * 5., vUV.y * 3.)));
    if (f < .1) alb *= .5;
    gm = 9;
  } else if (art == 10) {                                     // Fels
    vec3 P = vW * 2.1;
    float b = vn(P.xz + P.y * .7) * .6 + vn(P.xy * 1.7) * .4;
    alb *= .78 + .38 * b;
    if (abs(vn(P.xz * .7 + P.y) - .5) < .025) alb *= .6;
    if (h21(floor(vW.xz * 14.) + floor(vW.y * 14.)) > .965) alb = mix(alb, C(196, 196, 150), .7);
    alb = mix(alb, C(84, 112, 50), smoothstep(.35, .7, n.y) * smoothstep(.42, .6, vn(vW.xz * 1.4 + 9.)) * .85);
    float fl = vn(vW.xz * 6.3 + vW.y * 4.1 + 17.);                                          // Flechten: orange und blassgruene Rosetten
    if (fl > .73 && n.y > -.3) alb = mix(alb, vn(vW.xz * 1.9 + vW.y + 31.) > .52 ? C(214, 148, 60) : C(178, 192, 150), .7 + .3 * hn);
    if (vW.y < .2 && vW.y > -.4) { float wb = smoothstep(.2, .02, vW.y + (vn(vW.xz * 3.) - .5) * .12); alb = mix(alb, alb * vec3(.5, .52, .44) + C(30, 34, 20), wb * .8); }   // nasser Algensaum
    gm = 10;
  } else if (art == 11) {                                     // Gelaende
    vec2 W = vW.xz; float g = vW.y, pfad = vC.r, wald = vC.g;
    float nb = vn(W * 2.3), gr = h21(floor(W / .35));
    vec3 wi = mix(C(64, 96, 52), C(120, 146, 82), clamp(nb * .9 + gr * .35 - .2 + (fk - .5) * .25, 0., 1.));
    vec3 du = mix(C(72, 56, 42), C(108, 86, 60), vn(W * 3.1) * .7 + fk * .3);
    du = mix(du, C(72, 100, 48), smoothstep(.55, .7, vn(W * .55 + 7.)) * .8);
    alb = mix(wi, du, smoothstep(.2, .7, wald + (vn(W * .9) - .5) * .3));
    float ki = 1. - smoothstep(.22, .45, g + (vn(W * .8) - .5) * .25);
    alb = mix(alb, mix(C(104, 98, 88), C(168, 160, 146), h21(floor(W / .11))) * (.85 + .3 * fk), ki);
    alb = mix(alb, C(188, 178, 158) * (.92 + .16 * fk), (1. - smoothstep(.04, .11, g)) * .85);
    alb *= mix(.7, 1., smoothstep(.0, .06, g));
    alb = mix(alb, mix(C(130, 114, 88), C(156, 136, 104), fk), smoothstep(.3, .75, pfad + (fk - .5) * .3));
    gm = 7;
  } else if (art == 12) {                                     // Fenster mit Sprossen; kind 1: Vorhaenge in der Farbe der Ecke
    vec2 u = vUV; float fr = min(min(u.x, 1. - u.x), min(u.y, 1. - u.y));
    if (fr < .08 || abs(u.x - .5) < .035 || abs(u.y - .55) < .035) { alb = C(206, 196, 174); gm = 10; }
    else {
      vec3 vh = alb;
      alb = mix(C(36, 46, 58), C(80, 98, 118), step(.62, u.y + u.x * .4)); gm = 32 + vA.y;
      if (kind == 1 && (abs(u.x - .5) > .29 || u.y < .3)) {      // seitliche Schals und ein Scheibengardinchen, kariert
        float ka = mod(floor(u.x * 9.) + floor(u.y * 9.), 2.);
        alb = mix(vh, C(238, 230, 212), .42 * ka) * (.84 + .18 * sin(u.x * 70.));
      }
    }
  } else if (art == 20) {                                     // Klappladen: drei Bretter, Querleisten, ausgesaegtes Herz
    vec2 u = vUV; float b = floor(u.x * 3.);
    alb *= (.86 + .22 * h11(b + rn * 5. + 2.)) * (fract(u.x * 3.) < .14 ? .72 : 1.);
    if (abs(u.y - .2) < .06 || abs(u.y - .82) < .06) alb *= 1.16;
    vec2 t = (u - vec2(.5, .56)) * vec2(1., 1.7);
    if (length(t - vec2(-.08, .05)) < .1 || length(t - vec2(.08, .05)) < .1 || (t.y < .05 && t.y > -.2 && abs(t.x) < (t.y + .2) * .75)) alb = C(26, 22, 18);
    gm = 10;
  } else if (art == 21 && kind == 4) {                       // Sonnenblumenkopf: Zungenblueten um die braune Scheibe, ab Juli; im Herbst welk
    if (uDuerr < .04) discard;
    float r = length(q), a = atan(q.y, q.x), welk = smoothstep(.2, .7, uHerbstV);
    if (r > mix(.95, .58, welk) * (.76 + .24 * abs(cos(a * 7. + rn * 6.)))) discard;
    if (uPass == 1) return;
    alb = r < .5 ? mix(C(64, 40, 22), C(116, 74, 34), h21(cell * 1.3 + rn * 7.)) : mix(C(240, 180, 30), C(252, 214, 72), hn);
    if (r >= .5) alb = mix(alb, C(146, 104, 46), welk);
    gm = 8; blatt = true;
  } else if (art == 21) {                                     // Blumen in Kasten, Ampel und Topf (Karte; Farbe der Ecke = Bluete)
    if (kind == 3 && uLaub < .45) discard;                    // Stockrosen ziehen im Winter ein
    float L = length(q * vec2(1., 1.2));
    if (L > .64 + .36 * hn || (q.y < -.6 && hn > .45)) discard;
    if (uPass == 1) return;
    float som = smoothstep(.55, .9, uLaub) * (1. - smoothstep(.1, .4, uSnow)), k = h21(cell * 1.7 + rn * 13. + 7.);
    vec3 bl = alb;
    alb = mix(C(46, 82, 40), C(100, 138, 62), hn) * (.82 + .22 * (q.y + 1.) * .5);
    if (uLaub < .45) alb = mix(C(34, 60, 42), C(58, 90, 58), hn);                  // ueber den Winter Tannengruen
    if (k < som * .55) alb = bl * (.8 + .42 * hn);
    else if (k > .965 && som > .3 && kind != 5) alb = C(246, 242, 230);
    else if (k > .93 && uLaub < .45) alb = C(196, 34, 40);                          // Ilexbeeren
    float sn = uSnow * step(h21(floor(cell * .5) + rn), uSnow * 1.2) * smoothstep(-.2, .5, q.y);
    alb = mix(alb, SCHNEE, clamp(sn, 0., 1.));
    gm = 8; blatt = true;
  } else if (art == 22) {                                     // Gluehbirne, Laternenglas: leuchtet ueber uLicht[Slot] (ab Slot 8 in eigener Farbe)
    gm = vA.y >= 8 ? 40 + vA.y : 32 + vA.y;
  } else if (art == 23) {                                     // Streifenstoff (Decke, Kissen, Matte, Haengematte); kind = Zweitfarbe
    float s = fract(vUV.x / .3 + .25 * float(kind));
    vec3 c2 = kind == 1 ? C(232, 196, 76) : kind == 2 ? C(240, 232, 214) : kind == 3 ? C(60, 96, 150) : C(236, 228, 208);
    if (kind == 4) {                                          // Karo (Tischdecke)
      float ka = step(.5, fract(vUV.x / .16)), kb = step(.5, fract(vUV.y / .16));
      alb = mix(C(240, 234, 222), alb, .5 * (ka + kb)) * (.94 + .1 * hn);
    } else {
      alb = (s < .5 ? alb : c2) * (.92 + .12 * hn);
      if (abs(s - .5) < .07 || s < .07) alb *= .82;
    }
    gm = 10;
  } else if (art == 24) {                                     // Sonnenfaecher im Giebel: Strahlenbretter um eine halbe Sonne
    vec2 u = vUV; float r = length(u), a = atan(u.y, abs(u.x) + 1e-4);
    alb = mix(alb, C(98, 140, 110), step(.5, fract(a / 3.1416 * 10.)) * .75) * (.94 + .1 * hn);
    if (r < .44) alb = C(206, 98, 50) * (r > .35 ? .7 : 1.) * (.95 + .1 * hn);
    if (abs(r - .62) < .035) alb *= .75;
    gm = 9;
  } else if (art == 25) {                                     // Kuerbisse: nur im Herbst
    if (uHerbstV < .25 || uSnow > .3) discard;
    if (uPass == 1) return;
    alb *= (.82 + .2 * hn) * (.84 + .18 * sin(vUV.x * 38.));
    gm = 10;
  } else if (art == 26) {                                     // Lattengitter unter der Veranda
    vec2 u = vUV / .2; float d = min(abs(fract(u.x + u.y) - .5), abs(fract(u.x - u.y) - .5));
    alb = d < .15 ? alb * (.9 + .16 * hn) : C(24, 19, 16);
    gm = 10;
  } else if (art == 27) {                                     // Tuerkranz im Winter (Karte)
    float L = length(q);
    if (uLaub > .3 || L > .95 || L < .4 + .12 * hn) discard;
    if (uPass == 1) return;
    alb = mix(C(30, 64, 40), C(62, 98, 56), hn);
    if (hn > .88) alb = C(196, 30, 36);
    if (q.y < -.5 && abs(q.x) < .32) alb = C(204, 36, 42);
    gm = 8; blatt = true;
  } else if (art == 19) {                                     // Wasserpflanzen (nur hinter der Scheibe)
    if (kind == 0) {                                          // Laichkraut: Triebe mit wechselstaendigen Blaettern
      float k = (q.y + 1.) * .5, px = 1. / max(vPPM * vS.x, 1.), tip = -1., bl = 0.;
      for (int i = 0; i < 4; i++) {
        float fi = float(i), hr = h11(rn * 31. + fi * 7.3 + seed * 3.);
        float top = (.45 + .55 * hr) * (.3 + .7 * uLaub);
        if (k > top) continue;
        float cx = (fi - 1.5) * .42 + (hr - .5) * .3 + .2 * sin(k * 5. + fi * 2.1 + rn * 6.) * k;
        float dx = q.x - cx, lf = fract(k * 11. + hr * 3.), sd = mod(floor(k * 11. + hr * 3.), 2.) * 2. - 1.;
        float wd = px * 1.05 + (sd * dx > 0. ? .32 * smoothstep(.05, .45, lf) * smoothstep(1., .5, lf) * smoothstep(.04, .2, k) : 0.);
        if (abs(dx) < wd) { tip = k / top; bl = step(px * 1.3, abs(dx)); }
      }
      if (tip < 0.) discard;
      if (uPass == 1) return;
      alb = mix(C(40, 62, 36), C(92, 112, 52), tip) * (.85 + .3 * hn) * (1. + .14 * bl);
      if (tip > .84) alb = mix(alb, C(146, 96, 50), .5);                 // rotbraune Triebspitzen
      alb = mix(alb, C(118, 104, 70), uHerbstV * .45);
    } else {                                                  // Armleuchteralge: niedriger, krauser Rasen
      float top = .3 + .55 * (1. - q.x * q.x) + .3 * (h21(vec2(floor(q.x * 7.), rn * 17.)) - .5);
      if (q.y > top || abs(q.x) > .95 || hn > .8) discard;
      if (uPass == 1) return;
      float k = (q.y + 1.) / (top + 1.);
      alb = mix(C(58, 88, 60), C(108, 136, 92), k) * (.88 + .24 * hn);
      if (hn > .74) alb = mix(alb, C(168, 180, 150), .35);               // Kalkkrusten
    }
    n = normalize(vec3(0., .45, -1.)); gm = 13;
  } else if (art == 13) { alb *= .95 + .1 * hn; gm = 10; }    // Lack
  else if (art == 14) {                                       // Hirnholz (Holzstapel, Balkenkoepfe)
    vec2 g2 = vUV / vec2(.21, .19); g2.x += .5 * mod(floor(g2.y), 2.);
    vec2 i = floor(g2), f = fract(g2) - .5; float r = length(f);
    if (r > .46) alb = C(58, 42, 30);
    else { alb = mix(alb * .85, alb * 1.15, h21(i)) * (1. - .22 * step(.36, r)) * (.93 + .07 * sin(r * 40.)); }
    gm = 9;
  } else if (art == 18) {                                     // Asche
    alb = mix(C(58, 54, 50), C(92, 88, 84), fk); if (h21(floor(vUV * 18.)) > .8) alb = C(24, 22, 20);
    gm = 10;
  } else { alb *= .96 + .08 * hn; gm = 10; }
  if (uPass == 1) return;
  if (blatt && n.z > 0.) alb *= .82;                          // Rueckseite der Krone
  vec3 nn = n; vec2 e;
  if (gm == 7) { if (nn.y < 0.) nn = -nn; e = nn.xz; } else { if (nn.z > 0.) nn.z = -nn.z; e = nn.xy; }
  float zz = floor(clamp(log2(max(vW.z, 1.)) / 12. * 65535., 0., 65534.) + .5), hi = floor(zz / 256.), lo = zz - hi * 256.;
  o0 = vec4(pow(clamp(alb, 0., 1.), vec3(1. / 2.2)), float(gm) / 255.);
  o1 = vec4((clamp(e, -1., 1.) * 127.5 + 128.) / 255., hi / 255., lo / 255.);
}`;
  const BVS = `#version 300 es
layout(location=0) in vec2 aP; void main(){ gl_Position = vec4(aP, 0., 1.); }`;
  const BFS = `#version 300 es
precision highp float;
uniform sampler2D uSa, uSb; uniform vec2 uAB;
layout(location=0) out vec4 o0; layout(location=1) out vec4 o1;
void main() {
  ivec2 p = ivec2(gl_FragCoord.xy);
  vec4 a = texelFetch(uSa, p, 0), b = texelFetch(uSb, p, 0);
  o0 = a; o1 = b;
  int m = int(a.a * 255. + .5);
  float zz = floor(b.b * 255. + .5) * 256. + floor(b.a * 255. + .5);
  float Z = ((m >= 1 && m <= 6) || m == 35 || zz >= 65535.) ? 1e9 : exp2(zz / 65535. * 12.);
  gl_FragDepth = Z > 4900. ? 1. : clamp(.5 * (uAB.x + uAB.y / Z) + .5, 0., 1.);
}`;

  /* ---------- GPU ---------- */
  let gl, PM, PB, triVao, G0, G1, SM, smRes = 2048, base = {};
  const lists = { werfer: [], rest: [] };
  const NEAR = .5, FAR = 5000, DA = (FAR + NEAR) / (FAR - NEAR), DB = -2 * FAR * NEAR / (FAR - NEAR);
  const vao = (mesh, inst) => {
    const v = gl.createVertexArray(); gl.bindVertexArray(v);
    const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, new Uint8Array(mesh.buf, 0, mesh.n * 32), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 32, 0);
    gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 4, gl.BYTE, true, 32, 12);
    gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 4, gl.UNSIGNED_BYTE, true, 32, 16);
    gl.enableVertexAttribArray(3); gl.vertexAttribPointer(3, 2, gl.FLOAT, false, 32, 20);
    gl.enableVertexAttribArray(4); gl.vertexAttribIPointer(4, 4, gl.UNSIGNED_BYTE, 32, 28);
    const ib = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, ib); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(inst), gl.STATIC_DRAW);
    for (let i = 0; i < 3; i++) { gl.enableVertexAttribArray(5 + i); gl.vertexAttribPointer(5 + i, 4, gl.FLOAT, false, 48, i * 16); gl.vertexAttribDivisor(5 + i, 1); }
    gl.bindVertexArray(null);
    return { v, n: mesh.n, k: inst.length / 12 };
  };
  const EINS = [0, 0, 0, 1, .5, .5, .5, 0, 0, 0, 0, 1];
  const mkG = (w, h) => {
    const a = R.tex(w, h), b = R.tex(w, h), f = gl.createFramebuffer(), d = gl.createRenderbuffer();
    gl.bindRenderbuffer(gl.RENDERBUFFER, d); gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, w, h);
    gl.bindFramebuffer(gl.FRAMEBUFFER, f);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, a, 0);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT1, gl.TEXTURE_2D, b, 0);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, d);
    gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1]);
    if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) throw new Error('G-FBO unvollstaendig');
    return { a, b, f, w, h };
  };

  W3.init = async () => {
    const q = new URLSearchParams(location.search);
    if (q.get('w3') === '0') return;
    W3.an = true;
    const t0 = performance.now();
    gl = R.gl; const side = R.side, T = R.T;
    base = { g0a: T.g0a, g0b: T.g0b, g1a: T.g1a, g1b: T.g1b };
    // Welt bauen
    const P = pflanzen(side);
    W3.baeume = P.B;
    const welt = new Mesh(1 << 15);
    if (side === 'R') { huette(welt); steg(welt); stuehle(welt); hof(welt); } else lager(welt);
    steine(side, welt);
    const boden = gelaende(side, P.wald), gras = wiese(side, P.wald), unter = kraut(side);
    // Vorlagen: Baumarten in Hoehenklassen, jede Instanz waehlt die naechste Klasse
    const V = [];
    const vor = (typ, mk) => { const m = mk(); m.typ = typ; V.push(m); return m; };
    vor('doug', () => douglasie(11, 31, 4.8)); vor('doug', () => douglasie(12, 23, 3.9)); vor('doug', () => douglasie(13, 15, 2.9, true));
    vor('doug', () => douglasie(14, 9, 2.0)); vor('doug', () => douglasie(15, 4.8, 1.35));
    vor('zeder', () => zeder(21, 25, 4.8)); vor('zeder', () => zeder(22, 15, 3.6)); vor('zeder', () => zeder(23, 7.5, 2.3));
    vor('erle', () => laubbaum(31, 14, { kind: 1, trunk: .2, bark: BORKE.erle, blobs: 10, rad: 2.3, per: 28, size: .34, sh: [.3, .38] }));
    vor('erle', () => laubbaum(32, 9.5, { kind: 1, trunk: .15, bark: BORKE.erle, blobs: 8, rad: 1.9, per: 26, size: .3, sh: [.28, .36] }));
    vor('weinahorn', () => laubbaum(41, 5.5, { kind: 2, stems: 5, trunk: .1, bark: [104, 96, 70], blobs: 3, rad: 2.6, per: 18, size: .3 }));
    vor('weinahorn', () => laubbaum(42, 4.2, { kind: 2, stems: 4, trunk: .09, bark: [104, 96, 70], blobs: 3, rad: 2.2, per: 16, size: .28 }));
    vor('grossahorn', () => laubbaum(51, 17, { kind: 3, stems: 2, trunk: .32, bark: BORKE.ahorn, blobs: 10, rad: 4.2, per: 34, size: .44, sh: [.3, .4] }));
    vor('farn', () => farn(61, 14, 1.0)); vor('farn', () => farn(62, 11, .8));
    vor('salal', () => strauch(71, 0, .8, .7, 40)); vor('salal', () => strauch(72, 0, 1.0, .9, 50));
    vor('heidel', () => strauch(81, 1, .7, 1.2, 36));
    const inst = V.map(() => []);
    const tintV = (t, s) => { const k = mix(.88, 1.12, s), c = TINT[t === 'doug' && s > .6 ? 'doug2' : t]; return c.map(v => clamp(v * k, 0, 255) / 255); };
    const waehle = (typ, H) => { let best = -1, bd = 1e9; V.forEach((m, i) => { if (m.typ !== typ) return; const d = Math.abs(Math.log(H / m.H)); if (d < bd) { bd = d; best = i; } }); return best; };
    const Lb = KS.leben.boden;
    for (const b of P.B) {
      const i = waehle(b.typ, b.H), sc = clamp(b.H / V[i].H, .8, 1.16);
      inst[i].push(b.X, Lb(b.X, b.Z), b.Z, sc, ...tintV(b.typ, b.seed), b.seed, b.rot, b.lean[0], b.lean[1], 1);
    }
    for (const s of P.S) {
      const cand = V.map((m, i) => m.typ === s.typ ? i : -1).filter(i => i >= 0), i = cand[Math.floor(s.seed * cand.length)];
      inst[i].push(s.X, Lb(s.X, s.Z) - .02, s.Z, s.s, ...tintV(s.typ, s.seed), s.seed, s.rot, 0, 0, 1);
    }
    // GPU-Puffer
    lists.werfer = [vao(welt, EINS)]; lists.rest = [vao(boden, EINS), vao(gras, EINS)]; lists.unter = unter.n ? [vao(unter, EINS)] : [];
    V.forEach((m, i) => { if (inst[i].length) lists.werfer.push(vao(m, inst[i])); });
    triVao = gl.createVertexArray(); gl.bindVertexArray(triVao);
    const tb = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, tb); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0); gl.bindVertexArray(null);
    PM = R.prog(VS, FS, 'welt3d'); PB = R.prog(BVS, BFS, 'kopie');
    G0 = mkG(R.W, R.H); G1 = mkG(R.W, R.bandH);
    // Schattenkarte
    SM = { t: gl.createTexture(), f: gl.createFramebuffer() };
    gl.bindTexture(gl.TEXTURE_2D, SM.t); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, smRes, smRes);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.NEAREST], [gl.TEXTURE_MAG_FILTER, gl.NEAREST], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    gl.bindFramebuffer(gl.FRAMEBUFFER, SM.f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, SM.t, 0);
    gl.drawBuffers([gl.NONE]); gl.readBuffer(gl.NONE);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    // ab jetzt lesen alle anderen Durchgaenge die lebenden Puffer
    T.g0a = G0.a; T.g0b = G0.b; T.g1a = G1.a; T.g1b = G1.b; T.sm = SM.t;
    W3.box = side === 'L' ? [[-128, -18], [-1, 38], [33, 102]] : [[38, 172], [-1, 38], [56, 148]];
    W3.stat = { ecken: lists.werfer.concat(lists.rest, lists.unter).reduce((s, l) => s + l.n * l.k, 0), ms: Math.round(performance.now() - t0) };
    W3.ready = true;
  };

  /* Schattenkarte: orthografisch aus Lichtrichtung ueber den Kasten der Seite */
  const lichtMatrix = L => {
    const z = norm(L), x = norm(cross([0, 1, 0], z)), y = cross(z, x);
    const [bx, by, bz] = W3.box; let mn = [1e9, 1e9, 1e9], mx = [-1e9, -1e9, -1e9];
    for (const X of bx) for (const Y of by) for (const Z of bz) {
      const p = [X, Y, Z], v = [x, y, z].map(a => a[0] * p[0] + a[1] * p[1] + a[2] * p[2]);
      for (let k = 0; k < 3; k++) { mn[k] = Math.min(mn[k], v[k]); mx[k] = Math.max(mx[k], v[k]); }
    }
    const c = mn.map((v, k) => (v + mx[k]) / 2), h = mn.map((v, k) => (mx[k] - v) / 2 + .5);
    const r0 = [x[0] / h[0], x[1] / h[0], x[2] / h[0], -c[0] / h[0]], r1 = [y[0] / h[1], y[1] / h[1], y[2] / h[1], -c[1] / h[1]], r2 = [-z[0] / h[2], -z[1] / h[2], -z[2] / h[2], c[2] / h[2]];
    return { m: new Float32Array([r0[0], r1[0], r2[0], 0, r0[1], r1[1], r2[1], 0, r0[2], r1[2], r2[2], 0, r0[3], r1[3], r2[3], 1]), x, y, ppm: smRes / (2 * h[0]), tief: 2 * h[2] };
  };
  const zeichne = L => { for (const l of L) { gl.bindVertexArray(l.v); gl.drawArraysInstanced(gl.TRIANGLES, 0, l.n, l.k); } };
  W3.frame = (U, E) => {
    if (!W3.ready) return;
    for (let i = 0; i < 12; i++) { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, null); }
    gl.disable(gl.BLEND); gl.disable(gl.SCISSOR_TEST);
    gl.enable(gl.DEPTH_TEST); gl.depthMask(true);
    gl.useProgram(PM.p);
    R.setU(PM, U); R.setU(PM, { uCamp: W3.camp ? 1 : 0 });
    const licht = Math.max(E.lcol[0], E.lcol[1], E.lcol[2]) > .012;
    const LM = lichtMatrix(E.ldir);
    U.uLVP = LM.m; U.uSM = 9; U.uSMp = [licht ? 1 : 0, .16 / LM.tief, 1 / smRes, 0];
    if (licht) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, SM.f); gl.viewport(0, 0, smRes, smRes);
      gl.clear(gl.DEPTH_BUFFER_BIT); gl.depthFunc(gl.LESS);
      R.setU(PM, { uPass: 1, uLVP: LM.m, uBR: LM.x, uBU: LM.y, uSPPM: LM.ppm, uUW: 1e9 });
      zeichne(lists.werfer);
    }
    const lauf = (G, src, y0, sg, h) => {
      gl.bindFramebuffer(gl.FRAMEBUFFER, G.f); gl.viewport(0, 0, G.w, G.h);
      gl.depthFunc(gl.ALWAYS);
      gl.useProgram(PB.p);
      gl.activeTexture(gl.TEXTURE10); gl.bindTexture(gl.TEXTURE_2D, src[0]);
      gl.activeTexture(gl.TEXTURE11); gl.bindTexture(gl.TEXTURE_2D, src[1]);
      R.setU(PB, { uSa: 10, uSb: 11, uAB: [DA, DB] });
      gl.bindVertexArray(triVao); gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.depthFunc(gl.LESS);
      gl.useProgram(PM.p);
      R.setU(PM, { uPass: 0, uPj: [R.F, R.CX, R.YH - y0, sg], uVp: [G.w, h, DA, DB], uUW: sg > 0 ? R.YH + R.F * EH / 30 + .5 : 1e9 });
      zeichne(lists.werfer); zeichne(lists.rest);
      if (sg > 0) zeichne(lists.unter);
    };
    lauf(G0, [base.g0a, base.g0b], 0, 1, R.H);
    lauf(G1, [base.g1a, base.g1b], R.B0, -1, R.bandH);
    gl.bindVertexArray(null);
    gl.activeTexture(gl.TEXTURE10); gl.bindTexture(gl.TEXTURE_2D, null);
    gl.activeTexture(gl.TEXTURE11); gl.bindTexture(gl.TEXTURE_2D, null);
    gl.disable(gl.DEPTH_TEST);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  };
})();
