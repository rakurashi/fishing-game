/* scene3d.js — 日本全国釣り紀行 3Dシーン（公開版）
 * スペース版原本 client/src/scene3d.tsx（約2,757行）をバニラJSへ移植。
 * 描画コア（環境・水面シェーダ・竿/リール・仕掛け・魚影・画質自動調整）は原本そのまま。
 * React hooksは最小シムで置換、JSXオーバーレイは game.js 側DOMで再現。
 * three.js 0.180.0 同梱（three.module.min.js + three.core.min.js、CDN不使用）。
 */
import * as THREE from "./three.module.min.js";
let __hooks = null, __hookIdx = 0, __onState = null;
function useRef(init) {
  const i = __hookIdx++;
  if (!__hooks[i])
    __hooks[i] = { current: init };
  return __hooks[i];
}
function useState(init) {
  const i = __hookIdx++;
  if (!__hooks[i])
    __hooks[i] = { value: init };
  const slot = __hooks[i];
  return [slot.value, (v) => {
    if (slot.value !== v) {
      slot.value = v;
      if (__onState)
        __onState();
    }
  }];
}
function useEffect(fn, deps) {
  const i = __hookIdx++;
  if (!__hooks[i])
    __hooks[i] = { deps: undefined, cleanup: null, pending: null };
  const slot = __hooks[i];
  const changed = !slot.deps || !deps || deps.length !== slot.deps.length || deps.some((d, k) => d !== slot.deps[k]);
  if (changed)
    slot.pending = { fn, deps };
}
function __flushEffects() {
  for (const slot of __hooks) {
    if (slot && slot.pending) {
      const { fn, deps } = slot.pending;
      slot.pending = null;
      if (slot.cleanup) {
        try {
          slot.cleanup();
        } catch (e) {}
        slot.cleanup = null;
      }
      slot.deps = deps;
      const c = fn();
      slot.cleanup = typeof c === "function" ? c : null;
    }
  }
}
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const lerp = (a, b, t) => a + (b - a) * t;
function mulberry(seed) {
  let s = seed >>> 0;
  return () => {
    s = s + 1831565813 >>> 0;
    let t = s;
    t = Math.imul(t ^ t >>> 15, t | 1);
    t ^= t + Math.imul(t ^ t >>> 7, t | 61);
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}
function hashStr(str) {
  let h = 2166136261;
  for (let i = 0;i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}
const noise1 = (n) => Math.sin(n * 1.7) * 0.5 + Math.sin(n * 3.9 + 1.3) * 0.32 + Math.sin(n * 8.7 + 4.1) * 0.18;
const LOOKS = {
  mashu: {
    shallow: 1731186,
    mid: 871016,
    deep: 470094,
    bankLow: 5069884,
    bankHigh: 2377004,
    tree: 2906680,
    treeAlt: 5077578,
    rock: 7831690,
    island: { x: -34, z: -118, s: 1.5 },
    extraIslands: [],
    reeds: 0.7,
    flow: 0,
    bankGap: 29,
    paintCrop: 0.37
  },
  towada: {
    shallow: 1928810,
    mid: 937058,
    deep: 536652,
    bankLow: 5267518,
    bankHigh: 2772014,
    tree: 3038774,
    treeAlt: 6130252,
    rock: 7371392,
    island: { x: 38, z: -112, s: 1.25 },
    extraIslands: [{ x: -52, z: -140, s: 1.7 }],
    reeds: 0.55,
    flow: 0,
    bankGap: 28,
    paintCrop: 0.36
  },
  oirase: {
    shallow: 2853502,
    mid: 1336926,
    deep: 672319,
    bankLow: 4151860,
    bankHigh: 2048038,
    tree: 2511407,
    treeAlt: 5012544,
    rock: 7174770,
    island: null,
    extraIslands: [],
    reeds: 0.25,
    flow: 1.5,
    bankGap: 13.5,
    paintCrop: 0.42
  },
  ashino: {
    shallow: 2452856,
    mid: 1199979,
    deep: 668496,
    bankLow: 4873276,
    bankHigh: 2771504,
    tree: 3103796,
    treeAlt: 6525006,
    rock: 7765636,
    island: null,
    extraIslands: [{ x: 56, z: -132, s: 1.9 }],
    torii: true,
    reeds: 0.5,
    flow: 0,
    bankGap: 30,
    paintCrop: 0.46
  },
  tokyobay: {
    shallow: 2779773,
    mid: 1527400,
    deep: 799568,
    bankLow: 5922918,
    bankHigh: 4015436,
    tree: 3824196,
    treeAlt: 5405272,
    rock: 8225932,
    island: null,
    extraIslands: [],
    urban: true,
    reeds: 0.08,
    flow: 0.12,
    bankGap: 46,
    paintCrop: 0.555
  },
  suwa: {
    shallow: 2914932,
    mid: 1398890,
    deep: 735826,
    bankLow: 5596735,
    bankHigh: 3231791,
    tree: 3498552,
    treeAlt: 7050320,
    rock: 8028028,
    island: { x: -46, z: -126, s: 1.15 },
    extraIslands: [],
    reeds: 1,
    flow: 0,
    bankGap: 32,
    paintCrop: 0.48
  },
  kamikochi: {
    shallow: 3645580,
    mid: 1733224,
    deep: 937032,
    bankLow: 10130826,
    bankHigh: 5005896,
    tree: 4880956,
    treeAlt: 9086542,
    rock: 9146252,
    island: null,
    extraIslands: [],
    gravel: true,
    reeds: 0.12,
    flow: 1.9,
    bankGap: 17,
    paintCrop: 0.39
  },
  setouchi: {
    shallow: 2850700,
    mid: 1399412,
    deep: 736348,
    bankLow: 5202496,
    bankHigh: 2904114,
    tree: 3235898,
    treeAlt: 6064716,
    rock: 8159872,
    island: { x: -40, z: -104, s: 1.3 },
    extraIslands: [{ x: 34, z: -128, s: 1.6 }, { x: 74, z: -96, s: 0.95 }],
    reeds: 0.3,
    flow: 0.2,
    bankGap: 40,
    paintCrop: 0.395
  },
  shimanto: {
    shallow: 3115644,
    mid: 1534562,
    deep: 804934,
    bankLow: 5006908,
    bankHigh: 2575402,
    tree: 2907186,
    treeAlt: 6130758,
    rock: 7766650,
    island: null,
    extraIslands: [],
    lowBridge: true,
    reeds: 0.6,
    flow: 0.85,
    bankGap: 21,
    paintCrop: 0.5
  },
  kerama: {
    shallow: 5227708,
    mid: 1739428,
    deep: 809606,
    bankLow: 14207908,
    bankHigh: 4029004,
    tree: 3045956,
    treeAlt: 5611610,
    rock: 12102800,
    island: { x: -44, z: -110, s: 1.35 },
    extraIslands: [{ x: 52, z: -136, s: 1.7 }],
    palms: true,
    reeds: 0.05,
    flow: 0.1,
    bankGap: 44,
    paintCrop: 0.42
  },
  ooma: {
    shallow: 1927814,
    mid: 1002094,
    deep: 470606,
    bankLow: 5595724,
    bankHigh: 2902580,
    tree: 2904630,
    treeAlt: 5010504,
    rock: 7239292,
    island: null,
    extraIslands: [{ x: -78, z: -150, s: 2.1 }],
    port: true,
    reeds: 0.04,
    flow: 0.22,
    bankGap: 52,
    paintCrop: 0.62
  }
};
function lightLook(timeBand, weather) {
  const base = {
    "昼": { h: 14478322, m: 8368860, z: 4029122, sun: 16773848, fogHex: 12769506, sunPos: new THREE.Vector3(-46, 62, -78), sunInt: 2.75, hemiInt: 0.8, cloud: 0.35, night: 0, exposure: 1.04, waterDim: 1 },
    "朝まずめ": { h: 16177592, m: 11060445, z: 6128820, sun: 16757611, fogHex: 14209986, sunPos: new THREE.Vector3(-84, 17, -58), sunInt: 2.3, hemiInt: 0.62, cloud: 0.3, night: 0, exposure: 1.05, waterDim: 0.96 },
    "夕まずめ": { h: 16368777, m: 13212298, z: 5531804, sun: 16751181, fogHex: 14270382, sunPos: new THREE.Vector3(82, 13, -56), sunInt: 2.25, hemiInt: 0.55, cloud: 0.32, night: 0, exposure: 1.05, waterDim: 0.94 },
    "夜": { h: 2900568, m: 1847369, z: 727598, sun: 12375022, fogHex: 1452092, sunPos: new THREE.Vector3(34, 64, -52), sunInt: 0.85, hemiInt: 0.42, cloud: 0.18, night: 1, exposure: 1.02, waterDim: 0.62 }
  };
  const b = base[timeBand] ?? base["昼"];
  const look = {
    horizon: new THREE.Color(b.h),
    mid: new THREE.Color(b.m),
    zenith: new THREE.Color(b.z),
    sunColor: new THREE.Color(b.sun),
    sunPos: b.sunPos.clone(),
    sunInt: b.sunInt,
    hemiInt: b.hemiInt,
    fog: new THREE.Color(b.fogHex),
    fogNear: 260,
    fogFar: 720,
    cloud: b.cloud,
    night: b.night,
    exposure: b.exposure,
    waterDim: b.waterDim,
    backdropDim: 1
  };
  const gray = new THREE.Color(10465980);
  if (weather === "曇り") {
    look.horizon.lerp(gray, 0.45);
    look.mid.lerp(gray, 0.5);
    look.zenith.lerp(gray, 0.45);
    look.fog.lerp(gray, 0.5);
    look.sunInt *= 0.42;
    look.cloud = 0.9;
    look.waterDim *= 0.88;
    look.fogNear = 200;
    look.fogFar = 620;
    look.backdropDim = 0.86;
  } else if (weather === "雨") {
    look.horizon.lerp(gray, 0.6);
    look.mid.lerp(gray, 0.65);
    look.zenith.lerp(gray, 0.6);
    look.fog.lerp(gray, 0.6);
    look.sunInt *= 0.28;
    look.cloud = 1;
    look.waterDim *= 0.8;
    look.fogNear = 150;
    look.fogFar = 520;
    look.exposure *= 0.96;
    look.backdropDim = 0.72;
  } else if (weather === "霧") {
    if (look.night < 0.5)
      look.fog.lerp(gray, 0.22);
    look.horizon.lerp(look.fog, 0.6);
    look.mid.lerp(look.fog, 0.6);
    look.zenith.lerp(look.fog, 0.55);
    look.sunInt *= 0.35;
    look.cloud = 0.55;
    look.waterDim *= 0.92;
    look.fogNear = 70;
    look.fogFar = 420;
    look.backdropDim = 0.8;
  }
  return look;
}
function canvasTex(w, h, draw, rx = 1, ry = 1) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  draw(c.getContext("2d"));
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(rx, ry);
  tex.anisotropy = 4;
  return tex;
}
const woodTex = () => canvasTex(512, 512, (x) => {
  x.fillStyle = "#7a5c3e";
  x.fillRect(0, 0, 512, 512);
  const rnd = mulberry(77);
  for (let i = 0;i < 6; i++) {
    x.fillStyle = i % 2 ? "#856847" : "#71553a";
    x.fillRect(0, i * 86, 512, 83);
    x.fillStyle = "rgba(38,24,12,.9)";
    x.fillRect(0, i * 86 + 83, 512, 3);
    for (let j = 0;j < 70; j++) {
      x.strokeStyle = `rgba(${rnd() < 0.6 ? "58,38,18" : "196,158,108"},${0.1 + rnd() * 0.24})`;
      x.lineWidth = 0.8 + rnd() * 1.4;
      const gy = i * 86 + rnd() * 80;
      x.beginPath();
      x.moveTo(0, gy);
      x.bezierCurveTo(150, gy + rnd() * 8 - 4, 340, gy + rnd() * 8 - 4, 512, gy + rnd() * 6 - 3);
      x.stroke();
    }
    x.fillStyle = "rgba(30,30,34,.85)";
    [26, 486].forEach((nx) => {
      x.beginPath();
      x.arc(nx, i * 86 + 42, 4, 0, 6.29);
      x.fill();
    });
  }
}, 3, 3);
const deckTex = () => canvasTex(512, 512, (x) => {
  x.fillStyle = "#b7c2c0";
  x.fillRect(0, 0, 512, 512);
  const rnd = mulberry(2024);
  for (let i = 0;i < 9000; i++) {
    x.fillStyle = rnd() < 0.5 ? "rgba(90,108,108,.35)" : "rgba(232,240,238,.4)";
    x.fillRect(rnd() * 512, rnd() * 512, 2, 2);
  }
  x.strokeStyle = "rgba(70,88,90,.55)";
  x.lineWidth = 3;
  x.strokeRect(4, 4, 504, 504);
  x.strokeStyle = "rgba(70,88,90,.28)";
  x.lineWidth = 2;
  x.beginPath();
  x.moveTo(256, 0);
  x.lineTo(256, 512);
  x.stroke();
}, 0.45, 0.45);
const ridgeTex = (rx, ry) => canvasTex(512, 256, (x) => {
  x.fillStyle = "#aebba9";
  x.fillRect(0, 0, 512, 256);
  const rnd = mulberry(1234);
  for (let i = 0;i < 4000; i++) {
    const v = 165 + rnd() * 90;
    x.fillStyle = `rgba(${v * 0.78 | 0},${v | 0},${v * 0.82 | 0},${0.22 + rnd() * 0.38})`;
    x.fillRect(rnd() * 512, rnd() * 256, 2.2, 2.2);
  }
  for (let i = 0;i < 150; i++) {
    const px = rnd() * 512;
    x.strokeStyle = `rgba(70,92,78,${0.1 + rnd() * 0.2})`;
    x.lineWidth = 1 + rnd() * 2;
    x.beginPath();
    x.moveTo(px, rnd() * 60);
    x.quadraticCurveTo(px + rnd() * 32 - 16, 140, px + rnd() * 52 - 26, 256);
    x.stroke();
  }
}, rx, ry);
const foliageTex = () => canvasTex(256, 256, (x) => {
  x.fillStyle = "#274d31";
  x.fillRect(0, 0, 256, 256);
  const rnd = mulberry(555);
  for (let i = 0;i < 2600; i++) {
    const fx = rnd() * 256, fy = rnd() * 256, sh = rnd();
    x.strokeStyle = sh < 0.4 ? "rgba(16,38,22,.85)" : sh < 0.8 ? "rgba(44,92,52,.8)" : "rgba(96,140,84,.75)";
    x.lineWidth = 1 + rnd() * 1.2;
    x.beginPath();
    x.moveTo(fx, fy);
    x.lineTo(fx + rnd() * 6 - 3, fy + 5 + rnd() * 8);
    x.stroke();
  }
  x.globalCompositeOperation = "destination-out";
  for (let i = 0;i < 900; i++) {
    x.beginPath();
    x.ellipse(rnd() * 256, 150 + Math.pow(rnd(), 0.6) * 106, 2 + rnd() * 5, 3 + rnd() * 7, 0, 0, 6.29);
    x.fill();
  }
  for (let i = 0;i < 260; i++) {
    x.beginPath();
    x.ellipse(rnd() * 256, rnd() * 150, 1.5 + rnd() * 2.5, 2 + rnd() * 4, 0, 0, 6.29);
    x.fill();
  }
  x.globalCompositeOperation = "source-over";
}, 3, 1.6);
const bladeTex = () => canvasTex(128, 128, (x) => {
  const rnd = mulberry(99);
  for (let i = 0;i < 46; i++) {
    const gx = 8 + rnd() * 112, gh = 58 + rnd() * 66, lean = rnd() * 32 - 16;
    const grd = x.createLinearGradient(0, 128, 0, 128 - gh);
    grd.addColorStop(0, "#23402a");
    grd.addColorStop(1, rnd() < 0.3 ? "#7d9a58" : "#4d7a44");
    x.strokeStyle = grd;
    x.lineWidth = 2.4 + rnd() * 2;
    x.lineCap = "round";
    x.beginPath();
    x.moveTo(gx, 128);
    x.quadraticCurveTo(gx + lean * 0.3, 128 - gh * 0.6, gx + lean, 128 - gh);
    x.stroke();
  }
});
function puffTex(w, h, puffs, alpha, seed) {
  return canvasTex(w, h, (x) => {
    const rnd = mulberry(seed);
    for (let i = 0;i < puffs; i++) {
      const px = w * (0.14 + rnd() * 0.72), py = h * (0.34 + rnd() * 0.34), pr = h * (0.2 + rnd() * 0.22);
      const gr = x.createRadialGradient(px, py - pr * 0.25, pr * 0.08, px, py, pr);
      gr.addColorStop(0, `rgba(255,255,255,${alpha})`);
      gr.addColorStop(0.55, `rgba(246,250,252,${alpha * 0.55})`);
      gr.addColorStop(1, "rgba(240,248,252,0)");
      x.fillStyle = gr;
      x.beginPath();
      x.ellipse(px, py, pr * 1.55, pr, 0, 0, 6.29);
      x.fill();
    }
    const sh = x.createLinearGradient(0, h * 0.45, 0, h * 0.95);
    sh.addColorStop(0, "rgba(150,175,200,0)");
    sh.addColorStop(1, `rgba(150,175,200,${alpha * 0.34})`);
    x.globalCompositeOperation = "source-atop";
    x.fillStyle = sh;
    x.fillRect(0, 0, w, h);
    x.globalCompositeOperation = "source-over";
  });
}
const carbonTex = (tint) => canvasTex(128, 128, (x) => {
  x.fillStyle = tint;
  x.fillRect(0, 0, 128, 128);
  for (let i = -8;i < 16; i++) {
    x.strokeStyle = i % 2 ? "rgba(140,190,205,.20)" : "rgba(8,16,20,.35)";
    x.lineWidth = 5;
    x.beginPath();
    x.moveTo(i * 16, 0);
    x.lineTo(i * 16 + 64, 128);
    x.stroke();
    x.strokeStyle = i % 2 ? "rgba(8,16,20,.30)" : "rgba(170,205,220,.14)";
    x.beginPath();
    x.moveTo(i * 16 + 64, 0);
    x.lineTo(i * 16, 128);
    x.stroke();
  }
}, 3, 10);
const corkTex = () => canvasTex(128, 128, (x) => {
  x.fillStyle = "#c39a63";
  x.fillRect(0, 0, 128, 128);
  const rnd = mulberry(31);
  for (let i = 0;i < 1500; i++) {
    x.fillStyle = `rgba(${rnd() < 0.55 ? "122,84,44" : "232,196,140"},${0.25 + rnd() * 0.45})`;
    x.beginPath();
    x.ellipse(rnd() * 128, rnd() * 128, 1 + rnd() * 3.4, 0.8 + rnd() * 1.8, rnd() * 3, 0, 6.29);
    x.fill();
  }
}, 2, 3);
const spoolTex = () => canvasTex(128, 64, (x) => {
  x.fillStyle = "#e6dfc4";
  x.fillRect(0, 0, 128, 64);
  for (let i = 0;i < 64; i += 3) {
    x.fillStyle = "rgba(150,140,105,.5)";
    x.fillRect(0, i, 128, 1.2);
  }
}, 4, 1);
const gravelTex = () => canvasTex(256, 256, (x) => {
  x.fillStyle = "#8f8a7e";
  x.fillRect(0, 0, 256, 256);
  const rnd = mulberry(4242);
  for (let i = 0;i < 2600; i++) {
    const v = 105 + rnd() * 90;
    x.fillStyle = `rgba(${v | 0},${v * 0.97 | 0},${v * 0.88 | 0},${0.5 + rnd() * 0.5})`;
    x.beginPath();
    x.ellipse(rnd() * 256, rnd() * 256, 1.5 + rnd() * 4, 1 + rnd() * 3, rnd() * 3, 0, 6.29);
    x.fill();
  }
}, 6, 6);
const SKY_VERT = `
varying vec3 vDir;
void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const SKY_FRAG = `
varying vec3 vDir;
uniform vec3 uHorizon; uniform vec3 uMid; uniform vec3 uZenith;
uniform vec3 uSunDir; uniform vec3 uSunColor; uniform float uCloud; uniform float uNight; uniform float uTime;
float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float vnoise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1,0)), f.x), mix(hash(i + vec2(0,1)), hash(i + vec2(1,1)), f.x), f.y); }
void main(){
  vec3 d = normalize(vDir);
  float h = clamp(d.y, -0.08, 1.0);
  vec3 col = mix(uHorizon, uMid, smoothstep(-0.02, 0.16, h));
  col = mix(col, uZenith, smoothstep(0.12, 0.62, h));
  float s = max(dot(d, uSunDir), 0.0);
  col += uSunColor * pow(s, 350.0) * (2.4 - uNight * 1.5);
  col += uSunColor * pow(s, 24.0) * 0.28;
  col += uSunColor * pow(s, 4.0) * 0.10;
  if (d.y > 0.03) {
    vec2 cuv = d.xz / (d.y + 0.22);
    float cir = vnoise(cuv * vec2(1.4, 4.2) + vec2(3.7 + uTime * 0.004, 0.0)) * 0.6
              + vnoise(cuv * vec2(3.4, 9.0)) * 0.4;
    float band = smoothstep(0.58, 0.86, cir) * smoothstep(0.55, 0.16, d.y) * smoothstep(0.03, 0.12, d.y);
    vec3 cloudCol = mix(vec3(0.98, 0.98, 0.99), vec3(0.55, 0.60, 0.66), uCloud * 0.75);
    col = mix(col, cloudCol, band * (0.16 + uCloud * 0.5) * (1.0 - uNight * 0.75));
  }
  if (uNight > 0.5 && d.y > 0.05) {
    vec2 sp = floor(d.xz / max(d.y, 0.12) * 60.0);
    float star = step(0.997, hash(sp)) * smoothstep(0.05, 0.35, d.y);
    col += vec3(0.9, 0.95, 1.0) * star * 0.8;
  }
  col = mix(col, uHorizon, smoothstep(0.10, -0.04, d.y) * 0.75);
  gl_FragColor = vec4(col, 1.0);
}`;
const WATER_VERT = `
varying vec3 vWorld; varying float vH;
uniform float uTime; uniform float uFlow;
float waveH(vec2 p){
  float h = 0.0;
  h += sin(dot(p, vec2(0.32, 0.21)) + uTime * 1.05) * 0.030;
  h += sin(dot(p, vec2(-0.18, 0.44)) - uTime * 0.82) * 0.024;
  h += sin(dot(p, vec2(0.85, -0.52)) + uTime * 1.7) * 0.012;
  return h;
}
void main(){
  vec4 wp = modelMatrix * vec4(position, 1.0);
  float h = waveH(wp.xz + vec2(0.0, uTime * uFlow * 0.6));
  wp.y += h; vH = h; vWorld = wp.xyz;
  gl_Position = projectionMatrix * viewMatrix * wp;
}`;
const WATER_FRAG = `
varying vec3 vWorld; varying float vH;
uniform float uTime; uniform vec3 uSunDir; uniform vec3 uSunColor; uniform float uQuality;
uniform vec3 uShallow; uniform vec3 uMid; uniform vec3 uDeep; uniform vec3 uFogColor;
uniform float uFogNear; uniform float uFogFar;
uniform vec3 uHorizon; uniform vec3 uZenith; uniform float uFlow; uniform float uDim; uniform float uNight;
uniform vec4 uRipples[12]; uniform float uBankGap;
float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float vnoise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1,0)), f.x), mix(hash(i + vec2(0,1)), hash(i + vec2(1,1)), f.x), f.y); }
vec2 waveGrad(vec2 p){
  vec2 g = vec2(0.0); float t = uTime;
  vec2 fp = p + vec2(0.0, t * uFlow * 0.9);
  g += vec2(0.32, 0.21) * cos(dot(fp, vec2(0.32, 0.21)) + t * 1.05) * 0.015;
  g += vec2(-0.18, 0.44) * cos(dot(fp, vec2(-0.18, 0.44)) - t * 0.82) * 0.012;
  g += vec2(0.85, -0.52) * cos(dot(fp, vec2(0.85, -0.52)) + t * 1.7) * 0.007;
  g += vec2(1.9, 1.35) * cos(dot(fp, vec2(1.9, 1.35)) + t * 2.6) * 0.0062;
  g += vec2(-2.7, 1.9) * cos(dot(fp, vec2(-2.7, 1.9)) - t * 3.1) * 0.0046;
  if (uQuality > 0.5) {
    g += vec2(3.4, 2.6) * cos(dot(fp, vec2(3.4, 2.6)) + t * 3.8) * 0.0036;
  }
  if (uQuality > 1.5) {
    g += vec2(4.6, -3.4) * cos(dot(fp, vec2(4.6, -3.4)) + t * 4.3) * 0.0026;
    g += vec2(-6.2, -4.8) * cos(dot(fp, vec2(-6.2, -4.8)) - t * 5.2) * 0.0018;
    float n = vnoise(fp * 1.35 + vec2(t * 0.35, -t * 0.28));
    g += vec2(n - 0.5, vnoise(fp * 1.35 + vec2(7.3 - t * 0.3, 2.1 + t * 0.24)) - 0.5) * 0.012;
  }
  return g;
}
vec3 skyReflect(vec3 r){
  float h = clamp(r.y, 0.0, 1.0);
  vec3 col = mix(uHorizon, uZenith, smoothstep(0.0, 0.45, h));
  float s = max(dot(r, uSunDir), 0.0);
  col += uSunColor * pow(s, 90.0) * 0.45;
  col += uSunColor * pow(s, 7.0) * 0.10;
  /* 山並みの映り込み（水平線際の暗い稜線） */
  float az = atan(r.x, -r.z);
  float ridge = 0.045 + 0.055 * vnoise(vec2(az * 4.5, 1.7)) + 0.03 * vnoise(vec2(az * 11.0, 4.2));
  float mount = smoothstep(ridge, ridge - 0.035, r.y) * smoothstep(-0.02, 0.05, r.y);
  mount *= smoothstep(0.25, -0.15, r.z) * 0.85 + 0.15;
  vec3 mountCol = mix(uDeep * 0.55, uMid * 0.7, vnoise(vec2(az * 26.0, r.y * 30.0)));
  col = mix(col, mountCol, mount * 0.88);
  return col;
}
void main(){
  vec2 p = vWorld.xz;
  float dist = distance(cameraPosition, vWorld);
  float detail = clamp(exp(-dist * 0.014), 0.10, 1.0);
  vec2 g = waveGrad(p) * detail;
  /* 着水・跳ね・暴れの波紋（中心から広がる輪が法線と泡を揺らす） */
  float rippleFoam = 0.0;
  for (int i = 0; i < 12; i++) {
    vec4 rp = uRipples[i];
    float age = uTime - rp.z;
    if (rp.w <= 0.001 || age < 0.0 || age > 2.6) continue;
    vec2 dv = p - rp.xy;
    float d = length(dv) + 0.0001;
    float front = age * 2.3;
    float ring = exp(-pow((d - front) * 2.6, 2.0)) * exp(-age * 1.35) * rp.w;
    float ring2 = exp(-pow((d - front * 0.62) * 3.4, 2.0)) * exp(-age * 1.7) * rp.w * 0.6;
    g += (dv / d) * (ring * 0.055 + ring2 * 0.04) * sin((d - front) * 14.0);
    rippleFoam += (ring + ring2) * 0.5;
  }
  vec3 n = normalize(vec3(-g.x * 4.6, 1.0, -g.y * 4.6));
  vec3 viewDir = normalize(cameraPosition - vWorld);
  float ndv = max(dot(viewDir, n), 0.0);
  float fres = clamp((0.025 + 0.975 * pow(1.0 - ndv, 5.0)) * 1.55, 0.0, 1.0);
  float depthFade = smoothstep(4.0, -64.0, vWorld.z);
  vec3 body = mix(uShallow, uMid, smoothstep(0.0, 0.55, depthFade));
  body = mix(body, uDeep, smoothstep(0.5, 1.0, depthFade));
  body *= 0.92 + vH * 1.6;
  /* 渓流の瀬の泡筋 */
  if (uFlow > 0.3 && uQuality > 0.5) {
    float fn = vnoise(vec2(p.x * 2.2, p.y * 0.55 + uTime * uFlow * 1.6));
    float foam = smoothstep(0.68, 0.92, fn) * 0.5;
    body = mix(body, vec3(0.92, 0.97, 0.97), foam * uDim);
  }
  /* 岸際の泡（水際の境目をなじませる） */
  if (uQuality > 0.5 && uBankGap < 60.0) {
    float edge = smoothstep(3.2, 0.4, abs(abs(p.x) - uBankGap)) * smoothstep(-70.0, -18.0, p.y);
    float fn2 = vnoise(vec2(p.x * 1.6, p.y * 0.8 - uTime * 0.55));
    float shoreFoam = edge * smoothstep(0.52, 0.85, fn2) * 0.34;
    body = mix(body, vec3(0.90, 0.96, 0.96), shoreFoam * uDim);
  }
  vec3 refl = skyReflect(reflect(-viewDir, n));
  vec3 col = mix(body, refl, clamp(fres * 0.84 + depthFade * 0.09, 0.0, 0.92));
  /* 太陽／月のきらめき（光の道） */
  vec3 hv = normalize(viewDir + uSunDir);
  float spec = pow(max(dot(n, hv), 0.0), 80.0 + 180.0 * detail);
  float sheen = pow(max(dot(n, hv), 0.0), 48.0);
  float pathC = vWorld.z * (uSunDir.x / max(-uSunDir.z, 0.2)) * -1.0;
  float pathW = 2.2 + abs(vWorld.z) * 0.16;
  float path = exp(-pow((vWorld.x - pathC) / pathW, 2.0));
  float glitter = spec * (0.30 + 0.85 * path);
  if (uQuality > 1.5) {
    float gn = vnoise(p * (1.1 + 5.4 * detail) + vec2(uTime * 1.4, -uTime * 1.1));
    glitter *= (0.35 + 0.9 * smoothstep(0.55, 0.97, gn)) * (0.45 + 0.55 * detail);
  }
  col += uSunColor * (glitter * 0.58 + sheen * 0.09 * (0.4 + path)) * (1.0 + uNight * 0.7);
  col = mix(col, vec3(0.93, 0.97, 0.97) * uDim, clamp(rippleFoam, 0.0, 0.55));
  col *= uDim;
  /* light haze only, capped well below full fog colour: the far
     edge of the water meets the painted shore / horizon in a clean
     line, and must never wash out into a white band */
  float fogF = smoothstep(uFogNear, uFogFar, dist);
  col = mix(col, uFogColor, fogF * 0.42);
  float alpha = mix(0.80, 0.96, depthFade) + fres * 0.03;
  alpha = mix(alpha, 0.97, fogF);
  gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.97));
}`;
function buildEnvironment(spotId, kind, mode, bgSrc) {
  const look = LOOKS[spotId] ?? LOOKS.mashu;
  const rnd = mulberry(hashStr(spotId + (mode ?? "")));
  const rand = (a, b) => a + rnd() * (b - a);
  const group = new THREE.Group;
  const veg = [];
  const clouds = [];
  const birds = [];
  const treeTops = [];
  const isStream = kind === "stream";
  const onBoat = mode === "boat-half" || mode === "boat-full" || mode === "boat-offshore";
  const offshore = mode === "boat-offshore";
  const shorePush = onBoat ? 1.55 : 1;
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      uHorizon: { value: new THREE.Color(14478322) },
      uMid: { value: new THREE.Color(8368860) },
      uZenith: { value: new THREE.Color(4029122) },
      uSunDir: { value: new THREE.Vector3(-0.42, 0.5, -0.75).normalize() },
      uSunColor: { value: new THREE.Color(16773848) },
      uCloud: { value: 0.35 },
      uNight: { value: 0 },
      uTime: { value: 0 }
    },
    vertexShader: SKY_VERT,
    fragmentShader: SKY_FRAG
  });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(430, 28, 16), skyMat);
  sky.renderOrder = -3;
  group.add(sky);
  const backdropTex = new THREE.TextureLoader().load(bgSrc);
  backdropTex.colorSpace = THREE.SRGBColorSpace;
  /* Seamless panorama: the painted backdrop is one photo whose left
     and right edges do not match (every spot has foliage/foreground
     at the left edge), so plain RepeatWrapping showed a hard vertical
     cut where the texture wrapped — on wide PC screens, especially
     with the aim yawed, that seam sat inside the view as a floating
     rectangle edge. MirroredRepeatWrapping makes the wrap continuous,
     the arc is widened to 4.0 rad so the cylinder ends stay behind
     the camera, repeat -1.6 keeps the old angular scale (one photo
     width per 2.5 rad), and offset 1.3 puts the mirror seams at
     ±62° to either side, outside the normal view even with the aim
     yawed, with the photo centre (tex 0.5) facing the player. */
  backdropTex.wrapS = THREE.MirroredRepeatWrapping;
  backdropTex.wrapT = THREE.RepeatWrapping;
  backdropTex.repeat.set(-1.6, look.paintCrop);
  backdropTex.offset.set(1.3, 1 - look.paintCrop);
  backdropTex.anisotropy = 8;
  const fadeTex = canvasTex(256, 128, (x) => {
    const fg = x.createLinearGradient(0, 0, 0, 128);
    fg.addColorStop(0, "#000000");
    fg.addColorStop(0.1, "#ffffff");
    fg.addColorStop(1, "#ffffff");
    x.fillStyle = fg;
    x.fillRect(0, 0, 256, 128);
    /* also fade the far ends of the arc into the sky so no cylinder
       edge can ever show as a hard line on ultrawide screens */
    const hg = x.createLinearGradient(0, 0, 256, 0);
    hg.addColorStop(0, "#000000");
    hg.addColorStop(0.05, "#ffffff");
    hg.addColorStop(0.95, "#ffffff");
    hg.addColorStop(1, "#000000");
    x.globalCompositeOperation = "multiply";
    x.fillStyle = hg;
    x.fillRect(0, 0, 256, 128);
    x.globalCompositeOperation = "source-over";
  });
  fadeTex.wrapS = fadeTex.wrapT = THREE.ClampToEdgeWrapping;
  const backdropMat = new THREE.MeshBasicMaterial({
    map: backdropTex,
    alphaMap: fadeTex,
    transparent: true,
    side: THREE.BackSide,
    fog: false,
    depthWrite: false
  });
  const backdrop = new THREE.Mesh(new THREE.CylinderGeometry(258, 258, 138, 72, 1, true, Math.PI - 2, 4), backdropMat);
  backdrop.position.set(0, 68.6, -42);
  backdrop.renderOrder = -2;
  if (!offshore)
    group.add(backdrop);
  /* 山並みの稜線レイヤー（空気遠近）：背景パノラマと前景地形の間をなじませる */
  const ridgeMats = [];
  if (!offshore) {
    const haze = new THREE.Color(11060948);
    const ridgeLayer = (z, baseH, amp, hazeMix, opacity, seed) => {
      const seg = 96, pos = [], col = [], idx = [];
      const cTop = new THREE.Color(look.bankHigh).lerp(haze, hazeMix);
      const cBot = new THREE.Color(look.bankLow).lerp(haze, hazeMix * 0.82);
      for (let i = 0; i <= seg; i++) {
        const x = -300 + 600 * i / seg;
        const hh = Math.max(3.5, baseH + noise1(x * 0.016 + seed) * amp + noise1(x * 0.055 + seed * 2) * amp * 0.38);
        pos.push(x, hh, 0, x, -3, 0);
        const sh = 0.92 + noise1(x * 0.11 + seed) * 0.10;
        col.push(cTop.r * sh, cTop.g * sh, cTop.b * sh, cBot.r, cBot.g, cBot.b);
        if (i < seg) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
      }
      const geo = new THREE.BufferGeometry;
      geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
      geo.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
      geo.setIndex(idx);
      const mat = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true,
        opacity: look.urban ? opacity * 0.45 : opacity, depthWrite: false, fog: false });
      ridgeMats.push(mat);
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.z = z;
      mesh.renderOrder = -1;
      group.add(mesh);
    };
    if (isStream) {
      ridgeLayer(-178, 26, 13, 0.78, 0.55, 4.7);
      ridgeLayer(-128, 17, 9, 0.62, 0.62, 9.2);
    } else {
      ridgeLayer(-212, 20, 10, 0.80, 0.50, 4.7);
      ridgeLayer(-156, 12, 7, 0.64, 0.58, 9.2);
    }
  }
  const bedTex = canvasTex(512, 512, (x) => {
    const deep = `#${new THREE.Color(look.deep).getHexString()}`;
    const mid = `#${new THREE.Color(look.mid).getHexString()}`;
    const sh = `#${new THREE.Color(look.shallow).getHexString()}`;
    const gr = x.createRadialGradient(256, 256, 16, 256, 256, 256);
    gr.addColorStop(0, deep);
    gr.addColorStop(0.5, mid);
    gr.addColorStop(0.85, sh);
    gr.addColorStop(1, look.gravel ? "#a39a86" : "#86ac84");
    x.fillStyle = gr;
    x.fillRect(0, 0, 512, 512);
    const r2 = mulberry(8);
    for (let i = 0;i < 3200; i++) {
      x.fillStyle = `rgba(${r2() < 0.5 ? "255,255,240" : "8,36,46"},${r2() * 0.14})`;
      x.fillRect(r2() * 512, r2() * 512, 2, 2);
    }
    for (let i = 0;i < 380; i++) {
      const a = r2() * Math.PI * 2, rr = 185 + r2() * 66;
      x.fillStyle = `rgba(52,66,58,${0.12 + r2() * 0.25})`;
      x.beginPath();
      x.ellipse(256 + Math.cos(a) * rr, 256 + Math.sin(a) * rr, 3 + r2() * 9, 2 + r2() * 5, a, 0, 6.29);
      x.fill();
    }
  });
  const bed = new THREE.Mesh(new THREE.CircleGeometry(175, 48), new THREE.MeshStandardMaterial({ map: bedTex, roughness: 1, metalness: 0 }));
  bed.rotation.x = -Math.PI / 2;
  bed.position.set(0, offshore ? -8 : isStream ? -1.1 : -2.6, -95);
  group.add(bed);
  const waterMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    fog: false,
    uniforms: {
      uTime: { value: 0 },
      uQuality: { value: 2 },
      uSunDir: { value: new THREE.Vector3(-0.42, 0.5, -0.75).normalize() },
      uSunColor: { value: new THREE.Color(16773848) },
      uShallow: { value: new THREE.Color(look.shallow) },
      uMid: { value: new THREE.Color(look.mid) },
      uDeep: { value: new THREE.Color(look.deep) },
      uFogColor: { value: new THREE.Color(12769506) },
      uFogNear: { value: 260 },
      uFogFar: { value: 720 },
      uHorizon: { value: new THREE.Color(14478322) },
      uZenith: { value: new THREE.Color(4029122) },
      uFlow: { value: look.flow },
      uDim: { value: 1 },
      uNight: { value: 0 },
      uRipples: { value: Array.from({ length: 12 }, () => new THREE.Vector4(0, 0, -99, 0)) },
      uBankGap: { value: 999 }
    },
    vertexShader: WATER_VERT,
    fragmentShader: WATER_FRAG
  });
  const water = new THREE.Mesh(new THREE.PlaneGeometry(560, 430, 110, 90), waterMat);
  water.rotation.x = -Math.PI / 2;
  water.position.set(0, 0, -95);
  if (offshore)
    water.scale.set(1.5, 1.45, 1);
  water.renderOrder = 2;
  group.add(water);
  const bankMesh = (sx, sy, sz, seed, low, high) => {
    const geo = new THREE.SphereGeometry(1, 40, 24);
    const p = geo.attributes.position;
    const cols = [];
    const cLow = new THREE.Color(low), cHigh = new THREE.Color(high), tmp = new THREE.Color;
    for (let i = 0;i < p.count; i++) {
      const vx = p.getX(i), vy = p.getY(i), vz = p.getZ(i);
      const n = 1 + noise1(Math.atan2(vz, vx) * 4 + seed + vy * 2.2) * 0.1;
      p.setX(i, vx * n);
      p.setZ(i, vz * n);
      p.setY(i, vy + noise1(vx * 6 + seed + vz * 4) * 0.05);
      const hh = clamp(vy * 0.5 + 0.5, 0, 1);
      tmp.copy(cLow).lerp(cHigh, Math.pow(hh, 0.8));
      const sh = 0.88 + noise1(vx * 14 + vz * 11 + seed) * 0.14;
      cols.push(tmp.r * sh, tmp.g * sh, tmp.b * sh);
    }
    geo.setAttribute("color", new THREE.Float32BufferAttribute(cols, 3));
    geo.computeVertexNormals();
    const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({
      map: look.gravel ? gravelTex() : ridgeTex(7, 2),
      vertexColors: true,
      roughness: 1,
      flatShading: false,
      envMapIntensity: 0.2
    }));
    mesh.scale.set(sx, sy, sz);
    mesh.receiveShadow = true;
    return mesh;
  };
  const gap = look.bankGap * shorePush;
  waterMat.uniforms.uBankGap.value = offshore ? 999 : gap;
  const bankCenter = isStream ? gap : gap + 8;
  if (offshore) {} else if (!onBoat || isStream) {
    [-1, 1].forEach((sd) => {
      const bank = bankMesh(isStream ? 11 : 17, isStream ? 3.1 : 2.3, isStream ? 62 : 54, sd * 2.3, look.bankLow, look.bankHigh);
      bank.position.set(sd * bankCenter, isStream ? -1.45 : -1.6, -16);
      group.add(bank);
      const bank2 = bankMesh(11, 1.7, 24, sd * 5.1, look.bankLow, look.bankHigh);
      bank2.position.set(sd * (isStream ? gap - 4 : gap + 2), -1.35, 10);
      group.add(bank2);
    });
  } else {
    [-1, 1].forEach((sd) => {
      const bank = bankMesh(20, 3, 70, sd * 2.3, look.bankLow, look.bankHigh);
      bank.position.set(sd * (gap + 6), -1.6, -40);
      group.add(bank);
    });
  }
  const islands = offshore ? [] : [...look.island ? [look.island] : [], ...look.extraIslands];
  islands.forEach((isl, idx) => {
    const cone = new THREE.Mesh(new THREE.ConeGeometry(17, 11, 48, 6), new THREE.MeshStandardMaterial({ map: ridgeTex(8, 2), vertexColors: true, roughness: 1, flatShading: false, envMapIntensity: 0.25 }));
    const p = cone.geometry.attributes.position;
    const cols = [];
    const cA = new THREE.Color(look.bankHigh).lerp(new THREE.Color(16777215), 0.1);
    const cB = new THREE.Color(look.tree).lerp(new THREE.Color(16777215), 0.1);
    const cC = new THREE.Color(9677452);
    const tmp = new THREE.Color;
    for (let i = 0;i < p.count; i++) {
      const y = p.getY(i), a = Math.atan2(p.getZ(i), p.getX(i));
      const hh0 = clamp((y + 5.5) / 11, 0, 1);
      const s = (1 + noise1(a * 4.2 + idx) * 0.13 + noise1(a * 9.1) * 0.04) * (1 + 0.38 * hh0 * hh0);
      p.setX(i, p.getX(i) * s);
      p.setZ(i, p.getZ(i) * s);
      p.setY(i, y - hh0 * hh0 * hh0 * 2.4 + (y > 4 ? noise1(a * 3) * 0.5 : 0));
      const hh = clamp((y + 5.5) / 11, 0, 1);
      if (hh < 0.55)
        tmp.copy(cA).lerp(cB, hh / 0.55);
      else
        tmp.copy(cB).lerp(cC, (hh - 0.55) / 0.45);
      const sh = 0.88 + noise1(a * 16) * 0.12;
      cols.push(tmp.r * sh, tmp.g * sh, tmp.b * sh);
    }
    cone.geometry.setAttribute("color", new THREE.Float32BufferAttribute(cols, 3));
    cone.geometry.computeVertexNormals();
    cone.position.set(isl.x, 2.4, isl.z);
    cone.scale.set(1.55 * isl.s, 0.72 * isl.s, 1 * isl.s);
    group.add(cone);
  });
  const treeSpots = [];
  const bankY = (ax, z) => {
    const q = 1 - Math.pow((ax - bankCenter) / 17, 2) - Math.pow((z + 16) / 54, 2);
    return q > 0 ? -1.6 + 2.3 * Math.sqrt(q) - 0.2 : -0.4;
  };
  if (!look.urban && !offshore) {
    const bankCount = isStream ? 200 : 170;
    for (let i = 0;i < bankCount; i++) {
      const sd = i % 2 ? 1 : -1;
      const x = sd * rand(bankCenter - 13, bankCenter + 13);
      const z = rand(-78, 2);
      const y = bankY(Math.abs(x), z);
      if (y < -0.15)
        continue;
      treeSpots.push([x, y, z, rand(0.8, 1.5), 0]);
    }
    islands.forEach((isl) => {
      for (let i = 0;i < 110; i++) {
        const a = rand(0, Math.PI * 2), r = rand(0, 15);
        const x = isl.x + Math.cos(a) * r * 1.45 * isl.s;
        const z = isl.z + Math.sin(a) * r * 0.95 * isl.s;
        const y = Math.max(0.05, (8.1 - r / 17 * 11) * 0.72 * isl.s - 0.3);
        treeSpots.push([x, y, z, rand(0.5, 0.95) * isl.s, 1]);
      }
    });
  }
  if (treeSpots.length > 0) {
    const jitterCone = (radius, height, seed) => {
      const geo = new THREE.ConeGeometry(radius, height, 11, 4);
      const p = geo.attributes.position;
      for (let j = 0;j < p.count; j++) {
        const px = p.getX(j), py = p.getY(j), pz = p.getZ(j);
        const ang = Math.atan2(pz, px);
        const rr = 1 + noise1(ang * 3 + seed + py * 0.9) * 0.22;
        p.setX(j, px * rr);
        p.setZ(j, pz * rr);
        if (py < height * 0.48)
          p.setY(j, py + noise1(ang * 5 + seed) * height * 0.05);
      }
      geo.computeVertexNormals();
      return geo;
    };
    const n = treeSpots.length;
    const trunkMat = new THREE.MeshStandardMaterial({ color: 4995626, roughness: 1, envMapIntensity: 0.2 });
    const leafMat = new THREE.MeshStandardMaterial({
      map: foliageTex(),
      roughness: 1,
      alphaTest: 0.42,
      side: THREE.DoubleSide,
      envMapIntensity: 0.2
    });
    const trunks = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.13, 0.24, 1.7, 6), trunkMat, n);
    const leafs = new THREE.InstancedMesh(jitterCone(1.28, 4.6, 1.3), leafMat, n);
    const leafs2 = new THREE.InstancedMesh(jitterCone(0.94, 3.6, 4.1), leafMat, n);
    const leafs3 = new THREE.InstancedMesh(jitterCone(0.58, 2.5, 7.9), leafMat, n);
    const m = new THREE.Matrix4, q = new THREE.Quaternion, e = new THREE.Euler;
    const v = new THREE.Vector3, sc = new THREE.Vector3;
    const cDark = new THREE.Color(look.tree).lerp(new THREE.Color(16777215), 0.35);
    const cLight = new THREE.Color(look.treeAlt).lerp(new THREE.Color(16777215), 0.4);
    const cHaze = new THREE.Color(11452340);
    const col = new THREE.Color;
    treeSpots.forEach((s, idx) => {
      e.set(rand(-0.03, 0.03), rand(0, 6.28), rand(-0.03, 0.03));
      q.setFromEuler(e);
      const sy = s[3] * rand(0.9, 1.25);
      v.set(s[0], s[1] + 0.85 * sy, s[2]);
      sc.set(s[3], sy, s[3]);
      m.compose(v, q, sc);
      trunks.setMatrixAt(idx, m);
      v.set(s[0], s[1] + 3.4 * sy, s[2]);
      m.compose(v, q, sc);
      leafs.setMatrixAt(idx, m);
      v.set(s[0], s[1] + 5.1 * sy, s[2]);
      m.compose(v, q, sc);
      leafs2.setMatrixAt(idx, m);
      v.set(s[0], s[1] + 6.6 * sy, s[2]);
      m.compose(v, q, sc);
      leafs3.setMatrixAt(idx, m);
      col.copy(cDark).lerp(cLight, rnd());
      if (s[4])
        col.lerp(cHaze, 0.12);
      leafs.setColorAt(idx, col);
      leafs2.setColorAt(idx, col.clone().offsetHSL(0, 0, 0.03));
      leafs3.setColorAt(idx, col.clone().offsetHSL(0, 0, 0.06));
    });
    [trunks, leafs, leafs2, leafs3].forEach((mesh) => {
      mesh.castShadow = true;
      if (mesh.instanceColor)
        mesh.instanceColor.needsUpdate = true;
      group.add(mesh);
    });
    treeTops.push(leafs3);
  }
  if (look.palms && !offshore) {
    const palmN = 46;
    const trunkGeo = new THREE.CylinderGeometry(0.09, 0.16, 4.6, 7);
    trunkGeo.translate(0, 2.3, 0);
    const frondGeo = new THREE.ConeGeometry(1.9, 0.9, 9, 1);
    frondGeo.translate(0, 0.2, 0);
    const trunks = new THREE.InstancedMesh(trunkGeo, new THREE.MeshStandardMaterial({ color: 9073493, roughness: 1 }), palmN);
    const fronds = new THREE.InstancedMesh(frondGeo, new THREE.MeshStandardMaterial({ color: 3045956, roughness: 1, flatShading: true }), palmN);
    const m = new THREE.Matrix4, q = new THREE.Quaternion, e = new THREE.Euler;
    const v = new THREE.Vector3, sc = new THREE.Vector3;
    for (let i = 0;i < palmN; i++) {
      const isl = islands[i % islands.length] ?? { x: -44, z: -110, s: 1 };
      const a = rand(0, Math.PI * 2), r = rand(6, 15);
      const x = isl.x + Math.cos(a) * r * 1.4 * isl.s;
      const z = isl.z + Math.sin(a) * r * 0.9 * isl.s;
      const y = Math.max(0.1, (7.5 - r / 17 * 10) * 0.72 * isl.s);
      const s = rand(0.8, 1.3);
      e.set(rand(-0.14, 0.14), rand(0, 6.28), rand(-0.14, 0.14));
      q.setFromEuler(e);
      v.set(x, y, z);
      sc.set(s, s, s);
      m.compose(v, q, sc);
      trunks.setMatrixAt(i, m);
      v.set(x, y + 4.6 * s, z);
      m.compose(v, q, sc);
      fronds.setMatrixAt(i, m);
    }
    trunks.castShadow = fronds.castShadow = true;
    group.add(trunks, fronds);
  }
  if (look.urban && !offshore) {
    const cityN = 150;
    const city = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ color: 16777215, roughness: 0.85, envMapIntensity: 0.3 }), cityN);
    const m = new THREE.Matrix4, q = new THREE.Quaternion, e = new THREE.Euler;
    const v = new THREE.Vector3, sc = new THREE.Vector3;
    const cA = new THREE.Color(6123906), cB = new THREE.Color(8820902), col = new THREE.Color;
    for (let i = 0;i < cityN; i++) {
      const side = i % 2;
      const x = side === 0 ? rand(-190, -60) : rand(60, 190);
      const z = rand(-150, -40);
      const h = rand(7, 34);
      e.set(0, rand(-0.2, 0.2), 0);
      q.setFromEuler(e);
      v.set(x, h / 2 - 1, z);
      sc.set(rand(6, 15), h, rand(6, 13));
      m.compose(v, q, sc);
      city.setMatrixAt(i, m);
      city.setColorAt(i, col.copy(cA).lerp(cB, rnd()));
    }
    if (city.instanceColor)
      city.instanceColor.needsUpdate = true;
    group.add(city);
    const bridgeMat = new THREE.MeshStandardMaterial({ color: 14212834, roughness: 0.6, metalness: 0.4 });
    const deckB = new THREE.Mesh(new THREE.BoxGeometry(230, 1.6, 5), bridgeMat);
    deckB.position.set(-10, 13, -158);
    group.add(deckB);
    [-72, 52].forEach((tx) => {
      [-2.6, 2.6].forEach((tz) => {
        const tower = new THREE.Mesh(new THREE.BoxGeometry(2.2, 34, 2.2), bridgeMat);
        tower.position.set(tx, 16, -158 + tz);
        group.add(tower);
      });
      const cablePts = [];
      for (let t = 0;t <= 1.001; t += 0.05) {
        cablePts.push(new THREE.Vector3(tx - 62 + t * 124, 13 + Math.pow(Math.abs(t - 0.5) * 2, 1.7) * 19, -158));
      }
      const cable = new THREE.Line(new THREE.BufferGeometry().setFromPoints(cablePts), new THREE.LineBasicMaterial({ color: 15265522, transparent: true, opacity: 0.8 }));
      group.add(cable);
    });
  }
  if (look.torii && !offshore) {
    const red = new THREE.MeshPhysicalMaterial({ color: 12728872, roughness: 0.4, clearcoat: 0.5, envMapIntensity: 0.7 });
    const torii = new THREE.Group;
    [-2.4, 2.4].forEach((px) => {
      const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.4, 7.5, 12), red);
      pillar.position.set(px, 2.6, 0);
      pillar.castShadow = true;
      torii.add(pillar);
    });
    const top = new THREE.Mesh(new THREE.BoxGeometry(8.6, 0.55, 0.8), red);
    top.position.y = 6.6;
    top.castShadow = true;
    torii.add(top);
    const top2 = new THREE.Mesh(new THREE.BoxGeometry(7.4, 0.42, 0.65), red);
    top2.position.y = 5.9;
    torii.add(top2);
    const mid = new THREE.Mesh(new THREE.BoxGeometry(6.4, 0.4, 0.55), red);
    mid.position.y = 4.4;
    torii.add(mid);
    torii.position.set(-21, 0, -52);
    torii.rotation.y = 0.35;
    group.add(torii);
  }
  if (look.lowBridge && !offshore) {
    const conc = new THREE.MeshStandardMaterial({ color: 12172468, roughness: 0.95 });
    const deckB = new THREE.Mesh(new THREE.BoxGeometry(74, 0.7, 3.6), conc);
    deckB.position.set(0, 2.1, -74);
    deckB.castShadow = true;
    group.add(deckB);
    for (let i = -3;i <= 3; i++) {
      const pier = new THREE.Mesh(new THREE.BoxGeometry(1.1, 3.4, 3), conc);
      pier.position.set(i * 10.5, 0.4, -74);
      group.add(pier);
    }
  }
  if (look.port && !offshore) {
    const conc = new THREE.MeshStandardMaterial({ color: 10133666, roughness: 0.95 });
    const bw = new THREE.Mesh(new THREE.BoxGeometry(150, 2.2, 6), conc);
    bw.position.set(38, 0.4, -88);
    bw.rotation.y = 0.16;
    group.add(bw);
    const tetraMat = new THREE.MeshStandardMaterial({ color: 8225928, roughness: 1, flatShading: true });
    for (let i = 0;i < 46; i++) {
      const t = new THREE.Mesh(new THREE.DodecahedronGeometry(rand(1.1, 2), 0), tetraMat);
      const along = -34 + i * 3.2;
      t.position.set(38 + along * Math.cos(0.16), rand(-0.6, 0.7), -88 - along * Math.sin(0.16) + rand(-3.4, 3.4));
      t.rotation.set(rand(0, 3), rand(0, 3), rand(0, 3));
      group.add(t);
    }
    const lh = new THREE.Group;
    const lhBody = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.5, 9.5, 14), new THREE.MeshStandardMaterial({ color: 15921386, roughness: 0.6 }));
    lhBody.position.y = 5.4;
    lhBody.castShadow = true;
    lh.add(lhBody);
    const lhBand = new THREE.Mesh(new THREE.CylinderGeometry(1.32, 1.42, 1.7, 14), new THREE.MeshStandardMaterial({ color: 12728872, roughness: 0.6 }));
    lhBand.position.y = 7.6;
    lh.add(lhBand);
    const lhTop = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 0.95, 1.5, 12), new THREE.MeshStandardMaterial({ color: 2896952, roughness: 0.5, metalness: 0.4 }));
    lhTop.position.y = 10.9;
    lh.add(lhTop);
    const lhRoof = new THREE.Mesh(new THREE.ConeGeometry(1.25, 1.1, 12), new THREE.MeshStandardMaterial({ color: 12728872, roughness: 0.6 }));
    lhRoof.position.y = 12.2;
    lh.add(lhRoof);
    lh.position.set(-30, 0, -76);
    group.add(lh);
    const hullCols = [15265004, 14673642, 2906758, 15265004, 9189936];
    for (let i = 0;i < 5; i++) {
      const boat = new THREE.Group;
      const hull = new THREE.Mesh(new THREE.CylinderGeometry(2.1, 1.1, 11, 10, 1), new THREE.MeshPhysicalMaterial({ color: hullCols[i], roughness: 0.4, clearcoat: 0.5, envMapIntensity: 0.7 }));
      hull.rotation.z = Math.PI / 2;
      hull.scale.set(0.55, 1, 0.62);
      hull.position.y = 0.55;
      hull.castShadow = true;
      boat.add(hull);
      const cabin = new THREE.Mesh(new THREE.BoxGeometry(3.4, 2.1, 2.6), new THREE.MeshStandardMaterial({ color: 15790832, roughness: 0.55 }));
      cabin.position.set(-0.6, 2.05, 0);
      cabin.castShadow = true;
      boat.add(cabin);
      const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.13, 9.5, 6), new THREE.MeshStandardMaterial({ color: 4866616, roughness: 0.8 }));
      mast.position.set(1.6, 6.2, 0);
      boat.add(mast);
      const boom = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 7.5, 6), mast.material);
      boom.rotation.z = 1.05;
      boom.position.set(-0.6, 7.4, 0);
      boat.add(boom);
      boat.position.set(46 + i * 13.5, 0, -66 - i * 5.5);
      boat.rotation.y = rand(-0.35, 0.15);
      group.add(boat);
    }
    const whMat = new THREE.MeshStandardMaterial({ color: 12106944, roughness: 0.9 });
    const roofMat = new THREE.MeshStandardMaterial({ color: 5925490, roughness: 0.85 });
    for (let i = 0;i < 4; i++) {
      const wh = new THREE.Mesh(new THREE.BoxGeometry(rand(13, 19), rand(4.5, 6.5), 9), whMat);
      wh.position.set(52 + i * 21, 2.4, -96 - i * 4);
      wh.rotation.y = 0.16;
      group.add(wh);
      const roof = new THREE.Mesh(new THREE.BoxGeometry(wh.geometry.parameters.width + 1, 0.5, 10), roofMat);
      roof.position.set(wh.position.x, wh.position.y + wh.geometry.parameters.height / 2 + 0.2, wh.position.z);
      roof.rotation.y = 0.16;
      group.add(roof);
    }
    const crateMat = new THREE.MeshStandardMaterial({ color: 3828380, roughness: 0.8 });
    for (let i = 0;i < 26; i++) {
      const crate = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.85, 1.1), crateMat);
      crate.position.set(rand(30, 105), 1.9 + i % 3 * 0.86, rand(-84, -76));
      crate.rotation.y = rand(-0.3, 0.3);
      group.add(crate);
    }
  }
  if (isStream) {
    const gravel = new THREE.Mesh(new THREE.BoxGeometry(30, 0.5, 9), new THREE.MeshStandardMaterial({ map: gravelTex(), roughness: 1 }));
    gravel.position.set(0, -0.12, 7.6);
    gravel.receiveShadow = true;
    group.add(gravel);
  } else if (onBoat) {
    const outline = [
      [-2.7, 10.6],
      [-2.7, 5.2],
      [-2.66, 3.4],
      [-2.42, 2.25],
      [-1.72, 1.58],
      [-0.82, 1.3],
      [0, 1.18],
      [0.82, 1.3],
      [1.72, 1.58],
      [2.42, 2.25],
      [2.66, 3.4],
      [2.7, 5.2],
      [2.7, 10.6]
    ];
    const boat = new THREE.Group;
    const deckShape = new THREE.Shape;
    outline.forEach(([ox, oz], i) => {
      if (i === 0)
        deckShape.moveTo(ox, -oz);
      else
        deckShape.lineTo(ox, -oz);
    });
    deckShape.closePath();
    const deck = new THREE.Mesh(new THREE.ShapeGeometry(deckShape), new THREE.MeshStandardMaterial({ map: deckTex(), roughness: 0.92, envMapIntensity: 0.3 }));
    deck.rotation.x = -Math.PI / 2;
    deck.position.y = 0.58;
    deck.receiveShadow = true;
    boat.add(deck);
    const ribbon = (rows) => {
      const positions = [];
      const colors = [];
      const indices = [];
      outline.forEach(([ox, oz]) => {
        rows.forEach((row) => {
          positions.push(ox * row.xScale, row.y, oz + row.zShift);
          const c = new THREE.Color(row.color);
          colors.push(c.r, c.g, c.b);
        });
      });
      const cols = rows.length;
      for (let i = 0;i < outline.length - 1; i++) {
        for (let j = 0;j < cols - 1; j++) {
          const a = i * cols + j;
          const b = (i + 1) * cols + j;
          indices.push(a, b, a + 1, b, b + 1, a + 1);
        }
      }
      const geo = new THREE.BufferGeometry;
      geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
      geo.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
      geo.setIndex(indices);
      geo.computeVertexNormals();
      const mesh = new THREE.Mesh(geo, new THREE.MeshPhysicalMaterial({
        vertexColors: true,
        roughness: 0.38,
        clearcoat: 0.55,
        envMapIntensity: 0.75,
        side: THREE.DoubleSide
      }));
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      return mesh;
    };
    boat.add(ribbon([
      { y: 1, xScale: 1, zShift: 0, color: 15331308 },
      { y: 0.6, xScale: 0.93, zShift: 0.1, color: 14147804 }
    ]));
    boat.add(ribbon([
      { y: 1, xScale: 1, zShift: 0, color: 15922418 },
      { y: 0.42, xScale: 1.015, zShift: 0.1, color: 15659503 },
      { y: 0.3, xScale: 1.01, zShift: 0.16, color: 1920622 },
      { y: 0.14, xScale: 0.99, zShift: 0.24, color: 1920622 },
      { y: -0.38, xScale: 0.8, zShift: 0.6, color: 10466488 }
    ]));
    const sheerPts = outline.map(([ox, oz]) => new THREE.Vector3(ox, 1.02, oz));
    const cap = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(sheerPts), 64, 0.075, 10, false), new THREE.MeshStandardMaterial({ color: 1920606, roughness: 0.45, envMapIntensity: 0.6 }));
    cap.castShadow = true;
    boat.add(cap);
    const railMat = new THREE.MeshStandardMaterial({
      color: 13095384,
      roughness: 0.22,
      metalness: 1,
      envMapIntensity: 1.2
    });
    const railOutline = outline.slice(2, 11);
    const railPts = (y) => railOutline.map(([ox, oz]) => new THREE.Vector3(ox * 0.92, y, oz + 0.22));
    [1.36, 1.17].forEach((ry, ri) => {
      const rail = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(railPts(ry)), 48, ri === 0 ? 0.035 : 0.024, 8, false), railMat);
      rail.castShadow = true;
      boat.add(rail);
    });
    railOutline.forEach(([ox, oz]) => {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.38, 8), railMat);
      post.position.set(ox * 0.92, 1.18, oz + 0.22);
      post.castShadow = true;
      boat.add(post);
    });
    const hatch = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.15, 1.5), new THREE.MeshStandardMaterial({ color: 14542306, roughness: 0.6, envMapIntensity: 0.4 }));
    hatch.position.set(0, 0.66, 3.15);
    hatch.castShadow = true;
    hatch.receiveShadow = true;
    boat.add(hatch);
    const hatchLid = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.05, 1.3), new THREE.MeshStandardMaterial({ color: 9414056, roughness: 0.55 }));
    hatchLid.position.set(0, 0.76, 3.15);
    boat.add(hatchLid);
    const windlass = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.2, 0.24, 12), new THREE.MeshStandardMaterial({ color: 3951184, roughness: 0.4, metalness: 0.7 }));
    windlass.position.set(0, 0.72, 1.95);
    windlass.castShadow = true;
    boat.add(windlass);
    [-1, 1].forEach((sd) => {
      const box = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.44, 2.7), new THREE.MeshStandardMaterial({ color: 15002343, roughness: 0.55, envMapIntensity: 0.4 }));
      box.position.set(sd * 2.02, 0.8, 5.4);
      box.castShadow = true;
      box.receiveShadow = true;
      boat.add(box);
      const cushion = new THREE.Mesh(new THREE.BoxGeometry(0.99, 0.09, 2.74), new THREE.MeshStandardMaterial({ color: 2906740, roughness: 0.85 }));
      cushion.position.set(sd * 2.02, 1.06, 5.4);
      cushion.castShadow = true;
      boat.add(cushion);
    });
    group.add(boat);
    const wakeMat = new THREE.MeshBasicMaterial({ color: 15398648, transparent: true, opacity: 0.09, depthWrite: false });
    [-1, 1].forEach((sd) => {
      const wake = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 24), wakeMat);
      wake.rotation.x = -Math.PI / 2;
      wake.rotation.z = sd * 0.13;
      wake.position.set(sd * 3.6, 0.05, -5);
      wake.renderOrder = 3;
      group.add(wake);
    });
  } else {
    const deck = new THREE.Mesh(new THREE.BoxGeometry(10.5, 0.35, 7.5), new THREE.MeshStandardMaterial({ map: look.urban ? gravelTex() : woodTex(), roughness: 0.72, envMapIntensity: 0.35 }));
    deck.position.set(0, 0.32, 6.4);
    deck.receiveShadow = true;
    deck.castShadow = true;
    group.add(deck);
    const fascia = new THREE.Mesh(new THREE.BoxGeometry(10.5, 0.44, 0.18), new THREE.MeshStandardMaterial({ color: look.urban ? 8225928 : 6112816, roughness: 0.9 }));
    fascia.position.set(0, 0.26, 2.72);
    group.add(fascia);
    const postMat = new THREE.MeshStandardMaterial({ color: 6112816, roughness: 0.95 });
    [[-4.7, 3.1], [4.7, 3.1], [-4.7, 6.9], [4.7, 6.9]].forEach(([px, pz]) => {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.19, 2.4, 8), postMat);
      post.position.set(px, -0.35, pz);
      post.castShadow = true;
      group.add(post);
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.07, 8), new THREE.MeshStandardMaterial({ color: 9071688, roughness: 0.85 }));
      cap.position.set(px, 0.88, pz);
      group.add(cap);
    });
    [-1, 1].forEach((sd) => {
      const braceLen = Math.hypot(4.7, 0.95);
      const brace = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, braceLen, 7), postMat);
      brace.position.set(sd * 2.35, -0.28, 3.08);
      brace.rotation.z = sd * Math.atan2(4.7, 0.95);
      group.add(brace);
    });
    const bollardMat = new THREE.MeshStandardMaterial({ color: 3028024, roughness: 0.45, metalness: 0.65 });
    [-1, 1].forEach((sd) => {
      const bollard = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, 0.42, 10), bollardMat);
      bollard.position.set(sd * 4.15, 0.7, 3.45);
      bollard.castShadow = true;
      group.add(bollard);
      const bollardCap = new THREE.Mesh(new THREE.SphereGeometry(0.15, 10, 8), bollardMat);
      bollardCap.position.set(sd * 4.15, 0.92, 3.45);
      bollardCap.scale.y = 0.65;
      group.add(bollardCap);
    });
  }
  const rockMat = new THREE.MeshStandardMaterial({ color: look.rock, roughness: 1, flatShading: true });
  const rockN = isStream ? 42 : mode === "boat-offshore" ? 0 : onBoat ? 8 : 16;
  for (let i = 0;i < rockN; i++) {
    const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(rand(0.5, isStream ? 1.9 : 1.5), 0), rockMat);
    if (isStream) {
      const inRiver = i % 3 === 0;
      rock.position.set(inRiver ? rand(-7, 7) : (i % 2 ? 1 : -1) * rand(6.5, 12), rand(-0.5, 0.3), rand(-26, 7));
    } else if (onBoat) {
      const side = i % 2 ? 1 : -1;
      rock.position.set(side * rand(19, 32), rand(-0.4, 0.35), rand(-34, -4));
    } else {
      const side = i % 2 ? 1 : -1;
      rock.position.set(side * rand(6.8, 12.5), rand(-0.4, 0.35), rand(-6, 8));
    }
    rock.rotation.set(rand(0, 3), rand(0, 3), rand(0, 3));
    rock.scale.y = 0.65;
    rock.castShadow = true;
    rock.receiveShadow = true;
    group.add(rock);
  }
  /* 前景の岩（画面の両端を締めて奥行きを出す） */
  if (!onBoat && !offshore && !look.urban) {
    const fgRockMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(look.rock).offsetHSL(0, 0.02, -0.16), roughness: 1, flatShading: true });
    [-1, 1].forEach((sd) => {
      for (let i = 0; i < 3; i++) {
        const rad = rand(0.9, 1.9) * (i === 0 ? 1.35 : 1);
        const g = new THREE.IcosahedronGeometry(rad, 1);
        const pa = g.attributes.position;
        const seedOff = rand(0, 20);
        for (let k = 0; k < pa.count; k++) {
          const vx = pa.getX(k), vy = pa.getY(k), vz = pa.getZ(k);
          const n = 0.88 + 0.20 * Math.abs(Math.sin(vx * 3.1 + vy * 4.3 + vz * 2.6 + seedOff));
          pa.setXYZ(k, vx * n, vy * n * 0.62, vz * n);
        }
        g.computeVertexNormals();
        const rock = new THREE.Mesh(g, fgRockMat);
        rock.position.set(sd * rand(6.9, 9.6), rand(-0.55, -0.1), 3.6 - i * rand(2.6, 4.2));
        rock.rotation.set(rand(0, 3), rand(0, 3), rand(0, 3));
        rock.castShadow = true;
        rock.receiveShadow = true;
        group.add(rock);
      }
    });
  }
  if (look.reeds > 0.05 && !onBoat) {
    const reedN = Math.round(150 * look.reeds);
    const stems = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.016, 0.026, 1.5, 5), new THREE.MeshStandardMaterial({ color: 16777215, roughness: 1, envMapIntensity: 0.2 }), reedN);
    const heads = new THREE.InstancedMesh(new THREE.CapsuleGeometry(0.045, 0.22, 3, 7), new THREE.MeshStandardMaterial({ color: 7031340, roughness: 1 }), reedN);
    const m = new THREE.Matrix4, q = new THREE.Quaternion, e = new THREE.Euler;
    const v = new THREE.Vector3, sc = new THREE.Vector3;
    const reedX = isStream ? gap - 4.5 : 8.6;
    for (let i = 0;i < reedN; i++) {
      const sd = i % 2 ? 1 : -1;
      const rx = sd * rand(reedX - 1.6, reedX + 2.2), rz = rand(-14, 8.5), s = rand(0.75, 1.35);
      e.set(rand(-0.09, 0.09), rand(0, 6.28), rand(-0.09, 0.09));
      q.setFromEuler(e);
      v.set(rx, 0.62 * s, rz);
      sc.set(s, s, s);
      m.compose(v, q, sc);
      stems.setMatrixAt(i, m);
      stems.setColorAt(i, new THREE.Color(5077566).offsetHSL(rand(-0.02, 0.03), 0, rand(-0.05, 0.06)));
      const hs = i % 3 === 0 ? s : 0.0001;
      v.set(rx, 1.42 * s, rz);
      sc.set(hs, hs, hs);
      m.compose(v, q, sc);
      heads.setMatrixAt(i, m);
    }
    if (stems.instanceColor)
      stems.instanceColor.needsUpdate = true;
    stems.castShadow = true;
    group.add(stems, heads);
    veg.push(stems, heads);
  }
  if (!look.urban && !onBoat) {
    const grassN = 380;
    const grass = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.85, 0.62), new THREE.MeshStandardMaterial({ map: bladeTex(), alphaTest: 0.38, side: THREE.DoubleSide, roughness: 1, envMapIntensity: 0.2 }), grassN);
    const m = new THREE.Matrix4, q = new THREE.Quaternion, e = new THREE.Euler;
    const v = new THREE.Vector3, sc = new THREE.Vector3;
    const gx0 = isStream ? gap - 5 : 6.6;
    for (let i = 0;i < grassN; i++) {
      const sd = i % 2 ? 1 : -1;
      let gz = rand(-18, 9.5);
      const gx = sd * rand(gx0, gx0 + 9);
      if (Math.abs(gx) < 7.2 && gz > 2.4)
        gz = rand(-18, 2.2);
      e.set(0, rand(0, Math.PI), 0);
      q.setFromEuler(e);
      const s = rand(0.8, 1.9);
      v.set(gx, 0.26 * s, gz);
      sc.set(s, s, s);
      m.compose(v, q, sc);
      grass.setMatrixAt(i, m);
      grass.setColorAt(i, new THREE.Color(16777215).offsetHSL(rand(-0.02, 0.02), 0, rand(-0.16, 0.05)));
    }
    if (grass.instanceColor)
      grass.instanceColor.needsUpdate = true;
    group.add(grass);
    veg.push(grass);
    const bushGeo = new THREE.IcosahedronGeometry(1, 2);
    const bp = bushGeo.attributes.position;
    for (let i = 0;i < bp.count; i++) {
      const bx = bp.getX(i), by = bp.getY(i), bz = bp.getZ(i);
      const bn = 1 + noise1(Math.atan2(bz, bx) * 3.4 + by * 2.6) * 0.24;
      bp.setXYZ(i, bx * bn, by * bn * 0.72, bz * bn);
    }
    bushGeo.computeVertexNormals();
    const bushN = 60;
    const bushes = new THREE.InstancedMesh(bushGeo, new THREE.MeshStandardMaterial({ color: 16777215, roughness: 1, flatShading: true, envMapIntensity: 0.2 }), bushN);
    const bDark = new THREE.Color(look.bankHigh), bLight = new THREE.Color(look.treeAlt), bCol = new THREE.Color;
    for (let i = 0;i < bushN; i++) {
      const sd = i % 2 ? 1 : -1;
      const px = sd * rand(bankCenter - 12, bankCenter + 10), pz = rand(-34, 8);
      e.set(0, rand(0, 6.28), 0);
      q.setFromEuler(e);
      const bs = rand(0.7, 1.9);
      v.set(px, Math.max(0.1, bankY(Math.abs(px), pz)) + 0.3 * bs, pz);
      sc.set(bs, bs, bs);
      m.compose(v, q, sc);
      bushes.setMatrixAt(i, m);
      bushes.setColorAt(i, bCol.copy(bDark).lerp(bLight, rnd()));
    }
    if (bushes.instanceColor)
      bushes.instanceColor.needsUpdate = true;
    bushes.castShadow = true;
    bushes.receiveShadow = true;
    group.add(bushes);
    veg.push(bushes);
  }
  const streakN = offshore ? 0 : 80;
  const streaks = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ color: 1325102, transparent: true, opacity: 0.15, depthWrite: false }), streakN);
  {
    const m = new THREE.Matrix4, q = new THREE.Quaternion, e = new THREE.Euler;
    const v = new THREE.Vector3, sc = new THREE.Vector3;
    for (let i = 0;i < streakN; i++) {
      const isl = islands.length > 0 && i > 58 ? islands[i % islands.length] : null;
      const px = isl ? isl.x + rand(-22, 22) : (i % 2 ? 1 : -1) * rand(bankCenter - 15, bankCenter - 10);
      const pz = isl ? isl.z + rand(6, 22) : rand(-36, 4);
      e.set(-Math.PI / 2, 0, rand(-0.06, 0.06));
      q.setFromEuler(e);
      v.set(px, 0.045, pz);
      sc.set(rand(0.5, 1.4), rand(3.5, 9), 1);
      m.compose(v, q, sc);
      streaks.setMatrixAt(i, m);
    }
  }
  streaks.renderOrder = 3;
  group.add(streaks);
  const cloudTexs = [puffTex(256, 128, 16, 0.95, 11), puffTex(256, 128, 12, 0.9, 22), puffTex(256, 128, 20, 0.92, 33)];
  for (let i = 0;i < 10; i++) {
    const cloudOpacity = rand(0.55, 0.88);
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({
      map: cloudTexs[i % 3],
      transparent: true,
      opacity: cloudOpacity,
      depthWrite: false,
      fog: false
    }));
    sp.userData.baseOpacity = cloudOpacity;
    const w = rand(46, 96);
    sp.scale.set(w, w * rand(0.3, 0.42), 1);
    sp.position.set(rand(-190, 190), rand(48, 88), rand(-235, -115));
    group.add(sp);
    clouds.push(sp);
  }
  const birdMat = new THREE.MeshBasicMaterial({ color: 2899530, side: THREE.DoubleSide, transparent: true, opacity: 0.75, fog: false });
  for (let i = 0;i < 7; i++) {
    const bird = new THREE.Group;
    [-1, 1].forEach((sd) => {
      const wingGeo = new THREE.BufferGeometry;
      wingGeo.setAttribute("position", new THREE.BufferAttribute(new Float32Array([
        0,
        0,
        0.28,
        sd * 1.5,
        0,
        -0.1,
        0,
        0,
        -0.34
      ]), 3));
      wingGeo.computeVertexNormals();
      const wing = new THREE.Mesh(wingGeo, birdMat);
      wing.userData.side = sd;
      bird.add(wing);
    });
    bird.position.set(rand(-150, 150), rand(34, 54), rand(-180, -125));
    bird.scale.setScalar(rand(0.9, 1.5));
    bird.userData.speed = rand(2.2, 3.6);
    bird.userData.phase = rand(0, 6.28);
    group.add(bird);
    birds.push(bird);
  }
  return { group, veg, clouds, birds, treeTops, waterMat, skyMat, backdropMat, ridgeMats };
}
function disposeObject(root) {
  root.traverse((o) => {
    const mesh = o;
    if (mesh.geometry)
      mesh.geometry.dispose();
    const mat = mesh.material;
    if (Array.isArray(mat))
      mat.forEach((mm) => disposeMaterial(mm));
    else if (mat)
      disposeMaterial(mat);
  });
}
function disposeMaterial(mat) {
  const anyMat = mat;
  if (anyMat.map)
    anyMat.map.dispose();
  if (anyMat.alphaMap)
    anyMat.alphaMap.dispose();
  mat.dispose();
}
const ROD_RANK_LEN = [0.94, 1, 1.07, 1.13, 1.2];
const ROD_RANK_THICK = [0.85, 1, 1.16, 1.28, 1.8];
const ROD_RANK_GUIDE = [0.9, 1, 1.12, 1.22, 1.6];
const ROD_RANK_BLANK = ["#33414b", "#14423e", "#3a2430", "#17171f", "#101826"];
const ROD_RANK_TRIM = [9085864, 3064998, 15250506, 15250506, 14042419];
const ROD_LOOKS = {
  "rod-starter": { blank: "#3d4a42", trim: 10467012 },
  "rod-chimano-ls": { blank: "#1d3a5c", trim: 5752040 },
  "rod-abugaru-cb": { blank: "#5a4632", trim: 13214286, grip: "cork", len: 0.97, thick: 1.05 },
  "rod-daiwai-rg": { blank: "#14423e", trim: 3064998 },
  "rod-tenryu-sr": { blank: "#2c3e50", trim: 10474734, len: 1.05, thick: 0.88 },
  "rod-major-lake": { blank: "#274156", trim: 8045785 },
  "rod-tenryu-surf": { blank: "#243447", trim: 15235642, len: 1.22, thick: 0.95 },
  "rod-chimano-xt": { blank: "#1c1c24", trim: 14042419 },
  "rod-gamakachi-gx": { blank: "#232a20", trim: 15250506, thick: 1.25 },
  "rod-daiwai-crimson": { blank: "#6e1420", trim: 15250506 },
  "rod-megabassun-f5": { blank: "#14141c", trim: 15250506 },
  "rod-chimano-nr": { blank: "#1a2436", trim: 13095384, len: 1.18 },
  "rod-gamakachi-flag": { blank: "#201812", trim: 15250506, grip: "cork", thick: 1.35 },
  "rod-maguro": { blank: "#0e1626", trim: 14042419, len: 1.2, thick: 1.85, guide: 1.65 },
  "fly-starter": { blank: "#4a5a3a", trim: 10467012 },
  "fly-major-4": { blank: "#3a4a5c", trim: 8045785 },
  "fly-abugaru-3": { blank: "#5c4a34", trim: 13214286, len: 0.86 },
  "fly-tenryu-5": { blank: "#2e4a3e", trim: 3064998 },
  "fly-daiwai-5": { blank: "#2c5a34", trim: 11059798 },
  "fly-chimano-6": { blank: "#26324a", trim: 5752040, thick: 1.1 },
  "fly-tenryu-6": { blank: "#4a1420", trim: 15250506 },
  "fly-gamakachi-5": { blank: "#2a2118", trim: 15250506 },
  "fly-megabassun-5": { blank: "#14141c", trim: 15250506 }
};
const REEL_RANK_SIZE = [0.88, 1, 1.12, 1.22, 1.58];
const REEL_RANK_ROUGH = [0.55, 0.42, 0.3, 0.2, 0.24];
const REEL_RANK_METAL = [0.15, 0.35, 0.6, 0.85, 0.8];
const REEL_RANK_BODY = [4608606, 1327694, 6126998, 1908004, 1317932];
const REEL_RANK_ACCENT = [10467012, 3064998, 14264654, 14264654, 14264654];
const REEL_LOOKS = {
  "reel-starter": { body: 5530222, accent: 10467012, size: 0.9 },
  "reel-daiwai-lt25": { body: 2779804, accent: 10474734 },
  "reel-chimano-c30": { body: 2902622, accent: 3064998 },
  "reel-major-20": { body: 6977152, accent: 13095384, size: 0.8 },
  "reel-chimano-xg30": { body: 1911868, accent: 5752040, size: 1.05 },
  "reel-daiwai-lt30": { body: 1327694, accent: 14264654 },
  "reel-abugaru-teal": { body: 1006174, accent: 3064998 },
  "reel-chimano-sw40": { body: 2372684, accent: 13095384, size: 1.18 },
  "reel-daiwai-lt40": { body: 4016726, accent: 14264654, size: 1.15 },
  "reel-tenryu-silver": { body: 11451074, accent: 6126998, size: 1.05, rough: 0.25, metal: 0.8 },
  "reel-gamakachi-sw": { body: 1911844, accent: 14264654, size: 1.25 },
  "reel-chimano-flag": { body: 2764600, accent: 14272906, size: 1.24 },
  "reel-daiwai-flag": { body: 1908004, accent: 14264654, size: 1.3 },
  "reel-megabassun-flag": { body: 1315868, accent: 14264654, size: 1.26 },
  "reel-maguro": { body: 1317932, accent: 14264654, size: 1.6, spoolWide: 1.5 }
};
function buildRod(isFly, rodRank, reelRank, rodItemId, reelItemId) {
  const ri = clamp(rodRank, 1, 5) - 1;
  const ei = clamp(reelRank, 1, 5) - 1;
  const rodLook = {
    blank: ROD_RANK_BLANK[ri],
    trim: ROD_RANK_TRIM[ri],
    grip: isFly ? "cork" : "eva",
    len: ROD_RANK_LEN[ri],
    thick: ROD_RANK_THICK[ri],
    guide: ROD_RANK_GUIDE[ri],
    ...rodItemId ? ROD_LOOKS[rodItemId] : undefined
  };
  const reelLook = {
    body: REEL_RANK_BODY[ei],
    accent: isFly ? rodLook.trim : REEL_RANK_ACCENT[ei],
    size: REEL_RANK_SIZE[ei],
    rough: REEL_RANK_ROUGH[ei],
    metal: REEL_RANK_METAL[ei],
    spoolWide: 1,
    ...!isFly && reelItemId ? REEL_LOOKS[reelItemId] : undefined
  };
  const tunaRod = ri === 4 && !isFly;
  const tunaReel = ei === 4 && !isFly;
  const group = new THREE.Group;
  const blankMat = new THREE.MeshPhysicalMaterial({
    map: carbonTex(rodLook.blank),
    roughness: [0.45, 0.38, 0.3, 0.22, 0.28][ri],
    metalness: 0.25,
    clearcoat: [0.4, 0.6, 0.8, 0.95, 0.8][ri],
    clearcoatRoughness: 0.22,
    envMapIntensity: 1.1
  });
  const accentMat = new THREE.MeshPhysicalMaterial({
    color: rodLook.trim,
    roughness: 0.32,
    metalness: 0.35,
    clearcoat: 0.7,
    clearcoatRoughness: 0.3,
    envMapIntensity: 0.9
  });
  const corkMat = new THREE.MeshStandardMaterial({ map: corkTex(), roughness: 0.92, envMapIntensity: 0.25 });
  const gripMat = rodLook.grip === "cork" ? corkMat : new THREE.MeshStandardMaterial({ color: 2303532, roughness: 0.85, envMapIntensity: 0.3 });
  const metalMat = new THREE.MeshStandardMaterial({ color: 13095384, roughness: 0.22, metalness: 1, envMapIntensity: 1.25 });
  const goldMat = new THREE.MeshStandardMaterial({
    color: reelLook.accent,
    roughness: reelLook.rough * 0.8,
    metalness: Math.max(0.65, reelLook.metal),
    envMapIntensity: 1.3
  });
  const darkMat = new THREE.MeshPhysicalMaterial({
    color: reelLook.body,
    roughness: reelLook.rough,
    metalness: reelLook.metal,
    clearcoat: reelLook.metal * 0.8,
    clearcoatRoughness: 0.35,
    envMapIntensity: 1
  });
  const ceramicMat = new THREE.MeshStandardMaterial({ color: 2896956, roughness: 0.18, metalness: 0.1, envMapIntensity: 1.1 });
  const gripScale = Math.pow(rodLook.thick, 0.7);
  const gripLen = (isFly ? 0.34 : 0.42) * (tunaRod ? 1.3 : Math.sqrt(rodLook.len));
  const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.0165 * gripScale, 0.0195 * gripScale, gripLen, 14), gripMat);
  grip.rotation.x = Math.PI / 2;
  grip.position.z = 0.05;
  group.add(grip);
  if (!isFly) {
    const fore = new THREE.Mesh(new THREE.CylinderGeometry(0.0155 * gripScale, 0.0165 * gripScale, 0.09 * (tunaRod ? 1.5 : 1), 14), rodLook.grip === "cork" ? gripMat : corkMat);
    fore.rotation.x = Math.PI / 2;
    fore.position.z = -0.215;
    group.add(fore);
  }
  const butt = new THREE.Mesh(new THREE.CylinderGeometry(0.023 * gripScale * (tunaRod ? 1.35 : 1), 0.025 * gripScale * (tunaRod ? 1.35 : 1), 0.045 * (tunaRod ? 1.7 : 1), 14), tunaRod ? metalMat : darkMat);
  butt.rotation.x = Math.PI / 2;
  butt.position.z = isFly ? 0.235 : 0.275;
  group.add(butt);
  const buttRing = new THREE.Mesh(new THREE.TorusGeometry(0.0235 * gripScale, 0.0028, 8, 20), goldMat);
  buttRing.position.z = isFly ? 0.213 : 0.253;
  group.add(buttRing);
  const seat = new THREE.Mesh(new THREE.CylinderGeometry(0.021 * gripScale, 0.021 * gripScale, 0.115 * (tunaRod ? 1.35 : 1), 14), darkMat);
  seat.rotation.x = Math.PI / 2;
  seat.position.z = isFly ? 0.16 : -0.135;
  group.add(seat);
  (isFly ? [0.11, 0.21] : [-0.185, -0.085]).forEach((z) => {
    const hood = new THREE.Mesh(new THREE.CylinderGeometry(0.0245 * gripScale, 0.0245 * gripScale, 0.02, 14), metalMat);
    hood.rotation.x = Math.PI / 2;
    hood.position.z = z;
    group.add(hood);
  });
  let handle = null;
  let spool = null;
  if (isFly) {
    const reel = new THREE.Group;
    reel.position.set(0, -0.062, 0.16);
    reel.scale.setScalar(reelLook.size);
    const foot = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.04, 0.07), darkMat);
    foot.position.y = 0.045;
    reel.add(foot);
    spool = new THREE.Group;
    const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.052, 0.016, 28), darkMat);
    disc.rotation.z = Math.PI / 2;
    spool.add(disc);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.052, 0.004, 8, 32), goldMat);
    rim.rotation.y = Math.PI / 2;
    rim.position.x = 0.009;
    spool.add(rim);
    const lineWrap = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.02, 24), new THREE.MeshStandardMaterial({ color: 14207370, roughness: 0.7 }));
    lineWrap.rotation.z = Math.PI / 2;
    spool.add(lineWrap);
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.03, 12), goldMat);
    hub.rotation.z = Math.PI / 2;
    spool.add(hub);
    reel.add(spool);
    handle = new THREE.Group;
    handle.position.x = 0.016;
    const knob = new THREE.Mesh(new THREE.CapsuleGeometry(0.008, 0.016, 4, 10), darkMat);
    knob.rotation.z = Math.PI / 2;
    knob.position.set(0.012, 0.034, 0);
    handle.add(knob);
    reel.add(handle);
    group.add(reel);
  } else {
    const reel = new THREE.Group;
    reel.position.set(0, -0.082 - (reelLook.size - 1) * 0.035, -0.135);
    reel.scale.setScalar(1.12 * reelLook.size);
    const foot = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.052, 0.085), darkMat);
    foot.position.set(0, 0.058, 0.005);
    reel.add(foot);
    const stem = new THREE.Mesh(new THREE.BoxGeometry(0.013, 0.045, 0.03), darkMat);
    stem.position.set(0, 0.03, 0.012);
    stem.rotation.x = 0.25;
    reel.add(stem);
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.043, 18, 14), darkMat);
    body.scale.set(0.72, 1.02, 1.28);
    reel.add(body);
    const sidePlate = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.034, 0.01, 20), goldMat);
    sidePlate.rotation.z = Math.PI / 2;
    sidePlate.position.set(0.03, -0.004, 0.012);
    reel.add(sidePlate);
    const rotor = new THREE.Mesh(new THREE.CylinderGeometry(0.047, 0.04, 0.02, 20), darkMat);
    rotor.rotation.x = Math.PI / 2;
    rotor.position.set(0, 0.01, -0.038);
    reel.add(rotor);
    spool = new THREE.Group;
    spool.position.set(0, 0.01, -0.058);
    spool.scale.set(1, 1, reelLook.spoolWide);
    const spoolCore = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.036, 22), goldMat);
    spoolCore.rotation.x = Math.PI / 2;
    spool.add(spoolCore);
    const spoolLine = new THREE.Mesh(new THREE.CylinderGeometry(0.0375, 0.0375, 0.027, 22), new THREE.MeshStandardMaterial({ map: spoolTex(), roughness: 0.55, envMapIntensity: 0.5 }));
    spoolLine.rotation.x = Math.PI / 2;
    spool.add(spoolLine);
    const lip = new THREE.Mesh(new THREE.TorusGeometry(0.0395, 0.0038, 10, 28), goldMat);
    lip.position.z = -0.017;
    spool.add(lip);
    const skirt = new THREE.Mesh(new THREE.CylinderGeometry(0.041, 0.044, 0.01, 22), darkMat);
    skirt.rotation.x = Math.PI / 2;
    skirt.position.z = 0.02;
    spool.add(skirt);
    const dragKnob = new THREE.Mesh(new THREE.CylinderGeometry(0.021, 0.023, 0.016, 18), darkMat);
    dragKnob.rotation.x = Math.PI / 2;
    dragKnob.position.z = -0.027;
    spool.add(dragKnob);
    const dragCap = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.013, 0.006, 18), tunaReel ? new THREE.MeshStandardMaterial({ color: 14042419, roughness: 0.3, metalness: 0.6, envMapIntensity: 1.1 }) : goldMat);
    dragCap.rotation.x = Math.PI / 2;
    dragCap.position.z = -0.037;
    spool.add(dragCap);
    reel.add(spool);
    const bail = new THREE.Mesh(new THREE.TorusGeometry(0.054, 0.0032, 8, 26, Math.PI * 1.3), metalMat);
    bail.position.set(0, 0.01, -0.052);
    bail.rotation.z = 0.45;
    reel.add(bail);
    [-1, 1].forEach((sd) => {
      const armB = new THREE.Mesh(new THREE.BoxGeometry(0.01, 0.034, 0.016), darkMat);
      armB.position.set(sd * 0.047, 0.004, -0.04);
      armB.rotation.z = sd * 0.35;
      reel.add(armB);
    });
    const roller = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.014, 12), goldMat);
    roller.rotation.z = Math.PI / 2;
    roller.position.set(0.052, 0.03, -0.048);
    reel.add(roller);
    handle = new THREE.Group;
    handle.position.set(0.04, -0.006, 0.014);
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.03, 10), metalMat);
    shaft.rotation.z = Math.PI / 2;
    shaft.position.x = 0.012;
    handle.add(shaft);
    const armLen = tunaReel ? 1.4 : 1;
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.007, 0.082 * armLen, 0.016), darkMat);
    arm.position.set(0.026, -0.034 * armLen, 0);
    arm.rotation.x = 0.12;
    handle.add(arm);
    const knob = new THREE.Mesh(new THREE.CapsuleGeometry(0.0145 * (tunaReel ? 1.55 : 1), 0.03 * (tunaReel ? 1.5 : 1), 4, 12), darkMat);
    knob.rotation.z = Math.PI / 2;
    knob.position.set(0.048, -0.074 * armLen, 0.004);
    handle.add(knob);
    const knobCap = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.005, 12), goldMat);
    knobCap.rotation.z = Math.PI / 2;
    knobCap.position.set(0.072, -0.074 * armLen, 0.004);
    handle.add(knobCap);
    reel.add(handle);
    group.add(reel);
  }
  const joints = [];
  const segLens = (isFly ? [0.56, 0.54, 0.52, 0.48] : [0.62, 0.58, 0.54, 0.48]).map((v) => v * rodLook.len);
  const segR = (isFly ? [0.0072, 0.0058, 0.0044, 0.003] : [0.0092, 0.0072, 0.0054, 0.0038]).map((v) => v * rodLook.thick);
  let parent = group;
  let zOff = isFly ? -0.13 : -0.26;
  for (let i = 0;i < 4; i++) {
    const joint = new THREE.Group;
    joint.position.z = zOff;
    parent.add(joint);
    joints.push(joint);
    const seg = new THREE.Mesh(new THREE.CylinderGeometry(segR[i] * 0.8, segR[i], segLens[i], 12), blankMat);
    seg.rotation.x = Math.PI / 2;
    seg.position.z = -segLens[i] / 2;
    joint.add(seg);
    const wrap = new THREE.Mesh(new THREE.CylinderGeometry(segR[i] + 0.0016, segR[i] + 0.0016, 0.035, 12), accentMat);
    wrap.rotation.x = Math.PI / 2;
    wrap.position.z = -0.02;
    joint.add(wrap);
    const wrapGold = new THREE.Mesh(new THREE.CylinderGeometry(segR[i] + 0.0018, segR[i] + 0.0018, 0.006, 12), goldMat);
    wrapGold.rotation.x = Math.PI / 2;
    wrapGold.position.z = -0.041;
    joint.add(wrapGold);
    const gr = ((isFly ? 0.013 : 0.021) - i * (isFly ? 0.0018 : 0.0038)) * rodLook.guide;
    const gz = -segLens[i] * 0.82;
    const guide = new THREE.Mesh(new THREE.TorusGeometry(gr, 0.0022, 8, 20), metalMat);
    guide.position.set(0, -(gr + 0.004), gz);
    joint.add(guide);
    const ceramic = new THREE.Mesh(new THREE.TorusGeometry(gr - 0.0026, 0.0019, 8, 20), ceramicMat);
    ceramic.position.copy(guide.position);
    joint.add(ceramic);
    const footG = new THREE.Mesh(new THREE.BoxGeometry(0.0035, gr + 0.006, 0.007), metalMat);
    footG.position.set(0, -(gr + 0.004) / 2, gz);
    joint.add(footG);
    parent = joint;
    zOff = -segLens[i];
  }
  const tip = new THREE.Object3D;
  tip.position.z = zOff;
  parent.add(tip);
  const tipGuide = new THREE.Mesh(new THREE.TorusGeometry(0.0085 * rodLook.guide, 0.002 * Math.sqrt(rodLook.thick), 8, 16), metalMat);
  tipGuide.position.set(0, -0.009 * rodLook.guide, 0);
  tip.add(tipGuide);
  group.traverse((o) => {
    if (o.isMesh)
      o.castShadow = true;
  });
  return { group, joints, tip, handle, spool };
}
function buildBobber() {
  const g = new THREE.Group;
  const top = new THREE.Mesh(new THREE.SphereGeometry(0.085, 20, 14), new THREE.MeshPhysicalMaterial({ color: 15220778, roughness: 0.22, clearcoat: 0.9, clearcoatRoughness: 0.18, envMapIntensity: 1.1 }));
  top.scale.y = 1.25;
  g.add(top);
  const bottom = new THREE.Mesh(new THREE.SphereGeometry(0.083, 20, 12), new THREE.MeshPhysicalMaterial({ color: 16184038, roughness: 0.28, clearcoat: 0.8, clearcoatRoughness: 0.22, envMapIntensity: 1 }));
  bottom.scale.y = 1.1;
  bottom.position.y = -0.055;
  g.add(bottom);
  const band = new THREE.Mesh(new THREE.TorusGeometry(0.084, 0.007, 8, 24), new THREE.MeshPhysicalMaterial({ color: 1911603, roughness: 0.3, clearcoat: 0.7, envMapIntensity: 0.9 }));
  band.rotation.x = Math.PI / 2;
  band.position.y = -0.012;
  g.add(band);
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.22, 7), new THREE.MeshStandardMaterial({ color: 16764735, roughness: 0.4 }));
  stem.position.y = 0.16;
  g.add(stem);
  g.scale.setScalar(0.85);
  return g;
}
function buildLure() {
  const g = new THREE.Group;
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.09, 18, 12), new THREE.MeshPhysicalMaterial({ color: 13162718, roughness: 0.18, metalness: 0.85, clearcoat: 0.8, envMapIntensity: 1.4 }));
  body.scale.set(0.55, 0.8, 2.1);
  g.add(body);
  const back = new THREE.Mesh(new THREE.SphereGeometry(0.085, 18, 12), new THREE.MeshPhysicalMaterial({ color: 2779786, roughness: 0.25, metalness: 0.6, clearcoat: 0.8, envMapIntensity: 1.2 }));
  back.scale.set(0.5, 0.62, 2);
  back.position.y = 0.028;
  g.add(back);
  const lip = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.008, 0.07), new THREE.MeshPhysicalMaterial({ color: 15266548, roughness: 0.15, transparent: true, opacity: 0.75 }));
  lip.position.set(0, -0.035, -0.19);
  lip.rotation.x = 0.5;
  g.add(lip);
  [-0.06, 0.1].forEach((z) => {
    const hook = new THREE.Mesh(new THREE.TorusGeometry(0.028, 0.004, 6, 14, Math.PI * 1.4), new THREE.MeshStandardMaterial({ color: 10135214, roughness: 0.3, metalness: 1 }));
    hook.position.set(0, -0.085, z);
    hook.rotation.z = Math.PI * 0.8;
    g.add(hook);
  });
  const eyeMat = new THREE.MeshStandardMaterial({ color: 1316892, roughness: 0.2 });
  [-1, 1].forEach((sd) => {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.014, 10, 8), eyeMat);
    eye.position.set(sd * 0.04, 0.02, -0.13);
    g.add(eye);
  });
  g.scale.setScalar(0.9);
  return g;
}
function buildFly() {
  const g = new THREE.Group;
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.02, 0.07, 4, 10), new THREE.MeshStandardMaterial({ color: 9067564, roughness: 0.9 }));
  body.rotation.x = Math.PI / 2;
  g.add(body);
  const wingMat = new THREE.MeshStandardMaterial({
    color: 16183778,
    roughness: 0.6,
    transparent: true,
    opacity: 0.9,
    side: THREE.DoubleSide
  });
  [-1, 1].forEach((sd) => {
    const wing = new THREE.Mesh(new THREE.CircleGeometry(0.075, 12), wingMat);
    wing.scale.set(1, 0.45, 1);
    wing.position.set(sd * 0.06, 0.035, 0.01);
    wing.rotation.set(-0.7, sd * 0.5, sd * 0.4);
    g.add(wing);
  });
  const hackle = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.07, 12, 1, true), new THREE.MeshStandardMaterial({ color: 13208138, roughness: 1, side: THREE.DoubleSide, transparent: true, opacity: 0.85 }));
  hackle.position.y = -0.01;
  g.add(hackle);
  g.scale.setScalar(1.15);
  return g;
}
function buildShadow() {
  const shape = new THREE.Shape;
  shape.moveTo(0, 1);
  shape.bezierCurveTo(0.32, 0.72, 0.38, 0.25, 0.3, -0.25);
  shape.bezierCurveTo(0.24, -0.6, 0.1, -0.82, 0.05, -0.95);
  shape.lineTo(0.34, -1.35);
  shape.lineTo(0, -1.18);
  shape.lineTo(-0.34, -1.35);
  shape.lineTo(-0.05, -0.95);
  shape.bezierCurveTo(-0.1, -0.82, -0.24, -0.6, -0.3, -0.25);
  shape.bezierCurveTo(-0.38, 0.25, -0.32, 0.72, 0, 1);
  const geo = new THREE.ShapeGeometry(shape, 18);
  const mat = new THREE.MeshBasicMaterial({
    color: 401966,
    transparent: true,
    opacity: 0.55,
    depthWrite: false,
    side: THREE.DoubleSide
  });
  /* 尾びれのうねり（形状の後方ほど大きく横に振れる） */
  mat.userData.uSwim = { value: 0 };
  mat.userData.uSwimAmp = { value: 0.10 };
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uSwim = mat.userData.uSwim;
    sh.uniforms.uSwimAmp = mat.userData.uSwimAmp;
    sh.vertexShader = "uniform float uSwim; uniform float uSwimAmp; varying vec2 vLocal;\n" + sh.vertexShader.replace(
      "#include <begin_vertex>",
      `#include <begin_vertex>
       vLocal = position.xy;
       float tailW = smoothstep(0.55, -1.35, position.y);
       transformed.x += sin(uSwim + position.y * 2.1) * uSwimAmp * (0.25 + tailW);
       transformed.x += sin(uSwim * 0.5) * 0.03;`);
    /* 中心が濃く縁が薄い魚影（水中の体の厚み） */
    sh.fragmentShader = "varying vec2 vLocal;\n" + sh.fragmentShader.replace(
      "#include <color_fragment>",
      `#include <color_fragment>
       float bodyD = length(vec2(vLocal.x * 2.6, (vLocal.y + 0.12) * 0.82));
       diffuseColor.a *= clamp(1.25 - bodyD * 0.85, 0.18, 1.0);`);
  };
  const mesh = new THREE.Mesh(geo, mat);
  mesh.rotation.x = -Math.PI / 2;
  mesh.renderOrder = 3;
  const g = new THREE.Group;
  g.add(mesh);
  /* 水面側の淡い縁光（魚影の輪郭を水となじませる） */
  const rim = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({
    color: 12648447, transparent: true, opacity: 0.10, depthWrite: false,
    side: THREE.DoubleSide, blending: THREE.AdditiveBlending
  }));
  rim.rotation.x = -Math.PI / 2;
  rim.position.y = 0.014;
  rim.scale.set(1.10, 1.06, 1);
  rim.renderOrder = 2;
  g.add(rim);
  return g;
}
const QUALITY_NAMES = ["低", "中", "高"];
const ROD_BASE = { x: 0.52, y: 0.16, z: 0.06 };
const CAM_BASE = new THREE.Vector3(0, 2.35, 7.5);
/* Camera sits close to the water per mode (boat bow z=1.18, pier edge
   z=2.65, stream bank edge z=3.1) so the deck/pier/bank takes only a
   thin strip at the bottom and the rig reads near, not far away. */
