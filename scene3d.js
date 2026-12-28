/* ============================================================
 * scene3d.js — 日本全国釣り紀行 3D場面（Three.js r128）
 *
 * 提供API:
 *   buildScene3D(scene, spot, mode, THREE, opts) -> handle
 *   updateScene3D(t, phase, dragX)
 *
 * spot: {id,name,type,water,mtn,sky:[上,地平]}（game.js の SPOTS 形式）
 * mode: 'pier' | 'half' | 'full' | 'offshore' | 'stream'
 * opts: {
 *   gearRank: 0..9 の数値、または {rod:0..9, reel:0..9}（省略時 0）
 *   timeBand: '朝まずめ'|'昼'|'夕まずめ'|'夜' / 'dawn'|'day'|'dusk'|'night'（省略時 昼）
 *   weather : '晴れ'|'曇り'|'雨'|'霧' / 'sunny'|'cloudy'|'rain'|'fog'（省略時 晴れ）
 *   quality : 'high'|'mid'|'low'|'auto'（省略時 auto）
 * }
 * handle: { rod, water, rendererHints:{shadowMap, shadowMapSize} }
 *
 * 統合メモ（親向け）:
 * - index.html で three CDN の後、game.js の前に読み込む。
 * - buildScene() の中身を次に置き換える想定:
 *     const h = buildScene3D(scene, curSpot, mode, THREE, {
 *       gearRank: gear(S.equip[curSpot.type==='stream'?'flyrod':'rod']).rank,
 *       timeBand: timeBand(), weather: weather, quality: S.quality });
 *     rodMesh = h.rod;
 *     renderer.shadowMap.enabled = h.rendererHints.shadowMap;
 *     renderer.shadowMap.type = THREE.PCFSoftShadowMap;
 * - ループ内の旧2行（water.material.color.offsetHSL / rodMesh.rotation.z）は
 *   削除して updateScene3D(t, phase, dragX) を毎フレーム呼ぶ。
 *   （互換のため water.material.color ダミーは付けてあるので旧行が残っても落ちない。
 *     ただし rodMesh.rotation.z の旧行が残ると竿の姿勢が上書きされるので消すこと）
 * - カメラ前提: position (0,2,8) / lookAt(0,1,-30) / fov 60 / far 500 以上。
 *   buildScene3D は scene の子を全て消してから構築し、background/fog/ライトも設定する。
 * - 沖合便（mode==='offshore'）と大間は陸・港なし（海・水平線・空・船のみ）。
 * ============================================================ */
