'use strict';
/* Klarer See · Shader
   Alle Bildpunkte werden in Panorama-Einheiten gedacht (1280 x 360 ueber beide Monitore, wie die Skizze).
   g0/g1/g2 sind G-Puffer aus bake/backe.py: was liegt dort, nicht wie es beleuchtet ist. */
(() => {
  const S = KS.SH = {};
  S.vs = `#version 300 es
in vec2 aP; void main(){ gl_Position = vec4(aP, 0., 1.); }`;

  S.kopf = `#version 300 es
precision highp float; precision highp int; precision highp sampler2D;
uniform float uK, uU0, uT;
uniform int uHv, uW, uB0;
uniform int uNull;   // immer 0 (nie gesetzt): Schleifengrenzen "N + uNull", damit D3D die Schleifen nicht aufrollt (Kompilierzeit)
uniform vec3 uZen, uMid, uHor, uGlow, uSunC, uFog, uL, uLc, uAmbS, uAmbG, uCloudL, uCloudD, uAlp;
uniform vec4 uSun, uMoon, uSchn, uBogen, uSchnF, uSchnZ;
uniform vec4 uFinst;   // Mondfinsternis: Schattenmitte relativ zum Mond (Mondradien, y nach unten), Kernschattenradius (0 = keine), Restlicht   // Schnuppe: Kopf+Schweifende | Feuerkugel, Zerfall, Spur, Spurbreite | Spur Anfang+Ende
uniform float uSid;   // Sternzeit (rad): der Himmel dreht sich mit Sonne und Jahr
uniform vec4 uPlan[4]; uniform float uPlanV;   // Venus, Mars, Jupiter, Saturn: RA, Dek (rad), Helligkeit (mag), Farbe; Sichtbarkeit
uniform float uSchnI;
uniform vec4 uBahn;  // freigeschaufelte Eisbahn (Mitte X, Z, Halbachsen)
uniform vec2 uTau;   // Rinne am Ufer beim Tauen (m), Tauwetter 0..1
uniform vec4 uSpur, uSpur2;  // Trittspuren im Schnee auf dem Eis (X0, Z0, X1, Z1): Eisangler, Hirschtrupp
uniform vec4 uEis;   // Reichweite des Eises (m), Schnee darauf, Abdunklung unter dem Eis, Eisdicke an der Scheibe (m)
uniform float uCum, uTal, uDampf;
uniform vec4 uGew, uGew2;
uniform vec2 uCirr;
uniform vec4 uKon[3], uKon2[3];
uniform vec4 uSch[2], uSch2[2];   // ferne Schauer: u, px/km, Wachstum, Deckkraft | Regen, Schraege, Saat, Basis (km)
uniform float uPollen;   // Bluetenstaub auf dem See 0..1
uniform float uFlaum;    // Pappelflaum in der Luft 0..1
uniform float uStrahl;
uniform vec3 uVen;   // Erdschatten und Venusguertel: Staerke, Oberkante des Schattens (px ueber dem Horizont), u des Gegenpunkts
uniform vec4 uBergL, uBergL2;
uniform vec4 uFw[6], uFw2[6];
uniform vec4 uAuto[8];   // Uferstrasse: x (P), Richtung, Art (0 Auto, 1 Holzlaster), Licht
uniform float uAutoN;
uniform vec4 uSat[6], uSatZ, uSatZ2;   // Satelliten: x, y, Helligkeit, Roete | Starlink-Zug: Kopf xy, Schritt xy | Anzahl, Helligkeit, Schattengrenze x, Richtung
uniform vec4 uFall;   // Wasserfall am fernen Huegel: Wasser, Eis, -, an
uniform vec4 uBrand, uBrand2;   // ferner Waldbrand: Fuss x, y, Staerke, Saat | Glut nachts, Wind, Pyrocumulus, -
uniform vec4 uLaw, uLaw2;   // Lawine am Vulkan: Anriss xy, Auslauf xy | Sekunden seit Abgang, Bahn sichtbar, Saat, Licht   // Feuerwerk: Mitte x/y (P), Alter (s, <0 Aufstieg), Saat | Radius (P), Art, Farbe, Startlinie y
uniform float uFwN;
uniform vec4 uSchw, uSchw2;   // Fischschwarm: Mitte X, Tiefe, Z, Deckkraft | Blitzstaerke, Saat, halbe Breite (m), Wendephase   // Lichter am grossen Vulkan: Huette, Nachtski, Seilschaft (Fortschritt), Raupen (Zeit) | Seilschaft, Raupen, frei, frei   // Wolkenstrahlen bei tiefer Sonne 0..1
uniform vec4 uMur, uMur2;  // Starenschwarm: u, y, px/m, Deckkraft | Einfall, Saat, Entfernung, halbe Breite
uniform vec2 uFahne;   // Schneefahnen von den Gipfeln: Staerke, Laenge
uniform float uMoonLit, uMoonSgn, uStars, uCover, uOver, uMist, uNebH, uHaze, uWind, uRain, uSnowF, uSnow, uSchnee, uLitLo, uLens, uWolkT, uSicht, uDuerr, uHerbst, uBluete, uUnter, uDark, uLaub, uHerbstV;
uniform vec2 uWindD;
uniform vec2 uRose;   // Teichrosen: x Blaetter, y Blueten (Jahreszeit)
uniform float uKlar;   // Blick ins klare Wasser mit Brechung (Test: klar=0 alt)
uniform float uSteig;   // steigende Fische: Ringe auf ruhigem Wasser 0..1 (Jahreszeit, Daemmerung, Wind)
uniform float uRauch, uReif;  // Seerauch: Dampf ueber offenem Wasser an eiskalten Morgen 0..1
uniform float uLicht[16];
uniform vec4 uPL[6], uPLc[6];   // Punktlichter (Lagerfeuer, Laterne, Fenster): Ort und Staerke, Farbe und Reichweite
uniform sampler2D uSM; uniform mat4 uLVP; uniform vec4 uSMp;   // Schattenkarte aus js/welt3d.js: an, Versatz, Texel
const float F0 = 560., EH = 6.5, Z0 = 30., YH0 = 100., CX0 = 640., ZS = 600.;
const float YF0 = YH0 + F0 * EH / Z0, YM0 = YH0 + F0 * EH / ZS;
const float PI = 3.14159265;
ivec2 pix() { return ivec2(int(gl_FragCoord.x), uHv - 1 - int(gl_FragCoord.y)); }
ivec2 tp(ivec2 p) { return ivec2(p.x, uHv - 1 - p.y); }
vec2 pano(ivec2 p) { return vec2(uU0 + (float(p.x) + .5) / uK, (float(p.y) + .5) / uK); }
float h21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float hp(ivec2 p, int t) {   // ganzzahliger Hash fuer Bildpunkt und Zeitschritt (h21 verliert bei grossen Werten die Genauigkeit)
  uint x = uint(p.x) * 1597334677u ^ uint(p.y) * 3812015801u ^ uint(t) * 2798796415u;
  x = (x ^ (x >> 16u)) * 2246822519u; x ^= x >> 13u; return float(x >> 8u) * (1. / 16777216.); }
float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y); }
float fbm(vec2 p) { float a = .5, r = 0.; for (int i = 0; i < 5 + uNull; i++) { r += a * vn(p); p = p * 2.03 + vec2(11.3, 5.7); a *= .5; } return r / .97; }
float fbm3(vec2 p) { float a = .5, r = 0.; for (int i = 0; i < 3 + uNull; i++) { r += a * vn(p); p = p * 2.03 + vec2(11.3, 5.7); a *= .5; } return r / .875; }
/* Zwischenbilder sind RGBA8: Farbe bis 4.0, mit Gamma abgelegt */
vec4 enc(vec3 c) { return vec4(pow(clamp(c * .25, 0., 1.), vec3(1. / 2.2)), 1.); }
vec3 dec(vec4 t) { return pow(t.rgb, vec3(2.2)) * 4.; }

/* Seeeis: gleiche Formel wie R.eisKante in render.js; > 0 heisst auf dem Eis */
float uferAbst(vec2 W) {   // Abstand zum Ufer in m, > 0 ueber dem See
  float aLz = -1.62 + .86 * exp(-pow((W.y - 58.) / 19., 2.)), aRz = 1.62 - .80 * exp(-pow((W.y - 82.) / 24., 2.));
  return min(min(W.x - aLz * W.y, aRz * W.y - W.x), 600. - W.y);
}
float eisKante(vec2 W) {
  if (uEis.x <= 0.) return -1e3;
  float n = .5 + .2 * sin(W.x / 23. + W.y / 31.) + .17 * sin(W.x / 11.3 - W.y / 17.9 + 1.7) + .08 * sin(W.x / 4.7 + W.y / 6.1 + .3) + .05 * sin(W.x / 2.9 - W.y / 3.7 + 2.1);
  float a = uferAbst(W), k = uEis.x * (.55 + .9 * n) - a;
  return uTau.x > 0. ? min(k, a - uTau.x * (1.4 - .8 * n)) : k;
}
/* Wasserlinie an der Scheibe: leicht wellig, mit dem Wind laufend, bei Eis glatt (Panorama-Zeile) */
float wlinie(float x) {
  float X = (x - CX0) / F0 * Z0, dr = uWindD.x < 0. ? -1. : 1.;
  float a = 1.35 + uWind * 1.5 + uRain * .4;
  if (uEis.x > 0.) a *= smoothstep(1., -4., eisKante(vec2(X, Z0)));
  float h = sin(X * 2.2 - uT * 1.9 * dr) * .5 + sin(X * 4.3 + uT * 1.3 * dr + 2.1) * .2 + sin(X * .85 - uT * .8 * dr + 4.4) * .34;
  h *= .65 + .35 * sin(X * .23 - uT * .3 * dr + 1.3);
  return YF0 - a * h;
}

struct G { vec3 alb; int mat; vec3 n; float z; vec2 aux; };
G lies(sampler2D A, sampler2D B, ivec2 p) {
  vec4 a = texelFetch(A, p, 0), b = texelFetch(B, p, 0);
  G g; g.alb = pow(a.rgb, vec3(2.2)); g.mat = int(a.a * 255. + .5);
  vec2 e = (b.rg * 255. - 128.) / 127.5;
  float q = sqrt(max(0., 1. - dot(e, e)));
  g.n = (g.mat == 7 || g.mat == 12) ? vec3(e.x, q, e.y) : vec3(e.x, e.y, -q);
  float zz = floor(b.b * 255. + .5) * 256. + floor(b.a * 255. + .5);
  g.z = zz >= 65535. ? 1e9 : exp2(zz / 65535. * 12.);
  g.aux = vec2((floor(b.b * 255. + .5) - 128.) / 4., b.a);
  return g;
}

/* ---------- Schatten, Umgebungsverdeckung, Kanten (wie in der Kleinen Welt) ---------- */
float schatten(vec3 wp, vec3 n, float off) {
  if (uSMp.x < .5) return 1.;
  vec4 c = uLVP * vec4(wp + n * .12 + uL * off, 1.);
  vec3 s = c.xyz * .5 + .5;
  if (s.x < 0. || s.y < 0. || s.x > 1. || s.y > 1. || s.z > 1.) return 1.;
  float z = s.z - uSMp.y, t = uSMp.z * .7, v = 0.;
  v += step(z, texture(uSM, s.xy + vec2(-t, -t)).r);
  v += step(z, texture(uSM, s.xy + vec2(t, -t)).r);
  v += step(z, texture(uSM, s.xy + vec2(-t, t)).r);
  v += step(z, texture(uSM, s.xy + vec2(t, t)).r);
  return smoothstep(.3, .7, v * .25);
}
vec3 gWP = vec3(0.), gNb = vec3(0., 0., -1.); float gAO = 0., gKante = 0.;
/* warmes Licht naher Punktlichter; wr: wie sehr auch abgewandte Seiten etwas abbekommen */
vec3 punktLicht(vec3 wp, vec3 n, float wr) {
  vec3 s = vec3(0.);
  for (int i = 0; i < 6 + uNull; i++) {
    vec4 q = uPL[i];
    if (q.w <= 0.) continue;
    vec3 d = q.xyz - wp;
    float l = length(d), r = uPLc[i].w;
    if (l > r) continue;
    float nl = max(0., dot(n, d / max(l, .05)) * (1. - wr) + wr);
    s += uPLc[i].rgb * q.w * nl / (1. + l * l * .45) * smoothstep(r, r * .45, l);
  }
  return s;
}
float tiefeBei(sampler2D A, sampler2D B, ivec2 q, out int m) {
  vec4 a = texelFetch(A, q, 0), b = texelFetch(B, q, 0);
  m = int(a.a * 255. + .5);
  float zz = floor(b.b * 255. + .5) * 256. + floor(b.a * 255. + .5);
  return (m <= 6 || m == 35 || zz >= 65535.) ? 1e9 : exp2(zz / 65535. * 12.);
}
/* sg = 1 Hauptbild, -1 Spiegel (Auge unter der Wasserflaeche); q = Texel im G-Puffer, P = Bildpunkt im Panorama */
void vorbereiten(sampler2D A, sampler2D B, ivec2 q, G g, vec2 P, float sg) {
  gAO = 0.; gKante = 0.;
  vec3 eye = vec3(0., sg * EH, 0.);
  vec3 rd = vec3((P.x - CX0) / F0, -sg * (P.y - YH0) / F0, 1.);
  gWP = eye + rd * min(g.z, 1e5);
  gNb = g.n;
  if ((g.mat == 2 || g.mat == 3) && uSchnee > 8.) {                // Bergflanken: geglaettete Normale, tiefer Schnee fuellt die Rinnen
    ivec2 s0 = textureSize(A, 0) - 1; vec3 s = vec3(0.);
    for (int j = -2; j <= 2 + uNull; j++)                                  // flaechig gemittelt: waagrecht allein bleiben Baender
      for (int i = -5; i <= 5 + uNull; i++) {
        G h = lies(A, B, clamp(q + ivec2(i * 2 + (j & 1), j * 3), ivec2(0), s0));
        if (h.mat == g.mat) s += h.n * float((3 - abs(j)) * (6 - abs(i)));
      }
    gNb = normalize(s + g.n * 1e-3);
  }
  if (g.mat < 7 || (g.mat >= 11 && g.mat <= 14) || g.mat == 35 || g.z > 1500.) return;
  ivec2 sz = textureSize(A, 0) - 1;
  vec3 n = g.n;
  float pl = dot(n, gWP - eye);
  float pr = clamp(.42 * uK * F0 / g.z, 1., 8.), occ = 0.;
  for (int i = 0; i < 8 + uNull; i++) {
    float a = float(i) * .785398 + .39, r = pr * (i % 2 == 0 ? 1. : 2.);
    ivec2 o = ivec2(round(vec2(cos(a), sin(a)) * r));
    int mm; float zn = tiefeBei(A, B, clamp(q + o, ivec2(0), sz), mm);
    if (mm == 11) continue;
    vec2 Pn = P + vec2(o) / uK;
    float dn = dot(n, vec3((Pn.x - CX0) / F0, -sg * (Pn.y - YH0) / F0, 1.));
    if (abs(dn) < 1e-3) continue;
    float ze = pl / dn;
    if (ze <= 0.) continue;
    float df = ze - zn;
    occ += smoothstep(.12, .4, df) * smoothstep(2.6, 1.2, df);
  }
  gAO = occ / 8.;
  float k = 0.;
  for (int i = 0; i < 4 + uNull; i++) {
    ivec2 o = i == 0 ? ivec2(1, 0) : i == 1 ? ivec2(-1, 0) : i == 2 ? ivec2(0, 1) : ivec2(0, -1);
    int mm; float zn = tiefeBei(A, B, clamp(q + o, ivec2(0), sz), mm);
    if (mm == 11) continue;
    vec2 Pn = P + vec2(o) / uK;
    float dn = dot(n, vec3((Pn.x - CX0) / F0, -sg * (Pn.y - YH0) / F0, 1.));
    float ze = abs(dn) < 1e-3 ? g.z : pl / dn;
    if (ze <= 0.) ze = g.z;
    k = max(k, smoothstep(.5, 1.1, zn - max(ze, g.z)));
  }
  gKante = k;
}

/* ---------- Himmel ---------- */
vec4 wolken(vec2 P) {
  float a = (YH0 - P.y) / F0;
  if (uCover < .02 || a <= 0.) return vec4(0.);
  float D = 1900. / max(a, .005);
  vec2 q = vec2((P.x - CX0) / F0 * D, D) / 2900. + uWindD * uWolkT;
  float n = fbm(q);
  float al = smoothstep(1. - uCover - .04, 1. - uCover + .32, n) * smoothstep(.002, .03, a);
  vec2 sd = normalize(vec2(uSun.x - P.x, 0.) + vec2(.001, 0.));
  float n2 = fbm3(q + vec2(sd.x * .05, .03));
  float li = clamp(.55 + (n - n2) * 3.5 + (1. - al) * .25, 0., 1.);
  vec3 c = mix(uCloudD, uCloudL, li);
  c += uGlow * exp(-length((P - uSun.xy) * vec2(1., 2.)) / 160.) * .5 * uSun.z * (1. - al * .5);
  return vec4(c, al);
}
/* Blumenkohl: Kugelkappen in drei Groessen uebereinander; je Groesse zaehlt die hoechste Kappe. xyz = Normale (y nach oben),
   w = wie voll die Kuppen hier sind (in den Furchen zwischen ihnen 0) */
vec4 kuppen(vec2 q, float sd) {
  vec3 N = vec3(0.); float ao = 0., sc = 1., wt = 1.;
  for (int s = 0; s < 3 + uNull; s++) {
    vec2 qs = q * sc, g = floor(qs);
    vec3 bn = vec3(0., 0., .35); float bh = 0.;
    for (int j = -1; j <= 1 + uNull; j++) for (int i = -1; i <= 1 + uNull; i++) {
      vec2 c = g + vec2(float(i), float(j));
      vec2 o = c + .15 + .7 * vec2(h21(c + sd), h21(c + sd + 4.7));
      float r = .62 + .35 * h21(c + sd + 9.1);
      vec2 d = (qs - o) / r;
      float dd = dot(d, d);
      if (dd >= 1.) continue;
      float z = sqrt(1. - dd), hgt = z * r + h21(c + sd + 2.3) * .3;
      if (hgt > bh) { bh = hgt; bn = vec3(d, z); }
    }
    N += vec3(bn.xy * wt, bn.z); ao += smoothstep(0., .45, bh) * wt;
    sc *= 2.2; wt *= .55; sd += 31.;
  }
  return vec4(normalize(N), ao / 1.85);
}
/* Schoenwetterwolken: Cumulus in Tiefenschichten (11-44 km), flache Basis, Quellkuppen, Sonnenseite hell;
   jede Wolke waechst und vergeht in ein paar Minuten und zieht mit dem Wind */
vec4 cumulus(vec2 P) {
  float a = (YH0 - P.y) / F0;
  if (uCum < .02 || a <= 0.) return vec4(0.);
  float dx = (P.x - CX0) / F0;
  vec3 c = vec3(0.); float al = 0.;
  for (int k = 5; k >= uNull; k--) {
    float D = 21000. * pow(1.27, float(k)), cw = 3400.;
    float Xw = dx * D - uWindD.x * uWolkT * 2900. + float(k) * 913.;
    float i0 = floor(Xw / cw);
    for (int j = -1; j <= 1 + uNull; j++) {
      float ci = i0 + float(j);
      vec2 id = vec2(ci, float(k) * 17.3);
      float h1 = h21(id), h2 = h21(id + 3.1), h3 = h21(id + 7.7), h4 = h21(id + 11.9), h5 = h21(id + 5.3);
      float haufen = vn(vec2(ci * .23, float(k) * 3.7 + 1.3));                 // Wolken kommen in Gruppen
      if (h1 > uCum * (.25 + .7 * haufen)) continue;
      float leben = sin(3.14159 * fract(uT / (500. + 700. * h4) + h5));       // waechst, quillt, faellt zusammen
      if (leben <= .05) continue;
      float W = (650. + 1500. * h3 * h3) * (.65 + .5 * uCum) * (.55 + .45 * leben);
      float Hc = W * (.32 + .5 * h2 * uCum) * (.45 + .55 * leben);
      float hb = 1350. + 450. * h5;
      float xc = (ci + .2 + .6 * h2) * cw;
      float u = (Xw - xc) / (W * .5), v = (a * D - hb) / Hc;
      float sxw = clamp((uSun.x - CX0 - (xc + uWindD.x * uWolkT * 2900. - float(k) * 913.) / D * F0) / 180., -1., 1.);
      if (abs(u) > 1.25 || v < -.05 || v > 1.45) continue;
      vec2 bq = vec2(u * 2.2, v * 1.7) + h4 * 37. + vec2(uT * .003, -uT * .005);
      float n = fbm3(bq);
      // drei bis vier Quellkuppen nebeneinander, die mittlere am hoechsten
      float top = 0.;
      for (int l = 0; l < 4 + uNull; l++) {
        float fl = float(l), hl = h21(id + fl * 2.9 + 21.);
        float cl = -.62 + fl * .41 + (hl - .5) * .2, rl = .3 + .22 * hl;
        float hh = (1. - abs(cl) * .7) * (.55 + .5 * hl);
        top = max(top, hh * sqrt(max(0., 1. - pow((u - cl) / rl, 2.))));
      }
      top *= .7 + .6 * n;
      float d = top - v;
      if (d < -.12) continue;
      // Quellkuppen: Kugelkappen in Weltmass (grosse ~ halbe Wolkenhoehe), steigen langsam auf
      vec2 kq = vec2(u * W * .5, v * Hc) / (Hc * .42) + vec2(h4 * 53., h5 * 17. - uT * .0035);
      vec4 kp = kuppen(kq, h1 * 91.);
      float kb = smoothstep(.04, .4, v);                                         // unten flache Basis, oben Blumenkohl
      d += (kp.w - .55) * .16 * kb;                                              // der Rand folgt den Kuppen
      float aa = smoothstep(0., .05, d) * smoothstep(-.03, .04, v + (n - .5) * .06) * (.6 + .4 * leben);
      if (aa <= 0.) continue;
      float n2 = fbm3(bq + vec2(sxw * .2, .16));
      float li = clamp(.3 + .55 * sqrt(clamp(v, 0., 1.)) + .22 * u * sxw + (n - n2) * 3. + smoothstep(.1, 0., d) * .15, 0., 1.);
      vec3 Lk = normalize(vec3(sxw * .8, .45 + .6 * max(uL.y, 0.), .5));
      float lk = clamp(.18 + .82 * max(dot(kp.xyz, Lk), 0.), 0., 1.) * (.62 + .38 * kp.w);   // Sonnenseite der Kuppen, Furchen dunkler
      li = mix(li, clamp(lk * (.75 + .35 * sqrt(clamp(v, 0., 1.))) + (n - n2) * 1.2, 0., 1.), .15 + .65 * kb);
      li *= .7 + .3 * smoothstep(0., .22, v);                                    // flache, graue Unterseite
      vec3 cc = mix(uCloudD * .8, uCloudL * 1.1, li);
      cc += uLc * .05 * pow(lk, 3.) * kb * max(uL.y + .1, 0.);                   // gleissende Kuppen in der Sonne
      cc += uGlow * exp(-abs(P.x - uSun.x) / 220.) * .4 * uSun.z * (1. - li * .4);
      cc = mix(cc, mix(uHor, uMid, .35), (1. - exp(-D / 60000.)) * .5);       // Luftperspektive (hoch oben duenner)
      c = mix(c, cc, aa); al = al + aa * (1. - al);
    }
  }
  return vec4(c / max(al, 1e-4) * min(al, 1.), al);
}
/* Wolkenschatten: wo der Strahl zur Sonne die Wolkenebene (1900 m, wie in wolken()) trifft, liegt die Wolke darueber */
float wolkSchatten(vec3 wp) {
  if (uCover < .02 || uL.y < .02) return 1.;
  float t = (1900. + EH - wp.y) / max(uL.y, .06);
  vec2 q = (wp.xz + uL.xz * t) / 2900. + uWindD * uWolkT;
  float al = smoothstep(1. - uCover - .04, 1. - uCover + .32, fbm(q));
  return 1. - al * .82;
}
/* Katzenpfoten: an ruhigen Tagen huschen Windflecken ueber den See, kraeuseln das Wasser und brechen den Spiegel */
float katze(vec2 W) {
  float k = (1. - smoothstep(.3, .65, uWind)) * (1. - smoothstep(.05, .3, uRain));
  if (k <= 0.) return 0.;
  vec2 q = (W - uWindD * uT * 2.4) * vec2(.018, .012);
  float n = mix(fbm3(q), fbm3(q * 1.3 + 5.3), .5 + .5 * sin(uT * .045));
  float m = vn(W * vec2(.004, .003) - uWindD * uT * .004 + vec2(7., uT * .004));
  return smoothstep(.5, .72, n) * smoothstep(.3, .62, m) * k;
}
/* Regenbogen gegenueber der Sonne: Hauptbogen 40.6-42.4 Grad, Nebenbogen 50-53 Grad, innen heller */
vec3 bogen(vec2 P, float wa) {
  if (uBogen.w < .005 || P.y > YH0 + 2.) return vec3(0.);
  float g = (length((P - uBogen.xy) * vec2(1., 1.08)) / uBogen.z - 1.) * 42.;
  float h1 = clamp((g + 1.6) / 2.1, 0., 1.), on1 = smoothstep(-2., -1.4, g) * smoothstep(.7, .3, g);
  float g2 = g - 9., h2 = clamp(1. - (g2 + .2) / 3.2, 0., 1.), on2 = smoothstep(-.6, 0., g2) * smoothstep(3.6, 2.8, g2);
  vec3 s1 = clamp(abs(fract((1. - h1) * .78 + vec3(0., 2. / 3., 1. / 3.)) * 6. - 3.) - 1., 0., 1.);
  vec3 s2 = clamp(abs(fract((1. - h2) * .78 + vec3(0., 2. / 3., 1. / 3.)) * 6. - 3.) - 1., 0., 1.);
  float bo = uBogen.w * (1. - wa * .35);
  return (mix(s1, vec3(1.), .2) * on1 * .3 + mix(s2, vec3(1.), .3) * on2 * .09) * bo * (uLc * .5 + .25)
       + uLc * smoothstep(-14., -2., g) * smoothstep(0., -2., g) * .035 * bo;
}
/* ferne Gewitterzelle: Turm (Blumenkohl), Amboss mit flachem Dach, ueberschiessende Kuppe; Masse in km, Fuss hinter den Bergen */
vec4 gewitter(vec2 P) {
  if (uGew.y < .01) return vec4(0.);
  float s = uGew.z, x = (P.x - uGew.x) / s, y = (YH0 - P.y) / s + .7;
  float g = uGew2.x, Ht = 3. + 9. * g, an = smoothstep(.55, 1., g), dir = uGew.w;
  if (y < 0. || y > Ht + 2.5 || abs(x) > 27.) return vec4(0.);
  float tq = uT * .003, lean = y * .06 * dir;
  float n1 = fbm3(vec2(x * .5, y * .5 - tq)), n2 = fbm3(vec2(x * 1.4 + 7.1, y * 1.4 - tq * 1.7));
  float xt = x - lean;
  // Turm: Quellkuppen am Rand (Kreise in drei Hoehenlagen) auf einem Stamm, der nach oben breiter wird
  float wt = (1.5 + .2 * y) * (.85 + .35 * n1);
  float kn = -1e3;
  for (int i = 0; i < 7 + uNull; i++) {
    float fi = float(i), hy = (fi + .5) / 7. * Ht, hh = h21(vec2(fi, 3.7 + floor(uGew.x)));
    vec2 c0 = vec2(((hh - .5) * .6 + (fi - 3.) * .0) * (1.5 + .2 * hy) * .9, hy + (hh - .5) * .6);
    float r0 = (1.5 + .2 * hy) * (.45 + .3 * hh);
    kn = max(kn, r0 - length(vec2(abs(xt) - (wt - r0 * .7) * (.5 + .5 * hh), y - c0.y)) );
  }
  float ytop = Ht - 1.5 * pow(clamp(abs(xt) / max(wt, .5), 0., 1.), 2.);
  float dT = min(max(wt * .82 - abs(xt), kn) + (n2 - .5) * .55, min(ytop - y + (n2 - .5) * .7, y - .3));
  float d = dT, anv = 0., ua = 0., oa = 1.;
  if (an > 0.) {
    float xr = x * dir, L2 = 3. + 19. * an, L1 = 1.5 + 2.5 * an, q = clamp(xr / L2, 0., 1.), th0 = 1.3 + 1.5 * an;
    oa = Ht + .45 - .25 * q + .12 * (n1 - .5);
    ua = oa - th0 * (xr > 0. ? 1. - .82 * pow(q, .75) : 1. - .7 * pow(clamp(-xr / L1, 0., 1.), 2.));
    float streif = fbm3(vec2(x * .12 + tq * .4, y * 2.6));
    ua += (n2 - .5) * .6 + (streif - .5) * .7 * q + .4 * smoothstep(.55, .8, fbm3(vec2(x * 1.1, y * 2.2) + 3.3)) * step(0., xr) * (1. - q);
    float dA = min(min(xr + L1, (L2 - xr) * (.5 + streif * .5)) * .3, min(oa - y, y - ua));
    anv = smoothstep(-.2, .4, dA);
    d = max(d, dA * (.4 + .6 * an));
    d = max(d, min(Ht + 1.1 * an * sqrt(max(0., 1. - pow(xt / 2., 2.))) - y, 2. - abs(xt)));
  }
  float al = smoothstep(0., .35, d) * uGew.y;
  if (al <= 0.) return vec4(0.);
  float sx = clamp((uSun.x - uGew.x) / 260., -1., 1.);
  float li = clamp(.34 + .32 * sx * clamp(xt / max(wt, .5), -1., 1.) + .32 * clamp(y / Ht, 0., 1.) + (n1 - n2) * 1.7 + .12 * smoothstep(.6, 0., d), 0., 1.);
  li *= .55 + .45 * smoothstep(.3, 3.5, y);
  if (anv > 0.) li = mix(li, .3 + .5 * clamp((y - ua) / max(oa - ua, .2), 0., 1.) + .15 * sx * dir, anv * an);
  float el = (YH0 - uSun.y) / F0, hs = clamp(-el * 170., 0., 40.);
  float sonnig = smoothstep(hs - .8, hs + .8, y);
  vec3 col = mix(uCloudD * .72, uCloudL, li * mix(.5, 1., sonnig));
  col += uAlp * sonnig * li * 1.3;
  float D = F0 / s;
  col = mix(col, mix(uHor, uMid, .35), (1. - exp(-D / 55.)) * .7 * exp(-y / 7.));
  col += vec3(.85, .88, 1.) * uGew2.w * (exp(-length(vec2(x, y) - uGew2.yz) / 3.2) * 4. + .25) * (.55 + .45 * n1);
  return vec4(col, al);
}

/* Cirren in ~9 km: gestreckte, verwehte Faeden; leuchten nach Sonnenuntergang am laengsten. gSchleier: duenner Eisschleier fuer Halos */
float gSchleier = 0.;
vec4 cirren(vec2 P) {
  float a = (YH0 - P.y) / F0;
  gSchleier = 0.;
  if (uCirr.x < .02 || a <= 0.) return vec4(0.);
  float D = 9000. / max(a, .004), X = (P.x - CX0) / F0 * D;
  vec2 q = vec2(X, D) / 15000. + uWindD * uWolkT * 2.4;
  float w = fbm3(q * vec2(.6, 1.4) + 3.1);
  vec2 qq = vec2(q.x * 1.3 + w * 1.1, q.y * 3. + w * 1.8);
  float n = fbm3(qq * vec2(.7, 1.6)), f = fbm3(qq * vec2(1.6, 11.) + 7.7);
  float al = smoothstep(1.02 - uCirr.x * .55, 1.3 - uCirr.x * .5, n + (f - .5) * .5) * smoothstep(.004, .035, a) * (.45 + .4 * f) * .85;
  gSchleier = smoothstep(.25, .7, w * .6 + n * .4) * smoothstep(.0, .03, a) * uCirr.y * min(1., uCirr.x * 1.6);
  al = max(al, gSchleier * .1);
  if (al <= .002) return vec4(0.);
  vec3 c = mix(uCloudL, vec3(dot(uCloudL, vec3(.33))), .2) * (.92 + .16 * f);
  c += uGlow * exp(-length((P - uSun.xy) * vec2(1., 2.)) / 210.) * .9 * uSun.z;
  c += uAlp * 1.2;
  c = mix(c, uHor, smoothstep(.05, .004, a) * .45);
  return vec4(c, al);
}

/* Kondensstreifen (Lage aus env.js KW.kondens): duenne helle Linie hinter dem Flugzeug, nach hinten breiter, fleckig und blasser */
vec4 kondens(vec2 P, float a) {
  float al = 0., gl = 0.;
  for (int i = 0; i < 3 + uNull; i++) {
    vec4 K = uKon[i], K2 = uKon2[i];
    if (K2.z < .004 && K2.w < .004) continue;
    vec2 d0 = P - K.xy;
    gl = max(gl, K2.w * exp(-dot(d0, d0) * uK * uK * 1.6));
    if (K2.z < .004) continue;
    vec2 ab = K.zw - K.xy; float L2 = max(dot(ab, ab), 1e-4), L = sqrt(L2);
    float s = clamp(dot(d0, ab) / L2, 0., 1.), w = mix(K2.x, K2.y, s), dd = length(d0 - ab * s);
    float we = max(w, .65 / uK);
    if (dd > we * 2.6) continue;
    float n = fbm3(vec2(s * L / (we * 3. + 5.) + float(i) * 13.1, dd / we * .7 + uT * .003 + float(i) * 3.3));
    float prof = exp(-dd * dd / (we * we) * 1.5) * min(1., w / we * 1.3 + .3);
    float f = smoothstep(0., 2.5 / (L * uK + 1.), s) * smoothstep(1., .4, s) * mix(1., .35, smoothstep(0., 1., s));
    f *= mix(1., smoothstep(.28, .72, n) * 1.5, smoothstep(.04, .45, s));          // alte Teile zerfasern in Flocken
    al = max(al, prof * f * K2.z);
  }
  if (al + gl < .003) return vec4(0.);
  vec3 c = mix(uCloudL, vec3(dot(uCloudL, vec3(.33))), .15);
  c += uGlow * exp(-length((P - uSun.xy) * vec2(1., 2.)) / 210.) * .9 * uSun.z;
  c += uAlp * 1.05;
  c = mix(c, uHor, smoothstep(.04, .004, a) * .5);
  c = mix(c, vec3(1.3, 1.28, 1.25), gl / max(al + gl, 1e-3));
  return vec4(c, clamp(max(al, gl), 0., 1.));
}

/* Schneefahnen: an klaren, stuermischen Wintertagen weht Triebschnee vom Gipfel der Vulkane, in Boeen, leewaerts absinkend.
   Gipfel in Panorama-Pixeln mit Entfernung (m): rechts der grosse Vulkan, links die beiden Zwillinge */
vec4 fahne(vec2 P) {
  if (uFahne.x < .01) return vec4(0.);
  float dr = uWindD.x < 0. ? -1. : 1., al = 0.;
  for (int i = 0; i < 3 + uNull; i++) {
    vec3 G = i == 0 ? vec3(871.5, 28.4, 13000.) : i == 1 ? vec3(228., 48.6, 16000.) : vec3(298.7, 58.2, 16000.);
    float sc = 13000. / G.z, Lm = 20. * uFahne.y;
    vec2 d = (P - G.xy) / sc;
    float x = d.x * dr;
    if (x < -4. || x > Lm * 3.2 || abs(d.y) > 24.) continue;
    float y = d.y + x * .05 + 1., wd = 1. + x * .085;                     // schmal am Gipfel, steigt leicht: vor dem Himmel, nicht vor der Flanke
    float n = fbm3(vec2(x * .06 - uT * .09, y * .55 / (1. + x * .025) + float(i) * 4.1)), g = vn(vec2(x * .025 - uT * .02, float(i) * 2.7));
    float k = exp(-y * y / (wd * wd)) * smoothstep(-3., 1.5, x) * exp(-x / Lm) * mix(1., smoothstep(.26, .58, n * (.75 + .5 * g)), smoothstep(3., 14., x));
    al = max(al, k);
  }
  al = min(.92, al * uFahne.x * 1.9) * (1. - .75 * uStars);   // nachts nur ein Hauch
  if (al < .003) return vec4(0.);
  vec3 c = mix(uCloudL * 1.08 + uAlp * 1.15 + uGlow * exp(-abs(P.x - uSun.x) / 200.) * .25 * uSun.z, uFog, (1. - exp(-13000. / uSicht)) * .5);
  return vec4(c, al);
}

vec4 schauer(vec2 P) {
  vec4 acc = vec4(0.);
  for (int i = 0; i < 2 + uNull; i++) {
    vec4 A = uSch[i], B = uSch2[i];
    if (A.w < .01) continue;
    float s = A.y, D = F0 / s, x = (P.x - A.x) / s, y = (YH0 - P.y) / s + D * D / 12742.;   // km; Erdkruemmung
    float g = A.z, yb = B.w, Hc = .7 + 2.1 * g, Ht = yb + Hc, wb = 1.5 + 1.7 * g;
    if (abs(x) > wb * 1.6 + 2. || y > Ht + .8 || y < -.3) continue;
    float sd = B.z, tq = uT * .004;
    float n1 = fbm3(vec2(x * .55 + sd, y * .6 - tq)), n2 = fbm3(vec2(x * 1.6 + sd * 2.1, y * 1.6 - tq * 1.6));
    float kn = -1e3; vec3 kd = vec3(0.);
    for (int j = 0; j < 6 + uNull; j++) {                                        // Quellkuppen, in der Mitte am hoechsten
      float fj = float(j), hh = h21(vec2(fj, sd)), cx = ((fj + .5) / 6. - .5) * 1.6 * wb + (hh - .5) * .5;
      float cy = yb + Hc * (.35 + .35 * hh) * (1. - .55 * abs(cx) / wb), r0 = Hc * (.28 + .16 * hh) * (1. - .3 * abs(cx) / wb) + .25;
      vec2 q = vec2(x - cx, (y - cy) * 1.15); float kj = r0 - length(q);
      kn = max(kn, kj); float wk = exp(clamp(kj / .12, -30., 30.)); kd += vec3(q / r0, 1.) * wk;   // weich gemittelt: keine Naehte
    }
    float body = min(wb * (.95 - .15 * smoothstep(yb, Ht, y)) - abs(x), yb + Hc * .32 - y);
    float dC = min(max(body, kn) + (n2 - .5) * .35 + (n1 - .5) * .25, (y - yb) * 4. + (n1 - .5) * .35);
    float aC = smoothstep(0., .18, dC) * smoothstep(.0, .2, g);
    float r = B.x, yEnd = mix(yb * .7, -.4, smoothstep(.2, .75, r));     // schwach: Fallstreifen, die in der Luft verdunsten
    float xs = x - (yb - y) * B.y;
    float st = fbm3(vec2(xs * 2.6 + sd * 3., y * .25 + tq * 2.));
    float wr = wb * (.4 + .2 * g) * (.8 + .4 * fbm3(vec2(y * .6 + sd, tq)));
    float aR = r * smoothstep(wr, wr * .25, abs(xs + (n1 - .5) * .7)) * mix(.35, 1., smoothstep(.28, .62, st)) * smoothstep(yEnd, yEnd + .35 + (yb - yEnd) * .35, y) * smoothstep(yb + .15, yb - .15, y) * (.55 + .35 * smoothstep(yEnd, yb, y)) * .95;
    float a = max(aC, aR) * A.w;
    if (a < .003) continue;
    float sx = clamp((uSun.x - A.x) / 260., -1., 1.);
    float li = clamp(.5 + .28 * sx * clamp(x / wb, -1., 1.) + .3 * clamp((y - yb) / Hc, 0., 1.) + (n1 - n2) * .8 + .2 * smoothstep(.5, 0., dC) * step(yb + .3, y), 0., 1.) * (mix(.62, .45, B.x) + (1. - mix(.62, .45, B.x)) * smoothstep(yb, yb + .45, y));
    {                                                                            // Kuppen als Kugeln: Sonnenseite hell, Ansatz dunkel
      vec2 kq = kd.xy / max(kd.z, 1e-6) + vec2(n2 - .5, n1 - .5) * .5;
      vec3 N = vec3(kq, sqrt(max(0., 1. - dot(kq, kq))));
      float lk = max(dot(N, normalize(vec3(sx * .8, .45 + .6 * max(uL.y, 0.), .5))), 0.) * (.7 + .3 * N.z) * (.72 + .28 * smoothstep(0., .4, kn));
      li = mix(li, clamp(.15 + .9 * lk + (n1 - n2) * .5, 0., 1.), .6 * smoothstep(yb + .2, yb + .9, y) * step(-.4, kn));
    }
    float el = (YH0 - uSun.y) / F0, hs = clamp(-el * 170., 0., 40.), sonnig = smoothstep(hs - .8, hs + .8, y);
    vec3 cc = mix(uCloudD * .85, uCloudL * 1.06, li * mix(.5, 1., sonnig)) + uAlp * sonnig * li * smoothstep(yb, Ht, y) * 1.2;
    float gegen = exp(-abs(P.x - uSun.x) / 230.) * uSun.z;               // gegen die Sonne leuchtet der Regen silbern
    vec3 rc = mix(uCloudD * .62, uCloudL * .8, .18 + .45 * gegen + .12 * st);
    vec3 col = mix(rc, cc, aC / max(max(aC, aR), 1e-3));
    col = mix(col, mix(uHor, uMid, .3), (1. - exp(-D / 55.)) * .65 * exp(-max(y, 0.) / 6.));
    acc = vec4(mix(acc.rgb, col, a), max(acc.a, a));
  }
  return acc;
}

/* Sternenhimmel: Sterne und Milchstrasse sitzen an der Himmelskugel (Breite 42 Grad, 5.2 px/Grad wie Sonne und Mond)
   und drehen sich mit der Sternzeit. Im Sommer steht das Zentrum der Milchstrasse tief im Sueden ueber den Bergen. */
const vec4 HELL[24] = vec4[24](
  vec4(101.287, -16.716, -1.46, .3), vec4(247.352, -26.432, 1.06, 1.), vec4(263.402, -37.104, 1.62, .2), vec4(264.33, -42.998, 1.86, .5),
  vec4(276.043, -34.385, 1.85, .35), vec4(283.816, -26.297, 2.05, .25), vec4(344.413, -29.622, 1.16, .35), vec4(104.656, -28.972, 1.5, .2),
  vec4(107.098, -26.393, 1.84, .55), vec4(201.298, -11.161, .97, .2), vec4(10.897, -17.987, 2.04, .7), vec4(211.671, -36.37, 2.06, .75),
  vec4(120.896, -40.003, 2.25, .1), vec4(78.634, -8.202, .13, .25), vec4(240.083, -22.622, 2.29, .25), vec4(141.897, -8.659, 1.98, .8),
  vec4(95.675, -17.956, 1.98, .2), vec4(136.999, -43.433, 2.21, .85), vec4(213.915, 19.182, -.05, .85), vec4(68.98, 16.509, .86, .9),
  vec4(297.696, 8.868, .76, .3), vec4(88.793, 7.407, .42, .95), vec4(114.825, 5.225, .34, .4), vec4(152.093, 11.967, 1.35, .2));
vec3 sternFarbe(float f) { return f < .5 ? mix(vec3(.72, .82, 1.12), vec3(1.), f * 2.) : mix(vec3(1.), vec3(1.22, .82, .52), f * 2. - 1.); }
vec3 sterne(vec2 P) {
  float az = (P.x - CX0) / 5.2 * .0174533, al = (YH0 - P.y) / 5.2 * .0174533;
  if (al < 0.) return vec3(0.);
  vec3 d = vec3(cos(al) * sin(az), sin(al), cos(al) * cos(az));       // x West, y oben, z Sued
  const float SF = .66913, CF = .74314;
  float sd = -d.z * CF + d.y * SF, ha = atan(d.x, d.z * SF + d.y * CF), ra = uSid - ha, cd = sqrt(max(0., 1. - sd * sd));
  vec3 e = vec3(cd * cos(ra), cd * sin(ra), sd);
  float X = 1. / (sin(al) + .025);                                     // Luftmasse: am Horizont schwaecher, roeter, unruhiger
  float pxr = 298. * uK;
  vec3 gq = vec3(dot(e, vec3(-.0548756, -.8734371, -.483835)), dot(e, vec3(.4941094, -.4448296, .7469822)), dot(e, vec3(-.8676661, -.1980764, .4559838)));
  float lD = degrees(atan(gq.y, gq.x)), bD = degrees(asin(clamp(gq.z, -1., 1.)));
  float sg = 3.2 + 3.5 * exp(-abs(lD) / 35.);
  float disk = exp(-bD * bD / (2. * sg * sg)) * (.28 + .72 * exp(-abs(lD) / 60.));
  float bulge = exp(-lD * lD / 300. - bD * bD / 110.);
  float wo = fbm3(vec2(lD * .12, bD * .32));
  float staub = exp(-pow((bD - 1.2 - .8 * sin(lD * .06)) / 1.7, 2.)) * smoothstep(-28., -6., lD) * smoothstep(85., 45., lD) * smoothstep(.3, .6, fbm3(vec2(lD * .22, bD * .45) + 7.));
  float flk = smoothstep(.5, .75, fbm3(vec2(lD * .3, bD * .6) + 3.));
  float mw = (disk * (.45 + 1.1 * wo) + bulge * 1.3) * (1. - .85 * staub) * (1. - .45 * flk);
  float dunkel = smoothstep(.55, 1., uStars) * (1. - .85 * uMoonLit * uFinst.w * clamp(uMoon.w * 3., 0., 1.));
  vec3 c = mix(vec3(.7, .78, 1.), vec3(1., .88, .7), clamp(bulge * 1.6, 0., 1.)) * mw * .05 * dunkel;
  vec3 q = e * 82., ci = floor(q);                                      // Feldsterne, in der Milchstrasse dichter
  float h = h21(ci.xy + ci.z * vec2(17.31, 41.73));
  if (h < .11 + .2 * min(mw, 1.)) {
    vec3 cen = normalize((ci + .25 + .5 * vec3(h21(ci.xy + ci.z * 1.7 + 3.1), h21(ci.yz + ci.x * 2.3 + 5.7), h21(ci.zx + ci.y * 3.1 + 9.3))) / 82.);
    float dp = length(e - cen) * pxr, hb = h21(ci.xy - ci.z * 2.9 + 11.);
    float tw = 1. + min(.7, .03 * X) * sin(uT * (2. + hb * 13.) + h * 91.) + .15 * sin(uT * (1.3 + h * 37.) + hb * 50.);
    c += sternFarbe(hb) * smoothstep(1.1, .25, dp) * (.25 + 2.2 * pow(hb, 4.)) * tw * .55;
  }
  for (int i = 0; i < 24 + uNull; i++) {                                        // die hellen Sterne mit Namen
    vec4 s = HELL[i];
    float r = radians(s.x), dc = radians(s.y);
    float dp = length(e - vec3(cos(dc) * cos(r), cos(dc) * sin(r), sin(dc))) * pxr;
    if (dp > 7.) continue;
    float f = pow(10., -.4 * (s.z - 2.2)), fi = float(i);
    float tw = 1. + min(.8, .035 * X) * sin(uT * 9.7 + fi * 3.1) * sin(uT * 4.3 + fi);
    vec3 col = sternFarbe(s.w);
    col *= mix(vec3(1.), vec3(1. + .3 * sin(uT * 11. + fi), 1. + .25 * sin(uT * 13. + fi * 2.), 1. + .3 * sin(uT * 7. + fi * 3.)), smoothstep(6., 20., X));   // tief unten funkeln sie bunt
    c += col * (smoothstep(1.3, .3, dp) * min(f, 6.) * .8 + exp(-dp * 1.1) * f * .06) * tw;
  }
  vec3 pl = vec3(0.);
  for (int i = 0; i < 4 + uNull; i++) {                                         // Planeten: ruhiges Licht, kaum Funkeln
    vec4 s = uPlan[i];
    float dp = length(e - vec3(cos(s.y) * cos(s.x), cos(s.y) * sin(s.x), sin(s.y))) * pxr;
    if (dp > 9.) continue;
    float f = pow(10., -.4 * (s.z - 2.2));
    float tw = 1. + min(.25, .012 * X) * sin(uT * 8.3 + float(i) * 2.3);
    pl += sternFarbe(s.w) * (smoothstep(1.4, .35, dp) * min(f, 7.) * .85 + exp(-dp * .9) * min(f, 40.) * .05) * tw;
  }
  return (c * uStars + pl * uPlanV) * pow(10., -.08 * X) * mix(vec3(1.), vec3(1.15, .8, .55), smoothstep(4., 25., X)) * smoothstep(0., .02, al);
}

/* Linsenwolken (Altocumulus lenticularis): bei Foehn steht ueber dem grossen Vulkan ein Stapel glatter Scheiben,
   reglos im Wind, leewaerts eine zweite Welle; Oberseite gewoelbt, Unterseite flach, im Abendlicht gluehen sie wie der Schnee */
vec4 linse(vec2 P) {
  if (uLens < .01 || P.y > 26. || P.y < -12. || abs(P.x - 871.5) > 215.) return vec4(0.);
  float dr = uWindD.x < 0. ? -1. : 1.;
  vec3 c = vec3(0.); float al = 0.;
  for (int i = 0; i < 6 + uNull; i++) {
    float fi = float(i), wv = i < 4 ? 0. : 1., j = fi - wv * 4.;             // 0-3 Stapel ueber dem Gipfel, 4-5 Leewelle
    float da = smoothstep(j * .2 + wv * .3, j * .2 + wv * .3 + .16, uLens);   // staerkerer Foehn, mehr Scheiben
    if (da <= 0.) continue;
    float hi = h21(vec2(fi, 4.7)), br = uT * .0045 + fi * 1.7;
    float xc = 871.5 + dr * (4. + j * 2.5 + (hi - .5) * 7. + wv * 148.);
    float yc = mix(20.4 - j * 4.6, 14. - j * 4., wv);
    float w = (mix(50. - j * 9.5, 34. - j * 11., wv) + (hi - .5) * 10.) * (.9 + .1 * sin(br));
    float th = mix(3.5 - j * .45, 2.4 - j * .5, wv) * (.85 + .15 * sin(br * 1.3 + 1.)) * (.7 + .3 * da);
    float x = (P.x - xc) / w, v = P.y - yc;
    if (abs(x) > 1.05 || abs(v) > 7.) continue;
    float xd = x * dr;
    float pr = pow(max(0., 1. - x * x * (xd < 0. ? .92 : 1.08)), 1.25);       // luvseitig stumpfer, leewaerts spitz
    float e = fbm3(vec2(x * 5. + fi * 3.1, v * .6 + fi)) - .5;
    float dt = v + th * 1.25 * pr, db = th * .5 * pr - v;
    float a = smoothstep(-.2, .55, min(dt, db) + e * .45 * th) * da;
    a *= mix(1., smoothstep(.3, .62, fbm3(vec2(x * 1.6 - uT * .001, v * 1.9 + fi * 2.3))), smoothstep(.45, .98, xd));   // faserig auslaufend
    if (a <= .002) continue;
    float tt = clamp(dt / max(th * 1.85 * pr, .05), 0., 1.);                  // 0 Oberkante, 1 Unterseite
    float st = sin(v * 2.4 + fbm3(vec2(x * 2.2 + fi, v * .35)) * 5.);          // feine Schichtung
    float sx = clamp((uSun.x - xc) / 320., -1., 1.);
    float li = clamp(1. - tt * .78 + st * .07 + x * sx * .2 + smoothstep(.5, 0., dt) * .12, 0., 1.);   // heller Saum oben
    vec3 cc = mix(uCloudD * .88, uCloudL * 1.1, li);
    cc += uAlp * (1.5 - tt * .9) + uGlow * exp(-abs(P.x - uSun.x) / 220.) * .3 * uSun.z * (1. - tt * .5);
    cc = mix(cc, uFog, (1. - exp(-13000. / uSicht)) * .4);
    c = mix(c, cc, a); al = al + a * (1. - al);
  }
  return vec4(c / max(al, 1e-4), al * (1. - .6 * uStars));
}
/* Feuerwerk ueber der Stadt am anderen Ende des Sees: Rakete steigt mit Funkenschweif, dann ein Bukett aus zwei Sternschalen
   (aussen dicht, innen lockerer). Art 0 Paeonie, 1 goldene Trauerweide (lange, haengende Schweife), 2 zweifarbig, 3 Glitzer */
vec3 fwFarbe(float k) { k = mod(k, 6.); return k < 1. ? vec3(1., .72, .32) : k < 2. ? vec3(1., .24, .18) : k < 3. ? vec3(.32, 1., .45) : k < 4. ? vec3(.45, .58, 1.) : k < 5. ? vec3(.88, .4, 1.) : vec3(1., .97, .9); }
vec3 feuerwerk(vec2 P) {
  vec3 c = vec3(0.);
  for (int i = 0; i < 6 + uNull; i++) {
    vec4 f = uFw[i], g = uFw2[i];
    if (g.x <= 0.) continue;
    float age = f.z, R = g.x, typ = g.y;
    if (age < 0.) {
      float pr = 1. + age / 1.3, p2 = max(pr - .12, 0.);
      vec2 hd = vec2(f.x + sin(pr * 7. + f.w * 9.) * .35, mix(g.w, f.y, 1. - (1. - pr) * (1. - pr)));
      vec2 tl = vec2(f.x + sin(p2 * 7. + f.w * 9.) * .35, mix(g.w, f.y, 1. - (1. - p2) * (1. - p2)));
      vec2 ab = hd - tl; float tt = clamp(dot(P - tl, ab) / max(dot(ab, ab), 1e-4), 0., 1.);
      c += vec3(1., .78, .5) * smoothstep(1.1, .2, length(P - tl - ab * tt) * uK) * (.15 + .85 * tt * tt) * (.7 + .3 * sin(uT * 40. + f.w));
      continue;
    }
    float life = typ == 1. ? 4.4 : 2.9;
    if (age > life) continue;
    float gr = typ == 1. ? 2.4 : 1.3;
    vec2 C = vec2(f.x, f.y + gr * age * age), d = P - C;
    if (dot(d, d) > R * R * 2.2) continue;
    float ex = 1. - exp(-age * 3.4), fade = smoothstep(0., .05, age) * (1. - smoothstep(life * .5, life, age));
    float th = atan(d.y, d.x), dtr = gr * (age * age - pow(max(age - (typ == 1. ? .7 : .3), 0.), 2.));
    vec3 c1 = fwFarbe(g.z), c2 = typ == 2. ? fwFarbe(g.z + 2.) : c1, acc = vec3(0.);
    for (int L = 0; L < 2 + uNull; L++) {
      float fl = float(L), N = 24. - fl * 9., kf = th / 6.2832 * N;
      for (int j = -1; j <= 1 + uNull; j++) {
        float k = floor(kf) + float(j), hk = h21(vec2(k + fl * 31., f.w * 17.));
        float an = (k + .5 + (hk - .5) * .7) / N * 6.2832;
        vec2 dir = vec2(cos(an), sin(an));
        float rf = (L == 0 ? .86 + .14 * hk : .35 + .4 * hk) * R * ex;
        vec2 hd = dir * rf, tl = dir * rf * (typ == 1. ? .3 : mix(.45, .9, smoothstep(.15, 1.4, age))) - vec2(0., dtr);
        vec2 ab = hd - tl; float tt = clamp(dot(d - tl, ab) / max(dot(ab, ab), 1e-4), 0., 1.);
        float s = smoothstep(1.2, .25, length(d - tl - ab * tt) * uK) * (.18 + .82 * tt * tt);
        if (typ == 3.) s *= mix(1., step(.5, h21(vec2(k * 3. + fl, mod(floor(uT * 16.), 997.)))) * 1.6, smoothstep(.5, 1., age));
        acc += (L == 0 ? c1 : c2) * s;
      }
    }
    c += acc * fade * 1.5 + c1 * exp(-length(d) / (R * .45)) * .14 * exp(-age * 2.5);
  }
  return c * (1. - uMist * .7);
}
/* Ferner Waldbrand im Spaetsommer (~30 km, hinter der fernen Kette links vom Feuerwachturm): braune Rauchsaeule, die sich im
   Wind biegt, nachmittags mit weisser Pyrocumulus-Kappe und Amboss; nachts glimmt der Fuss orange */
float brandN(vec2 P, float dx, float h, float hc, float sd) {
  float n = fbm3(vec2(dx * .16 + sd * 7., h * .11 - uT * .045));
  float nc = fbm3(vec2(dx * .085 + 3.3, h * .09 - uT * .02));
  return mix(n, nc, smoothstep(hc - 14., hc - 2., h));
}
vec4 brand(vec2 P, out vec3 glut) {
  glut = vec3(0.);
  float st = uBrand.z, gl = uBrand2.x;
  if (st + gl < .01) return vec4(0.);
  float bx = uBrand.x, by = uBrand.y, sd = uBrand.w, wd = uBrand2.y, cap = uBrand2.z;
  float h = by - P.y;
  if (h < -4. || abs(P.x - bx - wd * 40.) > 120.) return vec4(0.);
  glut = vec3(1., .38, .1) * gl * exp(-abs(P.x - bx) / 16.) * exp(-max(h, 0.) / 5.) * .35;     // Schein ueber dem Kamm
  float hn = max(h, 0.) / 80.;
  float xc = bx + wd * (14. * hn + 30. * hn * hn) + 1.4 * sin(h * .07 + uT * .02 + sd * 5.) + 6. * (vn(vec2(h * .045 - uT * .008, sd * 9.)) - .5);
  float w = (6.5 + .2 * max(h, 0.)) * (.75 + .25 * st) + 4. * exp(-max(h, 0.) / 10.), dx = P.x - xc;
  float hc = 54. + 12. * st;
  float sa = exp(-pow(abs(dx / w), 2.6) * 1.2) * smoothstep(-3., 3., h) * smoothstep(hc + 8. + 30. * (1. - cap), hc - 6., h);
  vec2 dc = vec2(dx / (12. + 7. * cap), (h - hc) / (8. + 3. * cap));
  float kap = exp(-dot(dc, dc) * 1.1) * cap;
  float ab = dx * sign(wd + 1e-3);
  float amb = exp(-pow((h - hc - 6.) / 4.5, 2.)) * smoothstep(-8., 12., ab) * exp(-max(ab, 0.) / 75.) * cap * .85 * smoothstep(.05, .3, abs(wd));
  float lage = exp(-pow((h - 20.) / 9., 2.)) * smoothstep(-6., 22., ab) * exp(-max(ab, 0.) / 150.) * smoothstep(.05, .3, abs(wd));   // Rauchschleier in halber Hoehe
  float f = max(sa, max(kap, amb)) * (.45 + .55 * st);
  float n = brandN(P, dx, h, hc, sd);
  float dens = max(smoothstep(.24, .62, f * (.35 + 1.2 * n)), lage * smoothstep(.25, .75, n) * .5 * st);
  if (dens < .003) return vec4(0.);
  vec2 zs = normalize(uSun.xy - P + vec2(0., -40.));                                            // zur Sonne: Relief der Quellungen
  float n1 = brandN(P + zs * 1.3, dx + zs.x * 1.3, h - zs.y * 1.3, hc, sd);
  float lit = clamp(.55 + 3.2 * (n - n1) + .25 * smoothstep(hc - 10., hc + 8., h), 0., 1.);
  vec3 tint = mix(vec3(.52, .44, .37), vec3(1.), smoothstep(hc - 16., hc - 2., h) * cap);
  vec3 hell = uCloudL * 1.05 + uGlow * exp(-abs(P.x - uSun.x) / 200.) * .35 * uSun.z;
  vec3 dunkel = mix(uAmbS, uFog, .35) * .62;
  vec3 c = mix(dunkel, hell, lit) * tint;
  c += vec3(1., .34, .08) * gl * (exp(-max(h, 0.) / 7.) * 1.2 + .06 * exp(-max(h, 0.) / 28.)) * (.75 + .5 * vn(vec2(dx * .4, h * .3 - uT * .2)));
  c = mix(c, uHor, .22);
  return vec4(c, dens * .92 * (1. - uMist * .8));
}
/* Satelliten in der Daemmerung: schwache Punkte auf geraden Bahnen, manche verloeschen rot im Erdschatten; an manchen Abenden
   zieht die ISS hell von West (rechts) nach Ost ueber beide Monitore; selten ein frischer Starlink-Zug wie eine Perlenkette */
vec3 satelliten(vec2 P) {
  vec3 c = vec3(0.);
  for (int i = 0; i < 6 + uNull; i++) {
    vec4 s = uSat[i];
    if (s.z <= 0.) continue;
    float r = length(P - s.xy) * uK;
    if (r > 14.) continue;
    c += mix(vec3(1., .97, .9), vec3(1., .42, .2), s.w) * s.z * (smoothstep(1.15, .3, r) + .2 * exp(-r / 1.7) * min(s.z, 1.2));
  }
  if (uSatZ2.x > 0.) {
    vec2 st = uSatZ.zw;
    float j = clamp(floor(dot(P - uSatZ.xy, st) / dot(st, st) + .5), 0., uSatZ2.x - 1.);
    vec2 q = uSatZ.xy + st * j;
    float r = length(P - q) * uK;
    float sch = smoothstep(-14., 14., (q.x - uSatZ2.z) * uSatZ2.w);
    c += mix(vec3(1., .97, .92), vec3(1., .5, .3), sch) * uSatZ2.y * smoothstep(1.05, .3, r) * (1. - sch) * (.75 + .25 * h21(vec2(j, 3.)));
  }
  return c;
}
vec3 himmelGrund(vec2 P) {                                       // nur Verlauf und Sonnenschein, ohne Wolken und Sterne
  float t = clamp((YH0 - P.y) / F0 / .2, 0., 1.);
  vec3 c = mix(uHor, uMid, smoothstep(0., .55, t));
  c = mix(c, uZen, smoothstep(.4, 1.15, t) * .9);
  float r = length((P - uSun.xy) * vec2(1., 2.2));
  return c + uGlow * (exp(-r / 230.) * .55 + exp(-r / 45.) * .5) * uSun.z;
}
vec3 himmel(vec2 P) {
  float a = (YH0 - P.y) / F0;
  vec3 c = himmelGrund(P);
  if (uStars > .01 || uPlanV > .01) {
    c += sterne(P);
    if (uSchnI > 0.) {                                   // Sternschnuppe; Feuerkugel (uSchnF.x): gruen-weisser Kopf, orange Schweif, zerbricht am Ende (uSchnF.y)
      vec2 ab = uSchn.zw - uSchn.xy, k0 = P - uSchn.xy, k1 = k0 - ab * uSchnF.y * .3, k2 = k0 - ab * uSchnF.y * .65;
      float tt = clamp(dot(k0, ab) / max(dot(ab, ab), 1e-3), 0., 1.), fb = uSchnF.x;
      float dd = length(k0 - ab * tt) * uK / (1. + 1.2 * fb);
      float s = (1. - tt) * (1. - tt) * smoothstep(1.3, .3, dd) + fb * (exp(-dot(k0, k0) * 1.3) * 2.2 + exp(-length(k0) * .4) * .35 + (exp(-dot(k1, k1) * 2.) + exp(-dot(k2, k2) * 2.6) * .7) * uSchnF.y * 1.6);
      c += mix(vec3(.92, .95, 1.), mix(vec3(.82, 1.15, .9), vec3(1.3, .72, .4), smoothstep(.04, .5, tt)), fb) * uSchnI * s * uStars * smoothstep(0., .02, a);
    }
    if (uSchnF.z > 0.) {                                 // leuchtende Spur heller Schnuppen: bleibt ein paar Sekunden stehen, weitet sich und verweht
      vec2 ab = uSchnZ.zw - uSchnZ.xy, nq = normalize(vec2(-ab.y, ab.x) + 1e-5);
      float tt = clamp(dot(P - uSchnZ.xy, ab) / max(dot(ab, ab), 1e-3), 0., 1.), w = uSchnF.w;
      float dd = length(P - uSchnZ.xy - ab * tt - nq * w * (.7 * sin(tt * 9. + w * 1.3) + .35 * sin(tt * 23. + 2.)));
      float s = exp(-dd * dd / ((.45 + w * .5) * (.45 + w * .5))) * smoothstep(0., .12, tt) * smoothstep(1., .75, tt) * (.6 + .4 * sin(tt * 17. + w * 2.));
      c += mix(vec3(.9, .5, .32), vec3(.5, 1., .62), clamp(uSchnF.z * 5., 0., 1.)) * uSchnF.z * s / (1. + w * .35) * uStars * smoothstep(0., .02, a);
    }
  }
  if (uSat[0].z + uSat[1].z + uSat[2].z + uSat[3].z + uSat[4].z + uSat[5].z + uSatZ2.x > 0. && a > 0.) c += satelliten(P);
  if (uMoon.w > .01) {
    vec2 m = (P - uMoon.xy) / 4.3;
    float r2 = dot(m, m);
    if (r2 < 1.) {
      vec3 nm = vec3(m.x, -m.y, sqrt(1. - r2));
      float ph = PI * (1. - uMoonLit);
      float lit = smoothstep(-.06, .06, dot(nm, vec3(uMoonSgn * sin(ph), 0., cos(ph))));
      vec3 mc = vec3(1.25, 1.27, 1.3) * (.05 + .95 * lit) * (.86 + .14 * vn(m * 3. + 5.));
      if (uFinst.z > 0.) {                               // Erdschatten: Halbschatten graut, Kernschatten kupferrot, innen dunkler, tuerkiser Saum am Rand
        float dS = length(m - uFinst.xy), um = smoothstep(uFinst.z + .08, uFinst.z - .08, dS), pen = clamp((dS - uFinst.z) / (uFinst.z * .77), 0., 1.);
        vec3 rot = vec3(.5, .15, .055) * (.3 + .7 * smoothstep(uFinst.z - 1.7, uFinst.z, dS)) + vec3(.03, .12, .15) * smoothstep(uFinst.z - .55, uFinst.z, dS);
        mc = mix(mc * mix(.35, 1., pen * pen), rot * (.75 + .25 * vn(m * 3. + 5.)) * mix(.3, 1., smoothstep(.35, .03, uFinst.w)), um);   // teilweise: Biss fast schwarz
      }
      c = mix(c, mc, smoothstep(1., .8, r2) * uMoon.w);
    }
    c += mix(vec3(.3, .1, .05), vec3(.35, .4, .55), uFinst.w) * exp(-length(P - uMoon.xy) / 26.) * .12 * uMoon.w * uMoonLit * max(uFinst.w, .15);
  }
  vec4 ln = linse(P);
  c = mix(c, ln.rgb, ln.a);
  vec4 gw = gewitter(P);
  c = mix(c, gw.rgb, gw.a);
  vec4 ci = cirren(P);
  c = mix(c, ci.rgb, ci.a);
  vec4 ko = kondens(P, a);
  c = mix(c, ko.rgb, ko.a);
  if (uCirr.y > .01 && uSun.w > .01 && gSchleier > .01) {                         // 22-Grad-Ring und Nebensonnen im Eis der Cirren
    vec2 d = (P - uSun.xy) / F0; float r = length(d), el = clamp((YH0 - uSun.y) / F0, 0., 1.);
    float ring = exp(-pow((r - .405) / .011, 2.));
    vec3 sp = mix(vec3(1., .5, .32), vec3(.88, .92, 1.), smoothstep(.396, .43, r));
    float sdx = .405 / max(cos(el), .5), hd = 0.; vec3 hc = vec3(0.);
    for (int s = -1; s <= 1 + uNull; s += 2) {
      float fs = float(s); vec2 pp = d - vec2(fs * sdx, 0.); float aus = fs * pp.x;
      float fleck = exp(-pow(pp.x / .012, 2.) - pow(pp.y / .02, 2.));
      float schweif = exp(-abs(pp.y) / .005) * exp(-max(aus, 0.) / .08) * step(0., aus) * .3;
      hc += mix(vec3(1., .42, .28), vec3(1., .97, .9), smoothstep(-.012, .014, aus)) * (fleck * 1.9 + schweif);
    }
    c += (sp * ring * .24 + hc) * gSchleier * (.6 + .8 * ci.a) * uSun.w * (1. - uOver);
  }
  if (uBrand.z + uBrand2.x > .01) { vec3 gt; vec4 br = brand(P, gt); c = mix(c + gt, br.rgb, br.a); }
  vec4 fa = fahne(P);
  c = mix(c, fa.rgb, fa.a);
  vec4 cu = cumulus(P);
  c = mix(c, cu.rgb / max(cu.a, 1e-4), cu.a);
  vec4 sc = schauer(P);
  c = mix(c, sc.rgb, sc.a);
  vec4 w = wolken(P);
  c = mix(c, w.rgb, w.a);
  if (uVen.x > .01) {                      // Erdschatten: blaugrauer Streifen ueber dem Horizont gegenueber der Sonne, darueber rosa der Venusguertel
    float hp = YH0 - P.y, w = exp(-pow((P.x - uVen.z) / 760., 2.)) * uVen.x;
    float sch = smoothstep(uVen.y + 5., uVen.y - 4., hp), gu = smoothstep(uVen.y - 6., uVen.y + 3., hp) * smoothstep(uVen.y + 34., uVen.y + 6., hp);
    c = mix(c, c * vec3(.7, .75, .93) + vec3(.0, .006, .024), sch * w * .9);
    c += vec3(.2, .085, .11) * gu * w * (.55 + .45 * smoothstep(0., 12., uVen.y));
  }
  if (uStrahl > .01) {                     // Wolkenstrahlen: Licht und Wolkenschatten faechern von der tiefen Sonne aus in den Dunst
    vec2 d = P - uSun.xy; float r = length(d), an = atan(d.x, -d.y);
    float n = vn(vec2(an * 5.5 + 40., uT * .005)) * .72 + vn(vec2(an * 13. + 7., uT * .008 + 3.)) * .28;
    float b = smoothstep(.34, .66, n) * 2. - 1.;                                // hell (+) oder Schattenbahn (-)
    float k = uStrahl * exp(-r / 520.) * smoothstep(12., 110., r) * (1. - w.a * .6) * (1. - max(cu.a, sc.a) * .5);
    c = mix(c, c * .8, max(-b, 0.) * k);
    c += (uGlow * .5 + uLc * .12) * max(b, 0.) * k * .55;
  }
  float sd = length(P - uSun.xy);
  c = mix(c, uSunC * 3.5, smoothstep(5.2, 4.2, sd) * uSun.w * (1. - max(w.a * .92, max(max(gw.a, sc.a), cu.a))));
  c += bogen(P, w.a);
  return c;
}

/* Lichter am grossen Vulkan (Material 3, 16 km): die Huette an der Baumgrenze, an Winterabenden Flutlicht auf drei Pisten,
   spaet nachts kriechen Pistenraupen hoch und runter, und in klaren Fruehsommernaechten steigen Seilschaften mit Stirnlampen zum Gipfel */
float lPunkt(vec2 P, vec2 q) { float r = length(P - q) * uK; return smoothstep(1.2, .35, r) + .2 * exp(-r / 1.7); }
vec2 piste(int k, float t) {                                    // t 0 oben, 1 unten
  float fk = float(k);
  vec2 o = vec2(vec3(879., 884.5, 891.)[k], vec3(66., 62.3, 69.)[k]), u = vec2(vec3(881.5, 889.5, 898.5)[k], vec3(79., 78.4, 79.6)[k]);
  return mix(o, u, t) + vec2(sin(t * vec3(4.2, 6.3, 3.1)[k] + fk * 2.1) * vec3(.9, 1.5, .7)[k], 0.);
}
vec3 bergLicht(vec2 P) {
  vec3 c = vec3(0.);
  if (P.x < 846. || P.x > 905. || P.y < 26. || P.y > 81.) return c;
  if (uBergL.x > .01 && P.y > 76.) {                            // Huette: ein paar warme Fenster
    for (int i = 0; i < 4 + uNull; i++) {
      float fi = float(i);
      c += vec3(1., .7, .36) * lPunkt(P, vec2(856.4 + fi * .6, 78.3 + step(1.5, fi) * .45)) * (.4 + .35 * h21(vec2(fi, 2.))) * uBergL.x;
    }
  }
  if (uBergL.y > .01 && P.x > 876. && P.y > 61.) {             // Nachtski: weiches Band auf der Piste, Masten als Punkte
    for (int k = 0; k < 3 + uNull; k++) {
      vec2 o = piste(k, 0.), u = piste(k, 1.);
      float t = clamp((P.y - o.y) / (u.y - o.y), 0., 1.);
      float d = abs(P.x - piste(k, t).x) * uK;
      float band = smoothstep(2.2, .5, d) * smoothstep(-.02, .04, (P.y - o.y) / (u.y - o.y)) * smoothstep(1.03, .96, (P.y - o.y) / (u.y - o.y));
      float tm = (floor(t * 4.) + .5) / 4.;
      c += vec3(1., .9, .7) * (band * .17 + lPunkt(P, piste(k, tm) + vec2(.7, 0.)) * .42) * uBergL.y;
    }
  }
  if (uBergL2.y > .01 && P.x > 876. && P.y > 61.) {           // Pistenraupen: zwei Scheinwerfer, oranges Blinklicht
    for (int k = 0; k < 2 + uNull; k++) {
      float fk = float(k), ph = fract(uBergL.w * (.013 + fk * .004) + fk * .37), t = abs(ph * 2. - 1.);
      int pk = k * 2;
      vec2 q = piste(pk, t), qv = piste(pk, clamp(t + (ph < .5 ? -.03 : .03), 0., 1.));
      vec2 dir = normalize(qv - q + vec2(1e-4));
      c += vec3(.95, .97, 1.) * (lPunkt(P, q + dir * .35) * .9 + .25 * exp(-length((P - q - dir * 1.4) * uK) / 2.2)) * uBergL2.y;
      c += vec3(1., .5, .1) * lPunkt(P, q - vec2(0., .55)) * step(.55, fract(uT * 1.4 + fk * .3)) * .6 * uBergL2.y;
    }
  }
  if (uBergL2.x > .01) {                                        // Seilschaften: Stirnlampen im Zickzack ueber das Schneefeld
    for (int i = 0; i < 7 + uNull; i++) {
      float fi = float(i), off = i < 4 ? fi * .013 : .15 + (fi - 4.) * .016;
      float s = uBergL.z - off;
      if (s < 0.) continue;
      vec2 q;
      if (s > 1.) q = vec2(869.6 + (h21(vec2(fi, 5.)) - .5) * 2.4, 29.6 + h21(vec2(fi, 6.)) * .8);
      else q = vec2(mix(857.4, 869.8, s * .55 + s * s * .45) + sin(s * 31.) * 1.4 * (1. - s * .75), mix(77.5, 29.8, s));
      float fl = .65 + .35 * sin(uT * (.7 + h21(vec2(fi, 7.))) + fi * 2.);   // die Lampe wandert mit dem Blick
      c += vec3(.82, .9, 1.) * lPunkt(P, q) * .42 * fl * uBergL2.x;
    }
  }
  return c;
}
/* ---------- Berge und Fernes ---------- */
vec3 dunstFarbe(vec2 P) { return uFog + uGlow * exp(-abs(P.x - uSun.x) / 260.) * .35 * uSun.z; }
/* Uferstrasse am fernen Ufer: nachts ziehen Scheinwerfer und Ruecklichter zwischen den Uferbaeumen durch, ab und zu ein
   Holzlaster mit orangen Begrenzungsleuchten; der Lichtkegel streift Stamm und Boden voraus */
/* Fruehjahrslawine am grossen Vulkan: Anriss als dunkle Kante, Staublawine rollt die Rinne hinab (s = L (1 - e^-(t/tau)^2)),
   die Wolke waechst, steigt und treibt im Wind, zerfaellt; zurueck bleibt eine graue, raue Lawinenbahn mit Kegel */
float lawDicht(vec2 P, vec2 A, vec2 dir, vec2 nrm, float Lp, float t, float tau, float sd, float wd, out float x, out float y, out float R, out float a) {
  vec2 q = P - A;
  float sh = Lp * (1. - exp(-(t / tau) * (t / tau)));
  x = dot(q, dir);
  float a0 = t - tau * sqrt(-log(max(1e-4, 1. - clamp(x, 0., sh) / Lp)));       // Alter der Wolke an dieser Stelle
  q -= vec2(wd * .05, -.075) * max(a0, 0.);                                       // steigt und treibt ab
  x = dot(q, dir);
  y = dot(q, nrm) - sin(x * .23 + sd * 6.) * 1.1 - sin(x * .61 + sd * 2.) * .35;
  float xc = clamp(x, 0., sh);
  a = t - tau * sqrt(-log(max(1e-4, 1. - xc / Lp)));
  R = .75 + .085 * xc + .07 * max(a, 0.);
  float f = exp(-y * y / (R * R) * 1.3) * step(0., x + R * .5) * smoothstep(sh + .2, sh - .6, x);
  float Rh = (1.1 + .1 * sh) * (1. + .25 * smoothstep(tau * 1.6, tau * .6, t)), xh = sh - Rh * .3;
  vec2 dh = vec2((x - xh) / Rh, y / (Rh * 1.15));
  f = max(f, exp(-dot(dh, dh) * 1.2) * smoothstep(tau * 2.6, tau * .9, t));
  float zoom = 1.3 / (1. + .035 * max(a, 0.));
  float n = fbm3(vec2(x * zoom * .7 - t * .2, y * zoom + sd * 13.));
  return smoothstep(.2, .6, f * (.45 + 1.05 * n)) * exp(-max(a, 0.) / 40.) * smoothstep(0., 1.2, t);
}
vec4 lawine(vec2 P, out float spur) {
  spur = 0.;
  vec2 A = uLaw.xy, B = uLaw.zw;
  if (P.x < min(A.x, B.x) - 14. || P.x > max(A.x, B.x) + 14. || P.y < A.y - 16. || P.y > B.y + 7.) return vec4(0.);
  vec2 D = B - A; float Lp = length(D); vec2 dir = D / Lp, nrm = vec2(-dir.y, dir.x);
  float t = uLaw2.x, sd = uLaw2.z, tau = 15. + 4. * sd, wd = uWindD.x < 0. ? -1. : 1., sun = uSun.x > P.x ? 1. : -1.;
  float sh = Lp * (1. - exp(-(t / tau) * (t / tau)));
  // Bahn: graue raue Spur im Schnee, unten ein breiter Kegel; Anrisskante oben
  vec2 q0 = P - A; float x0 = dot(q0, dir), y0 = dot(q0, nrm) - sin(x0 * .23 + sd * 6.) * 1.1 - sin(x0 * .61 + sd * 2.) * .35;
  float bw = .8 + .03 * x0 + 2.2 * smoothstep(Lp * .74, Lp, x0);
  spur = smoothstep(1., .55, abs(y0) / bw) * smoothstep(-.4, .3, x0) * smoothstep(sh + 1.2, sh - .3, x0) * (.5 + .5 * vn(vec2(x0 * 2.1, y0 * 2.8 + sd * 9.)));
  spur = max(spur, exp(-pow(x0 / .32, 2.)) * smoothstep(2.6, 1.9, abs(dot(q0, nrm))));
  float x, y, R, a, x2, y2, R2, a2;
  float al = lawDicht(P, A, dir, nrm, Lp, t, tau, sd, wd, x, y, R, a);
  float sch = lawDicht(P + vec2(sun * 1.1, -.5), A, dir, nrm, Lp, t, tau, sd, wd, x2, y2, R2, a2);   // Schlagschatten auf den Schnee
  spur = max(spur * uLaw2.y, -sch * .9);
  al *= uLaw2.w;
  if (al < .003) return vec4(0., 0., 0., 0.);
  float n2 = vn(vec2(x * 2.2 - t * .45, y * 2.2)), seite = clamp(.5 - .5 * sun * y * nrm.x / max(R, 1.) + .5 * (n2 - .5), 0., 1.);
  vec3 hell = uCloudL * 1.15 + uAlp * 1.3 + uGlow * exp(-abs(P.x - uSun.x) / 200.) * .3 * uSun.z;
  vec3 dunkel = mix(uAmbS * 1.2, uFog, .3);
  return vec4(mix(dunkel, hell, smoothstep(.1, .8, seite)), min(.97, al * 1.2));
}
float autoSicht(float x) { return .15 + .85 * smoothstep(.3, .55, vn(vec2(x * .55, 3.1))); }   // Baeume zwischen Strasse und See
float aPunkt(vec2 P, vec2 q, float r) { float d = length((P - q) * vec2(1., 1.4)) * uK; return smoothstep(r, r * .3, d) + .28 * exp(-d / 2.4); }
vec3 autos(vec2 P) {
  const float ZR = 640., YR = YM0 - F0 * 2.2 / ZR, PM = F0 / ZR;
  if (abs(P.y - YR) > 6.) return vec3(0.);
  vec3 c = vec3(0.);
  for (int i = 0; i < 8 + uNull; i++) {
    vec4 a = uAuto[i];
    if (a.w <= 0.) continue;
    float dx = (P.x - a.x) * a.y;                                        // > 0: vor dem Fahrzeug
    if (dx < -20. * PM || dx > 30. * PM) continue;
    float L = a.z > .5 ? 17. : 4.3, xf = a.x + a.y * L * .5 * PM, xr = a.x - a.y * L * .5 * PM;
    float sf = autoSicht(xf), sr = autoSicht(xr);
    vec3 v = vec3(1., .93, .75) * aPunkt(P, vec2(xf, YR), 1.5) * 2.2 * sf;
    v += vec3(1., .1, .05) * aPunkt(P, vec2(xr, YR + .1), 1.1) * 1.1 * sr;
    if (a.z > .5) for (int j = 1; j < 5 + uNull; j++) { float xm = a.x + a.y * (L * .5 - float(j) * 3.4) * PM; v += vec3(1., .5, .1) * aPunkt(P, vec2(xm, YR - .55), .9) * .6 * autoSicht(xm); }
    float vor = dx - L * .5 * PM;                                        // Lichtkegel auf Strasse und Staemmen voraus
    v += vec3(1., .86, .62) * smoothstep(0., 1.2 * PM, vor) * exp(-max(vor, 0.) / (8. * PM)) * smoothstep(27. * PM, 16. * PM, vor) * exp(-abs(P.y - YR - .35) * uK / 2.) * .3 * mix(sf, 1., .5)
         * (.6 + .4 * vn(vec2(P.x * .9, 5.7)));
    c += v * a.w;
  }
  return c * (1. - uMist * .85);
}
/* Zweistufiger Wasserfall in einer Basaltwand am fernen Huegel links vom Vulkan (~8 km, ~140 m hoch): im Fruehjahr voll
   Schmelzwasser, im Spaetsommer ein Faden, nach Herbstregen wieder kraeftig, in kalten Wintern zu Eis erstarrt */
const vec2 WF = vec2(712., 86.4);
float fallGischt(vec2 P) {
  float dx = P.x - WF.x, yy = P.y - WF.y;
  return exp(-pow((yy - 5.5) / .9, 2.) - dx * dx / 4.) + 1.3 * exp(-pow((yy - 8.7) / 1.1, 2.) - pow(dx + .4, 2.) / 6.);
}
void wasserfall(vec2 P, float dist, inout vec3 alb) {
  float yy = P.y - WF.y, dx = P.x - WF.x - .3 * sin(P.y * .9);
  if (abs(dx) > 4.5 || yy < -1.5 || yy > 9.5 || dist < 6000.) return;
  float rand = 2. + .9 * vn(vec2(P.y * .8, 1.3)) - 1.2 * smoothstep(1.5, -1., yy) + .5 * smoothstep(5., 9., yy);
  float fels = smoothstep(rand, rand - .7, abs(dx)) * smoothstep(-1.2, .1, yy) * step(.25, vn(P * vec2(.9, 1.6)) + smoothstep(rand, rand - 1.4, abs(dx)));
  vec3 fa = vec3(.16, .15, .14) * (.7 + .55 * vn(vec2(P.x * 2.6, P.y * .45))) * (1. - .35 * exp(-pow((yy - 5.7) / .5, 2.)));   // Saeulenbasalt, Absatz im Schatten
  alb = mix(alb, fa, fels * .92);
  float w = uFall.x, eis = uFall.y;
  float ox = .45 * step(5.7, yy), wb = mix(.22, .62, max(w, eis)) * (1. + .45 * smoothstep(5.5, 9., yy)) + .25 * eis;
  float strom = smoothstep(wb + .22, wb - .12, abs(dx + ox)) * (smoothstep(-.2, .3, yy) * smoothstep(5.6, 5.2, yy) + smoothstep(5.9, 6.3, yy) * smoothstep(9.4, 8.8, yy));
  float fl = mix(vn(vec2((dx + ox) * 4., yy * 1.4 - uT * 3.2)), vn(vec2(dx * 3., yy * .6)), eis);
  vec3 wa = mix(vec3(.8, .84, .86) * (.6 + .5 * fl), vec3(.62, .76, .86) * (.75 + .3 * fl), eis);
  alb = mix(alb, wa, strom * max(.25 + .75 * w, eis) * fels);
}
vec3 berg(G g, vec2 P) {
  int m = g.mat;
  float dist = m == 1 ? 32000. : m == 2 ? 13000. : m == 3 ? 16000. : m == 5 ? 650. : m == 6 ? 4200. : -g.aux.x * 500.;   // Wald: Entfernung im Bake
  vec3 alb = g.alb;
  float hf = g.aux.y;
  float sn = m <= 3 ? smoothstep(-1.2, 1.2, g.aux.x + uSchnee + max(uSchnee - 30., 0.) * 1.5) : 0.;
  if (m == 1) sn = smoothstep(-1.2, 1.2, g.aux.x + uSchnee - 5. + (vn(P * vec2(.11, .45)) - .5) * 9.);   // ferne Kette: im Sommer nur Flecken auf den hoechsten Stellen
  if (m <= 3) alb = mix(alb, vec3(.86, .89, .93), sn);           // tiefer Winter: auch die Rippen verschneit
  vec3 nb = (m == 2 || m == 3) ? normalize(mix(g.n, gNb, sn * smoothstep(8., 40., uSchnee) * .85)) : g.n;   // unter tiefem Schnee weiche Flanken
  // Uferwald: Schnee liegt auf den Kronenkanten und am Ufer, der Bestand darunter bleibt dunkel, damit die Baeume Baeume bleiben
  float sk = m == 5 ? (g.aux.x > 1.5 ? 1. : smoothstep(.45, .7, g.n.y)) : 1.;
  if (m > 3) alb = mix(alb, vec3(.62, .66, .72), uSnow * (m == 5 ? .04 + .5 * sk * step(.42, vn(P * vec2(1.3, 2.3))) : .12 + .3 * step(.5, vn(P * vec2(.9, 2.3)))));
  if (m == 5 && g.aux.x > .5 && g.aux.x < 1.5) {               // ferne Laubbaeume: Austrieb, Herbstfarben, kahl
    float hv = vn(P * vec2(.45, .9));
    vec3 hb = mix(vec3(.16, .11, .02), vec3(.15, .045, .015), step(.62, hv));
    vec3 lb = mix(alb, hb, clamp(uHerbstV * 1.2, 0., 1.));
    alb = mix(alb * vec3(.95, .82, .78) * .8, lb, uLaub);
  }
  if (m == 4 && alb.r > alb.b * 1.4) {                          // Laerchen und Pappeln auf den Huegeln: im Herbst gold, im Winter kahl
    vec3 gold = mix(vec3(.34, .24, .03), vec3(.4, .19, .03), step(.66, vn(P * vec2(.7, 1.3))));
    vec3 lb = mix(alb, gold, clamp(uHerbstV * 1.2, 0., 1.));
    alb = mix(alb * vec3(.95, .8, .78) * .8, lb, uLaub);
  }
  if (m >= 4 && g.aux.x < 1.5) alb = mix(alb, alb * vec3(1.25, .95, .7), uHerbst * .25);
  if (m == 4 || m == 5) alb = mix(alb, vec3(.66, .7, .76), uReif * (.3 + .2 * step(.45, vn(P * vec2(1.1, 2.9)))) * (m == 5 ? .35 + .65 * sk : 1.));   // Raureif
  if (m == 4 && uFall.w > 0. && abs(P.x - WF.x) < 5. && P.y < WF.y + 10.) wasserfall(P, dist, alb);
  if (m == 4 || m == 5) {                                       // Boeen streichen ueber den Wald: hellere Flecken ziehen mit dem Wind
    float bw = vn(vec2(P.x * (m == 5 ? .05 : .03) - uT * (.25 + .5 * uWind) * sign(uWindD.x + 1e-3), P.y * .12 + float(m) * 7.));
    alb *= 1. + (smoothstep(.45, .8, bw) - .3) * (.04 + .16 * uWind) * (m == 5 && g.aux.x > .5 && g.aux.x < 1.5 ? 2. : 1.);
  }
  float lit = smoothstep(uLitLo, uLitLo + .2, m <= 3 ? hf : .04);
  lit *= wolkSchatten(vec3((P.x - CX0) / F0 * dist, EH - (P.y - YH0) / F0 * dist, dist) * (m == 5 ? 1. : .5));   // Berge: halbe Tiefe, sonst zu grob
  vec3 col = alb * (uAmbS * .75 + uAmbG * .25 + uLc * max(0., dot(nb, uL)) * lit);
  if (m == 2 || m == 3) col += uAlp * alb * smoothstep(.25, .85, hf) * .9;
  float hz = 1. - exp(-dist / uSicht);
  bool bw = m == 4 && dist > 12000.;                             // Bergwald an Vulkan und Massiv: weniger Fussdunst, sonst verschwindet er
  hz = min(.96, hz + (1. - hf) * (1. - hf) * .22 * (m == 5 ? 0. : bw ? .2 : 1.));
  if (bw) { hz *= .8; col *= vec3(.82, .9, .86); }
  if (m == 4 && uFall.w > 0. && abs(P.x - WF.x) < 6. && P.y < WF.y + 11. && dist > 6000.) col = mix(col, (uCloudL * .9 + uAmbS * .4) * .9, min(.55, fallGischt(P) * .32 * uFall.x));
  col = mix(col, dunstFarbe(P), hz);
  if (m <= 3 && uFahne.x > .01) { vec4 fa = fahne(P); col = mix(col, fa.rgb, fa.a); }
  if ((uTal > .01 || uDampf > .01) && m >= 2 && m != 6) {
    float X = (P.x - CX0) / F0 * dist, Y = EH - (P.y - YH0) / F0 * dist;            // Weltposition am Hang
    vec3 hell = mix(uFog * 1.04, uCloudL * .96, .55) + uLc * exp(-abs(P.x - uSun.x) / 240.) * .18 * uSun.z;
    if (uTal > .01 && m != 5) {                     // Talnebel: liegt im Fuss jeder Kette, die Kaemme schauen heraus
      float n = fbm3(vec2(X / 1100. + uWindD.x * uT * .0016, Y / 260. + dist * .0003));
      float lvl = (.2 + .42 * uTal) * (dist > 12000. ? .4 : 1.);                    // an den grossen Bergen nur der Fuss
      float hn = hf + (n - .5) * .34;
      float f = smoothstep(lvl + .1, lvl - .1, hn);
      float oberK = smoothstep(lvl - .14, lvl + .02, hn);                              // sonnige Oberkante, Schatten darunter
      float bausch = vn(vec2(X / 420. + uWindD.x * uT * .003, Y / 90.));
      col = mix(col, hell * (.9 + .1 * bausch + .12 * oberK * uSun.z) , f * min(1., uTal * 1.4) * .93);
    }
    if (uDampf > .01 && (m == 4 || m == 5) && dist < 9000.) {       // nach dem Regen steigt Dampf aus dem Wald
      float n = fbm3(vec2(X / 70., Y / 34. - uT * .03) + dist * .01);
      float g = vn(vec2(X / 260. + 3.1, uT * .005 + dist * .001));
      float w = smoothstep(.5, .74, n) * smoothstep(.22, .55, g) * smoothstep(1., .6, hf) * (m == 5 ? .6 : 1.);
      col = mix(col, hell, w * uDampf * .75);
    }
  }
  if (m == 3 && (uBergL.x + uBergL.y + uBergL2.x + uBergL2.y) > .01) col += bergLicht(P) * (1. - hz * .55);
  if (m == 5 && uAutoN > 0.) col += autos(P);
  if (m == 3 && uLaw2.w > 0.) { float sp; vec4 lw = lawine(P, sp); col = mix(col, col * (sp < 0. ? vec3(.66, .72, .84) : vec3(.7, .72, .76) * (.9 + .2 * vn(P * 3.))), abs(sp) * .85 * (1. - hz * .7)); col = mix(col, mix(lw.rgb, dunstFarbe(P), hz * .7), lw.a); }
  return col + bogen(P, 0.) * smoothstep(800., 4000., dist);
}

/* ---------- Ufer, Baeume, Dinge ---------- */
float kaustik(vec2 p, float t);
vec3 ding(G g, vec2 P) {
  int m = g.mat;
  vec3 alb = g.alb, n = g.n;
  if (m == 7) {
    bool lup = alb.b > alb.g * 1.1;
    if (lup) alb = mix(alb, vec3(.06, .1, .045), 1. - uBluete);
    alb = mix(alb, alb * vec3(1.35, 1.08, .55), uDuerr * .6 * float(alb.g > alb.r));
    alb = mix(alb, alb * vec3(1.3, .9, .55), uHerbst * .4 * float(alb.g > alb.r));
    alb = mix(alb, vec3(.82, .85, .9), uSnow * smoothstep(.55, .85, n.y));
    alb = mix(alb, vec3(.74, .78, .82), uReif * (.45 + .3 * vn(P * vec2(1.7, 3.1))));   // bereiftes Gras
  } else if (m >= 9 && m <= 10) {
    alb = mix(alb, vec3(.82, .85, .9), uSnow * smoothstep(.55, .8, n.y));
    alb = mix(alb, vec3(.8, .83, .88), uReif * .35);
  }
  else if (m >= 48) alb = mix(alb, vec3(.82, .85, .9), uSnow * smoothstep(.25, .65, n.y) * .85);
  float nl = dot(n, uL);
  float sh = schatten(gWP, n, m == 8 ? .45 : m == 7 ? .05 : .1);
  if (m == 8) sh = mix(1., sh, .82);
  float dif = (m == 8 ? max(0., (nl + .45) / 1.45) : max(0., nl)) * sh * wolkSchatten(gWP);
  dif = mix(dif, floor(dif * 5. + .5) / 5., .55);                 // Lichtstufen wie in der Kleinen Welt
  vec3 amb = (uAmbS * (.6 + .4 * n.y) + uAmbG * (.35 - .3 * n.y)) * (1. - gAO * .6);
  vec3 col = alb * (amb + uLc * dif);
  col *= 1. - gKante * .52 * (m == 8 ? .55 : m == 7 ? .35 : 1.);
  if (uPL[0].w + uPL[1].w + uPL[2].w + uPL[3].w + uPL[4].w + uPL[5].w > 0.) col += alb * punktLicht(gWP, n, m == 8 ? .5 : .35) * (1. - gAO * .4);
  // Wellenlicht: die besonnte Wasserflaeche wirft tanzende Lichtadern auf Stegpfosten, Bootsrumpf, Steg-Unterseite und Ufersteine
  if (gWP.y > -.05 && gWP.y < 2.6 && uLc.r > .05) {
    float wv = smoothstep(2.6, .15, gWP.y) * smoothstep(-4.5, -.4, uferAbst(gWP.xz)) * max(0., dot(n, normalize(vec3(uL.x, -uL.y, uL.z))));
    if (wv > .01) col += alb * uLc * wv * kaustik(vec2(gWP.x + gWP.z * .8, gWP.y * 2.8) * 1.5, uT * (1.3 + 1.6 * uWind)) * 2.6 * (1. - uOver * .85) * (1. - uRain * .6) * (1. - uEis.z);
  }
  if (m >= 32 && m < 48) col = mix(col, vec3(1.7, 1.08, .5), uLicht[m - 32]);
  if (m >= 48) col = mix(col, alb * 2.3 + vec3(.28, .2, .1), uLicht[m - 40]);   // bunte Birnen der Lichterketten
  return mix(col, dunstFarbe(P), 1. - exp(-g.z / (uSicht * .1)));
}
/* Starenschwarm: Tausende Punkte in verformten Schwarmkoordinaten. Die Voegel sitzen fest in diesen Koordinaten und ziehen
   so gemeinsam mit; dunkle Wellen laufen durch, wenn der Schwarm wendet. Zum Schluss ein Trichter hinab ins Schilf. */
float stare(vec2 P) {
  float S = uMur.z * uMur2.w;
  vec2 d = P - uMur.xy;
  if (abs(d.x) > S * 2.6 || abs(d.y) > S * 2.2) return 0.;
  float t = uT * .07 + uMur2.y, ein = uMur2.x;
  vec2 q = d / S;
  q.x *= 1. + ein * 1.6 * clamp(q.y + .4, 0., 2.);                  // Einfall: unten schmal wie ein Trichter
  float an = sin(t * 1.3) * .28 + sin(t * .7 + 2.) * .18;
  q = mat2(cos(an), -sin(an), sin(an), cos(an)) * q;
  q.x /= 1. + .55 * sin(t * 2.1 + 1.);
  q.y /= .36 + .18 * sin(t * 1.7) + ein * .6;
  q += (vec2(fbm3(q * 1.1 + t * .9), fbm3(q * 1.1 + 5.2 - t * .8)) - .5) * 1.1;
  float dens = smoothstep(1.05, .25, length(q)) * (.3 + .7 * smoothstep(.25, .6, fbm3(q * 1.6 - t * .5 + 3.))) * 1.25;
  dens *= .5 + .5 * sin(q.x * 4.2 - q.y * 2. - uT * 1.1 + fbm3(q * 2. + t) * 4.);   // Wendewellen
  float N = 52.;
  vec2 gz = q * N, ci = floor(gz), cf = fract(gz) - .5;
  float h = h21(ci + uMur2.y), j1 = h21(ci + 3.7), j2 = h21(ci + 8.1);
  vec2 j = (vec2(j1, j2) - .5) * .5 + .12 * vec2(sin(uT * 2.3 + h * 30.), cos(uT * 1.9 + j1 * 30.));   // jeder Vogel zittert ein wenig
  float px = 2.8 * N / (S * uK);                                     // etwa so viele Zellen fallen auf einen Bildpunkt (ohne fwidth: in Verzweigungen unsicher)
  float dot_ = smoothstep(.62, .3, length(cf - j) / max(px, .05));
  return dot_ * smoothstep(h, h + .1, dens * 1.15 - .06) * uMur.w;
}
vec3 stareAuf(vec3 c, vec2 P) {
  if (uMur.w < .002) return c;
  float a = stare(P);
  return mix(c, mix(vec3(.035, .035, .045), dunstFarbe(P), 1. - exp(-uMur2.z / uSicht)), a * .92);
}
vec3 oben(G g, vec2 P) {
  // Jede Aufrufstelle kopiert der D3D-Compiler komplett: himmel, berg, stareAuf und feuerwerk darum nur je einmal aufrufen
  bool fen = g.mat >= 32 && g.mat < 48 && g.z > 1e8;            // ferne Fenster: Feuerwachturm (35) und Haeuser am fernen Ufer
  if (g.mat > 6 && !fen) return ding(g, P);
  G h = g;
  if (fen) { h.mat = g.mat == 35 ? 6 : 5; h.aux = vec2(g.mat == 35 ? 0. : 2., g.mat == 35 ? 1. : .5); }
  vec3 c;
  if (g.mat == 0) c = himmel(P); else c = berg(h, P);            // if statt ?: (HLSL wertet beide Seiten eines ?: aus)
  if (fen) return mix(c, vec3(1.5, .95, .45) * (g.mat == 35 ? .7 : 1.), uLicht[g.mat - 32] * .85);
  if (g.mat <= 3 && uFwN > 0.) c += feuerwerk(P);              // das Feuerwerk steht vor den fernen Bergen (und unter den Wolken)
  return (g.mat == 5 || (g.mat == 4 && -g.aux.x * 500. < uMur2.z)) ? c : stareAuf(c, P);
}

/* ---------- unter Wasser ---------- */
const vec3 KW = vec3(.21, .05, .042);
vec3 lichtUnter(float d) { return (uAmbS * .8 + uLc * max(uL.y, 0.) * .9) * exp(-KW * max(d, 0.)) * (1. - uEis.z); }
vec3 wfarbe(float d) { return lichtUnter(d) * mix(vec3(.006, .05, .105), vec3(.03, .08, .07), uUnter); }
float kaustik(vec2 p, float t) {
  vec2 q = p * 1.1;
  vec2 a = q + vec2(sin(q.y * 1.3 + t * .8), cos(q.x * 1.1 - t * .6)) * .7;
  float c = abs(sin(a.x * 1.9 + t * .45) + sin(a.y * 1.7 - t * .37) + .7 * sin((a.x - a.y) * 1.3 + t * .29));
  float b = abs(sin(a.x * 3.3 - t * .7) + sin(a.y * 3.1 + t * .5));
  return pow(max(0., 1. - c * .45), 5.) * .8 + pow(max(0., 1. - b * .5), 6.) * .4;
}
vec3 unter(vec3 alb, vec3 n, vec3 wp, float path, float dfog) {
  float d = max(-wp.y, 0.);
  vec3 att = exp(-KW * d);
  vec3 Lw = normalize(vec3(uL.x * .55, max(uL.y, .15) + .6, uL.z * .55));
  float ca = kaustik(wp.xz + Lw.xz / Lw.y * d, uT) * exp(-d / 11.) * (1. - uOver * .8) * (1. - min(uEis.z * 2.5, 1.));
  vec3 sun = uLc * att * max(0., dot(n, Lw)) * (.32 + 1.25 * ca) * (1. - uEis.z) * wolkSchatten(wp);
  vec3 amb = uAmbS * att * (.45 + .4 * n.y) * .8 * (1. - uEis.z);
  vec3 col = alb * (amb + sun);
  vec3 T = exp(-path * vec3(.07, .036, .022) * (1. + uUnter));
  return col * T + wfarbe(dfog) * (1. - T);
}
`;

  /* Hauptbild und Spiegel in einem Programm: der Spiegel (uModus 1, nur Bandzeilen) zeigt, was die ruhige Wasserflaeche
     zeigen wuerde. Ein Programm statt zwei, damit Himmel und Berge nur einmal kompiliert werden (D3D inlinet jede Aufrufstelle).
     uA/uB sind die G-Puffer des Durchgangs: Hauptbild g0a/g0b, Spiegel g1a/g1b */
  S.haupt = S.kopf + `
uniform sampler2D uG0a, uG0b, uG1a, uG2a, uG2b, uM, uA, uB;
uniform int uModus;
uniform vec4 uRing[16];
uniform vec4 uKiel[6];
uniform vec4 uKiel2[6];
out vec4 o;
float WL = 1e9;
float gLane = 0., gGust = 0.;                                          // aus wellen() fuer den stumpfen Fernspiegel
vec2 wellen(vec2 W, float Zw, float fx, float fz) {
  vec2 wd = uWindD;
  float gust = smoothstep(.42, .78, fbm3(W * vec2(.018, .03) - wd * uT * .12 + 37.));
  vec2 wq = vec2(-wd.y, wd.x);                                           // Windzeilen: lange glatte Streifen laengs zum Wind, die den Himmel spiegeln
  float lane = smoothstep(.56, .8, vn(vec2(dot(W, wq) * .085 + 2.5 * vn(W * .012 + 4.), dot(W, wd) * .005 - uT * .003)));
  float amp = .0022 + uWind * (.005 + .05 * gust) * (1. - lane * .8 * smoothstep(.1, .35, uWind)) + uRain * .012 + katze(W) * .009;
  gLane = lane; gGust = gust;
  vec2 s = vec2(0.);
  for (int i = 0; i < 7 + uNull; i++) {
    float fi = float(i);
    float ang = sin(fi * 2.39 + 1.1) * 1.15;
    vec2 d = vec2(wd.x * cos(ang) - wd.y * sin(ang), wd.x * sin(ang) + wd.y * cos(ang));
    float lam = 5.2 * pow(.66, fi);
    float k = 2. * PI / lam;
    float aa = smoothstep(1.5, 4., lam / max(fz * abs(d.y + d.x * W.x / Zw) + fx * abs(d.x), 1e-3));   // eine Zeile tiefer: Z und X wandern
    s += d * cos(dot(W, d) * k - uT * sqrt(9.8 * k) + fi * 1.7 + sin(fi * 5.3) * 3.) * aa * (.62 - fi * .05);
  }
  vec2 q = W * vec2(1.1, 1.6);
  float e = .4;
  vec2 tq = uT * .5 * wd;
  float nn = vn(q + tq);
  vec2 gn = vec2(vn(q + vec2(e, 0.) + tq) - nn, vn(q + vec2(0., e) + tq) - nn) / e;
  s += gn * 1.1 * smoothstep(1.2, 4., .9 / max(fz, 1e-3)) * (.4 + gust);
  return s * amp;
}
vec2 tropfen(vec2 W, float fz) {
  vec2 s = vec2(0.);
  float sicht = smoothstep(.9, .2, fz) * smoothstep(.03, .2, uRain);
  if (sicht <= 0.) return s;
  const float zell = .9;
  vec2 c0 = floor(W / zell);
  float per = 1.25 - uRain * .45;
  for (int j = -1; j <= 1 + uNull; j++) for (int i = -1; i <= 1 + uNull; i++) {
    vec2 c = c0 + vec2(float(i), float(j));
    float h = h21(c), u = uT / per + h * 7.13, cyc = mod(floor(u), 241.), t = fract(u) * per;   // mod: h21 braucht kleine Werte
    if (h21(c + cyc * 1.37 + 9.) > .25 + uRain * .75) continue;
    vec2 m = (c + .15 + vec2(h21(c + cyc * .37), h21(c + cyc * .71 + 4.)) * .7) * zell;
    vec2 d = W - m; float r = length(d), rr = t * .42;
    s += d / max(r, 1e-3) * exp(-pow((r - rr) / .045, 2.)) * exp(-t * 2.4);
  }
  return s * .3 * sicht;
}
/* Steigende Fische: hier und da schnappt eine Forelle nach einer Fliege, ein Ring mit Nachwelle laeuft auseinander.
   Je Zelle (9 m) hoechstens ein Ring zur Zeit, der Ring bleibt in seiner Zelle. Am dichtesten in der Daemmerung im Sommer */
vec2 steig(vec2 W, float fz, float fx) {
  if (uSteig <= .005 || fz > 1.3) return vec2(0.);
  const float zell = 9.;
  vec2 c = floor(W / zell);
  float h = h21(c + 31.7), per = 6. + 7. * h, u = uT / per + h * 5.3, cyc = mod(floor(u), 241.), t = fract(u) * per;
  float dicht = uSteig * (.25 + .75 * smoothstep(.3, .7, vn(c * .35 + 2.)));     // Fresszonen: manche Gegenden brodeln
  if (h21(c + cyc * 1.91 + 13.) > dicht * .6) return vec2(0.);
  vec2 m = (c + .22 + .56 * vec2(h21(c + cyc * .53 + 2.), h21(c + cyc * .29 + 6.))) * zell;
  vec2 d = W - m; float r = length(d);
  float fr = (fz * abs(d.y + d.x * W.x / max(W.y, 1.)) + fx * abs(d.x)) / max(r, 1e-3) + .01;   // Bildpunkt quer zum Ring (m)
  float rr = .08 + t * .3, w = max(.035 + t * .01, fr * .7);                    // der Kamm ist mindestens gut einen Bildpunkt breit
  float e1 = (r - rr) / w, e2 = (r - rr * .6) / w;
  float k = -e1 * exp(-e1 * e1) - .6 * e2 * exp(-e2 * e2) * smoothstep(.4, 1.1, t);   // Kamm und Nachwelle: hell vorn, dunkel hinten
  k += exp(-r * r / max(.006, fr * fr)) * exp(-t * 5.) * 1.5;                   // der Schnapp selbst
  return d / max(r, 1e-3) * k * exp(-t * .45) * smoothstep(1.3, .35, fz) * .7;
}
vec2 ringe(vec2 W, float fz, float fx) {
  vec2 s = vec2(0.);
  for (int i = 0; i < 16 + uNull; i++) {
    vec4 R = uRing[i];
    if (R.w <= 0.) continue;
    vec2 d = (W - R.xy) * vec2(1., 1.);
    float r = length(d);
    float age = R.z;
    float rr = age * .55;
    float w = .16 + age * .05 + fz * .4;
    float k = exp(-pow((r - rr) / w, 2.)) * R.w * exp(-age * .45) * (1. + 2. * exp(-age * 3.));
    k += exp(-pow((r - rr * .62) / w, 2.)) * R.w * .5 * exp(-age * .6) * step(.6, age);
    float fr = (fz * abs(d.y + d.x * W.x / max(W.y, 1.)) + fx * abs(d.x)) / max(r, 1e-3) + .02;   // Bildpunkt quer zum Ring (m)
    s += d / max(r, 1e-3) * k * sin(r * 9. - age * 6.) * .9 * smoothstep(1.5, 4., .7 / fr);   // feine Kreise flimmern in der Ferne nicht
  }
  return s;
}
vec2 kiel(vec2 W, out float schaum) {
  vec2 s = vec2(0.); schaum = 0.;
  for (int i = 0; i < 6 + uNull; i++) {
    vec4 K = uKiel[i];
    vec4 K2 = uKiel2[i];
    if (K2.w <= 0.) continue;
    vec2 dir = K.zw;
    vec2 d = W - K.xy;
    float along = -dot(d, dir);
    vec2 nrm = vec2(-dir.y, dir.x);
    float side = dot(d, nrm);
    if (along < -K2.y * .5 || along > K2.x) continue;
    float a = max(along, 0.);
    float arm = abs(abs(side) - a * .36 - K2.y * .25);
    float fade = exp(-a / max(K2.x * .45, .1)) * K2.w;
    float v = exp(-arm * arm / (.08 + a * .02)) * fade;
    float mid = exp(-side * side / (.05 + a * .01)) * exp(-a / 3.) * K2.w * K2.z;
    s += nrm * sign(side) * sin(a * 3. - uT * 4.) * v * .6 + dir * mid * sin(a * 6. + uT * 3.) * .25;
    schaum += mid * .6 + v * .25 * smoothstep(3., 0., a);
  }
  return s;
}
vec3 spiegelBild(vec3 r, out float frei) {
  float ry = max(r.y, .0015);
  vec2 Pr = vec2(CX0 + F0 * r.x / r.z, YH0 + F0 * ry / r.z);
  ivec2 pr = ivec2(clamp(floor((Pr.x - uU0) * uK), 0., float(uW - 1)), int(floor(Pr.y * uK)));
  int bt = int(ceil(YH0 * uK)) + 1, bb = int(floor(YF0 * uK)) - 1;
  pr.y = clamp(pr.y, bt, bb);
  frei = float(int(texelFetch(uG1a, ivec2(pr.x, pr.y - uB0), 0).a * 255. + .5) == 0);   // Glanz nur, wo der Spiegel Himmel zeigt
  return dec(texelFetch(uM, tp(pr), 0));
}
/* Eis von oben: Blankeis ist dunkel und glaenzt matter als Wasser, mit Reif, Rissen und Blasen;
   Schnee liegt in Wehen quer zum Westwind, an blank gefegten Stellen scheint graues Eis durch */
float zellRand(vec2 W, float g) {                         // Abstand zur naechsten Zellgrenze in Metern (Risse im Eis)
  vec2 q = W / g, i = floor(q), f = fract(q);
  float d1 = 9., d2 = 9.;
  for (int y = -1; y <= 1 + uNull; y++) for (int x = -1; x <= 1 + uNull; x++) {
    vec2 o = vec2(float(x), float(y));
    float d = length(o + vec2(h21(i + o), h21(i + o + 17.3)) * .9 + .05 - f);
    if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) d2 = d;
  }
  return (d2 - d1) * g * .5;
}
float wehe(vec2 W) { vec2 a = vec2(dot(W, vec2(.8, .6)), dot(W, vec2(-.6, .8))); return fbm3(a * vec2(.022, .085) + 21.); }
vec3 eis(vec2 W, float ek, float dx, float dy, float fz, ivec2 p) {
  vec3 vd = normalize(vec3(dx, -dy, 1.));
  float fein = smoothstep(2.5, .4, fz);
  float alt = smoothstep(0., 25., ek);
  float fl = fbm3(W * vec2(.11, .16) + 7.);
  float reif = smoothstep(.45, .78, fl) * (.3 + .7 * alt);
  vec3 alb = mix(vec3(.014, .03, .045), vec3(.44, .5, .56), reif);
  float riss = 0.;
  if (fein > 0.) {
    float bw = .03 + fz * .55;
    riss = (1. - smoothstep(bw * .4, bw, zellRand(W, 11.))) * smoothstep(.5, .64, vn(W * .045 + 2.));
    riss = max(riss, (1. - smoothstep(bw * .3, bw * .8, zellRand(W + 3.7, 2.6))) * smoothstep(.55, .7, vn(W * .11 + 9.)) * .6);
    float hl = W.y - (64. + 8. * sin(W.x / 37. + 1.) + 2.5 * sin(W.x / 9.3));          // ein langer Spannungsriss quer ueber den See
    riss = max(riss, 1. - smoothstep(bw * .5, bw * 1.6, abs(hl)));
    riss *= fein;
  }
  alb = mix(alb, vec3(.62, .69, .76), riss * .55);
  float bl = step(.992, h21(floor(W * 2.3) + 3.)) * fein * (1. - reif);                 // Luftblasen
  alb = mix(alb, vec3(.8, .84, .88), bl * .8);
  float mb = fein * (1. - reif) * smoothstep(2., 6., ek) * smoothstep(.7, .3, fz);   // eingefrorene Methanblasen: Stapel weisser Scheiben im Blankeis;
  float mbA = 0.;
  if (mb > 0.) {                                                                      // tiefere Scheiben erscheinen naeher (flacher Blick, Brechung)
    vec2 cs = vec2(4.5, 6.), ce = floor(W / cs), lo = W - ce * cs;
    vec4 hc = vec4(h21(ce + 51.), h21(ce + 52.7), h21(ce + 54.1), h21(ce + 55.9));
    if (hc.x < .18 + .34 * vn(W * .015 + 3.)) {
      vec2 o = 1. + hc.yz * 2.5; float r0 = .22 + .35 * hc.w, ab = 0.;
      for (int k = 0; k < 5 + uNull; k++) {
        float fk = float(k), hk = h21(ce + fk * 7.3 + 60.);
        if (fk > 1.5 + hc.w * 3.5) break;
        vec2 q = lo - o + vec2((hk - .5) * .15, fk * .38);
        float r = r0 * (1. - .13 * fk) * (.8 + .4 * hk), d = length(q) / r;
        float sc = smoothstep(1., 1. - max(fz / r * .5, .08), d), rand = smoothstep(.5, 1., d) * sc;
        ab = max(ab, (sc * .4 + rand * .6) * (1. - fk * .14));
      }
      mbA = ab * mb; alb = mix(alb, vec3(.95, .98, 1.), mbA);
    }
  }
  float saum = 1. - smoothstep(0., .5 + fz * 1.5, ek);                               // Eiskante: zerbrochenes, helles Eis
  alb = mix(alb, vec3(.62, .68, .72), saum * .7);
  /* Schnee */
  float w0 = wehe(W);
  float sn = uEis.y * smoothstep(1., 7., ek) * smoothstep(.28, .5, w0 + uEis.y * .22 - (1. - alt) * .15);
  vec2 so = normalize(vec2(uL.x, uL.z) + vec2(1e-3, 0.)) * 6.;
  float sh = clamp((w0 - wehe(W + so)) * 9., -1., 1.) * max(uL.y, .05) * 2.;           // Wehen: Sonnenseite hell, Leeseite blaeulich
  float bahn = 0.;
  if (uBahn.z > 0.) {
    float q = length((W - uBahn.xy) / uBahn.zw);
    bahn = 1. - smoothstep(.97, 1., q);
    float wall = exp(-pow((q - 1.07) / .05, 2.));                                    // Schneewall am Rand
    sn = max(sn * (1. - bahn), uEis.y * wall);
  }
  for (int k = 0; k < 2 + uNull; k++) {
    vec4 sp = k == 0 ? uSpur : uSpur2;
    if (sp.x == sp.z && sp.y == sp.w) continue;
    vec2 ab = sp.zw - sp.xy; float ds = length(W - sp.xy - ab * clamp(dot(W - sp.xy, ab) / dot(ab, ab), 0., 1.));
    sn *= 1. - (1. - smoothstep(.3, .6 + fz * .4, ds)) * .5;
  }
  vec3 snee = mix(vec3(.66, .74, .86), vec3(.88, .9, .93), clamp(.6 + sh, 0., 1.)) * (.94 + .06 * fbm3(W * .4));
  if (uTau.y > 0.) {                                                                  // Tauwetter: Schnee wird Matsch, das Eis grau, Schmelzwasser glaenzt
    snee = mix(snee, vec3(.5, .55, .58), uTau.y * .6);
    alb = mix(alb, vec3(.17, .21, .24), uTau.y * .6 * (1. - riss));
  }
  alb = mix(alb, snee, sn);
  vec3 lit = alb * (uAmbS * .95 + uLc * max(uL.y, 0.) * .85);
  vec3 r = reflect(vd, vec3(0., 1., 0.));
  float frei;
  vec3 refl = spiegelBild(r, frei);
  refl = mix(refl, uHor * .9, .3);
  float cosi = max(.001, -vd.y);
  float R = min(.9, .02 + .98 * pow(1. - cosi, 5.));
  float gl = .62 * (1. - bahn * .25) * (1. - sn) * (1. - reif * .75) * (1. - riss * .6) * (1. - saum * .7) * (1. - mbA * .55);
  float pf = uTau.y * smoothstep(.38, .26, fbm3(W * vec2(.08, .12) + 40.));          // Pfuetzen auf dem Eis
  gl = max(gl, .8 * pf); lit *= 1. - pf * .5;
  vec3 c = lit * (1. - R * gl) + refl * R * gl;
  vec3 sdir = normalize(vec3((uSun.x - CX0) / F0, (YH0 - uSun.y) / F0, 1.));
  float sp = max(dot(r, sdir), 0.);
  c += uSunC * (pow(sp, 14000.) * 9. + pow(sp, 700.) * .45 + pow(sp, 90.) * .12) * gl * uSun.w * (1. - uOver) * smoothstep(-.02, .05, sdir.y) * mix(.35, 1., frei);
  float fw = smoothstep(.3, .75, uWind) * uEis.y * (1. - uTau.y) * smoothstep(1., 6., ek);   // Schneefegen: bei Wind ziehen Schneefahnen flach ueber das Eis
  if (fw > .01) {
    float wv = (uWindD.x < 0. ? -1. : 1.) * (2.5 + 5. * uWind), sa = dot(W, vec2(.8, .6)), sq = dot(W, vec2(-.6, .8));
    float band = smoothstep(.42, .72, fbm3(vec2(sa * .018 - uT * wv * .018, sq * .09 + 5.)));
    float fahn = mix(.55, .45 + .9 * vn(vec2(sa * .16 - uT * wv * .16, sq * 1.1)), smoothstep(3., .6, fz));
    vec3 fl2 = vec3(.9, .92, .95) * (uAmbS * .95 + uLc * max(uL.y, 0.) * .85);
    c = mix(c, fl2 * 1.04, clamp(band * fahn * fw * .55, 0., .6));
  }
  float fu = step(.9965, hp(p, int(floor(uT * 3.)) + 7919)) * sn * fein;          // Schnee glitzert
  c += uLc * max(uL.y, 0.) * fu * 1.6;
  return c;
}
/* Teichrosen (Nuphar polysepala) in ruhigen Uferbuchten: Dichte des Bestands (glaettet die Wellen) */
float rosenBett(vec2 W) {
  float a = uferAbst(W);
  if (uRose.x < .01 || a > 16. || a < .3 || W.y > 200.) return 0.;
  float b = smoothstep(14., 5., a) * smoothstep(.3, 1.8, a) * smoothstep(.5, .66, vn(W * vec2(.07, .11) + 31.));
  return b * smoothstep(9., 15., length(W - vec2(61., 79.5))) * uRose.x;   // Badestelle am Steg bleibt frei
}
/* Blaetter liegen flach auf dem Wasser, wiegen sich an ihren Stielen; bei Wind hebt sich der Rand (rote Unterseite);
   im Sommer gelbe Kelche. Pixelfussabdruck fx/fz: Radien wachsen, Deckung bleibt flaechentreu */
vec4 rosen(vec2 W, float fx, float fz, float b, vec3 refl) {
  const float cs = .72;
  vec2 c = floor(W / cs);
  float h = h21(c + 17.3);
  if (h > b * .9) return vec4(0.);
  vec2 m = (c + .25 + .5 * vec2(h21(c + 3.1), h21(c + 8.7))) * cs + .05 * vec2(sin(uT * .6 + h * 20.), cos(uT * .47 + h * 13.)) + uWindD * uWind * .1;
  float r = .2 + .13 * h21(c + 5.5);
  vec2 d = W - m, rr = vec2(r) + vec2(fx, fz) * .5;
  float e = length(d / rr), cov = smoothstep(1., .8, e) * min(1., r * r / (rr.x * rr.y) * 2.2);
  vec3 lit = uAmbS * .65 + uLc * max(uL.y, 0.) * .85;
  vec3 la = mix(vec3(.11, .2, .055), vec3(.22, .16, .035), clamp(uHerbstV, 0., 1.)) * (.8 + .4 * h21(c + 2.2));
  vec3 col = la * lit + refl * .14;                                      // glaenzende Blaetter spiegeln den Himmel
  if (h21(c + 9.4) < uWind * .7) col = mix(col, vec3(.32, .1, .07) * lit, .55 * smoothstep(0., r, dot(d, uWindD)));   // Rand hebt sich
  vec4 o = vec4(col, cov);
  if (h21(c + 12.6) < uRose.y * .09) {                                   // gelber Kelch, mindestens ein Bildpunkt
    vec2 fd = (d - vec2(.3 * r, -.2 * r)) / vec2(max(.07, fx * .75), max(.07, fz * .75));
    if (dot(fd, fd) < 1.) o = vec4(vec3(.95, .72, .12) * lit * 1.2, .85);
  }
  return o;
}
vec3 wasser(vec2 P, ivec2 p, out float tiefeZ) {
  float dx = (P.x - CX0) / F0, dy = (P.y - YH0) / F0;
  float Zw = EH / dy;
  tiefeZ = Zw;
  vec2 W = vec2(dx * Zw, Zw);
  float fz = Zw * Zw / (EH * F0 * uK), fx = Zw / (F0 * uK);
  float ek = eisKante(W);
  if (ek > 0.) return eis(W, ek, dx, dy, fz, p);
  vec2 s = wellen(W, Zw, fx, fz) * (uEis.x > 0. ? mix(.3, 1., smoothstep(0., 30., -ek)) : 1.);   // am Eis liegt das Wasser ruhig
  float rb = rosenBett(W);
  s *= 1. - .7 * rb;                                                   // im Rosenbestand liegt das Wasser ruhig
  s += ringe(W, fz, fx);
  s += tropfen(W, fz);
  s += steig(W, fz, fx);
  float schaum;
  s += kiel(W, schaum);
  if (uWind > .45 && fz < 2.5) {                                        // Schaumkronen bei frischem Wind: brechen, ziehen ein Stueck mit und zerfallen
    const vec2 cz = vec2(6., 4.);
    vec2 ce = floor(W / cz);
    float h = h21(ce + 71.3), per = 3.5 + 2.5 * h, u = uT / per + h * 3.7, cyc = mod(floor(u), 241.), t = fract(u);
    if (h21(ce + cyc * 3.1 + 2.) < (uWind - .45) * 1.6) {
      vec2 m = (ce + .3 + .4 * vec2(h21(ce + cyc + 5.), h21(ce + cyc + 8.))) * cz + uWindD * t * per * .6;
      vec2 d = W - m, dl = vec2(dot(d, vec2(-uWindD.y, uWindD.x)) / (.9 + .8 * h), dot(d, uWindD) / .32);
      float f = smoothstep(1., .25, length(dl)) * smoothstep(0., .06, t) * (1. - smoothstep(.12, 1., t)) * (.45 + .55 * vn(W * 5. + cyc * 3.));
      schaum += f * (.5 + .4 * smoothstep(.2, 1.2, fz)) * smoothstep(.45, .65, uWind);
    }
  }
  vec3 n = normalize(vec3(-s.x, 1., -s.y));
  vec3 vd = normalize(vec3(dx, -dy, 1.));
  vec3 r = reflect(vd, n);
  float frei;
  vec3 refl = spiegelBild(r, frei);
  float cosi = max(.001, dot(-vd, n));
  float R = min(.96, .02 + .98 * pow(1. - cosi, 5.));
  float kp = katze(W) * smoothstep(.04, .5, fz);                      // in der Ferne sind die Kraeusel kleiner als ein Bildpunkt
  // Wind: unaufgeloeste Kraeuselung macht den fernen Spiegel stumpf (Himmelsschein statt Bild), die Windzeilen bleiben blank
  float rau = smoothstep(.12, .55, uWind) * (.55 + .45 * gGust) * (1. - gLane * .85) * smoothstep(.25, 2.5, fz) * (1. - uRain * .5);
  float km = max(kp * .8, rau * .72);
  if (km > .01) {
    refl = mix(refl, mix(himmelGrund(vec2(P.x, YH0 - 30. - 18. * max(kp, rau))), uCloudL * .9, uCover * .55) * .93, km);
    R *= 1. - max(kp, rau * .5) * .3;
  }
  ivec2 p2 = p + ivec2(int(n.x * 6.), int(-n.z * 4.));
  p2.x = clamp(p2.x, 0, uW - 1);
  G g2 = lies(uG2a, uG2b, ivec2(p2.x, clamp(p2.y - uB0, 0, textureSize(uG2a, 0).y - 1)));
  if (g2.mat == 0) g2 = lies(uG2a, uG2b, ivec2(p.x, p.y - uB0));
  vec3 tr;
  float L = sqrt(1. + dx * dx + dy * dy);
  if (g2.mat == 0 || g2.z > 900.) tr = wfarbe(6.) * .9;
  else {
    vec3 wp = vec3(dx * g2.z, EH - dy * g2.z, g2.z);
    float sv = sqrt(max(.05, 1. - (1. - vd.y * vd.y) / 1.777));        // gebrochen faellt der Blick steil ins Wasser: kurzer Weg bis zum Grund
    tr = unter(g2.alb, g2.n, wp, mix((g2.z - Zw) * L * 1.6, max(-wp.y, 0.) / sv * 1.4, uKlar), max(-wp.y * .5, 1.));
  }
  tr *= (1. - R) * exp(-uMist * .0);
  vec3 c = tr + refl * R;
  vec3 sdir = normalize(vec3((uSun.x - CX0) / F0, (YH0 - uSun.y) / F0, 1.));
  float sp = max(dot(r, sdir), 0.);
  float flim = .12 + 1.3 * smoothstep(.5, .86, vn(W * vec2(2.4, 5.) + vec2(uT * .9, -uT * .5)));   // breiter Glanz flimmert in Flecken statt als glatte Flaeche
  float glanz = pow(sp, 14000.) * 45. + pow(sp, 160.) * .22 * (.2 + uWind) * flim;
  float sonne = uSun.w * (1. - uOver) * smoothstep(-.02, .05, sdir.y) * frei;
  c += uSunC * glanz * sonne;
  // Glitzern: einzelne Wellenfacetten werfen Sonne oder Mond zurueck und funkeln fuer einen Augenblick auf; bei Wind eine breite Glitzerbahn
  float hz = hp(p, int(floor(uT * 7. + h21(vec2(p) * .0731) * 7.)));
  float gk = mix(150., 20., smoothstep(.02, .55, uWind)), gd = (.008 + .07 * smoothstep(.05, .6, uWind)) * (1. - uRain * .7);
  float gsS = pow(sp, gk) * sonne;
  // Wellenfacetten (Cox-Munk): steht die Sonne hoeher, kippen nur noch steile Kraeusel ihr Licht zu uns; Neigungsverteilung waechst mit dem Wind
  vec3 nq = normalize(sdir - vd);
  float sg2 = .004 + .02 * uWind + .06 * uWind * uWind;
  float pC = exp(-dot(nq.xz, nq.xz) / max(nq.y * nq.y, 1e-4) / sg2) * smoothstep(.03, .14, sdir.y) * uSun.w * (1. - uOver) * (1. - uRain * .7) * (.04 + .3 * uWind) * flim;
  c += uSunC * step(1. - max(gsS * gsS * gd * flim * flim * .7, pC), hz) * (1.3 + 1.8 * gsS);
  if (uMoon.w > .01) {
    vec3 mdir = normalize(vec3((uMoon.x - CX0) / F0, (YH0 - uMoon.y) / F0, 1.));
    float mp = max(dot(r, mdir), 0.);
    vec3 mc = mix(vec3(.45, .14, .06), vec3(.7, .75, .85), uFinst.w) * uMoon.w * uMoonLit * max(uFinst.w, .08) * frei;
    c += mc * (pow(mp, 3000.) * .9 + pow(mp, 400.) * .025 * (.3 + uWind));
    float gsM = pow(mp, gk) * uMoon.w * uMoonLit * uFinst.w * frei;
    c += mc * step(1. - gsM * gsM * gd * flim * flim * .9, hz) * (.35 + .35 * gsM);
  }
  if (rb > .01) { vec4 ro = rosen(W, fx, fz, rb, refl); c = mix(c, ro.rgb, ro.a); }
  if (uPollen > .01) {                                                   // Bluetenstaub: gelbe Schlieren in Windstreifen, am Ufer dicht
    vec2 wq = vec2(-uWindD.y, uWindD.x), Q = vec2(dot(W, wq), dot(W, uWindD));
    float war = (fbm3(Q * vec2(.03, .01) + 5.3) - .5) * 30.;
    float f1 = fbm3(vec2((Q.x + war) * .2, Q.y * .018 - uT * .006)), f2 = fbm3(vec2((Q.x + war * .6) * .45 + 7., Q.y * .045 + uT * .004));
    float lin = max(pow(1. - abs(f1 - .5) * 2., 7.), pow(1. - abs(f2 - .5) * 2., 10.) * .7);   // duenne Faeden
    float fl = smoothstep(.46, .72, fbm3(W * .028 + 9.));                // nur in manchen Gegenden des Sees
    float fein = smoothstep(.3, 2.5, fz);                                // in der Ferne nur noch ein Schimmer
    float pol = mix(lin * (.12 + .88 * fl), .04 + .2 * fl, fein);
    pol = max(pol, smoothstep(9., 1.5, uferAbst(W)) * (.35 + .65 * smoothstep(.35, .65, fbm3(W * vec2(.15, .3) + 2.))));
    vec3 pc = vec3(.6, .5, .15) * (uAmbS * .9 + uLc * max(uL.y, 0.) * .85);
    c = mix(c, pc, clamp(pol, 0., 1.) * uPollen * .38);
  }
  c = mix(c, vec3(.85, .88, .9) * (uAmbS + uLc * .5), clamp(schaum, 0., .8));
  float wl = WL * uK - (float(p.y) + .5);
  if (wl > 0. && wl < 1.5) c = mix(c, (uAmbS + uLc * .6) * .9, .45);
  return c;
}
/* Fischschwarm (Rotfedern und Kokanee) im versunkenen Wald: ein Gitter aus kleinen Fischen, das mit dem Schwarm zieht;
   die Huelle atmet und verformt sich, beim Wenden laeuft ein silbernes Blitzen durch den Schwarm */
vec3 schwarm(vec3 c, vec2 P, float gz) {
  if (uSchw.w < .01 || uSchw.z > gz) return c;
  float dx = (P.x - CX0) / F0, dy = (P.y - YH0) / F0, Zs = uSchw.z, S = uSchw2.z;
  vec2 w = vec2(dx * Zs, EH - dy * Zs) - vec2(uSchw.x, -uSchw.y);
  if (abs(w.x) > S * 2.3 || abs(w.y) > S * 1.25) return c;
  float t = uT * .11 + uSchw2.y;
  vec2 q = w / S;
  float an = sin(t * 1.1) * .22;
  q = mat2(cos(an), -sin(an), sin(an), cos(an)) * q;
  q.y /= .44 + .13 * sin(t * 1.6);
  q.x /= 1. + .3 * sin(t * 2.1 + 1.);
  q += (vec2(fbm3(q * 1.2 + t), fbm3(q * 1.2 + 4.1 - t)) - .5) * .9;
  float dens = smoothstep(1.05, .3, length(q)) * (.35 + .65 * smoothstep(.3, .62, fbm3(q * 1.7 - t * .6 + 2.)));
  vec3 wp = vec3(dx * Zs, EH - dy * Zs, Zs);
  float path = (Zs - Z0) * sqrt(1. + dx * dx + dy * dy), sicht = exp(-path / 26.);
  float welle = sin(q.x * 2.6 + q.y * .8 - uSchw2.w);                      // die Wende laeuft als Band durch den Schwarm
  c = mix(c, c * vec3(.62, .7, .72), dens * .42 * uSchw.w * (.55 + .45 * sicht));   // der dichte Schwarm schattet das Wasser dahinter ab
  c += lichtUnter(-wp.y) * vec3(.35, .45, .45) * pow(max(welle, 0.), 5.) * uSchw2.x * dens * .07 * sicht * uSchw.w;
  vec2 gq = w / vec2(.26, .17); gq.x += .5 * mod(floor(gq.y), 2.);
  vec2 ci = floor(gq), cf = fract(gq) - .5;
  float h = h21(ci + uSchw2.y), j1 = h21(ci + 3.1), j2 = h21(ci + 7.7);
  vec2 j = (vec2(j1, j2) - .5) * vec2(.62, .5) + .07 * vec2(sin(uT * 1.7 + h * 40.), cos(uT * 1.3 + j1 * 30.));
  float pm = F0 * uK / Zs;                                                   // Bildpunkte je Meter
  vec2 dpx = (cf - j) * vec2(.26, .17) * pm, rad = max(vec2(.085, .034) * pm * (.85 + .3 * j1), vec2(1.25, .62));
  float a = smoothstep(1., .35, length(dpx / rad)) * smoothstep(h, h + .1, dens * 1.3 - .02) * uSchw.w;
  if (a < .01) return c;
  float blitz = clamp(pow(max(welle + (h - .5) * .25, 0.), 7.) * uSchw2.x + .5 * step(.975, h21(ci + mod(floor(uT * 2.5), 397.))), 0., 1.);
  vec3 alb = mix(vec3(.34, .38, .38) * (.7 + .6 * j2), vec3(.85, .9, .92), blitz);   // silbrige Flanken, das Wasser dahinter ist dunkler
  vec3 fc = unter(alb, normalize(vec3(0., .35 + .65 * blitz, -1.)), wp, path, max(-(EH - dy * (Z0 + min(path, 40.) * .6)), .5));
  fc = mix(fc, lichtUnter(-wp.y) * vec3(.75, .85, .85), blitz * .7 * sicht);
  return mix(c, fc, a * .95);
}
vec3 glas(G g, vec2 P, ivec2 p) {
  float dx = (P.x - CX0) / F0, dy = (P.y - YH0) / F0;
  float L = sqrt(1. + dx * dx + dy * dy);
  vec3 c;
  float path;
  if (g.mat == 0 || g.z > 900.) {
    path = 60.;
    c = wfarbe(max(-(EH - dy * (Z0 + 40.)), .5));
  } else {
    vec3 wp = vec3(dx * g.z, EH - dy * g.z, g.z);
    path = (g.z - Z0) * L;
    float dmid = max(-(EH - dy * (Z0 + min(path, 40.) * .6)), .5);
    bool b14 = g.mat == 14;
    c = unter(b14 ? g.alb * 1.25 : g.alb, b14 ? vec3(0., .2, -1.) : g.n, wp, b14 ? 0. : path, b14 ? 1. : dmid);
  }
  float sl = clamp((CX0 - uSun.x) / 600., -1., 1.) * .85;
  float sx = P.x - (P.y - YF0) * sl;
  float ray = smoothstep(.62, .9, vn(vec2(sx / 9. + uT * .04, uT * .025))) * smoothstep(.45, .75, vn(vec2(sx / 53. - uT * .015, 3.)));
  float rf = smoothstep(.52, .9, vn(vec2(sx / 2.3 + uT * .09, uT * .45))) * (.55 + .45 * sin(uT * 2.1 + sx * .37));   // feine Strahlen flackern mit den Wellen
  ray += rf * .5 * smoothstep(.3, .7, vn(vec2(sx / 31. + uT * .02, 8.))) * exp(-(P.y - YF0) / 45.);
  float dI = (P.y - YF0) * Z0 / F0;                                   // Tiefe an der Scheibe (m)
  float sw = max(uL.y, 0.) * (1. - uOver * .85) * (1. - min(uEis.z * 2.5, 1.));
  ray *= exp(-(P.y - YF0) / 60.) * (1. - exp(-path / 15.)) * wolkSchatten(vec3(sx * Z0 / F0 - CX0 * Z0 / F0, 0., Z0));
  c += uLc * ray * vec3(.03, .07, .08) * sw;
  if (dI < 2.2 && sw > .002) {                                         // dicht unter der Oberflaeche tanzt das Licht: die Wellen buendeln es zu Flecken
    float d0 = max(dI, 0.), ka = kaustik(vec2(P.x * Z0 / F0 * .8, d0 * .3 + uT * .05), uT * 1.6);   // senkrecht gestreckt: kurze flackernde Strahlen
    c += uLc * exp(-KW * d0) * vec3(.05, .11, .11) * ka * sw * exp(-d0 / .7) * (1. - exp(-path / 8.));
  }
  { // Schwebeteilchen: Flocken und Plankton in fuenf Tiefen, treiben mit der Stroemung und blitzen im Sonnenstrahl auf
    float zs = (g.mat == 0 || g.z > 900.) ? 1e9 : g.z, ps = 0.;
    for (int k = 0; k < 5 + uNull; k++) {
      float fk = float(k), Zp = Z0 + 1.1 + fk * 1.7 + fk * fk * .8;
      if (Zp > zs) break;
      vec2 wq = vec2(dx * Zp, EH - dy * Zp) + vec2(uT * .014 + fk * 3.7, uT * .0025 + sin(uT * .04 + fk) * .12);
      vec2 ci = floor(wq / .42), fq = wq / .42 - ci;
      float hh = h21(ci + fk * 41.3);
      if (hh > .06) continue;
      vec2 cen = .25 + .5 * vec2(h21(ci + 7.1), h21(ci + 3.3)) + .1 * vec2(sin(uT * .3 + hh * 900.), cos(uT * .23 + hh * 700.));
      float dpx = length(fq - cen) * .42 * F0 * uK / Zp;
      ps += smoothstep(1.15, .25, dpx) * (.45 + .55 * h21(ci + 9.9)) * exp(-fk * .22);
    }
    if (ps > 0.) c += lichtUnter(max(dI, 0.)) * vec3(.85, 1., .95) * ps * (.1 + ray * 2.2) * (1. - uOver * .4);
    float pb = 0.;                                                       // Blaeschenketten: Gas aus dem Schlamm perlt in Schueben auf und wackelt im Steigen
    for (int k = 0; k < 3 + uNull; k++) {
      float fk = float(k), Zp = Z0 + 1.4 + fk * 2.9;
      if (Zp > zs) break;
      float xw = dx * Zp, yw = EH - dy * Zp;
      vec2 ci = vec2(floor(xw / 1.7), fk * 13. + 40.);
      float h = h21(ci);
      if (h > .085 || yw > -.04) continue;
      float an = smoothstep(.45, .6, vn(vec2(ci.x * 3.1 + fk * 7., uT * .03)));   // die Kette laeuft mal, mal ruht sie
      if (an <= 0.) continue;
      float x0 = (ci.x + .2 + .6 * h21(ci + .5)) * 1.7, v = .22 + .1 * h21(ci + 1.5), per = 1.1 + 2.6 * h21(ci + 2.5);
      float n = floor((uT - (yw + 9.5) / v) / per + .5), age = uT - n * per + (h21(vec2(mod(n, 263.), ci.x + 3.)) - .5) * per * .7, yb = -9.5 + v * age;
      if (h21(vec2(mod(n, 263.) * .37, ci.x + 5.)) > .45 + .45 * sin(n * .21 + h * 50.)) continue;   // in Schueben: mal zwei, drei dicht hintereinander, dann Pause
      float xb = x0 + (.03 + .05 * h21(vec2(mod(n, 263.), ci.x + 6.))) * sin(age * 4.7 + n * 2.3) + .012 * age * uWindD.x;
      float pm = F0 * uK / Zp, gr = .007 + .008 * h21(vec2(mod(n, 263.), ci.x)) + .001 * age;   // Blasen wachsen beim Steigen
      float dr = length(vec2(xw - xb, yw - yb)) * pm, rad = max(gr * pm, .55);
      pb += smoothstep(rad + .6, rad - .25, dr) * an * smoothstep(-.03, -.3, yb) * (.5 + .5 * h21(vec2(mod(n, 263.), ci.x + 9.)));
    }
    if (pb > 0.) c = mix(c, lichtUnter(max(dI, 0.)) * vec3(.8, 1., 1.) * 1.1 + uLc * max(uL.y, 0.) * .04, clamp(pb, 0., 1.) * .45);
  }
  c = schwarm(c, P, (g.mat == 0 || g.z > 900.) ? 1e9 : g.z);
  if (uEis.x > 0. && dI < uEis.w) {
    float ekf = eisKante(vec2(dx * Z0, Z0));
    float th = uEis.w * (.3 + .7 * smoothstep(0., 14., ekf));
    if (ekf > 0. && dI < th) {                                           // das Eis im Schnitt: gruenblau, oben heller, mit Blasen
      float q = dI / th;
      vec3 ec = (uAmbS * .9 + uLc * max(uL.y, 0.) * .55) * mix(vec3(.72, .86, .92), vec3(.26, .46, .56), q) * (1. - uEis.y * .3);
      vec2 bq = floor(vec2(P.x * uK, P.y * uK) / 2.);
      float bl = step(.975, h21(bq + 5.)) * smoothstep(.15, .5, q) + step(.93, h21(bq + 11.)) * (1. - smoothstep(.0, .25, q)) * .5;
      ec += (uAmbS + uLc * .4) * bl * .3;
      ec = mix(ec, (uAmbS + uLc * .5) * .55, smoothstep(.82, 1., q));
      return ec;
    }
  }
  float wl = (float(p.y) + .5) - WL * uK;
  if (wl > 0. && wl < 1.5 && g.mat != 14) c = mix(c, (uAmbS + uLc * .5) * 1.1, .55);
  else if (wl > 0. && wl < 3.5 && g.mat != 14) c = mix(c, (uAmbS + uLc * .5) * .9, .12);
  return c;
}
void main() {
  ivec2 p = pix(); vec2 P = pano(p);
  ivec2 q = p; float sg = 1.;
  if (uModus == 1) {
    q.y = p.y - uB0; sg = -1.;
    if (q.y < 0 || q.y >= textureSize(uA, 0).y) { o = vec4(0.); return; }
  }
  G g = lies(uA, uB, q);
  { // Uferwald am fernen Ufer (Mat 5, 650 m): die Kronen wiegen sich; Boeen laufen als Wellen mit dem Wind durch den Wald.
    // Versetzt wird nur das Auslesen, oben voll, zum Ufer hin null; im Spiegel (uModus 1) mit der gespiegelten Hoehe
    float yw = uModus == 1 ? 2. * YM0 - P.y : P.y, hb = clamp((YM0 + .5 - yw) / 13., 0., 1.);
    if (hb > 0. && yw > YM0 - 34.) {
      float sw = sign(uWindD.x + 1e-3);
      // langsam: aus Kilometern Entfernung wiegen grosse Kronen in ~12 s, Boeen kriechen am Ufer entlang (USER: vorher zu schnell, unecht)
      float boe = vn(vec2(P.x * .022 - uT * (.1 + .15 * uWind) * sw, uT * .02));          // Boeen rollen sichtbar am Ufer entlang
      float ph = uT * (.42 + .3 * uWind) + P.x * .09 + 3. * vn(vec2(P.x * .15, 1.7));   // Nachbarkronen schwingen fast gemeinsam
      float a = (.55 + 2.4 * uWind) * (.3 + 1.2 * boe * boe) * pow(hb, 1.3);
      int o = int(round(((sin(ph) * .62 + .25 * sin(ph * 1.6 + 1.)) + .7 * sw * boe) * a * uK));
      if (o != 0) {
        G g2 = lies(uA, uB, ivec2(clamp(q.x - o, 0, textureSize(uA, 0).x - 1), q.y));
        bool b1 = g.mat == 5 && g.aux.x < 1.5, b2 = g2.mat == 5 && g2.aux.x < 1.5;
        if ((b1 || b2) && g.mat < 7 && g2.mat < 7) g = g2;
      }
      if (g.mat == 5 && g.aux.x < 1.5) g.alb *= 1. + (boe - .45) * .3 * hb * smoothstep(.04, .4, uWind);   // die Boe kippt die Kronen ins Licht
    }
  }
  vec3 c;
  float z = g.z;
  int art = 2;                                                       // 0 Oberflaeche, 1 Glas, 2 oben: je nur eine Aufrufstelle
  G gg = g;
  if (uModus == 0) {
    WL = wlinie(P.x);
    if (P.y >= YF0) art = (P.y < WL && g.mat != 14) ? 0 : 1;         // Wellental: hier ist noch Oberflaeche
    else if (P.y >= WL && (g.mat == 11 || g.mat == 0)) {               // Wellenberg: das Unterwasserbild der ersten Glaszeile
      gg = lies(uG0a, uG0b, ivec2(p.x, int(ceil(YF0 * uK))));
      art = gg.mat == 14 ? 0 : 1;
    }
    else if (g.mat == 11) art = 0;
  }
  if (art == 0) c = wasser(P, p, z);
  else if (art == 1) c = glas(gg, P, p);
  else {
    vorbereiten(uA, uB, q, g, P, sg);
    if (uModus == 1) P.y = 2. * YM0 - P.y;
    c = oben(g, P);
  }
  o = enc(c);
}`;

  /* Figuren: Vierecke aus dem Atlas, gegen die Tiefe der Welt geprueft */
  S.figurVs = `#version 300 es
in vec2 aQ; in vec4 aR, aA, aD, aN;
uniform vec2 uV;
out vec2 vA; flat out vec4 vD; flat out vec4 vN;
void main() {
  vec2 s = aR.xy + aQ * aR.zw;
  vA = aA.xy + aQ * aA.zw;
  vD = aD; vN = aN;
  gl_Position = vec4(s.x / uV.x * 2. - 1., 1. - s.y / uV.y * 2., 0., 1.);
}`;
  S.figur = S.kopf + `
uniform sampler2D uAtlas, uAtlasN, uZa, uZb;
uniform int uZoff;
in vec2 vA; flat in vec4 vD; flat in vec4 vN;
out vec4 o;
void main() {
  vec4 t = texelFetch(uAtlas, ivec2(floor(vA)), 0);
  if (t.a < .3) discard;
  ivec2 p = pix(); vec2 P = pano(p);
  float fy = float(p.y) + .5;
  if (vD.z > 0. && fy > vD.z) discard;
  if (vD.z < 0. && fy < -vD.z) discard;
  int mode = int(vD.y + .5);
  if (mode == 1 && P.y < wlinie(P.x)) discard;
  if (mode == 4 && (P.y >= wlinie(P.x) || P.y < YH0 + 1.)) discard;   // 4: knapp unter der Oberflaeche, von oben durchs Wasser gesehen
  int r = p.y - uZoff;
  if (r < 0 || r >= textureSize(uZa, 0).y) discard;
  G g = lies(uZa, uZb, ivec2(p.x, r));
  float gz = ((g.mat >= 1 && g.mat <= 6) || g.mat == 35 || (mode == 4 && g.mat == 11)) ? 1e9 : g.z;
  float zs = vD.x;
  if (zs > gz + .35 + zs * .012) discard;
  vec3 alb = pow(t.rgb, vec3(2.2));
  bool em = t.a < .95;
  vec3 n = normalize(vN.xyz);
  vec4 tn = texelFetch(uAtlasN, ivec2(floor(vA)), 0);                 // Normale je Pixel (Menschen, Hunde): Licht- und Schattenseite
  float glz = 0.;
  if (tn.a > .45) { vec3 q = tn.xyz * 2. - 1.; n = normalize(vec3(q.x, q.y + .12, -q.z)); glz = (tn.a * 255. - 128.) / 127.; }
  vec3 c;
  float ka = 1.;
  if (mode == 1) {
    float dx = (P.x - CX0) / F0, dy = (P.y - YH0) / F0;
    float L = sqrt(1. + dx * dx + dy * dy);
    vec3 wp = vec3(dx * zs, EH - dy * zs, zs);
    float path = max(zs - Z0, 0.) * L;
    float dmid = max(-(EH - dy * (Z0 + min(path, 40.) * .6)), .5);
    c = unter(alb, n, wp, path, dmid);
    if (glz > .01) {                                                   // nasse Schuppen glaenzen im Licht von oben (Fische unter Wasser)
      vec3 Lw = normalize(vec3(uL.x * .55, max(uL.y, .15) + .6, uL.z * .55));
      c += uLc * exp(-KW * max(-wp.y, 0.)) * exp(-path * vec3(.07, .036, .022) * (1. + uUnter)) * (1. - uEis.z) * glz * .45 * pow(max(dot(n, normalize(Lw + vec3(0., 0., -1.))), 0.), 12.);
    }
    if (em) c = mix(c, alb * (1.5 + max(vN.w, 0.)), exp(-path / 22.));
  } else if (mode == 4) {                                              // vN.w: Tiefe; gebrochen, gedaempft, hinter der Spiegelung
    float dx = (P.x - CX0) / F0, dy = (P.y - YH0) / F0, dep = max(vN.w, .05);
    float cosi = dy / sqrt(1. + dx * dx + dy * dy), Rf = .02 + .98 * pow(1. - cosi, 5.);
    c = unter(alb * .55, vec3(0., 1., 0.), vec3(dx * zs, -dep, zs), dep * 1.6 + .4, 1.);
    ka = (1. - Rf) * exp(-dep / .9) * (1. - uRain * .5) * (1. - uOver * .3);
    if (eisKante(vec2(dx * zs, zs)) > 0.) discard;
  } else {
    float nl = dot(n, uL), dx = (P.x - CX0) / F0, dy = (P.y - YH0) / F0;
    vec3 wp = mode == 3 ? vec3(dx * zs, dy * zs - EH, zs) : vec3(dx * zs, EH - dy * zs, zs);
    float sh = mix(1., schatten(wp, vec3(0., 0., -1.), .3), .85) * wolkSchatten(mode == 3 ? vec3(wp.x, -wp.y, wp.z) : wp);
    c = alb * (uAmbS * (.62 + .38 * n.y) + uAmbG * (.3 - .25 * n.y) + uLc * max(0., nl * .75 + .25) * sh);
    c += alb * punktLicht(mode == 3 ? vec3(wp.x, -wp.y, wp.z) : wp, n, .42);
    if (glz > .01) c += uLc * sh * glz * .55 * pow(max(dot(n, normalize(uL + vec3(0., 0., -1.))), 0.), 16.);
    if (em) c = alb * (1.2 + max(vN.w, 0.));
    vec2 Pf = mode == 3 ? vec2(P.x, 2. * YM0 - P.y) : P;
    c = mix(c, dunstFarbe(Pf), 1. - exp(-zs / (uSicht * (vN.w < -.5 ? 1. : .1))));   // em -1: Dunst wie die gebackene Landschaft (fernes Ufer)
  }
  if (mode == 3 && uEis.x > 0.) {
    float dy = (P.y - YH0) / F0, Zw = EH / max(dy, 1e-4);
    if (eisKante(vec2((P.x - CX0) / F0 * Zw, Zw)) > 0.) ka = (1. - uEis.y) * .45;
    if (ka < .04) discard;
  }
  o = vec4(enc(c).rgb, vD.w * ka);
}`;

  /* Nachbearbeitung: Dunst ueber dem Wasser, Regen, Schnee, Lichter, Tonwerte, Raster */
  S.nach = S.kopf + `
uniform sampler2D uC, uG0b, uG0a;
uniform vec4 uGlut[16];
uniform vec4 uGlutF[16];
uniform float uBlitz;
out vec4 o;
/* Seerauch-Schwaden auf einer Tiefenebene: je Zelle (4 m) eine Dampffahne, die aufsteigt, sich verbreitert und vergeht */
float schwaden(float x, float h, float fk) {
  float r = 0., cx = floor(x / 4.), lean = uWindD.x * (.12 + uWind * .7);
  for (int i = -1; i <= 1 + uNull; i++) {
    float ci = cx + float(i);
    float s1 = h21(vec2(ci, fk)), s2 = h21(vec2(fk, ci + 3.1)), s3 = h21(vec2(ci + 7.7, fk + 1.3));
    float st = sin(3.14159 * fract(uT / (35. + 30. * s2) + s1)) * step(.2, s3);   // jede Fahne lebt eine halbe Minute
    if (st <= 0.) continue;
    float hoch = (1.4 + 3.6 * s2) * (.55 + .45 * uRauch);
    float xc = (ci + .2 + .6 * s1) * 4. + h * lean + .45 * sin(h * .9 - uT * .35 + s3 * 6.);
    float w = .4 + .32 * h;
    float n = fbm3(vec2((x - xc) * .55 + s1 * 9., (h - uT * .45) * .65 + s2 * 9.));
    r += exp(-pow((x - xc) / w, 2.)) * smoothstep(.28, .68, n) * (1. - smoothstep(hoch * .35, hoch, h)) * smoothstep(-.05, .3, h) * st;
  }
  return r;
}
/* Stammfunktion der Nebeldichte ueber der Hoehe: Rampe von 1 (unter a) auf 0 (ueber b) */
float nebelG(float h, float H, float T) {
  float a = H - T, b = H + T;
  if (h <= a) return h;
  if (h >= b) return H;
  return a + (b * (h - a) - (h * h - a * a) * .5) / (2. * T);
}
float bayer(ivec2 p) {
  int x = p.x & 3, y = p.y & 3;
  int b[16] = int[16](0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5);
  return (float(b[y * 4 + x]) + .5) / 16.;
}
void main() {
  ivec2 p = pix(); vec2 P = pano(p);
  vec3 c = dec(texelFetch(uC, tp(p), 0));
  G g = lies(uG0a, uG0b, p);
  float gz = (g.mat >= 1 && g.mat <= 6) ? 1e9 : g.z;              // Hintergrund (Berge, Uferwald) traegt Hilfswerte statt Tiefe
  float oberW = 1. - step(wlinie(P.x), P.y), nebM = 0.;
  if (uMist > .01 && oberW > 0.) {
    /* Nebeldecke: eine Schicht von uNebH Metern ueber See und Ufer. Jeder Blickstrahl misst, wie weit er in ihr
       laeuft: nahes Wasser bleibt klar, fernes verschwindet, der Fuss des Uferwalds auch; Wipfel und Berge ragen heraus */
    float dy = (P.y - YH0) / F0, dx = (P.x - CX0) / F0;
    float Zw = dy > 1e-5 ? EH / dy : 1e5;
    float ze = min(Zw, (g.mat >= 1 && g.mat <= 6) ? (g.mat <= 3 ? 1e5 : ZS) : g.z);
    vec2 drift = uWindD * uT * (.3 + uWind * 1.4) + vec2(uT * .06, uT * .02);
    float zs = min(ze, dy < -1e-4 ? max(40., (uNebH * 1.3 - EH) / -dy) : 1500.);   // nach oben: dort, wo der Strahl die Decke verlaesst
    float H = uNebH * (.6 + .8 * fbm3((vec2(dx * zs, zs) - drift) * vec2(.011, .018)));   // wellige Oberkante
    // Dichte faellt oben weich ab (1 unter H-T, 0 ueber H+T); der Weg im Nebel ist das Integral entlang des Strahls
    float T = .4 * H, he = max(EH - dy * ze, 0.);
    float weg = abs(dy) * ze > .02 ? (nebelG(EH, H, T) - nebelG(he, H, T)) / dy : clamp((H + T - EH) / (2. * T), 0., 1.) * ze;
    if (g.mat == 11 && dy > 1e-4) {                               // Spiegelbild: der Strahl laeuft nach dem Wasser noch einmal hinauf
      float L = max(ZS - Zw, 0.) + 300.;
      weg += .85 * nebelG(dy * L, H, T) / dy;
    }
    // Baenke und Luecken: Dichte gemittelt ueber vier Punkte des Wegs im Nebel (lange Wege mitteln sich glatt)
    float za = 0., zb = ze;
    if (dy > 1e-5) za = max(0., (EH - H - T) / dy);
    else if (dy < -1e-5) zb = min(ze, max(0., H + T - EH) / -dy);
    zb = min(max(zb, za), za + 1500.);
    float dich = 0.;
    for (int i = 0; i < 4 + uNull; i++) {
      vec2 Wq = vec2(dx, 1.) * mix(za, zb, (float(i) + .5) / 4.) - drift;
      float bank = smoothstep(.62 - .44 * uMist, .95 - .27 * uMist, fbm3(Wq * vec2(.0055, .01) + 4.7));
      dich += (.15 + .85 * bank) * (.7 + .6 * vn(Wq * vec2(.05, .09) + 1.3));
    }
    float m = 1. - exp(-weg * .0052 * (.35 + .65 * uMist) * dich * .25);
    vec3 mc = dunstFarbe(P) * 1.04 + uLc * (.08 + .12 * uMist);
    mc += uLc * .3 * uMist * exp(-abs(P.x - uSun.x) / 220.) * uSun.w;   // zur Sonne hin leuchtet der Nebel (Vorwaertsstreuung)
    nebM = clamp(m, 0., .94);
    c = mix(c, mc, nebM);
  }
  if (uRauch > .01 && oberW > 0.) {
    /* Seerauch: kalte Luft ueber warmem Wasser. Eine flache Dampfdecke direkt auf dem Wasser,
       darueber Schwaden auf festen Tiefenebenen, die aufsteigen und mit dem Wind ziehen */
    float dy = (P.y - YH0) / F0, dx = (P.x - CX0) / F0, Hs = 2.5 + 3.5 * uRauch;
    vec3 rc = mix(dunstFarbe(P) * 1.15, uAmbS * (1.3 - .7 * uDark) + uLc * (.3 + .45 * max(uL.y, 0.)), .5 - .15 * uDark);   // nachts nur matt
    vec2 drift = uWindD * uT * (.15 + uWind * .9);
    if (g.mat == 11 && dy > 1e-4) {
      float Zw = EH / dy; vec2 W = vec2(dx * Zw, Zw);
      float m = smoothstep(0., 6., uferAbst(W)) * (1. - smoothstep(-4., 0., eisKante(W)));
      float pa = smoothstep(.25, .65, fbm3((W - drift) * vec2(.03, .05) + 3.1));
      float tau = .07 / dy * uRauch * (.3 + .7 * pa) * m * (.8 + .4 * vn((W - drift) * vec2(.4, .15)));
      c = mix(c, rc * .9, min(.8, 1. - exp(-tau)));
    }
    for (int k = 0; k < 14 + uNull; k++) {
      float Z = 32. * pow(1.2, float(13 - k));                   // von hinten nach vorn
      float h = EH - dy * Z;
      if (h < 0. || h > Hs || Z > gz || Z > 600.) continue;
      vec2 W = vec2(dx * Z, Z);
      float m = smoothstep(0., 5., uferAbst(W)) * (1. - smoothstep(-4., 0., eisKante(W)));
      if (m <= 0.) continue;
      float fk = float(k) * 17.3;
      float pa = smoothstep(.2, .6, fbm3((W - drift) * vec2(.03, .05) + 3.1));
      float d = schwaden(W.x - drift.x, h, fk) * (.3 + .7 * pa);
      c = mix(c, rc * (.9 + .25 * h / Hs), clamp(d * 1.15 * uRauch * m, 0., .82));
    }
  }
  { // Lichtbahnen bei tiefer Sonne: wie viel Himmel sieht man auf dem Weg zur Sonne? Zwischen Staemmen und Kronen faechern Strahlen auf
    float tief = smoothstep(-90., 30., uSun.y) * uSun.w * (1. - uOver);
    if (tief > .01 && oberW > 0.) {
      vec2 sp = vec2((uSun.x - uU0) * uK, uSun.y * uK), p0 = vec2(p) + .5, dv = sp - p0;
      float dl = length(dv), sum = 0., ws = 0., jit = bayer(p);
      for (int i = 0; i < 20 + uNull; i++) {
        float f = (float(i) + jit) / 20.;
        ivec2 qi = ivec2(clamp(p0 + dv * f, vec2(0.), vec2(float(uW - 1), float(uHv - 1))));
        float w = 1. - f * .6;
        sum += (lies(uG0a, uG0b, qi).mat == 0 ? w : 0.); ws += w;
      }
      float vis = sum / ws, nah = exp(-dl / (230. * uK));
      c += uLc * vis * vis * nah * tief * (.16 + uMist * .7 + uHaze * .2) * .9;
    }
  }
  for (int i = 0; i < 16 + uNull; i++) {
    vec4 q = uGlut[i];
    if (q.w <= 0.) continue;
    vec2 d = (vec2(p) + .5 - q.xy);
    d.y *= uGlutF[i].w;
    float l = length(d), hof = uMist * smoothstep(1.5, 4., uNebH);   // Lichthof: Streuung an den Troepfchen um die Lampe
    c += uGlutF[i].rgb * (q.w * exp(-l / q.z) * (1. - .5 * nebM) + hof * sqrt(q.w) * (.2 * exp(-l / (q.z * 3.)) + .16 * exp(-l / (q.z * 9.))));
  }
  if (uRain > .02) {
    vec2 rp = vec2(float(p.x) + float(p.y) * .18, float(p.y));
    float col = floor(rp.x / 2.);
    float h = h21(vec2(col, 3.7));
    float y = fract((rp.y / float(uHv)) * (1.4 + h) - uT * (1.3 + h * .6) + h * 7.);
    float drop = step(.88 - uRain * .08, h21(vec2(col, floor(y * 9.) + mod(floor(uT * 2.), 499.)))) * smoothstep(0., .04, y) * smoothstep(.12, .04, y);
    c = mix(c, uAmbS * 1.2 + .03, drop * .25 * uRain * oberW);
    c = mix(c, uFog, uRain * .12);
  }
  if (uSnowF > .02 && oberW > 0.) {
    for (int l = 0; l < 3 + uNull; l++) {
      float fl = float(l);
      float sz = 2. + fl * 2.;
      vec2 q = vec2(p) / (sz * uK * .9);
      q.y -= uT * (1.2 + fl * .6) / sz * 2.;
      q.x += sin(q.y * .7 + fl) * .6 + uT * .2;
      vec2 ci = floor(q), cf = fract(q) - .5;
      float h = h21(ci + fl * 13.);
      float f = step(1. - uSnowF * .35, h) * smoothstep(.22 - fl * .04, .05, length(cf - (vec2(h21(ci + 2.), h21(ci + 5.)) - .5) * .5));
      c = mix(c, uAmbS * 1.3 + uLc * .3 + .02, f * .85);
    }
  }
  if (uFlaum > .01 && oberW > 0.) {   // Pappelflaum: Wollflocken treiben im Fruehsommer mit dem Wind, im Gegenlicht leuchten sie
    float dr = uWindD.x < 0. ? -1. : 1., gegen = exp(-abs(P.x - uSun.x) / 240.) * uSun.z;
    vec3 fc = uAmbS * 1.35 + uLc * (.3 + gegen * 1.5) + .02;
    for (int l = 0; l < 4 + uNull; l++) {
      float fl = float(l), sz = 11. + fl * 9.;                   // Zellen in Panoramapunkten: beide Monitore sehen dieselben Flocken
      vec2 q = P / sz;
      q.x -= dr * uT * (.5 + 1.3 * uWind) * (1. + fl * .6) / sz;
      q.y += sin(q.x * .8 + uT * .35 + fl * 2.) * .3 - uT * .05 / sz;
      vec2 ci = floor(q), cf = fract(q) - .5;
      float h = h21(ci + fl * 31. + 7.), sch = 1. - uFlaum * (.025 + fl * .012);
      if (h < sch) continue;
      vec2 o2 = (vec2(h21(ci + 3.), h21(ci + 9.)) - .5) * .55 + .1 * vec2(sin(uT * 1.3 + h * 40.), cos(uT * 1.1 + h * 23.));
      float r = length((cf - o2) * sz * uK), kern = .7 + fl * .45;
      float bo = .35 + .65 * smoothstep(.3, .65, vn(vec2(ci.x * .11 + dr * uT * .015, fl * 3. + ci.y * .05)));   // Boeen bringen Schwaden
      float f = (smoothstep(kern + .7, kern - .3, r) + .3 * smoothstep(kern * 2.6, kern, r)) * bo * smoothstep(sch, sch + .004, h);
      c = mix(c, fc * (.92 + .16 * sin(uT * 3. + h * 60.)), clamp(f, 0., 1.) * (.55 + fl * .15));
    }
  }
  c += uBlitz * vec3(.6, .65, .8);
  float lum = dot(c, vec3(.25, .6, .15));                       // Nachtsehen: Dunkles verliert Farbe, Lichter bleiben warm
  c = mix(c, lum * vec3(.6, .8, 1.35), uDark * .42 * (1. - smoothstep(.04, .3, lum)));
  c *= 1. - uDark * .22;
  c = c * (1. + c / 7.) / (1. + c * .62) * 1.08;
  c = pow(max(c, 0.), vec3(1. / 2.2));
  float lv = 47.;
  c = floor(c * lv + bayer(p)) / lv;
  o = vec4(c, 1.);
}`;
})();
