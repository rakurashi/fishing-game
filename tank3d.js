/* tank3d.js — 日本全国釣り紀行 3D水槽
 * 魚はイラストのアルファ形状から体型プロファイルを抽出し、楕円断面の
 * 立体メッシュにイラストを平面投影して泳がせる（板ポリではない）。
 * 環境はプロシージャル（砂底コースティクス・水草・岩・流木・光の筋・泡）。
 * three.js は同梱ファイル、CDN不使用。WebGL不可時は {failed:true} を返し
 * game.js 側が従来2D表示にフォールバックする。
 */
import * as THREE from "./three.module.min.js";

const clamp=(v,a,b)=>v<a?a:v>b?b:v;
const lerp=(a,b,t)=>a+(b-a)*t;
function mulberry(seed){let s=seed>>>0;return()=>{s=s+1831565813>>>0;let t=s;t=Math.imul(t^t>>>15,t|1);t^=t+Math.imul(t^t>>>7,t|61);return((t^t>>>14)>>>0)/4294967296}}
const hashStr=s=>{let h=2166136261;for(let i=0;i<s.length;i++){h^=s.charCodeAt(i);h=Math.imul(h,16777619)}return h>>>0};

const TIER_SIZE={5:{w:7.0,h:3.35,d:2.5,plants:46,rocks:6},12:{w:8.8,h:3.7,d:3.1,plants:72,rocks:9},30:{w:11.2,h:4.1,d:3.9,plants:104,rocks:13}};

/* ---------- シェーダー ---------- */
const FISH_VERT=`
uniform float uTime,uPhase,uFreq,uAmp,uFlip;
varying vec2 vUv; varying float vDepth;
void main(){
  vUv=uv;
  vec3 p=position;
  float tail=pow(uv.x,1.6);
  float wave=sin(uv.x*4.2-uTime*uFreq+uPhase);
  p.z+=wave*uAmp*tail;
  p.y+=sin(uv.x*2.6-uTime*uFreq*0.92+uPhase)*uAmp*0.22*tail;
  vec4 mv=modelViewMatrix*vec4(p,1.0);
  vDepth=-mv.z;
  gl_Position=projectionMatrix*mv;
}`;
const FISH_FRAG=`
uniform sampler2D uTex;
uniform float uBoss,uSel,uTime,uAlpha;
uniform vec3 uFog; uniform float uFogNear,uFogFar;
varying vec2 vUv; varying float vDepth;
void main(){
  vec4 c=texture2D(uTex,vUv);
  if(c.a<0.03) discard;
  /* 水中らしい青緑の色かぶり＋上からの光 */
  c.rgb*=vec3(0.86,0.97,1.02);
  c.rgb+=vec3(0.02,0.05,0.06)*vUv.y;
  if(uBoss>0.5){
    float pulse=0.5+0.5*sin(uTime*2.2);
    c.rgb=mix(c.rgb,c.rgb*vec3(1.18,1.05,0.72)+vec3(0.10,0.06,0.0),0.55+0.2*pulse);
  }
  if(uSel>0.5) c.rgb*=1.12;
  float f=smoothstep(uFogNear,uFogFar,vDepth);
  c.rgb=mix(c.rgb,uFog,f*0.72);
  gl_FragColor=vec4(c.rgb,c.a*uAlpha);
}`;