(function (global) {
'use strict';
var T = null;            // THREE 本体（buildScene3D で受け取る）
var ST = null;           // 現在の場面状態（updateScene3D が使う）

/* ---------- 小物 ---------- */
function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
function lerp(a, b, t) { return a + (b - a) * t; }
function sstep(a, b, x) { var t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }
function hashStr(s) { var h = 2166136261; for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
function mulberry32(seed) {
  var a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    var t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
/* 滑らかな値ノイズ（決定的） */
function vnoise1(x, seed) {
  var i = Math.floor(x), f = x - i, u = f * f * (3 - 2 * f);
  function h(n) { var s = Math.sin(n * 127.1 + seed * 311.7) * 43758.5453; return s - Math.floor(s); }
  return lerp(h(i), h(i + 1), u);
}
function fbm1(x, seed) {
  return vnoise1(x, seed) * 0.55 + vnoise1(x * 2.13, seed + 7) * 0.28 + vnoise1(x * 4.41, seed + 13) * 0.17;
}
function C(v) { return new T.Color(v); }
function mixC(a, b, t) { return a.clone().lerp(b, t); }
function greyed(c, amt) { var g = (c.r + c.g + c.b) / 3; return mixC(c, new T.Color(g, g, g), amt); }

/* ---------- 引数の正規化 ---------- */
function normTime(v) {
  if (v === '朝まずめ' || v === '朝' || v === 'dawn' || v === 'morning') return 'dawn';
  if (v === '夕まずめ' || v === '夕' || v === 'dusk' || v === 'evening') return 'dusk';
  if (v === '夜' || v === 'night') return 'night';
  return 'day';
}
function normWeather(v) {
  if (v === '曇り' || v === 'cloudy' || v === 'cloud') return 'cloudy';
  if (v === '雨' || v === 'rain' || v === 'rainy') return 'rain';
  if (v === '霧' || v === 'fog' || v === 'foggy' || v === 'mist') return 'fog';
  return 'sunny';
}
function normQuality(v) {
  if (v === 'high' || v === 'mid' || v === 'low') return v;
  var cores = (typeof navigator !== 'undefined' && navigator.hardwareConcurrency) || 4;
  var mobile = typeof navigator !== 'undefined' && /iPhone|Android/i.test(navigator.userAgent || '');
  return (!mobile && cores >= 8) ? 'high' : 'mid';
}
var QCONF = {
  high: { waterSeg: 128, ridgeX: 140, ridgeZ: 28, treeMul: 1.0, clouds: 9, birds: 7, shadow: 1024, refl: 1.0, detail: 1.0, rain: 900 },
  mid:  { waterSeg: 80,  ridgeX: 92,  ridgeZ: 20, treeMul: 0.62, clouds: 6, birds: 5, shadow: 512,  refl: 0.7, detail: 0.7, rain: 500 },
  low:  { waterSeg: 40,  ridgeX: 56,  ridgeZ: 12, treeMul: 0.34, clouds: 4, birds: 3, shadow: 0,    refl: 0.35, detail: 0.35, rain: 240 }
};

/* ---------- 時間帯×天気のパレット ---------- */
function makePalette(spot, tb, wx) {
  var skyTop = C(spot.sky && spot.sky[0] ? spot.sky[0] : '#7db8e8');
  var skyHor = C(spot.sky && spot.sky[1] ? spot.sky[1] : '#dff3ff');
  var water = C(spot.water != null ? spot.water : 0x17607f);
  var mtn = C(spot.mtn != null ? spot.mtn : 0x40684e);
  var p = {
    zenith: skyTop, horizon: skyHor, fog: skyHor.clone(),
    sun: C(0xfff2cc), sunI: 1.15, hemiI: 1.0, night: 0,
    sunDir: new T.Vector3(0.35, 0.85, -0.4).normalize(),
    fogNear: 70, fogFar: 320, cloud: C(0xffffff), cloudOp: 0.78
  };
  if (tb === 'dawn') {
    p.zenith = mixC(skyTop, C(0x5f8fd0), 0.45); p.horizon = C(0xffd9a8); p.fog = C(0xf0d9ba);
    p.sun = C(0xffb36b); p.sunI = 1.05; p.hemiI = 0.85;
    p.sunDir = new T.Vector3(-0.45, 0.20, -0.87).normalize(); p.cloud = C(0xffe4cf);
  } else if (tb === 'dusk') {
    p.zenith = mixC(skyTop, C(0x3d4f8f), 0.62); p.horizon = C(0xff9e64); p.fog = C(0xe6b28c);
    p.sun = C(0xff8a4a); p.sunI = 0.95; p.hemiI = 0.72;
    p.sunDir = new T.Vector3(0.48, 0.16, -0.86).normalize(); p.cloud = C(0xffc9a8);
  } else if (tb === 'night') {
    p.zenith = C(0x0a1a36); p.horizon = C(0x274b73); p.fog = C(0x16324f);
    p.sun = C(0xbcd4ff); p.sunI = 0.38; p.hemiI = 0.42; p.night = 1;
    p.sunDir = new T.Vector3(-0.38, 0.55, -0.74).normalize();
    p.fogNear = 50; p.fogFar = 260; p.cloud = C(0x5a6d85); p.cloudOp = 0.4;
  }
  if (wx === 'cloudy') {
    p.zenith = greyed(p.zenith, 0.5); p.horizon = greyed(p.horizon, 0.45); p.fog = greyed(p.fog, 0.4);
    p.sunI *= 0.55; p.hemiI *= 0.92; p.fogNear = 55; p.fogFar = 240;
    p.cloud = greyed(p.cloud, 0.35).multiplyScalar(0.92); p.cloudOp = 0.94;
  } else if (wx === 'rain') {
    p.zenith = greyed(p.zenith, 0.65).multiplyScalar(0.82); p.horizon = greyed(p.horizon, 0.6).multiplyScalar(0.9);
    p.fog = greyed(p.fog, 0.55); p.sunI *= 0.32; p.hemiI *= 0.85; p.fogNear = 38; p.fogFar = 175;
    p.cloud = C(0x8b98a5); p.cloudOp = 0.96;
  } else if (wx === 'fog') {
    p.fog = mixC(p.horizon, C(0xe8eef2), 0.55); p.horizon = p.fog.clone(); p.zenith = mixC(p.zenith, p.fog, 0.6);
    p.sunI *= 0.4; p.fogNear = 14; p.fogFar = 95; p.cloudOp = 0.5;
  }
  /* 水・山の色も時間帯に寄せる */
  var dim = tb === 'night' ? 0.42 : (tb === 'dusk' ? 0.78 : (tb === 'dawn' ? 0.88 : 1));
  if (wx === 'rain') dim *= 0.85;
  p.waterDeep = water.clone().multiplyScalar(dim);
  p.waterShallow = mixC(water, C(0x7fd4c8), 0.55).multiplyScalar(Math.min(1, dim + 0.1));
  p.skyRefl = mixC(p.horizon, p.zenith, 0.35);
  p.mtn = mtn.clone().multiplyScalar(dim);
  p.mtnRefl = mtn.clone().multiplyScalar(dim * 0.72);
  p.ground = water.clone().multiplyScalar(0.5 * dim);
  return p;
}

/* ---------- シェーダー ---------- */
var SKY_VERT = [
  'varying vec3 vDir;',
  'void main(){ vDir = position; vec4 mv = modelViewMatrix * vec4(position,1.0);',
  ' gl_Position = projectionMatrix * mv; }'
].join('\n');
var SKY_FRAG = [
  'varying vec3 vDir;',
  'uniform vec3 uZenith; uniform vec3 uHorizon; uniform vec3 uSunColor;',
  'uniform vec3 uSunDir; uniform float uSunI; uniform float uNight; uniform float uTime;',
  'float hash(vec3 p){ return fract(sin(dot(p, vec3(127.1,311.7,74.7))) * 43758.5453); }',
  'void main(){',
  ' vec3 d = normalize(vDir);',
  ' float h = d.y;',
  ' vec3 col = mix(uHorizon, uZenith, pow(smoothstep(-0.02, 0.55, h), 0.75));',
  ' col = mix(col, uHorizon * 0.92, smoothstep(0.0, -0.25, h));',
  ' float sd = max(dot(d, uSunDir), 0.0);',
  ' col += uSunColor * (pow(sd, 350.0) * 1.6 + pow(sd, 24.0) * 0.32 + pow(sd, 4.0) * 0.10) * uSunI;',
  ' if (uNight > 0.01) {',
  '   vec3 cell = floor(d * 220.0);',
  '   float s = step(0.997, hash(cell));',
  '   float tw = 0.6 + 0.4 * sin(uTime * 2.0 + hash(cell + 1.0) * 40.0);',
  '   col += vec3(0.9, 0.95, 1.0) * s * tw * uNight * smoothstep(0.05, 0.35, h);',
  ' }',
  ' gl_FragColor = vec4(col, 1.0);',
  '}'
].join('\n');

var WATER_VERT = [
  'uniform float uTime; uniform float uWaveAmp; uniform float uFlow;',
  'varying vec3 vWorld; varying vec3 vNormal;',
  'float waveH(vec2 p, float t){',
  ' float h = sin(p.x * 0.16 + t * 1.1) * 0.45;',
  ' h += sin(p.y * 0.21 - t * 1.35 + p.x * 0.05) * 0.35;',
  ' h += sin((p.x + p.y) * 0.07 + t * 0.6) * 0.55;',
  ' h += sin(p.y * 0.55 - t * (1.8 + uFlow * 2.2)) * 0.12;',
  ' return h * uWaveAmp;',
  '}',
  'void main(){',
  ' vec4 wp = modelMatrix * vec4(position, 1.0);',
  ' float e = 2.2;',
  ' float h  = waveH(wp.xz, uTime);',
  ' float hx = waveH(wp.xz + vec2(e, 0.0), uTime);',
  ' float hz = waveH(wp.xz + vec2(0.0, e), uTime);',
  ' wp.y += h;',
  ' vNormal = normalize(vec3(-(hx - h) / e, 1.0, -(hz - h) / e));',
  ' vWorld = wp.xyz;',
  ' gl_Position = projectionMatrix * viewMatrix * wp;',
  '}'
].join('\n');
var WATER_FRAG = [
  'uniform float uTime; uniform vec3 uDeep; uniform vec3 uShallow;',
  'uniform vec3 uSkyRefl; uniform vec3 uMtnRefl; uniform vec3 uSunColor; uniform vec3 uSunDir;',
  'uniform float uRefl; uniform float uDetail; uniform float uFoamZ; uniform float uFoamAmt;',
  'uniform float uShallowAmt; uniform float uWhitecap; uniform float uFlow;',
  'uniform vec3 uFogColor; uniform float uFogNear; uniform float uFogFar;',
  'varying vec3 vWorld; varying vec3 vNormal;',
  'float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }',
  'float noise(vec2 p){ vec2 i = floor(p); vec2 f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f);',
  ' return mix(mix(hash(i), hash(i + vec2(1,0)), u.x), mix(hash(i + vec2(0,1)), hash(i + vec2(1,1)), u.x), u.y); }',
  'float fbm(vec2 p){ float v = 0.0; float a = 0.55;',
  ' for (int i = 0; i < 4; i++) { v += a * noise(p); p = p * 2.03 + vec2(17.3, 9.1); a *= 0.5; } return v; }',
  'void main(){',
  ' vec2 p = vWorld.xz;',
  ' float t = uTime;',
  ' /* 細波で法線を揺らす（画質で強さ調整） */',
  ' float n1 = fbm(p * 0.55 + vec2(t * 0.22, t * (0.30 + uFlow * 0.9)));',
  ' float n2 = fbm(p * 1.35 - vec2(t * 0.35, t * (0.18 + uFlow * 1.4)));',
  ' vec3 N = normalize(vNormal + vec3(n1 - 0.5, 0.0, n2 - 0.5) * (0.22 + 0.30 * uDetail));',
  ' vec3 V = normalize(cameraPosition - vWorld);',
  ' float fres = 0.06 + 0.82 * pow(1.0 - max(dot(V, N), 0.0), 3.0);',
  ' /* 映り込み: 反射方向が水平に近いほど山、見上げるほど空。山影は縦に伸びた筋 */',
  ' vec3 R = reflect(-V, N);',
  ' float streak = fbm(vec2(p.x * 0.10, p.y * 0.012));',
  ' vec3 mtnR = uMtnRefl * (0.75 + 0.55 * streak);',
  ' vec3 refl = mix(mtnR, uSkyRefl, smoothstep(0.015, 0.38, R.y));',
  ' /* 浅瀬（サンゴ礁・岸際） */',
  ' float shallowPatch = uShallowAmt * smoothstep(0.42, 0.78, fbm(p * 0.028 + 4.7));',
  ' float shoreLight = smoothstep(uFoamZ - 30.0, uFoamZ, vWorld.z) * 0.30 * step(0.01, uFoamAmt);',
  ' vec3 base = mix(uDeep, uShallow, clamp(shallowPatch + shoreLight, 0.0, 1.0));',
  ' vec3 col = mix(base, refl, clamp(fres * uRefl + 0.10, 0.0, 1.0));',
  ' /* 太陽のきらめき */',
  ' float spec = pow(max(dot(R, uSunDir), 0.0), 260.0);',
  ' float broad = pow(max(dot(R, uSunDir), 0.0), 36.0);',
  ' float sparkle = smoothstep(0.90 - 0.10 * uDetail, 0.995, noise(p * 2.6 + vec2(t * 0.9, t * 1.7)));',
  ' col += uSunColor * (spec * 1.5 + broad * sparkle * 0.9) * (0.25 + 0.75 * uRefl);',
  ' /* 岸際の泡 */',
  ' float foamBand = smoothstep(7.0, 0.0, abs(vWorld.z - uFoamZ));',
  ' float foamTex = smoothstep(0.45, 0.85, fbm(vec2(p.x * 0.5, p.y * 0.9 - t * 0.8))',
  '   + 0.25 * sin(vWorld.z * 1.5 - t * 1.7 + n1 * 4.0));',
  ' col = mix(col, vec3(0.96, 0.99, 1.0), foamBand * foamTex * uFoamAmt * 0.75);',
  ' /* 渓流の白波・沖の白波 */',
  ' float riffle = uFlow * smoothstep(0.60, 0.85, fbm(vec2(p.x * 0.6, p.y * 0.17 - t * (0.9 + uFlow))));',
  ' float cap = uWhitecap * smoothstep(0.74, 0.94, fbm(p * 0.05 + vec2(t * 0.06, t * 0.045)));',
  ' col = mix(col, vec3(0.95, 0.98, 1.0), clamp(riffle * 0.55 + cap * 0.6, 0.0, 0.85));',
  ' /* 霧 */',
  ' float dist = length(cameraPosition - vWorld);',
  ' col = mix(col, uFogColor, smoothstep(uFogNear, uFogFar, dist));',
  ' gl_FragColor = vec4(col, 1.0);',
  '}'
].join('\n');

/* ---------- Canvasテクスチャ（無ければ null で単色に落とす） ---------- */
function canvasTex(w, h, draw) {
  if (typeof document === 'undefined' || !document.createElement) return null;
  try {
    var cv = document.createElement('canvas'); cv.width = w; cv.height = h;
    draw(cv.getContext('2d'), w, h);
    var tex = new T.CanvasTexture(cv);
    tex.wrapS = tex.wrapT = T.RepeatWrapping;
    return tex;
  } catch (e) { return null; }
}
function buildingTex(litRatio, rng) {
  return canvasTex(64, 128, function (x, w, h) {
    x.fillStyle = '#e6ecf1'; x.fillRect(0, 0, w, h);
    for (var r = 0; r < 14; r++) for (var c = 0; c < 5; c++) {
      x.fillStyle = rng() < litRatio ? '#ffd98a' : (rng() < 0.5 ? '#5a7186' : '#42586c');
      x.fillRect(5 + c * 12, 6 + r * 9, 7, 5);
    }
  });
}
function deckTex() {
  return canvasTex(128, 128, function (x, w, h) {
    x.fillStyle = '#e9edee'; x.fillRect(0, 0, w, h);
    x.fillStyle = 'rgba(120,135,145,0.55)';
    for (var i = 0; i < w; i += 8) for (var j = 0; j < h; j += 8) x.fillRect(i + 2, j + 2, 3, 3);
  });
}
function fallsTex() {
  return canvasTex(64, 128, function (x, w, h) {
    x.clearRect(0, 0, w, h);
    for (var i = 0; i < 46; i++) {
      x.fillStyle = 'rgba(240,250,255,' + (0.25 + Math.random() * 0.6) + ')';
      x.fillRect(Math.random() * w, 0, 1 + Math.random() * 2.4, h);
    }
  });
}
function mistTex() {
  return canvasTex(128, 32, function (x, w, h) {
    var g = x.createRadialGradient(w / 2, h / 2, 2, w / 2, h / 2, w / 2);
    g.addColorStop(0, 'rgba(255,255,255,0.85)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = g; x.save(); x.scale(1, h / w); x.fillRect(0, 0, w, w); x.restore();
  });
}

/* ---------- マテリアル/メッシュ小物 ---------- */
function lam(color, opts) {
  var o = { color: color }; if (opts) for (var k in opts) o[k] = opts[k];
  return new T.MeshLambertMaterial(o);
}
function pho(color, opts) {
  var o = { color: color, shininess: 60 }; if (opts) for (var k in opts) o[k] = opts[k];
  return new T.MeshPhongMaterial(o);
}
function box(w, h, d, mat, x, y, z) {
  var m = new T.Mesh(new T.BoxGeometry(w, h, d), mat);
  m.position.set(x || 0, y || 0, z || 0); return m;
}
function cyl(rt, rb, h, mat, x, y, z, seg) {
  var m = new T.Mesh(new T.CylinderGeometry(rt, rb, h, seg || 10), mat);
  m.position.set(x || 0, y || 0, z || 0); return m;
}
function tubeBetween(a, b, r, mat) {
  var dir = new T.Vector3().subVectors(b, a);
  var len = dir.length();
  var m = new T.Mesh(new T.CylinderGeometry(r, r, len, 8), mat);
  m.position.copy(a).addScaledVector(dir, 0.5);
  m.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), dir.normalize());
  return m;
}

/* ---------- 地形: うねる尾根（円錐を使わない） ---------- */
/* heightFn(x, u): u=0 が水際、u=1 が奥。頂点カラーで森→岩→雪 */
function makeRidge(o) {
  var segX = o.segX, segZ = o.segZ, W = o.width, D = o.depth;
  var pos = [], col = [], idx = [];
  var low = o.low, high = o.high, rock = o.rock || C(0x6d7278), snow = C(0xf4f8fb);
  var snowLine = o.snowLine != null ? o.snowLine : 1e9;
  for (var j = 0; j <= segZ; j++) {
    var u = j / segZ;
    for (var i = 0; i <= segX; i++) {
      var x = -W / 2 + (i / segX) * W;
      var h = o.heightFn(x, u);
      pos.push(x, h - 0.6, -u * D);
      var hx = o.heightFn(x + 3, u), hz = o.heightFn(x, Math.min(1, u + 0.04));
      var slope = Math.abs(hx - h) / 3 + Math.abs(hz - h) / (0.04 * D);
      var c = mixC(low, high, clamp(h / (o.maxH || 30), 0, 1));
      c = mixC(c, rock, sstep(0.55, 1.25, slope) * (o.rockAmt != null ? o.rockAmt : 0.7));
      c = mixC(c, snow, sstep(snowLine, snowLine + 7, h + (fbm1(x * 0.08, o.seed || 1) - 0.5) * 6));
      var shade = 0.92 + fbm1(x * 0.11 + u * 5, (o.seed || 1) + 31) * 0.16;
      col.push(c.r * shade, c.g * shade, c.b * shade);
    }
  }
  for (var jj = 0; jj < segZ; jj++) for (var ii = 0; ii < segX; ii++) {
    var a = jj * (segX + 1) + ii, b = a + 1, c2 = a + segX + 1, d = c2 + 1;
    idx.push(a, c2, b, b, c2, d);
  }
  var g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new T.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  var mesh = new T.Mesh(g, new T.MeshLambertMaterial({ vertexColors: true }));
  mesh.receiveShadow = true;
  return mesh;
}
/* なだらかな山並み */
function gentleFn(H, seed, freq) {
  return function (x, u) {
    var peak = H * (0.42 + 0.58 * Math.pow(fbm1(x * freq + seed * 10, seed), 1.25));
    var prof = Math.pow(Math.sin(Math.min(1, u * 1.12) * Math.PI / 2), 1.35);
    if (u > 0.82) prof *= 1 - (u - 0.82) * 1.1;
    return peak * prof + fbm1(x * 0.06, seed + 3) * 1.4 * u;
  };
}
/* カルデラの外輪山（稜線がそろい、内側が急） */
function calderaFn(H, seed) {
  return function (x, u) {
    var peak = H * (0.78 + 0.30 * fbm1(x * 0.012 + seed * 10, seed));
    var prof = u < 0.55 ? Math.pow(Math.sin(u / 0.55 * Math.PI / 2), 0.85) : 1 - (u - 0.55) * 0.85;
    return peak * prof + fbm1(x * 0.07, seed + 5) * 1.1 * u;
  };
}
/* 岩峰（穂高風） */
function jaggedFn(H, seed) {
  return function (x, u) {
    var r = 1 - Math.abs(2 * fbm1(x * 0.02 + seed * 10, seed) - 1);
    var peak = H * (0.38 + 0.72 * Math.pow(r, 1.4));
    var prof = Math.pow(Math.min(1, u * 1.25), 0.75);
    if (u > 0.85) prof *= 1 - (u - 0.85) * 1.4;
    return peak * prof + (fbm1(x * 0.14, seed + 9) - 0.5) * 4.5 * u;
  };
}
/* 丸い島の丘＋砂浜リング */
function makeIsland(r, h, x, z, pal, o) {
  o = o || {};
  var g = new T.Group();
  var dome = new T.Mesh(new T.SphereGeometry(r, 28, 14), lam(o.color || pal.mtn));
  dome.scale.y = h / r; dome.position.y = -0.7;
  g.add(dome);
  if (o.sand !== false) {
    var ring = new T.Mesh(new T.RingGeometry(r * 0.90, r * 1.22, 36),
      lam(o.sandColor || C(0xe4d6ae)));
    ring.rotation.x = -Math.PI / 2; ring.position.y = 0.07;
    g.add(ring);
  }
  g.position.set(x, 0, z);
  return g;
}

/* ---------- 木・岩の配置収集（後で InstancedMesh 化） ---------- */
function scatterTreesOnRidge(list, o) {
  /* o: {frontZ, depth, width, heightFn, count, rng, uMin,uMax, scale, type} */
  for (var i = 0; i < o.count; i++) {
    var x = (o.rng() - 0.5) * o.width;
    var u = lerp(o.uMin != null ? o.uMin : 0.04, o.uMax != null ? o.uMax : 0.55, Math.pow(o.rng(), 1.4));
    var y = o.heightFn(x, u) - 0.9;
    if (y < -0.2) continue;
    list.push({ x: x + (o.offX || 0), y: y, z: o.frontZ - u * o.depth,
      s: (o.scale || 1) * (0.75 + o.rng() * 0.7), r: o.rng() * Math.PI * 2, t: o.rng() });
  }
}
function scatterTreesOnDome(list, cx, cz, r, h, count, rng, scale) {
  for (var i = 0; i < count; i++) {
    var a = rng() * Math.PI * 2, d = Math.sqrt(rng()) * r * 0.82;
    var y = h * Math.sqrt(Math.max(0, 1 - (d / r) * (d / r))) - 0.9;
    list.push({ x: cx + Math.cos(a) * d, y: y, z: cz + Math.sin(a) * d,
      s: (scale || 1) * (0.7 + rng() * 0.7), r: rng() * Math.PI * 2, t: rng() });
  }
}
function buildTrees(list, kind, pal, shadow) {
  if (!list.length) return null;
  var g = new T.Group();
  var n = list.length;
  var trunkG = new T.CylinderGeometry(0.09, 0.15, 1.2, 6); trunkG.translate(0, 0.6, 0);
  var trunks = new T.InstancedMesh(trunkG, lam(C(0x5a4230)), n);
  var leafMat = lam(C(0xffffff));
  var parts = [];
  if (kind === 'conifer') {
    var c1 = new T.ConeGeometry(1.15, 2.9, 8); c1.translate(0, 2.5, 0);
    var c2 = new T.ConeGeometry(0.78, 2.1, 8); c2.translate(0, 3.9, 0);
    parts = [new T.InstancedMesh(c1, leafMat, n), new T.InstancedMesh(c2, leafMat, n)];
  } else {
    var b1 = new T.SphereGeometry(1.35, 10, 8); b1.scale(1, 0.82, 1); b1.translate(0, 2.5, 0);
    var b2 = new T.SphereGeometry(0.9, 9, 7); b2.translate(0.7, 3.1, 0.2);
    parts = [new T.InstancedMesh(b1, leafMat, n), new T.InstancedMesh(b2, leafMat, n)];
  }
  var m = new T.Matrix4(), q = new T.Quaternion(), e = new T.Euler(),
      v = new T.Vector3(), sc = new T.Vector3();
  var base = kind === 'conifer' ? mixC(pal.mtn, C(0x1f4d33), 0.55) : mixC(pal.mtn, C(0x3f7a3a), 0.5);
  for (var i = 0; i < n; i++) {
    var p = list[i];
    e.set(0, p.r, 0); q.setFromEuler(e);
    v.set(p.x, p.y, p.z); sc.set(p.s, p.s * (0.9 + p.t * 0.35), p.s);
    m.compose(v, q, sc);
    trunks.setMatrixAt(i, m);
    var col = mixC(base, C(0x7fae4e), p.t * 0.45).multiplyScalar(0.85 + p.t * 0.3);
    parts.forEach(function (im) { im.setMatrixAt(i, m); im.setColorAt(i, col); });
  }
  trunks.instanceMatrix.needsUpdate = true;
  g.add(trunks);
  parts.forEach(function (im) {
    im.instanceMatrix.needsUpdate = true;
    if (im.instanceColor) im.instanceColor.needsUpdate = true;
    im.castShadow = !!shadow;
    g.add(im);
  });
  return g;
}
function buildRocks(list, pal, shadow) {
  if (!list.length) return null;
  var g = new T.Group();
  var geo = new T.IcosahedronGeometry(1, 0);
  var rocks = new T.InstancedMesh(geo, pho(C(0xffffff), { flatShading: true, shininess: 8 }), list.length);
  var mossList = list.filter(function (p) { return p.moss; });
  var m = new T.Matrix4(), q = new T.Quaternion(), e = new T.Euler(),
      v = new T.Vector3(), sc = new T.Vector3();
  list.forEach(function (p, i) {
    e.set(p.r, p.r * 1.7, p.r * 0.6); q.setFromEuler(e);
    v.set(p.x, p.y, p.z); sc.set(p.sx, p.sy, p.sz);
    m.compose(v, q, sc);
    rocks.setMatrixAt(i, m);
    rocks.setColorAt(i, mixC(C(0x767c82), C(0x9aa0a2), p.t).multiplyScalar(0.8 + p.t * 0.35));
  });
  rocks.instanceMatrix.needsUpdate = true;
  if (rocks.instanceColor) rocks.instanceColor.needsUpdate = true;
  rocks.castShadow = !!shadow;
  g.add(rocks);
  if (mossList.length) {
    var mg = new T.SphereGeometry(1, 9, 6); mg.scale(1, 0.32, 1);
    var moss = new T.InstancedMesh(mg, lam(C(0xffffff)), mossList.length);
    mossList.forEach(function (p, i) {
      e.set(0, p.r * 2, 0); q.setFromEuler(e);
      v.set(p.x, p.y + p.sy * 0.72, p.z); sc.set(p.sx * 0.78, p.sy * 0.8, p.sz * 0.78);
      m.compose(v, q, sc);
      moss.setMatrixAt(i, m);
      moss.setColorAt(i, mixC(C(0x3e7a34), C(0x74a843), p.t));
    });
    moss.instanceMatrix.needsUpdate = true;
    if (moss.instanceColor) moss.instanceColor.needsUpdate = true;
    g.add(moss);
  }
  return g;
}
function scatterRocks(list, o) {
  for (var i = 0; i < o.count; i++) {
    var s = lerp(o.sMin || 0.5, o.sMax || 2, Math.pow(o.rng(), 1.6));
    list.push({
      x: lerp(o.x0, o.x1, o.rng()), y: (o.y != null ? o.y : -0.25) + (o.rng() - 0.5) * (o.yVar || 0.3),
      z: lerp(o.z0, o.z1, o.rng()),
      sx: s * (0.8 + o.rng() * 0.7), sy: s * (0.55 + o.rng() * 0.6), sz: s * (0.8 + o.rng() * 0.7),
      r: o.rng() * Math.PI * 2, t: o.rng(), moss: !!o.moss && o.rng() < 0.8
    });
  }
}

/* ---------- 建物・橋・鳥居・ヤシ・滝 ---------- */
function buildCity(o) {
  /* o: {rng, count, xRanges:[[a,b]..], z0,z1, hMin,hMax, tex, warm} */
  var geo = new T.BoxGeometry(1, 1, 1); geo.translate(0, 0.5, 0);
  var mat = o.tex ? lam(C(0xffffff), { map: o.tex }) : lam(C(0xffffff));
  var im = new T.InstancedMesh(geo, mat, o.count);
  var m = new T.Matrix4(), q = new T.Quaternion(), v = new T.Vector3(), sc = new T.Vector3();
  var palette = o.warm
    ? [0xd8c9b0, 0xc4b49a, 0xe2d8c8, 0xb8a888, 0xcfd4d8]
    : [0x9fb4c4, 0x7e97ac, 0xb9c8d4, 0x6d8698, 0xc9d4dc, 0x8fa5b5];
  for (var i = 0; i < o.count; i++) {
    var range = o.xRanges[Math.floor(o.rng() * o.xRanges.length)];
    var x = lerp(range[0], range[1], o.rng());
    var z = lerp(o.z0, o.z1, Math.pow(o.rng(), 0.8));
    var hgt = lerp(o.hMin, o.hMax, Math.pow(o.rng(), 1.7));
    v.set(x, -0.5, z);
    sc.set(6 + o.rng() * 9, hgt, 6 + o.rng() * 8);
    m.compose(v, q, sc);
    im.setMatrixAt(i, m);
    im.setColorAt(i, C(palette[Math.floor(o.rng() * palette.length)]));
  }
  im.instanceMatrix.needsUpdate = true;
  if (im.instanceColor) im.instanceColor.needsUpdate = true;
  return im;
}
function buildTown(o) {
  /* 低い家並み: 箱＋四角錐屋根 */
  var g = new T.Group();
  var bodyG = new T.BoxGeometry(1, 1, 1); bodyG.translate(0, 0.5, 0);
  var roofG = new T.ConeGeometry(0.78, 0.5, 4); roofG.rotateY(Math.PI / 4); roofG.translate(0, 1.22, 0);
  var bodies = new T.InstancedMesh(bodyG, lam(C(0xffffff)), o.count);
  var roofs = new T.InstancedMesh(roofG, lam(C(0xffffff)), o.count);
  var m = new T.Matrix4(), q = new T.Quaternion(), e = new T.Euler(),
      v = new T.Vector3(), sc = new T.Vector3();
  var wall = [0xe8e0d0, 0xdccbb2, 0xf0e8da, 0xd8c8b8, 0xcbbfa8];
  var roofC = [0x5a4a42, 0x6d5548, 0x4a5058, 0x7a4a3a];
  for (var i = 0; i < o.count; i++) {
    var x = lerp(o.x0, o.x1, o.rng()), z = lerp(o.z0, o.z1, o.rng());
    var w = 4.5 + o.rng() * 3.5, hgt = 2.6 + o.rng() * 2.2, d = 4 + o.rng() * 3;
    e.set(0, (o.rng() - 0.5) * 0.35, 0); q.setFromEuler(e);
    v.set(x, 0, z); sc.set(w, hgt, d);
    m.compose(v, q, sc);
    bodies.setMatrixAt(i, m);
    bodies.setColorAt(i, C(wall[Math.floor(o.rng() * wall.length)]));
    sc.set(w * 1.06, hgt, d * 1.06);
    m.compose(v, q, sc);
    roofs.setMatrixAt(i, m);
    roofs.setColorAt(i, C(roofC[Math.floor(o.rng() * roofC.length)]));
  }
  [bodies, roofs].forEach(function (im) {
    im.instanceMatrix.needsUpdate = true;
    if (im.instanceColor) im.instanceColor.needsUpdate = true;
    g.add(im);
  });
  return g;
}
function buildBridge(o) {
  /* 吊り橋/斜張橋風: o:{span, deckY, z, towerH, color} */
  var g = new T.Group();
  var mat = pho(o.color || 0xe8ecee, { shininess: 40 });
  var deck = box(o.span, 0.9, 3.4, mat, 0, o.deckY, o.z);
  g.add(deck);
  var tx = o.span * 0.31;
  [-tx, tx].forEach(function (x) {
    [-1.9, 1.9].forEach(function (dz) {
      g.add(box(1.1, o.towerH, 1.1, mat, x, o.towerH / 2 - 1, o.z + dz));
    });
    g.add(box(1.0, 1.0, 5.2, mat, x, o.towerH - 2.5, o.z));
    g.add(box(1.0, 0.9, 5.2, mat, x, o.deckY + 2.2, o.z));
  });
  /* メインケーブル（放物線）＋ハンガー */
  var pts = [], hangers = [];
  function cableY(x) {
    var ax = Math.abs(x);
    if (ax <= tx) { var u = x / tx; return lerp(o.deckY + 2.4, o.towerH - 1.6, u * u); }
    var u2 = (ax - tx) / (o.span / 2 - tx);
    return lerp(o.towerH - 1.6, o.deckY + 0.6, Math.pow(u2, 1.4));
  }
  [-2.0, 2.0].forEach(function (dz) {
    var prev = null;
    for (var i = 0; i <= 60; i++) {
      var x = -o.span / 2 + (i / 60) * o.span;
      var p = new T.Vector3(x, cableY(x), o.z + dz);
      if (prev) pts.push(prev, p);
      prev = p;
      if (i % 3 === 0 && Math.abs(x) < tx) {
        hangers.push(new T.Vector3(x, cableY(x), o.z + dz), new T.Vector3(x, o.deckY + 0.4, o.z + dz));
      }
    }
  });
  var cableMat = new T.LineBasicMaterial({ color: o.color || 0xe8ecee, transparent: true, opacity: 0.9 });
  var cg = new T.BufferGeometry().setFromPoints(pts);
  g.add(new T.LineSegments(cg, cableMat));
  var hg = new T.BufferGeometry().setFromPoints(hangers);
  g.add(new T.LineSegments(hg, cableMat));
  return g;
}
function buildTorii(scale) {
  var g = new T.Group();
  var red = pho(0xc73e1d, { shininess: 35 });
  var dark = pho(0x8a2a14, { shininess: 25 });
  [-3.1, 3.1].forEach(function (x) {
    var p = cyl(0.42, 0.5, 9.4, red, x, 3.4, 0, 14);
    p.rotation.z = x < 0 ? -0.035 : 0.035;
    g.add(p);
    var base = cyl(0.85, 1.05, 1.1, lam(C(0x6d7278)), x, -0.5, 0, 10);
    g.add(base);
    var foam = new T.Mesh(new T.RingGeometry(0.8, 1.7, 20),
      new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.32, depthWrite: false }));
    foam.rotation.x = -Math.PI / 2; foam.position.set(x, 0.06, 0);
    g.add(foam);
  });
  var top = box(10.6, 0.75, 0.95, red, 0, 8.55, 0); g.add(top);
  [-1, 1].forEach(function (s) {
    var tip = box(1.7, 0.62, 0.9, red, s * 5.9, 8.85, 0);
    tip.rotation.z = s * 0.20; g.add(tip);
  });
  g.add(box(8.6, 0.42, 0.7, dark, 0, 7.85, 0));
  g.add(box(7.6, 0.55, 0.65, red, 0, 6.7, 0));
  g.add(box(0.55, 1.5, 0.55, red, 0, 7.35, 0));
  g.scale.setScalar(scale || 1);
  return g;
}
function buildPalm(rng, pal) {
  var g = new T.Group();
  var lean = (rng() - 0.5) * 0.55, leanZ = (rng() - 0.5) * 0.4;
  var trunkMat = lam(C(0x8a6f52));
  var p = new T.Vector3(0, 0, 0), dir = new T.Vector3(lean * 0.4, 1, leanZ * 0.4).normalize();
  for (var i = 0; i < 4; i++) {
    var next = p.clone().addScaledVector(dir, 1.35);
    g.add(tubeBetween(p, next, 0.17 - i * 0.025, trunkMat));
    p = next;
    dir = dir.clone(); dir.x += lean * 0.16; dir.z += leanZ * 0.16; dir.normalize();
  }
  var leafMat = lam(mixC(C(0x2e7d46), pal.mtn, 0.25));
  for (var j = 0; j < 8; j++) {
    var a = (j / 8) * Math.PI * 2 + rng() * 0.5;
    var dirF = new T.Vector3(Math.cos(a) * 0.88, 0.42 - rng() * 0.25, Math.sin(a) * 0.88).normalize();
    var frond = new T.Mesh(new T.ConeGeometry(0.30, 3.1, 5), leafMat);
    frond.scale.z = 0.16;
    frond.position.copy(p).addScaledVector(dirF, 1.35);
    frond.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), dirF);
    g.add(frond);
  }
  for (var k = 0; k < 3; k++) {
    var nut = new T.Mesh(new T.SphereGeometry(0.17, 8, 6), lam(C(0x6d8a3a)));
    nut.position.set(p.x + (rng() - 0.5) * 0.5, p.y - 0.22, p.z + (rng() - 0.5) * 0.5);
    g.add(nut);
  }
  return g;
}
function buildWaterfall(x, z, ry, state) {
  var g = new T.Group();
  var cliff = new T.Mesh(new T.IcosahedronGeometry(1, 1),
    pho(C(0x5d6660), { flatShading: true, shininess: 6 }));
  cliff.scale.set(7.5, 10, 6); cliff.position.set(0, 2.2, -2.5);
  g.add(cliff);
  var tex = fallsTex();
  if (tex) { tex.repeat.set(1.6, 1); state.fallsTex.push(tex); }
  var mat = new T.MeshBasicMaterial({
    color: 0xeaf6ff, transparent: true, opacity: tex ? 0.92 : 0.55,
    map: tex || null, depthWrite: false, side: T.DoubleSide
  });
  var fall = new T.Mesh(new T.PlaneGeometry(3.4, 9.5), mat);
  fall.position.set(0, 3.4, 1.6); fall.rotation.x = 0.10;
  g.add(fall);
  var fall2 = new T.Mesh(new T.PlaneGeometry(1.7, 8), mat);
  fall2.position.set(2.3, 2.9, 1.2); fall2.rotation.x = 0.14; fall2.rotation.y = -0.25;
  g.add(fall2);
  var foam = new T.Mesh(new T.CircleGeometry(3.4, 22),
    new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.55, depthWrite: false }));
  foam.rotation.x = -Math.PI / 2; foam.position.set(0.6, 0.09, 3.2); foam.scale.set(1, 0.62, 1);
  g.add(foam);
  g.position.set(x, 0, z); g.rotation.y = ry;
  return g;
}