const CAM_POS = {
  boat: { y: 2.08, z: 4.85 },
  pier: { y: 2.12, z: 6.0 },
  stream: { y: 2.18, z: 6.5 }
};
function Scene3D(props) {
  const hostRef = useRef(null);
  const worldRef = useRef(null);
  const propsRef = useRef(props);
  propsRef.current = props;
  const [failed, setFailed] = useState(false);
  const [qualityLabel, setQualityLabel] = useState("画質 自動（高）");
  const qualityRef = useRef({
    mode: "auto",
    level: 2,
    fpsAcc: 0,
    frames: 0,
    cool: 0,
    stable: 0
  });
  const animRef = useRef({
    elapsed: 0,
    prevPhase: "idle",
    phaseT: 0,
    castT: 1,
    castFrom: new THREE.Vector3,
    rigPos: new THREE.Vector3(0, 0, -10),
    bend: 0.1,
    swing: 0,
    fov: 62,
    lookX: 0,
    shake: 0,
    fakeDipT: 9,
    prevFake: false,
    splashTimer: 0,
    twitchT: 9,
    twitchSeq: 0,
    castLift: 0,
    rippleTimer: 0,
    approachAngle: 0,
    lightKey: "",
    shadowFrame: 0,
    reduced: false
  });
  const applyQuality = (level) => {
    const w = worldRef.current;
    const q = qualityRef.current;
    q.level = level;
    const modeName = q.mode === "auto" ? `自動（${QUALITY_NAMES[level]}）` : QUALITY_NAMES[level];
    setQualityLabel(`画質 ${modeName}`);
    if (!w)
      return;
    const dev = window.devicePixelRatio || 1;
    const dpr = level === 2 ? Math.min(dev, 1.9) : level === 1 ? Math.min(dev, 1.35) : 1;
    w.renderer.setPixelRatio(dpr);
    const host = hostRef.current;
    if (host)
      w.renderer.setSize(host.clientWidth, host.clientHeight);
    const shadowSize = level === 2 ? 1024 : 512;
    if (w.sun.shadow.mapSize.x !== shadowSize) {
      w.sun.shadow.mapSize.set(shadowSize, shadowSize);
      if (w.sun.shadow.map) {
        w.sun.shadow.map.dispose();
        w.sun.shadow.map = null;
      }
    }
    w.sun.castShadow = level > 0;
    if (w.env) {
      w.env.waterMat.uniforms.uQuality.value = level;
      w.env.veg.forEach((vm) => {
        vm.visible = level > 0;
      });
      w.env.treeTops.forEach((tt) => {
        tt.visible = level > 0;
      });
      w.env.clouds.forEach((c, i) => {
        c.visible = level > 0 || i % 2 === 0;
      });
    }
  };
  const applyQualityRef = useRef(applyQuality);
  applyQualityRef.current = applyQuality;
  const cycleQuality = () => {
    const q = qualityRef.current;
    if (q.mode === "auto") {
      q.mode = "fixed";
      applyQuality(2);
    } else if (q.level === 2)
      applyQuality(1);
    else if (q.level === 1)
      applyQuality(0);
    else {
      q.mode = "auto";
      q.cool = 2.5;
      q.stable = 0;
      applyQuality(2);
    }
    const saved = q.mode === "auto" ? "auto" : String(q.level);
    try {
      localStorage.setItem("fishing-quality", saved);
    } catch {}
    window.dispatchEvent(new CustomEvent("fishing-quality-change", { detail: saved }));
  };
  useEffect(() => {
    const onQuality = (e) => {
      const v = e.detail;
      const q = qualityRef.current;
      if (v === "auto") {
        if (q.mode === "auto")
          return;
        q.mode = "auto";
        q.cool = 2.5;
        q.stable = 0;
        applyQualityRef.current(2);
      } else if (v === "0" || v === "1" || v === "2") {
        const level = Number(v);
        if (q.mode === "fixed" && q.level === level)
          return;
        q.mode = "fixed";
        applyQualityRef.current(level);
      }
    };
    window.addEventListener("fishing-quality-change", onQuality);
    return () => window.removeEventListener("fishing-quality-change", onQuality);
  }, []);
  useEffect(() => {
    const host = hostRef.current;
    if (!host)
      return;
    let renderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
    } catch {
      setFailed(true);
      return;
    }
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.04;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    renderer.shadowMap.autoUpdate = false;
    host.appendChild(renderer.domElement);
    renderer.domElement.style.display = "block";
    renderer.domElement.style.width = "100%";
    renderer.domElement.style.height = "100%";
    const scene = new THREE.Scene;
    scene.fog = new THREE.Fog(12769506, 260, 720);
    {
      const face = (top, bottom, sunSpot) => {
        const c = document.createElement("canvas");
        c.width = c.height = 64;
        const x = c.getContext("2d");
        const gr = x.createLinearGradient(0, 0, 0, 64);
        gr.addColorStop(0, top);
        gr.addColorStop(1, bottom);
        x.fillStyle = gr;
        x.fillRect(0, 0, 64, 64);
        if (sunSpot) {
          const sg = x.createRadialGradient(20, 16, 1, 20, 16, 22);
          sg.addColorStop(0, "rgba(255,240,205,1)");
          sg.addColorStop(0.35, "rgba(255,225,170,.55)");
          sg.addColorStop(1, "rgba(255,225,170,0)");
          x.fillStyle = sg;
          x.fillRect(0, 0, 64, 64);
        }
        return c;
      };
      const envTex = new THREE.CubeTexture([
        face("#7fb2dc", "#3d6b74", false),
        face("#7fb2dc", "#3d6b74", false),
        face("#a8cdea", "#a8cdea", false),
        face("#2e5a66", "#1d4048", false),
        face("#8fbcdf", "#466e72", false),
        face("#6ea8d4", "#33565e", true)
      ]);
      envTex.colorSpace = THREE.SRGBColorSpace;
      envTex.needsUpdate = true;
      scene.environment = envTex;
    }
    const camera = new THREE.PerspectiveCamera(62, 1, 0.05, 700);
    camera.position.copy(CAM_BASE);
    scene.add(camera);
    const sun = new THREE.DirectionalLight(16769968, 2.75);
    sun.position.set(-46, 62, -78);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    sun.shadow.camera.left = -40;
    sun.shadow.camera.right = 40;
    sun.shadow.camera.top = 40;
    sun.shadow.camera.bottom = -40;
    sun.shadow.camera.near = 20;
    sun.shadow.camera.far = 240;
    sun.shadow.bias = -0.0006;
    sun.shadow.normalBias = 0.03;
    sun.target.position.set(0, 0, -12);
    scene.add(sun, sun.target);
    const hemi = new THREE.HemisphereLight(12376554, 3099192, 0.8);
    scene.add(hemi);
    const fill = new THREE.DirectionalLight(14216447, 0.45);
    fill.position.set(34, 22, 42);
    scene.add(fill);
    const rim = new THREE.DirectionalLight(16770747, 0.7);
    rim.position.set(-18, 14, -60);
    scene.add(rim);
    const bobber = buildBobber();
    const lure = buildLure();
    const fly = buildFly();
    scene.add(bobber, lure, fly);
    const lureWake = [-1, 1].map((sd) => {
      const wake = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 2.8), new THREE.MeshBasicMaterial({ color: 15398648, transparent: true, opacity: 0, depthWrite: false }));
      wake.rotation.x = -Math.PI / 2;
      wake.rotation.z = sd * 0.32;
      wake.renderOrder = 3;
      wake.userData.side = sd;
      scene.add(wake);
      return wake;
    });
    const shadow = buildShadow();
    const approachShadow = buildShadow();
    shadow.visible = approachShadow.visible = false;
    scene.add(shadow, approachShadow);
    const goldRing = new THREE.Mesh(new THREE.RingGeometry(0.92, 1, 48), new THREE.MeshBasicMaterial({ color: 15250506, transparent: true, opacity: 0.55, depthWrite: false, side: THREE.DoubleSide }));
    goldRing.rotation.x = -Math.PI / 2;
    goldRing.renderOrder = 4;
    goldRing.visible = false;
    scene.add(goldRing);
    /* 水面を割る背びれとV字の引き波（ファイト後半・暴れ時） */
    const finShape = new THREE.Shape;
    finShape.moveTo(-0.55, 0);
    finShape.quadraticCurveTo(-0.1, 0.62, 0.38, 0.30);
    finShape.quadraticCurveTo(0.55, 0.12, 0.62, 0);
    finShape.lineTo(-0.55, 0);
    const dorsalFin = new THREE.Mesh(new THREE.ShapeGeometry(finShape, 10),
      new THREE.MeshBasicMaterial({ color: 0x14303e, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide }));
    dorsalFin.renderOrder = 5;
    dorsalFin.visible = false;
    scene.add(dorsalFin);
    const fishWake = [-1, 1].map((sd) => {
      const wake = new THREE.Mesh(new THREE.PlaneGeometry(0.30, 3.4),
        new THREE.MeshBasicMaterial({ color: 0xeaf6f8, transparent: true, opacity: 0, depthWrite: false }));
      wake.rotation.x = -Math.PI / 2;
      wake.rotation.z = sd * 0.38;
      wake.renderOrder = 3;
      wake.userData.side = sd;
      wake.visible = false;
      scene.add(wake);
      return wake;
    });
    const LINE_PTS = 30;
    const lineGeo = new THREE.BufferGeometry;
    lineGeo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(LINE_PTS * 3), 3));
    const line = new THREE.Line(lineGeo, new THREE.LineBasicMaterial({ color: 15920344, transparent: true, opacity: 0.85 }));
    line.frustumCulled = false;
    line.renderOrder = 5;
    scene.add(line);
    const SPLASH_N = 260;
    const splashGeo = new THREE.BufferGeometry;
    const splashPos = new Float32Array(SPLASH_N * 3);
    for (let i = 0;i < SPLASH_N; i++)
      splashPos[i * 3 + 1] = -60;
    splashGeo.setAttribute("position", new THREE.BufferAttribute(splashPos, 3));
    const dropTex = canvasTex(64, 64, (x) => {
      const gr = x.createRadialGradient(32, 32, 2, 32, 32, 30);
      gr.addColorStop(0, "rgba(255,255,255,1)");
      gr.addColorStop(0.5, "rgba(230,245,250,.75)");
      gr.addColorStop(1, "rgba(220,240,250,0)");
      x.fillStyle = gr;
      x.fillRect(0, 0, 64, 64);
    });
    const splash = new THREE.Points(splashGeo, new THREE.PointsMaterial({
      size: 0.16,
      map: dropTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.92
    }));
    splash.frustumCulled = false;
    splash.renderOrder = 6;
    scene.add(splash);
    const splashVel = new Float32Array(SPLASH_N * 3);
    const splashLife = new Float32Array(SPLASH_N);
    const ripples = [];
    for (let i = 0;i < 16; i++) {
      const mesh = new THREE.Mesh(new THREE.RingGeometry(0.9, 1, 44), new THREE.MeshBasicMaterial({ color: 16777215, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide }));
      mesh.rotation.x = -Math.PI / 2;
      mesh.position.y = 0.06;
      mesh.renderOrder = 4;
      mesh.visible = false;
      scene.add(mesh);
      ripples.push({ mesh, t: 0, dur: 1, maxR: 1, op: 0.5, active: false });
    }
    const RAIN_N = 700;
    const rainGeo = new THREE.BufferGeometry;
    const rainPos = new Float32Array(RAIN_N * 3);
    const rr = mulberry(2024);
    for (let i = 0;i < RAIN_N; i++) {
      rainPos[i * 3] = (rr() - 0.5) * 60;
      rainPos[i * 3 + 1] = rr() * 26;
      rainPos[i * 3 + 2] = 6 - rr() * 55;
    }
    rainGeo.setAttribute("position", new THREE.BufferAttribute(rainPos, 3));
    const rain = new THREE.Points(rainGeo, new THREE.PointsMaterial({
      size: 0.09,
      color: 13624558,
      transparent: true,
      opacity: 0.55,
      depthWrite: false
    }));
    rain.frustumCulled = false;
    rain.visible = false;
    scene.add(rain);
    const world = {
      renderer,
      scene,
      camera,
      sun,
      hemi,
      fill,
      rim,
      env: null,
      rod: null,
      bobber,
      lure,
      fly,
      lureWake,
      shadow,
      dorsalFin,
      fishWake,
      approachShadow,
      goldRing,
      lineGeo,
      splashGeo,
      splashVel,
      splashLife,
      ripples,
      rain,
      aspect: 1
    };
    worldRef.current = world;
    animRef.current.reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const q = qualityRef.current;
    try {
      const saved = localStorage.getItem("fishing-quality");
      if (saved === "auto")
        q.mode = "auto";
      else if (saved === "0" || saved === "1" || saved === "2") {
        q.mode = "fixed";
        q.level = Number(saved);
      }
    } catch {}
    if (q.mode === "auto") {
      try {
        const gl = renderer.getContext();
        const dbg = gl.getExtension("WEBGL_debug_renderer_info");
        const name = dbg ? String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL)) : "";
        if (/swiftshader|software|llvmpipe/i.test(name))
          q.level = 0;
      } catch {}
    }
    applyQualityRef.current(q.level);
    const resize = () => {
      const { clientWidth: wpx, clientHeight: hpx } = host;
      if (wpx === 0 || hpx === 0)
        return;
      world.aspect = wpx / hpx;
      camera.aspect = world.aspect;
      camera.updateProjectionMatrix();
      renderer.setSize(wpx, hpx);
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(host);
    let raf = 0;
    let last = performance.now();
    let errored = false;
    const loop = (now) => {
      raf = requestAnimationFrame(loop);
      const dt = Math.min((now - last) / 1000, 0.05);
      last = now;
      if (errored)
        return;
      try {
        tick(world, dt);
        renderer.render(scene, camera);
      } catch (err) {
        errored = true;
        console.error("3D scene error", err);
        setFailed(true);
      }
    };
    raf = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      disposeObject(scene);
      renderer.dispose();
      host.removeChild(renderer.domElement);
      worldRef.current = null;
    };
  }, []);
  const spotId = props.spot.id;
  const spotKind = props.spot.kind;
  const mode = props.mode;
  const bgSrc = props.bgSrc;
  useEffect(() => {
    const w = worldRef.current;
    if (!w)
      return;
    if (w.env) {
      w.scene.remove(w.env.group);
      disposeObject(w.env.group);
      w.env = null;
    }
    const env = buildEnvironment(spotId, spotKind, mode, bgSrc);
    w.env = env;
    w.scene.add(env.group);
    animRef.current.lightKey = "";
    applyQualityRef.current(qualityRef.current.level);
  }, [spotId, spotKind, mode, bgSrc]);
  const isFlySpot = spotKind === "stream";
  const rodRank = props.rodRank ?? 1;
  const reelRank = props.reelRank ?? 1;
  const rodItemId = props.rodItemId;
  const reelItemId = props.reelItemId;
  useEffect(() => {
    const w = worldRef.current;
    if (!w)
      return;
    if (w.rod) {
      w.camera.remove(w.rod.group);
      disposeObject(w.rod.group);
    }
    const rod = buildRod(isFlySpot, rodRank, reelRank, rodItemId, reelItemId);
    rod.group.position.set(0.28, -0.29, -0.74);
    rod.group.rotation.set(ROD_BASE.x, ROD_BASE.y, ROD_BASE.z);
    w.camera.add(rod.group);
    w.rod = rod;
  }, [isFlySpot, rodRank, reelRank, rodItemId, reelItemId]);
  const spawnSplash = (w, pos, count, power) => {
    const arr = w.splashGeo.attributes.position.array;
    let spawned = 0;
    for (let i = 0;i < w.splashLife.length && spawned < count; i++) {
      if (w.splashLife[i] > 0)
        continue;
      w.splashLife[i] = 0.45 + Math.random() * 0.4;
      arr[i * 3] = pos.x + (Math.random() - 0.5) * 0.3 * power;
      arr[i * 3 + 1] = 0.08;
      arr[i * 3 + 2] = pos.z + (Math.random() - 0.5) * 0.3 * power;
      const a = Math.random() * Math.PI * 2;
      const sp = (0.4 + Math.random() * 1.1) * power;
      w.splashVel[i * 3] = Math.cos(a) * sp;
      w.splashVel[i * 3 + 1] = (2 + Math.random() * 2.6) * power;
      w.splashVel[i * 3 + 2] = Math.sin(a) * sp;
      spawned++;
    }
  };
  const spawnRipple = (w, x, z, maxR, dur, op) => {
    if (w.env && qualityRef.current.level > 0) {
      const u = w.env.waterMat.uniforms.uRipples.value;
      w.rippleIdx = ((w.rippleIdx ?? 0) + 1) % u.length;
      u[w.rippleIdx].set(x, z, animRef.current.elapsed, clamp(op, 0.15, 1));
    }
    const r = w.ripples.find((rp) => !rp.active) ?? w.ripples[0];
    r.active = true;
    r.t = 0;
    r.dur = dur;
    r.maxR = maxR;
    r.op = op;
    r.mesh.position.set(x, 0.06, z);
    r.mesh.visible = true;
  };
  const tick = (w, dt) => {
    const p = propsRef.current;
    const a = animRef.current;
    const env = w.env;
    a.elapsed += dt;
    const t = a.elapsed;
    const isStream = p.spot.kind === "stream";
    const onBoat = p.mode === "boat-half" || p.mode === "boat-full" || p.mode === "boat-offshore";
    const isLure = p.tackleKind === "lure" && !isStream;
    const phase = p.phase;
    const lightKey = `${p.timeBand}|${p.weather}`;
    if (env && a.lightKey !== lightKey) {
      a.lightKey = lightKey;
      const L = lightLook(p.timeBand, p.weather);
      w.sun.color.copy(L.sunColor);
      w.sun.intensity = L.sunInt;
      w.sun.position.copy(L.sunPos);
      w.hemi.intensity = L.hemiInt;
      w.fill.intensity = 0.45 * clamp(L.sunInt / 2.75, 0.18, 1);
      w.rim.intensity = 0.7 * clamp(L.sunInt / 2.75, 0.25, 1);
      w.hemi.color.copy(L.mid).lerp(new THREE.Color(16777215), 0.35);
      w.scene.fog.color.copy(L.fog);
      w.scene.fog.near = L.fogNear;
      w.scene.fog.far = L.fogFar;
      w.renderer.toneMappingExposure = L.exposure;
      const sunDir = L.sunPos.clone().normalize();
      const su = env.skyMat.uniforms;
      su.uHorizon.value.copy(L.horizon);
      su.uMid.value.copy(L.mid);
      su.uZenith.value.copy(L.zenith);
      su.uSunDir.value.copy(sunDir);
      su.uSunColor.value.copy(L.sunColor);
      su.uCloud.value = L.cloud;
      su.uNight.value = L.night;
      const wu = env.waterMat.uniforms;
      wu.uSunDir.value.copy(sunDir);
      wu.uSunColor.value.copy(L.sunColor);
      wu.uFogColor.value.copy(L.fog);
      wu.uFogNear.value = L.fogNear;
      wu.uFogFar.value = L.fogFar;
      wu.uHorizon.value.copy(L.horizon);
      wu.uZenith.value.copy(L.zenith);
      wu.uDim.value = L.waterDim;
      wu.uNight.value = L.night;
      const dim = (0.05 + 0.95 * L.waterDim * L.waterDim) * L.backdropDim;
      env.backdropMat.color.setRGB(dim, dim, dim * (L.night ? 1.12 : 1));
      (env.ridgeMats || []).forEach((m) => m.color.setRGB(dim, dim, dim * (L.night ? 1.12 : 1)));
      env.clouds.forEach((c) => {
        c.material.color.setScalar(L.night ? 0.35 : p.weather === "晴れ" ? 1 : 0.78);
      });
      env.birds.forEach((b) => {
        b.visible = L.night < 0.5 && p.weather !== "雨";
      });
      w.rain.visible = p.weather === "雨";
    }
    if (env) {
      env.waterMat.uniforms.uTime.value = t;
      env.skyMat.uniforms.uTime.value = t;
      env.clouds.forEach((c, i) => {
        c.position.x += dt * (0.55 + i * 0.06);
        if (c.position.x > 220)
          c.position.x = -220;
      });
      env.birds.forEach((bird) => {
        if (!bird.visible)
          return;
        bird.position.x += dt * bird.userData.speed;
        bird.position.y += Math.sin(t * 0.9 + bird.userData.phase) * dt * 0.7;
        if (bird.position.x > 190)
          bird.position.x = -190;
        const flap = Math.sin(t * 6.2 + bird.userData.phase) * 0.55;
        bird.children.forEach((wing) => {
          wing.rotation.z = wing.userData.side * flap;
        });
      });
    }
    if (w.rain.visible) {
      const arr = w.rain.geometry.attributes.position.array;
      for (let i = 0;i < arr.length / 3; i++) {
        arr[i * 3 + 1] -= dt * 17;
        arr[i * 3] += dt * 2.2;
        if (arr[i * 3 + 1] < 0) {
          arr[i * 3 + 1] = 24 + Math.random() * 3;
          arr[i * 3] = (Math.random() - 0.5) * 60;
        }
      }
      w.rain.geometry.attributes.position.needsUpdate = true;
    }
    if (phase !== a.prevPhase) {
      const prev = a.prevPhase;
      a.prevPhase = phase;
      a.phaseT = 0;
      if (phase === "casting") {
        a.castT = 0;
        if (w.rod)
          w.rod.tip.getWorldPosition(a.castFrom);
      }
      if (phase === "waiting" && prev === "casting") {
        spawnSplash(w, a.rigPos, 26, 0.8);
        spawnRipple(w, a.rigPos.x, a.rigPos.z, 2.6, 1.8, 0.6);
        spawnRipple(w, a.rigPos.x, a.rigPos.z, 1.5, 1.3, 0.7);
      }
      if (phase === "bite") {
        spawnSplash(w, a.rigPos, isLure ? 54 : 34, isLure ? 1.35 : 0.9);
        spawnRipple(w, a.rigPos.x, a.rigPos.z, 2.2, 1.2, 0.75);
        a.shake = Math.max(a.shake, 0.6);
      }
      if (phase === "fight" && prev !== "landing") {
        spawnSplash(w, a.rigPos, 76, 1.6);
        a.shake = Math.max(a.shake, 0.9);
      }
      if (phase === "caught") {
        const pos = new THREE.Vector3(-0.6, 0, -5.5);
        spawnSplash(w, pos, 130, 2.3);
        spawnRipple(w, pos.x, pos.z, 4.2, 2, 0.8);
        a.shake = Math.max(a.shake, 0.5);
      }
      if (phase === "escaped") {
        spawnSplash(w, a.rigPos, 34, 1);
        spawnRipple(w, a.rigPos.x, a.rigPos.z, 3, 1.6, 0.65);
      }
    }
    a.phaseT += dt;
    if (p.fakeDip && !a.prevFake)
      a.fakeDipT = 0;
    a.prevFake = p.fakeDip;
    a.fakeDipT += dt;
    if ((p.twitchSeq ?? 0) !== a.twitchSeq) {
      a.twitchSeq = p.twitchSeq ?? 0;
      a.twitchT = 0;
      spawnRipple(w, a.rigPos.x, a.rigPos.z, 1.6, 1.2, 0.6);
      spawnSplash(w, a.rigPos, 10, 0.45);
    }
    a.twitchT += dt;
    const twitchEnv = a.twitchT < 0.5 ? Math.sin(a.twitchT / 0.5 * Math.PI) : 0;
    const tensionN = clamp(p.tension / 100, 0, 1);
    const bendTarget = phase === "fight" || phase === "landing" ? Math.min(1.18, tensionN * 1.18) : phase === "bite" ? isLure ? 0.98 : 0.82 : phase === "waiting" && isLure && p.holding ? 0.24 : phase === "casting" ? isLure ? 0.95 : 0.78 : phase === "gauge" ? isLure ? 0.82 : 0.48 : phase === "caught" ? 0.35 : 0.1;
    a.bend = lerp(a.bend, bendTarget, Math.min(1, dt * (phase === "casting" ? 14 : 7)));
    /* ルアーはオーバーヘッド（上投げ）。竿は -z 方向を向き、rotation.x が
       大きいほど竿先が上がる。ゲージ中は ROD_BASE(0.52)+1.42=1.94rad で
       竿先が垂直を越えて頭上後方まで振りかぶり（画面上部を超える）、
       キャストで 0.52-0.42=0.10rad まで一気に振り下ろして竿先が前方へ伸びる。
       餌・毛バリは従来の振りのまま。 */
    const swingTarget = phase === "gauge" ? isLure ? 1.42 : -0.62 : phase === "casting" ? isLure ? -0.42 : 0.34 : 0;
    a.swing = lerp(a.swing, swingTarget, Math.min(1, dt * (phase === "casting" ? isLure ? 30 : 16 : phase === "gauge" ? 5 : 4)));
    a.castLift = lerp(a.castLift, isLure && (phase === "gauge" || phase === "casting") ? 1 : 0, Math.min(1, dt * 6));
    const lean = p.rodLean ?? 0;
    if (w.rod) {
      const g = w.rod.group;
      g.position.x = (w.aspect < 0.8 ? 0.185 : w.aspect < 1.1 ? 0.23 : 0.28) - a.castLift * 0.04;
      /* 上投げの振りかぶりではグリップ自体も頭上へ持ち上げ、体に寄せる */
      g.position.y = -0.29 + a.castLift * 0.17 + twitchEnv * 0.035 + Math.sin(t * 0.85) * 0.004 * (a.reduced ? 0 : 1);
      g.position.z = -0.74 + a.castLift * 0.1;
      g.rotation.x = ROD_BASE.x + a.swing - tensionN * 0.12 - twitchEnv * 0.2 + (a.twitchT < 0.5 ? Math.sin(a.twitchT * 30) * 0.045 * twitchEnv : 0);
      g.rotation.y = ROD_BASE.y - lean * 0.3;
      g.rotation.z = ROD_BASE.z + lean * 0.16;
      w.rod.joints.forEach((j, i) => {
        j.rotation.x = -(a.bend + twitchEnv * 0.3) * (0.15 + i * 0.1);
        j.rotation.y = lean * a.bend * 0.05 * (i + 1);
      });
      const winding = p.holding && (phase === "fight" || phase === "landing" || phase === "waiting" && isLure);
      if (winding && w.rod.handle) {
        if (isStream)
          w.rod.handle.rotation.x -= dt * 11;
        else
          w.rod.handle.rotation.x -= dt * 13;
        if (w.rod.spool) {
          if (isStream)
            w.rod.spool.rotation.x -= dt * 11;
          else
            w.rod.spool.rotation.z += dt * 9;
        }
      }
      w.camera.updateMatrixWorld();
    }
    const tipWorld = new THREE.Vector3;
    if (w.rod)
      w.rod.tip.getWorldPosition(tipWorld);
    const dist = isStream ? clamp((p.bobberX - 46) / 30, 0, 1) : clamp((p.bobberX - 44) / 36, 0, 1);
    let rigX = lerp(isStream ? -1.2 : -0.6, 2.6, dist);
    let rigZ = lerp(isStream ? -1.5 : 0.5, isStream ? -27 : -34, dist);
    /* cast direction chosen by left/right drag before the cast */
    rigX += clamp(p.aimX ?? 0, -1, 1) * (3.5 + dist * 5.5);
    if (!isStream && !isLure && (phase === "waiting" || phase === "bite")) {
      rigX = clamp(rigX + (p.rigDrift ?? 0) * 0.32, -6, 8);
    }
    if (isStream && phase === "waiting") {
      rigX += p.flyDrift * 4.5;
      rigZ += p.flyDrift * 7;
    }
    if (isLure && (phase === "waiting" || phase === "bite")) {
      const lr = p.lureRetrieve ?? 0;
      rigZ = lerp(rigZ, 2.2, lr);
      rigX = lerp(rigX, 0.9 + clamp(p.aimX ?? 0, -1, 1) * 2.2, lr * 0.6);
    }
    const fightT = clamp(p.progress / 100, 0, 1);
    const runDir = p.runDir ?? 0;
    const fishX = clamp(lerp(rigX, 0.4, fightT * 0.85) + runDir * (p.struggling ? 3.4 : 1.9), -9, 9);
    const fishZ = lerp(rigZ, -3.2, fightT);
    const dangling = phase === "idle" || phase === "gauge" || phase === "escaped";
    if (phase === "casting") {
      a.castT = Math.min(1, a.castT + dt / (isLure ? 0.58 : 0.72));
      const ct = a.castT;
      const target = new THREE.Vector3(rigX, 0, rigZ);
      const ctrl = a.castFrom.clone().lerp(target, 0.45);
      ctrl.y += isLure ? 8.5 : 6.5;
      const u = 1 - ct;
      a.rigPos.set(0, 0, 0).addScaledVector(a.castFrom, u * u).addScaledVector(ctrl, 2 * u * ct).addScaledVector(target, ct * ct);
    } else if (dangling) {
      a.rigPos.lerp(new THREE.Vector3(tipWorld.x + 0.12, tipWorld.y - 0.62, tipWorld.z), Math.min(1, dt * 9));
    } else if (phase === "fight" || phase === "landing") {
      a.rigPos.lerp(new THREE.Vector3(fishX, 0, fishZ), Math.min(1, dt * 5));
    } else if (phase === "caught") {
      a.rigPos.lerp(new THREE.Vector3(-0.6, 0.4, -5.5), Math.min(1, dt * 5));
    } else {
      a.rigPos.lerp(new THREE.Vector3(rigX, 0, rigZ), Math.min(1, dt * 3.2));
    }
    const waveY = Math.sin(t * 1.7 + a.rigPos.x) * 0.035 + Math.sin(t * 2.6 + a.rigPos.z) * 0.02;
    let bobY = waveY;
    let bobXOff = 0;
    if (phase === "waiting" && p.preBiteStyle) {
      if (p.preBiteStyle === "chon")
        bobY -= Math.max(0, Math.sin(t * 9)) * 0.09;
      else if (p.preBiteStyle === "mozo")
        bobY -= (0.5 + Math.sin(t * 2.2) * 0.5) * 0.11;
      else
        bobXOff = Math.min(0.55, a.phaseT * 0.4);
    }
    if (a.fakeDipT < 0.9 && phase === "waiting")
      bobY -= Math.sin(a.fakeDipT / 0.9 * Math.PI) * 0.13;
    if (phase === "bite") {
      const style = p.sinkStyle ?? "normal";
      const rate = style === "slow" ? 1.6 : style === "fast" ? 7 : 3.6;
      const depth = style === "slow" ? 0.34 : style === "fast" ? 0.42 : 0.38;
      bobY -= Math.min(1, a.phaseT * rate) * depth;
    }
    const rigVisible = phase !== "fight" && phase !== "landing" && phase !== "caught";
    w.bobber.visible = rigVisible && !isStream && !isLure;
    w.lure.visible = rigVisible && isLure;
    w.fly.visible = rigVisible && isStream;
    w.bobber.position.set(a.rigPos.x + bobXOff + twitchEnv * 0.18, dangling || phase === "casting" ? a.rigPos.y : bobY - twitchEnv * 0.05, a.rigPos.z);
    w.bobber.rotation.z = Math.sin(t * 1.9) * 0.08;
    w.bobber.rotation.x = Math.sin(t * 1.5 + 1) * 0.06;
    const dart = twitchEnv * (a.twitchSeq % 2 ? 0.6 : -0.6);
    w.lure.position.set(a.rigPos.x + dart, dangling || phase === "casting" ? a.rigPos.y : -0.05 + waveY * 0.5 + twitchEnv * 0.04, a.rigPos.z);
    w.lure.rotation.y = Math.atan2(w.camera.position.x - a.rigPos.x, w.camera.position.z - a.rigPos.z) + Math.PI;
    w.lure.rotation.z = (phase === "waiting" && p.holding ? Math.sin(t * 11) * 0.35 : Math.sin(t * 2) * 0.05) + twitchEnv * 0.7;
    w.fly.position.set(a.rigPos.x, dangling || phase === "casting" ? a.rigPos.y : 0.04 + waveY * 0.6, a.rigPos.z);
    w.fly.rotation.y = Math.sin(t * 0.7) * 0.6;
    const wakeOn = isLure && phase === "waiting" && (p.holding || twitchEnv > 0.1);
    w.lureWake.forEach((wake) => {
      const sd = wake.userData.side;
      wake.position.set(a.rigPos.x + sd * 0.55, 0.05, a.rigPos.z + 1.5);
      const mat = wake.material;
      mat.opacity = lerp(mat.opacity, wakeOn ? 0.34 : 0, Math.min(1, dt * 6));
    });
    const approach = p.approach ?? 0;
    if (phase === "waiting" && approach > 0.03) {
      a.approachAngle += dt * (0.7 + approach * 0.9);
      const radius = lerp(6.5, 1.1, approach);
      const sx = a.rigPos.x + Math.cos(a.approachAngle) * radius;
      const sz = a.rigPos.z + Math.sin(a.approachAngle) * radius * 0.62;
      w.approachShadow.visible = true;
      w.approachShadow.position.set(sx, 0.03, sz);
      w.approachShadow.rotation.y = -a.approachAngle + Math.PI;
      const s = lerp(0.75, 1.25, approach);
      w.approachShadow.scale.set(s, 1, s);
      const mat = w.approachShadow.children[0].material;
      mat.opacity = 0.24 + approach * 0.38;
      mat.userData.uSwim.value = t * 5.2;
      mat.userData.uSwimAmp.value = 0.09;
    } else {
      w.approachShadow.visible = false;
    }
    const inFight = (phase === "fight" || phase === "landing") && p.hooked;
    if (inFight && p.hooked) {
      const sizeScale = clamp(0.55 + 0.5 * Math.log10(Math.max(6, p.hooked.sizeCm) / 8), 0.5, 1.55);
      const s = sizeScale * (0.85 + fightT * 0.55);
      w.shadow.visible = true;
      w.shadow.position.set(fishX, 0.035, fishZ);
      w.shadow.rotation.y = Math.PI + Math.sin(t * (p.struggling ? 7 : 3.2)) * (p.struggling ? 0.5 : 0.22) + runDir * -0.5;
      w.shadow.scale.set(s, 1, s);
      const mat = w.shadow.children[0].material;
      mat.opacity = 0.42 + fightT * 0.33;
      mat.userData.uSwim.value = t * (p.struggling ? 11 : 6.5);
      mat.userData.uSwimAmp.value = p.struggling ? 0.17 : 0.10;
      /* 背びれ：寄ってきた／暴れている時だけ水面を割る */
      const finOn = clamp((fightT - 0.45) * 2.2, 0, 1) * (p.struggling ? 1 : 0.55);
      w.dorsalFin.visible = finOn > 0.03 && phase !== "landing";
      if (w.dorsalFin.visible) {
        const fs = s * 0.9;
        w.dorsalFin.position.set(fishX, 0.02 + Math.sin(t * 3.1) * 0.05, fishZ);
        w.dorsalFin.rotation.y = w.shadow.rotation.y + Math.PI / 2;
        w.dorsalFin.rotation.z = Math.sin(t * (p.struggling ? 9 : 5)) * 0.16;
        w.dorsalFin.scale.set(fs, fs * (0.7 + finOn * 0.5), 1);
        w.dorsalFin.material.opacity = 0.75 * finOn;
      }
      w.fishWake.forEach((wake) => {
        wake.visible = finOn > 0.05;
        if (!wake.visible) return;
        const sd = wake.userData.side;
        wake.position.set(fishX + sd * 0.85 * s, 0.045, fishZ + 1.55 * s);
        wake.scale.set(s, s, 1);
        wake.material.opacity = 0.20 * finOn;
      });
      const boss = p.hooked.def.rarity >= 5;
      w.goldRing.visible = boss;
      if (boss) {
        const pulse = 1.6 * s * (1 + Math.sin(t * 3) * 0.12);
        w.goldRing.position.set(fishX, 0.07, fishZ);
        w.goldRing.scale.set(pulse, pulse, 1);
      }
      a.splashTimer -= dt;
      const splashEvery = qualityRef.current.level === 0 ? 0.3 : 0.15;
      if (p.struggling && a.splashTimer <= 0) {
        a.splashTimer = splashEvery;
        spawnSplash(w, new THREE.Vector3(fishX, 0, fishZ), qualityRef.current.level === 0 ? 14 : 32, 1 + sizeScale * 0.55);
        spawnRipple(w, fishX, fishZ, 2.8 * sizeScale, 1.3, 0.7);
        a.shake = Math.max(a.shake, 0.38);
      }
      /* 取り込み：魚影が水面を割って跳ねる */
      if (phase === "landing") {
        const cyc = (a.phaseT % 1.15) / 1.15;
        const leap = Math.sin(cyc * Math.PI);
        w.shadow.position.y = 0.035 + leap * leap * 1.25 * sizeScale;
        w.shadow.rotation.x = -leap * 0.85;
        if (cyc < dt / 1.15 + 0.02 && a.splashTimer <= 0) {
          a.splashTimer = 0.5;
          spawnSplash(w, new THREE.Vector3(fishX, 0, fishZ), 44, 1.5);
          spawnRipple(w, fishX, fishZ, 3.4 * sizeScale, 1.4, 0.8);
          a.shake = Math.max(a.shake, 0.45);
        }
      } else {
        w.shadow.rotation.x = 0;
      }
    } else {
      w.shadow.visible = false;
      w.goldRing.visible = false;
      w.dorsalFin.visible = false;
      w.fishWake.forEach((wake) => wake.visible = false);
    }
    a.rippleTimer -= dt;
    if (phase === "waiting" && a.rippleTimer <= 0) {
      a.rippleTimer = p.preBiteStyle ? 0.8 : 1.7;
      spawnRipple(w, a.rigPos.x + bobXOff, a.rigPos.z, p.preBiteStyle ? 1.7 : 1.25, 1.9, p.preBiteStyle ? 0.55 : 0.38);
    }
    if (phase === "bite" && a.rippleTimer <= 0) {
      a.rippleTimer = 0.55;
      spawnRipple(w, a.rigPos.x, a.rigPos.z, 1.9, 1.1, 0.7);
    }
    /* 雨粒の波紋と、たまの魚のライズ（水面の生活感） */
    a.ambientTimer = (a.ambientTimer ?? 2) - dt;
    if (a.ambientTimer <= 0 && qualityRef.current.level > 0 && !a.reduced) {
      if (w.rain.visible) {
        a.ambientTimer = 0.14;
        spawnRipple(w, a.rigPos.x + (Math.random() - 0.5) * 16, a.rigPos.z + (Math.random() - 0.5) * 12, 0.7, 0.9, 0.30);
      } else if (phase === "waiting") {
        a.ambientTimer = 3.5 + Math.random() * 4;
        const rx = a.rigPos.x + (Math.random() - 0.5) * 20;
        const rz = a.rigPos.z + (Math.random() - 0.5) * 14;
        spawnRipple(w, rx, rz, 1.6, 1.8, 0.42);
        spawnSplash(w, new THREE.Vector3(rx, 0, rz), 5, 0.35);
      } else {
        a.ambientTimer = 1.2;
      }
    }
    {
      const end = inFight ? new THREE.Vector3(fishX, 0.05, fishZ) : new THREE.Vector3(a.rigPos.x + bobXOff, dangling || phase === "casting" ? a.rigPos.y : bobY + 0.12, a.rigPos.z);
      const sag = phase === "fight" || phase === "landing" ? Math.max(0.02, 0.55 - tensionN * 0.55) : phase === "waiting" ? isStream ? 0.35 : isLure ? p.holding ? 0.06 : p.preBiteStyle ? 0.2 : 0.6 : 0.7 : phase === "bite" ? 0.04 : dangling ? 0.1 : 0.3;
      const mid = tipWorld.clone().lerp(end, 0.5);
      mid.y -= sag;
      const arr = w.lineGeo.attributes.position.array;
      const pts = arr.length / 3;
      const tmp = new THREE.Vector3;
      for (let i = 0;i < pts; i++) {
        const tt = i / (pts - 1), u = 1 - tt;
        tmp.set(0, 0, 0).addScaledVector(tipWorld, u * u).addScaledVector(mid, 2 * u * tt).addScaledVector(end, tt * tt);
        arr[i * 3] = tmp.x;
        arr[i * 3 + 1] = tmp.y;
        arr[i * 3 + 2] = tmp.z;
      }
      w.lineGeo.attributes.position.needsUpdate = true;
    }
    {
      const arr = w.splashGeo.attributes.position.array;
      for (let i = 0;i < w.splashLife.length; i++) {
        if (w.splashLife[i] <= 0)
          continue;
        w.splashLife[i] -= dt;
        if (w.splashLife[i] <= 0) {
          arr[i * 3 + 1] = -60;
          continue;
        }
        w.splashVel[i * 3 + 1] -= dt * 6.2;
        arr[i * 3] += w.splashVel[i * 3] * dt;
        arr[i * 3 + 1] += w.splashVel[i * 3 + 1] * dt;
        arr[i * 3 + 2] += w.splashVel[i * 3 + 2] * dt;
        if (arr[i * 3 + 1] < 0)
          w.splashLife[i] = 0;
      }
      w.splashGeo.attributes.position.needsUpdate = true;
      w.ripples.forEach((r) => {
        if (!r.active)
          return;
        r.t += dt;
        const k = r.t / r.dur;
        if (k >= 1) {
          r.active = false;
          r.mesh.visible = false;
          return;
        }
        const s = 0.25 + k * r.maxR;
        r.mesh.scale.set(s, s, 1);
        r.mesh.material.opacity = r.op * (1 - k);
      });
    }
    const sway = a.reduced ? 0 : 1;
    a.shake = Math.max(0, a.shake - dt * 1.7);
    const boatRock = onBoat && !a.reduced ? Math.sin(t * 0.75) * 0.05 : 0;
    /* cast direction: turning the aim turns the whole view (camera yaw +
       a little sideways shift for parallax), so the scenery swings with
       the rod instead of staying fixed. The rod is a camera child, so it
       keeps its place in frame while the world rotates around it. */
    const aim = clamp(p.aimX ?? 0, -1, 1);
    const cam = onBoat ? CAM_POS.boat : isStream ? CAM_POS.stream : CAM_POS.pier;
    w.camera.position.set(CAM_BASE.x + aim * 0.35 + Math.sin(t * 0.5) * 0.05 * sway + (Math.random() - 0.5) * 0.05 * a.shake * sway, cam.y + Math.sin(t * 0.85) * 0.035 * sway + boatRock + (Math.random() - 0.5) * 0.05 * a.shake * sway, cam.z);
    const lookTarget = phase === "fight" || phase === "landing" ? fishX * 0.5 + aim * 6 : phase === "waiting" || phase === "bite" || phase === "casting" ? aim * 10 + a.rigPos.x * 0.25 : phase === "caught" ? aim * 4 : p.pan && !a.reduced ? Math.sin(t * 0.11) * 9 : aim * 13;
    a.lookX = lerp(a.lookX, lookTarget, Math.min(1, dt * 2.6));
    w.camera.lookAt(a.lookX, phase === "gauge" ? 1.55 : 0.8, -26);
    if (onBoat && !a.reduced)
      w.camera.rotation.z += Math.sin(t * 0.75 + 0.6) * 0.012;
    const fovTarget = phase === "bite" ? 48 : phase === "waiting" ? 58 - approach * 3 : phase === "landing" ? 55 : phase === "fight" ? 57 - fightT * 7 : phase === "caught" ? 57 : phase === "gauge" ? 60 : phase === "casting" ? 63 : 62;
    a.fov = lerp(a.fov, fovTarget, Math.min(1, dt * (phase === "bite" || phase === "fight" ? 6.5 : 3.2)));
    if (Math.abs(w.camera.fov - a.fov) > 0.01) {
      w.camera.fov = a.fov;
      w.camera.updateProjectionMatrix();
    }
    if (w.sun.castShadow) {
      a.shadowFrame++;
      if (a.shadowFrame % 2 === 0)
        w.renderer.shadowMap.needsUpdate = true;
    }
    const q = qualityRef.current;
    q.fpsAcc += dt;
    q.frames++;
    if (q.cool > 0)
      q.cool -= dt;
    if (q.fpsAcc >= 2.2) {
      const fps = q.frames / q.fpsAcc;
      q.fpsAcc = 0;
      q.frames = 0;
      if (q.mode === "auto" && q.cool <= 0) {
        if (fps < 42 && q.level > 0) {
          applyQualityRef.current(q.level - 1);
          q.cool = 3.5;
          q.stable = 0;
        } else if (fps > 57 && q.level < 2) {
          q.stable++;
          if (q.stable >= 2) {
            applyQualityRef.current(q.level + 1);
            q.cool = 4;
            q.stable = 0;
          }
        } else
          q.stable = 0;
      }
    }
  };
  const hooked = props.hooked;
  const revealFlashy = hooked ? hooked.def.rarity >= 4 || hooked.sizeCm >= hooked.def.maxSize * 0.85 : false;
  const revealSuper = hooked ? hooked.def.rarity >= 5 || hooked.def.rarity >= 4 && hooked.sizeCm >= hooked.def.maxSize * 0.85 : false;
  return null;
}
export function mountScene3D(host, initialProps, onState) {
  __hooks = [];
  let props = initialProps;
  let failed = false, qualityLabel = "画質 自動（高）";
  const render = () => {
    __hookIdx = 0;
    __onState = () => {
      syncState();
      if (onState)
        onState({ failed, qualityLabel });
    };
    Scene3D(props);
    if (__hooks[0])
      __hooks[0].current = host;
    __flushEffects();
    syncState();
  };
  const syncState = () => {
    const states = __hooks.filter((h) => h && ("value" in h));
    if (states[0])
      failed = states[0].value;
    if (states[1])
      qualityLabel = states[1].value;
  };
  render();
  return {
    update(next) {
      props = next;
      render();
    },
    get failed() {
      return failed;
    },
    get qualityLabel() {
      return qualityLabel;
    },
    cycleQuality() {
      const cur = localStorage.getItem("fishing-quality") || "auto";
      const next = cur === "auto" ? "2" : cur === "2" ? "1" : cur === "1" ? "0" : "auto";
      try {
        localStorage.setItem("fishing-quality", next);
      } catch (e) {}
      window.dispatchEvent(new CustomEvent("fishing-quality-change", { detail: next }));
      setTimeout(() => {
        syncState();
        if (onState)
          onState({ failed, qualityLabel });
      }, 30);
    },
    dispose() {
      for (const slot of __hooks) {
        if (slot && slot.cleanup) {
          try {
            slot.cleanup();
          } catch (e) {}
        }
      }
      __hooks = null;
    }
  };
}