/* 立体魚体：頂点で体全体がねじれるうねり＋法線回転近似 */
const BODY_VERT=`
uniform float uTime,uPhase,uFreq,uAmp;
varying vec2 vUv; varying float vDepth; varying vec3 vNormal; varying float vLocalY;
void main(){
  vUv=uv;
  vec3 p=position;
  float t=clamp(p.x+0.5,0.0,1.0);
  float bend=pow(t,1.7);
  float ph=t*4.6-uTime*uFreq+uPhase;
  p.z+=sin(ph)*uAmp*bend+sin(-uTime*uFreq+uPhase)*uAmp*0.16*(1.0-t);
  p.y+=sin(t*2.8-uTime*uFreq*0.92+uPhase)*uAmp*0.20*bend;
  float dzdx=cos(ph)*uAmp*(4.6*bend+1.7*pow(t,0.7)*0.4);
  vec3 n=normal;
  float ca=1.0/sqrt(1.0+dzdx*dzdx), sa=dzdx*ca;
  n=vec3(n.x*ca-n.z*sa,n.y,n.x*sa+n.z*ca);
  vNormal=normalize(normalMatrix*n);
  vLocalY=position.y;
  vec4 mv=modelViewMatrix*vec4(p,1.0);
  vDepth=-mv.z;
  gl_Position=projectionMatrix*mv;
}`;
const BODY_FRAG=`
uniform sampler2D uTex;
uniform float uBoss,uSel,uTime;
uniform vec3 uColor,uFog; uniform float uFogNear,uFogFar;
varying vec2 vUv; varying float vDepth; varying vec3 vNormal; varying float vLocalY;
void main(){
  vec4 tex=texture2D(uTex,vUv);
  vec3 base=mix(uColor,tex.rgb,smoothstep(0.04,0.5,tex.a));
  vec3 n=normalize(vNormal);
  vec3 lightDir=normalize(vec3(0.35,0.85,0.45));
  float diff=max(dot(n,lightDir),0.0);
  float top=max(n.y,0.0);
  vec3 col=base*(0.64+0.55*diff+0.16*top);
  /* 背は深く、腹は明るく */
  col*=1.0+clamp(-vLocalY*1.4,-0.16,0.20);
  /* 水中らしい青緑の色かぶり */
  col*=vec3(0.88,0.98,1.03);
  /* 濡れた光沢と縁の光（立体感） */
  vec3 viewDir=vec3(0.0,0.0,1.0);
  float spec=pow(max(dot(reflect(-lightDir,n),viewDir),0.0),46.0);
  col+=vec3(0.75,0.88,0.92)*spec*0.38;
  float fres=pow(1.0-abs(dot(n,viewDir)),2.6);
  col+=vec3(0.35,0.62,0.72)*fres*0.30;
  if(uBoss>0.5){
    float pulse=0.5+0.5*sin(uTime*2.2);
    col=mix(col,col*vec3(1.20,1.06,0.70)+vec3(0.10,0.06,0.0),0.50+0.22*pulse);
  }
  if(uSel>0.5) col*=1.13;
  float f=smoothstep(uFogNear,uFogFar,vDepth);
  col=mix(col,uFog,f*0.72);
  gl_FragColor=vec4(col,1.0);
}`;
const SIL_FRAG=`
uniform sampler2D uTex; uniform vec3 uColor; uniform float uAlpha;
varying vec2 vUv; varying float vDepth;
void main(){
  float a=texture2D(uTex,vUv).a;
  if(a<0.03) discard;
  gl_FragColor=vec4(uColor,a*uAlpha);
}`;
const BG_FRAG=`
uniform float uTime; varying vec2 vUv;
void main(){
  vec3 top=vec3(0.10,0.36,0.48), mid=vec3(0.03,0.21,0.36), bot=vec3(0.01,0.09,0.20);
  vec3 c=mix(bot,mid,smoothstep(0.0,0.55,vUv.y));
  c=mix(c,top,smoothstep(0.55,1.0,vUv.y));
  /* 斜めの光の筋（ゆっくり流れる） */
  float rays=pow(max(0.0,sin((vUv.x*7.0+vUv.y*2.6)+uTime*0.11)),3.0);
  rays+=0.6*pow(max(0.0,sin((vUv.x*11.0-vUv.y*1.8)-uTime*0.07+2.0)),4.0);
  c+=vec3(0.45,0.52,0.42)*rays*smoothstep(0.25,1.0,vUv.y)*0.10;
  /* 奥の岩影っぽい濃淡 */
  float shade=0.5+0.5*sin(vUv.x*23.0+sin(vUv.x*7.0)*2.0);
  c*=0.92+0.08*shade*smoothstep(0.45,0.0,vUv.y);
  float vig=smoothstep(1.25,0.35,distance(vUv,vec2(0.5,0.55)));
  c*=0.72+0.28*vig;
  gl_FragColor=vec4(c,1.0);
}`;
const PLAIN_VERT=`varying vec2 vUv; varying vec3 vPos;
void main(){vUv=uv; vPos=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}`;
const FLOOR_FRAG=`
uniform float uTime; varying vec2 vUv; varying vec3 vPos;
float caustic(vec2 uv,float t){
  vec2 p=mod(uv*6.28318,6.28318)-250.0;
  vec2 i=p; float c=1.0; float inten=0.005;
  for(int n=0;n<4;n++){
    float tt=t*(1.0-(3.5/float(n+1)));
    i=p+vec2(cos(tt-i.x)+sin(tt+i.y),sin(tt-i.y)+cos(tt+i.x));
    c+=1.0/length(vec2(p.x/(sin(i.x+tt)/inten),p.y/(cos(i.y+tt)/inten)));
  }
  c/=4.0; c=1.17-pow(c,1.4);
  return pow(abs(c),7.0);
}
void main(){
  vec3 sand=mix(vec3(0.16,0.15,0.10),vec3(0.26,0.24,0.16),vUv.y);
  float grain=fract(sin(dot(floor(vPos.xz*22.0),vec2(12.9898,78.233)))*43758.5453);
  sand*=0.92+0.14*grain;
  float ca=caustic(vPos.xz*vec2(0.09,0.20),uTime*0.55);
  vec3 c=sand*vec3(0.45,0.62,0.72)+vec3(0.55,0.75,0.78)*ca*0.55;
  float fade=smoothstep(1.0,0.25,vUv.y);
  c=mix(vec3(0.02,0.13,0.24),c,0.30+0.70*fade);
  gl_FragColor=vec4(c,1.0);
}`;
const SURFACE_FRAG=`
uniform float uTime; varying vec2 vUv; varying vec3 vPos;
void main(){
  vec2 p=vPos.xz*0.55;
  float n=sin(p.x*2.1+uTime*0.9)*sin(p.y*2.7-uTime*0.7)
        +0.6*sin(p.x*4.3-uTime*1.3+p.y*1.7)
        +0.4*sin(p.y*6.1+uTime*1.7);
  float glow=smoothstep(0.55,1.55,n);
  vec3 c=mix(vec3(0.10,0.38,0.52),vec3(0.75,0.95,1.0),glow);
  float a=0.42+0.55*glow;
  gl_FragColor=vec4(c,a);
}`;
const PLANT_VERT=`
uniform float uTime;
attribute float aPhase;
attribute float aTint;
varying vec2 vUv; varying float vShade; varying float vTint;
void main(){
  vUv=uv; vTint=aTint;
  vec3 p=position;
  float sway=sin(uTime*0.9+aPhase+uv.y*2.4)*0.16*uv.y*uv.y;
  p.x+=sway; p.z+=cos(uTime*0.7+aPhase*1.3+uv.y*2.0)*0.07*uv.y*uv.y;
  vShade=0.55+0.45*uv.y;
  gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.0);
}`;
const PLANT_FRAG=`
varying vec2 vUv; varying float vShade; varying float vTint;
void main(){
  vec3 base=vec3(0.015,0.13,0.09), tip=vec3(0.08,0.34,0.19);
  /* 赤系・黄緑系の水草を混ぜて密度と色味を出す */
  vec3 rBase=vec3(0.16,0.03,0.045), rTip=vec3(0.48,0.13,0.10);
  vec3 yBase=vec3(0.05,0.14,0.03), yTip=vec3(0.30,0.42,0.10);
  float red=smoothstep(0.72,0.95,vTint);
  float yel=smoothstep(0.45,0.65,vTint)*(1.0-red);
  base=mix(mix(base,yBase,yel),rBase,red);
  tip=mix(mix(tip,yTip,yel),rTip,red);
  vec3 c=mix(base,tip,vUv.y)*vShade;
  float edge=smoothstep(0.0,0.25,vUv.x)*smoothstep(1.0,0.75,vUv.x);
  gl_FragColor=vec4(c,0.92*edge+0.08);
}`;
const RAY_FRAG=`
uniform float uTime,uSeed; varying vec2 vUv;
void main(){
  float a=pow(sin(vUv.x*3.14159),2.0)*pow(vUv.y,1.6);
  a*=0.045+0.018*sin(uTime*0.35+uSeed);
  gl_FragColor=vec4(vec3(0.92,0.85,0.62),a);
}`;
const GLASS_FRAG=`
uniform float uShift; varying vec2 vUv;
void main(){
  float band=smoothstep(0.34,0.0,abs(vUv.x*0.9+vUv.y*0.45-0.62-uShift));
  float band2=smoothstep(0.16,0.0,abs(vUv.x*0.9+vUv.y*0.45-1.05-uShift));
  float a=band*0.10+band2*0.06;
  a+=smoothstep(0.012,0.0,abs(vUv.y-0.985))*0.20;
  gl_FragColor=vec4(vec3(0.85,0.96,1.0),a);
}`;
const POINTS_VERT=`
attribute float aSize; attribute float aAlpha;
varying float vA;
void main(){
  vA=aAlpha;
  vec4 mv=modelViewMatrix*vec4(position,1.0);
  gl_PointSize=aSize*(30.0/max(1.0,-mv.z));
  gl_Position=projectionMatrix*mv;
}`;
const POINTS_FRAG=`
uniform vec3 uColor; uniform float uRing;
varying float vA;
void main(){
  vec2 d=gl_PointCoord-0.5; float r=length(d)*2.0;
  float a;
  if(uRing>0.5){ a=smoothstep(1.0,0.82,r)*smoothstep(0.45,0.8,r)*0.9+smoothstep(0.35,0.0,r)*0.25; }
  else{ a=smoothstep(1.0,0.15,r); }
  gl_FragColor=vec4(uColor,a*vA);
}`;