/* ---------- 釣り場ごとの陸地・ランドマーク ---------- */
var LAND_Z = -60;
function cnt(ctx, n) { return Math.max(2, Math.round(n * ctx.q.treeMul)); }
function ridgeColors(pal, lift) {
  return {
    low: mixC(pal.mtn, C(0x1e4630), 0.35),
    high: mixC(pal.mtn, C(0x8aa583), lift != null ? lift : 0.38)
  };
}
function addMainRidge(ctx, fn, o) {
  o = o || {};
  var cols = ridgeColors(ctx.pal, o.lift);
  var mesh = makeRidge({
    width: o.width || 360, depth: o.depth || 95,
    segX: ctx.q.ridgeX, segZ: ctx.q.ridgeZ,
    heightFn: fn, maxH: o.maxH || 26, seed: ctx.seed,
    low: o.low || cols.low, high: o.high || cols.high,
    rock: o.rock, rockAmt: o.rockAmt, snowLine: o.snowLine
  });
  mesh.position.set(o.x || 0, 0, o.z != null ? o.z : LAND_Z);
  ctx.scene.add(mesh);
  return mesh;
}
function addSideRidges(ctx, fn, o) {
  o = o || {};
  [-1, 1].forEach(function (s) {
    var cols = ridgeColors(ctx.pal, o.lift);
    var mesh = makeRidge({
      width: o.width || 170, depth: o.depth || 62,
      segX: Math.round(ctx.q.ridgeX * 0.6), segZ: Math.round(ctx.q.ridgeZ * 0.8),
      heightFn: fn, maxH: o.maxH || 24, seed: ctx.seed + s * 3,
      low: cols.low, high: cols.high, rockAmt: o.rockAmt, snowLine: o.snowLine
    });
    mesh.position.set(s * (o.x != null ? o.x : 86), 0, o.z != null ? o.z : -52);
    mesh.rotation.y = -s * (o.angle != null ? o.angle : 0.92);
    ctx.scene.add(mesh);
  });
}
function shoreStrip(ctx, color, z, depth, width) {
  var m = new T.Mesh(new T.PlaneGeometry(width || 360, depth || 10), lam(color));
  m.rotation.x = -Math.PI / 2;
  m.position.set(0, 0.05, z != null ? z : LAND_Z + 3);
  ctx.scene.add(m);
  return m;
}
/* 渓流・川の両岸（尾根を90度回して谷を作る） */
function addStreamBanks(ctx, half, fn, o) {
  o = o || {};
  var depth = o.depth || 58;
  [-1, 1].forEach(function (s) {
    var cols = ridgeColors(ctx.pal, o.lift);
    var mesh = makeRidge({
      width: 190, depth: depth,
      segX: Math.round(ctx.q.ridgeX * 0.85), segZ: ctx.q.ridgeZ,
      heightFn: fn, maxH: o.maxH || 20, seed: ctx.seed + s * 5,
      low: o.low || cols.low, high: o.high || cols.high,
      rockAmt: o.rockAmt, snowLine: o.snowLine
    });
    mesh.rotation.y = s < 0 ? Math.PI / 2 : -Math.PI / 2;
    mesh.position.set(s * half, 0, -58);
    ctx.scene.add(mesh);
  });
  /* 谷の奥を閉じる尾根 */
  addMainRidge(ctx, o.backFn || fn, { z: -138, depth: 80, maxH: o.maxH || 20, snowLine: o.snowLine, rockAmt: o.rockAmt });
  /* 岸の木 */
  var list = o.broad ? ctx.broad : ctx.conifers;
  var n = cnt(ctx, o.trees || 150);
  for (var i = 0; i < n; i++) {
    var s = ctx.rng() < 0.5 ? -1 : 1;
    var z = lerp(6, -128, Math.pow(ctx.rng(), 0.85));
    var ax = half + 1.5 + Math.pow(ctx.rng(), 1.5) * (depth - 8);
    var u = clamp((ax - half) / depth, 0, 1);
    var y = fn(-z, u) - 0.9;
    if (y < -0.3) continue;
    list.push({ x: s * ax, y: y, z: z, s: (o.treeScale || 1.15) * (0.75 + ctx.rng() * 0.75),
      r: ctx.rng() * Math.PI * 2, t: ctx.rng() });
  }
}

