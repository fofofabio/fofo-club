'use strict';
/* Klarer See · Renderer
   Entpackt die G-Puffer einer Seite und setzt jedes Bild in vier Durchgaengen zusammen:
   Spiegel (was ruhiges Wasser zeigen wuerde) -> Hauptbild (Licht, Wasser, Unterwasser) -> Figuren -> Nachbearbeitung. */
(() => {
  const R = KS.R = { ready: false };
  const { clamp, mix, smooth } = KW;
  const CX0 = 640, YH0 = 100, F0 = 560, EH = 6.5, Z0 = 30, deg = 180 / Math.PI;
  R.C = { CX0, YH0, F0, EH, Z0, YF0: YH0 + F0 * EH / Z0, YM0: YH0 + F0 * EH / 600 };

  const b64 = s => { const b = atob(s), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return u; };
  const inflate = async u8 => new Uint8Array(await new Response(new Blob([u8]).stream().pipeThrough(new DecompressionStream('deflate'))).arrayBuffer());
  R.inflate = s => inflate(b64(s));
  const entpacke = async t => {
    const a = await inflate(b64(t.z));
    if (!t.f) return a;
    const w = t.w, h = t.h, n = w * h, out = new Uint8Array(n * 4);       // Zeilendifferenzen zurueckrechnen, Kanaele verschraenken
    for (let c = 0; c < 4; c++) {
      const P = a.subarray(c * n, (c + 1) * n);
      for (let y = 1; y < h; y++) { const o = y * w, p = o - w; for (let x = 0; x < w; x++) P[o + x] = P[o + x] + P[p + x]; }
      for (let i = 0; i < n; i++) out[i * 4 + c] = P[i];
    }
    return out;
  };

  let gl, P = {}, T = {}, FB = {}, vbo, sprBuf, sprVao, quadVao;
  const tex = (w, h, data) => {
    const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, data || null);
    return t;
  };
  const fbo = t => { const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); return f; };
  const shader = (typ, src, name) => { const s = gl.createShader(typ); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(name + ': ' + gl.getShaderInfoLog(s)); return s; };
  const program = (vs, fs, name) => {
    const p = gl.createProgram(); gl.attachShader(p, shader(gl.VERTEX_SHADER, vs, name + '/vs')); gl.attachShader(p, shader(gl.FRAGMENT_SHADER, fs, name));
    gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(name + ': ' + gl.getProgramInfoLog(p));
    const u = {}, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
    for (let i = 0; i < n; i++) { const a = gl.getActiveUniform(p, i); u[a.name.replace(/\[0\]$/, '')] = { l: gl.getUniformLocation(p, a.name), t: a.type, n: a.size }; }
    return { p, u, name };
  };
  const setU = (Pg, o) => {
    for (const k in o) {
      const q = Pg.u[k]; if (!q) continue; const v = o[k]; if (v === undefined) continue;
      switch (q.t) {
        case gl.FLOAT: if (q.n > 1) gl.uniform1fv(q.l, v); else gl.uniform1f(q.l, v); break;
        case gl.FLOAT_VEC2: gl.uniform2fv(q.l, v); break;
        case gl.FLOAT_VEC3: gl.uniform3fv(q.l, v); break;
        case gl.FLOAT_VEC4: gl.uniform4fv(q.l, v); break;
        case gl.FLOAT_MAT4: gl.uniformMatrix4fv(q.l, false, v); break;
        default: gl.uniform1i(q.l, v);
      }
    }
  };

  /* ---------- Aufbau ---------- */
  R.init = async (canvas, opt) => {
    const GP = KS.GP, side = GP.seite;
    R.side = side; R.k = side === 'L' ? 1.5 : 2.0; R.u0 = side === 'L' ? 0 : 640;
    R.W = GP.W; R.H = GP.H; R.F = F0 * R.k; R.CX = (CX0 - R.u0) * R.k; R.YH = YH0 * R.k; R.B0 = GP.band[0]; R.B1 = GP.band[1];
    R.canvas = canvas; canvas.width = R.W; canvas.height = R.H; R.opt = opt;
    gl = R.gl = canvas.getContext('webgl2', { antialias: false, depth: false, stencil: false, alpha: false, premultipliedAlpha: false, preserveDrawingBuffer: !!opt.keep, powerPreference: 'low-power' });
    if (!gl) throw new Error('kein WebGL2');
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
    const teile = await Promise.all(Object.entries(GP.teile).map(async ([k, t]) => [k, await entpacke(t), t]));
    for (const [k, a, t] of teile) T[k] = tex(t.w, t.h, a);
    R.bandH = GP.teile.g1a.h;
    KS.GP = null;                                     // Rohdaten freigeben
    T.M = tex(R.W, R.H); T.C = tex(R.W, R.H); FB.M = fbo(T.M); FB.C = fbo(T.C);
    T.atlas = tex(KS.ATW, KS.ATH); T.atlasN = tex(KS.ATW, KS.ATH); R.atlasW = KS.ATW; R.atlasH = KS.ATH;
    const S = KS.SH;
    P.ha = program(S.vs, S.haupt, 'haupt'); P.sp = P.ha;          // ein Programm fuer Spiegel und Hauptbild (Kompilierzeit)
     P.na = program(S.vs, S.nach, 'nach');
    P.fi = program(S.figurVs, S.figur, 'figur');
    quadVao = gl.createVertexArray(); gl.bindVertexArray(quadVao);
    vbo = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, vbo); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    for (const k of ['sp', 'ha', 'na']) { const l = gl.getAttribLocation(P[k].p, 'aP'); if (l >= 0) { gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, 2, gl.FLOAT, false, 0, 0); } }
    // Figuren: ein Viereck je Figur, Daten je Instanz
    sprVao = gl.createVertexArray(); gl.bindVertexArray(sprVao);
    const qb = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, qb); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW);
    const lq = gl.getAttribLocation(P.fi.p, 'aQ'); gl.enableVertexAttribArray(lq); gl.vertexAttribPointer(lq, 2, gl.FLOAT, false, 0, 0);
    sprBuf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, sprBuf); gl.bufferData(gl.ARRAY_BUFFER, R.MAXF * 64, gl.DYNAMIC_DRAW);
    ['aR', 'aA', 'aD', 'aN'].forEach((nm, i) => { const l = gl.getAttribLocation(P.fi.p, nm); if (l < 0) return; gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, 4, gl.FLOAT, false, 64, i * 16); gl.vertexAttribDivisor(l, 1); });
    gl.bindVertexArray(null);
    R.T = T; R.tex = tex; R.prog = program; R.setU = setU; R.U = U;     // fuer js/welt3d.js
    R.ready = true;
    R.resize();
  };
  R.MAXF = 768;
  // Zweiter Atlas: Normale je Pixel (rgb) und Glanz (a >= 128); a = 0 heisst flach, dann gilt die Normale der Figur
  let leerN = new Uint8Array(0);
  R.atlasPut = (x, y, w, h, u8, n8) => {
    gl.bindTexture(gl.TEXTURE_2D, T.atlas); gl.texSubImage2D(gl.TEXTURE_2D, 0, x, y, w, h, gl.RGBA, gl.UNSIGNED_BYTE, u8);
    if (!n8) { if (leerN.length < w * h * 4) leerN = new Uint8Array(w * h * 4 * 2); n8 = leerN.subarray(0, w * h * 4); }
    gl.bindTexture(gl.TEXTURE_2D, T.atlasN); gl.texSubImage2D(gl.TEXTURE_2D, 0, x, y, w, h, gl.RGBA, gl.UNSIGNED_BYTE, n8);
  };

  R.resize = () => {
    const c = R.canvas, o = R.opt;
    const w = o.fw || innerWidth, h = o.fh || innerHeight;
    const k = w + 'x' + h; if (k === R._sz) return; R._sz = k;
    c.style.width = w + 'px'; c.style.height = h + 'px';
  };

  /* ---------- Projektion (Seitenpixel, y von oben) ---------- */
  R.proj = (X, h, Z) => [R.CX + R.F * X / Z, R.YH + R.F * (EH - h) / Z, R.F / Z];
  /* Seeeis: friert vom Ufer her zu. eisKante > 0 heisst auf dem Eis (Meter hinter der Eiskante); gleiche Formel im Shader (eisKante) */
  const eisN = (X, Z) => .5 + .2 * Math.sin(X / 23 + Z / 31) + .17 * Math.sin(X / 11.3 - Z / 17.9 + 1.7) + .08 * Math.sin(X / 4.7 + Z / 6.1 + .3) + .05 * Math.sin(X / 2.9 - Z / 3.7 + 2.1);
  const uL = Z => -1.62 + .86 * Math.exp(-(((Z - 58) / 19) ** 2)), uR = Z => 1.62 - .80 * Math.exp(-(((Z - 82) / 24) ** 2));
  R.eisReich = e => 400 * Math.pow(clamp((e - .03) / .9, 0, 1), 2.2);
  R.eisGraben = E => 15 * smooth(.02, .22, E.seeTau || 0);    // beim Tauen oeffnet sich zuerst eine Rinne am Ufer
  R.eisKante = (X, Z, r, g) => {
    if (r <= 0) return -1e3;
    const n = eisN(X, Z), a = Math.min(X - uL(Z) * Z, uR(Z) * Z - X, 600 - Z), k = r * (.55 + .9 * n) - a;
    return g > 0 ? Math.min(k, a - g * (1.4 - .8 * n)) : k;
  };
  R.wlinie = Z => R.YH + R.F * EH / Z;                          // Wasserlinie in Zeilen von oben
  R.sichtbar = (x, w) => x + w > -2 && x < R.W + 2;

  /* Sonne und Mond auf dem Panorama: Osten links, Westen rechts; hoch am Himmel verlassen sie das Bild nach oben */
  R.himmelsort = (alt, H, dec) => {
    const H0 = Math.acos(clamp(-Math.tan(KW.lat / deg) * Math.tan(dec || 0), -1, 1));
    return [CX0 + 610 * Math.sin(H) / Math.max(.6, Math.sin(H0)), YH0 - alt * deg * 5.2];
  };

  /* ---------- Uniforms aus Licht, Wetter und Jahreszeit ---------- */
  const f32 = n => new Float32Array(n);
  const U = { uRing: f32(64), uKiel: f32(24), uKiel2: f32(24), uGlut: f32(64), uGlutF: f32(64), uLicht: f32(16), uPL: f32(24), uPLc: f32(24), uSM: 9, uLVP: f32(16), uSMp: [0, 0, 0, 0] };
  /* Sternschnuppen: in jedem 23-s-Fenster vielleicht eine; um die Perseiden (Aug.) und Geminiden (Dez.) viel oefter, dann aus dem Radianten
     (Perseus im Nordosten, die Zwillinge nachts hoch im Sueden): alle Spuren zeigen von dort weg, nahe am Radianten kurz.
     Selten eine Feuerkugel: langsam und lang, gruen-weisser Kopf, flackert am Ende auf, zerbricht und laesst eine leuchtende Spur stehen,
     die sich weitet und verweht; helle Perseiden ziehen eine kurze gruene Spur nach */
  const HS = (a, b) => KW.hash(a | 0, b | 0, 4401);
  const FK_Q = new URLSearchParams(location.search).get('feuerkugel');
  const STEIG_Q = new URLSearchParams(location.search).get('steig');
  const KLAR_Q = new URLSearchParams(location.search).get('klar');
  const ROSE_Q = new URLSearchParams(location.search).get('rose');   // Test: rose=<0..1>   // Test: steig=<0..1>
  const SF = .66913, CF = .74314, SID_S = 2 * Math.PI / 1440 * 1.00274;   // sin/cos 42 Grad Breite; Sternzeit je Sekunde (1 Weltstunde = 60 s)
  const lokal = (ra, dec, sid) => { const ha = sid - ra, cd = Math.cos(dec), sd = Math.sin(dec); return [cd * Math.sin(ha), SF * sd + CF * cd * Math.cos(ha), SF * cd * Math.cos(ha) - CF * sd]; };
  const zuP = v => [CX0 + Math.atan2(v[0], v[2]) * deg * 5.2, YH0 - Math.asin(clamp(v[1], -1, 1)) * deg * 5.2];
  const vonP = (x, y) => { const az = (x - CX0) / 5.2 / deg, al = (YH0 - y) / 5.2 / deg; return [Math.cos(al) * Math.sin(az), Math.sin(al), Math.cos(al) * Math.cos(az)]; };
  const STROM = [[224, 7, .75, 48.3, 58, .3, .45, .9], [348, 5, .55, 112.3, 32.5, .55, .7, .8]];   // Maximum (doy), Breite, Rate, Radiant RA/Dek, Dauer, Helligkeit
  const ereignis = (k, doy, sid) => {
    const P = 23, st = STROM.map(s => { const rv = lokal(s[3] / deg, s[4] / deg, sid); return [s[2] * Math.exp(-(((doy - s[0]) / s[1]) ** 2)) * clamp(rv[1] * 1.6 + .1, 0, 1), rv, s]; });
    const ps = st[0][0] + st[1][0];
    if (FK_Q !== null || HS(k, 20) < .012 + .03 * ps) {                 // Feuerkugel
      const dur = 2.4 + HS(k, 21) * 1.8, sy = 4 + HS(k, 22) * 26, a = .12 + HS(k, 23) * .33, dir = HS(k, 24) < .5 ? 1 : -1;
      const dx = Math.cos(a) * dir, dy = Math.sin(a), len = Math.min(240 + HS(k, 25) * 260, (88 - sy) / dy);
      return { fk: 1, t0: HS(k, 26) * (P - dur - .5), dur, sx: 160 + HS(k, 27) * 960 - dx * len * .5, sy, dx, dy, len, I: 1, zug: .3, zl: 3.2 };
    }
    if (HS(k, 1) > .14 + ps) return null;
    let sx = HS(k, 7) * 1280, sy = 6 + HS(k, 8) * 55, len = 45 + HS(k, 6) * 110, dur = .45 + HS(k, 3) * .7, I = .7 + HS(k, 9) * 1.1, dx, dy, zug = 0;
    const s = HS(k, 5) * (.14 + ps) < ps ? (st[0][0] > st[1][0] ? st[0] : st[1]) : null;
    if (s) {                                                              // Schauer: vom Radianten weg, entlang des Grosskreises
      const e = vonP(sx, sy), r = s[1], c = e[0] * r[0] + e[1] * r[1] + e[2] * r[2];
      let t = [e[0] * c - r[0], e[1] * c - r[1], e[2] * c - r[2]]; const tl = Math.hypot(...t) || 1; t = t.map(q => q / tl);
      const e2 = e.map((q, i) => q + t[i] * .02), p2 = zuP(e2.map(q => q / Math.hypot(...e2))), dl = Math.hypot(p2[0] - sx, p2[1] - sy) || 1;
      dx = (p2[0] - sx) / dl; dy = (p2[1] - sy) / dl;
      len *= .3 + .7 * Math.sqrt(Math.max(0, 1 - c * c));                  // nahe am Radianten verkuerzt
      dur = s[2][5] + HS(k, 3) * s[2][6]; I = s[2][7] + HS(k, 9) * 1.4;
      if (s === st[0] && I > 1.75) zug = .14;
    } else { const a = (.35 + HS(k, 4) * .7) * (HS(k, 5) < .7 ? 1 : -1); dx = Math.cos(a) * Math.sign(a); dy = Math.abs(Math.sin(a)); }
    return { fk: 0, t0: HS(k, 2) * (P - 2), dur, sx, sy, dx, dy, len, I, zug, zl: .9 };
  };
  const schnuppe = R.schnuppe = (Tw, doy, sid) => {
    const P = 23, k = Math.floor(Tw / P), t = Tw - k * P, o = { seg: null, I: 0, F: [0, 0, 0, 0], Z: [0, 0, 1, 1], blitz: 0 };
    for (let j = FK_Q !== null ? k : k - 1; j <= k; j++) {
      const e = ereignis(j, doy, sid - (Tw - j * P) * SID_S);
      if (!e) continue;
      const tl = FK_Q !== null ? e.t0 + e.dur * +FK_Q : t + (k - j) * P, u = (tl - e.t0) / e.dur;
      if (u < 0) continue;
      const { sx, sy, dx, dy, len } = e;
      if (u <= 1) {
        const hx = sx + dx * len * u, hy = sy + dy * len * u, tr = Math.min(len * u, e.fk ? 30 + len * .28 : 14 + len * .25);
        o.seg = [hx, hy, hx - dx * tr, hy - dy * tr];
        o.I = e.fk ? (.35 + 1.1 * u * u) * (1 + 1.6 * Math.exp(-(((u - .8) / .07) ** 2))) * smooth(1, .94, u) * smooth(0, .06, u)
          : Math.sin(Math.PI * Math.min(1, u * 1.15)) * e.I;
        o.F[0] = e.fk; o.F[1] = e.fk ? smooth(.62, 1, u) : 0; o.blitz = e.fk * o.I * .008;
      }
      if (e.zug > 0 && u > .25) {                                          // leuchtende Spur
        const tz = tl - e.t0 - e.dur, z = tz < 0 ? e.zug * smooth(.25, 1, u) : e.zug * Math.exp(-tz / e.zl), ue = Math.min(u, .97);
        if (z > .004) { o.F[2] = z; o.F[3] = .05 + Math.max(0, tz) * .4; o.Z = [sx + dx * len * .2, sy + dy * len * .2, sx + dx * len * ue, sy + dy * len * ue]; }
      }
    }
    return o;
  };
  /* Planeten auf Kreisbahnen in der Ekliptik (a in AE, Umlauf in Jahren, mittlere Laenge J2000, Farbe) */
  const PLAN = [[.723, .6152, 181.98, .45], [1.524, 1.8808, 355.43, .95], [5.203, 11.862, 34.4, .5], [9.537, 29.457, 49.94, .65]];
  const uPlan = f32(16);
  const planeten = (ms, Ls) => {
    const t = (ms / 864e5 + KW.Y0) / KW.YEAR, ex = -Math.cos(Ls), ey = -Math.sin(Ls);
    PLAN.forEach(([a, P, L0, col], i) => {
      const l = (L0 + 360 * t / P) / deg, x = a * Math.cos(l) - ex, y = a * Math.sin(l) - ey, D = Math.hypot(x, y), lam = Math.atan2(y, x);
      const ph = Math.acos(clamp((a * a + D * D - 1) / (2 * a * D), -1, 1)) * deg;
      const mag = i == 0 ? Math.max(-4.9, -4.4 + 5 * Math.log10(a * D) + .013 * ph) : i == 1 ? -1.52 + 5 * Math.log10(a * D) + .016 * ph : (i == 2 ? -9.4 : -8.9) + 5 * Math.log10(a * D);
      uPlan.set([Math.atan2(Math.cos(.4091) * Math.sin(lam), Math.cos(lam)), Math.asin(Math.sin(.4091) * Math.sin(lam)), mag, col], i * 4);
    });
    return uPlan;
  };
  R.werte = (E, Tw, F) => {
    const S = E.S, doy = S.doy, ms = E.ms;
    const sun = KW.sun(ms), moon = KW.moon(ms);
    const sp = R.himmelsort(sun.alt, sun.H, sun.dec), mp = R.himmelsort(moon.alt, moon.H, 0);
    const Ls = (doy - 80.5) / 365.25 * 2 * Math.PI, sid = Math.atan2(Math.cos(.4091) * Math.sin(Ls), Math.cos(Ls)) + KW.hourA(ms);   // Sternzeit
    R.sonne = sp; R.mond = mp;
    Object.assign(U, {
      uK: R.k, uU0: R.u0, uT: Tw % 14400, uHv: R.H, uW: R.W, uB0: R.B0,
      uZen: E.zen, uMid: E.mid, uHor: E.hor, uGlow: E.glow, uSunC: E.sunDisc, uFog: E.fog, uL: E.ldir, uLc: E.lcol,
      uAmbS: E.ambS, uAmbG: E.ambG, uCloudL: E.cloudL, uCloudD: E.cloudD, uAlp: E.alp,
      uSun: [sp[0], sp[1], smooth(-12, 1, E.el) * (1 - .4 * smooth(10, 30, E.el)), smooth(-2.5, 0, E.el) * (1 - E.over)],
      uSid: ((sid % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI),
      uPlan: planeten(ms, Ls), uPlanV: smooth(0, -5, E.el) * (1 - E.over) * (1 - E.cover * .3),
      uMoon: [mp[0], mp[1], 0, smooth(-2, 3, moon.alt * deg) * (1 - E.over) * mix(1, .35, smooth(-4, 6, E.el))],
      uMoonLit: E.moonLit, uMoonSgn: E.moonSgn, uStars: E.stars, uCover: E.cover, uCum: E.cumulus || 0, uGew: E.gew || [0, 0, 1, 1], uCirr: [E.cirrus || 0, E.halo || 0], uKon: E.kon || new Float32Array(12), uFahne: [E.fahne || 0, E.fahneL || 1], uPollen: E.pollen || 0, uFlaum: E.flaum || 0, uStrahl: E.strahl || 0, uSchw: E.schw ? E.schw.subarray(0, 4) : f32(4), uFw: E.fw || f32(24), uAuto: E.autos || f32(32), uSat: E.sat || f32(24), uSatZ: E.satZ ? E.satZ.subarray(0, 4) : f32(4), uSatZ2: E.satZ ? E.satZ.subarray(4, 8) : f32(4), uFall: E.fall || [0, 0, 0, 1], uBrand: E.brand ? E.brand.subarray(0, 4) : f32(4), uBrand2: E.brand ? E.brand.subarray(4, 8) : f32(4), uLaw: E.law ? E.law.subarray(0, 4) : f32(4), uLaw2: E.law ? E.law.subarray(4, 8) : f32(4), uAutoN: E.autoN || 0, uFw2: E.fw2 || f32(24), uFwN: E.fwN || 0, uSchw2: E.schw ? E.schw.subarray(4, 8) : f32(4), uVen: [E.venusTest !== undefined ? E.venusTest : smooth(.6, -1.6, E.el) * (1 - smooth(-5.5, -8.5, E.el)) * (1 - E.over) * (1 - .55 * E.cover) * (1 - E.rain), 9.77 * (.6 + Math.max(0, -E.el)), clamp(2 * CX0 - sp[0], -260, 1540)], uBergL: E.bergL ? E.bergL.subarray(0, 4) : f32(4), uBergL2: E.bergL ? E.bergL.subarray(4, 8) : f32(4), uMur: E.mur ? E.mur.subarray(0, 4) : f32(4), uMur2: E.mur ? E.mur.subarray(4, 8) : f32(4), uSch: E.sch || f32(8), uSch2: E.sch2 || f32(8), uKon2: E.kon2 || new Float32Array(12), uGew2: E.gew2 || [0, 0, 0, 0], uTal: E.talnebel || 0, uDampf: E.walddampf || 0, uOver: E.over, uMist: E.mist, uNebH: E.nebelH || 0, uHaze: E.haze,
      uWind: E.wind, uRain: E.rain, uSnowF: E.snowFall, uSnow: E.snow,
      uSchnee: 9 + 21 * Math.cos((doy - 60) / 365.25 * 2 * Math.PI) + E.snow * 20,
      uLitLo: mix(.85, -1, smooth(-1.5, 5, E.el)),
      uLens: E.lens, uWolkT: (Tw % 172800) * .0035, uWindD: E.windD, uRauch: E.seerauch || 0, uReif: E.raureif || 0,
      uSicht: 42000 / (1 + E.haze * 1.6),
      uDuerr: smooth(195, 225, doy) * (1 - smooth(265, 290, doy)), uHerbst: S.autumn * .6, uLaub: S.leaf, uHerbstV: S.autumn,
      uBluete: smooth(150, 170, doy) * (1 - smooth(202, 224, doy)),
      uUnter: clamp(E.wet * .5 + smooth(100, 130, doy) * (1 - smooth(150, 178, doy)) * .5, 0, 1), uDark: E.dark,
      uBlitz: E.lightning * .5
    });
    { const r = R.eisReich(E.seeEis || 0), deck = smooth(0, 160, r);
      U.uSpur = F && F.spur ? F.spur : [0, 0, 0, 0]; U.uSpur2 = F && F.spur2 ? F.spur2 : [0, 0, 0, 0]; U.uBahn = F && F.bahn ? F.bahn : [0, 0, 0, 0]; U.uTau = [R.eisGraben(E), smooth(.02, .2, E.seeTau || 0)];
      R.eis = r; U.uEis = [r, E.snow, deck * (.2 + .28 * E.snow), clamp(.08 + (E.seeEis || 0) * .36, .08, .5)]; }
    { const sai = smooth(95, 135, doy) * (1 - smooth(285, 318, doy)), dmm = Math.exp(-(((E.el - 1) / 7) ** 2));   // steigende Fische: Sommer, Daemmerung, ruhiges Wasser
      U.uKlar = KLAR_Q !== null ? +KLAR_Q : 1; U.uRose = ROSE_Q !== null ? [+ROSE_Q, +ROSE_Q] : [smooth(125, 160, doy) * (1 - smooth(282, 312, doy)), smooth(165, 182, doy) * (1 - smooth(232, 252, doy))]; U.uSteig = STEIG_Q !== null ? +STEIG_Q : (.06 + sai * (.14 + .8 * dmm)) * (1 - smooth(.3, .6, E.wind)) * (1 - smooth(.08, .35, E.rain)) * (1 - smooth(.2, .8, E.snowFall || 0)); }
    const sn = E.stars > .05 ? schnuppe(Tw, doy, U.uSid) : null;
    U.uFinst = E.finst ? E.finst.slice(0, 4) : [0, 0, 0, 1]; if (E.finst) U.uMoonLit = mix(E.moonLit, 1, E.finst[4]);   // Mondfinsternis
    U.uSchn = sn && sn.seg ? sn.seg : [0, 0, 1, 1]; U.uSchnI = sn && sn.seg ? sn.I : 0; U.uSchnF = sn ? sn.F : [0, 0, 0, 0]; U.uSchnZ = sn ? sn.Z : [0, 0, 1, 1];
    if (sn) U.uBlitz += sn.blitz * E.stars;
    /* Regenbogen: Schauer, Sonne tief und seitlich, Himmel nicht zu; gegenueber der Sonne, 42 Grad um den Gegenpunkt */
    const seit = smooth(330, 520, Math.abs(sp[0] - CX0));
    const bogen = smooth(.025, .07, E.rain) * (1 - smooth(.3, .5, E.rain)) * (1 - smooth(.35, .62, E.over)) * smooth(1, 4, E.el) * (1 - smooth(26, 38, E.el)) * seit;
    U.uBogen = [2 * CX0 - sp[0], 2 * YH0 - sp[1], 228, bogen * (.65 + .35 * KW.fbm(Tw / 140, 2.2, 61, 2))];
    U.uRing.fill(0); U.uKiel.fill(0); U.uKiel2.fill(0); U.uGlut.fill(0); U.uGlutF.fill(0); U.uLicht.fill(0); U.uPL.fill(0); U.uPLc.fill(0);
    if (F) {
      F.ringe.slice(0, 16).forEach((r, i) => U.uRing.set(r, i * 4));
      F.kiele.slice(0, 6).forEach((k, i) => { U.uKiel.set(k.slice(0, 4), i * 4); U.uKiel2.set(k.slice(4, 8), i * 4); });
      F.glut.slice(0, 16).forEach((g, i) => { U.uGlut.set(g.slice(0, 4), i * 4); U.uGlutF.set(g.slice(4, 8), i * 4); });
      U.uLicht.set(F.licht.slice(0, 16));
      F.punkt.slice(0, 6).forEach((q, i) => { U.uPL.set(q.slice(0, 4), i * 4); U.uPLc.set(q.slice(4, 8), i * 4); });
    }
    return U;
  };

  /* ---------- Figuren zeichnen ---------- */
  const sprData = new Float32Array(R.MAXF * 16);
  const figuren = (liste, spiegel) => {
    let n = 0;
    for (const f of liste) {
      if (n >= R.MAXF) break;
      const o = n * 16, a = f.a;
      if (!spiegel) { sprData.set([f.x, f.y, f.w, f.h, a[0], a[1], a[2], a[3], f.z, f.mode, f.cut || 0, f.alpha === undefined ? 1 : f.alpha, f.nx || 0, f.ny === undefined ? .35 : f.ny, f.nz === undefined ? -.94 : f.nz, f.em || 0], o); }
      else {
        if (f.mode !== 0 || f.keinSpiegel) continue;
        const yw = R.wlinie(f.wz || f.z), y0 = 2 * yw - (f.y + f.h);
        if (y0 > R.B1 || y0 + f.h < R.B0) continue;
        sprData.set([f.x, y0, f.w, f.h, a[0], a[1] + a[3], a[2], -a[3], f.z, 3, -yw, f.alpha === undefined ? 1 : f.alpha, f.nx || 0, f.ny === undefined ? .35 : f.ny, f.nz === undefined ? -.94 : f.nz, f.em || 0], o);
      }
      n++;
    }
    if (!n) return;
    gl.useProgram(P.fi.p); setU(P.fi, U);
    setU(P.fi, { uAtlas: 8, uAtlasN: 12, uZa: spiegel ? 2 : 0, uZb: spiegel ? 3 : 1, uZoff: spiegel ? R.B0 : 0, uV: [R.W, R.H], uM: 6 });
    gl.bindVertexArray(sprVao); gl.bindBuffer(gl.ARRAY_BUFFER, sprBuf); gl.bufferSubData(gl.ARRAY_BUFFER, 0, sprData, 0, n * 16);
    gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, n);
    gl.disable(gl.BLEND); gl.bindVertexArray(quadVao);
  };

  const bind = () => {
    const L = [T.g0a, T.g0b, T.g1a, T.g1b, T.g2a, T.g2b, T.M, T.C, T.atlas, T.sm || null];
    L.forEach((t, i) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, t); });
    gl.activeTexture(gl.TEXTURE12); gl.bindTexture(gl.TEXTURE_2D, T.atlasN);
  };
  const voll = (Pg, extra) => { gl.useProgram(Pg.p); setU(Pg, U); if (extra) setU(Pg, extra); gl.drawArrays(gl.TRIANGLES, 0, 3); };

  R.frame = (E, Tw, F) => {
    if (!R.ready) return;
    R.werte(E, Tw, F);
    if (KS.W3 && KS.W3.ready) KS.W3.frame(U, E);           // 3D-Welt in die G-Puffer, Schattenkarte
    bind(); gl.bindVertexArray(quadVao);
    gl.viewport(0, 0, R.W, R.H);
    // 1 Spiegel, nur das Band zwischen Horizont und Scheibe
    gl.bindFramebuffer(gl.FRAMEBUFFER, FB.M);
    gl.enable(gl.SCISSOR_TEST); gl.scissor(0, R.H - R.B1, R.W, R.B1 - R.B0);
    voll(P.ha, { uModus: 1, uA: 2, uB: 3, uM: 7 });                // uM nicht auf Einheit 6: T.M ist hier das Ziel
    if (F) figuren(F.figuren, true);
    gl.disable(gl.SCISSOR_TEST);
    // 2 Hauptbild
    gl.activeTexture(gl.TEXTURE7); gl.bindTexture(gl.TEXTURE_2D, null);
    gl.bindFramebuffer(gl.FRAMEBUFFER, FB.C);
    voll(P.ha, { uModus: 0, uA: 0, uB: 1, uG0a: 0, uG0b: 1, uG1a: 2, uG2a: 4, uG2b: 5, uM: 6 });
    if (F) figuren(F.figuren, false);
    // 3 Nachbearbeitung auf den Bildschirm
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.activeTexture(gl.TEXTURE7); gl.bindTexture(gl.TEXTURE_2D, T.C);
    voll(P.na, { uC: 7, uG0a: 0, uG0b: 1 });
  };
})();
