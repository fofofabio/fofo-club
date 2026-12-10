'use strict';
/* Kleine Welt · Licht, Luft und Wetter */
(() => {
  const { clamp, mix, mix3, smooth, noise, hash, fbm } = KW;
  const lin = c => c.map(v => Math.pow(v / 255, 2.2));
  /* Himmelsfarben nach Sonnenhoehe (Grad) */
  const K = [
    // el   zenit            mitte            horizont         schein           umgebung oben    umgebung unten   sonne/mond
    [-18, [8, 12, 34], [15, 23, 56], [28, 40, 78], [0, 0, 0], [66, 82, 142], [36, 42, 72]],
    [-10, [13, 20, 54], [26, 38, 86], [56, 62, 108], [40, 30, 50], [68, 84, 146], [38, 43, 74]],
    [-6, [22, 34, 82], [56, 66, 124], [124, 98, 124], [150, 84, 70], [72, 82, 142], [44, 43, 70]],
    [-3, [36, 56, 118], [104, 98, 154], [222, 138, 122], [230, 120, 70], [84, 88, 140], [52, 46, 68]],
    [0, [58, 88, 156], [160, 136, 172], [250, 178, 128], [255, 150, 80], [112, 110, 154], [74, 64, 78]],
    [4, [76, 124, 192], [162, 178, 208], [252, 214, 164], [255, 190, 110], [138, 142, 176], [98, 88, 88]],
    [12, [72, 138, 212], [138, 188, 228], [218, 228, 226], [255, 226, 170], [150, 166, 196], [108, 104, 96]],
    [30, [58, 128, 214], [118, 182, 234], [196, 222, 238], [255, 240, 210], [158, 178, 206], [116, 114, 102]],
    [70, [52, 120, 212], [108, 176, 236], [188, 220, 242], [255, 246, 226], [162, 184, 212], [120, 120, 106]]
  ].map(k => [k[0], ...k.slice(1).map(lin)]);
  const sample = el => { let i = 0; while (i < K.length - 2 && el > K[i + 1][0]) i++; const a = K[i], b = K[i + 1], t = clamp((el - a[0]) / (b[0] - a[0]), 0, 1); return a.slice(1).map((c, j) => mix3(c, b[j + 1], t)); };

  /* Wetter: aus Tag und Stunde errechnet, auf beiden Monitoren gleich */
  KW.wseed = KW.wseed || 456;
  KW.weatherAt = ms => {
    const h = ms / 36e5, f = (s, sp) => fbm(h / sp + 1000 + KW.wseed * 37.3, s * 7.7, 900 + s, 3);
    const S = KW.season(ms);
    const front = smooth(.46, .72, f(1, 34)), cover = clamp(smooth(.32, .74, f(2, 13)) * .72 + front * .45, 0, 1);
    const wq = smooth(.58, 1.0, front * .6 + f(3, 5) * .62), wet = wq * wq * .35 + wq * .65, day = (ms / 36e5) % 24;
    const temp = S.temp + (f(4, 60) - .5) * 15 + (1 - cover * .6) * 4.2 * Math.sin((day - 9) / 24 * 2 * Math.PI) - wet * 1.5;
    const prec = wet > .05 ? wet : 0, isSnow = smooth(1.8, .2, temp);
    const wind = clamp(.02 + f(5, 7) * .5 + front * .16 + wet * .25, .04, 1);
    const thunder = S.summer > .4 && prec > .6 && temp > 16 ? 1 : 0;
    const fogP = smooth(.5, .72, f(6, 22)) * (1 - wind * .7);
    return { cover, rain: prec * (1 - isSnow), snow: prec * isSnow, temp, wind, over: smooth(.55, .95, front * .75 + prec * .5), thunder, fogP };
  };
  /* Schneedecke: letzte 12 Tage aufsummiert, in 1-Stunden-Schritten */
  const snowCache = new Map(); KW.snowReset = () => snowCache.clear();
  KW.snowCover = ms => {
    const hr = Math.floor(ms / 36e5);
    const at = H => { if (snowCache.has(H)) return snowCache.get(H); let s = 0, w = 0, ice = 0, see = 0; for (let k = H - 24 * 12; k <= H; k++) { const q = KW.weatherAt(k * 36e5); s = clamp(s + q.snow * .16 - Math.max(0, q.temp - .6) * .0085 - q.rain * .05, 0, 1.0); w = clamp(w + q.rain * .5 + q.snow * .05 - .09 - Math.max(0, q.temp - 8) * .012, 0, 1); ice = clamp(ice + (q.temp < -1 ? -q.temp * .0032 : -(q.temp + 1) * .004), 0, 1); see = clamp(see + (q.temp < 0 ? -q.temp * .0016 : -q.temp * .0022) - q.rain * .01, 0, 1.2); } const r = [s, w, ice, see]; snowCache.set(H, r); if (snowCache.size > 60) snowCache.delete(snowCache.keys().next().value); return r; };
    const a = at(hr), b = at(hr + 1), t = ms / 36e5 - hr; return a.map((v, i) => mix(v, b[i], t));
  };

  /* Mondfinsternis: bei jedem sechsten Vollmond. Das Maximum liegt dort, wo der Mond bei dunklem Himmel 10-15.5 Grad hoch steht und frei von den Randbaeumen,
     meist sinkend rechts ueber dem See (morgens), sonst steigend links (abends): so laeuft die ganze Finsternis im Bild ab.
     Kernschatten 2.65 Mondradien, Halbschatten bis 4.7; der Mond zieht mit 4 Radien je Weltstunde durch (Zeitraffer wie alles),
     der Schatten kommt von links (Osten) und geht rechts hinaus.
     Liefert [Schattenmitte x, y in Mondradien relativ zum Mond, Kernschattenradius, Restlicht 0..1] oder null.
     Test: ?finster=<Weltstunden ab Maximum> erzwingt sie zur Uhrzeit des Bildes */
  const FIN_Q = new URLSearchParams(location.search).get('finster');
  const RU = 2.65, RP = 4.7, FV = 4, DG = 180 / Math.PI, finMemo = new Map();
  const finMax = k => {
    if (finMemo.has(k)) return finMemo.get(k);
    const h0 = (10 * k + 1.9) * 24, unter = KW.hash(k, 9, 4411) < .65;
    let best = null;
    for (let h = -36; h <= 36; h += .05) {
      const ms = (h0 + h) * 36e5, mo = KW.moon(ms), m0 = mo.alt * DG, m1 = KW.moon(ms + 18e4).alt * DG, x = 640 + 610 * Math.sin(mo.H);   // x wie R.himmelsort
      if (m0 < 10 || m0 > 15.5 || (m1 < m0) !== unter || KW.sun(ms).alt * DG > -14 || (unter ? x < 940 || x > 1140 : x < 130 || x > 340)) continue;
      if (best === null || Math.abs(h) < Math.abs(best)) best = h;
    }
    const r = best === null ? null : (h0 + best) * 36e5;
    finMemo.set(k, r); return r;
  };
  KW.finsternis = ms => {
    const k = Math.round((ms / 864e5 - 1.9) / 10);
    let t;
    if (FIN_Q !== null) t = +FIN_Q;
    else { if (!KW.finsternisAn || KW.hash(k, 7, 4411) > 1 / 6) return null; const mx = finMax(k); if (mx === null) return null; t = (ms - mx) / 36e5; }   // ruht (Wunsch 2026-12-02: keine Zufallsereignisse), nur ?finster=<h>
    const sx = FV * t, b = (KW.hash(k, 8, 4411) * 2 - 1) * 2.3;
    if (Math.hypot(sx, b) > RP + 1.05) return null;
    let f = 0, n = 0;
    for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) {
      const x = i * .42, y = j * .42; if (x * x + y * y > 1) continue;
      const dS = Math.hypot(x - sx, y - b), um = smooth(RU + .08, RU - .08, dS), pen = clamp((dS - RU) / (RP - RU), 0, 1);
      f += mix(mix(.35, 1, pen * pen), .012, um); n++;
    }
    return [sx, b, RU, f / n, smooth(RP + 1.05, RP - .5, Math.hypot(sx, b))];   // [4]: der Mond rundet sich zum Vollmond (Phase wird uebergangen)
  };

  KW.env = (ms, o) => {
    o = o || {}; const E = {}, sun = KW.sun(ms), moon = KW.moon(ms), S = KW.season(ms), deg = 180 / Math.PI, el = sun.alt * deg, w = o.weather || KW.weatherAt(ms), day = (ms / 36e5) % 24, T = KW.Tof(ms);
    E.ms = ms; E.S = S; E.w = w; E.el = el; E.t = o.t === undefined ? T % 86400 : o.t; E.T = T;
    const [zen, mid, hor, glow, ambS, ambG] = sample(el);
    const ov = w.over, cov = w.cover;
    const grey = c => { const l = c[0] * .3 + c[1] * .55 + c[2] * .15; return [l * .86, l * .92, l * 1.0]; };
    E.zen = mix3(zen, grey(zen).map(v => v * 1.0), ov * .85); E.mid = mix3(mid, grey(mid).map(v => v * .8), ov * .8); E.hor = mix3(hor, grey(hor).map(v => v * .72), ov * .75);
    E.glow = glow.map(v => v * (1 - ov * .8)); E.sunDisc = mix3([1.0, .42, .16], [1.0, .93, .74], smooth(-1, 10, el));
    E.stars = smooth(-6, -13, el) * (1 - ov) * (1 - cov * .3); E.cover = clamp(cov, 0, 1); E.over = ov * .9; E.cloudT = (T % 864000) * .3;
    const dayF = smooth(-7, 3, el), warm = smooth(9, -2, el) * smooth(-7.5, -2, el);
    E.cloudL = mix3(mix3([.035, .045, .10], [1.0, .97, .95], dayF), [1.0, .50, .40], warm * .85 * (1 - ov)); E.cloudD = mix3(mix3([.013, .02, .055], [.42, .48, .60], dayF), [.27, .16, .33], warm * .75 * (1 - ov));
    E.cloudL = mix3(E.cloudL, E.cloudL.map(v => v * .55), ov); E.cloudD = mix3(E.cloudD, E.cloudD.map(v => v * .6), ov);
    E.cloudL = E.cloudL.map(v => v * (1 - .34 * w.rain)); E.cloudD = E.cloudD.map(v => v * (1 - .24 * w.rain));
    // Lage am Himmel: Osten links, Westen rechts, ueber beide Monitore
    const pos = (alt, H) => [118 * Math.sin(H) / Math.max(.6, Math.sin(Math.acos(clamp(-Math.tan(KW.lat / deg) * Math.tan(sun.dec), -1, 1)))), 45 + alt * deg * .98];
    const sp = pos(sun.alt, sun.H), mp = pos(moon.alt, moon.H); E.sunP = [clamp(sp[0], -150, 150), sp[1], smooth(-12, 1, el) * (1 - .4 * smooth(10, 30, el)), smooth(-2.5, 0, el) * (1 - ov)]; E.moonP = [mp[0], mp[1], 0, smooth(-2, 3, moon.alt * deg) * (1 - ov) * mix(1, .35, smooth(-4, 6, el))]; E.moonLit = moon.lit; E.moonSgn = moon.phase < .5 ? 1 : -1; E.sid = T / 14;
    // Hauptlicht: Sonne, nachts Mond
    const sunUp = smooth(-2, 4, el), useSun = el > -3.2; const src = useSun ? sun : moon; const alt = Math.max(src.alt, .27), H = src.H;
    let L = [Math.cos(alt) * Math.sin(H) * 1.0, Math.sin(alt), -Math.cos(alt) * (.30 + .34 * Math.max(0, Math.cos(H)))]; if (!useSun && moon.alt < 0) L = [-.45, .75, -.48];
    const l = Math.hypot(...L); E.ldir = L.map(v => v / l);
    E.finst = KW.finsternis(ms); const mf = E.finst ? E.finst[3] : 1;   // Mondfinsternis: Restlicht dimmt das Mondlicht, rotes Licht in der Totalitaet
    if (useSun) { const c = mix3([1.0, .36, .13], mix3([1.0, .72, .42], [1.0, .93, .80], smooth(6, 26, el)), smooth(-1.5, 8, el)); const I = sunUp * mix(1.25, 1.8, smooth(2, 35, el)) * (1 - ov * .9); E.lcol = c.map(v => v * I); }
    else { const I = (.06 + .30 * moon.lit * mf * smooth(-2, 12, moon.alt * deg)) * (1 - ov * .75) * smooth(-3.2, -8, el), r = smooth(.4, .05, mf) * smooth(-2, 12, moon.alt * deg) * .35; E.lcol = [I * mix(.62, 1, r), I * mix(.78, .55, r), I * mix(1.25, .7, r)]; }
    const snowB = KW.snowCover(ms); E.snow = o.snow !== undefined ? o.snow : snowB[0]; E.wet = Math.max(snowB[1], w.rain * .8) * (1 - E.snow); E.ice = snowB[2]; E.seeEis = o.seeEis !== undefined ? o.seeEis : snowB[3]; E.seeTau = o.seeTau !== undefined ? o.seeTau : clamp(KW.snowCover(ms - 864e5)[3] - snowB[3], 0, 1); E.pud = smooth(.16, .62, E.wet) * (1 - E.snow) * (1 - E.ice * .8);
    const ab = mix(1, 1.18, E.snow); E.ambS = mix3(ambS, grey(ambS).map(v => v * 1.02), ov * .7).map(v => v * ab * .95); E.ambG = mix3(ambG, ambS, E.snow * .35).map(v => v * mix(1, .92, ov));
    const nightAdd = smooth(-6, -14, el) * .015; E.ambS = E.ambS.map((v, i) => v + nightAdd * [.7, .85, 1.3][i]);
    E.fog = mix3(E.hor, E.mid, .35).map(v => v * .96);
    { const l = E.fog[0] * .3 + E.fog[1] * .5 + E.fog[2] * .2, k = .8 * smooth(12, 1, el) * smooth(-10, -4, el) * (1 - ov); E.fog = mix3(E.fog, [l * .84, l * .74, l * 1.5], k); }
    const dawn = smooth(4.2, 6, day) * smooth(11, 8, day);
    E.mist = clamp(w.fogP * (dawn * .9 + .25 + smooth(17, 22, day) * .25) * (S.temp < 12 ? 1.15 : .8) + w.rain * .08 + w.snow * .12, 0, 1); E.haze = clamp(.2 + cov * .12 + w.rain * .2 + w.snow * .28 + E.mist * .3, 0, 1.2);
    { const zr = KW.hash(Math.floor(ms / 864e5), 7, 913);           // jeder Nebeltag anders: flache Decke oder dicke Suppe
      E.nebelH = o.nebelH !== undefined ? o.nebelH : (3.5 + 10 * zr) * (.45 + .55 * smooth(.15, .9, E.mist)); }
    { const Tw = clamp(KW.season(ms - 4 * 864e5).temp + 1, 1, 14);              // Wasser hinkt der Luft ein paar Wochen nach
      E.seerauch = o.seerauch !== undefined ? o.seerauch : smooth(5, 12, Tw - w.temp) * smooth(4, -1, w.temp) * (1 - .6 * smooth(.35, .75, w.wind)) * (1 - w.snow * .7) * (1 - w.rain); }
    { // Raureif: nach einer kalten, feuchten, windstillen Nacht sind Baeume und Gras weiss; taut, wenn die Sonne waermt
      const d0 = Math.floor(ms / 864e5) * 864e5, hh = (ms - d0) / 36e5, m5 = d0 + 5 * 36e5, n = KW.weatherAt(m5);
      const Tw5 = clamp(KW.season(m5 - 4 * 864e5).temp + 1, 1, 14), feucht = Math.max(smooth(.3, .7, n.fogP), smooth(5, 11, Tw5 - n.temp));
      const r0 = smooth(-1.5, -7, n.temp) * feucht * (1 - .8 * smooth(.3, .7, n.wind)) * (1 - n.rain) * (1 - .6 * n.snow);
      const weg = Math.max(smooth(9.5, 12.5, hh) * smooth(-8, -2.5, w.temp), smooth(-1, 2.5, w.temp) * smooth(7, 10, hh), w.rain);
      E.raureif = o.raureif !== undefined ? o.raureif : r0 * smooth(.5, 4, hh) * (1 - weg) * (hh < 18 ? 1 : 0); }
    { // Schoenwetter-Cumulus: quillt am spaeten Vormittag, am staerksten am Nachmittag, nicht an jedem Tag
      const zc = KW.hash(Math.floor(ms / 864e5), 8, 913), heute = zc > .28 ? .25 + .75 * (zc - .28) / .72 : 0;
      E.cumulus = o.cumulus !== undefined ? o.cumulus : heute * smooth(10, 13.5, day) * smooth(21.4, 17.5, day) * smooth(4, 13, S.temp) *
        (1 - smooth(.5, .85, cov)) * (1 - smooth(.02, .2, w.rain)) * (1 - smooth(.3, .7, E.mist)); }
    { // ferne Gewitterzelle hinter den Bergen: an heissen Sommertagen quillt nachmittags ein Turm mit Amboss, abends Wetterleuchten
      const dI = Math.floor(ms / 864e5), zg = KW.hash(dI, 10, 913), dy = S.doy;
      const heiss = KW.weatherAt(dI * 864e5 + 15 * 36e5).temp;
      const chance = smooth(160, 180, dy) * smooth(262, 240, dy) * (.15 + .4 * smooth(16, 24, heiss));
      const da = o.gewitter !== undefined ? 1 : (zg < chance ? 1 : 0);
      const st = da * smooth(12.6, 13.8, day) * (1 - smooth(22.6, 23.9, day)) * (1 - smooth(.08, .3, w.rain)) * (1 - smooth(.6, .92, cov));
      const g = o.gewitter !== undefined ? o.gewitter : smooth(12.8, 17.6, day);
      const D = 75 + 35 * KW.hash(dI, 12, 913);
      E.gew = [130 + 1020 * KW.hash(dI, 11, 913), st, 560 / D, KW.hash(dI, 13, 913) < .5 ? -1 : 1];
      E.gew2 = [g, 0, 0, 0];
      if (st > .01 && g > .6) {                                   // Wetterleuchten: kurze Doppelblitze im Inneren
        const k = Math.floor(T * 5), f = T * 5 - k, rate = .05 + .07 * smooth(17, 20, day);
        const k0 = KW.hash(k, 14, 913) < rate ? k : (KW.hash(k - 1, 14, 913) < rate ? k - 1 : null);
        if (k0 !== null) { const tt = (k === k0 ? f : 1 + f) / 5; const I = (tt < .05 ? 1 : (tt > .1 && tt < .16) ? .7 : tt < .3 ? .15 * (1 - tt / .3) : 0) * (.5 + .5 * KW.hash(k0, 15, 913));
          E.gew2 = [g, (KW.hash(k0, 16, 913) - .5) * 7, 2.5 + KW.hash(k0, 17, 913) * 7.5, I]; }
      }
    }
    { // Cirren: hohe Federwolken, oefter vor einem Wetterwechsel; an manchen Tagen mit 22-Grad-Ring und Nebensonnen
      const dI = Math.floor(ms / 864e5), zc = KW.hash(dI, 18, 913);
      const vor = Math.max(KW.weatherAt(ms + 6 * 36e5).rain, KW.weatherAt(ms + 12 * 36e5).rain, KW.weatherAt(ms + 18 * 36e5).rain);
      E.cirrus = o.cirrus !== undefined ? o.cirrus : clamp(smooth(.62, .95, zc) * (.5 + .5 * noise(T / 900, 18, 4)) + smooth(.08, .45, vor) * .75, 0, 1) * (1 - smooth(.75, .97, cov)) * (1 - smooth(.1, .4, w.rain));
      E.halo = o.halo !== undefined ? o.halo : (KW.hash(dI, 19, 913) < .45 ? 1 : 0) * smooth(.2, .45, E.cirrus);
    }
    { // Schneefahnen: an klaren, stuermischen Tagen im Winterhalbjahr weht Triebschnee von den Gipfeln
      const dI = Math.floor(ms / 864e5), zf = KW.hash(dI, 24, 913), saison = Math.max(smooth(160, 120, S.doy), smooth(285, 320, S.doy));
      const sturm = smooth(.3, .62, w.wind * .7 + KW.hash(dI, 25, 913) * .45);
      E.fahne = o.fahne !== undefined ? o.fahne : saison * (zf < .5 ? 1 : 0) * sturm * (1 - smooth(.35, .72, cov)) * (1 - smooth(.02, .15, w.rain + w.snow)) * (1 - E.over);
      E.fahneL = .6 + .9 * KW.hash(dI, 26, 913);
    /* Bluetenstaub der Nadelbaeume im spaeten Fruehling: gelbe Schlieren auf dem See, Regen waescht ihn weg */
    E.strahl = o.strahl !== undefined ? o.strahl : smooth(-4.5, -1, el) * (1 - smooth(7, 13, el)) * smooth(.18, .38, cov) * (1 - smooth(.78, .94, cov)) * (1 - E.over) * (1 - smooth(.05, .25, w.rain)) * (KW.hash(dI, 39, 913) < .65 ? 1 : 0);   // Wolkenstrahlen
    E.flaum = o.flaum !== undefined ? o.flaum : smooth(146, 155, S.doy) * (1 - smooth(176, 187, S.doy)) * (.3 + .7 * KW.hash(dI, 28, 913)) * (1 - smooth(.08, .3, w.rain)) * smooth(.04, .22, w.wind);   // Pappelflaum
    E.pollen = o.pollen !== undefined ? o.pollen : smooth(128, 142, S.doy) * (1 - smooth(168, 184, S.doy)) * (.35 + .65 * KW.hash(dI, 27, 913)) * (1 - smooth(.15, .5, w.rain));
    }
    { // Talnebel zwischen den Huegelketten: bildet sich in ruhigen Naechten, loest sich am Vormittag auf; im Herbst und nach Regen haeufiger
      const zt = KW.hash(Math.floor(ms / 864e5), 9, 913), dy = S.doy, herbst = (dy > 225 && dy < 335) || (dy > 85 && dy < 120) ? .22 : 0;
      const nass = Math.max(KW.weatherAt(ms - 432e5).rain, KW.weatherAt(ms - 216e5).rain);
      const heute = smooth(.55, .85, zt + herbst + nass * .5);
      E.talnebel = o.talnebel !== undefined ? o.talnebel : heute * smooth(.5, 3.5, day) * smooth(11.2, 7.8, day) * (.55 + .45 * smooth(8.8, 7, day)) *
        (1 - smooth(.3, .6, w.wind)) * (1 - smooth(.2, .6, w.rain)) * (1 - .6 * w.snow) * (1 - .5 * smooth(.6, 1, cov));
      // Walddampf: kurz nach einem Schauer, wenn es mild ist und hell wird
      const vorher = Math.max(KW.weatherAt(ms - 36e5).rain, KW.weatherAt(ms - 72e5).rain, KW.weatherAt(ms - 108e5).rain);
      E.walddampf = o.walddampf !== undefined ? o.walddampf : smooth(.12, .45, vorher) * (1 - smooth(.04, .22, w.rain)) * smooth(3, 9, w.temp) * smooth(-3, 4, el) * (1 - .6 * smooth(.4, .8, w.wind)); }
    E.wind = w.wind; E.rain = w.rain; E.snowFall = w.snow; E.cloudShadow = (1 - ov) * smooth(5, 15, el) * .55 * smooth(.15, .4, cov);
    E.dark = smooth(2, -5, el); E.aurora = 0; { const n = hash(KW.dayOf(ms - 432e5), 77, 5); if (n > .78) E.aurora = smooth(-12, -16, el) * (1 - ov) * (.5 + .5 * noise(T / 40, 3, 8)); }
    E.lightning = 0; if (w.thunder) { const k = Math.floor(T / 7), q = hash(k, 5, 5); const tt = T - k * 7 - q * 5; if (hash(k, 6, 5) < .6 && tt > 0 && tt < .5) E.lightning = (tt < .08 || (tt > .16 && tt < .24)) ? 1 : 0; }
    { const p = KW.weatherAt(ms - 15e5).rain; E.bow = o.weather && o.weather.bow !== undefined ? o.weather.bow : smooth(.08, .3, Math.max(p, w.rain)) * smooth(.5, .15, w.rain) * smooth(.75, .3, ov) * smooth(3, 8, el) * smooth(44, 30, el) * smooth(1, 4, w.temp); }
    E.hands = [(day % 12) / 12 * 6.28319, (day % 1) * 6.28319];
    E.sail = -(T % 86400) * .28; E.wheel = (T % 86400) * .55 * (1 - E.ice * .9); E.forge = 0; { const a = smooth(7, 1, el) * smooth(-5.5, -1, el) * (1 - ov) * (1 - .3 * cov); E.alp = [1.25 * a, .42 * a, .26 * a]; } E.advent = KW.isAdvent(ms); E.melt = smooth(14, 2, S.temp);
    const doy = S.doy; E.crop = [smooth(175, 205, doy), doy < 100 ? 0 : doy < 215 ? smooth(100, 170, doy) : 0, smooth(200, 250, doy) * .8, doy > 120 && doy < 268 ? smooth(120, 190, doy) : 0];
    E.grade = [1, 1, 1]; E.lights = [];
    return E;
  };

  /* Kondensstreifen: Linienflugzeuge in 9.5-12 km Hoehe, ziehen ueber das schmale Himmelsband (52-130 km, weiter weg verschwinden sie hinter den Bergen).
     An feuchten Tagen (oft mit Cirren) bleiben die Streifen lange stehen, verbreitern sich und treiben mit dem Hoehenwind;
     nach Sonnenuntergang leuchten sie noch rosa, nachts sieht man nur das Blitzlicht. E.kon / E.kon2: je Streifen
     [u, v Flugzeug, u, v Streifenende] und [Halbbreite vorn, hinten, Deckkraft, Lichtpunkt] in Panorama-Pixeln. Braucht E.windD. */
  KW.kondens = (E, C) => {
    const T = E.T, dI = Math.floor(E.ms / 864e5), el = E.el, kon = new Float32Array(12), kon2 = new Float32Array(12);
    E.kon = kon; E.kon2 = kon2;
    const test = E.konTest, feucht = test !== undefined ? test : clamp(.2 + E.cirrus * 1.3 + (hash(dI, 22, 913) - .5) * .7, 0, 1), Lp = 30 + 700 * feucht * feucht;
    const hw = 12 + 26 * hash(dI, 23, 913), licht = smooth(-7.5, -2, el) * (1 - smooth(.72, .97, E.cover)) * (1 - smooth(.05, .3, E.w.rain));
    const RE = 6371000, P = 300, k0 = Math.floor(T / P);
    const proj = (X, Y, Z) => [C.CX0 + C.F0 * X / Z, C.YH0 - C.F0 * (Y - X * X / (2 * RE) - Z * Z / (2 * RE) - C.EH) / Z];
    let n = 0;
    for (let k = k0 + 1; k >= k0 - 4 && n < 3; k--) {
      if (hash(k, 1, 951) > .62 && test === undefined) continue;
      const tc = (k + hash(k, 2, 951)) * P, t = T - tc;
      if (Math.abs(t) > 950) continue;
      const ph = (hash(k, 3, 951) - .5) * 1.7, Dc = test !== undefined ? 56000 + 20000 * hash(k, 4, 951) : 52000 + 80000 * hash(k, 4, 951) ** 1.3, Y = 9500 + 2500 * hash(k, 6, 951);
      const hd = ph + (hash(k, 5, 951) < .5 ? 1 : -1) * (Math.PI / 2 + (hash(k, 7, 951) - .5) * .9), v = 225 + 30 * hash(k, 8, 951);
      const cx = Dc * Math.sin(ph), cz = Dc * Math.cos(ph), dx = Math.sin(hd) * v, dz = Math.cos(hd) * v;
      const age = Math.min(Lp, t + 950);
      let ax = cx + dx * t, az = cz + dz * t, bx = cx + dx * (t - age) + E.windD[0] * hw * age, bz = cz + dz * (t - age) + E.windD[1] * hw * age;
      const zmin = 4000;
      if (az < zmin && bz < zmin) continue;
      const vorn = az >= zmin;                                       // Flugzeug selbst im Bild?
      if (az < zmin) { const f = (zmin - az) / (bz - az); ax += (bx - ax) * f; az = zmin; }
      if (bz < zmin) { const f = (zmin - bz) / (az - bz); bx += (ax - bx) * f; bz = zmin; }
      const A = proj(ax, Y, az), B = proj(bx, Y, bz);
      if ((A[0] < -60 && B[0] < -60) || (A[0] > 1340 && B[0] > 1340) || (A[1] > C.YH0 + 4 && B[1] > C.YH0 + 4)) continue;
      const wA = C.F0 * 22 / az, wB = C.F0 * (22 + 3.8 * age) / bz;
      const nacht = smooth(-4, -9, el) * (1 - smooth(.8, .97, E.cover));
      const blitz = vorn ? Math.max(nacht * (((T * 1.1 + k * .37) % 1) < .06 ? 1 : 0) + nacht * .18, licht * .22) : 0;
      kon.set([A[0], A[1], B[0], B[1]], n * 4); kon2.set([wA, wB, .8 * licht, blitz], n * 4); n++;
    }
  };

  /* Ferne Schauer: Quellwolken mit Regenvorhang oder Fallstreifen 18-45 km weit, im Fruehling und Herbst (seltener im
     Sommer), wenn es am See selbst trocken ist. Jede Zelle waechst, regnet sich aus und zerfaellt in 2-3 Weltstunden. */
  KW.schauer = (E, C) => {
    const T = E.T, dI = Math.floor(E.ms / 864e5), doy = E.S.doy, sch = new Float32Array(8), sch2 = new Float32Array(8);
    E.sch = sch; E.sch2 = sch2;
    const test = E.schTest, rain = E.w.rain + (E.w.snow || 0);
    const sp = Math.max(smooth(70, 95, doy) * (1 - smooth(150, 175, doy)), smooth(255, 280, doy) * (1 - smooth(310, 330, doy)), .15 * smooth(170, 190, doy) * (1 - smooth(235, 255, doy)));
    const ok = test !== undefined ? 1 : (hash(dI, 31, 977) < .08 + .55 * sp ? 1 : 0) * (1 - smooth(.06, .18, rain)) * smooth(.1, .28, E.cover) * (1 - smooth(.72, .9, E.cover)) * (1 - E.over);
    if (ok < .01) return;
    const P = 150, k0 = Math.floor(T / P);
    let n = 0;
    for (let k = k0; k >= k0 - 2 && n < 2; k--) {
      if (test === undefined && hash(k, 1, 978) > .62) continue;
      const L = 130 + 70 * hash(k, 3, 978), t0 = (k + hash(k, 2, 978) * .45) * P;
      const a = test !== undefined ? (n ? -1 : test) : (T - t0) / L;
      if (a < 0 || a > 1) continue;
      const D = test !== undefined ? 24 : 17 + 14 * hash(k, 4, 978), s = C.F0 / D;
      const drift = E.windD[0] * (.012 + .03 * E.wind) * a * L;       // km
      const hz = hash(k, 5, 978), u = (test !== undefined ? 1180 : hz < .42 ? 400 + 280 * hz / .42 : hz < .8 ? 1080 + 240 * (hz - .42) / .38 : -40 + 180 * (hz - .8) / .2) + drift * s;   // neben die Vulkane
      const g = smooth(0, .45, a), r = smooth(.25, .5, a) * (1 - smooth(.78, .97, a)) * (.45 + .55 * hash(k, 6, 978));
      const al = smooth(0, .1, a) * (1 - smooth(.82, 1, a)) * ok;
      sch.set([u, s, g, al], n * 4);
      sch2.set([test !== undefined ? smooth(.25, .5, a) : r, E.windD[0] * (.18 + .35 * E.wind), hash(k, 7, 978) * 50, 1.25 + .6 * hash(k, 8, 978)], n * 4);
      n++;
    }
  };

  /* Starenschwarm: an Herbst- und Winterabenden tanzt ueber dem fernen Ufer ein Schwarm, bevor er ins Schilf faellt.
     E.mur = [u, y (Panorama), px je m, Deckkraft | Einfall 0..1, Saat, Entfernung m, halbe Breite m] */
  KW.stare = (E, C) => {
    const dI = Math.floor(E.ms / 864e5), doy = E.S.doy, mur = new Float32Array(8);
    E.mur = mur;
    const test = E.murTest, hh = (E.ms / 36e5) % 24;
    const saison = Math.max(smooth(268, 290, doy), 1 - smooth(40, 62, doy));
    const tag = test !== undefined ? 1 : (hash(dI, 33, 977) < .5 * saison ? 1 : 0) * (1 - smooth(.08, .22, E.w.rain + (E.w.snow || 0))) * (1 - smooth(.5, .78, E.wind)) * (1 - E.over * .8);
    if (tag < .01 || (test === undefined && hh < 12)) return;
    const a = test !== undefined ? test : (11 - E.el) / 14;             // beginnt bei 11 Grad Sonnenhoehe, faellt bei -3 Grad ein
    if (a < 0 || a > 1) return;
    const D = 1300 + 900 * hash(dI, 34, 977), s = C.F0 / D, ein = smooth(.74, 1, a);
    const hz = test !== undefined ? .3 : hash(dI, 35, 977);              // vor freiem Himmel, nicht vor den Gipfeln
    const u = (hz < .55 ? 420 + 210 * hz / .55 : hz < .85 ? 1140 + 120 * (hz - .55) / .3 : -20 + 110 * (hz - .85) / .15) + 45 * Math.sin(E.T / 47 + dI);
    const hm = mix(150 + 80 * hash(dI, 36, 977) + 30 * Math.sin(E.T / 31 + dI * 2), 8, ein * ein);
    const al = smooth(0, .12, a) * (1 - smooth(.9, 1, a)) * tag;
    mur.set([u, C.YH0 - s * (hm - C.EH), s, al, ein, hash(dI, 37, 977) * 40, D, (130 + 90 * hash(dI, 38, 977)) * (1 - .45 * ein)]);
  };
  /* Lichter am grossen Vulkan: Huette, Nachtski an Winterabenden, Pistenraupen spaet nachts, Seilschaften im Fruehsommer vor Tagesanbruch.
     Bei Regen, Schnee, Nebel oder tiefer Bewoelkung verschwinden sie im Grau. berglicht=<Fortschritt> im Test schaltet alles ein */
  KW.bergLichter = (E, C) => {
    const b = new Float32Array(8); E.bergL = b;
    const test = E.bergTest, doy = E.S.doy, hh = (E.ms / 36e5) % 24, dI = Math.floor(E.ms / 864e5);
    const dk = smooth(.15, .6, E.dark);
    if (test !== undefined) { b.set([1, 1, test, E.T / 60 % 5000, 1, 1, 0, 0]); return; }
    if (dk < .01) return;
    const sicht = dk * (1 - smooth(.2, .5, E.w.rain + (E.w.snow || 0))) * (1 - E.over * .85) * (1 - smooth(.35, .8, E.mist || 0));
    if (sicht < .01) return;
    const winter = Math.max(1 - smooth(75, 95, doy), smooth(325, 340, doy));
    const ski = winter * (hash(dI, 41, 977) < .75 ? 1 : 0) * smooth(16.4, 16.8, hh) * (1 - smooth(21.6, 22, hh));
    const raupe = winter * (hh > 22.3 || hh < 5.2 ? 1 : 0);
    const saison = smooth(112, 128, doy) * (1 - smooth(198, 214, doy));
    const tour = saison * (hash(dI, 42, 977) < .7 ? 1 : 0) * (1 - smooth(.45, .65, E.wind)) * (hh < 9 ? 1 : 0);
    const s0 = (hh - .8 - hash(dI, 43, 977) * .6) / 5.3;
    b.set([sicht * (hh < 5.5 ? .55 : 1), ski * sicht, s0, E.T / 60 % 5000, tour * sicht * (s0 > 0 ? 1 : 0), raupe * sicht, 0, 0]);
  };
  /* Feuerwerk: am 4. Juli um 22:24 und an Silvester kurz vor Mitternacht schiesst die Stadt am anderen Seeende knapp eine Minute lang
     Raketen (1.2 km hinter dem Fernufer, Platz wechselt mit dem Jahr), zum Schluss das Finale. feuerwerk=<Sekunden in der Show> im Test */
  KW.feuerwerk = (E, C) => {
    const fw = E.fw = new Float32Array(24), fw2 = E.fw2 = new Float32Array(24); E.fwN = 0;
    const T = E.T, n = Math.floor(E.ms / 864e5); let t = -1, sd = 0;
    if (E.fwTest !== undefined) { t = E.fwTest; sd = 7; }
    else for (const dd of [0, -1]) for (const [k, hs] of [[24, 22.4], [47, 23.85]]) {
      const m = n + dd; if (((m + KW.Y0) % KW.YEAR + KW.YEAR) % KW.YEAR !== k) continue;
      const t0 = KW.Tg(m * 24 + hs); if (T >= t0 && T < t0 + 60) { t = T - t0; sd = m; }
    }
    if (t < 0 || (E.fwTest === undefined && E.rain > .4)) return;
    const Zf = 1200, pm = C.F0 / Zf, site = [470, 1085, 560][Math.floor(hash(sd, 61, 977) * 3)];
    const akt = [];
    for (let s = 0, i = 0; s < 53; i++) {
      const life = hash(sd * 7 + i, 62, 977) < .2 ? 4.4 : 2.9, a = t - s - 1.3;
      if (a > -1.3 && a < life) akt.push([s, i, a]);
      s += s < 42 ? .75 + 1.15 * hash(sd * 7 + i, 63, 977) : .2 + .22 * hash(sd * 7 + i, 63, 977);
    }
    akt.slice(-6).forEach(([s, i, a], j) => {
      const h = (q) => hash(sd * 7 + i, 64 + q, 977), fin = s >= 42;
      const typ = h(0) < .2 ? 1 : h(0) < .45 ? 2 : h(0) < .58 ? 3 : 0;
      const hb = 80 + 70 * h(1) + (fin ? 10 : 0), R = (30 + 32 * h(2)) * (fin ? 1.1 : 1) * pm;
      fw.set([site + (h(3) - .5) * 70 * pm, C.YH0 - hb * pm, a, h(4)], j * 4);
      fw2.set([R, typ, typ === 1 ? 0 : Math.floor(h(5) * 6), C.YH0], j * 4);
      E.fwN++;
    });
  };
  /* Wasserfall am fernen Huegel: Wasserfuehrung nach Jahreszeit (Schneeschmelze Maerz-Juni, Herbstregen) und Regen des
     letzten Tages; nach drei kalten Tagen im Winter gefroren. fall=<Wasser>[,<Eis>] im Test */
  KW.wasserfall = E => {
    if (E.fallTest) { E.fall = [E.fallTest[0], E.fallTest[1], 0, 1]; return; }
    const doy = E.S.doy, ms = E.ms, H = Math.floor(ms / 36e5);
    const c = KW.wasserfall.c || (KW.wasserfall.c = {});
    if (c.H !== H) {
      let regen = 0, kalt = 0;
      for (let k = 0; k < 6; k++) { const w = KW.weatherAt((H - k * 6) * 36e5); regen += w.rain / 6; }
      for (let k = 0; k < 6; k++) kalt += KW.weatherAt((H - k * 12) * 36e5).temp / 6;
      c.H = H; c.regen = regen; c.kalt = kalt;
    }
    const schmelze = smooth(60, 100, doy) * smooth(185, 150, doy), herbst = smooth(270, 300, doy) * smooth(360, 330, doy);
    const eis = smooth(-3, -9, c.kalt);
    const wasser = clamp(.15 + .8 * schmelze + .35 * herbst + 1.2 * c.regen, 0, 1) * (1 - eis);
    E.fall = [wasser, eis, 0, 1];
  };
  /* Satelliten in der Daemmerung (Sonne -4 bis -30 Grad, dann sind sie oben noch besonnt). Panorama: x West rechts, 5.2 P/Grad.
     ISS an manchen Abenden ~ wenn die Sonne -8.5 Grad erreicht, von West nach Ost, verloescht im Erdschatten; selten ein
     Starlink-Zug. iss=<s seit Beginn>, starlink=<s> im Test */
  KW.abend = n => {                                  // Weltstunde, zu der die Sonne abends -8.5 Grad erreicht (je Tag gemerkt)
    const c = KW.abend.c || (KW.abend.c = {}); if (c[n] !== undefined) return c[n];
    let a = 12, b = 24; for (let i = 0; i < 18; i++) { const m = (a + b) / 2; if (KW.sun(n * 864e5 + m * 36e5).alt * 57.3 > -8.5) a = m; else b = m; }
    const ks = Object.keys(c); if (ks.length > 8) delete c[ks[0]];
    return (c[n] = (a + b) / 2);
  };
  KW.satelliten = (E, C) => {
    const sat = E.sat = new Float32Array(24), zug = E.satZ = new Float32Array(8), T = E.T, n = Math.floor(E.ms / 864e5);
    const vis = E.issTest !== undefined || E.zugTest !== undefined ? 1 : smooth(-3.5, -8, E.el) * smooth(-32, -22, E.el);
    if (vis < .01) return;
    let j = 0;
    const he = KW.abend(n), t0 = KW.Tg(n * 24 + he);
    // ISS: rechts herein, flacher Bogen, verloescht auf 55-90 % der Bahn
    if (E.issTest !== undefined || hash(n, 95, 977) < .3) {
      const D = 150 + 50 * hash(n, 96, 977), t = E.issTest !== undefined ? E.issTest : T - t0 - 40 * hash(n, 97, 977), f = t / D;
      if (f > 0 && f < 1) {
        const emax = 8 + 9 * hash(n, 98, 977), fs = .55 + .35 * hash(n, 99, 977), aus = smooth(fs, fs - .04, f);
        sat.set([1390 - 1520 * f, C.YH0 - 5.2 * emax * Math.sin(Math.PI * (.08 + .84 * f)), 1.7 * aus * smooth(0, .03, f), smooth(fs - .1, fs, f)], 0); j = 1;
      }
    }
    // gewoehnliche Satelliten: alle 20 s vielleicht einer, gerade Bahn ueber 70-160 s
    const k0 = Math.floor(T / 20);
    for (let k = k0; k > k0 - 9 && j < 6; k--) {
      if (hash(k, 101, 977) > .42) continue;
      const D = 70 + 90 * hash(k, 102, 977), t = T - (k + hash(k, 103, 977)) * 20, f = t / D;
      if (f < 0 || f > 1) continue;
      const xa = -60 + 1400 * hash(k, 104, 977), xb = xa + (hash(k, 105, 977) < .5 ? -1 : 1) * (350 + 700 * hash(k, 106, 977));
      const ya = 4 + 70 * hash(k, 107, 977), yb = 4 + 70 * hash(k, 108, 977);
      const fs = hash(k, 109, 977) < .35 ? .35 + .5 * hash(k, 110, 977) : 2, aus = smooth(fs, fs - .06, f);
      sat.set([xa + (xb - xa) * f, ya + (yb - ya) * f, (.22 + .42 * hash(k, 111, 977)) * aus * smooth(0, .06, f) * smooth(1, .94, f), smooth(fs - .12, fs, f)], j * 4); j++;
    }
    for (let i = 0; i < j; i++) sat[i * 4 + 2] *= vis;
    // Starlink-Zug: 22-40 Glieder im Abstand ~3.5 P, zieht von West nach Ost; die vorderen verschwinden nacheinander im Schatten
    if (E.zugTest !== undefined || hash(n, 112, 977) < .06) {
      const t = E.zugTest !== undefined ? E.zugTest : T - t0 - 300, N = 22 + Math.floor(18 * hash(n, 113, 977)), v = 7.5, sp = 3.6;
      const dy = -.05 + .1 * hash(n, 114, 977), L = Math.hypot(1, dy), ex = -sp / L, ey = sp * dy / L, len = N * sp + 1500;
      if (t > 0 && t * v < len) {
        const s = t * v, hx = 1380 - s / L, hy = 18 + 38 * hash(n, 115, 977) - s * dy / L;
        zug.set([hx, hy, -ex, -ey, N, .5 * vis * smooth(0, 4, t), 300 + 500 * hash(n, 116, 977), -1]);
      }
    }
  };
  /* Ferner Waldbrand: in jedem zweiten Weltjahr brennt es im Spaetsommer (Welttag k 29-34) knapp drei Tage lang hinter der
     fernen Kette (~30 km). Zuendung am ersten Tag um 13 h, Rauch am staerksten am spaeten Nachmittag, mit Pyrocumulus, nachts
     glimmt der Fuss. waldbrand=<Staerke>[,<Glut>] im Test */
  KW.waldbrand = (E, C) => {
    const b = E.brand = new Float32Array(8), m = Math.floor(E.ms / 864e5) + KW.Y0, hh = (E.ms / 36e5) % 24;
    const k = (m % KW.YEAR + KW.YEAR) % KW.YEAR, jahr = Math.floor(m / KW.YEAR), sd = hash(jahr, 93, 977);
    let st = 0, gl = 0, cap = 0;
    if (E.brandTest) { st = E.brandTest[0]; gl = E.brandTest[1]; cap = smooth(.7, .95, st); }
    else if (hash(jahr, 91, 977) < .5) {
      const x = k - (29 + Math.floor(hash(jahr, 92, 977) * 6)) + (hh - 13) / 24;   // Tage seit der Zuendung
      if (x > 0 && x < 2.9) {
        const verlauf = smooth(0, .12, x) * smooth(2.9, 2.25, x) * (.7 + .3 * smooth(.4, 1.1, x)) * (1 - .6 * smooth(.2, .7, E.rain));
        st = verlauf * (.5 + .5 * smooth(10, 16, hh) * smooth(23.5, 19.5, hh));
        cap = smooth(.72, .92, st) * (1 - smooth(.1, .4, E.rain));
        gl = smooth(3, -5, E.el) * verlauf;
      }
    }
    if (st + gl < .01) return;
    const wx = E.brandWind !== undefined ? E.brandWind : E.windD[0] * (.45 + .8 * Math.min(1, E.wind)), wd = Math.sign(wx || -1) * clamp(Math.max(.35, Math.abs(wx)), 0, 1);   // eine Rauchsaeule lehnt sich immer
    b.set([430 + (sd - .5) * 40, 90.5, st, sd, gl, wd, cap, 0]);
  };
  /* Fruehjahrslawinen am grossen Vulkan (doy 75-170, warme Nachmittage 11.5-17.5 h, bis zu zwei am Tag) in einer von vier
     Rinnen; die Bahn bleibt danach noch gut eine Stunde Weltzeit sichtbar. lawine=<s seit Abgang>[,<Rinne>] im Test */
  KW.LAWINEN = [[868, 38, 861, 70], [876.5, 39, 884, 70.5], [862, 45, 850, 72], [856.5, 52, 842, 75]];
  KW.lawine = (E, C) => {
    const law = E.law = new Float32Array(8), T = E.T, n = Math.floor(E.ms / 864e5), doy = E.S.doy;
    let t = -1, k = 0, sd = 0;
    if (E.lawTest) { t = E.lawTest[0]; k = E.lawTest[1] % 4; sd = .37; }
    else if (doy >= 75 && doy <= 170) for (let j = 0; j < 2; j++) {
      if (hash(n, 81 + j, 977) > (j ? .22 : .5)) continue;
      const t0 = KW.Tg(n * 24 + 11.5 + 6 * hash(n, 83 + j, 977));
      if (T >= t0 && T < t0 + 420 && (t < 0 || T - t0 < t)) { t = T - t0; k = Math.floor(hash(n, 85 + j, 977) * 4); sd = hash(n, 87 + j, 977); }
    }
    if (t < 0) return;
    const r = KW.LAWINEN[k];
    law.set([r[0], r[1], r[2], r[3], t, smooth(420, 300, t), sd, smooth(-2, 4, E.el)]);
  };
  /* Uferstrasse am fernen Ufer (640 m): in der Daemmerung und nachts Autos mit Licht, abends mehr, nach Mitternacht kaum;
     jedes zehnte ist ein Holzlaster. autos=<Verkehr 0..1> im Test erzwingt Dunkelheit und Verkehr */
  KW.autos = (E, C) => {
    const a = E.autos = new Float32Array(32); E.autoN = 0;
    const test = E.autoTest, hh = (E.ms / 36e5) % 24, licht = test !== undefined ? 1 : smooth(5, -2, E.el);
    if (licht < .01) return;
    const rate = test !== undefined ? test : hh >= 17 && hh < 23 ? .5 : hh >= 23 || hh < 1 ? .28 : hh < 4.5 ? .08 : .38;
    const T = E.T, I = 11, PM = C.F0 / 640, k0 = Math.floor(T / I); let n = 0;
    for (let k = k0; k > k0 - 10 && n < 8; k--) {
      if (hash(k, 71, 977) > rate) continue;
      const t = T - (k + hash(k, 72, 977) * .6) * I; if (t < 0) continue;
      const dir = hash(k, 73, 977) < .5 ? 1 : -1, laster = hash(k, 74, 977) < .1, v = (laster ? 16 : 19 + 8 * hash(k, 75, 977)) * PM;
      const x = (dir > 0 ? 110 : 1200) + dir * v * t;
      if (x < 100 || x > 1210) continue;
      a.set([x, dir, laster ? 1 : 0, licht * (.8 + .2 * hash(k, 76, 977))], n * 4); n++;
    }
    E.autoN = n;
  };
  /* Fischschwarm im versunkenen Wald: zieht tagsueber in weiten Boegen unter beiden Bildschirmen durch (Tiefe 2.7-5 m, 34-42 m weit, ueber dem Grund);
     wenn er abbremst und wendet, blitzt er silbern. schwarm=<X in m> im Test stellt ihn dorthin */
  KW.schwarm = (E, C) => {
    const s = new Float32Array(8); E.schw = s;
    const T = E.T, dI = Math.floor(E.ms / 864e5), sd = hash(dI, 51, 977) * 6.28;
    const al = smooth(-7, 1, E.el) * (1 - .5 * smooth(.3, .9, E.seeEis || 0));
    if (al < .01 && E.schwTest === undefined) return;
    const X = E.schwTest !== undefined ? E.schwTest : 32 * Math.sin(T / 190 + sd) + 8 * Math.sin(T / 57 + sd * 2);
    const vx = 32 / 190 * Math.cos(T / 190 + sd) + 8 / 57 * Math.cos(T / 57 + sd * 2);
    const wend = 1 - smooth(.06, .2, Math.abs(vx));
    const Z = 38 + 4 * Math.sin(T / 97 + sd + 1), tief = 3.9 + 1.2 * Math.sin(T / 71 + sd * 3);
    s.set([X, tief, Z, E.schwTest !== undefined ? 1 : al, .5 + .5 * wend, sd * 10, 3.4 + 1.1 * Math.sin(T / 83 + sd), T * 1.4 % 6283]);
  };
})();