function buildLand(ctx) {
  var id = ctx.spot.id, pal = ctx.pal, rng = ctx.rng;
  var W = ctx.water; /* 水面パラメータ（上書き用） */
  switch (id) {
  case 'mashu': { /* カルデラ外輪山＋カムイシュ島風の丸い島＋霧 */
    var fnM = calderaFn(27, ctx.seed);
    addMainRidge(ctx, fnM, { maxH: 30, depth: 85 });
    addSideRidges(ctx, calderaFn(24, ctx.seed + 2), { maxH: 27, x: 92, angle: 1.0 });
    shoreStrip(ctx, mixC(pal.mtn, C(0x2c4a38), 0.5), LAND_Z + 2, 8);
    scatterTreesOnRidge(ctx.conifers, { frontZ: LAND_Z, depth: 85, width: 320, heightFn: fnM,
      count: cnt(ctx, 170), rng: rng, uMax: 0.5, scale: 1.05 });
    ctx.scene.add(makeIsland(16, 7.5, -19, -47, pal));
    scatterTreesOnDome(ctx.conifers, -19, -47, 16, 7.5, cnt(ctx, 46), rng, 0.95);
    ctx.scene.add(makeIsland(9, 3.4, 47, -53, pal));
    scatterTreesOnDome(ctx.conifers, 47, -53, 9, 3.4, cnt(ctx, 18), rng, 0.85);
    W.foamZ = LAND_Z; W.foamAmt = 0.35; W.waveAmp = 0.045;
    ctx.mistCount = 6;
    break;
  }
  case 'tokyo': { /* ビル群＋レインボーブリッジ風の橋＋港のクレーン/コンテナ */
    var lit = (ctx.tb === 'dusk' || ctx.tb === 'night') ? 0.42 : 0.06;
    var tex = buildingTex(lit, rng);
    ctx.scene.add(buildCity({ rng: rng, count: cnt(ctx, 150),
      xRanges: [[-150, -16], [16, 150]], z0: -82, z1: -140, hMin: 11, hMax: 48, tex: tex }));
    ctx.scene.add(buildCity({ rng: rng, count: cnt(ctx, 40),
      xRanges: [[-70, 70]], z0: -128, z1: -165, hMin: 20, hMax: 62, tex: tex }));
    shoreStrip(ctx, C(0x7d8a92), LAND_Z - 14, 26, 380); /* 埋立地の岸壁 */
    ctx.scene.add(buildBridge({ span: 300, deckY: 13, z: -98, towerH: 36, color: 0xf0f2f4 }));
    /* コンテナヤード */
    var contCols = [0xb8503a, 0x3a6db8, 0x3f9e6b, 0xd8a03a, 0x7a5aa8];
    [-1, 1].forEach(function (s) {
      for (var i = 0; i < 14; i++) {
        var c = box(6, 2.4, 2.4, lam(C(contCols[Math.floor(rng() * contCols.length)])),
          s * (34 + rng() * 42), 1.2 + Math.floor(rng() * 3) * 2.45, -66 - rng() * 12);
        c.rotation.y = (rng() - 0.5) * 0.3;
        ctx.scene.add(c);
      }
      /* ガントリークレーン */
      var crane = new T.Group();
      var cm = pho(0xd8dee2, { shininess: 30 });
      [-4, 4].forEach(function (dx) { crane.add(box(0.7, 17, 0.7, cm, dx, 8.5, 0)); });
      crane.add(box(15, 0.9, 0.9, cm, 0, 17.2, 0));
      crane.add(box(0.5, 6, 0.5, cm, 3.5, 14, 0));
      crane.position.set(s * 58, 0, -70);
      ctx.scene.add(crane);
    });
    W.foamZ = LAND_Z - 2; W.foamAmt = 0.3; W.waveAmp = 0.10; W.whitecap = 0.18;
    break;
  }
  case 'towada': { /* 山に囲まれた湖＋係留ボート＋岸の木々 */
    var fnT = gentleFn(23, ctx.seed, 0.011);
    addMainRidge(ctx, fnT, { maxH: 25 });
    addSideRidges(ctx, gentleFn(20, ctx.seed + 2, 0.013), { maxH: 22 });
    shoreStrip(ctx, mixC(pal.mtn, C(0x8a7a5a), 0.35), LAND_Z + 3, 9);
    scatterTreesOnRidge(ctx.conifers, { frontZ: LAND_Z, depth: 95, width: 330, heightFn: fnT,
      count: cnt(ctx, 210), rng: rng, uMax: 0.55, scale: 1.1 });
    scatterTreesOnRidge(ctx.broad, { frontZ: LAND_Z + 4, depth: 30, width: 300,
      heightFn: function (x, u) { return fnT(x, u * 0.3); },
      count: cnt(ctx, 60), rng: rng, uMax: 0.8, scale: 1.0 });
    /* 係留された小さな遊覧船風ボート */
    var boat = new T.Group();
    var hull = box(3.2, 1.1, 9, pho(0xe8ecec, { shininess: 50 }), 0, 0.35, 0); boat.add(hull);
    var bow = cyl(0.01, 1.55, 1.1, pho(0xe8ecec, { shininess: 50 }), 0, 0.35, -5.6, 4);
    bow.rotation.y = Math.PI / 4; bow.scale.z = 1.6; boat.add(bow);
    boat.add(box(2.5, 1.5, 4.6, pho(0xf4f6f8, { shininess: 50 }), 0, 1.6, 0.8));
    boat.add(box(2.6, 0.18, 5.0, pho(0x3a6db8, { shininess: 50 }), 0, 2.45, 0.8));
    boat.position.set(-19, 0, -34); boat.rotation.y = 0.5;
    ctx.scene.add(boat);
    ctx.mooredBoat = boat;
    W.foamZ = LAND_Z; W.foamAmt = 0.4; W.waveAmp = 0.05;
    break;
  }
  case 'oirase': { /* 苔岩と滝、木々に包まれた渓流 */
    var fnO = gentleFn(19, ctx.seed, 0.016);
    addStreamBanks(ctx, 11, fnO, { maxH: 21, trees: 240, broad: true, treeScale: 1.25 });
    scatterRocks(ctx.rocks, { rng: rng, count: cnt(ctx, 90), x0: -10, x1: 10, z0: 2, z1: -115,
      sMin: 0.5, sMax: 2.6, y: -0.35, moss: true });
    scatterRocks(ctx.rocks, { rng: rng, count: cnt(ctx, 40), x0: -16, x1: 16, z0: 4, z1: -90,
      sMin: 0.8, sMax: 3.2, y: -0.1, moss: true });
    ctx.scene.add(buildWaterfall(15.5, -56, -0.5, ctx.state));
    ctx.scene.add(buildWaterfall(-16, -88, 0.55, ctx.state));
    W.flow = 1.0; W.waveAmp = 0.035; W.foamAmt = 0;
    break;
  }
  case 'ashino': { /* 赤い鳥居と富士山風の山 */
    var fnA = gentleFn(20, ctx.seed, 0.012);
    addMainRidge(ctx, fnA, { maxH: 22, z: LAND_Z - 6 });
    addSideRidges(ctx, gentleFn(19, ctx.seed + 2, 0.014), { maxH: 21 });
    /* 富士山: なだらかな円錐＋雪冠（奥に大きく） */
    var fuji = new T.Group();
    var fbody = new T.Mesh(new T.ConeGeometry(95, 54, 48),
      lam(mixC(C(0x4a6d8a), pal.mtn, 0.35)));
    fbody.position.y = 26;
    fuji.add(fbody);
    var cap = new T.Mesh(new T.ConeGeometry(33, 19, 48), lam(C(0xf6fafc)));
    cap.position.y = 44.6;
    fuji.add(cap);
    fuji.position.set(30, 0, -215);
    ctx.scene.add(fuji);
    shoreStrip(ctx, mixC(pal.mtn, C(0x8a7a5a), 0.3), LAND_Z + 2, 9);
    scatterTreesOnRidge(ctx.conifers, { frontZ: LAND_Z - 6, depth: 95, width: 330, heightFn: fnA,
      count: cnt(ctx, 190), rng: rng, uMax: 0.5, scale: 1.1 });
    var torii = buildTorii(1.05);
    torii.position.set(-21, 0, -40); torii.rotation.y = 0.38;
    torii.traverse(function (m) { if (m.isMesh) m.castShadow = ctx.q.shadow > 0; });
    ctx.scene.add(torii);
    W.foamZ = LAND_Z; W.foamAmt = 0.4; W.waveAmp = 0.05;
    break;
  }
  case 'suwa': { /* 湖畔の町と山 */
    var fnS = gentleFn(21, ctx.seed, 0.010);
    addMainRidge(ctx, fnS, { maxH: 23, z: LAND_Z - 26, depth: 90 });
    addSideRidges(ctx, gentleFn(18, ctx.seed + 2, 0.013), { maxH: 20, z: -64 });
    shoreStrip(ctx, C(0x9aa08e), LAND_Z - 8, 30, 380);
    ctx.scene.add(buildTown({ rng: rng, count: cnt(ctx, 130), x0: -135, x1: 135, z0: -66, z1: -86 }));
    var litS = (ctx.tb === 'dusk' || ctx.tb === 'night') ? 0.5 : 0.05;
    ctx.scene.add(buildCity({ rng: rng, count: cnt(ctx, 26),
      xRanges: [[-90, -20], [20, 90]], z0: -76, z1: -92, hMin: 8, hMax: 17,
      tex: buildingTex(litS, rng), warm: true }));
    scatterTreesOnRidge(ctx.conifers, { frontZ: LAND_Z - 26, depth: 90, width: 330, heightFn: fnS,
      count: cnt(ctx, 150), rng: rng, uMax: 0.5, scale: 1.05 });
    /* 湖畔の並木 */
    for (var i = 0; i < cnt(ctx, 34); i++) {
      ctx.broad.push({ x: lerp(-120, 120, rng()), y: -0.2, z: -58.5 - rng() * 3,
        s: 0.85 + rng() * 0.5, r: rng() * 6.28, t: rng() });
    }
    W.foamZ = LAND_Z + 4; W.foamAmt = 0.45; W.waveAmp = 0.05;
    break;
  }
  case 'kamikochi': { /* 穂高風の岩峰と梓川の白い河原 */
    var fnK = jaggedFn(44, ctx.seed);
    var rockCols = { low: mixC(pal.mtn, C(0x4a5a52), 0.45), high: C(0x8b9296) };
    addMainRidge(ctx, fnK, { maxH: 48, z: -118, depth: 95, snowLine: 30, rockAmt: 0.95,
      low: rockCols.low, high: rockCols.high, lift: 0.6 });
    addStreamBanks(ctx, 27, jaggedFn(36, ctx.seed + 4),
      { maxH: 40, trees: 170, treeScale: 1.2, depth: 66, snowLine: 27, rockAmt: 0.9,
        backFn: fnK });
    /* 白い河原 */
    [-1, 1].forEach(function (s) {
      var bank = new T.Mesh(new T.PlaneGeometry(26, 215), lam(C(0xd9d5c9)));
      bank.rotation.x = -Math.PI / 2;
      bank.position.set(s * 21, 0.16, -72);
      bank.receiveShadow = true;
      ctx.scene.add(bank);
    });
    scatterRocks(ctx.rocks, { rng: rng, count: cnt(ctx, 110), x0: -30, x1: 30, z0: 4, z1: -125,
      sMin: 0.35, sMax: 1.7, y: -0.15, moss: false });
    /* 河童橋風の木橋 */
    var bridge = new T.Group();
    var wood = lam(C(0x7a5a3d));
    for (var i = 0; i < 13; i++) {
      var bx = -16.5 + i * 2.75;
      var by = 2.1 + Math.cos(bx / 16.5 * Math.PI / 2) * 1.15;
      var plank = box(2.8, 0.28, 2.6, wood, bx, by, 0);
      plank.rotation.z = Math.sin(bx / 16.5 * Math.PI / 2) * 0.16 * (bx < 0 ? 1 : -1);
      bridge.add(plank);
      if (i % 2 === 0) [-1.15, 1.15].forEach(function (dz) {
        bridge.add(cyl(0.07, 0.07, 1.0, wood, bx, by + 0.55, dz, 6));
      });
    }
    [-1.15, 1.15].forEach(function (dz) {
      for (var j = 0; j < 12; j++) {
        var x0 = -16.5 + j * 2.75, x1 = x0 + 2.75;
        var y0 = 3.15 + Math.cos(x0 / 16.5 * Math.PI / 2) * 1.15;
        var y1 = 3.15 + Math.cos(x1 / 16.5 * Math.PI / 2) * 1.15;
        bridge.add(tubeBetween(new T.Vector3(x0, y0, dz), new T.Vector3(x1, y1, dz), 0.06, wood));
      }
    });
    [-11, 11].forEach(function (x) { bridge.add(box(1.4, 2.6, 2.2, lam(C(0x8b9296)), x, 0.9, 0)); });
    bridge.position.set(0, 0, -50);
    ctx.scene.add(bridge);
    W.flow = 0.85; W.waveAmp = 0.04; W.foamAmt = 0;
    break;
  }
  case 'setouchi': { /* 多島海と大きな橋 */
    var fnFar = gentleFn(15, ctx.seed, 0.008);
    addMainRidge(ctx, fnFar, { maxH: 17, z: -168, depth: 80, lift: 0.55 });
    var islands = [
      [-88, -92, 34, 13], [-38, -118, 42, 16], [58, -104, 38, 14],
      [112, -84, 30, 11], [6, -142, 48, 17], [-128, -128, 40, 14], [140, -130, 44, 15]
    ];
    islands.forEach(function (it) {
      ctx.scene.add(makeIsland(it[2], it[3], it[0], it[1], pal));
      scatterTreesOnDome(ctx.conifers, it[0], it[1], it[2], it[3], cnt(ctx, 34), rng, 1.0);
    });
    ctx.scene.add(buildBridge({ span: 330, deckY: 17, z: -112, towerH: 44, color: 0xe4e9ec }));
    /* 小さな漁船 */
    var fb = new T.Group();
    fb.add(box(2.2, 0.9, 7, pho(0xf0f2f4, { shininess: 45 }), 0, 0.3, 0));
    fb.add(box(1.7, 1.1, 2.2, pho(0x3a6db8, { shininess: 45 }), 0, 1.25, 1.2));
    fb.position.set(24, 0, -46); fb.rotation.y = -0.7;
    ctx.scene.add(fb);
    ctx.mooredBoat = fb;
    W.foamZ = -999; W.foamAmt = 0; W.waveAmp = 0.09; W.whitecap = 0.14;
    break;
  }
  case 'shimanto': { /* 沈下橋と緑の山に挟まれた川 */
    var fnSh = gentleFn(22, ctx.seed, 0.012);
    addStreamBanks(ctx, 17, fnSh, { maxH: 24, trees: 210, broad: true, treeScale: 1.2, depth: 64 });
    scatterRocks(ctx.rocks, { rng: rng, count: cnt(ctx, 46), x0: -16, x1: 16, z0: 2, z1: -110,
      sMin: 0.5, sMax: 2.0, y: -0.4, moss: true });
    /* 沈下橋: 欄干なし・低いコンクリート橋 */
    var sb = new T.Group();
    var conc = lam(C(0xb9bcba));
    sb.add(box(52, 0.55, 3.4, conc, 0, 1.75, 0));
    [-19, -9.5, 0, 9.5, 19].forEach(function (x) {
      sb.add(box(1.5, 2.4, 2.6, conc, x, 0.55, 0));
    });
    sb.position.set(0, 0, -54);
    ctx.scene.add(sb);
    W.flow = 0.55; W.waveAmp = 0.04; W.foamAmt = 0;
    break;
  }
  case 'kerama': { /* 白砂とヤシとサンゴ礁の浅瀬 */
    var sand = C(0xf2e8ce);
    var isle = makeIsland(30, 6.5, 44, -74, pal, { sandColor: sand, color: mixC(pal.mtn, C(0x3f8a5a), 0.4) });
    ctx.scene.add(isle);
    var spit = makeIsland(20, 2.6, -52, -92, pal, { sandColor: sand, color: mixC(pal.mtn, C(0x3f8a5a), 0.4) });
    ctx.scene.add(spit);
    var far = makeIsland(46, 15, -30, -168, pal, { sand: false });
    ctx.scene.add(far);
    scatterTreesOnDome(ctx.broad, -30, -168, 46, 15, cnt(ctx, 40), rng, 1.1);
    /* ヤシ */
    var palmSpots = [[30, -58], [38, -52], [52, -60], [58, -70], [24, -66], [-44, -80], [-58, -84]];
    palmSpots.forEach(function (p) {
      var palm = buildPalm(rng, pal);
      palm.position.set(p[0], 0.4, p[1]);
      palm.scale.setScalar(1.15 + rng() * 0.5);
      palm.traverse(function (m) { if (m.isMesh) m.castShadow = ctx.q.shadow > 0; });
      ctx.scene.add(palm);
    });
    /* サンゴ礁の浅瀬パッチ（水面すれすれの礁原＋泡リング） */
    for (var i = 0; i < cnt(ctx, 26); i++) {
      var rx = lerp(-55, 55, rng()), rz = lerp(-18, -72, rng());
      if (Math.abs(rx) < 7 && rz > -30) continue;
      var rr = 2.2 + rng() * 4.5;
      var reef = new T.Mesh(new T.CircleGeometry(rr, 18),
        lam(mixC(C(0x8a7a5a), C(0x4a9a8a), rng())));
      reef.rotation.x = -Math.PI / 2;
      reef.position.set(rx, 0.045, rz);
      reef.scale.y = 0.65;
      ctx.scene.add(reef);
      var ring = new T.Mesh(new T.RingGeometry(rr * 0.96, rr * 1.14, 22),
        new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.4, depthWrite: false }));
      ring.rotation.x = -Math.PI / 2;
      ring.position.set(rx, 0.06, rz);
      ring.scale.y = 0.65;
      ctx.scene.add(ring);
    }
    W.foamZ = -52; W.foamAmt = 0.5; W.shallow = 0.95; W.waveAmp = 0.08; W.whitecap = 0.1;
    break;
  }
  default: { /* 未知IDは汎用の湖畔 */
    var fnD = gentleFn(22, ctx.seed, 0.011);
    addMainRidge(ctx, fnD, { maxH: 24 });
    addSideRidges(ctx, gentleFn(19, ctx.seed + 2, 0.013), { maxH: 21 });
    scatterTreesOnRidge(ctx.conifers, { frontZ: LAND_Z, depth: 95, width: 330, heightFn: fnD,
      count: cnt(ctx, 180), rng: rng, uMax: 0.5, scale: 1.1 });
    W.foamZ = LAND_Z; W.foamAmt = 0.4;
  }
  }
}