export function mountTank3D(host,opts){
  let renderer;
  try{
    renderer=new THREE.WebGLRenderer({antialias:true,alpha:false,powerPreference:'high-performance'});
  }catch(e){return{failed:true}}
  if(!renderer||!renderer.getContext())return{failed:true};

  const reduced=!!opts.reduced;
  const timeScale=reduced?0.35:1;
  let quality=opts.quality||'auto';
  let tierCap=opts.tierCap||5;
  let dims=TIER_SIZE[tierCap]||TIER_SIZE[5];
  let selected=opts.selected||0;
  let disposed=false,raf=0,lastT=performance.now(),elapsed=0;
  let camTX=0,camTY=0,camX=0,camY=0;
  let feedUntil=-1,foodCenter=new THREE.Vector3(0,1.6,0);
  const rand=mulberry(20261228);

  const scene=new THREE.Scene();
  scene.fog=new THREE.Fog(0x0a3550,14,34);
  const camera=new THREE.PerspectiveCamera(42,1.6,0.1,80);

  renderer.domElement.style.cssText='display:block;width:100%;height:100%;touch-action:pan-y;cursor:grab';
  renderer.domElement.setAttribute('aria-label','3D水槽。ドラッグで視点、魚をタップで詳細');
  host.appendChild(renderer.domElement);

  const dprFor=q=>q==='low'?1:q==='mid'?Math.min(devicePixelRatio||1,1.5):q==='high'?Math.min(devicePixelRatio||1,2):Math.min(devicePixelRatio||1,1.75);
  let curDpr=dprFor(quality);
  renderer.setPixelRatio(curDpr);

  /* ライト（岩・流木用） */
  scene.add(new THREE.HemisphereLight(0xbfe8f2,0x14384a,0.85));
  const sun=new THREE.DirectionalLight(0xffe3b0,1.7);sun.position.set(3,9,5);scene.add(sun);
  const fill=new THREE.PointLight(0x66c4dd,18,30);fill.position.set(0,2,7);scene.add(fill);

  const timeUniforms=[];
  const regTime=u=>{timeUniforms.push(u);return u};

  /* 背景 */
  const bgMat=new THREE.ShaderMaterial({vertexShader:PLAIN_VERT,fragmentShader:BG_FRAG,depthWrite:false,
    uniforms:{uTime:regTime({value:0})}});
  const bg=new THREE.Mesh(new THREE.PlaneGeometry(70,36),bgMat);
  bg.position.z=-16;scene.add(bg);

  let envGroup=null;
  function buildEnv(){
    if(envGroup){scene.remove(envGroup);envGroup.traverse(o=>{if(o.geometry)o.geometry.dispose();if(o.material&&o.material.dispose)o.material.dispose()})}
    envGroup=new THREE.Group();
    const {w,h,d}=dims;
    const r=mulberry(777+tierCap*13);
    /* 砂底 */
    const floor=new THREE.Mesh(new THREE.PlaneGeometry(w*2+7,d*2+9,1,1),
      new THREE.ShaderMaterial({vertexShader:PLAIN_VERT,fragmentShader:FLOOR_FRAG,uniforms:{uTime:regTime({value:0})}}));
    floor.rotation.x=-Math.PI/2;floor.position.set(0,-h-0.55,0.6);envGroup.add(floor);
    /* 水面（下から見上げる） */
    const surf=new THREE.Mesh(new THREE.PlaneGeometry(w*2+7,d*2+9),
      new THREE.ShaderMaterial({vertexShader:PLAIN_VERT,fragmentShader:SURFACE_FRAG,transparent:true,depthWrite:false,side:THREE.DoubleSide,
        uniforms:{uTime:regTime({value:0})}}));
    surf.rotation.x=Math.PI/2;surf.position.set(0,h+0.42,0.4);envGroup.add(surf);
    /* 光の筋 */
    const rayCount=quality==='low'?3:6;
    for(let i=0;i<rayCount;i++){
      const ray=new THREE.Mesh(new THREE.PlaneGeometry(0.7+r()*1.1,h*2+3),
        new THREE.ShaderMaterial({vertexShader:PLAIN_VERT,fragmentShader:RAY_FRAG,transparent:true,depthWrite:false,
          blending:THREE.AdditiveBlending,side:THREE.DoubleSide,
          uniforms:{uTime:regTime({value:0}),uSeed:{value:r()*10}}}));
      ray.position.set(-w+1.5+i*(w*2-3)/Math.max(1,rayCount-1)+(r()-0.5),0.6,-d+0.6+r()*1.6);
      ray.rotation.z=0.32;envGroup.add(ray);
    }
    /* 水草（マージした帯ポリ） */
    const plantCount=Math.round(dims.plants*(quality==='low'?0.55:quality==='high'?1.25:1));
    const pos=[],uv=[],phase=[],tint=[],idx=[];let vi=0;
    for(let i=0;i<plantCount;i++){
      const clusterX=(r()<0.72?(r()<0.5?-1:1)*(w-0.4-r()*2.6):(r()*2-1)*w*0.92);
      const bx=clusterX+(r()-0.5)*1.1,bz=-d+0.25+r()*(d*1.15),bh=1.5+r()*2.6,bw=0.10+r()*0.11;
      const lean=(r()-0.5)*0.5,ph=r()*6.28,seg=6,tn=r();
      for(let sIdx=0;sIdx<=seg;sIdx++){
        const t=sIdx/seg,y=-h-0.5+bh*t,half=bw*(1-t*0.75);
        const cx=bx+lean*t*t;
        pos.push(cx-half,y,bz,cx+half,y,bz);
        uv.push(0,t,1,t);phase.push(ph,ph);tint.push(tn,tn);
        if(sIdx<seg){const a=vi+sIdx*2;idx.push(a,a+1,a+2,a+1,a+3,a+2)}
      }
      vi+=(seg+1)*2;
    }
    const pg=new THREE.BufferGeometry();
    pg.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
    pg.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
    pg.setAttribute('aPhase',new THREE.Float32BufferAttribute(phase,1));
    pg.setAttribute('aTint',new THREE.Float32BufferAttribute(tint,1));
    pg.setIndex(idx);
    const plants=new THREE.Mesh(pg,new THREE.ShaderMaterial({vertexShader:PLANT_VERT,fragmentShader:PLANT_FRAG,
      transparent:true,side:THREE.DoubleSide,depthWrite:false,uniforms:{uTime:regTime({value:0})}}));
    envGroup.add(plants);
    /* 岩 */
    const rockMat=new THREE.MeshStandardMaterial({color:0x2c353a,roughness:0.95,flatShading:true});
    const rockMat2=new THREE.MeshStandardMaterial({color:0x35322a,roughness:1,flatShading:true});
    for(let i=0;i<dims.rocks;i++){
      const rad=0.45+r()*1.15;
      const g=new THREE.IcosahedronGeometry(rad,2);
      const pa=g.attributes.position;
      const seedOff=r()*20;
      for(let k=0;k<pa.count;k++){
        const vx=pa.getX(k),vy=pa.getY(k),vz=pa.getZ(k);
        const n=0.90+0.16*Math.abs(Math.sin(vx*4.1+vy*3.3+vz*5.2+seedOff));
        pa.setXYZ(k,vx*n,vy*n*0.58,vz*n);
      }
      g.computeVertexNormals();
      const rock=new THREE.Mesh(g,i%2?rockMat:rockMat2);
      const side=i%3===0?(r()*2-1)*w*0.7:(i%2?-1:1)*(w-0.7-r()*1.8);
      rock.position.set(side,-h-0.55+rad*0.20,-d+0.5+r()*(d*1.25));
      rock.rotation.set(r()*3,r()*3,r()*3);
      envGroup.add(rock);
    }
    /* 流木 */
    const woodMat=new THREE.MeshStandardMaterial({color:0x382a1c,roughness:1});
    const woodCount=tierCap>=30?3:tierCap>=12?2:1;
    for(let i=0;i<woodCount;i++){
      const sx=(i%2?-1:1)*(w*0.55+r()*w*0.25),sz=-d+0.8+r()*1.4;
      const curve=new THREE.CatmullRomCurve3([
        new THREE.Vector3(sx,-h-0.45,sz),
        new THREE.Vector3(sx+(r()-0.5)*2.2,-h+0.25+r()*0.5,sz+0.5),
        new THREE.Vector3(sx+(r()-0.5)*3.4,-h+0.75+r()*0.7,sz+1.0),
        new THREE.Vector3(sx+(r()-0.5)*4.2,-h+0.35,sz+1.5)]);
      const wood=new THREE.Mesh(new THREE.TubeGeometry(curve,20,0.13+r()*0.09,7),woodMat);
      envGroup.add(wood);
      const branchCurve=new THREE.CatmullRomCurve3([
        curve.getPoint(0.55),
        curve.getPoint(0.55).clone().add(new THREE.Vector3((r()-0.5)*1.6,0.8,0.3)),
        curve.getPoint(0.55).clone().add(new THREE.Vector3((r()-0.5)*2.4,1.5,0.5))]);
      envGroup.add(new THREE.Mesh(new THREE.TubeGeometry(branchCurve,10,0.07,6),woodMat));
    }
    /* 水槽の文脈：上部照明・ガラス枠・木の台（光の方向を統一する） */
    const frameMat=new THREE.MeshStandardMaterial({color:0x14202b,roughness:0.45,metalness:0.55});
    const trimMat=new THREE.MeshStandardMaterial({color:0xc99634,roughness:0.35,metalness:0.8});
    const fz=d+1.15,fx=w+0.55,fy=h+0.55;
    [[0,fy,fx*2+0.16,0.13],[0,-fy,fx*2+0.16,0.13]].forEach(([x,y,sx,sy])=>{
      const bar=new THREE.Mesh(new THREE.BoxGeometry(sx,sy,0.13),frameMat);
      bar.position.set(x,y,fz);envGroup.add(bar);
    });
    [-1,1].forEach(sd=>{
      const bar=new THREE.Mesh(new THREE.BoxGeometry(0.13,fy*2+0.16,0.13),frameMat);
      bar.position.set(sd*fx,0,fz);envGroup.add(bar);
    });
    const trim=new THREE.Mesh(new THREE.BoxGeometry(fx*2+0.2,0.045,0.16),trimMat);
    trim.position.set(0,-fy-0.1,fz);envGroup.add(trim);
    /* 照明器具（筐体＋発光面＋吊り下げ） */
    const lightCase=new THREE.Mesh(new THREE.BoxGeometry(w*1.35,0.16,0.85),
      new THREE.MeshStandardMaterial({color:0x1a2733,roughness:0.4,metalness:0.6}));
    lightCase.position.set(0,h+0.66,d*0.25);envGroup.add(lightCase);
    const lightGlow=new THREE.Mesh(new THREE.PlaneGeometry(w*1.28,0.7),
      new THREE.MeshBasicMaterial({color:0xfff2d8,transparent:true,opacity:0.92,side:THREE.DoubleSide}));
    lightGlow.rotation.x=Math.PI/2;lightGlow.position.set(0,h+0.57,d*0.25);envGroup.add(lightGlow);
    const halo=new THREE.Mesh(new THREE.PlaneGeometry(w*1.7,1.5),
      new THREE.ShaderMaterial({vertexShader:PLAIN_VERT,fragmentShader:RAY_FRAG,transparent:true,
        depthWrite:false,blending:THREE.AdditiveBlending,side:THREE.DoubleSide,
        uniforms:{uTime:regTime({value:0}),uSeed:{value:3.1}}}));
    halo.position.set(0,h+0.18,d*0.25);envGroup.add(halo);
    [-0.42,0.42].forEach(fx2=>{
      const wire=new THREE.Mesh(new THREE.CylinderGeometry(0.012,0.012,1.6,5),frameMat);
      wire.position.set(fx2*w*1.35,h+1.5,d*0.25);envGroup.add(wire);
    });
    /* 木の水槽台（前面下部） */
    const standMat=new THREE.MeshStandardMaterial({color:0x3a2a1c,roughness:0.85});
    const stand=new THREE.Mesh(new THREE.BoxGeometry(fx*2+0.5,0.62,1.5),standMat);
    stand.position.set(0,-fy-0.34,fz-1.05);envGroup.add(stand);
    const standTop=new THREE.Mesh(new THREE.BoxGeometry(fx*2+0.66,0.09,1.66),
      new THREE.MeshStandardMaterial({color:0x4d3823,roughness:0.7}));
    standTop.position.set(0,-fy-0.01,fz-1.05);envGroup.add(standTop);
    /* ガラス映り込み */
    const glass=new THREE.Mesh(new THREE.PlaneGeometry(w*2+8,h*2+4),
      new THREE.ShaderMaterial({vertexShader:PLAIN_VERT,fragmentShader:GLASS_FRAG,transparent:true,depthWrite:false,
        uniforms:{uShift:{value:0}}}));
    glass.position.z=d+2.6;glass.name='glass';envGroup.add(glass);
    scene.add(envGroup);
  }
  buildEnv();

  /* ---------- 粒子（泡・マリンスノー・餌） ---------- */
  function makePoints(count,color,ring){
    const g=new THREE.BufferGeometry();
    g.setAttribute('position',new THREE.BufferAttribute(new Float32Array(count*3),3));
    g.setAttribute('aSize',new THREE.BufferAttribute(new Float32Array(count),1));
    g.setAttribute('aAlpha',new THREE.BufferAttribute(new Float32Array(count),1));
    const m=new THREE.ShaderMaterial({vertexShader:POINTS_VERT,fragmentShader:POINTS_FRAG,transparent:true,depthWrite:false,
      blending:THREE.AdditiveBlending,uniforms:{uColor:{value:new THREE.Color(color)},uRing:{value:ring?1:0}}});
    const p=new THREE.Points(g,m);p.frustumCulled=false;scene.add(p);
    return p;
  }
  const qMul=quality==='low'?0.45:quality==='high'?1.4:1;
  const BUB_N=Math.round(90*qMul),SNOW_N=Math.round(220*qMul),FOOD_N=140;
  const bubbles=makePoints(BUB_N,0xcfeef8,true);
  const snow=makePoints(SNOW_N,0xbfd9e2,false);
  const food=makePoints(FOOD_N,0xe8c98a,false);
  const bubData=[],snowData=[],foodData=[];
  function resetParticles(){
    const {w,h,d}=dims;
    bubData.length=0;snowData.length=0;
    for(let i=0;i<BUB_N;i++){
      const vent=i%3===0;
      bubData.push({x:vent?-w+0.55+(rand()-0.5)*0.3:(rand()*2-1)*w*0.95,
        y:-h+rand()*(h*2),z:vent?-d+0.7:(rand()*2-1)*d,
        sp:0.55+rand()*0.9,sz:2.6+rand()*4.2,ph:rand()*6.28,vent});
    }
    for(let i=0;i<SNOW_N;i++)snowData.push({x:(rand()*2-1)*w,y:(rand()*2-1)*h,z:(rand()*2-1)*d,
      sp:0.05+rand()*0.12,sz:1+rand()*2.4,ph:rand()*6.28});
  }
  resetParticles();
  for(let i=0;i<FOOD_N;i++)foodData.push({x:0,y:-99,z:0,vy:0,life:0,ph:rand()*6.28});

  /* ---------- 魚 ---------- */
  const texLoader=new THREE.TextureLoader();
  const texCache=new Map();
  function getTex(src){
    if(texCache.has(src))return texCache.get(src);
    const t=texLoader.load(src,tex=>{tex.colorSpace=THREE.SRGBColorSpace});
    t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=4;
    texCache.set(src,t);return t;
  }
  const fishGroup=new THREE.Group();scene.add(fishGroup);
  let fishes=[]; /* {key,index,group,mesh,sil,glow,mat,pos,vel,flip,len,baseSpeed,depthY,phase,turnAt,dashUntil,seed} */

  function fishLen(size){return clamp(0.85+size*0.027,1.0,4.7)}
  /* 魚種の体型パラメータ：厚み（体長比）とうねりの強さ */
  const SHAPE_P={
    small:{thick:0.040,amp:0.85},trout:{thick:0.058,amp:1.0},sea:{thick:0.068,amp:1.0},
    carp:{thick:0.082,amp:0.9},round:{thick:0.088,amp:0.85},flat:{thick:0.026,amp:0.7},
    long:{thick:0.046,amp:1.4},eel:{thick:0.040,amp:1.65}};
  const shapeP=f=>SHAPE_P[f.shape]||SHAPE_P.sea;
  const RINGS=quality==='low'?20:28,RADIAL=quality==='low'?10:14;

  /* イラストのアルファ列から上下プロファイル（体長=1に正規化）を抽出する。
     読めない場合は体型パラメータからの合成プロファイルで代用。 */
  function synthProfile(f){
    const sp=shapeP(f),tops=[],bots=[];
    const hMax=f.shape==='round'||f.shape==='flat'?0.44:f.shape==='eel'||f.shape==='long'?0.15:0.30;
    for(let i=0;i<RINGS;i++){
      const u=(i+0.5)/RINGS;
      let h=hMax*Math.pow(Math.sin(Math.PI*clamp((u-0.01)/0.92,0,1)),0.65);
      if(u>0.86)h=Math.max(h,hMax*0.85*Math.sin((u-0.86)/0.14*Math.PI*0.85));
      h=Math.max(h,0.02);
      tops.push(h/2);bots.push(-h/2);
    }
    return{tops,bots,aspect:hMax*1.25,thick:sp.thick};
  }
  const profileCache=new Map();
  function loadProfile(f){
    const key=f.img+'|'+(f.shape||'');
    if(profileCache.has(key))return profileCache.get(key);
    const promise=new Promise(resolve=>{
      const img=new Image();
      img.onload=()=>{
        try{
          const W=176,H=Math.max(24,Math.round(W*img.naturalHeight/img.naturalWidth));
          const cv=document.createElement('canvas');cv.width=W;cv.height=H;
          const cx=cv.getContext('2d',{willReadFrequently:true});
          cx.drawImage(img,0,0,W,H);
          const data=cx.getImageData(0,0,W,H).data;
          const aspect=clamp(img.naturalHeight/img.naturalWidth,0.14,0.68);
          const tops=[],bots=[];
          for(let i=0;i<RINGS;i++){
            const u=(i+0.5)/RINGS;
            let top=-1,bot=-1;
            const x0=Math.floor(u*W);
            for(let dx=-1;dx<=1;dx++){
              const x=clamp(x0+dx,0,W-1);
              for(let y=0;y<H;y++){
                if(data[(y*W+x)*4+3]>36){if(top<0||y<top)top=y;if(y>bot)bot=y}
              }
            }
            if(top<0){tops.push(0.012);bots.push(-0.012);continue}
            tops.push((0.5-top/H)*aspect);
            bots.push((0.5-(bot+1)/H)*aspect);
          }
          /* 平滑化（2回）して段差を消す */
          for(let pass=0;pass<2;pass++){
            [tops,bots].forEach(arr=>{
              const src=arr.slice();
              for(let i=0;i<RINGS;i++){
                const a=src[Math.max(0,i-1)],b=src[i],c=src[Math.min(RINGS-1,i+1)];
                arr[i]=(a+b*2+c)/4;
              }
            });
          }
          for(let i=0;i<RINGS;i++){
            if(tops[i]-bots[i]<0.024){const m=(tops[i]+bots[i])/2;tops[i]=m+0.012;bots[i]=m-0.012}
          }
          resolve({tops,bots,aspect,thick:shapeP(f).thick});
        }catch(e){resolve(synthProfile(f))}
      };
      img.onerror=()=>resolve(synthProfile(f));
      img.src=f.img;
    });
    profileCache.set(key,promise);
    return promise;
  }
  /* プロファイルから楕円断面の魚体メッシュを生成（頭=-x、尾=+x） */
  function bodyGeometry(prof){
    const pos=[],uv=[],idx=[];
    let maxH=0.001;
    for(let i=0;i<RINGS;i++)maxH=Math.max(maxH,prof.tops[i]-prof.bots[i]);
    for(let i=0;i<RINGS;i++){
      const u=(i+0.5)/RINGS,x=u-0.5;
      const top=prof.tops[i],bot=prof.bots[i],center=(top+bot)/2,halfH=(top-bot)/2;
      /* 厚み：頭と尾びれで薄く、胴で最大 */
      const bodyT=Math.pow(Math.sin(Math.PI*clamp((u-0.015)/0.88,0,1)),0.75);
      const halfW=Math.max(0.0035,prof.thick*bodyT*Math.pow(halfH*2/maxH,0.45));
      for(let j=0;j<RADIAL;j++){
        const th=j/RADIAL*Math.PI*2;
        const sy=Math.sin(th),cy=Math.cos(th);
        const y=center+halfH*sy;
        const z=halfW*Math.sign(cy)*Math.pow(Math.abs(cy),0.82);
        pos.push(x,y,z);
        uv.push(u,clamp(0.5+y/prof.aspect,0.01,0.99));
      }
    }
    for(let i=0;i<RINGS-1;i++)for(let j=0;j<RADIAL;j++){
      const a=i*RADIAL+j,b=i*RADIAL+(j+1)%RADIAL,c=(i+1)*RADIAL+j,d=(i+1)*RADIAL+(j+1)%RADIAL;
      idx.push(a,c,b,b,c,d);
    }
    /* 頭・尾の蓋 */
    const capStart=pos.length/3;
    pos.push(-0.505,(prof.tops[0]+prof.bots[0])/2,0);uv.push(0.004,0.5);
    pos.push(0.505,(prof.tops[RINGS-1]+prof.bots[RINGS-1])/2,0);uv.push(0.996,0.5);
    for(let j=0;j<RADIAL;j++){
      idx.push(capStart,(j+1)%RADIAL,j);
      const base=(RINGS-1)*RADIAL;
      idx.push(capStart+1,base+j,base+(j+1)%RADIAL);
    }
    const g=new THREE.BufferGeometry();
    g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
    g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
  }
  const geoCache=new Map();
  function geometryFor(f){
    const key=f.img+'|'+(f.shape||'');
    if(geoCache.has(key))return geoCache.get(key);
    const entry={geo:bodyGeometry(synthProfile(f)),aspect:synthProfile(f).aspect,ready:false};
    geoCache.set(key,entry);
    loadProfile(f).then(prof=>{
      const old=entry.geo;
      entry.geo=bodyGeometry(prof);entry.aspect=prof.aspect;entry.ready=true;
      entry.listeners&&entry.listeners.forEach(fn=>fn(entry));
      old.dispose();
    });
    return entry;
  }
  /* 胸びれ（左右）。羽ばたくように動いて立体感を出す */
  function finGeometry(){
    const shape=new THREE.Shape();
    shape.moveTo(0,0);
    shape.quadraticCurveTo(0.13,-0.015,0.20,-0.09);
    shape.quadraticCurveTo(0.15,-0.16,0.045,-0.145);
    shape.quadraticCurveTo(0.0,-0.07,0,0);
    return new THREE.ShapeGeometry(shape,8);
  }
  const sharedFinGeo=finGeometry();

  function makeFish(f,index){
    const r=mulberry(hashStr(f.key));
    const len=fishLen(f.size);
    const group=new THREE.Group();
    group.rotation.order='YXZ';
    const body=new THREE.Group();
    body.scale.setScalar(len);
    group.add(body);
    const entry=geometryFor(f);
    const mat=new THREE.ShaderMaterial({vertexShader:BODY_VERT,fragmentShader:BODY_FRAG,
      side:THREE.DoubleSide,
      uniforms:{uTex:{value:getTex(f.img)},uTime:{value:0},uPhase:{value:r()*6.28},
        uFreq:{value:5.2},uAmp:{value:0.04*shapeP(f).amp},
        uBoss:{value:f.boss?1:0},uSel:{value:0},
        uColor:{value:new THREE.Color(f.color||'#7fa8b8')},
        uFog:{value:new THREE.Color(0x0d3d5c)},uFogNear:{value:13},uFogFar:{value:30}}});
    const mesh=new THREE.Mesh(entry.geo,mat);
    mesh.userData.index=index;
    body.add(mesh);
    /* 選択・主クラスの金色シルエット（イラスト形状の後光） */
    const silMat=new THREE.ShaderMaterial({vertexShader:FISH_VERT,fragmentShader:SIL_FRAG,transparent:true,
      side:THREE.DoubleSide,depthWrite:false,blending:THREE.AdditiveBlending,
      uniforms:{uTex:{value:getTex(f.img)},uTime:mat.uniforms.uTime,uPhase:mat.uniforms.uPhase,
        uFreq:mat.uniforms.uFreq,uAmp:{value:0.05},uFlip:{value:1},
        uColor:{value:new THREE.Color(0xe8b44a)},uAlpha:{value:0}}});
    const sil=new THREE.Mesh(new THREE.PlaneGeometry(1.06,1),silMat);
    sil.scale.y=entry.aspect*1.14;sil.position.z=-0.07;sil.renderOrder=9;
    body.add(sil);
    /* 胸びれ */
    const finMat=new THREE.MeshStandardMaterial({
      color:new THREE.Color(f.accent||'#5a7d8c').lerp(new THREE.Color(f.color||'#7fa8b8'),0.45),
      transparent:true,opacity:0.5,side:THREE.DoubleSide,roughness:0.6,depthWrite:false});
    const fins=[-1,1].map(sd=>{
      const fin=new THREE.Mesh(sharedFinGeo,finMat);
      fin.position.set(-0.30,-entry.aspect*0.16,sd*shapeP(f).thick*0.72);
      fin.userData.side=sd;fin.scale.setScalar(0.82);
      body.add(fin);
      return fin;
    });
    const applyEntry=e=>{
      if(mesh.geometry!==e.geo)mesh.geometry=e.geo;
      sil.scale.y=e.aspect*1.14;
      fins.forEach(fin=>{fin.position.y=-e.aspect*0.16});
    };
    if(entry.ready)applyEntry(entry);
    else{(entry.listeners=entry.listeners||[]).push(applyEntry)}
    const small=f.size<32;
    const depthY=f.boss?0.1:(small?0.55+r()*0.9:-0.3+r()*1.1);
    const st={key:f.key,index,group,body,mesh,sil,fins,finMat,mat,silMat,len,size:f.size,boss:!!f.boss,id:f.id,
      pos:new THREE.Vector3((r()*2-1)*dims.w*0.7,depthY+(r()-0.5), (r()*2-1)*dims.d*0.7),
      vel:new THREE.Vector3(r()<0.5?-1:1,0,(r()-0.5)*0.4).multiplyScalar(0.6),
      yaw:0,yawVel:0,phase:r()*6.28,seed:r()*100,ampMul:shapeP(f).amp,
      baseSpeed:f.boss?0.5:clamp(1.55-f.size*0.008,0.55,1.45),
      depthY,turnAt:elapsed+2+r()*5,dashUntil:0,wander:new THREE.Vector3(),img:f.img};
    st.yaw=Math.atan2(st.vel.z,-st.vel.x);
    st.wander.copy(st.pos);
    fishGroup.add(group);
    return st;
  }
  function syncFish(list){
    const old=new Map(fishes.map(f=>[f.key,f]));
    const next=[];
    list.forEach((f,i)=>{
      let st=old.get(f.key);
      if(st){old.delete(f.key);st.index=i;st.mesh.userData.index=i;
        const nl=fishLen(f.size);
        if(Math.abs(nl-st.len)>0.01){st.len=nl;st.body.scale.setScalar(nl)}
        st.size=f.size;st.boss=!!f.boss;st.mat.uniforms.uBoss.value=f.boss?1:0;
      }else st=makeFish(f,i);
      next.push(st);
    });
    old.forEach(st=>{fishGroup.remove(st.group);st.sil.geometry.dispose();
      st.mat.dispose();st.silMat.dispose();st.finMat.dispose()});
    fishes=next;
    applySelected();
  }
  function applySelected(){
    fishes.forEach(f=>{
      const sel=f.index===selected;
      f.mat.uniforms.uSel.value=sel?1:0;
      f.silMat.uniforms.uAlpha.value=sel?0.55:(f.boss?0.22:0);
      f.mesh.renderOrder=sel?14:10;f.sil.renderOrder=sel?13:9;
    });
  }

  /* ---------- カメラ・リサイズ ---------- */
  let hostW=300,hostH=300;
  function layout(){
    const rect=renderer.domElement.parentElement?renderer.domElement.parentElement.getBoundingClientRect():{width:300,height:300};
    hostW=Math.max(50,rect.width);hostH=Math.max(50,rect.height);
    renderer.setSize(hostW,hostH,false);
    camera.aspect=hostW/hostH;
    const vfov=THREE.MathUtils.degToRad(camera.fov/2);
    const fitH=(dims.h+0.9)/Math.tan(vfov);
    /* 縦画面では横を少し切り取って寄り、水槽が帯状にならないようにする */
    const crop=clamp(camera.aspect/1.35,0.52,1);
    const fitW=(dims.w*0.94*crop)/(Math.tan(vfov)*camera.aspect);
    camera.userData.dist=clamp(Math.max(fitH,fitW),9,30);
    camera.updateProjectionMatrix();
  }
  const ro=('ResizeObserver' in window)?new ResizeObserver(()=>layout()):null;
  function attach(newHost){
    if(renderer.domElement.parentElement!==newHost)newHost.appendChild(renderer.domElement);
    if(ro){ro.disconnect();ro.observe(newHost)}
    layout();
  }
  attach(host);

  /* ---------- ポインター（ドラッグ視点＋タップ選択） ---------- */
  const raycaster=new THREE.Raycaster();
  let pDown=null;
  const el=renderer.domElement;
  el.addEventListener('pointerdown',e=>{
    pDown={x:e.clientX,y:e.clientY,t:performance.now(),moved:0,camX:camTX,camY:camTY};
    el.setPointerCapture&&el.setPointerCapture(e.pointerId);
  });
  el.addEventListener('pointermove',e=>{
    if(!pDown)return;
    const dx=e.clientX-pDown.x,dy=e.clientY-pDown.y;
    pDown.moved=Math.max(pDown.moved,Math.hypot(dx,dy));
    if(pDown.moved>6){
      camTX=clamp(pDown.camX-dx*0.008,-1.6,1.6);
      camTY=clamp(pDown.camY+dy*0.005,-0.8,0.9);
      el.style.cursor='grabbing';
    }
  });
  el.addEventListener('pointerup',e=>{
    el.style.cursor='grab';
    if(!pDown)return;
    const tap=pDown.moved<9&&performance.now()-pDown.t<450;
    pDown=null;
    if(!tap||!opts.onSelect)return;
    const rect=el.getBoundingClientRect();
    const ndc=new THREE.Vector2(((e.clientX-rect.left)/rect.width)*2-1,-((e.clientY-rect.top)/rect.height)*2+1);
    raycaster.setFromCamera(ndc,camera);
    const hits=raycaster.intersectObjects(fishes.map(f=>f.mesh),false);
    if(hits.length)opts.onSelect(hits[0].object.userData.index);
  });
  el.addEventListener('pointercancel',()=>{pDown=null;el.style.cursor='grab'});

  /* ---------- 更新 ---------- */
  const tmpV=new THREE.Vector3(),tmpV2=new THREE.Vector3();
  let fpsAcc=0,fpsN=0,fpsChecked=false;
  function step(now){
    if(disposed)return;
    raf=requestAnimationFrame(step);
    let dt=Math.min(0.05,(now-lastT)/1000);lastT=now;
    if(document.hidden)return;
    /* auto画質：重ければDPRを落とす */
    if(quality==='auto'&&!fpsChecked){
      fpsAcc+=dt;fpsN++;
      if(fpsN>=90){fpsChecked=true;
        if(fpsAcc/fpsN>0.024&&curDpr>1){curDpr=Math.max(1,curDpr-0.5);renderer.setPixelRatio(curDpr);layout()}}
    }
    dt*=timeScale;elapsed+=dt;
    timeUniforms.forEach(u=>u.value=elapsed);
    const {w,h,d}=dims;
    const feeding=elapsed<feedUntil;

    /* 魚の行動 */
    const centroid={};
    fishes.forEach(f=>{
      if(f.size<32){const c=centroid[f.id]||(centroid[f.id]={x:0,y:0,z:0,n:0});
        c.x+=f.pos.x;c.y+=f.pos.y;c.z+=f.pos.z;c.n++}
    });
    fishes.forEach(f=>{
      const steer=tmpV.set(0,0,0);
      if(feeding){
        tmpV2.copy(foodCenter);tmpV2.x+=Math.sin(f.seed)*1.6;tmpV2.y+=Math.cos(f.seed*1.7)*0.5;tmpV2.z+=Math.sin(f.seed*2.3)*0.8;
        steer.add(tmpV2.sub(f.pos).multiplyScalar(0.55));
      }else{
        if(elapsed>f.turnAt||f.pos.distanceTo(f.wander)<0.8){
          f.turnAt=elapsed+2.5+rand()*5;
          f.wander.set((rand()*2-1)*w*0.88,
            clamp(f.depthY+(rand()-0.5)*1.7,-h+0.7,h-0.55),
            (rand()*2-1)*d*0.82);
          if(!f.boss&&f.size<45&&rand()<0.16)f.dashUntil=elapsed+0.55+rand()*0.5;
        }
        steer.add(tmpV2.copy(f.wander).sub(f.pos).multiplyScalar(0.32));
        const c=centroid[f.id];
        if(c&&c.n>1)steer.add(tmpV2.set(c.x/c.n-f.pos.x,c.y/c.n-f.pos.y,c.z/c.n-f.pos.z).multiplyScalar(0.10));
      }
      /* 壁回避 */
      const mx=w-0.55-f.len*0.32,my=h-0.45,mz=d-0.35;
      if(f.pos.x>mx)steer.x-=(f.pos.x-mx)*2.4; if(f.pos.x<-mx)steer.x+=(-mx-f.pos.x)*2.4;
      if(f.pos.y>my)steer.y-=(f.pos.y-my)*2.2; if(f.pos.y<-h+0.75)steer.y+=(-h+0.75-f.pos.y)*2.2;
      if(f.pos.z>mz)steer.z-=(f.pos.z-mz)*2.0; if(f.pos.z<-mz)steer.z+=(-mz-f.pos.z)*2.0;
      /* 魚同士の軽い分離 */
      fishes.forEach(o=>{
        if(o===f)return;
        const dx=f.pos.x-o.pos.x,dy=f.pos.y-o.pos.y,dz=f.pos.z-o.pos.z;
        const dist2=dx*dx+dy*dy+dz*dz,minD=(f.len+o.len)*0.30;
        if(dist2>0.0001&&dist2<minD*minD){
          const dist=Math.sqrt(dist2),push=(minD-dist)/dist*0.55;
          steer.x+=dx*push;steer.y+=dy*push;steer.z+=dz*push;
        }
      });
      f.vel.addScaledVector(steer,dt*1.5);
      const dash=elapsed<f.dashUntil?2.1:1;
      const target=f.baseSpeed*dash*(feeding?1.55:1)*(0.82+0.3*Math.sin(elapsed*0.5+f.phase));
      const sp=f.vel.length()||0.001;
      const newSp=lerp(sp,Math.max(0.22,target),Math.min(1,dt*1.6));
      f.vel.multiplyScalar(newSp/sp);
      f.pos.addScaledVector(f.vel,dt);
      f.pos.x=clamp(f.pos.x,-w+0.3,w-0.3);
      f.pos.y=clamp(f.pos.y,-h+0.55,h-0.3);
      f.pos.z=clamp(f.pos.z,-d,d);
      /* 向き：進行方向へ体ごと回頭する（反転ではなく本物のターン） */
      const horiz=Math.hypot(f.vel.x,f.vel.z);
      if(horiz>0.05){
        const targetYaw=Math.atan2(f.vel.z,-f.vel.x);
        let dy=targetYaw-f.yaw;
        while(dy>Math.PI)dy-=Math.PI*2;
        while(dy<-Math.PI)dy+=Math.PI*2;
        const turn=clamp(dy,-2.6*dt,2.6*dt)*(f.boss?0.7:1);
        f.yaw+=turn;
        f.yawVel=lerp(f.yawVel,dt>0?turn/dt:0,Math.min(1,dt*5));
      }
      const pitch=clamp(Math.asin(clamp(f.vel.y/Math.max(0.25,f.vel.length()),-1,1)),-0.55,0.55);
      f.group.position.copy(f.pos);
      f.group.position.y+=Math.sin(elapsed*1.7+f.phase)*0.045;
      f.group.rotation.y=f.yaw;
      f.group.rotation.z=lerp(f.group.rotation.z,-pitch*0.85,Math.min(1,dt*3));
      /* 回頭時のバンク（体を傾ける） */
      f.group.rotation.x=lerp(f.group.rotation.x,clamp(f.yawVel*0.16,-0.4,0.4),Math.min(1,dt*4));
      const freq=(4.6+newSp*3.4)*(f.boss?0.62:1);
      f.mat.uniforms.uTime.value=elapsed;
      f.mat.uniforms.uFreq.value=freq;
      f.mat.uniforms.uAmp.value=(0.030+newSp*0.020)*f.ampMul;
      /* 胸びれの羽ばたき（速いとき・餌のときは大きく） */
      const flap=Math.sin(elapsed*freq*0.85+f.phase)*(0.42+Math.min(0.3,newSp*0.14));
      f.fins.forEach(fin=>{
        const sd=fin.userData.side;
        fin.rotation.set(sd*(0.55+flap),sd*0.25,sd*-0.15);
      });
      if(f.boss)f.silMat.uniforms.uAlpha.value=(f.index===selected?0.55:0.20+0.08*Math.sin(elapsed*2.2));
    });

    /* 泡 */
    {
      const p=bubbles.geometry.attributes.position,a=bubbles.geometry.attributes.aAlpha,s=bubbles.geometry.attributes.aSize;
      bubData.forEach((b,i)=>{
        b.y+=b.sp*dt;b.x+=Math.sin(elapsed*2.4+b.ph)*0.12*dt;
        if(b.y>h+0.55){b.y=-h-0.4;b.x=b.vent?-w+0.55+(rand()-0.5)*0.3:(rand()*2-1)*w*0.95}
        p.setXYZ(i,b.x,b.y,b.z);s.setX(i,b.sz);
        a.setX(i,clamp((h+0.55-b.y),0,1)*0.55);
      });
      p.needsUpdate=a.needsUpdate=s.needsUpdate=true;
    }
    /* マリンスノー */
    {
      const p=snow.geometry.attributes.position,a=snow.geometry.attributes.aAlpha,s=snow.geometry.attributes.aSize;
      snowData.forEach((b,i)=>{
        b.y-=b.sp*dt;b.x+=Math.sin(elapsed*0.4+b.ph)*0.05*dt;
        if(b.y<-h-0.4)b.y=h+0.5;
        p.setXYZ(i,b.x,b.y,b.z);s.setX(i,b.sz);a.setX(i,0.34);
      });
      p.needsUpdate=a.needsUpdate=s.needsUpdate=true;
    }
    /* 餌 */
    {
      const p=food.geometry.attributes.position,a=food.geometry.attributes.aAlpha,s=food.geometry.attributes.aSize;
      foodData.forEach((b,i)=>{
        if(b.life>0){
          b.life-=dt;b.vy=Math.min(b.vy+dt*0.25,0.42);
          b.y-=b.vy*dt;b.x+=Math.sin(elapsed*3+b.ph)*0.14*dt;
          if(b.y<-h+0.6)b.life=Math.min(b.life,0.4);
        }
        p.setXYZ(i,b.x,b.life>0?b.y:-99,b.z);s.setX(i,3.4);
        a.setX(i,clamp(b.life,0,1)*0.95);
      });
      p.needsUpdate=a.needsUpdate=s.needsUpdate=true;
    }

    /* カメラ（ドラッグ視点＋微かな漂い） */
    camX=lerp(camX,camTX,Math.min(1,dt*4));
    camY=lerp(camY,camTY,Math.min(1,dt*4));
    const sway=reduced?0:Math.sin(elapsed*0.24)*0.14;
    const dist=camera.userData.dist||14;
    camera.position.set(camX+sway,camY+0.25+(reduced?0:Math.sin(elapsed*0.31)*0.07),dist);
    camera.lookAt(camX*0.55,camY*0.5-0.1,0);
    const glass=envGroup&&envGroup.getObjectByName('glass');
    if(glass)glass.material.uniforms.uShift.value=camX*0.05;

    renderer.render(scene,camera);
  }

  syncFish(opts.fish||[]);
  layout();
  raf=requestAnimationFrame(step);

  return{
    failed:false,
    attach,
    update(o){
      if(disposed)return;
      if(o.tierCap&&o.tierCap!==tierCap){
        tierCap=o.tierCap;dims=TIER_SIZE[tierCap]||TIER_SIZE[5];
        buildEnv();resetParticles();layout();
      }
      if(o.selected!==undefined)selected=o.selected;
      if(o.fish)syncFish(o.fish);else applySelected();
      if(o.quality&&o.quality!==quality)this.setQuality(o.quality);
    },
    feed(){
      if(disposed)return;
      foodCenter.set((rand()-0.5)*dims.w*0.7,dims.h-0.9,(rand()-0.5)*dims.d*0.6);
      feedUntil=elapsed+7;
      foodData.forEach((b,i)=>{
        b.x=foodCenter.x+(rand()-0.5)*3.4;b.y=dims.h+0.55-rand()*0.5;
        b.z=foodCenter.z+(rand()-0.5)*1.6;b.vy=0.05+rand()*0.15;
        b.life=5.5+rand()*2.5;
      });
      fishes.forEach(f=>{f.dashUntil=Math.max(f.dashUntil,elapsed+0.4+rand()*0.5)});
    },
    setQuality(q){
      quality=q;fpsChecked=false;fpsAcc=0;fpsN=0;
      curDpr=dprFor(q);renderer.setPixelRatio(curDpr);layout();
    },
    dispose(){
      if(disposed)return;disposed=true;
      cancelAnimationFrame(raf);
      if(ro)ro.disconnect();
      scene.traverse(o=>{
        if(o.geometry)o.geometry.dispose();
        if(o.material){(Array.isArray(o.material)?o.material:[o.material]).forEach(m=>m.dispose())}
      });
      texCache.forEach(t=>t.dispose());texCache.clear();
      geoCache.forEach(e=>e.geo.dispose());geoCache.clear();profileCache.clear();sharedFinGeo.dispose();
      renderer.dispose();
      if(renderer.domElement.parentElement)renderer.domElement.parentElement.removeChild(renderer.domElement);
    }
  };
}
