/* scene3d.js — 全国釣り紀行 3Dシーン（公開版）
 * 設計: 写真パノラマ遠景（assets/spot-<id>.webp を湾曲プレーンに貼り、対岸の
 * ショアラインで切り取る）＋ 3D前景（桟橋/船/渓流岸・竿リール）のハイブリッド。
 * 全プロシージャル低ポリゴンにはしない。山並みはパノラマ手前の薄い
 * シルエット尾根のみ（なだらかに平滑化、円錐は使わない）。
 * カメラ前提: position(0,2,8) lookAt(0,1,-30) fov60 far500 / Three.js r128
 * API: window.buildScene3D(scene,spot,mode,THREE,opts)
 *        -> {rod, water, rendererHints:{shadowMap, shadowMapSize}}
 *      window.updateScene3D(t,phase,dragX)
 *      opts: {gearRank, timeBand:'朝まずめ'|'昼'|'夕まずめ'|'夜', weather, quality}
 */
(function () {
  'use strict';
  var root = (typeof window !== 'undefined') ? window : globalThis;
  var cur = null; // 現在のシーン状態（updateScene3D が参照）

  /* ---------- 小道具 ---------- */
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function lerp(a, b, k) { return a + (b - a) * k; }
  function smooth(a, b, x) { var k = clamp((x - a) / (b - a), 0, 1); return k * k * (3 - 2 * k); }
  function hashSeed(s) { var h = 2166136261; for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = (h * 16777619) >>> 0; } return h; }
  function mulberry(seed) {
    var a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      var t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  /* 時間帯パレット。skyTop/skyHorizon は空ドーム、sun は太陽（夜は月）方向、
     pano は写真パノラマへの乗算ティント、waterSky は水面が映す空色。 */
  var PALETTES = {
    '朝まずめ': { skyTop: 0x5d84b4, skyHorizon: 0xf4c491, sunDir: [-0.62, 0.16, -0.77], sunColor: 0xffc98a, sunI: 1.05,
      hemiSky: 0xbdd3ea, hemiGround: 0x4a5548, hemiI: 0.55, pano: 0xf3c9a6, waterSky: 0xe9c39a, deepMul: 0.82,
      fog: 0xe8c9a8, night: 0, lamp: 0.45, exposure: 1.0 },
    '昼': { skyTop: 0x3d8cd0, skyHorizon: 0xdff2fd, sunDir: [0.35, 0.78, -0.52], sunColor: 0xfff3dd, sunI: 1.35,
      hemiSky: 0xcfe6f7, hemiGround: 0x55634f, hemiI: 0.75, pano: 0xffffff, waterSky: 0xbfe0f2, deepMul: 1.0,
      fog: 0xd7e9f4, night: 0, lamp: 0, exposure: 1.0 },
    '夕まずめ': { skyTop: 0x46589c, skyHorizon: 0xff9d5c, sunDir: [0.66, 0.13, -0.74], sunColor: 0xff9a52, sunI: 1.1,
      hemiSky: 0xa9b4dd, hemiGround: 0x4c463c, hemiI: 0.5, pano: 0xf6b183, waterSky: 0xf0a878, deepMul: 0.78,
      fog: 0xe9b18c, night: 0.12, lamp: 0.7, exposure: 1.0 },
    '夜': { skyTop: 0x060f26, skyHorizon: 0x1e3357, sunDir: [-0.4, 0.55, -0.73], sunColor: 0xaec6e8, sunI: 0.4,
      hemiSky: 0x33507c, hemiGround: 0x1c2420, hemiI: 0.42, pano: 0x54688e, waterSky: 0x2c4568, deepMul: 0.5,
      fog: 0x16263f, night: 1, lamp: 1.25, exposure: 1.0 }
  };

  /* 釣り場ごとのパノラマ切り取り位置（画像下端から何割を水面に沈めるか）。
     写真のショアライン／水平線が 3D 水面の奥端と一致するよう調整。
     ooma は沖合のみなのでパノラマ自体を使わない。 */
  var PANO_CROP = { mashu: 0.42, tokyo: 0.45, towada: 0.40, oirase: 0.25, ashino: 0.36,
    suwa: 0.42, kamikochi: 0.30, setouchi: 0.48, shimanto: 0.35, kerama: 0.55, ooma: 0.45 };

  function buildScene3D(scene, spot, mode, THREE, opts) {
    opts = opts || {};
    spot = spot || { id: 'mashu', type: 'lake', water: 0x1b5f7a, mtn: 0x3d6b4f, sky: ['#7db8e8', '#dff3ff'] };
    mode = mode || 'pier';
    var rank = clamp(Math.round(opts.gearRank || 0), 0, 14);
    var pal = PALETTES[opts.timeBand] || PALETTES['昼'];
    var weather = opts.weather || '晴れ';
    var quality = opts.quality || 'auto';
    if (quality === 'auto') {
      var cores = (typeof navigator !== 'undefined' && navigator.hardwareConcurrency) || 4;
      quality = cores >= 8 ? 'high' : 'mid'; // auto は安全側。low には落とさない
    }
    var Q = { low: { waterSeg: 48, shadow: false, shadowSize: 512, birds: 3, pebbles: 22, rain: 240, aniso: 2 },
              mid: { waterSeg: 96, shadow: true, shadowSize: 1024, birds: 6, pebbles: 55, rain: 480, aniso: 4 },
              high: { waterSeg: 160, shadow: true, shadowSize: 2048, birds: 9, pebbles: 105, rain: 780, aniso: 8 } }[quality] || {};
    if (!Q.waterSeg) { Q = { waterSeg: 96, shadow: true, shadowSize: 1024, birds: 6, pebbles: 55, rain: 480, aniso: 4 }; }

    var isStream = (spot.type === 'stream' || mode === 'stream');
    var isBoat = (mode === 'half' || mode === 'full' || mode === 'offshore');
    var isOffshore = (mode === 'offshore' || spot.id === 'ooma'); // 陸・パノラマなし
    var rng = mulberry(hashSeed(spot.id + ':' + mode));

    /* 天候でパレットを寄せる（元オブジェクトは汚さない） */
    var P = {}; for (var k in pal) P[k] = pal[k];
    if (weather === '曇り') { P.sunI *= 0.45; P.skyTop = 0x7d94a8; P.skyHorizon = 0xd3dde2; P.pano = 0xd8dde0; P.waterSky = 0xb9c8cf; }
    if (weather === '雨') { P.sunI *= 0.32; P.skyTop = 0x5d7182; P.skyHorizon = 0xaebbc0; P.pano = 0xb4bcc0; P.waterSky = 0x93a8ae; P.hemiI *= 0.85; }
    if (weather === '霧') { P.sunI *= 0.5; P.skyHorizon = 0xe3e8e6; P.pano = 0xd6dcd8; P.waterSky = 0xc9d4d2; }
    if (opts.timeBand === '夜') { P.skyTop = pal.skyTop; P.skyHorizon = pal.skyHorizon; } // 夜は天候で空を明るくしない

    /* 前回シーンの後片付け（釣り場切替時のリーク防止） */
    while (scene.children && scene.children.length) {
      var old = scene.children[0];
      scene.remove(old);
      if (old.traverse) old.traverse(function (o) {
        if (o.geometry && o.geometry.dispose) o.geometry.dispose();
        if (o.material) {
          var ms = Array.isArray(o.material) ? o.material : [o.material];
          ms.forEach(function (m) { if (m.map && m.map.dispose) m.map.dispose(); if (m.dispose) m.dispose(); });
        }
      });
    }
    scene.background = new THREE.Color(P.skyHorizon);
    /* 霧は遠方のみ。近・中景と対岸の境界はぼかさない（白い霧帯を作らない）。
       パノラマ／空／水面シェーダーは fog 無効で、境界はショアラインで確定させる。 */
    var fogNear = weather === '霧' ? 55 : weather === '雨' ? 70 : 95;
    var fogFar = weather === '霧' ? 185 : 270;
    scene.fog = new THREE.Fog(P.fog, fogNear, fogFar);

    var state = { THREE: THREE, spot: spot, mode: mode, isStream: isStream, isBoat: isBoat,
      bend: 0.04, drag: 0, rodBaseZ: 0.34, rodBaseX: -1.0, lastT: 0, floatBase: null };
    cur = state;

    /* ---------- 共通ヘルパー（このビルド専用） ---------- */
    function std(color, rough, metal, extra) {
      var o = { color: color, roughness: rough == null ? 0.85 : rough, metalness: metal || 0 };
      if (extra) for (var e in extra) o[e] = extra[e];
      return new THREE.MeshStandardMaterial(o);
    }
    function basic(color, extra) {
      var o = { color: color }; if (extra) for (var e in extra) o[e] = extra[e];
      return new THREE.MeshBasicMaterial(o);
    }
    function mesh(parent, geo, mat, x, y, z, rx, ry, rz) {
      var m = new THREE.Mesh(geo, mat);
      m.position.set(x || 0, y || 0, z || 0);
      if (rx || ry || rz) m.rotation.set(rx || 0, ry || 0, rz || 0);
      parent.add(m); return m;
    }
    function box(parent, w, h, d, mat, x, y, z, rx, ry, rz) {
      return mesh(parent, new THREE.BoxGeometry(w, h, d), mat, x, y, z, rx, ry, rz);
    }
    function cyl(parent, r1, r2, h, mat, x, y, z, rx, ry, rz, seg) {
      return mesh(parent, new THREE.CylinderGeometry(r1, r2, h, seg || 12), mat, x, y, z, rx, ry, rz);
    }
    var UP = new THREE.Vector3(0, 1, 0);
    function tube(parent, ax, ay, az, bx, by, bz, r, mat, seg) {
      var a = new THREE.Vector3(ax, ay, az), b = new THREE.Vector3(bx, by, bz);
      var d = new THREE.Vector3(bx - ax, by - ay, bz - az);
      var len = d.length() || 0.001;
      var m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, seg || 8), mat);
      m.position.set((ax + bx) / 2, (ay + by) / 2, (az + bz) / 2);
      if (m.quaternion && m.quaternion.setFromUnitVectors) m.quaternion.setFromUnitVectors(UP, d.normalize());
      parent.add(m); return m;
    }
    /* プロシージャル canvas テクスチャ（木目・FRP・砂利）。document が無い環境では色のみ。 */
    function canvasTex(w, h, draw, repX, repY) {
      if (typeof document === 'undefined' || !document.createElement) return null;
      try {
        var c = document.createElement('canvas'); c.width = w; c.height = h;
        draw(c.getContext('2d'), w, h);
        var t = new THREE.CanvasTexture(c);
        if (THREE.RepeatWrapping != null) { t.wrapS = THREE.RepeatWrapping; t.wrapT = THREE.RepeatWrapping; }
        t.repeat.set(repX || 1, repY || 1); t.anisotropy = Q.aniso;
        return t;
      } catch (e) { return null; }
    }
    var woodTex = canvasTex(256, 256, function (g, w, h) {
      g.fillStyle = '#8a6a48'; g.fillRect(0, 0, w, h);
      for (var i = 0; i < 90; i++) {
        g.strokeStyle = 'rgba(' + (60 + rng() * 60 | 0) + ',' + (40 + rng() * 40 | 0) + ',22,' + (0.12 + rng() * 0.25) + ')';
        g.lineWidth = 1 + rng() * 2.4; g.beginPath();
        var y = rng() * h; g.moveTo(0, y);
        g.bezierCurveTo(w * 0.3, y + (rng() - 0.5) * 9, w * 0.7, y + (rng() - 0.5) * 9, w, y + (rng() - 0.5) * 6); g.stroke();
      }
      for (var j = 0; j < 7; j++) { g.fillStyle = 'rgba(52,34,16,.5)'; g.beginPath(); g.ellipse(rng() * w, rng() * h, 3 + rng() * 5, 2 + rng() * 3, 0, 0, 7); g.fill(); }
    }, 1, 3);
    var deckTex = canvasTex(256, 256, function (g, w, h) {
      g.fillStyle = '#cfd6d8'; g.fillRect(0, 0, w, h);
      for (var i = 0; i < 2600; i++) {
        g.fillStyle = rng() < 0.5 ? 'rgba(120,135,140,.35)' : 'rgba(240,245,246,.5)';
        g.fillRect(rng() * w, rng() * h, 1.6, 1.6);
      }
      g.strokeStyle = 'rgba(105,120,126,.55)'; g.lineWidth = 2;
      for (var y = 0; y <= h; y += 32) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); }
    }, 3, 3);
    var gravelTex = canvasTex(256, 256, function (g, w, h) {
      g.fillStyle = '#9a8f7c'; g.fillRect(0, 0, w, h);
      for (var i = 0; i < 1500; i++) {
        var s = 2 + rng() * 7, v = 105 + rng() * 95 | 0;
        g.fillStyle = 'rgb(' + v + ',' + (v - 8) + ',' + (v - 26) + ')';
        g.beginPath(); g.ellipse(rng() * w, rng() * h, s, s * 0.72, rng() * 3, 0, 7); g.fill();
      }
    }, 5, 5);

    /* ---------- 光 ---------- */
    var hemi = new THREE.HemisphereLight(P.hemiSky, P.hemiGround, P.hemiI);
    scene.add(hemi);
    var sun = new THREE.DirectionalLight(P.sunColor, P.sunI);
    sun.position.set(P.sunDir[0] * 60, Math.max(9, P.sunDir[1] * 60), P.sunDir[2] * 60 + 6);
    if (Q.shadow) {
      sun.castShadow = true;
      if (sun.shadow) {
        sun.shadow.mapSize.set(Q.shadowSize, Q.shadowSize);
        var sc = sun.shadow.camera;
        if (sc) { sc.left = -13; sc.right = 13; sc.top = 13; sc.bottom = -7; sc.near = 4; sc.far = 130; if (sc.updateProjectionMatrix) sc.updateProjectionMatrix(); }
        sun.shadow.bias = -0.0006;
      }
    }
    scene.add(sun);
    if (sun.target) { sun.target.position.set(0, 0, -3); scene.add(sun.target); }
    var lamp = new THREE.PointLight(0xffb45e, P.lamp, 13, 1.8);
    lamp.position.set(-1.35, 2.1, 3.4); scene.add(lamp); state.lamp = lamp; state.lampBase = P.lamp;

    /* ---------- 空ドーム（グラデーション＋太陽グロー＋星＋薄雲） ---------- */
    var skyUniforms = {
      uTop: { value: new THREE.Color(P.skyTop) },
      uHorizon: { value: new THREE.Color(P.skyHorizon) },
      uSunDir: { value: new THREE.Vector3(P.sunDir[0], P.sunDir[1], P.sunDir[2]).normalize() },
      uSunColor: { value: new THREE.Color(P.sunColor) },
      uNight: { value: P.night },
      uCloud: { value: weather === '晴れ' ? 0.35 : weather === '霧' ? 0.15 : 0.85 },
      uTime: { value: 0 }
    };
    state.skyUniforms = skyUniforms;
    var sky = new THREE.Mesh(
      new THREE.SphereGeometry(390, 32, 18),
      new THREE.ShaderMaterial({
        uniforms: skyUniforms, side: THREE.BackSide, depthWrite: false, fog: false,
        vertexShader: [
          'varying vec3 vDir;',
          'void main(){ vDir = normalize(position);',
          '  vec4 mv = modelViewMatrix * vec4(position,1.0);',
          '  gl_Position = projectionMatrix * mv; }'
        ].join('\n'),
        fragmentShader: [
          'uniform vec3 uTop; uniform vec3 uHorizon; uniform vec3 uSunDir;',
          'uniform vec3 uSunColor; uniform float uNight; uniform float uCloud; uniform float uTime;',
          'varying vec3 vDir;',
          'float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453); }',
          'float noise(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f);',
          '  return mix(mix(hash(i),hash(i+vec2(1,0)),f.x), mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x), f.y); }',
          'void main(){',
          '  vec3 d = normalize(vDir);',
          '  float h = clamp(d.y, -0.08, 1.0);',
          '  vec3 col = mix(uHorizon, uTop, pow(clamp(h,0.0,1.0), 0.52));',
          '  float sd = max(dot(d, uSunDir), 0.0);',
          '  col += uSunColor * (pow(sd, 350.0) * 1.15 + pow(sd, 24.0) * 0.28 + pow(sd, 4.0) * 0.10) * (1.0 - uNight * 0.55);',
          '  if (uNight > 0.02 && d.y > 0.03) {',
          '    vec2 sp = vec2(atan(d.x, -d.z) * 90.0, d.y * 160.0);',
          '    float st = step(0.9975, hash(floor(sp))) * uNight * smoothstep(0.03, 0.25, d.y);',
          '    col += vec3(0.9, 0.95, 1.0) * st * (0.55 + 0.45 * sin(uTime * 2.0 + hash(floor(sp)) * 40.0)); }',
          '  if (d.y > 0.015) {',
          '    vec2 cp = d.xz / (d.y + 0.22) * 1.35 + vec2(uTime * 0.006, 0.0);',
          '    float cl = noise(cp) * 0.62 + noise(cp * 2.7) * 0.38;',
          '    float cm = smoothstep(0.58, 0.86, cl) * uCloud * smoothstep(0.015, 0.16, d.y) * 0.5;',
          '    vec3 cloudCol = mix(uHorizon, vec3(1.0), 0.55) * (1.0 - uNight * 0.82);',
          '    col = mix(col, cloudCol, cm); }',
          '  gl_FragColor = vec4(col, 1.0); }'
        ].join('\n')
      }));
    sky.position.set(0, 0, -40); sky.renderOrder = -10; sky.frustumCulled = false;
    scene.add(sky);

    /* ---------- 写真パノラマ遠景（湾曲プレーン） ---------- */
    if (!isOffshore) {
      var crop = PANO_CROP[spot.id] != null ? PANO_CROP[spot.id] : 0.42;
      var panoW = 392, panoH = panoW * (1 - crop) / 2.027; // 画像 884x436 の実アスペクト
      var panoGeo = new THREE.PlaneGeometry(panoW, panoH, 64, 1);
      var pp = panoGeo.attributes.position;
      for (var i = 0; i < pp.count; i++) {
        var px = pp.getX(i);
        pp.setZ(i, Math.pow(Math.abs(px) / (panoW / 2), 2) * 62); // 両端を手前へ湾曲
      }
      panoGeo.computeVertexNormals();
      var panoMat = new THREE.MeshBasicMaterial({ color: P.pano, fog: false });
      var pano = new THREE.Mesh(panoGeo, panoMat);
      pano.position.set(0, panoH / 2 - 3.2, -158); // ショアラインを水面奥端へ
      pano.renderOrder = -5; pano.frustumCulled = false;
      scene.add(pano); state.pano = pano;
      /* window.ASSETS の data URI を優先、無ければ実パス */
      var key = 'assets/spot-' + spot.id + '.webp';
      var src = (root.ASSETS && root.ASSETS[key]) || key;
      try {
        var loader = new THREE.TextureLoader();
        loader.load(src, function (tex) {
          tex.repeat.set(1, 1 - crop); tex.offset.set(0, crop);
          if (THREE.ClampToEdgeWrapping != null) { tex.wrapS = THREE.ClampToEdgeWrapping; tex.wrapT = THREE.ClampToEdgeWrapping; }
          tex.anisotropy = Q.aniso;
          panoMat.map = tex; panoMat.needsUpdate = true;
        }, undefined, function () { /* 読めなければティント色のまま（境界は尾根で隠す） */ });
      } catch (e) { /* TextureLoader 不在環境でも構築は続ける */ }

      /* パノラマ手前の薄いシルエット尾根 2層。中央は谷状に開けて写真の主景を見せ、
         両側でフレーミングする。プロファイルは正弦和で平滑化（尖らせない）。 */
      var ridgeCols = [new THREE.Color(spot.mtn || 0x3d6b4f), new THREE.Color(spot.mtn || 0x3d6b4f)];
      ridgeCols[0].multiplyScalar(0.72); ridgeCols[1].multiplyScalar(0.5);
      if (opts.timeBand === '夜') { ridgeCols[0].multiplyScalar(0.45); ridgeCols[1].multiplyScalar(0.4); }
      if (opts.timeBand === '朝まずめ' || opts.timeBand === '夕まずめ') {
        ridgeCols[0].lerp(new THREE.Color(0x8a5a48), 0.22); ridgeCols[1].lerp(new THREE.Color(0x6e4a3e), 0.2);
      }
      function ridge(z, maxH, col, seedOff, sideBias) {
        var N = 72, verts = [], idx = [];
        for (var j = 0; j <= N; j++) {
          var x = -210 + (420 * j) / N;
          var side = smooth(18, 150, Math.abs(x));
          var prof = 0.55 + 0.28 * Math.sin(x * 0.021 + seedOff) + 0.17 * Math.sin(x * 0.047 + seedOff * 2.3)
                   + 0.10 * Math.sin(x * 0.11 + seedOff * 4.1);
          var hgt = maxH * prof * (sideBias + (1 - sideBias) * side);
          verts.push(x, -2.5, z + Math.pow(Math.abs(x) / 210, 2) * 26);
          verts.push(x, hgt, z + Math.pow(Math.abs(x) / 210, 2) * 26);
          if (j < N) { var a = j * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
        }
        var g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
        g.setIndex(idx); g.computeVertexNormals();
        var m = new THREE.Mesh(g, basic(col, { fog: true }));
        m.frustumCulled = false; scene.add(m); return m;
      }
      if (!isStream) {
        ridge(-112, 13, ridgeCols[0], rng() * 9, 0.16);
        ridge(-82, 7.5, ridgeCols[1], rng() * 9, 0.05);
      } else {
        /* 渓流は両岸の森の壁として高め・中央を開ける */
        ridge(-96, 30, ridgeCols[0], rng() * 9, 0.3);
        ridge(-64, 17, ridgeCols[1], rng() * 9, 0.12);
      }
    }

    /* ---------- 水面シェーダー ---------- */
    var waterCol = new THREE.Color(spot.water || 0x17607f);
    if (spot.id === 'kerama') waterCol.set(0x0e7d96);
    var deep = waterCol.clone().multiplyScalar(P.deepMul);
    var shallow = waterCol.clone().lerp(new THREE.Color(P.waterSky), 0.42).multiplyScalar(Math.min(1, P.deepMul + 0.25));
    var waterUniforms = {
      uTime: { value: 0 },
      uDeep: { value: deep }, uShallow: { value: shallow },
      uSky: { value: new THREE.Color(P.waterSky) },
      uHorizon: { value: new THREE.Color(P.skyHorizon) },
      uSunDir: { value: new THREE.Vector3(P.sunDir[0], Math.max(0.12, P.sunDir[1]), P.sunDir[2]).normalize() },
      uSunColor: { value: new THREE.Color(P.sunColor) },
      uSunI: { value: P.sunI },
      uStream: { value: isStream ? 1 : 0 },
      uRain: { value: weather === '雨' ? 1 : 0 },
      uNight: { value: P.night }
    };
    state.waterUniforms = waterUniforms;
    var waterGeo = new THREE.PlaneGeometry(460, 330, Q.waterSeg, Math.round(Q.waterSeg * 0.72));
    var water = new THREE.Mesh(waterGeo, new THREE.ShaderMaterial({
      uniforms: waterUniforms, fog: false,
      vertexShader: [
        'uniform float uTime; uniform float uStream;',
        'varying vec3 vWorld; varying float vCrest;',
        'void main(){',
        '  vec4 wp = modelMatrix * vec4(position, 1.0);',
        '  float amp = mix(0.085, 0.045, uStream);',
        '  float w = sin(wp.x * 0.32 + uTime * 1.15) * 0.55',
        '          + sin(wp.z * 0.41 - uTime * (1.35 + uStream * 2.6)) * 0.38',
        '          + sin((wp.x + wp.z) * 0.13 + uTime * 0.62) * 0.5;',
        '  float calm = smoothstep(-165.0, -38.0, wp.z);', // 遠方は凪いで水平線を締める
        '  wp.y += w * amp * (0.25 + 0.75 * calm);',
        '  vCrest = w; vWorld = wp.xyz;',
        '  gl_Position = projectionMatrix * viewMatrix * wp; }'
      ].join('\n'),
      fragmentShader: [
        'uniform float uTime; uniform vec3 uDeep; uniform vec3 uShallow; uniform vec3 uSky;',
        'uniform vec3 uHorizon; uniform vec3 uSunDir; uniform vec3 uSunColor; uniform float uSunI;',
        'uniform float uStream; uniform float uRain; uniform float uNight;',
        'varying vec3 vWorld; varying float vCrest;',
        'float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453); }',
        'float noise(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f);',
        '  return mix(mix(hash(i),hash(i+vec2(1,0)),f.x), mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x), f.y); }',
        'void main(){',
        '  vec2 p = vWorld.xz;',
        '  float flow = uTime * (0.55 + uStream * 2.1);',
        '  float n1 = noise(p * 0.55 + vec2(flow * 0.35, flow));',
        '  float n2 = noise(p * 1.65 + vec2(-flow * 0.8, flow * 1.7));',
        '  float n3 = noise(p * 4.2 + vec2(flow * 1.6, flow * 3.1));',
        '  vec3 N = normalize(vec3((n1 - 0.5) * 0.42 + (n3 - 0.5) * 0.22, 1.0, (n2 - 0.5) * 0.42 + (n3 - 0.5) * 0.18));',
        '  vec3 V = normalize(cameraPosition - vWorld);',
        '  float fres = pow(1.0 - max(dot(N, V), 0.0), 3.0);',
        '  vec3 base = mix(uDeep, uShallow, clamp(n1 * 0.75 + vCrest * 0.16, 0.0, 1.0));',
        '  vec3 col = mix(base, uSky, 0.16 + fres * 0.62);',
        '  vec3 H = normalize(V + uSunDir);',
        '  float spec = pow(max(dot(N, H), 0.0), 260.0);',
        '  float glint = step(0.986, hash(floor(p * 3.4) + floor(uTime * 2.4))) * pow(max(dot(N, H), 0.0), 22.0);',
        '  col += uSunColor * (spec * 1.25 + glint * 0.85) * uSunI;',
        '  float foamN = noise(vec2(p.x * 1.3, p.y * 0.32 + flow * 1.9));',
        '  float foam = smoothstep(0.74, 0.92, foamN) * uStream * 0.55',
        '             + smoothstep(0.9, 0.99, n3) * uRain * 0.3;',
        '  col = mix(col, vec3(0.93, 0.97, 0.97) * (1.0 - uNight * 0.7), clamp(foam, 0.0, 0.75));',
        '  float dist = length(cameraPosition - vWorld);',
        '  col = mix(col, uHorizon, smoothstep(95.0, 215.0, dist) * 0.82);', // 水平線色へ（境界は線で締まる）
        '  gl_FragColor = vec4(col, 1.0); }'
      ].join('\n')
    }));
    water.rotation.x = -Math.PI / 2;
    water.position.set(0, 0, isOffshore ? -118 : -92);
    water.frustumCulled = false;
    scene.add(water); state.water = water;

    /* ---------- 前景：桟橋 / 船 / 渓流岸（明確に作り分ける） ---------- */
    var fg = new THREE.Group(); scene.add(fg); state.fg = fg;
    function shadowed(m, cast, recv) { m.castShadow = !!cast && Q.shadow; m.receiveShadow = !!recv && Q.shadow; return m; }

    if (!isStream && !isBoat) {
      /* --- 桟橋：板張りデッキ・杭・ボラード・クーラーボックス --- */
      var pier = new THREE.Group(); fg.add(pier); state.pier = pier;
      var plankMats = [0x9a7a54, 0x8d6e4b, 0xa4835e, 0x84653f].map(function (c) {
        return std(c, 0.92, 0, woodTex ? { map: woodTex } : null);
      });
      for (var pi = 0; pi < 15; pi++) {
        var pz = 7.4 - pi * 0.46;
        var plank = box(pier, 9.6, 0.14, 0.42, plankMats[pi % 4], (rng() - 0.5) * 0.03, 0.52 + (rng() - 0.5) * 0.012, pz);
        shadowed(plank, false, true);
      }
      /* 桁と前縁 */
      box(pier, 9.6, 0.3, 0.18, std(0x5f4630, 0.95), 0, 0.36, 0.72);
      box(pier, 0.22, 0.26, 7.0, std(0x6b4f34, 0.95), -3.1, 0.34, 4.1);
      box(pier, 0.22, 0.26, 7.0, std(0x6b4f34, 0.95), 3.1, 0.34, 4.1);
      /* 杭（水面下へ）＋ 斜め筋交い */
      var pileMat = std(0x4e3a28, 0.98);
      [-4.3, -1.5, 1.5, 4.3].forEach(function (px) {
        cyl(pier, 0.17, 0.19, 2.6, pileMat, px, -0.55, 0.85, 0, 0, 0, 10);
        cyl(pier, 0.17, 0.19, 2.6, pileMat, px, -0.55, 4.6, 0, 0, 0, 10);
        tube(pier, px, 0.42, 0.9, px + (px < 0 ? 0.7 : -0.7), -0.9, 0.9, 0.06, pileMat, 7);
      });
      /* ボラード＋ロープ */
      var bolMat = std(0x2e3438, 0.55, 0.65);
      [-3.4, 3.55].forEach(function (bx) {
        cyl(pier, 0.15, 0.19, 0.52, bolMat, bx, 0.85, 1.25, 0, 0, 0, 14);
        cyl(pier, 0.23, 0.23, 0.13, bolMat, bx, 1.12, 1.25, 0, 0, 0, 14);
        var rope = mesh(pier, new THREE.TorusGeometry(0.19, 0.045, 8, 20), std(0xb9a582, 1), bx, 0.98, 1.25, Math.PI / 2, 0, 0);
        shadowed(rope, true, false);
      });
      /* クーラーボックス（左下） */
      var cooler = new THREE.Group(); cooler.position.set(-1.28, 0.59, 4.7); cooler.rotation.y = 0.28; pier.add(cooler);
      shadowed(box(cooler, 1.05, 0.62, 0.62, std(0xe8ecec, 0.5), 0, 0.31, 0), true, true);
      shadowed(box(cooler, 1.1, 0.14, 0.66, std(0x1d5f8a, 0.45), 0, 0.69, 0), true, false);
      box(cooler, 0.5, 0.05, 0.09, std(0x14425f, 0.5), 0, 0.8, 0);
      box(cooler, 0.16, 0.1, 0.04, std(0x9fb4bc, 0.4, 0.5), 0, 0.5, -0.33);
      /* バケツ＋タモの柄 */
      cyl(pier, 0.3, 0.24, 0.46, std(0x27567e, 0.6), -2.75, 0.82, 3.5, 0, 0, 0, 16);
      tube(pier, -2.45, 0.66, 5.6, -3.6, 0.72, 2.2, 0.035, std(0x3a3f42, 0.4, 0.7), 8);
      var net = mesh(pier, new THREE.TorusGeometry(0.42, 0.03, 8, 24), std(0x9aa4a8, 0.35, 0.8), -3.72, 0.74, 1.95, Math.PI / 2.4, 0.4, 0);
      shadowed(net, true, false);
      /* ランタン柱（夕・夜の光源位置） */
      cyl(pier, 0.05, 0.06, 1.7, std(0x3c4247, 0.5, 0.6), -1.35, 1.42, 3.4, 0, 0, 0, 10);
      var lampGlass = box(pier, 0.2, 0.26, 0.2,
        std(0xffd9a0, 0.3, 0, { emissive: 0xffa64d, emissiveIntensity: P.lamp * 1.4 }), -1.35, 2.32, 3.4);
      box(pier, 0.3, 0.06, 0.3, std(0x2e3438, 0.5, 0.6), -1.35, 2.5, 3.4);
      state.lampMesh = lampGlass;
    }

    if (isBoat) {
      /* --- 船：FRPデッキ・船体・ステンレス手すり・航跡。揺れは update で --- */
      var boat = new THREE.Group(); fg.add(boat); state.boat = boat;
      var frp = std(0xd4dadb, 0.62, 0, deckTex ? { map: deckTex } : null);
      var hullMat = std(0x1c4d73, 0.42, 0.08);
      var hullWhite = std(0xe9eeee, 0.48, 0.02);
      /* デッキ（船首へ絞る台形を Shape で） */
      var deckShape = new THREE.Shape();
      /* Shape の +y は rotation.x=-PI/2 で -z（前方）へ倒れるので、船首を +y 側に置く */
      deckShape.moveTo(-3.4, -7.8); deckShape.lineTo(3.4, -7.8);
      deckShape.lineTo(2.55, -1.6); deckShape.quadraticCurveTo(1.7, 0.7, 0, 1.5);
      deckShape.quadraticCurveTo(-1.7, 0.7, -2.55, -1.6); deckShape.closePath();
      var deckGeo = new THREE.ShapeGeometry(deckShape, 10);
      var deck = new THREE.Mesh(deckGeo, frp);
      deck.rotation.x = -Math.PI / 2; deck.position.y = 0.55;
      boat.add(deck); shadowed(deck, false, true);
      /* ガンネル（舷側の縁）＋ 船体側面（前方が見える範囲） */
      [-1, 1].forEach(function (s) {
        var railPts = [[s * 3.4, 0.62, 7.6], [s * 3.05, 0.66, 4.2], [s * 2.55, 0.72, 1.6], [s * 1.55, 0.8, -0.55], [s * 0.35, 0.86, -1.42]];
        for (var ri = 0; ri < railPts.length - 1; ri++) {
          var a = railPts[ri], b = railPts[ri + 1];
          tube(boat, a[0], a[1], a[2], b[0], b[1], b[2], 0.11, hullWhite, 10);
          /* 船体側面パネル（ガンネルから水面下へ） */
          var segLen = Math.hypot(b[0] - a[0], b[2] - a[2]);
          var panel = box(boat, 0.09, 1.25, segLen + 0.12, hullMat,
            (a[0] + b[0]) / 2 + s * 0.1, 0.02, (a[2] + b[2]) / 2);
          panel.rotation.y = Math.atan2(b[0] - a[0], b[2] - a[2]);
          var stripe = box(boat, 0.1, 0.16, segLen + 0.12, std(0xd8b13c, 0.5, 0.25),
            (a[0] + b[0]) / 2 + s * 0.11, 0.42, (a[2] + b[2]) / 2);
          stripe.rotation.y = panel.rotation.y;
        }
        /* ステンレス手すり：支柱＋上段・中段レール */
        var steel = std(0xc9d2d6, 0.24, 0.92);
        var posts = [[s * 3.15, 6.4], [s * 2.9, 3.9], [s * 2.42, 1.5], [s * 1.45, -0.5]];
        posts.forEach(function (pp2) {
          var baseY = pp2[1] < 0 ? 0.8 : 0.66;
          tube(boat, pp2[0], baseY, pp2[1], pp2[0] * 0.97, baseY + 0.78, pp2[1], 0.032, steel, 8);
        });
        for (var qi = 0; qi < posts.length - 1; qi++) {
          var pa = posts[qi], pb = posts[qi + 1];
          var ya = (pa[1] < 0 ? 0.8 : 0.66) + 0.78, yb = (pb[1] < 0 ? 0.8 : 0.66) + 0.78;
          tube(boat, pa[0] * 0.97, ya, pa[1], pb[0] * 0.97, yb, pb[1], 0.036, steel, 8);
          tube(boat, pa[0] * 0.985, ya - 0.38, pa[1], pb[0] * 0.985, yb - 0.38, pb[1], 0.026, steel, 8);
        }
        /* ロッドホルダー */
        cyl(boat, 0.07, 0.07, 0.5, steel, s * 2.15, 0.95, 2.6, 0.5, 0, s * 0.25, 10);
      });
      /* 船首のクリート・ビット・ハッチ */
      box(boat, 1.5, 0.09, 1.1, std(0xb9c2c5, 0.6), 0, 0.6, 0.7);
      cyl(boat, 0.09, 0.11, 0.34, std(0x8f9aa0, 0.3, 0.85), 0, 0.95, -0.95, 0, 0, 0, 12);
      tube(boat, -0.28, 1.1, -0.95, 0.28, 1.1, -0.95, 0.04, std(0x8f9aa0, 0.3, 0.85), 8);
      /* クーラーボックス＋生け簀 */
      var bCooler = new THREE.Group(); bCooler.position.set(-1.85, 0.55, 4.7); bCooler.rotation.y = -0.2; boat.add(bCooler);
      shadowed(box(bCooler, 1.15, 0.66, 0.68, std(0xeef1f1, 0.5), 0, 0.33, 0), true, true);
      shadowed(box(bCooler, 1.2, 0.15, 0.72, std(0x14607e, 0.45), 0, 0.73, 0), true, false);
      shadowed(box(boat, 1.0, 0.55, 0.8, std(0x9fb6bd, 0.55), 2.15, 0.83, 5.4), true, true);
      cyl(boat, 0.26, 0.21, 0.42, std(0x27567e, 0.6), 1.55, 0.76, 3.3, 0, 0, 0, 16);
      /* 航海灯（左舷赤・右舷緑、夜に点る） */
      var navL = mesh(boat, new THREE.SphereGeometry(0.07, 10, 8),
        std(0xff4a3c, 0.3, 0, { emissive: 0xff2a1c, emissiveIntensity: P.night * 2 }), -1.5, 1.62, -0.5);
      var navR = mesh(boat, new THREE.SphereGeometry(0.07, 10, 8),
        std(0x2fe07a, 0.3, 0, { emissive: 0x18c964, emissiveIntensity: P.night * 2 }), 1.5, 1.62, -0.5);
      state.navLights = [navL, navR];
      /* 航跡・舷側の泡（半透明の帯を両舷に。update で明滅） */
      state.wakes = [];
      [-1, 1].forEach(function (s) {
        var wakeMat = basic(0xeef7f7, { transparent: true, opacity: 0.34, depthWrite: false });
        var wake = mesh(fg, new THREE.PlaneGeometry(1.5, 17, 1, 8), wakeMat, s * 3.5, 0.045, 1.5, -Math.PI / 2, 0, s * 0.16);
        wake.renderOrder = 2; state.wakes.push(wakeMat);
        var bowMat = basic(0xf4fafa, { transparent: true, opacity: 0.42, depthWrite: false });
        var bow = mesh(fg, new THREE.PlaneGeometry(1.1, 4.6), bowMat, s * 1.85, 0.05, -1.7, -Math.PI / 2, 0, s * 0.55);
        bow.renderOrder = 2; state.wakes.push(bowMat);
      });
    }

    if (isStream) {
      /* --- 渓流：砂利岸・苔岩・両岸の岩壁 --- */
      var bankMat = std(0xa3987f, 1, 0, gravelTex ? { map: gravelTex } : null);
      var bankGeo = new THREE.PlaneGeometry(30, 13, 36, 14);
      var bp = bankGeo.attributes.position;
      for (var bi = 0; bi < bp.count; bi++) {
        var bx2 = bp.getX(bi), by2 = bp.getY(bi);
        var edge = smooth(2.2, 9.5, Math.abs(bx2));
        bp.setZ(bi, edge * 1.5 + Math.sin(bx2 * 0.9) * 0.12 + rng() * 0.14 - smooth(3.5, 6.5, by2) * 0.55);
      }
      bankGeo.computeVertexNormals();
      var bank = new THREE.Mesh(bankGeo, bankMat);
      bank.rotation.x = -Math.PI / 2; bank.position.set(0, 0.34, 3.4);
      fg.add(bank); shadowed(bank, false, true);
      /* 小石 */
      var pebbleMats = [std(0x8d8a80, 0.95), std(0x767a72, 0.95), std(0xa39a86, 0.95), std(0x5f6b5e, 0.95)];
      for (var si2 = 0; si2 < Q.pebbles; si2++) {
        var sx = (rng() - 0.5) * 15, sz = 6.8 - rng() * 9.5;
        if (Math.abs(sx) < 1.6 && sz < 2.5) sx += sx < 0 ? -1.8 : 1.8; // 流心は空ける
        var sr = 0.07 + rng() * 0.2;
        var peb = mesh(fg, new THREE.IcosahedronGeometry(sr, 0), pebbleMats[si2 % 4],
          sx, 0.36 + smooth(2.2, 9.5, Math.abs(sx)) * 1.3, sz, rng() * 3, rng() * 3, 0);
        peb.scale.y = 0.62; shadowed(peb, true, true);
      }
      /* 苔岩：頂点を乱した岩＋上面の苔キャップ */
      function mossRock(x, y, z, r, seed) {
        var g = new THREE.Group(); g.position.set(x, y, z); fg.add(g);
        var rgeo = new THREE.IcosahedronGeometry(r, 2);
        var rp = rgeo.attributes.position, rr = mulberry(seed);
        var seen = {};
        for (var vi = 0; vi < rp.count; vi++) {
          var vx = rp.getX(vi), vy = rp.getY(vi), vz = rp.getZ(vi);
          var key2 = vx.toFixed(3) + ',' + vy.toFixed(3) + ',' + vz.toFixed(3);
          if (seen[key2] == null) seen[key2] = 0.82 + rr() * 0.36;
          var f = seen[key2];
          rp.setXYZ(vi, vx * f, vy * f * 0.78, vz * f);
        }
        rgeo.computeVertexNormals();
        var rock = new THREE.Mesh(rgeo, std(0x6d7268, 0.96, 0, { flatShading: true }));
        g.add(rock); shadowed(rock, true, true);
        var moss = mesh(g, new THREE.SphereGeometry(r * 0.94, 18, 10), std(0x4a7a34, 1), 0, r * 0.34, 0);
        moss.scale.set(1, 0.42, 1); shadowed(moss, false, true);
        var moss2 = mesh(g, new THREE.SphereGeometry(r * 0.55, 14, 8), std(0x5c8c3e, 1), r * 0.4, r * 0.52, r * 0.25);
        moss2.scale.set(1, 0.4, 1);
        return g;
      }
      state.mossRock = mossRock;
      mossRock(-3.4, 0.15, 0.6, 1.25, 11); mossRock(3.7, 0.05, -0.6, 1.5, 22);
      mossRock(-5.6, 0.2, -4.5, 2.1, 33); mossRock(6.0, 0.15, -6.5, 2.4, 44);
      mossRock(-2.6, -0.25, -8.5, 1.1, 55); mossRock(2.9, -0.3, -11, 1.3, 66);
      mossRock(-8.5, 0.4, -13, 3.2, 77); mossRock(9.0, 0.4, -16, 3.6, 88);
      mossRock(0.4, -0.55, -17, 1.5, 99);
      /* 倒木 */
      var log = cyl(fg, 0.24, 0.3, 7.5, std(0x5c4630, 0.98), -4.6, 0.75, -9.5, 0, 0, Math.PI / 2.25, 10);
      log.rotation.y = 0.5; shadowed(log, true, true);
      /* 両岸の木立シルエット（幹＋樹冠の塊。遠景寄りで控えめに） */
      var trunkMat = std(0x4a3a2c, 1), canopyMats = [std(0x33543a, 1), std(0x3e6442, 1), std(0x2c4c34, 1)];
      for (var ti = 0; ti < 16; ti++) {
        var side2 = ti % 2 ? 1 : -1;
        var tx = side2 * (8.5 + rng() * 9), tz = -4 - rng() * 42, th = 6 + rng() * 6;
        cyl(fg, 0.14, 0.24, th, trunkMat, tx, th / 2, tz, (rng() - 0.5) * 0.09, 0, (rng() - 0.5) * 0.09, 7);
        for (var ci = 0; ci < 3; ci++) {
          var can = mesh(fg, new THREE.IcosahedronGeometry(1.7 + rng() * 1.5, 1), canopyMats[(ti + ci) % 3],
            tx + (rng() - 0.5) * 2.4, th + 0.6 + ci * 1.15, tz + (rng() - 0.5) * 2);
          can.scale.y = 0.78;
        }
      }
    }

    /* ---------- ランドマーク（遠景シルエット寄り・控えめ） ---------- */
    var lm = new THREE.Group(); scene.add(lm);
    function sil(color, rough) { return std(color, rough == null ? 0.9 : rough, 0.02); }
    if (!isOffshore) {
      if (spot.id === 'ashino') {
        /* 赤い鳥居（湖上、左手） */
        var torii = new THREE.Group(); torii.position.set(-27, 0, -74); torii.rotation.y = 0.22; lm.add(torii);
        var verm = sil(0xa63a2c, 0.75);
        cyl(torii, 0.42, 0.5, 8.6, verm, -3.1, 3.4, 0, 0, 0, 0.035, 12);
        cyl(torii, 0.42, 0.5, 8.6, verm, 3.1, 3.4, 0, 0, 0, -0.035, 12);
        box(torii, 10.6, 0.75, 0.9, verm, 0, 8.15, 0);
        box(torii, 9.2, 0.55, 0.7, verm, 0, 7.35, 0);
        box(torii, 7.6, 0.5, 0.6, verm, 0, 5.6, 0);
        box(torii, 0.55, 1.9, 0.55, verm, 0, 6.45, 0);
      } else if (spot.id === 'shimanto') {
        /* 沈下橋：欄干なしの低い橋桁＋橋脚 */
        var bridge = new THREE.Group(); bridge.position.set(-6, 0, -66); bridge.rotation.y = 0.06; lm.add(bridge);
        var conc = sil(0x9aa0a0, 0.95);
        box(bridge, 118, 0.85, 4.4, conc, 0, 2.6, 0);
        box(bridge, 118, 0.22, 4.7, sil(0x7e888a, 0.95), 0, 3.12, 0);
        for (var bp2 = -5; bp2 <= 5; bp2++) box(bridge, 1.7, 2.7, 3.4, conc, bp2 * 10.5, 1.05, 0);
      } else if (spot.id === 'kerama') {
        /* 白砂の小島＋ヤシ */
        var isle = mesh(lm, new THREE.SphereGeometry(17, 24, 12), sil(0xe6dcc2, 1), -30, -2.6, -92);
        isle.scale.set(1.25, 0.24, 0.62);
        var isle2 = mesh(lm, new THREE.SphereGeometry(11, 20, 10), sil(0xdfd2b2, 1), 37, -2.2, -104);
        isle2.scale.set(1.3, 0.22, 0.6);
        function palm(x, z, h, lean) {
          var g = new THREE.Group(); g.position.set(x, 0.6, z); lm.add(g);
          var prev = [0, 0, 0];
          for (var sgi = 1; sgi <= 4; sgi++) {
            var pt = [lean * sgi * sgi * 0.22, h * sgi / 4, 0];
            tube(g, prev[0], prev[1], prev[2], pt[0], pt[1], pt[2], 0.17 - sgi * 0.02, sil(0x6e5a44, 1), 7);
            prev = pt;
          }
          var frondMat = std(0x2f6b3e, 1, 0, { side: THREE.DoubleSide });
          for (var fi = 0; fi < 8; fi++) {
            var pivot = new THREE.Group();
            pivot.position.set(prev[0], prev[1], prev[2]);
            pivot.rotation.y = fi / 8 * Math.PI * 2 + rng() * 0.4;
            g.add(pivot);
            var fr = mesh(pivot, new THREE.ConeGeometry(0.34, 4.6, 5), frondMat, 1.9, 0.55, 0, 0, 0, -1.95);
            fr.scale.z = 0.16;
          }
        }
        palm(-36, -90, 8.5, 0.5); palm(-29, -94, 7, -0.4); palm(-23, -89, 9.5, 0.3); palm(35, -102, 7.5, -0.5);
      } else if (spot.id === 'tokyobay' || spot.id === 'setouchi') {
        /* 吊り橋（遠景シルエット） */
        var sb = new THREE.Group(); sb.position.set(spot.id === 'tokyobay' ? 6 : -4, 0, -104); lm.add(sb);
        var steelSil = sil(spot.id === 'tokyobay' ? 0x7d8fa0 : 0x8a9aa4, 0.6);
        box(sb, 230, 1.1, 3.2, steelSil, 0, 11, 0);
        [-52, 52].forEach(function (tx2) {
          box(sb, 2.2, 34, 2.2, steelSil, tx2, 15, -1.4);
          box(sb, 2.2, 34, 2.2, steelSil, tx2, 15, 1.4);
          box(sb, 2.4, 1.6, 5.4, steelSil, tx2, 27, 0);
          box(sb, 2.4, 1.4, 5.4, steelSil, tx2, 16.5, 0);
        });
        [-1.7, 1.7].forEach(function (cz) {
          var prevP = null;
          for (var ci2 = 0; ci2 <= 40; ci2++) {
            var cx = -112 + ci2 * 5.6;
            var cy;
            if (cx < -52) cy = 32 - (cx + 112) / 60 * 4 + Math.pow(Math.abs(cx + 82) / 30, 2) * 2.2;
            else if (cx > 52) cy = 32 - (112 - cx) / 60 * 4 + Math.pow(Math.abs(cx - 82) / 30, 2) * 2.2;
            else cy = 13.2 + Math.pow(cx / 52, 2) * 18.8;
            if (prevP) tube(sb, prevP[0], prevP[1], cz, cx, cy, cz, 0.14, steelSil, 5);
            if (ci2 % 2 === 0 && cy > 12.4) tube(sb, cx, 11.4, cz, cx, cy, cz, 0.05, steelSil, 4);
            prevP = [cx, cy];
          }
        });
        if (spot.id === 'tokyobay') {
          /* 対岸のビル群シルエット（左手・低く） */
          var cityMat = sil(0x6d8296, 0.85);
          var winMat = std(0xffd9a0, 0.4, 0, { emissive: 0xffb45e, emissiveIntensity: P.night * 1.6 });
          for (var bdi = 0; bdi < 15; bdi++) {
            var bw = 5 + rng() * 7, bh = 7 + rng() * 17;
            var bx3 = -118 + bdi * 8.6 + rng() * 3;
            if (bx3 > -18) break;
            box(lm, bw, bh, 6, cityMat, bx3, bh / 2 - 0.5, -118 - rng() * 14);
            if (P.night > 0.3) box(lm, bw * 0.7, bh * 0.6, 0.2, winMat, bx3, bh / 2, -114.6 - rng() * 14);
          }
        }
      } else if (spot.id === 'kamikochi') {
        /* 木橋（河童橋ふうのアーチ） */
        var kb = new THREE.Group(); kb.position.set(3, 0, -52); kb.rotation.y = -0.05; lm.add(kb);
        var woodSil = sil(0x6e5138, 0.95);
        var prevK = null;
        for (var ki = 0; ki <= 16; ki++) {
          var kx = -26 + ki * 3.25;
          var ky = 3.4 + (1 - Math.pow(kx / 26, 2)) * 2.6;
          if (prevK) {
            var seg = tube(kb, prevK[0], prevK[1], 0, kx, ky, 0, 0.42, woodSil, 6);
            seg.scale.z = 3.4;
            tube(kb, prevK[0], prevK[1] + 1.25, -1.35, kx, ky + 1.25, -1.35, 0.09, woodSil, 6);
            tube(kb, prevK[0], prevK[1] + 1.25, 1.35, kx, ky + 1.25, 1.35, 0.09, woodSil, 6);
          }
          if (ki % 2 === 0) {
            tube(kb, kx, ky, -1.35, kx, ky + 1.25, -1.35, 0.08, woodSil, 6);
            tube(kb, kx, ky, 1.35, kx, ky + 1.25, 1.35, 0.08, woodSil, 6);
          }
          prevK = [kx, ky];
        }
        box(kb, 2.2, 3.6, 3.4, sil(0x7d7f78, 1), -17, 1.4, 0);
        box(kb, 2.2, 3.6, 3.4, sil(0x7d7f78, 1), 17, 1.4, 0);
      } else if (spot.id === 'mashu') {
        /* 中島：なだらかな島影 */
        var island = mesh(lm, new THREE.SphereGeometry(15, 28, 14), sil(0x2f5240, 1), -16, -3.4, -96);
        island.scale.set(1.35, 0.42, 0.72);
        var island2 = mesh(lm, new THREE.SphereGeometry(9, 22, 12), sil(0x38604a, 1), -30, -2.6, -90);
        island2.scale.set(1.2, 0.4, 0.7);
      } else if (spot.id === 'oirase') {
        /* 滝：岩壁＋白い流れ（テクスチャを流す） */
        var cliff = mesh(lm, new THREE.IcosahedronGeometry(9, 1), sil(0x4c5a4c, 1), 17, 3.2, -58);
        cliff.scale.set(1.15, 0.95, 0.7);
        var fallTex = canvasTex(64, 256, function (g, w, h) {
          g.clearRect(0, 0, w, h);
          for (var fi2 = 0; fi2 < 46; fi2++) {
            g.strokeStyle = 'rgba(240,250,252,' + (0.25 + rng() * 0.6) + ')';
            g.lineWidth = 1 + rng() * 2.6; g.beginPath();
            var fx = rng() * w; g.moveTo(fx, -8); g.lineTo(fx + (rng() - 0.5) * 7, h + 8); g.stroke();
          }
        }, 1, 1.6);
        var fallMat = basic(0xf2fafc, { transparent: true, opacity: fallTex ? 0.92 : 0.5, depthWrite: false });
        if (fallTex) fallMat.map = fallTex;
        var fall = mesh(lm, new THREE.PlaneGeometry(3.6, 11.5), fallMat, 15.4, 4.4, -52.6, 0.1, -0.18, 0);
        fall.renderOrder = 3;
        state.waterfall = { mat: fallMat, tex: fallTex };
        var fall2 = mesh(lm, new THREE.PlaneGeometry(1.7, 7.5), fallMat, 19.6, 2.9, -53.4, 0.1, -0.3, 0);
        fall2.renderOrder = 3;
      } else if (spot.id === 'suwa') {
        /* 湖畔の町：家並み＋灯り */
        var wallMats = [sil(0xb9b2a4, 0.95), sil(0xa89e90, 0.95), sil(0xc4bcac, 0.95)];
        var roofMat = sil(0x4c4a4e, 0.95);
        var winMat2 = std(0xffd9a0, 0.4, 0, { emissive: 0xffb45e, emissiveIntensity: (P.night + P.lamp * 0.35) * 1.5 });
        for (var hi = 0; hi < 17; hi++) {
          var hx = -78 + hi * 9.4 + (rng() - 0.5) * 3;
          if (Math.abs(hx) < 13) continue; // 中央は開ける
          var hw = 6 + rng() * 3.4, hh = 3.6 + rng() * 3.2, hz = -92 - rng() * 12;
          box(lm, hw, hh, 6, wallMats[hi % 3], hx, hh / 2 - 0.3, hz);
          var roof = mesh(lm, new THREE.ConeGeometry(hw * 0.78, 2.1, 4), roofMat, hx, hh + 0.75, hz, 0, Math.PI / 4, 0);
          roof.scale.z = 0.72;
          if (P.night > 0.25 || P.lamp > 0.4) box(lm, hw * 0.55, hh * 0.4, 0.15, winMat2, hx, hh * 0.48, hz + 3.08);
        }
      } else if (spot.id === 'towada') {
        /* 係留ボート（左手の入り江） */
        function moored(x, z, ry, hullC) {
          var g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = ry; lm.add(g);
          var hull = box(g, 2.0, 0.95, 6.4, sil(hullC, 0.7), 0, 0.32, 0);
          var bow = mesh(g, new THREE.ConeGeometry(1.0, 2.4, 4), sil(hullC, 0.7), 0, 0.32, -4.3, -Math.PI / 2, Math.PI / 4, 0);
          bow.scale.y = 1; bow.scale.x = 1;
          box(g, 1.7, 0.14, 7.6, sil(0xd9dcdc, 0.7), 0, 0.86, -0.5);
          box(g, 1.35, 0.85, 1.9, sil(0xe4e7e7, 0.7), 0, 1.32, 0.9);
          cyl(g, 0.06, 0.08, 4.6, sil(0x8a9296, 0.5), 0, 3.1, -1.7, 0, 0, 0, 8);
          tube(g, 0, 5.3, -1.7, 0, 1.0, -5.2, 0.02, sil(0x555f64, 0.6), 4);
          tube(g, 0, 5.3, -1.7, 0, 1.0, 2.9, 0.02, sil(0x555f64, 0.6), 4);
          return g;
        }
        state.moored = [moored(-30, -56, 0.5, 0x2c5d84), moored(-37, -64, 0.85, 0x7a3b32), moored(-24, -68, 0.2, 0x3c6b5a)];
      }
    }

    /* ---------- 鳥（遠景シルエット、羽ばたき） ---------- */
    state.birds = [];
    if (opts.timeBand !== '夜' && weather !== '雨') {
      var birdMat = basic(0x22303c, { side: THREE.DoubleSide, fog: true });
      var nb = isStream ? Math.max(2, Q.birds - 3) : Q.birds;
      for (var bdi2 = 0; bdi2 < nb; bdi2++) {
        var bird = new THREE.Group();
        var wingGeo = new THREE.PlaneGeometry(1.9, 0.42, 4, 1);
        var wp2 = wingGeo.attributes.position;
        for (var wi = 0; wi < wp2.count; wi++) {
          var wx = wp2.getX(wi);
          wp2.setX(wi, wx + 0.95); /* ピボットを付け根へ */
          wp2.setY(wi, wp2.getY(wi) * (1 - Math.abs(wx) / 1.6));
        }
        var wl = new THREE.Mesh(wingGeo, birdMat); bird.add(wl);
        var wr = new THREE.Mesh(wingGeo, birdMat); wr.scale.x = -1; bird.add(wr);
        var body = mesh(bird, new THREE.SphereGeometry(0.22, 8, 6), birdMat, 0, 0, 0);
        body.scale.set(0.8, 0.7, 2.1);
        bird.position.set(-70 + rng() * 140, 17 + rng() * 15, -66 - rng() * 46);
        var bscale = 0.8 + rng() * 0.9; bird.scale.set(bscale, bscale, bscale);
        scene.add(bird);
        state.birds.push({ g: bird, wl: wl, wr: wr, speed: 2.2 + rng() * 2.4,
          off: rng() * 200, y: bird.position.y, z: bird.position.z, flap: 5.5 + rng() * 3 });
      }
    }

    /* ---------- 雨 ---------- */
    if (weather === '雨') {
      var rn = Q.rain, rpos = new Float32Array(rn * 6), rbase = new Float32Array(rn * 3);
      for (var rii = 0; rii < rn; rii++) {
        rbase[rii * 3] = (rng() - 0.5) * 34;
        rbase[rii * 3 + 1] = rng() * 15;
        rbase[rii * 3 + 2] = 6 - rng() * 30;
      }
      var rgeo2 = new THREE.BufferGeometry();
      rgeo2.setAttribute('position', new THREE.Float32BufferAttribute(rpos, 3));
      var rain = new THREE.LineSegments(rgeo2,
        new THREE.LineBasicMaterial({ color: 0xcfe0e8, transparent: true, opacity: 0.38 }));
      rain.frustumCulled = false; scene.add(rain);
      state.rain = { mesh: rain, base: rbase, n: rn };
    }

    /* ---------- 竿・リール（右下前景、3分割ブランク） ---------- */
    var rodPalettes = [
      { blank: 0x3a3f45, accent: 0x8a9296 }, { blank: 0x2e3a44, accent: 0xb9c2c7 },
      { blank: 0x24344e, accent: 0xd8b13c }, { blank: 0x1e2c3e, accent: 0xe8c65a },
      { blank: 0x33241e, accent: 0xf0d078 }, { blank: 0x14202e, accent: 0xffd76a }
    ];
    var rp = rodPalettes[clamp(Math.floor(rank / 3), 0, rodPalettes.length - 1)];
    var thick = (0.86 + Math.min(rank, 12) * 0.045) * (isStream ? 0.8 : 1);
    var rodGroup = new THREE.Group();
    rodGroup.position.set(0.82, 0.08, 4.85);
    rodGroup.rotation.set(state.rodBaseX, -0.06, state.rodBaseZ);
    scene.add(rodGroup); state.rod = rodGroup;

    var blankMat = std(rp.blank, 0.34, 0.35);
    var accentMat = std(rp.accent, 0.28, 0.85);
    var segLens = isStream ? [2.5, 2.35, 2.1] : [2.35, 2.15, 1.95];
    var segR = [[0.052, 0.042], [0.042, 0.03], [0.03, 0.013]];
    state.segs = [];
    var parentSeg = rodGroup;
    var guideMat = std(0xd6dde0, 0.22, 0.95);
    for (var sgi2 = 0; sgi2 < 3; sgi2++) {
      var segG = new THREE.Group();
      if (sgi2 > 0) segG.position.y = segLens[sgi2 - 1];
      parentSeg.add(segG); state.segs.push(segG);
      var blank = cyl(segG, segR[sgi2][1] * thick, segR[sgi2][0] * thick, segLens[sgi2], blankMat, 0, segLens[sgi2] / 2, 0, 0, 0, 0, 14);
      shadowed(blank, true, false);
      /* 継ぎ目の補強リング */
      if (sgi2 > 0) cyl(segG, segR[sgi2][0] * thick * 1.22, segR[sgi2][0] * thick * 1.22, 0.09, accentMat, 0, 0.03, 0, 0, 0, 0, 14);
      /* ガイドリング（糸を通す側 = ローカル +z） */
      var guides = sgi2 === 0 ? [0.62, 0.9] : sgi2 === 1 ? [0.3, 0.62, 0.9] : [0.28, 0.55, 0.8, 0.985];
      guides.forEach(function (gf) {
        var gy = segLens[sgi2] * gf;
        var gr = (0.085 - sgi2 * 0.018 - gf * 0.02) * (isStream ? 0.72 : 1);
        var ring = mesh(segG, new THREE.TorusGeometry(Math.max(0.032, gr), 0.011, 8, 20), guideMat,
          0, gy, gr + 0.035, Math.PI / 2, 0, 0);
        tube(segG, 0, gy - 0.05, 0.01, 0, gy, gr + 0.03, 0.012, guideMat, 6);
        if (sgi2 === 2 && gf > 0.97) state.tipGuide = ring;
      });
      parentSeg = segG;
    }
    state.tip = new THREE.Object3D();
    state.tip.position.y = segLens[2];
    parentSeg.add(state.tip);

    /* グリップ・リールシート・バット */
    var gripMat = std(isStream ? 0xc8a878 : 0x2b2f33, 0.92);
    var grip = cyl(rodGroup, 0.068 * thick, 0.078 * thick, isStream ? 0.85 : 1.25, gripMat, 0, isStream ? 0.1 : -0.12, 0, 0, 0, 0, 14);
    shadowed(grip, true, false);
    if (!isStream) {
      for (var gri = 0; gri < 5; gri++) {
        mesh(rodGroup, new THREE.TorusGeometry(0.074 * thick, 0.008, 6, 18), std(0x454b50, 0.8),
          0, -0.55 + gri * 0.24, 0, Math.PI / 2, 0, 0);
      }
    }
    cyl(rodGroup, 0.082 * thick, 0.082 * thick, 0.3, accentMat, 0, isStream ? -0.42 : 0.62, 0, 0, 0, 0, 14);
    cyl(rodGroup, 0.075 * thick, 0.085 * thick, 0.16, std(0x1c1f22, 0.6), 0, isStream ? -0.62 : -0.82, 0, 0, 0, 0, 14);

    /* リール：金スプール、rank で色・大きさが変わる */
    var reel = new THREE.Group();
    var goldMat = std(rank >= 9 ? 0xf2c94c : rank >= 5 ? 0xd8b13c : rank >= 2 ? 0xb9a24e : 0x9aa4a8, 0.26, 0.92);
    var reelBodyMat = std(rank >= 9 ? 0x1a2432 : 0x2c3339, 0.38, 0.7);
    var reelScale = 0.9 + Math.min(rank, 12) * 0.028;
    reel.scale.set(reelScale, reelScale, reelScale);
    rodGroup.add(reel); state.reel = reel;
    if (!isStream) {
      /* スピニングリール（竿の下側 +z へ垂らす） */
      reel.position.set(0, 0.58, 0.17);
      tube(reel, 0, 0.16, -0.14, 0, 0.02, 0.02, 0.035, reelBodyMat, 8);      // フット
      var rbody = mesh(reel, new THREE.SphereGeometry(0.17, 16, 12), reelBodyMat, 0, -0.08, 0.05);
      rbody.scale.set(0.82, 1.05, 1.15); shadowed(rbody, true, false);
      cyl(reel, 0.155, 0.155, 0.07, reelBodyMat, 0, 0.1, 0.1, 0, 0, 0, 20);   // ローター
      var spool = cyl(reel, 0.135, 0.15, 0.17, goldMat, 0, 0.24, 0.1, 0, 0, 0, 22);
      shadowed(spool, true, false);
      cyl(reel, 0.155, 0.155, 0.035, goldMat, 0, 0.34, 0.1, 0, 0, 0, 22);     // スプールリップ
      cyl(reel, 0.07, 0.09, 0.07, reelBodyMat, 0, 0.39, 0.1, 0, 0, 0, 14);    // ドラグノブ
      var bail = mesh(reel, new THREE.TorusGeometry(0.21, 0.014, 8, 28), guideMat, 0, 0.2, 0.1, Math.PI / 2, 0, 0);
      bail.scale.y = 1; state.bail = bail;
      /* ハンドル（巻きで回る） */
      var handle = new THREE.Group(); handle.position.set(0.15, -0.08, 0.05); reel.add(handle);
      tube(handle, 0, 0, 0, 0.05, -0.2, 0.1, 0.028, guideMat, 8);
      var knob = cyl(handle, 0.055, 0.055, 0.17, std(0x23282c, 0.7), 0.08, -0.24, 0.14, Math.PI / 2.4, 0, 0, 12);
      shadowed(knob, true, false);
      state.handle = handle;
    } else {
      /* フライリール（大きな円盤スプール、軸は横向き） */
      reel.position.set(0, -0.42, 0.05);
      tube(reel, 0, 0.14, -0.04, 0, 0.02, 0.02, 0.032, reelBodyMat, 8);
      var fspool = cyl(reel, 0.24, 0.24, 0.11, goldMat, 0, -0.12, 0.05, 0, 0, Math.PI / 2, 26);
      shadowed(fspool, true, false);
      cyl(reel, 0.185, 0.185, 0.13, std(0xe8e2d2, 0.85), 0, -0.12, 0.05, 0, 0, Math.PI / 2, 22); // ライン
      cyl(reel, 0.07, 0.07, 0.16, reelBodyMat, 0, -0.12, 0.05, 0, 0, Math.PI / 2, 14);
      var fhandle = new THREE.Group(); fhandle.position.set(0.09, -0.12, 0.05); reel.add(fhandle);
      cyl(fhandle, 0.04, 0.04, 0.14, std(0x6e5138, 0.8), 0.06, 0.17, 0, 0, 0, Math.PI / 2, 10);
      state.handle = fhandle;
    }

    /* 糸（竿先→ウキ/毛バリ、ベジェで垂らす） */
    var LINE_PTS = 26;
    var linePos = new Float32Array(LINE_PTS * 3);
    var lineGeo = new THREE.BufferGeometry();
    lineGeo.setAttribute('position', new THREE.Float32BufferAttribute(linePos, 3));
    var line = new THREE.Line(lineGeo, new THREE.LineBasicMaterial({
      color: isStream ? 0xf0e6cc : 0xdfe9ee, transparent: true, opacity: 0.85 }));
    line.frustumCulled = false; scene.add(line);
    state.line = line; state.linePos = linePos; state.linePts = LINE_PTS;

    /* ウキ（渓流は毛バリ＋インジケーター） */
    var floatG = new THREE.Group(); scene.add(floatG); state.floatG = floatG;
    state.floatBase = new THREE.Vector3(isStream ? -0.7 : -1.05, 0.02, isStream ? -11.5 : -13.5);
    if (!isStream) {
      cyl(floatG, 0.055, 0.075, 0.34, std(0xe8452e, 0.45), 0, 0.1, 0, 0, 0, 0, 12);
      cyl(floatG, 0.075, 0.06, 0.16, std(0xf4f1e8, 0.5), 0, -0.12, 0, 0, 0, 0, 12);
      cyl(floatG, 0.014, 0.014, 0.3, std(0xffd23c, 0.4, 0, { emissive: 0xcc8f00, emissiveIntensity: P.night * 0.9 }), 0, 0.4, 0, 0, 0, 0, 8);
    } else {
      var fly = mesh(floatG, new THREE.SphereGeometry(0.09, 10, 8), std(0xd8c9a8, 1), 0, 0.05, 0);
      fly.scale.set(1, 0.7, 1.5);
      mesh(floatG, new THREE.ConeGeometry(0.09, 0.3, 8), std(0x8a6a48, 1), 0, 0.14, 0, 0.7, 0, 0);
      cyl(floatG, 0.045, 0.045, 0.12, std(0xff8c3a, 0.5), 0.35, 0.06, 0.5, 0, 0, 0, 10);
    }
    /* 波紋リング */
    state.ripples = [];
    for (var rpi = 0; rpi < 3; rpi++) {
      var rmat = basic(0xeaf6f8, { transparent: true, opacity: 0.3, depthWrite: false, side: THREE.DoubleSide });
      var ring2 = mesh(scene, new THREE.RingGeometry(0.42, 0.5, 36), rmat, 0, 0.06, 0, -Math.PI / 2, 0, 0);
      ring2.renderOrder = 2;
      state.ripples.push({ m: ring2, mat: rmat, off: rpi / 3 });
    }
    /* 水しぶき（アタリ・ファイト時） */
    var SP_N = 42, spPos = new Float32Array(SP_N * 3), spSeed = [];
    for (var spi = 0; spi < SP_N; spi++) spSeed.push([rng() * Math.PI * 2, 0.4 + rng() * 1.1, rng()]);
    var spGeo = new THREE.BufferGeometry();
    spGeo.setAttribute('position', new THREE.Float32BufferAttribute(spPos, 3));
    var splash = new THREE.Points(spGeo, new THREE.PointsMaterial({
      color: 0xeaf7fa, size: 0.13, transparent: true, opacity: 0, depthWrite: false }));
    splash.frustumCulled = false; scene.add(splash);
    state.splash = { mesh: splash, pos: spPos, seed: spSeed, n: SP_N };

    return {
      rod: rodGroup,
      water: water,
      rendererHints: { shadowMap: Q.shadow, shadowMapSize: Q.shadowSize }
    };
  }

  /* ---------- 毎フレーム更新 ---------- */
  var _tipW = null, _floatW = null;
  function updateScene3D(t, phase, dragX) {
    if (!cur) return;
    var THREE = cur.THREE;
    if (!_tipW) { _tipW = new THREE.Vector3(); _floatW = new THREE.Vector3(); }
    var dt = clamp(t - (cur.lastT || t), 0, 0.1) || 0.016;
    cur.lastT = t;
    phase = phase || 'idle';
    dragX = clamp(dragX || 0, -1, 1);
    cur.drag = lerp(cur.drag, phase === 'fight' ? dragX : 0, 1 - Math.exp(-dt * 7));

    if (cur.waterUniforms) cur.waterUniforms.uTime.value = t;
    if (cur.skyUniforms) cur.skyUniforms.uTime.value = t;

    /* 竿のしなり：phase 別目標値へ滑らかに寄せる */
    var bendTarget = { idle: 0.05, gauge: 0.16, wait: 0.13, bite: 0.42, fight: 0.62, circle: 0.34 }[phase];
    if (bendTarget == null) bendTarget = 0.08;
    if (phase === 'fight') bendTarget += Math.abs(cur.drag) * 0.22 + Math.sin(t * 9) * 0.035;
    if (phase === 'bite') bendTarget += Math.sin(t * 22) * 0.05;
    if (phase === 'gauge') bendTarget += Math.sin(t * 3.2) * 0.1;
    cur.bend = lerp(cur.bend, bendTarget, 1 - Math.exp(-dt * (phase === 'bite' ? 16 : 6)));
    var weights = [0.22, 0.38, 0.4]; // 元竿より穂先がよく曲がる
    for (var i = 0; i < 3; i++) {
      if (cur.segs[i]) cur.segs[i].rotation.x = -cur.bend * weights[i] * 1.55;
    }
    /* 竿全体の構え：fight は dragX で倒れ、gauge は振りかぶり、idle は微揺れ */
    var sway = Math.sin(t * 1.15) * 0.012;
    var castSwing = phase === 'gauge' ? Math.sin(t * 3.2) * 0.16 : 0;
    cur.rod.rotation.x = cur.rodBaseX + castSwing * 0.7 - (phase === 'fight' ? 0.1 : 0) + sway;
    cur.rod.rotation.z = cur.rodBaseZ + cur.drag * 0.5 + sway * 1.6;
    cur.rod.rotation.y = -0.06 - cur.drag * 0.28;
    cur.rod.position.y = 0.08 + Math.sin(t * 1.3) * 0.02 + (phase === 'fight' ? Math.sin(t * 9) * 0.012 : 0);
    /* リールハンドル：wait（巻き）と fight で回る */
    if (cur.handle) {
      var spin = phase === 'fight' ? 7.5 : phase === 'wait' && !cur.isStream ? 2.6 : 0;
      cur.handle.rotation.x += spin * dt;
    }

    /* 船の揺れ／係留ボートの微揺れ */
    if (cur.boat) {
      cur.boat.rotation.z = Math.sin(t * 0.85) * 0.014;
      cur.boat.rotation.x = Math.sin(t * 0.62 + 1.2) * 0.008;
      cur.boat.position.y = Math.sin(t * 0.95) * 0.045;
    }
    if (cur.moored) cur.moored.forEach(function (b, bi) {
      b.rotation.z = Math.sin(t * 0.8 + bi * 1.7) * 0.02;
      b.position.y = Math.sin(t * 0.9 + bi) * 0.06;
    });
    if (cur.wakes) cur.wakes.forEach(function (m, wi) {
      m.opacity = (wi % 2 ? 0.36 : 0.28) + Math.sin(t * 1.7 + wi * 2.1) * 0.09;
    });
    if (cur.waterfall && cur.waterfall.tex) cur.waterfall.tex.offset.y = -(t * 0.55 % 1);
    if (cur.lamp) cur.lamp.intensity = cur.lampBase * (0.92 + Math.sin(t * 7.3) * 0.05 + Math.sin(t * 13.7) * 0.03);

    /* ウキ：浮沈・漂い。bite で沈み、fight で引きずられる */
    var fb = cur.floatBase;
    var driftX = cur.isStream ? Math.sin(t * 0.35) * 0.8 : Math.sin(t * 0.22) * 0.55;
    var driftZ = cur.isStream ? Math.sin(t * 0.5) * 1.4 : Math.cos(t * 0.17) * 0.8;
    var sink = phase === 'bite' ? -0.42 : phase === 'fight' ? -0.3 : phase === 'circle' ? -0.12 : 0;
    if (phase === 'wait' && !cur.isStream) sink = Math.sin(t * 2.1) * 0.035 - 0.02; // 前アタリの上下
    var fightPull = phase === 'fight' ? cur.drag * 1.6 : 0;
    cur.floatG.position.set(
      fb.x + driftX + fightPull,
      fb.y + sink + Math.sin(t * 1.9) * 0.045,
      fb.z + driftZ + (phase === 'fight' ? Math.sin(t * 2.6) * 0.7 : 0));
    cur.floatG.rotation.z = Math.sin(t * 1.6) * 0.14 + (phase === 'bite' ? 0.3 : 0);
    cur.floatG.rotation.x = Math.cos(t * 1.35) * 0.1;

    /* 波紋 */
    cur.ripples.forEach(function (r) {
      var k = (t * 0.32 + r.off) % 1;
      var s = 0.6 + k * (phase === 'fight' || phase === 'bite' ? 4.4 : 2.6);
      r.m.scale.set(s, s, s);
      r.m.position.set(cur.floatG.position.x, 0.06, cur.floatG.position.z);
      r.mat.opacity = (1 - k) * (phase === 'idle' || phase === 'gauge' ? 0.1 : 0.34);
    });
    /* 水しぶき */
    if (cur.splash) {
      var sp = cur.splash;
      var active = phase === 'bite' || phase === 'fight' || phase === 'circle';
      sp.mesh.material.opacity = lerp(sp.mesh.material.opacity, active ? 0.9 : 0, 1 - Math.exp(-dt * 8));
      if (sp.mesh.material.opacity > 0.02) {
        for (var pi = 0; pi < sp.n; pi++) {
          var sd = sp.seed[pi];
          var life = (t * 1.5 + sd[2]) % 1;
          var rad = sd[1] * life * 0.85;
          sp.pos[pi * 3] = cur.floatG.position.x + Math.cos(sd[0]) * rad;
          sp.pos[pi * 3 + 1] = 0.08 + life * (1 - life) * 2.4 * sd[1];
          sp.pos[pi * 3 + 2] = cur.floatG.position.z + Math.sin(sd[0]) * rad;
        }
        sp.mesh.geometry.attributes.position.needsUpdate = true;
      }
    }

    /* 糸：竿先→ウキ。たるみは phase で変わる（fight は張る、フライはループ） */
    if (cur.tip && cur.line) {
      if (cur.rod.updateMatrixWorld) cur.rod.updateMatrixWorld(true);
      cur.tip.getWorldPosition(_tipW);
      _floatW.copy(cur.floatG.position); _floatW.y += 0.32;
      var sag = phase === 'fight' ? 0.12 : phase === 'bite' ? 0.3 : cur.isStream ? -0.55 : 0.85;
      var midX = (_tipW.x + _floatW.x) / 2 + (cur.isStream ? Math.sin(t * 1.4) * 0.5 : cur.drag * 0.4);
      var midY = (_tipW.y + _floatW.y) / 2 - sag;
      var midZ = (_tipW.z + _floatW.z) / 2;
      for (var li = 0; li < cur.linePts; li++) {
        var u = li / (cur.linePts - 1), iu = 1 - u;
        cur.linePos[li * 3] = iu * iu * _tipW.x + 2 * iu * u * midX + u * u * _floatW.x;
        cur.linePos[li * 3 + 1] = iu * iu * _tipW.y + 2 * iu * u * midY + u * u * _floatW.y;
        cur.linePos[li * 3 + 2] = iu * iu * _tipW.z + 2 * iu * u * midZ + u * u * _floatW.z;
      }
      cur.line.geometry.attributes.position.needsUpdate = true;
    }

    /* 鳥 */
    if (cur.birds) cur.birds.forEach(function (b) {
      var bx = -95 + ((t * b.speed + b.off) % 190);
      b.g.position.set(bx, b.y + Math.sin(t * 0.9 + b.off) * 1.1, b.z);
      var flap = Math.sin(t * b.flap + b.off) * 0.62;
      b.wl.rotation.z = flap; b.wr.rotation.z = -flap;
    });
    /* 雨 */
    if (cur.rain) {
      var rp2 = cur.rain.mesh.geometry.attributes.position;
      var arr = rp2.array;
      for (var ri2 = 0; ri2 < cur.rain.n; ri2++) {
        var ry = 15 - ((cur.rain.base[ri2 * 3 + 1] + t * 11) % 15);
        var rx = cur.rain.base[ri2 * 3], rz = cur.rain.base[ri2 * 3 + 2];
        arr[ri2 * 6] = rx; arr[ri2 * 6 + 1] = ry; arr[ri2 * 6 + 2] = rz;
        arr[ri2 * 6 + 3] = rx + 0.06; arr[ri2 * 6 + 4] = ry - 0.55; arr[ri2 * 6 + 5] = rz;
      }
      rp2.needsUpdate = true;
    }
  }

  root.buildScene3D = buildScene3D;
  root.updateScene3D = updateScene3D;
})();