/* ---------- 前景: 桟橋 / 船 / 渓流の岸 ---------- */
function buildPier(ctx) {
  var g = new T.Group();
  var rng = ctx.rng, shadow = ctx.q.shadow > 0;
  /* 板張りデッキ（1枚ずつ色を変える） */
  var plankG = new T.BoxGeometry(7.8, 0.18, 0.60);
  var n = 12;
  var planks = new T.InstancedMesh(plankG, lam(C(0xffffff)), n);
  var m = new T.Matrix4(), q = new T.Quaternion(), v = new T.Vector3(), sc = new T.Vector3(1, 1, 1);
  for (var i = 0; i < n; i++) {
    v.set(0, 0.42, 8.4 - i * 0.68);
    m.compose(v, q, sc);
    planks.setMatrixAt(i, m);
    planks.setColorAt(i, mixC(C(0x8a6a45), C(0xa8845c), rng()).multiplyScalar(0.88 + rng() * 0.24));
  }
  planks.instanceMatrix.needsUpdate = true;
  if (planks.instanceColor) planks.instanceColor.needsUpdate = true;
  planks.receiveShadow = true;
  g.add(planks);
  var beamMat = lam(C(0x6d5233));
  [-3.7, 3.7].forEach(function (x) { g.add(box(0.35, 0.4, 8.4, beamMat, x, 0.18, 4.6)); });
  g.add(box(7.8, 0.4, 0.35, beamMat, 0, 0.18, 0.95));
  /* 杭（水面下は濡れて濃い色） */
  var pileMat = lam(C(0x6d5233)), wetMat = lam(C(0x3d2f22));
  [-3.5, 3.5].forEach(function (x) {
    [7.6, 4.6, 1.6].forEach(function (z) {
      g.add(cyl(0.17, 0.19, 1.5, pileMat, x, -0.25, z, 10));
      g.add(cyl(0.185, 0.20, 0.9, wetMat, x, -0.85, z, 10));
      var foam = new T.Mesh(new T.RingGeometry(0.24, 0.55, 16),
        new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.35, depthWrite: false }));
      foam.rotation.x = -Math.PI / 2; foam.position.set(x, 0.05, z);
      g.add(foam);
    });
  });
  /* ボラード＋ロープ */
  var bolMat = pho(0x2e3438, { shininess: 50 });
  [-3.15, 3.15].forEach(function (x) {
    var b = cyl(0.15, 0.18, 0.6, bolMat, x, 0.8, 1.7, 12);
    b.castShadow = shadow; g.add(b);
    var cap = new T.Mesh(new T.SphereGeometry(0.21, 12, 8), bolMat);
    cap.scale.y = 0.62; cap.position.set(x, 1.12, 1.7); cap.castShadow = shadow;
    g.add(cap);
    var rope = new T.Mesh(new T.TorusGeometry(0.20, 0.05, 8, 18), lam(C(0xc9b48a)));
    rope.rotation.x = Math.PI / 2; rope.position.set(x, 0.92, 1.7);
    g.add(rope);
  });
  /* タイヤフェンダー */
  [-2.2, 2.2].forEach(function (x) {
    var tire = new T.Mesh(new T.TorusGeometry(0.34, 0.13, 10, 20), lam(C(0x22262a)));
    tire.position.set(x, 0.05, 0.82);
    g.add(tire);
  });
  /* 街灯（夕夜は点灯） */
  var lampMat = pho(0x3a4248, { shininess: 45 });
  g.add(cyl(0.06, 0.08, 3.3, lampMat, -3.45, 2.1, 3.2, 8));
  g.add(box(0.34, 0.16, 0.34, lampMat, -3.45, 3.82, 3.2));
  var bulbMat = new T.MeshLambertMaterial({
    color: 0xfff2cc, emissive: (ctx.tb === 'night' || ctx.tb === 'dusk') ? 0xffca7a : 0x000000
  });
  var bulb = new T.Mesh(new T.SphereGeometry(0.13, 10, 8), bulbMat);
  bulb.position.set(-3.45, 3.68, 3.2);
  g.add(bulb);
  if (ctx.tb === 'night' || ctx.tb === 'dusk') {
    var pl = new T.PointLight(0xffca7a, 0.85, 15);
    pl.position.set(-3.45, 3.6, 3.2);
    g.add(pl);
  }
  /* 木箱・バケツ */
  var crate = box(0.85, 0.6, 0.85, lam(C(0x9a7a50)), -2.9, 0.81, 5.6);
  crate.castShadow = shadow; crate.rotation.y = 0.3; g.add(crate);
  var crate2 = box(0.7, 0.5, 0.7, lam(C(0x8a6a45)), -2.85, 1.36, 5.55);
  crate2.castShadow = shadow; crate2.rotation.y = -0.15; g.add(crate2);
  var bucket = cyl(0.30, 0.24, 0.5, pho(0x3a6db8, { shininess: 55 }), 2.95, 0.76, 3.4, 14);
  bucket.castShadow = shadow; g.add(bucket);
  ctx.scene.add(g);
  return g;
}
function buildBoat(ctx) {
  var g = new T.Group();
  var shadow = ctx.q.shadow > 0;
  var tex = deckTex();
  if (tex) tex.repeat.set(4, 4);
  var deckMat = tex ? lam(C(0xffffff), { map: tex }) : lam(C(0xe9edee));
  var deck = box(7.4, 0.28, 7.8, deckMat, 0, 0.42, 4.9);
  deck.receiveShadow = true;
  g.add(deck);
  /* ガンネル（縁） */
  var gunMat = pho(0xf2f5f6, { shininess: 70 });
  g.add(box(7.4, 0.42, 0.35, gunMat, 0, 0.72, 1.15));
  [-3.55, 3.55].forEach(function (x) { g.add(box(0.35, 0.42, 7.8, gunMat, x, 0.72, 4.9)); });
  /* 船体（水面へ斜めに落ちる） */
  var hullMat = pho(0xdfe6ea, { shininess: 80 });
  var stripeMat = pho(0x2a6da8, { shininess: 70 });
  var bowHull = box(7.0, 1.5, 0.3, hullMat, 0, -0.25, 0.75);
  bowHull.rotation.x = 0.42; g.add(bowHull);
  var stripe = box(7.05, 0.34, 0.32, stripeMat, 0, 0.28, 0.98);
  stripe.rotation.x = 0.42; g.add(stripe);
  [-1, 1].forEach(function (s) {
    var side = box(0.3, 1.5, 7.6, hullMat, s * 3.45, -0.25, 4.9);
    side.rotation.z = -s * 0.30; g.add(side);
  });
  /* ステンレスの手すり */
  var railMat = pho(0xc8d2d8, { shininess: 110 });
  var post = function (x, z) { g.add(cyl(0.045, 0.045, 0.85, railMat, x, 1.32, z, 8)); };
  [-3.3, -1.65, 0, 1.65, 3.3].forEach(function (x) { post(x, 1.35); });
  [2.8, 4.4, 6.0].forEach(function (z) { post(-3.35, z); post(3.35, z); });
  var railF = cyl(0.05, 0.05, 6.8, railMat, 0, 1.76, 1.35, 8);
  railF.rotation.z = Math.PI / 2; g.add(railF);
  var railF2 = cyl(0.035, 0.035, 6.8, railMat, 0, 1.36, 1.35, 8);
  railF2.rotation.z = Math.PI / 2; g.add(railF2);
  [-3.35, 3.35].forEach(function (x) {
    var r = cyl(0.05, 0.05, 5.2, railMat, x, 1.76, 3.9, 8);
    r.rotation.x = Math.PI / 2; g.add(r);
  });
  /* クーラーボックス・バケツ・竿立て・クリート */
  var cooler = box(1.15, 0.72, 0.72, pho(0xf4f6f8, { shininess: 60 }), -2.75, 0.92, 4.6);
  cooler.castShadow = shadow; g.add(cooler);
  g.add(box(1.2, 0.14, 0.77, pho(0x3a6db8, { shininess: 60 }), -2.75, 1.34, 4.6));
  var bucket = cyl(0.30, 0.24, 0.5, pho(0xd84a3a, { shininess: 55 }), 2.95, 0.81, 3.6, 14);
  bucket.castShadow = shadow; g.add(bucket);
  var holder = cyl(0.09, 0.09, 0.85, railMat, 3.25, 1.05, 2.2, 10);
  holder.rotation.z = -0.35; g.add(holder);
  [-2.6, 2.6].forEach(function (x) {
    g.add(box(0.5, 0.09, 0.14, railMat, x, 0.97, 1.2));
  });
  /* 舷側の泡（航跡風） */
  var wakeMat = new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.22, depthWrite: false });
  var wake = new T.Mesh(new T.PlaneGeometry(8.6, 3.2), wakeMat);
  wake.rotation.x = -Math.PI / 2;
  wake.position.set(0, 0.06, -0.4);
  g.add(wake);
  ctx.state.wakeMat = wakeMat;
  ctx.scene.add(g);
  return g;
}
function buildBank(ctx) {
  var g = new T.Group();
  var gravel = new T.Mesh(new T.PlaneGeometry(17, 10), lam(C(0xb5ab96)));
  gravel.rotation.x = -Math.PI / 2 + 0.03;
  gravel.position.set(0, 0.30, 5.2);
  gravel.receiveShadow = true;
  g.add(gravel);
  var flat = new T.Mesh(new T.IcosahedronGeometry(1.6, 1),
    pho(C(0x7d838a), { flatShading: true, shininess: 8 }));
  flat.scale.set(1.5, 0.42, 1.1);
  flat.position.set(2.6, 0.28, 4.4);
  flat.castShadow = ctx.q.shadow > 0;
  flat.receiveShadow = true;
  g.add(flat);
  scatterRocks(ctx.rocks, { rng: ctx.rng, count: cnt(ctx, 26), x0: -8, x1: 8, z0: 0.6, z1: 8.6,
    sMin: 0.3, sMax: 1.1, y: 0.18, moss: true });
  /* 草むら */
  var grassG = new T.ConeGeometry(0.30, 0.85, 6); grassG.translate(0, 0.4, 0);
  var gn = cnt(ctx, 70);
  var grass = new T.InstancedMesh(grassG, lam(C(0xffffff)), gn);
  var m = new T.Matrix4(), q = new T.Quaternion(), e = new T.Euler(),
      v = new T.Vector3(), sc = new T.Vector3();
  for (var i = 0; i < gn; i++) {
    var s = ctx.rng() < 0.5 ? -1 : 1;
    v.set(s * (3.6 + ctx.rng() * 5), 0.22, lerp(0.5, 8.5, ctx.rng()));
    e.set((ctx.rng() - 0.5) * 0.4, ctx.rng() * 6.28, (ctx.rng() - 0.5) * 0.4);
    q.setFromEuler(e);
    var gs = 0.7 + ctx.rng() * 1.1;
    sc.set(gs, gs, gs);
    m.compose(v, q, sc);
    grass.setMatrixAt(i, m);
    grass.setColorAt(i, mixC(C(0x3e7a34), C(0x8ab84e), ctx.rng()));
  }
  grass.instanceMatrix.needsUpdate = true;
  if (grass.instanceColor) grass.instanceColor.needsUpdate = true;
  g.add(grass);
  ctx.scene.add(g);
  return g;
}

