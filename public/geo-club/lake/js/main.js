'use strict';
/* Klarer See · Start und Takt */
(() => {
  const q = new URLSearchParams(location.search), R = KS.R;
  const opt = { side: KS.SIDE, keep: q.has('dbg') };
  if (q.has('w')) { opt.fw = +q.get('w'); opt.fh = +q.get('h'); }
  KW.lat = 44;                                   // Kaskaden in Oregon
  KW.isAdvent = () => false;
  /* Zeit wie in der Kleinen Welt: T in echten Sekunden; zum Testen ?t=<Tag>.<Stunde> oder t=d<Tag im Jahr>.<Stunde> */
  let Tfix = null, speed = 1, base = Date.now(), fps = +(q.get('fps') || 30);
  const parseT = s => { const m = String(s).match(/^(d?)(\d+)(?:\.(\d+(?:\.\d+)?))?$/); if (!m) return 0; let d = +m[2]; if (m[1]) { const k = Math.floor((d - 1) / 365 * KW.YEAR); d = Math.ceil((KW.D0 - k + KW.Y0) / KW.YEAR) * KW.YEAR + k - KW.Y0; } return d * KW.DAY + KW.sOf(+(m[3] || 12)); };
  if (q.has('t')) Tfix = parseT(q.get('t'));
  if (q.has('speed')) speed = +q.get('speed');
  KW.Tnow = () => Tfix !== null ? Tfix + (Date.now() - base) / 1000 * speed : KW.Treal(Date.now());
  KW.now = () => KW.msOf(KW.Tnow());
  KW.setTime = (s, sp) => { Tfix = typeof s === 'number' ? s : parseT(s); base = Date.now(); speed = sp || 0; };
  const wo = {}; KW.force = wo;
  const hm = q.get('himmel');
  if (hm === 'klar') Object.assign(wo, { rain: 0, snow: 0, cover: .05, over: 0, fogP: 0 });
  if (hm === 'wolken') Object.assign(wo, { rain: 0, snow: 0, cover: .55, over: .1, fogP: 0 });
  if (hm === 'regen') Object.assign(wo, { rain: .8, snow: 0, cover: 1, over: .9 });
  if (hm === 'schnee') Object.assign(wo, { rain: 0, snow: .7, cover: 1, over: .8, temp: -4 });
  if (hm === 'nebel') Object.assign(wo, { rain: 0, snow: 0, cover: .4, over: .3, fogP: 1, wind: .05 });
  if (q.has('wind')) wo.wind = +q.get('wind');
  const eisQ = q.has('eis') ? +q.get('eis') : null, schneeQ = q.has('schneedecke') ? +q.get('schneedecke') : null;

  /* Was main zum Licht noch dazurechnet: Windrichtung, Foehnwolken ueber dem Vulkan */
  const zusatz = E => {
    const h = E.ms / 36e5, a = 2.4 + (KW.fbm(h / 30, 1.5, 55, 2) - .5) * 3.2;
    E.windD = [Math.cos(a), Math.sin(a)];
    if (q.has('kondens')) E.konTest = +q.get('kondens');
    KW.kondens(E, R.C);
    if (q.has('schauer')) E.schTest = +q.get('schauer');
    KW.schauer(E, R.C);
    if (q.has('stare')) E.murTest = +q.get('stare');
    KW.stare(E, R.C);
    if (q.has('berglicht')) E.bergTest = +q.get('berglicht');
    if (q.has('venus')) E.venusTest = +q.get('venus');
    KW.bergLichter(E, R.C);
    if (q.has('schwarm')) E.schwTest = +q.get('schwarm');
    KW.schwarm(E, R.C);
    if (q.has('feuerwerk')) E.fwTest = +q.get('feuerwerk');
    KW.feuerwerk(E, R.C);
    if (q.has('autos')) E.autoTest = +q.get('autos');
    KW.autos(E, R.C);
    if (q.has('lawine')) { const v = q.get('lawine').split(','); E.lawTest = [+v[0], +(v[1] || 0)]; }
    KW.lawine(E, R.C);
    if (q.has('waldbrand')) { const v = q.get('waldbrand').split(','); E.brandTest = [+v[0], +(v[1] || 0)]; if (v[2] !== undefined) E.brandWind = +v[2]; }
    KW.waldbrand(E, R.C);
    if (q.has('iss')) E.issTest = +q.get('iss'); if (q.has('starlink')) E.zugTest = +q.get('starlink');
    KW.satelliten(E, R.C);
    if (q.has('fall')) { const v = q.get('fall').split(','); E.fallTest = [+v[0], +(v[1] || 0)]; }
    KW.wasserfall(E);
    E.lens = KW.smooth(.55, .72, KW.fbm(h / 9, 3.5, 71, 2)) * (1 - E.over) * KW.smooth(.22, .45, E.wind) * (1 - E.rain);
    if (q.has('lens')) E.lens = +q.get('lens');
  };

  const start = async () => {
    await R.init(document.getElementById('c'), opt);
    if (KS.leben) await KS.leben.init();
    if (KS.W3) { try { await KS.W3.init(); } catch (e) { console.error('welt3d', e); KS.W3.ready = false; } }
    KW.tick = () => {
      const T = KW.Tnow(), ms = KW.msOf(T); R.resize();
      const o = {}; if (Object.keys(wo).length) { o.weather = Object.assign(KW.weatherAt(ms), wo); if (wo.snowCover !== undefined) o.snow = wo.snowCover; } if (eisQ !== null) o.seeEis = eisQ; if (q.has('tau')) o.seeTau = +q.get('tau'); if (schneeQ !== null) o.snow = schneeQ; if (q.has('seerauch')) o.seerauch = +q.get('seerauch'); if (q.has('raureif')) o.raureif = +q.get('raureif'); if (q.has('nebelh')) o.nebelH = +q.get('nebelh'); if (q.has('cumulus')) o.cumulus = +q.get('cumulus'); if (q.has('gewitter')) o.gewitter = +q.get('gewitter'); if (q.has('cirrus')) o.cirrus = +q.get('cirrus'); if (q.has('halo')) o.halo = +q.get('halo'); if (q.has('fahne')) o.fahne = +q.get('fahne'); if (q.has('pollen')) o.pollen = +q.get('pollen'); if (q.has('flaum')) o.flaum = +q.get('flaum'); if (q.has('strahl')) o.strahl = +q.get('strahl'); if (q.has('talnebel')) o.talnebel = +q.get('talnebel'); if (q.has('dampf')) o.walddampf = +q.get('dampf');
      const E = KW.env(ms, o); zusatz(E);
      const F = KS.leben ? KS.leben.frame(T, E) : null;
      if (KW.music) KW.music.draw(); if (KW.wetter) KW.wetter.draw();
      R.frame(E, T, F); KW.E = E;
    };
    let prev = 0; const loop = t => { requestAnimationFrame(loop); if (t - prev < 1000 / fps - 3) return; prev = t; KW.tick(); };
    if (!q.has('dbg')) requestAnimationFrame(loop);
    R.canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); setTimeout(() => location.reload(), 2000); });
    KW.shot = () => { KW.tick(); R.gl.finish(); return R.canvas.toDataURL('image/png'); };
    KW.ready = true;
  };
  window.wallpaperPropertyListener = {
    applyGeneralProperties: p => { if (p.fps) fps = Math.max(10, Math.min(60, p.fps)); },
    applyUserProperties: p => { if (KW.music && (p.musik || p.musikrand)) KW.music.set(p.musik ? ['aus', 'links', 'rechts'][+p.musik.value] : undefined, p.musikrand ? +p.musikrand.value : undefined); if (KW.wetter && p.wetter) KW.wetter.set(p.wetter.value ? 'an' : 'aus'); }
  };
  start().catch(e => { KW.err = String(e && e.stack || e); document.title = 'ERR'; console.error(e); });
})();