/* ---------- 竿とリール（右下前景・装備ランクで色/太さ変化） ---------- */
var ROD_COLORS = [0x7a3b2e, 0x6e3a30, 0x54423a, 0x2e4a66, 0x243447,
                  0x1d2b3a, 0x14181d, 0x101216, 0x1a1214, 0x200d10];
function buildRod(ctx) {
  var rank = ctx.gearRank, reelRank = ctx.reelRank;
  var stream = ctx.spot.type === 'stream';
  var thick = (0.78 + rank * 0.075) * (stream ? 0.68 : 1);
  var L = (5.3 + rank * 0.10) * (stream ? 1.08 : 1);
  var blankMat = pho(ROD_COLORS[rank], { shininess: 85 });
  var accentMat = pho(rank >= 8 ? 0xc73e1d : (rank >= 6 ? 0xd4af37 : 0x9aa4ac), { shininess: 95 });
  var gripMat = lam(rank >= 5 ? C(0x1c1f24) : C(0xc9a06a)); /* EVA / コルク */
  var shadow = ctx.q.shadow > 0;

  var group = new T.Group();          /* 位置（グリップ） */
  group.position.set(1.8, 0.55, 5.15);
  var tilt = new T.Group();           /* 姿勢（updateで回す） */
  group.add(tilt);

  function segment(len, r0, r1) {
    var g = new T.Group();
    var blank = cyl(r1, r0, len, blankMat, 0, len / 2, 0, 10);
    blank.castShadow = shadow;
    g.add(blank);
    return g;
  }
  function guide(parent, y, r) {
    var ring = new T.Mesh(new T.TorusGeometry(r, 0.016, 6, 14), accentMat);
    ring.position.set(0, y, r * 0.9);
    parent.add(ring);
    parent.add(box(0.03, 0.05, r * 0.9, accentMat, 0, y, r * 0.45));
  }
  var l1 = L * 0.44, l2 = L * 0.33, l3 = L * 0.27;
  var seg1 = segment(l1, 0.075 * thick, 0.052 * thick);
  tilt.add(seg1);
  /* グリップ・リールシート */
  var grip = cyl(0.085 * thick + 0.02, 0.095 * thick + 0.02, 1.25, gripMat, 0, 0.42, 0, 12);
  grip.castShadow = shadow;
  seg1.add(grip);
  seg1.add(cyl(0.095 * thick + 0.015, 0.095 * thick + 0.015, 0.34, accentMat, 0, 1.12, 0, 12));
  /* 装飾スレッド巻き */
  [1.38, 1.5].forEach(function (y) {
    seg1.add(cyl(0.058 * thick + 0.008, 0.058 * thick + 0.008, 0.07, accentMat, 0, y, 0, 10));
  });
  guide(seg1, l1 * 0.72, 0.14);
  guide(seg1, l1 * 0.97, 0.11);

  var seg2 = segment(l2, 0.050 * thick, 0.034 * thick);
  seg2.position.y = l1;
  seg1.add(seg2);
  guide(seg2, l2 * 0.45, 0.09);
  guide(seg2, l2 * 0.95, 0.075);

  var seg3 = segment(l3, 0.032 * thick, 0.011 * thick);
  seg3.position.y = l2;
  seg2.add(seg3);
  guide(seg3, l3 * 0.5, 0.06);
  var tip = new T.Object3D();
  tip.position.y = l3;
  seg3.add(tip);
  var tipTop = new T.Mesh(new T.SphereGeometry(0.035, 8, 6),
    new T.MeshBasicMaterial({ color: 0xff5a3a }));
  tipTop.position.y = l3;
  seg3.add(tipTop);

  /* リール（ランクで色・大きさ） */
  var reel = new T.Group();
  reel.position.set(0, 1.02, 0.30);
  var reelScale = 0.9 + reelRank * 0.045;
  reel.scale.setScalar(reelScale);
  var bodyMat = pho(reelRank >= 7 ? 0x1c1f24 : (reelRank >= 4 ? 0x8a94a0 : 0xb8c0c8), { shininess: 100 });
  var spoolMat = pho(reelRank >= 6 ? 0xd4af37 : 0xd8dee2, { shininess: 110 });
  var foot = box(0.07, 0.30, 0.16, bodyMat, 0, 0.10, -0.13);
  reel.add(foot);
  var body = cyl(0.20, 0.23, 0.20, bodyMat, 0, -0.12, 0, 18);
  body.rotation.x = Math.PI / 2;
  body.castShadow = shadow;
  reel.add(body);
  var spool = cyl(0.165, 0.165, 0.13, spoolMat, 0, -0.12, 0.15, 20);
  spool.rotation.x = Math.PI / 2;
  reel.add(spool);
  var lineWrap = cyl(0.145, 0.145, 0.09, lam(C(0xe8f2e2)), 0, -0.12, 0.15, 18);
  lineWrap.rotation.x = Math.PI / 2;
  reel.add(lineWrap);
  var bail = new T.Mesh(new T.TorusGeometry(0.21, 0.018, 6, 22, Math.PI * 1.25), spoolMat);
  bail.position.set(0, -0.12, 0.20);
  bail.rotation.z = 0.5;
  reel.add(bail);
  var handle = new T.Group();
  handle.position.set(0.24, -0.12, 0);
  var arm = box(0.05, 0.34, 0.05, bodyMat, 0, -0.15, 0);
  handle.add(arm);
  var knob = cyl(0.055, 0.055, 0.16, gripMat, 0, -0.33, 0.05, 10);
  knob.rotation.x = Math.PI / 2;
  handle.add(knob);
  reel.add(handle);
  seg1.add(reel);

  ctx.scene.add(group);

  /* 糸とウキ */
  var lineGeo = new T.BufferGeometry();
  var linePos = new Float32Array(22 * 3);
  lineGeo.setAttribute('position', new T.BufferAttribute(linePos, 3));
  var line = new T.Line(lineGeo, new T.LineBasicMaterial({
    color: 0xf2f6ee, transparent: true, opacity: 0.75
  }));
  line.frustumCulled = false;
  ctx.scene.add(line);
  var bobber = new T.Group();
  var bobTop = new T.Mesh(new T.SphereGeometry(0.14, 12, 8), pho(0xe84a3a, { shininess: 70 }));
  bobTop.scale.y = 0.75; bobTop.position.y = 0.05;
  bobber.add(bobTop);
  var bobBot = new T.Mesh(new T.SphereGeometry(0.14, 12, 8), pho(0xf4f6f8, { shininess: 70 }));
  bobBot.scale.y = 0.75; bobBot.position.y = -0.06;
  bobber.add(bobBot);
  bobber.add(cyl(0.02, 0.02, 0.34, pho(0xf2c14e, { shininess: 60 }), 0, 0.26, 0, 6));
  var bobFoam = new T.Mesh(new T.RingGeometry(0.22, 0.5, 18),
    new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.4, depthWrite: false }));
  bobFoam.rotation.x = -Math.PI / 2; bobFoam.position.y = 0.03;
  bobber.add(bobFoam);
  bobber.visible = false;
  ctx.scene.add(bobber);

  return { group: group, tilt: tilt, seg2: seg2, seg3: seg3, tip: tip,
           handle: handle, line: line, linePos: linePos, bobber: bobber };
}

/* ---------- 雲・鳥・霧・雨 ---------- */
function buildSkyExtras(ctx) {
  var pal = ctx.pal, rng = ctx.rng, st = ctx.state;
  /* 雲 */
  var cloudN = ctx.q.clouds + (ctx.wx === 'cloudy' || ctx.wx === 'rain' ? 3 : 0);
  var cloudMat = new T.MeshLambertMaterial({
    color: pal.cloud, transparent: true, opacity: pal.cloudOp,
    emissive: pal.cloud.clone().multiplyScalar(0.38), depthWrite: false
  });
  var puffGeo = new T.SphereGeometry(1, 12, 9);
  for (var i = 0; i < cloudN; i++) {
    var cloud = new T.Group();
    var puffs = 4 + Math.floor(rng() * 4);
    for (var j = 0; j < puffs; j++) {
      var p = new T.Mesh(puffGeo, cloudMat);
      p.position.set((j - puffs / 2) * (2.6 + rng() * 2), (rng() - 0.5) * 1.6, (rng() - 0.5) * 3.5);
      var s = 2.6 + rng() * 3.4;
      p.scale.set(s * 1.5, s * 0.52, s);
      cloud.add(p);
    }
    var baseY = ctx.wx === 'cloudy' || ctx.wx === 'rain' ? 30 + rng() * 16 : 40 + rng() * 30;
    cloud.position.set(lerp(-190, 190, rng()), baseY, lerp(-95, -235, rng()));
    cloud.scale.setScalar(1.5 + rng() * 1.6);
    ctx.scene.add(cloud);
    st.clouds.push({ g: cloud, speed: 0.55 + rng() * 0.9 });
  }
  /* 鳥（夜・雨は出ない） */
  if (ctx.tb !== 'night' && ctx.wx !== 'rain') {
    var seaBird = ['tokyo', 'setouchi', 'kerama', 'ooma'].indexOf(ctx.spot.id) >= 0 || ctx.mode === 'offshore';
    var birdMat = new T.MeshBasicMaterial({
      color: seaBird ? 0xeef3f6 : 0x33404d, side: T.DoubleSide
    });
    var wingGeo = new T.PlaneGeometry(1.7, 0.48);
    wingGeo.translate(0.85, 0, 0);
    for (var b = 0; b < ctx.q.birds; b++) {
      var bird = new T.Group();
      var wl = new T.Mesh(wingGeo, birdMat);
      var wr = new T.Mesh(wingGeo, birdMat);
      wr.rotation.y = Math.PI;
      var body = new T.Mesh(new T.ConeGeometry(0.16, 0.9, 6), birdMat);
      body.rotation.x = Math.PI / 2;
      bird.add(wl); bird.add(wr); bird.add(body);
      ctx.scene.add(bird);
      st.birds.push({
        g: bird, wl: wl, wr: wr,
        cx: lerp(-55, 55, rng()), cy: 17 + rng() * 15, cz: lerp(-45, -105, rng()),
        r: 16 + rng() * 26, speed: (0.05 + rng() * 0.05) * (rng() < 0.5 ? 1 : -1),
        off: rng() * Math.PI * 2, flap: 5.5 + rng() * 2.5
      });
    }
  }
  /* 霧の帯 */
  var mistN = (ctx.mistCount || 0) + (ctx.wx === 'fog' ? 6 : 0) +
    (ctx.tb === 'dawn' && ctx.spot.type === 'lake' ? 3 : 0);
  if (mistN > 0) {
    var mTex = mistTex();
    for (var mi = 0; mi < mistN; mi++) {
      var mm = new T.Mesh(new T.PlaneGeometry(95, 13), new T.MeshBasicMaterial({
        color: 0xffffff, transparent: true, opacity: 0.16 + rng() * 0.20,
        map: mTex || null, depthWrite: false
      }));
      mm.position.set(lerp(-80, 80, rng()), 3.5 + rng() * 5.5, lerp(-38, -105, rng()));
      ctx.scene.add(mm);
      st.mists.push({ g: mm, speed: 0.35 + rng() * 0.6 });
    }
  }
  /* 雨 */
  if (ctx.wx === 'rain') {
    var n = ctx.q.rain;
    var pos = new Float32Array(n * 3), base = new Float32Array(n * 3);
    for (var ri = 0; ri < n; ri++) {
      base[ri * 3] = lerp(-28, 28, rng());
      base[ri * 3 + 1] = rng() * 26;
      base[ri * 3 + 2] = lerp(-45, 10, rng());
    }
    pos.set(base);
    var geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.BufferAttribute(pos, 3));
    var rain = new T.Points(geo, new T.PointsMaterial({
      color: 0xcfe4f2, size: 0.13, transparent: true, opacity: 0.55, depthWrite: false
    }));
    rain.frustumCulled = false;
    ctx.scene.add(rain);
    st.rain = { points: rain, base: base, pos: pos };
  }
}

/* ---------- 本体 ---------- */
function disposeScene(scene) {
  while (scene.children.length) {
    var child = scene.children[0];
    scene.remove(child);
    child.traverse(function (m) {
      if (m.geometry) m.geometry.dispose();
      if (m.material) {
        var mats = Array.isArray(m.material) ? m.material : [m.material];
        mats.forEach(function (mat) {
          if (mat.map) mat.map.dispose();
          mat.dispose();
        });
      }
    });
  }
}
var STREAM_W = { oirase: 30, kamikochi: 32, shimanto: 42 };
function buildScene3D(scene, spot, mode, THREE, opts) {
  T = THREE || global.THREE;
  if (!T || !scene || !spot) return null;
  opts = opts || {};
  mode = mode || 'pier';
  var tb = normTime(opts.timeBand != null ? opts.timeBand : spot.timeBand);
  var wx = normWeather(opts.weather != null ? opts.weather : spot.weather);
  var quality = normQuality(opts.quality != null ? opts.quality : spot.quality);
  var q = QCONF[quality];
  var gr = opts.gearRank != null ? opts.gearRank : (spot.gearRank != null ? spot.gearRank : 0);
  var gearRank = clamp(Math.round(typeof gr === 'object' ? (gr.rod || 0) : gr), 0, 9);
  var reelRank = clamp(Math.round(typeof gr === 'object' && gr.reel != null ? gr.reel : gearRank), 0, 9);
  var offshore = mode === 'offshore' || spot.id === 'ooma';
  var pal = makePalette(spot, tb, wx);
  var seed = hashStr(spot.id || 'spot') % 1000;

  disposeScene(scene);
  scene.background = pal.horizon.clone();
  scene.fog = new T.Fog(pal.fog.getHex(), pal.fogNear, pal.fogFar);

  var state = { fallsTex: [], clouds: [], birds: [], mists: [], rain: null, wakeMat: null };
  var ctx = {
    scene: scene, spot: spot, mode: mode, pal: pal, q: q, tb: tb, wx: wx,
    seed: seed, rng: mulberry32(hashStr(spot.id || 'spot')),
    gearRank: gearRank, reelRank: reelRank, state: state,
    conifers: [], broad: [], rocks: [], mistCount: 0, mooredBoat: null,
    water: {
      foamZ: LAND_Z, foamAmt: 0.4, shallow: 0, flow: 0,
      whitecap: offshore ? 0.5 : (spot.type === 'sea' ? 0.16 : 0.04),
      waveAmp: offshore ? 0.17 : (spot.type === 'sea' ? 0.11 : (spot.type === 'stream' ? 0.04 : 0.055))
    }
  };

  /* 空ドーム */
  var skyMat = new T.ShaderMaterial({
    vertexShader: SKY_VERT, fragmentShader: SKY_FRAG,
    uniforms: {
      uZenith: { value: pal.zenith }, uHorizon: { value: pal.horizon },
      uSunColor: { value: pal.sun }, uSunDir: { value: pal.sunDir },
      uSunI: { value: wx === 'sunny' ? 1 : 0.35 }, uNight: { value: pal.night },
      uTime: { value: 0 }
    },
    side: T.BackSide, depthWrite: false, fog: false
  });
  var sky = new T.Mesh(new T.SphereGeometry(380, 28, 16), skyMat);
  sky.position.set(0, 0, -60);
  scene.add(sky);

  /* ライト */
  var hemi = new T.HemisphereLight(pal.zenith.getHex(), pal.ground.getHex(), pal.hemiI);
  scene.add(hemi);
  var sun = new T.DirectionalLight(pal.sun.getHex(), pal.sunI);
  sun.position.copy(pal.sunDir).multiplyScalar(85);
  sun.target.position.set(0, 0, -18);
  scene.add(sun); scene.add(sun.target);
  if (q.shadow > 0) {
    sun.castShadow = true;
    sun.shadow.mapSize.set(q.shadow, q.shadow);
    sun.shadow.camera.left = -28; sun.shadow.camera.right = 28;
    sun.shadow.camera.top = 28; sun.shadow.camera.bottom = -28;
    sun.shadow.camera.near = 20; sun.shadow.camera.far = 220;
    sun.shadow.bias = -0.0006;
  }

  /* 陸地（沖合便・大間はなし） */
  if (!offshore) buildLand(ctx);

  /* 水面 */
  var isStream = spot.type === 'stream' && !offshore;
  var waterGeo = isStream
    ? new T.PlaneGeometry(STREAM_W[spot.id] || 34, 260, 24, q.waterSeg)
    : new T.PlaneGeometry(660, 660, q.waterSeg, q.waterSeg);
  var w = ctx.water;
  var waterMat = new T.ShaderMaterial({
    vertexShader: WATER_VERT, fragmentShader: WATER_FRAG,
    uniforms: {
      uTime: { value: 0 },
      uDeep: { value: pal.waterDeep }, uShallow: { value: pal.waterShallow },
      uSkyRefl: { value: pal.skyRefl }, uMtnRefl: { value: offshore ? pal.skyRefl : pal.mtnRefl },
      uSunColor: { value: pal.sun }, uSunDir: { value: pal.sunDir },
      uRefl: { value: q.refl * (wx === 'rain' ? 0.55 : 1) },
      uDetail: { value: q.detail },
      uFoamZ: { value: w.foamZ }, uFoamAmt: { value: offshore ? 0 : w.foamAmt },
      uShallowAmt: { value: w.shallow }, uWhitecap: { value: w.whitecap },
      uFlow: { value: w.flow }, uWaveAmp: { value: w.waveAmp },
      uFogColor: { value: pal.fog }, uFogNear: { value: pal.fogNear }, uFogFar: { value: pal.fogFar }
    },
    fog: false
  });
  waterMat.color = new T.Color(0xffffff); /* 旧ループ互換ダミー */
  var water = new T.Mesh(waterGeo, waterMat);
  water.rotation.x = -Math.PI / 2;
  water.position.set(0, 0, isStream ? -85 : -175);
  scene.add(water);

  /* 前景 */
  var foreground = null, isBoat = false;
  if (isStream || mode === 'stream') foreground = buildBank(ctx);
  else if (mode === 'pier' && !offshore) foreground = buildPier(ctx);
  else { foreground = buildBoat(ctx); isBoat = true; }

  /* 木・岩（InstancedMesh化） */
  var shadow = q.shadow > 0;
  var treesC = buildTrees(ctx.conifers, 'conifer', pal, shadow);
  if (treesC) scene.add(treesC);
  var treesB = buildTrees(ctx.broad, 'broad', pal, shadow);
  if (treesB) scene.add(treesB);
  var rocks = buildRocks(ctx.rocks, pal, shadow);
  if (rocks) scene.add(rocks);

  /* 竿・雲・鳥・霧・雨 */
  var rod = buildRod(ctx);
  buildSkyExtras(ctx);

  ST = {
    scene: scene, spot: spot, mode: mode, tb: tb, wx: wx, quality: quality,
    waterMat: waterMat, skyMat: skyMat, rod: rod,
    boatGroup: isBoat ? foreground : null, mooredBoat: ctx.mooredBoat,
    state: state, isStream: isStream,
    pose: { tiltX: -0.62, tiltZ: 0.34, bend: 0.04 },
    phase: 'idle', phaseStart: 0, lastT: 0, reelAngle: 0,
    tmpV: new T.Vector3()
  };
  var handle = {
    rod: rod.group, water: water,
    rendererHints: { shadowMap: q.shadow > 0, shadowMapSize: q.shadow }
  };
  scene.userData.scene3d = handle;
  scene.userData.water = water;
  return handle;
}

/* ---------- 毎フレーム更新 ---------- */
function updateScene3D(t, phase, dragX) {
  if (!ST) return;
  phase = phase || 'idle';
  dragX = clamp(dragX || 0, -1, 1);
  var dt = clamp(t - ST.lastT, 0.001, 0.1);
  if (ST.lastT === 0) dt = 0.016;
  ST.lastT = t;
  if (phase !== ST.phase) { ST.phase = phase; ST.phaseStart = t; }
  var phaseT = t - ST.phaseStart;
  var st = ST.state;

  ST.waterMat.uniforms.uTime.value = t;
  ST.skyMat.uniforms.uTime.value = t;
  st.fallsTex.forEach(function (tex) { tex.offset.y -= dt * 0.85; });
  if (st.wakeMat) st.wakeMat.opacity = 0.17 + Math.sin(t * 2.1) * 0.07;

  st.clouds.forEach(function (c) {
    c.g.position.x += c.speed * dt;
    if (c.g.position.x > 215) c.g.position.x = -215;
  });
  st.mists.forEach(function (mi) {
    mi.g.position.x += mi.speed * dt;
    if (mi.g.position.x > 130) mi.g.position.x = -130;
  });
  st.birds.forEach(function (b) {
    var a = b.off + t * b.speed;
    b.g.position.set(b.cx + Math.cos(a) * b.r,
      b.cy + Math.sin(t * 0.7 + b.off) * 1.3,
      b.cz + Math.sin(a) * b.r * 0.55);
    b.g.rotation.y = -a + (b.speed > 0 ? 0 : Math.PI);
    var flap = Math.sin(t * b.flap + b.off * 3) * 0.65;
    b.wl.rotation.z = flap;
    b.wr.rotation.z = flap;
  });
  if (ST.mooredBoat) {
    ST.mooredBoat.position.y = Math.sin(t * 1.05 + 2) * 0.07;
    ST.mooredBoat.rotation.z = Math.sin(t * 0.8) * 0.02;
  }
  var boatBob = 0;
  if (ST.boatGroup) {
    boatBob = Math.sin(t * 1.15) * 0.05;
    ST.boatGroup.position.y = boatBob;
    ST.boatGroup.rotation.z = Math.sin(t * 0.9) * 0.012;
    ST.boatGroup.rotation.x = Math.sin(t * 0.72 + 1) * 0.008;
  }
  if (st.rain) {
    var base = st.rain.base, pos = st.rain.pos;
    for (var i = 0; i < base.length; i += 3) {
      pos[i] = base[i] + Math.sin(t * 0.7 + i) * 0.4;
      pos[i + 1] = 26 - ((26 - base[i + 1] + t * 15) % 26);
      pos[i + 2] = base[i + 2];
    }
    st.rain.points.geometry.attributes.position.needsUpdate = true;
  }

  /* 竿の姿勢（フェーズ別ターゲットへ滑らかに寄せる） */
  var target;
  switch (phase) {
    case 'gauge':  target = { tiltX: -0.44, tiltZ: 0.50, bend: 0.12 }; break;
    case 'wait':   target = { tiltX: -0.66, tiltZ: 0.32, bend: 0.09 }; break;
    case 'bite':   target = { tiltX: -0.80, tiltZ: 0.30, bend: 0.34 }; break;
    case 'fight':  target = { tiltX: -0.55, tiltZ: 0.34 + dragX * 0.40,
                               bend: 0.58 + Math.sin(t * 2.3) * 0.16 }; break;
    case 'circle': target = { tiltX: -0.44, tiltZ: 0.42, bend: 0.20 }; break;
    default:       target = { tiltX: -0.62, tiltZ: 0.34, bend: 0.04 };
  }
  var k = 1 - Math.exp(-dt * (phase === 'bite' ? 16 : 6.5));
  ST.pose.tiltX = lerp(ST.pose.tiltX, target.tiltX, k);
  ST.pose.tiltZ = lerp(ST.pose.tiltZ, target.tiltZ, k);
  ST.pose.bend = lerp(ST.pose.bend, target.bend, k);
  var sway = phase === 'idle' ? Math.sin(t * 0.9) * 0.018
    : phase === 'wait' ? Math.sin(t * 7.0) * 0.006 : 0;
  var dip = phase === 'bite' ? -Math.sin(Math.min(1, phaseT * 2.6) * Math.PI) * 0.10 : 0;
  var rod = ST.rod;
  rod.tilt.rotation.x = ST.pose.tiltX + sway + dip;
  rod.tilt.rotation.z = ST.pose.tiltZ + sway * 0.6;
  rod.seg2.rotation.x = -ST.pose.bend * 0.38;
  rod.seg3.rotation.x = -ST.pose.bend * 0.55;
  rod.seg2.rotation.z = phase === 'fight' ? dragX * ST.pose.bend * 0.14 : 0;
  rod.group.position.y = 0.55 + boatBob * 0.65 +
    (ST.boatGroup ? 0 : Math.sin(t * 1.3) * 0.012);
  rod.group.position.x = 1.8 + (phase === 'fight' ? dragX * 0.22 : 0);
  if (phase === 'fight') ST.reelAngle -= dt * 10;
  else if (phase === 'circle') ST.reelAngle -= dt * 3;
  rod.handle.rotation.z = ST.reelAngle;

  /* ウキと糸 */
  var showBobber = phase === 'wait' || phase === 'bite' || phase === 'fight' || phase === 'circle';
  rod.bobber.visible = showBobber;
  var endX, endY, endZ;
  if (showBobber) {
    if (ST.isStream) {
      endX = -0.8 + Math.sin(t * 0.6) * 0.7;
      endZ = -17 + ((t * 0.85) % 11);
    } else {
      endX = -0.9 + Math.sin(t * 0.45) * 0.55 + (phase === 'fight' ? dragX * 1.6 : 0);
      endZ = -11.5 + Math.cos(t * 0.38) * 0.7 + (phase === 'fight' ? Math.sin(t * 1.7) * 0.8 : 0);
    }
    endY = Math.sin(t * 2.2) * 0.07 - (phase === 'bite' ? 0.20 : 0);
    rod.bobber.position.set(endX, endY, endZ);
    endY += 0.30;
  } else {
    endX = 2.05 + Math.sin(t * 1.4) * 0.08;
    endY = 0.05;
    endZ = 4.15;
  }
  rod.group.updateMatrixWorld(true);
  var tipPos = rod.tip.getWorldPosition(ST.tmpV);
  var midX = (tipPos.x + endX) / 2, midZ = (tipPos.z + endZ) / 2;
  var sag = showBobber ? 0.55 : 0.12;
  var midY = (tipPos.y + endY) / 2 - sag;
  var lp = rod.linePos, N = lp.length / 3;
  for (var li = 0; li < N; li++) {
    var u = li / (N - 1), iu = 1 - u;
    lp[li * 3]     = iu * iu * tipPos.x + 2 * iu * u * midX + u * u * endX;
    lp[li * 3 + 1] = iu * iu * tipPos.y + 2 * iu * u * midY + u * u * endY;
    lp[li * 3 + 2] = iu * iu * tipPos.z + 2 * iu * u * midZ + u * u * endZ;
  }
  rod.line.geometry.attributes.position.needsUpdate = true;
}

global.buildScene3D = buildScene3D;
global.updateScene3D = updateScene3D;
if (typeof module !== 'undefined' && module.exports) {
  module.exports = { buildScene3D: buildScene3D, updateScene3D: updateScene3D };
}
})(typeof window !== 'undefined' ? window : globalThis);
