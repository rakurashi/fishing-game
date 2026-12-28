/* 日本全国釣り紀行 公開版
   データ・画像・UIトークンはスペース版原本（gameData.ts / fishArt.tsx /
   itemArt.tsx / theme.css / assets/*.webp）から移植。3Dは scene3d.js。
   セーブは端末内保存（localStorage）。旧公開版セーブはID移行で引き継ぐ。 */
const $=s=>document.querySelector(s), $$=s=>[...document.querySelectorAll(s)];
const yen=n=>'¥'+Math.round(n).toLocaleString();
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const A=p=>(window.ASSETS&&window.ASSETS[p])||p;
const GD=window.GAME_DATA;
const SPOTS=GD.spots.map(s=>({...s,type:s.kind,catch:s.tagline,
  boat:s.boatFees?[s.boatFees.half||0,s.boatFees.full||0,s.boatFees.offshore||0]:[],
  water:parseInt((s.water[1]||'#17607f').slice(1),16),
  mtn:parseInt((s.mountain||'#3d6b4f').slice(1),16)}));
const FISH=[];SPOTS.forEach(sp=>sp.fish.forEach(f=>FISH.push({...f,boatOnly:f.where==='boat'})));
const fishById=id=>FISH.find(f=>f.id===id);
const RARITY_LABEL={1:'ふつう',2:'やや珍しい',3:'珍しい',4:'激レア',5:'幻'};
const RANK_LABEL={1:'入門',2:'中級',3:'上級',4:'旗艦',5:'マグロ専用'};
const KIND_LABEL={lake:'湖',sea:'海（桟橋／船）',stream:'渓流・毛バリ'};
const GEAR=GD.items.map(x=>({...x,cat:x.kind,label:{rod:'竿',reel:'リール',line:'糸',flyrod:'フライロッド',tackle:'餌・ルアー・毛バリ'}[x.kind],
  fullName:x.maker+' '+x.name,
  power:x.stats.power??x.stats.drag??x.stats.lure??1,
  lure:x.stats.lure??2}));
const gear=id=>GEAR.find(g=>g.id===id);
const LURE_IDS=new Set(['tackle-maguro-jig','tackle-jig','tackle-jig-gold','tackle-minnow','tackle-worm','tackle-popper']);
const tackleKindOf=g=>!g?'bait':g.id.startsWith('tackle-kebari-')?'kebari':LURE_IDS.has(g.id)?'lure':'bait';
/* --- 装備プリセット（湖・海用／渓流用の2つ） --- */
const PRESET_DEFS={lakeSea:{label:'湖・海用セット',cats:['rod','reel','line','tackle']},stream:{label:'渓流用セット',cats:['flyrod','line','tackle']}};
let equipTab='lakeSea',equipDraft=null; /* 装備画面タブと、保存前の仮選択 */
function presetItemOk(key,cat,id){
  const g=gear(id);if(!g||g.cat!==cat||!S.owned.includes(id))return false;
  if(cat==='tackle')return key==='stream'?tackleKindOf(g)==='kebari':tackleKindOf(g)!=='kebari';
  return true;
}
function presetFallback(key,cat){
  if(cat==='tackle'){
    const cand=GEAR.filter(g=>g.cat==='tackle'&&presetItemOk(key,cat,g.id)).sort((a,b)=>b.lure-a.lure)[0];
    return cand?cand.id:(key==='stream'?'tackle-kebari-basic':'tackle-mimizu');
  }
  return STARTERS.find(x=>gear(x).cat===cat);
}
function ensurePresets(){
  if(!S.presets||typeof S.presets!=='object')S.presets={};
  Object.keys(PRESET_DEFS).forEach(key=>{
    if(!S.presets[key]||typeof S.presets[key]!=='object')S.presets[key]={};
    PRESET_DEFS[key].cats.forEach(cat=>{
      if(!presetItemOk(key,cat,S.presets[key][cat])){
        S.presets[key][cat]=presetItemOk(key,cat,S.equip[cat])?S.equip[cat]:presetFallback(key,cat);
      }
    });
  });
}
function presetMatchesCurrent(key){
  ensurePresets();
  return PRESET_DEFS[key].cats.every(cat=>S.equip[cat]===S.presets[key][cat]);
}
function savePreset(key,ctx){
  ensurePresets();
  const skipped=[];
  PRESET_DEFS[key].cats.forEach(cat=>{
    if(presetItemOk(key,cat,S.equip[cat]))S.presets[key][cat]=S.equip[cat];
    else skipped.push(cat==='tackle'?'餌・毛バリ':cat);
  });
  if(equipDraft)equipDraft[key]={...S.presets[key]};
  save();
  if(ctx==='prep')renderPrep();else renderEquip(equipCat);
  toast(PRESET_DEFS[key].label+'に現在の装備を保存した。'+(skipped.length?'（今の'+skipped.join('・')+'はこのセット用ではないので前のまま）':''));
}
function applyPreset(key,ctx){
  ensurePresets();
  const skipped=[];
  PRESET_DEFS[key].cats.forEach(cat=>{
    const id=S.presets[key][cat];
    if((S.dur[id]??100)<=0){skipped.push(gear(id).name);return}
    S.equip[cat]=id;
  });
  if(equipDraft)equipDraft[key]={...S.presets[key]};
  save();
  if(ctx==='prep'){renderPrep();renderHead()}else renderEquip(equipCat);
  toast(PRESET_DEFS[key].label+'を装備した。'+(skipped.length?'（壊れている'+skipped.join('・')+'は付け替えていない。装備画面か釣具屋で修理しよう）':''));
}
function presetHTML(ctx,recommendedKey){
  ensurePresets();
  return `<div style="margin-top:.75rem">
    <p style="margin:0;font-size:.875rem;font-weight:900">装備プリセット</p>
    <p class="dim" style="margin:.25rem 0 0;font-size:.75rem">湖・海用と渓流用の2セットを保存して、ワンタップで一括付け替えできる。</p>
    <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(13rem,1fr));gap:.625rem;margin-top:.5rem">
    ${Object.keys(PRESET_DEFS).map(key=>{
      const def=PRESET_DEFS[key],reco=key===recommendedKey,cur=presetMatchesCurrent(key);
      const names=def.cats.map(cat=>esc(gear(S.presets[key][cat]).name)).join(' ／ ');
      return `<div class="glass-panel" style="padding:.625rem .75rem;border-radius:1rem;${reco?'border-color:var(--gold)':''}">
        <p style="margin:0;font-size:.875rem;font-weight:900">${def.label}${reco?' <span class="badge badgeGold" style="font-size:11px">この釣り場向け</span>':''}${cur?' <span class="badge glass-chip" style="font-size:11px;font-weight:700">今の装備と一致</span>':''}</p>
        <p class="dim" style="margin:.375rem 0 0;font-size:.75rem;line-height:1.5">${names}</p>
        <div style="display:flex;gap:.5rem;margin-top:.5rem;flex-wrap:wrap">
          <button class="btn" style="background:${reco?'var(--accent)':'var(--gold)'};color:${reco?'#fff':'#3a2a08'};padding:.5rem .875rem;font-size:.875rem" onclick="applyPreset('${key}','${ctx}')" aria-label="${def.label}を一括で装備する">このセットを装備</button>
          <button class="btn glass-chip" style="padding:.5rem .875rem;font-size:.875rem;font-weight:700" onclick="savePreset('${key}','${ctx}')" aria-label="現在の装備を${def.label}に保存する">今の装備を保存</button>
        </div>
      </div>`}).join('')}
    </div>
  </div>`;
}
const RANK_UNLOCK={1:{total:0,zukan:0,spots:0},2:{total:10,zukan:5,spots:3},3:{total:30,zukan:12,spots:6},4:{total:60,zukan:20,spots:8},5:{total:120,zukan:60,spots:11}};
/* --- 旧公開版セーブのID移行（旧キーは消さず、対応する新IDへ複写） --- */
const OLD_FISH_MIG={"mashu-0":"mashu-ugui","mashu-1":"mashu-himemasu","mashu-2":"mashu-nijimasu","mashu-3":"mashu-amemasu","mashu-5":"mashu-wakasagi","mashu-6":"mashu-funa","mashu-9":"mashu-itou","tokyo-0":"tokyo-aji","tokyo-1":"tokyo-saba","tokyo-2":"tokyo-iwashi","tokyo-4":"tokyo-mebaru","tokyo-5":"tokyo-seabass","tokyo-6":"tokyo-tachiuo","tokyo-7":"tokyo-madai","tokyo-9":"tokyo-anago","tokyo-10":"tokyo-karei","tokyo-11":"tokyo-kurodai","tokyo-12":"tokyo-torafugu","tokyo-13":"tokyo-kihada","towada-0":"towada-himemasu","towada-1":"towada-wakasagi","towada-2":"towada-ugui","towada-3":"towada-nijimasu","towada-5":"towada-koi","towada-7":"towada-sakuramasu","towada-8":"towada-amemasu","towada-10":"towada-nushi","oirase-0":"oirase-yamame","oirase-1":"oirase-iwana","oirase-3":"oirase-nijimasu","oirase-4":"oirase-ugui","oirase-5":"oirase-kajika","oirase-6":"oirase-shakuyamame","oirase-8":"oirase-sakuramasu","oirase-9":"oirase-nushi","ashino-0":"ashino-wakasagi","ashino-1":"ashino-nijimasu","ashino-2":"ashino-browntrout","ashino-3":"ashino-browntrout","ashino-4":"ashino-bass","ashino-5":"ashino-bluegill","ashino-6":"ashino-koi2","ashino-8":"ashino-himemasu","ashino-10":"ashino-golden","suwa-0":"suwa-wakasagi","suwa-1":"suwa-funa","suwa-2":"suwa-koi","suwa-3":"suwa-bass","suwa-4":"suwa-bluegill","suwa-6":"suwa-dojo","suwa-7":"suwa-namazu","suwa-8":"suwa-funa","suwa-9":"suwa-unagi","suwa-10":"suwa-nushi","kamikochi-0":"kami-iwana","kamikochi-1":"kami-yamame","kamikochi-3":"kami-nijimasu","kamikochi-4":"kami-kajika","kamikochi-5":"kami-ugui","kamikochi-6":"kami-iwana","kamikochi-7":"kami-browntrout","kamikochi-8":"kami-iwana","kamikochi-9":"kami-nushi","setouchi-0":"seto-aji","setouchi-1":"seto-mebaru","setouchi-2":"seto-kasago","setouchi-3":"seto-madai","setouchi-4":"seto-kurodai","setouchi-6":"seto-tachiuo","setouchi-7":"seto-hirame","setouchi-10":"seto-oumadai","shimanto-0":"shima-ayu","shimanto-1":"shima-ugui","shimanto-2":"shima-oikawa","shimanto-3":"shima-oikawa","shimanto-4":"shima-namazu","shimanto-6":"shima-amago","shimanto-7":"shima-koi","shimanto-9":"shima-ayu-nushi","kerama-0":"kerama-gurukun","kerama-1":"kerama-mibai","kerama-2":"kerama-taman","kerama-3":"kerama-akajin","kerama-4":"kerama-budai","kerama-5":"kerama-katsuo","kerama-6":"kerama-shiira","kerama-7":"kerama-gt","kerama-9":"kerama-taman","kerama-10":"kerama-ryugu","ooma-0":"ooma-saba","ooma-1":"ooma-buri","ooma-2":"ooma-buri","ooma-4":"ooma-karei","ooma-5":"ooma-ainame","ooma-6":"ooma-soi","ooma-8":"ooma-honmaguro","ooma-9":"ooma-honmaguro","ooma-10":"ooma-maguro-nushi"};
const OLD_GEAR_MIG={};
[['rod',['rod-starter','rod-abugaru-cb','rod-chimano-ls','rod-major-lake','rod-daiwai-rg','rod-tenryu-sr','rod-tenryu-surf','rod-chimano-xt','rod-gamakachi-gx','rod-daiwai-crimson','rod-megabassun-f5','rod-chimano-nr','rod-gamakachi-flag','rod-maguro']],
 ['reel',['reel-starter','reel-major-20','reel-daiwai-lt25','reel-chimano-c30','reel-abugaru-teal','reel-chimano-xg30','reel-daiwai-lt30','reel-tenryu-silver','reel-chimano-sw40','reel-daiwai-lt40','reel-gamakachi-sw','reel-chimano-flag','reel-megabassun-flag','reel-daiwai-flag','reel-maguro']],
 ['line',['line-starter','line-nylon-3','line-fluoro-2','line-nylon-5','line-fluoro-4','line-pe-15','line-fluoro-6','line-pe-3','line-fluoro-8','line-pe-5','line-maguro']],
 ['flyrod',['fly-starter','fly-abugaru-3','fly-major-4','fly-daiwai-5','fly-tenryu-5']],
 ['lure',['tackle-nerie','tackle-mimizu','tackle-wakasagi','tackle-jig','tackle-worm','tackle-minnow','tackle-jig','tackle-jig-gold','tackle-jig','tackle-popper','tackle-popper','tackle-minnow','tackle-jig-gold','tackle-popper','tackle-maguro-jig']],
 ['fly',['tackle-kebari-adams','tackle-kebari-basic','tackle-kebari-nymph','tackle-kebari-streamer']]
].forEach(([pre,ids])=>ids.forEach((id,i)=>OLD_GEAR_MIG[pre+i]=id));
const STARTERS=['rod-starter','reel-starter','fly-starter','tackle-mimizu','tackle-kebari-basic','line-starter'];
let S;
try{S=JSON.parse(localStorage.getItem('fishing-save')||'null')}catch(e){S=null}
const freshSave=()=>({money:10000,owned:[...STARTERS],equip:{rod:'rod-starter',reel:'reel-starter',line:'line-starter',tackle:'tackle-mimizu',flyrod:'fly-starter'},dur:{},dex:{},dexCount:{},tank:[],tankCap:5,tankLabel:'小型水槽',filter:0,total:0,quality:'auto',sound:true,vibe:true,volAmb:.35,volBgm:.5,volSfx:1,history:[],repairTickets:0,bossRecords:[],catchRecords:[],achievements:{},achFlags:{},achStats:{},achInit:false,recipes:{},buff:null,presets:{lakeSea:{rod:'rod-starter',reel:'reel-starter',line:'line-starter',tackle:'tackle-mimizu'},stream:{flyrod:'fly-starter',line:'line-starter',tackle:'tackle-kebari-basic'}}});
if(!S||typeof S!=='object')S=freshSave();
S.dex=S.dex||{};S.dexCount=S.dexCount||{};S.dur=S.dur||{};S.tank=S.tank||[];S.history=S.history||[];S.equip=S.equip||{};S.repairTickets=S.repairTickets||0;S.bossRecords=S.bossRecords||[];S.catchRecords=S.catchRecords||[];S.achievements=S.achievements||{};S.achFlags=S.achFlags||{};S.achStats=S.achStats||{};S.recipes=S.recipes||{};if(S.buff&&!(S.buff.casts>0))S.buff=null;
if(!S.audioBoosted){S.audioBoosted=1;S.volAmb=Math.min(S.volAmb??.35,.4);S.volSfx=Math.max(S.volSfx??.95,.95)}
if(!S.audioQuiet){S.audioQuiet=1;S.volBgm=Math.min(S.volBgm??.5,.5)}
Object.entries(OLD_FISH_MIG).forEach(([o,n])=>{if(S.dex[o]&&!S.dex[n])S.dex[n]=S.dex[o]});
S.tank.forEach(t=>{if(OLD_FISH_MIG[t.id])t.id=OLD_FISH_MIG[t.id]});
S.owned=[...new Set((S.owned||[]).map(id=>OLD_GEAR_MIG[id]||id).filter(id=>gear(id)))];
STARTERS.forEach(id=>{if(!S.owned.includes(id))S.owned.push(id)});
if(S.equip.lure&&!S.equip.tackle)S.equip.tackle=OLD_GEAR_MIG[S.equip.lure]||'tackle-mimizu';
['rod','reel','line','tackle','flyrod'].forEach(k=>{
  let id=OLD_GEAR_MIG[S.equip[k]]||S.equip[k];
  if(!gear(id)||gear(id).cat!==k)id=STARTERS.find(x=>gear(x).cat===k);
  S.equip[k]=id;if(!S.owned.includes(id))S.owned.push(id);
});
ensurePresets();
S.tankCap=S.tankCap||5;S.filter=S.filter||0;S.total=S.total||0;
const saveLocal=()=>{try{localStorage.setItem('fishing-save',JSON.stringify(S))}catch(e){}};
const save=()=>{checkAchievements();saveLocal();schedulePushSave()};
/* --- アカウントAPI（Cloudflare Workers。URL未設定の間は準備中表示） --- */
const API_BASE=(window.FISHING_API_BASE||'').replace(/\/+$/,'');
let auth=null;try{auth=JSON.parse(localStorage.getItem('fishing-auth')||'null')}catch(e){auth=null}
let pushTimer=null,pushBusy=false,pushAgain=false,suppressPush=false;
function setAuth(a){auth=a;try{a?localStorage.setItem('fishing-auth',JSON.stringify(a)):localStorage.removeItem('fishing-auth')}catch(e){}}
async function api(path,opts){
  const r=await fetch(API_BASE+path,{...opts,headers:{'Content-Type':'application/json',...(auth&&auth.token?{Authorization:'Bearer '+auth.token}:{}),...((opts&&opts.headers)||{})}});
  let data=null;try{data=await r.json()}catch(e){}
  if(!r.ok)throw new Error((data&&data.error)||('通信エラー（'+r.status+'）'));
  return data;
}
function schedulePushSave(){
  if(!API_BASE||!auth||suppressPush)return;
  clearTimeout(pushTimer);pushTimer=setTimeout(pushSave,2000);
}
async function pushSave(){
  if(!API_BASE||!auth)return;
  if(pushBusy){pushAgain=true;return}
  pushBusy=true;
  try{await api('/api/save',{method:'PUT',body:JSON.stringify({save:S})})}
  catch(e){/* オフライン等は次回保存時に再送される */}
  pushBusy=false;
  if(pushAgain){pushAgain=false;schedulePushSave()}
}
function applyServerSave(sv){
  if(!sv||typeof sv!=='object')return;
  suppressPush=true;
  S={...freshSave(),...sv};
  S.dex=S.dex||{};S.dexCount=S.dexCount||{};S.dur=S.dur||{};S.tank=S.tank||[];S.history=S.history||[];S.equip=S.equip||{};S.repairTickets=S.repairTickets||0;S.bossRecords=S.bossRecords||[];S.catchRecords=S.catchRecords||[];S.achievements=S.achievements||{};S.achFlags=S.achFlags||{};S.achStats=S.achStats||{};S.recipes=S.recipes||{};if(S.buff&&!(S.buff.casts>0))S.buff=null;
if(!S.audioBoosted){S.audioBoosted=1;S.volAmb=Math.min(S.volAmb??.35,.4);S.volSfx=Math.max(S.volSfx??.95,.95)}
if(!S.audioQuiet){S.audioQuiet=1;S.volBgm=Math.min(S.volBgm??.5,.5)}
  S.owned=[...new Set((S.owned||[]).filter(id=>gear(id)))];
  STARTERS.forEach(id=>{if(!S.owned.includes(id))S.owned.push(id)});
  ['rod','reel','line','tackle','flyrod'].forEach(k=>{
    if(!gear(S.equip[k])||gear(S.equip[k]).cat!==k)S.equip[k]=STARTERS.find(x=>gear(x).cat===k);
    if(!S.owned.includes(S.equip[k]))S.owned.push(S.equip[k]);
  });
  ensurePresets();equipDraft=null;
  saveLocal();suppressPush=false;
  if(!S.achInit)initAchievements();else checkAchievements({silent:true});
}
async function initAccount(){
  if(!API_BASE||!auth||!auth.token)return;
  try{
    const d=await api('/api/save');
    if(d.save){applyServerSave(d.save);renderHead();if(curScreen==='title')renderTitle();if(curScreen==='account')renderAccount()}
  }catch(e){
    if(/ログインが必要/.test(e.message)){setAuth(null);if(curScreen==='account')renderAccount();if(curScreen==='title')renderTitle();renderHead()}
  }
}
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='hidden'&&API_BASE&&auth){clearTimeout(pushTimer);pushSave()}});
/* --- アクセスカウンター（匿名IDのみ。IP等の個人情報は送らない） --- */
let accessStats=null;
function accessCounterText(){
  return accessStats
    ? `総アクセス ${Number(accessStats.total||0).toLocaleString()} ／ いま遊んでいる人 ${Number(accessStats.online||0).toLocaleString()}人`
    : '総アクセス … ／ いま遊んでいる人 …人';
}
function renderAccessCounter(){
  const el=document.querySelector('#accessCounter');
  if(el)el.textContent=accessCounterText();
}
function visitorId(){
  let id='';
  try{id=localStorage.getItem('fishing-visitor-id')||''}catch(e){}
  if(!/^[A-Za-z0-9_-]{16,64}$/.test(id)){
    id=(window.crypto&&crypto.randomUUID)?crypto.randomUUID():'visitor-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,18);
    try{localStorage.setItem('fishing-visitor-id',id)}catch(e){}
  }
  return id;
}
async function pingAccess(countVisit){
  if(!API_BASE)return;
  try{
    const r=await fetch(API_BASE+'/api/access/ping',{
      method:'POST',headers:{'Content-Type':'application/json'},keepalive:true,
      body:JSON.stringify({visitorId:visitorId(),countVisit:!!countVisit})
    });
    if(!r.ok)return;
    accessStats=await r.json();
    renderAccessCounter();
  }catch(e){/* カウンターが落ちてもゲームは止めない */}
}
function initAccessCounter(){
  pingAccess(true);
  setInterval(()=>{if(document.visibilityState==='visible')pingAccess(false)},60000);
  document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')pingAccess(false)});
}
const spotDex=id=>FISH.filter(f=>f.spot===id&&S.dex[f.id]).length;
const dexTotal=()=>FISH.filter(f=>S.dex[f.id]).length;
const UNLOCK_PREV={towada:['mashu','tokyobay'],oirase:['towada'],ashino:['oirase'],suwa:['ashino'],kamikochi:['suwa'],setouchi:['kamikochi'],shimanto:['setouchi'],kerama:['shimanto'],ooma:['kerama']};
function unlockedSpot(sp){
  const prev=UNLOCK_PREV[sp.id];if(!prev)return true;
  return prev.some(pid=>{const p=SPOTS.find(x=>x.id===pid);return spotDex(pid)>=Math.ceil(p.fish.length*.55)});
}
const unlockedCount=()=>SPOTS.filter(unlockedSpot).length;
function unlockText(sp){
  return (UNLOCK_PREV[sp.id]||[]).map(pid=>{
    const p=SPOTS.find(x=>x.id===pid),need=Math.ceil(p.fish.length*.55),cur=spotDex(pid);
    const pier=p.fish.filter(f=>f.where!=='boat').length;
    const note=p.kind!=='stream'&&need>pier?` ※桟橋だけでは${pier}種まで。${p.kind==='lake'?'ボート':'船'}で釣れる魚も必要`:'';
    return `${p.name}の魚 ${p.fish.length}種中${need}種釣り上げたら解放（今 ${cur}/${p.fish.length}種）${note}`;
  }).join('、または');
}
function recommendedRank(sp,mode){
  if(sp.offshoreOnly)return 5;
  const onBoat=mode.startsWith('boat');
  const pool=sp.kind==='stream'?sp.fish:sp.fish.filter(f=>f.where==='both'||f.where===(onBoat?'boat':'pier'));
  const reg=pool.filter(f=>f.rarity<5);
  const maxP=Math.max(...(reg.length?reg:pool).map(f=>f.power));
  const base=maxP>=9?4:maxP>=8?3:maxP>=6?2:1;
  return mode==='boat-offshore'?Math.min(4,base+1):base;
}
function rankUnlocked(rank){
  const r=RANK_UNLOCK[rank]||RANK_UNLOCK[1];
  return S.total>=r.total||dexTotal()>=r.zukan||unlockedCount()>=r.spots;
}
function unlockHint(rank){
  const r=RANK_UNLOCK[rank]||RANK_UNLOCK[1],parts=[];
  if(S.total<r.total)parts.push(`あと累計${r.total-S.total}匹`);
  if(dexTotal()<r.zukan)parts.push(`図鑑あと${r.zukan-dexTotal()}種`);
  if(unlockedCount()<r.spots)parts.push(`釣り場あと${r.spots-unlockedCount()}か所`);
  return parts.join('・')+'のどれかで解放';
}
let weather=['晴れ','晴れ','曇り','雨','霧'][Math.floor(Math.random()*5)];
/* ゲーム内時間：現実12時間＝ゲーム内24時間（2倍速）。現実0時＝ゲーム内0時。
   端末のローカル壁時計を連続した疑似タイムスタンプに直して2倍するので、
   現実の正午でゲーム内は翌0時になり、潮の周期もゲーム内時間で連続する。 */
function gameTime(at){
  const d=new Date(at===undefined?Date.now():at);
  const civil=Date.UTC(d.getFullYear(),d.getMonth(),d.getDate(),d.getHours(),d.getMinutes(),d.getSeconds(),d.getMilliseconds());
  const gameMs=civil*2;
  const dayMs=((gameMs%86400000)+86400000)%86400000;
  const mins=Math.floor(dayMs/60000),hour=Math.floor(mins/60),minute=mins%60;
  return {at:gameMs,hour,minute,hours:dayMs/3600000,
    label:String(hour).padStart(2,'0')+':'+String(minute).padStart(2,'0')};
}
function gameClockLabel(){return 'ゲーム内 '+gameTime().label}
function timeBand(at){const h=gameTime(at).hour;return h>=4&&h<8?'朝まずめ':h>=8&&h<16?'昼':h>=16&&h<19?'夕まずめ':'夜'}
/* ================= 本格派コンディション：風・潮・時間帯 =================
   風は釣行ごとに決まり、途中で変わることもある。キャストは風に流されるので、
   狙い目（沈み物際・流れの筋など）と逆側を狙って補正するのが腕の見せどころ。
   潮はゲーム内約12.42時間周期で動き、潮が動く時間＋まずめで魚の活性が上がる。 */
let wind={dir:1,speed:2};
let castTarget={x:0,label:'中央のポイント'};
let suppressCondRoll=false;
function rollWind(){
  const base=weather==='雨'?2+Math.random()*5:weather==='霧'?Math.random()*2.5:Math.random()*6;
  let sp=Math.round(base);
  if(curSpot&&curSpot.kind==='stream')sp=Math.round(sp*.5);
  if(mode==='offshore')sp=Math.min(9,sp+1);
  wind={dir:Math.random()<.5?-1:1,speed:sp};
}
function maybeShiftWind(){if(Math.random()<.25)rollWind()}
function windDrift(){return wind.dir*wind.speed*.045*(curSpot&&curSpot.kind==='stream'?.6:1)}
function windLabel(){return wind.speed<1?'風 ほぼ無風':`風 ${wind.dir<0?'◀ 左へ':'右へ ▶'} ${wind.speed}m`}
function rollCastTarget(){
  const stream=curSpot&&curSpot.kind==='stream';
  const opts=stream?[[-.65,'左の流れの筋'],[0,'中央の流れの筋'],[.65,'右の流れの筋']]
    :[[-.65,'左の沈み物際'],[0,'中央のポイント'],[.65,'右の岩陰']];
  const o=opts[Math.floor(Math.random()*3)];castTarget={x:o[0],label:o[1]};
}
function targetHint(){
  const comp=wind.speed<1?'風はほぼない。そのまま狙える'
    :`風で${wind.dir<0?'左':'右'}へ流される。${wind.dir<0?'右':'左'}寄りを狙え`;
  return `狙い目は${castTarget.label}。${comp}。左右ドラッグで方向を決めよう`;
}
function tideInfo(at){
  const t=(at===undefined?gameTime().at:at)/3600000;
  const phase=(((t%12.42)+12.42)%12.42)/12.42;
  const level=Math.sin(phase*Math.PI*2);
  const flow=Math.cos(phase*Math.PI*2);
  const moving=Math.abs(flow);
  const label=moving<.35?(level>0?'満潮前後':'干潮前後'):flow>0?'上げ潮':'下げ潮';
  return {phase,level,flow,moving,label};
}
function activityInfo(){
  const tb=timeBand();
  let score=(tb==='朝まずめ'||tb==='夕まずめ')?2:tb==='夜'?1:0;
  const reasons=[tb];
  if(curSpot&&curSpot.kind==='sea'){
    const ti=tideInfo();
    score+=ti.moving>.65?1:ti.moving<.3?-1:0;
    reasons.push(ti.label+(ti.moving>.65?'・潮が動いている':ti.moving<.3?'・潮止まり気味':''));
  }
  if(weather==='曇り'||weather==='雨'){score+=1;reasons.push(weather+'で魚の警戒が薄い')}
  if(weather==='晴れ'&&tb==='昼'){score-=1;reasons.push('晴天の昼は渋め')}
  const level=score>=3?'高':score>=1?'中':'低';
  return {score,level,reasons,
    rareMul:level==='高'?1.35:level==='中'?1.12:.88,
    biteMul:level==='高'?1.18:level==='中'?1.05:.92};
}
function condLabel(){
  const tide=curSpot&&curSpot.kind==='sea'?tideInfo().label+'・':'';
  return tide+'活性 '+activityInfo().level;
}
function updateCondUI(){
  const ft=$('#fishTitle');
  if(ft&&curSpot)ft.textContent=curSpot.name+'・'+gameClockLabel()+'・'+timeBand()+'・'+weather;
  const w=$('#windChip');if(w)w.textContent=windLabel();
  const c=$('#condChip');if(c)c.textContent=condLabel()+(S.buff?`・料理バフ残り${S.buff.casts}投`:'');
  const t=$('#targetChip');
  if(t){t.textContent='狙い目：'+castTarget.label;
    t.style.display=(phase==='idle'||phase==='gauge')?'':'none'}
}
function conditionsHTML(sp){
  const a=activityInfo(),tb=timeBand();
  const bands=[['朝まずめ','4〜8時','高'],['昼','8〜16時','低'],['夕まずめ','16〜19時','高'],['夜','19〜4時','中']];
  let tideSvg='';
  if(sp.kind==='sea'){
    const now=gameTime().at;let pts='';
    for(let i=0;i<=24;i++){
      const ti=tideInfo(now+(i-12)*3600000);
      pts+=(i/24*260).toFixed(1)+','+(34-ti.level*24).toFixed(1)+' ';
    }
    const cur=tideInfo(now);
    tideSvg=`<div style="margin-top:.5rem">
      <p style="margin:0;font-weight:700">潮位グラフ（ゲーム内 前後12時間）・今は${cur.label}</p>
      <svg viewBox="0 0 260 68" style="width:100%;height:64px;background:rgba(6,24,43,.35);border-radius:.75rem;margin-top:.25rem" role="img" aria-label="潮位グラフ。今は${cur.label}">
        <polyline points="${pts}" fill="none" stroke="#57c4e8" stroke-width="2.5"/>
        <line x1="130" y1="4" x2="130" y2="64" stroke="#e8b44a" stroke-width="2"/>
        <circle cx="130" cy="${(34-cur.level*24).toFixed(1)}" r="4" fill="#e8b44a"/>
        <text x="136" y="14" fill="#fff" font-size="10" font-weight="700">今</text>
      </svg>
      <p class="dim" style="margin:.25rem 0 0;font-size:.78rem">上げ潮・下げ潮で潮が動く時間は魚の活性が上がり、満潮・干潮の潮止まりは渋くなりやすい。</p>
    </div>`;
  }
  return `<div class="glass-panel panel" style="margin-top:.75rem;font-size:.875rem">
    <p style="margin:0;font-weight:900">今日のコンディション</p>
    <p style="margin:.35rem 0 0"><span id="gameClockPrep">${gameClockLabel()}・${tb}</span>・${weather}・${windLabel()} ／ 魚の活性 <b class="gold">${a.level}</b>（${a.reasons.join('・')}）</p>
    <p class="dim" style="margin:.25rem 0 0;font-size:.78rem">時間はゲーム内時刻（現実の12時間で1日が回る2倍速）。風は釣行ごとに変わり、途中で変わることもある。キャストは風に流されるので、狙い目と逆側を狙って補正しよう。</p>
    ${tideSvg}
    <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:.35rem;margin-top:.5rem">
      ${bands.map(([n,hh,l])=>`<div style="text-align:center;border-radius:.65rem;padding:.35rem .15rem;background:${n===tb?'rgba(232,180,74,.28)':'rgba(255,255,255,.07)'};border:1px solid ${n===tb?'var(--gold)':'transparent'}"><div style="font-weight:900;font-size:.78rem">${n}</div><div class="dim" style="font-size:.68rem">${hh}</div><div style="font-size:.72rem;font-weight:700">活性 ${l}</div></div>`).join('')}
    </div>
  </div>`;
}
let lastClockMinute=(()=>{const g=gameTime();return g.hour*60+g.minute})();
setInterval(()=>{
  const g=gameTime(),mins=g.hour*60+g.minute;
  if(mins===lastClockMinute)return;
  lastClockMinute=mins;
  const label=gameClockLabel()+'・'+timeBand();
  const t=$('#gameClockTitle');if(t)t.textContent=label;
  const p=$('#gameClockPrep');if(p)p.textContent=label;
  if(curScreen==='fishing')updateCondUI();
},10000);

/* ================= 実績 =================
   判定はセーブの数値から。イベント系（ガチャ・船・登録など）は achFlags、
   糸切れ・逃げ回数は achStats に記録する。報酬なしの称号。 */
const achFlag=k=>(S.achFlags&&S.achFlags[k])?1:0;
const achStat=k=>(S.achStats&&S.achStats[k])||0;
const bossDexCount=()=>FISH.filter(f=>f.boss&&S.dex[f.id]).length;
const histHas=sub=>(S.history||[]).some(h=>String(h.label||'').includes(sub))?1:0;
const ACHIEVEMENTS=[
 /* 通常 */
 {id:'first',cat:'normal',icon:'🎣',name:'初めての一匹',cond:'魚を1匹釣る',goal:1,cur:()=>S.total},
 {id:'total10',cat:'normal',icon:'🐟',name:'釣り人見習い',cond:'累計10匹釣る',goal:10,cur:()=>S.total},
 {id:'total50',cat:'normal',icon:'🐠',name:'一人前の釣り人',cond:'累計50匹釣る',goal:50,cur:()=>S.total},
 {id:'total100',cat:'normal',icon:'🎏',name:'百匹斬り',cond:'累計100匹釣る',goal:100,cur:()=>S.total},
 {id:'total500',cat:'normal',icon:'🌊',name:'海の男',cond:'累計500匹釣る',goal:500,cur:()=>S.total},
 {id:'dex10',cat:'normal',icon:'📖',name:'図鑑の第一歩',cond:'図鑑に10種登録する',goal:10,cur:()=>dexTotal()},
 {id:'dex30',cat:'normal',icon:'📚',name:'魚博士の卵',cond:'図鑑に30種登録する',goal:30,cur:()=>dexTotal()},
 {id:'dex60',cat:'normal',icon:'🔬',name:'魚博士',cond:'図鑑に60種登録する',goal:60,cur:()=>dexTotal()},
 {id:'boss1',cat:'normal',icon:'👑',name:'主との初対面',cond:'主クラスを1種釣る',goal:1,cur:()=>bossDexCount()},
 {id:'boss5',cat:'normal',icon:'⚔️',name:'主ハンター',cond:'主クラスを5種釣る',goal:5,cur:()=>bossDexCount()},
 {id:'spots6',cat:'normal',icon:'🗾',name:'旅の折り返し',cond:'釣り場を6か所解放する',goal:6,cur:()=>unlockedCount()},
 {id:'ooma',cat:'normal',icon:'🚢',name:'大間到達',cond:'最終釣り場・大間を解放する',goal:11,cur:()=>unlockedCount()},
 {id:'money100k',cat:'normal',icon:'💰',name:'小金持ち',cond:'所持金¥100,000に到達する',goal:100000,fmt:'yen',cur:()=>S.money},
 {id:'money1m',cat:'normal',icon:'💎',name:'大金持ち',cond:'所持金¥1,000,000に到達する',goal:1000000,fmt:'yen',cur:()=>S.money},
 {id:'gacha1',cat:'normal',icon:'🎰',name:'運試しデビュー',cond:'装備ガチャを1回引く',goal:1,cur:()=>Math.max(achFlag('gacha'),histHas('装備ガチャ'))},
 {id:'gachaFlagship',cat:'normal',icon:'🌈',name:'虹の向こう側',cond:'ガチャで旗艦ランク以上の装備を出す',goal:1,cur:()=>achFlag('gachaFlagship')},
 {id:'boat',cat:'normal',icon:'⛵',name:'船出',cond:'船・ボートに乗って釣る',goal:1,cur:()=>Math.max(achFlag('boat'),FISH.some(f=>f.where==='boat'&&S.dex[f.id])?1:0)},
 {id:'stream',cat:'normal',icon:'🏞️',name:'渓流デビュー',cond:'渓流で魚を1匹釣る',goal:1,cur:()=>FISH.some(f=>S.dex[f.id]&&(SPOTS.find(sp=>sp.id===f.spot)||{}).kind==='stream')?1:0},
 {id:'tank',cat:'normal',icon:'🫧',name:'水槽のある暮らし',cond:'魚を水槽に入れる',goal:1,cur:()=>Math.max(achFlag('tank'),S.tank.length?1:0)},
 {id:'registered',cat:'normal',icon:'🏆',name:'ランキングデビュー',cond:'アカウント登録する',goal:1,cur:()=>Math.max(achFlag('registered'),auth?1:0)},
 {id:'rare4',cat:'normal',icon:'✨',name:'激レアハンター',cond:'★4以上の魚を釣る',goal:1,cur:()=>FISH.some(f=>f.rarity>=4&&S.dex[f.id])?1:0},
 {id:'local10',cat:'normal',icon:'📍',name:'ご当地コレクター',cond:'ご当地魚を10種釣る',goal:10,cur:()=>FISH.filter(f=>f.local&&S.dex[f.id]).length},
 {id:'big100',cat:'normal',icon:'📏',name:'メートル級',cond:'100cm以上の魚を釣る',goal:100,unit:'cm',cur:()=>Math.floor(Math.max(0,...Object.values(S.dex||{})))},
 {id:'gear20',cat:'normal',icon:'🧰',name:'道具道楽',cond:'装備を20点所有する',goal:20,cur:()=>S.owned.length},
 {id:'allSpotsCatch',cat:'normal',icon:'🧭',name:'全国行脚',cond:'全11か所で魚を釣る',goal:11,cur:()=>SPOTS.filter(sp=>spotDex(sp.id)>0).length},
 {id:'cook1',cat:'normal',icon:'🍳',name:'初めての料理',cond:'魚を1回料理する',goal:1,cur:()=>achStat('cooks')},
 {id:'cook10',cat:'normal',icon:'🍱',name:'釣り人の台所',cond:'魚を10回料理する',goal:10,cur:()=>achStat('cooks')},
 {id:'recipe30',cat:'normal',icon:'📔',name:'レシピコレクター',cond:'レシピ図鑑に30種登録する',goal:30,cur:()=>Object.keys(S.recipes||{}).length},
 {id:'cookPerfect',cat:'normal',icon:'⭐',name:'極上の一皿',cond:'料理で「極上」を出す',goal:1,cur:()=>achFlag('cookPerfect')},
 /* 鬼畜 */
 {id:'dex120',cat:'brutal',icon:'👹',name:'図鑑コンプリート',cond:'図鑑120種すべて登録する',goal:120,cur:()=>dexTotal()},
 {id:'boss11',cat:'brutal',icon:'👹',name:'主クラス全討伐',cond:'主クラス11種すべて釣る',goal:11,cur:()=>bossDexCount()},
 {id:'total1000',cat:'brutal',icon:'👹',name:'千匹斬り',cond:'累計1000匹釣る',goal:1000,cur:()=>S.total},
 {id:'money5m',cat:'brutal',icon:'👹',name:'五百万の男',cond:'所持金¥5,000,000に到達する',goal:5000000,fmt:'yen',cur:()=>S.money},
 {id:'oomaBoss',cat:'brutal',icon:'👹',name:'大間の主討伐',cond:'大間の主・巨大本マグロを釣る',goal:1,cur:()=>S.dex['ooma-maguro-nushi']?1:0},
 {id:'gearAll',cat:'brutal',icon:'👹',name:'釣具屋まるごと',cond:'装備64点すべて所有する',goal:64,cur:()=>S.owned.length},
 {id:'gachaMaguro',cat:'brutal',icon:'👹',name:'マグロ専用ガチャ',cond:'ガチャでマグロ専用ランクを出す',goal:1,cur:()=>achFlag('gachaMaguro')},
 /* ふざけ */
 {id:'linebreak10',cat:'funny',icon:'🧵',name:'糸切り職人',cond:'糸を10回切る',goal:10,cur:()=>achStat('lineBreaks')},
 {id:'escape10',cat:'funny',icon:'💨',name:'逃がした魚は大きい',cond:'魚に10回逃げられる',goal:10,cur:()=>achStat('escapes')},
 {id:'gachaEntry10',cat:'funny',icon:'🫠',name:'入門コレクター',cond:'ガチャで入門ランクを累計10個出す',goal:10,cur:()=>achStat('gachaEntry')},
 {id:'broke',cat:'funny',icon:'👛',name:'財布が軽い',cond:'所持金が¥100未満になる',goal:1,cur:()=>achFlag('broke')},
 {id:'night',cat:'funny',icon:'🦉',name:'夜更かし釣り師',cond:'夜に魚を釣る',goal:1,cur:()=>achFlag('nightCatch')},
 {id:'tankFull',cat:'funny',icon:'🐡',name:'満員御礼',cond:'水槽を満杯にする',goal:1,cur:()=>Math.max(achFlag('tankFull'),S.tank.length>=S.tankCap?1:0)},
 {id:'baito',cat:'funny',icon:'🧹',name:'バイトリーダー',cond:'釣具屋で手伝う',goal:1,cur:()=>histHas('釣具屋で手伝う')},
];
/* 実績アイコン：内容に合わせたSVGピクトグラムをメダル風バッジに収める */
const ACH_MOTIF={
 fish:'<path d="M3 12c3.5-4.5 8-7 12.5-7 2.8 0 5 .8 5.5 1.2-.6 1.8-.6 9.8 0 11.6-.5.4-2.7 1.2-5.5 1.2C11 19 6.5 16.5 3 12Z"/><path d="M15.5 5.5c1.2-1.6 3-2.6 5-2.8-.2 2-1 3.8-2.4 5.2"/><path d="M7.5 10.2h.01"/>',
 rod:'<path d="M4 20 17.5 5.5M17.5 5.5c1.8-.8 2.8-1.9 3.2-3.5M17.5 5.5c.4 2.2.2 4.4-.6 6.4M6.8 17.2l2 2"/>',
 waves:'<path d="M2.5 9c2.5-2 5-2 7.5 0s5 2 7.5 0 3-1.6 4-.8M2.5 14c2.5-2 5-2 7.5 0s5 2 7.5 0 3-1.6 4-.8M2.5 19c2.5-2 5-2 7.5 0s5 2 7.5 0 3-1.6 4-.8"/>',
 book:'<path d="M12 6c-1.8-1.4-4.2-2-7-2v14c2.8 0 5.2.6 7 2 1.8-1.4 4.2-2 7-2V4c-2.8 0-5.2.6-7 2Z M12 6v14"/>',
 crown:'<path d="M4 18h16M4.5 18 3.5 8.5l5 3.5L12 5l3.5 7 5-3.5-1 9.5Z"/><path d="M12 15.2h.01"/>',
 pin:'<path d="M12 21s-6.5-5.3-6.5-10.2A6.5 6.5 0 0 1 12 4a6.5 6.5 0 0 1 6.5 6.8C18.5 15.7 12 21 12 21Z"/><circle cx="12" cy="10.8" r="2.4"/>',
 ship:'<path d="M4 16.5h16l-1.8 4H6.4Z M12 16.5V5M12 5l6 8h-6M12 8 7 13h5"/>',
 coin:'<circle cx="12" cy="12" r="8.5"/><path d="M8.5 7.5 12 12l3.5-4.5M12 12v5M9 14h6M9 16.2h6"/>',
 gem:'<path d="M7 4h10l3.5 5L12 20 3.5 9Z M3.5 9h17M12 20 8.5 9 12 4l3.5 5L12 20"/>',
 capsule:'<circle cx="12" cy="12" r="8.5"/><path d="M3.8 10.5c2.7 1.4 5.4 2 8.2 2s5.5-.6 8.2-2M8 7.2h.01"/>',
 rainbow:'<path d="M4 19a8 8 0 0 1 16 0M7.5 19a4.5 4.5 0 0 1 9 0M11 19a1.2 1.2 0 0 1 2 0"/>',
 stream:'<path d="M3 7c4-2.5 7 2.5 11 0s5-1.8 7-.5M3 12.5c4-2.5 7 2.5 11 0s5-1.8 7-.5M3 18c4-2.5 7 2.5 11 0s5-1.8 7-.5"/>',
 tank:'<path d="M3.5 5.5h17M4.5 5.5v13h15v-13M4.5 9.5c2.5-1.6 5 1.6 7.5 0s5 1.6 7.5 0"/><path d="M8 15.2c1.8-2 4.2-2.8 6.4-2.2.3.9.3 3.5 0 4.4-2.2.6-4.6-.2-6.4-2.2Z"/>',
 trophy:'<path d="M8 4h8v5a4 4 0 0 1-8 0Z M8 5.5H5.5a2.8 2.8 0 0 0 2.9 4.2M16 5.5h2.5a2.8 2.8 0 0 1-2.9 4.2M12 13v3.5M8.5 20.5h7M10 16.5h4l.7 4H9.3Z"/>',
 sparkle:'<path d="M12 3l1.8 5.7L19.5 10l-5.7 1.8L12 17.5l-1.8-5.7L4.5 10l5.7-1.3Z M19 16.5l.8 2.2 2.2.8-2.2.8L19 22.5l-.8-2.2-2.2-.8 2.2-.8Z"/>',
 ruler:'<path d="M3.5 17.5 17.5 3.5l3 3L6.5 20.5Z M7 14l1.8 1.8M10.5 10.5l1.8 1.8M14 7l1.8 1.8"/>',
 toolbox:'<path d="M4 9h16v10H4Z M9 9V6.5A1.5 1.5 0 0 1 10.5 5h3A1.5 1.5 0 0 1 15 6.5V9M4 13.5h16M10.5 13.5v2h3v-2"/>',
 compass:'<circle cx="12" cy="12" r="8.5"/><path d="m15.5 8.5-2 5-5 2 2-5Z"/>',
 sword:'<path d="M5 19 16.5 7.5M14 4l6 6-3.5 1L15 7.5Z M4 15l5 5M7.5 13.5l3 3"/>',
 wallet:'<path d="M4 7.5A1.5 1.5 0 0 1 5.5 6H19v3M4 7.5V18a1.5 1.5 0 0 0 1.5 1.5H20v-9H6A2 2 0 0 1 4 8.5Z"/><path d="M16.5 15h.01"/>',
 moon:'<path d="M20 15.5A8.5 8.5 0 1 1 8.5 4a7 7 0 0 0 11.5 11.5Z"/><path d="M17.5 4l.6 1.7L19.8 6.3l-1.7.6-.6 1.7-.6-1.7-1.7-.6 1.7-.6Z"/>',
 broom:'<path d="M14.5 3.5 10 13M10 13l-4.5 7.5M10 13l-.5 8M10 13l4 7M7 14.5l6 2"/>',
 scissors:'<circle cx="6" cy="7" r="2.5"/><circle cx="6" cy="17" r="2.5"/><path d="M8 8.5 20 19M8 15.5 20 5"/>',
 escape:'<path d="M9 12c2.8-3.6 6.4-5.6 10-5.6 2.2 0 4 .6 4.4 1-.5 1.4-.5 7.8 0 9.2-.4.4-2.2 1-4.4 1-3.6 0-7.2-2-10-5.6Z"/><path d="M2.5 8.5h4M2 12h4.5M2.5 15.5h4"/>',
 medal:'<circle cx="12" cy="14" r="5.5"/><path d="M8.8 9.5 6 3.5h4l2 4 2-4h4l-2.8 6"/>'
};
const ACH_ICON={first:'rod',total10:'fish',total50:'waves',total100:'sword',total500:'ship',dex10:'book',dex30:'book',dex60:'sparkle',boss1:'crown',boss5:'crown',spots6:'pin',ooma:'ship',money100k:'coin',money1m:'gem',gacha1:'capsule',gachaFlagship:'rainbow',boat:'ship',stream:'stream',tank:'tank',registered:'trophy',rare4:'sparkle',local10:'pin',big100:'ruler',gear20:'toolbox',allSpotsCatch:'compass',dex120:'book',boss11:'crown',total1000:'waves',money5m:'gem',oomaBoss:'fish',gearAll:'toolbox',gachaMaguro:'capsule',linebreak10:'scissors',escape10:'escape',gachaEntry10:'capsule',broke:'wallet',night:'moon',tankFull:'tank',baito:'broom',cook1:'coin',cook10:'toolbox',recipe30:'book',cookPerfect:'sparkle'};
function achIconHTML(a,big){
  const brutal=a.cat==='brutal',funny=a.cat==='funny';
  const bg=brutal?'radial-gradient(circle at 32% 28%,#ffe9ad,#e8b44a 55%,#9a6a14)':funny?'radial-gradient(circle at 32% 28%,#ffd7ec,#e58fc0 55%,#9c4a7d)':'radial-gradient(circle at 32% 28%,#bfe9ff,#3d9bc4 55%,#14506e)';
  const fg=brutal?'#4a3205':'#ffffff';
  const s=big?'5.25rem':'3.375rem';
  return `<span aria-hidden="true" style="flex:0 0 auto;width:${s};height:${s};border-radius:50%;display:inline-flex;align-items:center;justify-content:center;background:${bg};border:2px solid ${brutal?'#ffe9ad':'rgba(255,255,255,.65)'};box-shadow:inset 0 0 0 3px rgba(6,24,44,.28),inset 0 -6px 12px rgba(0,0,0,.25),0 6px 16px rgba(2,10,20,.45)${brutal?',0 0 20px rgba(232,180,74,.55)':''}">
    <svg viewBox="0 0 24 24" fill="none" stroke="${fg}" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" style="width:62%;height:62%;filter:drop-shadow(0 1px 2px rgba(0,0,0,.35))">${ACH_MOTIF[ACH_ICON[a.id]]||ACH_MOTIF.medal}</svg></span>`;
}
let achPopupQueue=[],achPopupShowing=false;
function achProgress(a){const cur=Math.max(0,Math.floor(a.cur()||0));return{cur,goal:a.goal,done:!!(S.achievements&&S.achievements[a.id])}}
function achFmt(a,v){return a.fmt==='yen'?yen(v):v.toLocaleString()+(a.unit||'')}
function shareAchievement(id){
  const a=ACHIEVEMENTS.find(x=>x.id===id);if(!a)return;
  const text=`実績「${a.name}」を達成！（${a.cond}）\n#日本全国釣り紀行\nhttps://rakurashi.github.io/fishing-game/`;
  window.open('https://x.com/intent/post?text='+encodeURIComponent(text),'_blank','noopener');
}
function showAchPopup(a){
  achPopupQueue.push(a);
  if(achPopupShowing)return;
  achPopupShowing=true;
  const next=()=>{
    const cur=achPopupQueue.shift();
    if(!cur){achPopupShowing=false;const o=$('#achPopup');if(o)o.remove();return}
    let ov=$('#achPopup');
    if(!ov){ov=document.createElement('div');ov.id='achPopup';document.body.appendChild(ov)}
    const brutal=cur.cat==='brutal';
    ov.style.cssText='position:fixed;inset:0;z-index:90;display:flex;align-items:center;justify-content:center;background:rgba(3,12,24,.55);padding:1rem';
    ov.innerHTML=`<div role="alertdialog" aria-label="実績達成 ${esc(cur.name)}" style="width:min(92vw,22rem);text-align:center;padding:1.5rem 1.25rem;border-radius:1.5rem;background:linear-gradient(160deg,rgba(16,48,80,.97),rgba(6,24,43,.97));border:2px solid ${brutal?'var(--gold)':'rgba(126,193,224,.5)'};box-shadow:0 25px 60px rgba(0,0,0,.6)${brutal?',0 0 32px rgba(232,180,74,.55)':''}">
      <p style="margin:0;font-size:.8125rem;font-weight:900;letter-spacing:.2em;color:${brutal?'var(--gold)':'#9fd3ee'}">実績達成！</p>
      <p style="margin:.875rem 0 0;line-height:1">${achIconHTML(cur,true)}</p>
      <h3 class="font-mincho" style="margin:.5rem 0 0;font-size:1.5rem;font-weight:900">${esc(cur.name)}</h3>
      <p class="dim" style="margin:.375rem 0 0;font-size:.875rem">${esc(cur.cond)}</p>
      ${achPopupQueue.length?`<p class="dim" style="margin:.5rem 0 0;font-size:.75rem">ほか${achPopupQueue.length}件達成</p>`:''}
      <div style="display:flex;gap:.5rem;margin-top:1.25rem">
        <button class="btn glass-chip" style="flex:1;padding:.75rem;font-weight:700" onclick="shareAchievement('${cur.id}')" aria-label="実績「${esc(cur.name)}」をXでシェアする">Xでシェア</button>
        <button class="btn" style="flex:1;padding:.75rem;background:var(--accent);color:#fff;font-weight:900" id="achPopupClose">閉じる</button>
      </div></div>`;
    if(S.vibe&&navigator.vibrate)navigator.vibrate(brutal?[120,60,200]:80);
    let closed=false;
    const close=()=>{if(closed)return;closed=true;clearTimeout(timer);next()};
    const timer=setTimeout(close,8000);
    ov.querySelector('#achPopupClose').onclick=close;
    ov.onclick=e=>{if(e.target===ov)close()};
  };
  setTimeout(next,450);
}
function checkAchievements(opts){
  if(!S||typeof S!=='object')return [];
  S.achievements=S.achievements||{};S.achFlags=S.achFlags||{};S.achStats=S.achStats||{};S.recipes=S.recipes||{};if(S.buff&&!(S.buff.casts>0))S.buff=null;
if(!S.audioBoosted){S.audioBoosted=1;S.volAmb=Math.min(S.volAmb??.35,.4);S.volSfx=Math.max(S.volSfx??.95,.95)}
if(!S.audioQuiet){S.audioQuiet=1;S.volBgm=Math.min(S.volBgm??.5,.5)}
  if(S.money<100&&(S.total>0||S.achInit))S.achFlags.broke=1;
  if(S.tank&&S.tankCap&&S.tank.length>=S.tankCap)S.achFlags.tankFull=1;
  const newly=[];
  ACHIEVEMENTS.forEach(a=>{
    if(!S.achievements[a.id]&&(a.cur()||0)>=a.goal){S.achievements[a.id]=Date.now();newly.push(a)}
  });
  if(newly.length&&!(opts&&opts.silent))newly.forEach(showAchPopup);
  return newly;
}
function initAchievements(){
  if(S.achInit){checkAchievements();return}
  const newly=checkAchievements({silent:true});
  S.achInit=true;saveLocal();schedulePushSave();
  if(newly.length&&!(auth&&auth.username==='らくらし')){
    setTimeout(()=>toast(`これまでの記録で実績を${newly.length}個達成済みにした。メニューの「実績」で見られる。`),800);
  }
}
function renderAchievements(){
  checkAchievements({silent:true});
  const doneCount=ACHIEVEMENTS.filter(a=>S.achievements[a.id]).length;
  const card=a=>{
    const{cur,goal,done}=achProgress(a),brutal=a.cat==='brutal';
    const pct=Math.min(100,Math.round(cur/goal*100));
    const date=done?new Date(S.achievements[a.id]).toLocaleDateString('ja-JP'):'';
    return `<article class="glass-panel" style="padding:1rem;border-radius:1.25rem;${done?'':`opacity:.55;filter:grayscale(.7)`}${brutal?`;border:2px solid ${done?'var(--gold)':'rgba(232,180,74,.45)'};box-shadow:${done?'0 0 18px rgba(232,180,74,.35)':'none'}`:''}">
      <div style="display:flex;gap:.75rem;align-items:flex-start">
        ${achIconHTML(a)}
        <div style="flex:1;min-width:0">
          <h3 class="font-mincho" style="margin:0;font-size:1.0625rem;font-weight:900">${esc(a.name)}${done?' <span class="badge" style="font-size:11px;background:#2e7d5b;color:#fff">達成済み</span>':''}</h3>
          <p class="dim" style="margin:.25rem 0 0;font-size:.8125rem">${esc(a.cond)}</p>
          <div class="bar" style="margin-top:.5rem"><i style="width:${pct}%;${brutal?'background:linear-gradient(90deg,#e8b44a,#ffd97a)':''}"></i></div>
          <p style="margin:.375rem 0 0;font-size:.8125rem;font-weight:700">${achFmt(a,Math.min(cur,goal))} / ${achFmt(a,goal)}${done?` <span class="dim" style="font-weight:400">（${date}達成）</span>`:''}</p>
          ${done?`<button class="btn glass-chip" style="margin-top:.5rem;padding:.4375rem .875rem;font-size:.8125rem;font-weight:700" onclick="shareAchievement('${a.id}')" aria-label="実績「${esc(a.name)}」をXでシェアする">Xでシェア</button>`:''}
        </div>
      </div></article>`;
  };
  $('#achievements').innerHTML=`
  <h2 class="screenTitle screen-title font-mincho">実績</h2>
  <p class="sub">達成 ${doneCount} / ${ACHIEVEMENTS.length} 個。報酬はない、称号だけ。</p>
  <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(16rem,1fr));gap:.75rem;margin-top:1rem">
    ${ACHIEVEMENTS.map(card).join('')}
  </div>`;
}

/* --- アセット遅延読み込み（base64チャンク） --- */
const loadedChunks=new Set(['assets-bg.js']);
function loadChunk(name){
  if(loadedChunks.has(name))return Promise.resolve();
  loadedChunks.add(name);
  return new Promise(res=>{const s=document.createElement('script');s.src=name+'?v=20261228f';s.onload=()=>res();s.onerror=()=>res();document.head.appendChild(s)});
}
const loadFish=()=>loadChunk('assets-fish.js');
const loadTackle=()=>loadChunk('assets-tackle.js');
const loadSpotBg=id=>id==='mashu'?Promise.resolve():loadChunk('assets-spot-'+id+'.js');
const loadCutin=()=>loadChunk('assets-cutin.js');
/* --- アイコン（原本MenuIcon相当の線画SVG） --- */
const ICONS={
 home:'<path d="M4 11.5 12 4l8 7.5M6.5 9.5V20h11V9.5M10 20v-5h4v5"/>',
 pin:'<path d="M12 21s-6.5-5.3-6.5-10.2A6.5 6.5 0 0 1 12 4a6.5 6.5 0 0 1 6.5 6.8C18.5 15.7 12 21 12 21Z M12 13.2a2.4 2.4 0 1 0 0-4.8 2.4 2.4 0 0 0 0 4.8Z"/>',
 rod:'<path d="M4 20 17.5 5.5M17.5 5.5c1.8-.8 2.8-1.9 3.2-3.5M17.5 5.5c.4 2.2.2 4.4-.6 6.4M6.8 17.2l2 2M14.8 8.2l1.6 1.6M11.6 11.4l1.6 1.6"/>',
 shop:'<path d="M4 8.5 5.4 4h13.2L20 8.5M4 8.5h16M4 8.5V20h16V8.5M9.5 20v-5.5h5V20M4 8.5a2.7 2.7 0 0 0 5.3 0 2.7 2.7 0 0 0 5.4 0 2.7 2.7 0 0 0 5.3 0"/>',
 book:'<path d="M5 4.5A1.5 1.5 0 0 1 6.5 3H19v15H6.7A1.7 1.7 0 0 0 5 19.7Z M5 19.7V4.5 M19 18H6.7A1.7 1.7 0 0 0 5 19.7"/>',
 tank:'<path d="M3.5 5.5h17M4.5 5.5v13h15v-13M4.5 9.5c2.5-1.6 5 1.6 7.5 0s5 1.6 7.5 0M8 15.2c1.8-2 4.2-2.8 6.4-2.2.3.9.3 3.5 0 4.4-2.2.6-4.6-.2-6.4-2.2Z M10.6 14.6h.01"/>',
 trophy:'<path d="M8 4h8v5a4 4 0 0 1-8 0Z M8 5.5H5.5a2.8 2.8 0 0 0 2.9 4.2M16 5.5h2.5a2.8 2.8 0 0 1-2.9 4.2M12 13v3.5M8.5 20.5h7M10 16.5h4l.7 4H9.3Z"/>',
 user:'<path d="M12 11.5a4 4 0 1 0 0-8 4 4 0 0 0 0 8Z M4.5 20.5c1.4-3.6 4.2-5.4 7.5-5.4s6.1 1.8 7.5 5.4"/>',
 manual:'<path d="M12 6c-1.8-1.4-4.2-2-7-2v14c2.8 0 5.2.6 7 2 1.8-1.4 4.2-2 7-2V4c-2.8 0-5.2.6-7 2Z M12 6v14"/>',
 gear:'<path d="M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z M12 2.8v3M12 18.2v3M2.8 12h3M18.2 12h3M5.5 5.5l2.1 2.1M16.4 16.4l2.1 2.1M18.5 5.5l-2.1 2.1M7.6 16.4l-2.1 2.1"/>',
 pen:'<path d="M4 20l1-4L16.5 4.5a2.1 2.1 0 0 1 3 3L8 19l-4 1Z M14.5 6.5l3 3"/>',
 medal:'<circle cx="12" cy="14" r="5.5"/><path d="M8.8 9.5 6 3.5h4l2 4 2-4h4l-2.8 6M12 11.5l1 2 2.2.3-1.6 1.5.4 2.2-2-1-2 1 .4-2.2-1.6-1.5 2.2-.3Z"/>',
 fish:'<path d="M3 12c3.5-4.5 8-7 12.5-7 2.8 0 5 .8 5.5 1.2-.6 1.8-.6 9.8 0 11.6-.5.4-2.7 1.2-5.5 1.2C11 19 6.5 16.5 3 12Z M15.5 5.5c1.2-1.6 3-2.6 5-2.8-.2 2-1 3.8-2.4 5.2 M7.5 10.2h.01"/>'};
const icon=k=>`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[k]||''}</svg>`;
const NAV_GROUPS=[
 {title:'あそぶ',items:[['spots','釣り場','pin']]},
 {title:'そなえる',items:[['equip','装備','rod'],['shop','釣具屋','shop']]},
 {title:'ながめる',items:[['dex','図鑑','book'],['tank','水槽','tank'],['ranking','ランキング','trophy'],['achievements','実績','medal']]},
 {title:'その他',items:[['account','アカウント','user'],['manual','マニュアル','manual'],['settings','設定','gear'],['creator','作成者','pen']]}];
const NAV_TOP=['title','トップ','home'];
const NAV_ITEMS=[NAV_TOP,...NAV_GROUPS.flatMap(g=>g.items)];
let curScreen='title',curSpot=null,mode='pier',casts=0,phase='idle',hooked=null,gauge=0,gaugeDir=1,fight=null,pending=null,session=null,aimX=0;
function toast(m){const t=$('#notice');if(!t)return;t.textContent=m;t.style.display='block'}
function toggleMenu(force){
  const m=$('#menu'),open=force!==undefined?force:!m.classList.contains('open');
  m.classList.toggle('open',open);$('#burger').setAttribute('aria-expanded',open);
  $('#burger').setAttribute('aria-label','メニューを開く');
}
document.addEventListener('pointerdown',e=>{if(!e.target.closest('.menuWrap'))toggleMenu(false)});
document.addEventListener('pointerdown',e=>{
  if(settingsOpen&&!e.target.closest('#settingsPop')&&!e.target.closest('[data-settings-btn]')){
    settingsOpen=false;renderSettings();
  }
});
document.addEventListener('keydown',e=>{
  if(e.key==='Escape'&&settingsOpen){settingsOpen=false;renderSettings()}
});
let settingsOpen=false;
function navClick(scr){if(scr==='settings'){settingsOpen=!settingsOpen;toggleMenu(false);renderSettings()}else if(scr==='title'){goTop()}else{settingsOpen=false;const sp=$('#settingsPop');if(sp)sp.style.display='none';show(scr)}}
function goTop(){
  toggleMenu(false);
  if(curScreen==='fishing'&&phase!=='idle'){toast('釣りの途中はトップに戻れない。魚を取り込むか、逃がしてからにしよう。');return}
  settingsOpen=false;const sp=$('#settingsPop');if(sp)sp.style.display='none';
  show('title');
}
function renderNav(){
  $('#pcNav').innerHTML=NAV_ITEMS.map(([scr,label,ic])=>
    `<button class="${(scr==='settings'?settingsOpen:curScreen===scr)?'on':'glass-panel'}" ${scr==='settings'?`aria-expanded="${settingsOpen}" data-settings-btn="1"`:''} onclick="navClick('${scr}')">${icon(ic)}${label}</button>`).join('');
  const navBtn=([scr,label,ic])=>`<button class="${(scr==='settings'?settingsOpen:curScreen===scr)?'on':'glass-chip'}" ${scr==='settings'?`aria-expanded="${settingsOpen}" data-settings-btn="1"`:''} onclick="navClick('${scr}')">${icon(ic)}${label}</button>`;
  $('#menu').innerHTML=navBtn(NAV_TOP)+NAV_GROUPS.map(g=>`<h3>${g.title}</h3>`+g.items.map(navBtn).join('')).join('');
}
function renderHead(){
  const mc=$('#moneyChip');mc.textContent=yen(S.money);mc.setAttribute('aria-label','所持金 '+yen(S.money));
  $('#headTotal').textContent=S.total;
  $('#headDex').textContent=dexTotal();$('#headDexTotal').textContent=FISH.length;
  const sb=$('#sessionBtn');
  if(sb){const on=!!session&&curScreen!=='fishing';sb.style.display=on?'':'none';if(on)sb.textContent=`釣行中：残り${casts}投へ戻る`}
  const hb=$('#homeBtn');if(hb)hb.style.display=curScreen==='title'?'none':'';
  renderNav();
}
function setBackdrop(spotId){
  const sp=SPOTS.find(s=>s.id===spotId)||SPOTS[0];
  $('#backdropThumb').src=A(sp.thumb);
}
function show(id){
  if(curScreen==='fishing'&&phase==='caught'&&pending&&id!=='catch'){toast('釣り上げた魚を「売る」か「水槽に入れる」か選んでね。');return}
  if(id!=='tank'&&typeof stopTank3D==='function')stopTank3D(); /* 水槽を離れたら3D描画を止めて破棄 */
  const nt=$('#notice');if(nt)nt.style.display='none';
  curScreen=id;
  updateAmbient(); /* 釣り画面を離れたら船のエンジン音・きしみを止める（桟橋やトップで残らないように） */
  document.body.classList.toggle('fishing-mode',id==='fishing');
  $$('.screen').forEach(e=>e.classList.toggle('active',e.id===id));
  toggleMenu(false);renderHead();
  setBackdrop(id==='fishing'&&curSpot?curSpot.id:id==='prep'&&curSpot?curSpot.id:'mashu');
  window.scrollTo(0,0);
  if(id==='title')renderTitle();
  if(id==='spots')renderSpots();
  if(id==='shop')loadTackle().then(()=>{if(curScreen==='shop')renderShop(shopCat)});
  if(id==='equip')loadTackle().then(()=>{if(curScreen==='equip')renderEquip(equipCat)});
  if(id==='dex')loadFish().then(()=>{if(curScreen==='dex')renderDex(dexSpot)});
  if(id==='tank')loadFish().then(()=>{if(curScreen==='tank')renderTank()});
  if(id==='ranking')renderRanking(rankTab);
  if(id==='achievements')renderAchievements();
  if(id==='account')renderAccount();
  if(id==='manual')renderManual();
  if(id==='settings'){settingsOpen=true;renderSettings()}
  if(id==='creator')renderCreator();
}
/* ================= タイトル ================= */
function renderTitle(){
  const menu=[['装備','rod','equip'],['釣具屋','shop','shop'],['図鑑','book','dex'],['水槽','tank','tank'],
    ['ランキング','trophy','ranking'],['実績','medal','achievements'],['アカウント','user','account'],['マニュアル','manual','manual'],['作成者','pen','creator']];
  $('#title').innerHTML=`
  <div class="hero">
    <img class="bg anim-title-pan" src="${A('assets/spot-mashu.webp')}" alt="">
    <div class="shade"></div>
    <div class="heroText">
      <p class="kicker">北から南へ、竿一本</p>
      <h1 class="logo-text font-mincho">日本全国<br>釣り紀行</h1>
      <p class="lead">摩周湖と東京湾から、慶良間を越えて最終の大間まで名所11か所。魚を売って稼ぎ、道具を揃え、船に乗って大物を狙う。</p>
      <p class="meta"><span id="gameClockTitle">${gameClockLabel()}・${timeBand()}</span>・${weather}の摩周湖 ・ ${auth?`「${esc(auth.username)}」でログイン中`:'端末内保存'}</p>
    </div>
    <div class="heroStats">
      <div class="stat glass-panel"><span class="yenBadge">¥</span><span class="num gold">${yen(S.money)}</span><span class="lbl">所持金</span></div>
      <div class="stat glass-panel"><span class="num">${dexTotal()}/120</span><span class="lbl">図鑑</span></div>
      <div class="stat glass-panel"><span class="num">${unlockedCount()}/11</span><span class="lbl">釣り場</span></div>
    </div>
  </div>
  <button class="btn btnRed startBtn" onclick="show('spots')">${icon('fish')}釣りに行く（釣り場を選ぶ）</button>
  <div class="titleMenu">${menu.map(([label,ic,scr],mi)=>
    `<button class="glass-panel" onclick="show('${scr}')" aria-label="${label==='水槽'?`水槽（${S.tank.length}/${S.tankCap}匹）`:label}"><span class="menuIdx" aria-hidden="true">${String(mi+1).padStart(2,'0')}</span>${icon(ic)}<span>${label}</span></button>`).join('')}</div>
  ${auth?`<div class="noticeGold glass-panel">
    <p style="margin:0;flex:1 1 12rem;min-width:0"><b>「${esc(auth.username)}」でログイン中。</b><span class="dim">セーブは自動でサーバーにも保存され、ランキングにも載る。</span></p>
    <button class="btn glass-chip" onclick="show('account')">アカウント画面</button>
  </div>`:`<div class="noticeGold glass-panel">
    <p style="margin:0;flex:1 1 12rem;min-width:0"><b>端末内保存で遊んでいる。</b><span class="dim">登録すれば別端末でも続きを遊べて、ランキングにも載る。</span></p>
    <button class="btn glass-chip" onclick="show('account')">アカウント画面で登録する</button>
  </div>`}
  <p class="centerNote">入場は無料。船代と装備代は、魚の売値で稼いでまかなっていく。釣った魚はその場で売るか、水槽で育てて大きくしてから売るか選べる。渓流では毛バリのドリフトとライズ合わせ、海では船に乗るほど大物率が上がる。朝まずめ・夕まずめと天候でも釣れ方が変わる。</p>
  <p style="margin:.75rem auto 0;text-align:center"><button class="btn glass-chip" style="padding:.5rem 1rem;font-size:.8125rem;font-weight:700" onclick="shareTopX()" aria-label="このゲームをXでシェアする">Xでシェア</button></p>
  <p id="accessCounter" class="dim" style="margin:.75rem auto 0;text-align:center;font-size:.75rem;line-height:1.6;opacity:.85">${accessCounterText()}</p>
  <p class="dim" style="margin:.5rem auto 0;text-align:center;font-size:.75rem;line-height:1.6;opacity:.85">趣味で作っているゲームです。データが消えたり、突然閉鎖したりすることがあります。あらかじめご了承ください。バグや不明点は<a href="#" onclick="show('creator');return false" style="color:inherit;text-decoration:underline">作成者ページ</a>からメールでお知らせください。</p>`;
}
/* ================= 釣り場選択 ================= */
function renderSpots(){
  $('#spots').innerHTML=`
  <h2 class="screenTitle screen-title font-mincho">釣り場を選ぶ</h2>
  <p class="sub">全11か所。前の釣り場の魚を5割半ほど図鑑に登録すると次が開く。</p>
  ${S.money<3000&&!session?`<div class="glass-panel panel" style="margin-top:.75rem;border:2px solid var(--gold);border-radius:1rem">
    <p class="font-mincho" style="margin:0;font-size:1.125rem;font-weight:900">資金が心もとない…</p>
    <p class="sub">桟橋は無料で釣れるけど、ボート・船は半日 ${yen(1200)} から。釣具屋で手伝えば日当がもらえる。</p>
    <button class="btn glass-chip btnBlock" style="margin-top:.75rem" onclick="workHelp()">釣具屋で手伝う（日当 ¥3,000）</button></div>`:''}
  ${session?`<div class="glass-panel panel" style="margin-top:.75rem;display:flex;flex-wrap:wrap;align-items:center;gap:.5rem;border-radius:1rem">
    <p style="margin:0;font-weight:700">釣行中：${session.spot.name}（${session.label}・残り${casts}投）</p>
    <button class="btn" style="margin-left:auto;background:var(--accent);color:#fff;padding:.625rem 1.25rem" onclick="resumeSession()">釣りに戻る</button></div>`:''}
  <div class="timeline"><ol>
  ${SPOTS.map((sp,i)=>{
    const un=unlockedSpot(sp),caught=spotDex(sp.id);
    const names=sp.fish.filter(f=>S.dex[f.id]).map(f=>f.name);
    const feeLine=sp.offshoreOnly?`遠洋の沖合便のみ ${yen(sp.boatFees.offshore)}（桟橋・近海便なし）`
      :sp.kind==='stream'?'入場無料':`桟橋無料 ／ ${sp.kind==='lake'?'ボート':'船'} 半日${yen(sp.boatFees.half)}・1日${yen(sp.boatFees.full)}${sp.boatFees.offshore?`・沖${yen(sp.boatFees.offshore)}`:''}`;
    const reco=sp.offshoreOnly?`${RANK_LABEL[5]}ランク（大間の主は別格）`
      :sp.kind==='stream'?`${RANK_LABEL[recommendedRank(sp,'free')]}ランク以上`
      :`桟橋 ${RANK_LABEL[recommendedRank(sp,'shore')]}ランク〜 ／ 船 ${RANK_LABEL[recommendedRank(sp,'boat-full')]}ランク〜${sp.boatFees.offshore?` ／ 沖便 ${RANK_LABEL[recommendedRank(sp,'boat-offshore')]}ランク〜`:''}`;
    return `<li class="${i%2===0?'left':'right'}">
      <article class="spotCard glass-panel ${un?'':'locked'}">
        <div class="spotThumb"><img src="${A(sp.thumb)}" alt="" loading="lazy"><div class="spotShade"></div>${un?'':'<div class="lockShade"></div>'}
          <span class="spotNumBig" aria-hidden="true">${String(i+1).padStart(2,'0')}</span>
          <span class="spotDexBadge">図鑑登録 <b>${caught}/${sp.fish.length}種</b></span>
          <div class="spotHead">
            <p class="prefLine">${sp.pref} ・ ${sp.offshoreOnly?'海（遠洋船のみ）':KIND_LABEL[sp.kind]}</p>
            <h3 class="font-mincho">${sp.name}</h3>
          </div>
        </div>
        <div class="spotBody">
          <p class="spotTag">${sp.tagline}</p>
          <p class="dim fishNames">${caught===0?'まだ1種も登録されていない。何が釣れるかはお楽しみ。':
            [...names,...(caught<sp.fish.length?[`ほか${sp.fish.length-caught}種は未登録`]:[])].join('・')}</p>
          <p class="dim spotFee">${feeLine}</p>
          <p class="reco">推奨装備：${reco}</p>
          ${un?`<button class="btn btnBlock spotGo" onclick="prep(${i})" aria-label="${sp.pref}・${sp.name}への釣行を準備する">ここへ行く</button>`
              :`<p class="lockNote glass-chip">${unlockText(sp)}</p>`}
        </div>
      </article></li>`;
  }).join('')}
  </ol></div>`;
}
function workHelp(){
  S.money+=3000;S.history.unshift({label:'釣具屋で手伝う',amount:3000,at:Date.now()});save();
  renderSpots();renderHead();toast('釣具屋の手伝いで日当 ¥3,000 をもらった。');
}
function resumeSession(){show('fishing');updateHUD();updateCondUI();$('#msg').textContent='釣行に戻った。'+targetHint()}
/* ================= 準備 ================= */
function equippedFor(sp){
  return sp.kind==='stream'
    ?[gear(S.equip.flyrod),gear(S.equip.tackle),gear(S.equip.line)]
    :[gear(S.equip.rod),gear(S.equip.reel),gear(S.equip.tackle),gear(S.equip.line)];
}
function tackleMismatch(sp){
  const t=gear(S.equip.tackle),k=tackleKindOf(t);
  if(sp.kind==='stream'&&k!=='kebari')return `渓流は毛バリ専用区間。今の「${t.name}」は使えないので、毛バリに付け替えてから出発しよう。`;
  if(sp.kind!=='stream'&&k==='kebari')return `「${t.name}」は渓流専用の毛バリ。湖・海では使えないので、餌・ルアーに付け替えてから出発しよう。`;
  return null;
}
function itemArtHTML(g,cls){
  const bg=g.rank>=4?'radial-gradient(ellipse 90% 110% at 50% 30%,rgba(232,180,74,.34),rgba(10,34,58,.92) 72%)'
    :g.rank===3?'radial-gradient(ellipse 90% 110% at 50% 30%,rgba(87,164,200,.36),rgba(10,34,58,.92) 72%)'
    :'radial-gradient(ellipse 90% 110% at 50% 30%,rgba(64,120,160,.30),rgba(10,34,58,.92) 72%)';
  return `<div class="${cls||'itemArt'}" style="background:${bg}"><img src="${A(g.img)}" alt="${esc(g.fullName)}のイラスト" loading="lazy"></div>`;
}
function prep(i){
  curSpot=SPOTS[i];
  weather=['晴れ','晴れ','曇り','雨','霧'][Math.floor(Math.random()*5)];
  rollWind();
  Promise.all([loadTackle(),loadSpotBg(curSpot.id),loadFish(),loadCutin()]).then(()=>{if(curScreen==='prep')renderPrep()});
  show('prep');renderPrep();
}
function renderPrep(){
  const sp=curSpot,eq=equippedFor(sp),mis=tackleMismatch(sp);
  const boatName=sp.kind==='lake'?'ボート':'船';
  const opts=sp.offshoreOnly
    ?[{mode:'offshore',label:'船・沖／大物便',fee:sp.boatFees.offshore,feeLabel:'乗船料・遠洋の沖合便',casts:20,desc:'大間は遠洋の沖合便のみ。桟橋・近海便では釣れない。本マグロと、その主が待つ津軽海峡の沖へ。マグロ専用装備を推奨。',reco:5}]
    :sp.kind==='stream'
    ?[{mode:'stream',label:'桟橋',fee:0,feeLabel:'入場無料',casts:20,desc:'毛バリ専用区間。フライロッドと毛バリを装備して臨もう。',reco:recommendedRank(sp,'free')}]
    :[{mode:'pier',label:'桟橋',fee:0,feeLabel:'桟橋（無料）',casts:20,desc:'桟橋から手軽に。小物〜中物中心で、桟橋でしか釣れない魚もいる。',reco:recommendedRank(sp,'shore')},
      {mode:'half',label:'船・半日便',fee:sp.boatFees.half,feeLabel:`乗船料・${boatName}半日便`,casts:15,desc:`沖のポイントへ。大きな魚と、${boatName}でしか釣れない魚種が狙える。`,reco:recommendedRank(sp,'boat-half')},
      {mode:'full',label:'船・1日便',fee:sp.boatFees.full,feeLabel:`乗船料・${boatName}1日便`,casts:30,desc:'朝から夕方まで。投げ回数が多く、大物率も高い。',reco:recommendedRank(sp,'boat-full')},
      ...(sp.boatFees.offshore?[{mode:'offshore',label:'船・沖／大物便',fee:sp.boatFees.offshore,feeLabel:'乗船料・沖／大物便',casts:20,desc:'遠征便。幻級を本気で狙うならこれ。装備も相応に。',reco:recommendedRank(sp,'boat-offshore')}]:[])];
  const rodItem=sp.kind==='stream'?gear(S.equip.flyrod):gear(S.equip.rod);
  $('#prep').innerHTML=`
  <button class="btn glass-panel" style="padding:.5rem 1rem;font-size:.875rem;font-weight:700" onclick="show('spots')">← 釣り場一覧へ</button>
  <h2 class="font-mincho" style="margin:.75rem 0 0;font-size:1.875rem;font-weight:900">${sp.pref}・${sp.name}</h2>
  <p class="sub">${sp.tagline}</p>
  <div class="prepHero"><img src="${A(sp.bg)}" alt="">
    <div class="tag glass-panel"><span class="font-mincho" style="font-size:1.25rem;font-weight:900">${sp.name}</span>
    <span class="dim" style="margin-left:.5rem;font-size:.75rem;font-weight:700">${sp.pref}</span></div>
  </div>
  ${conditionsHTML(sp)}
  <div class="glass-panel panel" style="margin-top:.75rem;font-size:.875rem">
    <p style="margin:0">現在の装備：${eq.map((g,gi)=>`${gi===eq.length-1?'糸：':''}<b>${esc(gi>=eq.length-2?g.name:g.fullName)}</b>`).join(' ／ ')}</p>
    <div class="equipGrid">${eq.map(g=>`<figure class="equipFig">${itemArtHTML(g,'art')}<figcaption>${esc(g.fullName)}</figcaption></figure>`).join('')}</div>
    <div style="margin-top:.5rem;display:flex;flex-wrap:wrap;align-items:center;gap:.75rem">
      <button class="btn" style="background:var(--accent);color:#fff;padding:.5rem 1rem" onclick="openEquipPicker()">装備を変更する</button>
      <button onclick="show('shop')" style="font-weight:700;color:var(--gold);text-decoration:underline">釣具屋で装備を整える・修理する</button>
    </div>
    ${presetHTML('prep',sp.kind==='stream'?'stream':'lakeSea')}
    ${mis?`<div class="warnBox"><b>⚠ ${esc(mis)}</b><br>
      <button class="btn btnGold" style="margin-top:.5rem;padding:.5rem 1rem" onclick="openEquipPicker()">${sp.kind==='stream'?'毛バリに付け替える':'餌・ルアーに付け替える'}</button></div>`:''}
    ${(S.dur[rodItem.id]??100)<50?`<p style="margin:.5rem 0 0;font-weight:700;color:#e8b44a">⚠ 竿の耐久が減っている（${S.dur[rodItem.id]}/100）。性能が落ちるので釣具屋で修理しよう。</p>`:''}
    ${(S.dur[S.equip.line]??100)<50?`<p style="margin:.5rem 0 0;font-weight:700;color:#e8b44a">⚠ 糸が傷んでいる（耐久${S.dur[S.equip.line]}/100）。切れやすくなっているので釣具屋で巻き替え（修理）しよう。</p>`:''}
    <p class="dim" style="margin:.5rem 0 0">所持金 <b class="gold">${yen(S.money)}</b>${session?'（新しい釣行を始めると、現在の釣行は終了する）':''}</p>
    ${false?`<p style="margin:.5rem 0 0;font-weight:700;color:#e8b44a">今の竿は${RANK_LABEL[rodItem.rank]}ランク。推奨は${RANK_LABEL[recommendedRank(sp,sp.kind==='stream'?'free':'boat-full')]}ランク以上。大物相手では長く厳しい戦いになる。</p>`:''}
  </div>
  <div style="margin-top:1rem;display:flex;flex-direction:column;gap:.75rem">
  ${opts.map(o=>`<article class="modeCard glass-panel" style="margin-top:0;border-radius:1.5rem">
    <div style="display:flex;flex-wrap:wrap;align-items:baseline;gap:.5rem">
      <h3 class="font-mincho">${o.label}</h3>
      <span class="badge glass-chip" style="font-weight:700">${o.casts}投まで</span>
    </div>
    <p class="sub">${o.desc}</p>
    <p style="margin:.25rem 0 0;font-size:.875rem;font-weight:700;color:#bfe3f2">推奨装備：${RANK_LABEL[o.reco]}ランク以上${rodItem.rank<o.reco?`<span style="color:#e8b44a">（今の竿は${RANK_LABEL[rodItem.rank]}ランク。大物は長く厳しい戦いになる）</span>`:''}</p>
    ${sp.fish.some(f=>f.rarity>=5)?'<p style="margin:.25rem 0 0;font-size:.875rem;font-weight:700;color:#e8b44a">主クラス（ボス）は別格。推奨より上のランクの装備と、暴れたら緩める冷静さがないとまず獲れない。</p>':''}
    <dl>
      <div><dt>${o.feeLabel}</dt><dd>${o.fee===0?'¥0':yen(o.fee)}</dd></div>
      <div class="total"><dt style="color:var(--text);font-weight:700">合計</dt><dd class="gold">${yen(o.fee)}</dd></div>
      <div style="font-size:.75rem"><dt>支払い後の残高</dt><dd class="dim">${yen(S.money-o.fee)}</dd></div>
    </dl>
    <button class="btn btnBlock" style="margin-top:.75rem;background:${S.money<o.fee||mis?'#3d5a6b':'var(--accent)'};color:${S.money<o.fee||mis?'var(--dim)':'#fff'};font-size:1.125rem;padding:.875rem;opacity:1"
      aria-label="${mis?`${sp.name}へは出発できない。${esc(mis)}`:`${sp.name}へ${o.label}で出発する、${o.fee===0?'無料':'合計'+yen(o.fee)}`}"
      ${S.money<o.fee||mis?'disabled':''} onclick="depart('${o.mode}',${o.fee},${o.casts},'${o.label}')">
      ${mis?(sp.kind==='stream'?'毛バリに付け替えてから出発':'餌・ルアーに付け替えてから出発'):S.money<o.fee?`お金が足りない（あと ${yen(o.fee-S.money)}）`:o.fee===0?'無料で出発する':`${yen(o.fee)} 払って出発する`}</button>
    ${S.money<o.fee&&o.fee>0?'<p class="sub" style="text-align:center;font-size:.75rem">桟橋は無料。魚を売って船代を稼ごう。</p>':''}
  </article>`).join('')}</div>`;
}
function autoSwapTackle(){
  const want=curSpot.kind==='stream'?'kebari':'bait';
  const cand=GEAR.filter(g=>g.cat==='tackle'&&S.owned.includes(g.id)&&(want==='kebari'?tackleKindOf(g)==='kebari':tackleKindOf(g)!=='kebari'))
    .sort((a,b)=>b.lure-a.lure)[0];
  if(cand){S.equip.tackle=cand.id;save();renderPrep();toast(cand.fullName+'に付け替えた')}
}
function depart(m,cost,n,label){
  if(S.money<cost)return toast('お金が足りない');
  S.money-=cost;mode=m;casts=n;session={spot:curSpot,label};
  if(m==='offshore')wind.speed=Math.min(9,wind.speed+1);
  if(m==='half'||m==='full'||m==='offshore'){S.achFlags=S.achFlags||{};S.achFlags.boat=1}
  if(cost)S.history.unshift({label:curSpot.name+' '+label,amount:-cost,at:Date.now()});
  save();show('fishing');init3D();suppressCondRoll=true;setPhase('idle');updateAmbient();
  rollCastTarget();updateCondUI();
  $('#fishTitle').textContent=curSpot.name+'・'+gameClockLabel()+'・'+timeBand()+'・'+weather;
  $('#msg').textContent=targetHint();updateHUD();
  toast(cost?'乗船料'+yen(cost)+'を支払った':'入場無料で釣行開始');
}
function updateHUD(){$('#casts').textContent='残り'+casts+'投';renderHead();updateCondUI()}
function setPhase(p){
  const prevPhase=phase;
  if(p==='idle'&&prevPhase&&prevPhase!=='idle'&&prevPhase!=='gauge'&&curSpot&&!suppressCondRoll){
    rollCastTarget();maybeShiftWind();
  }
  suppressCondRoll=false;
  phase=p;const b=$('#actionBtn');
  const isLure=tackleKindOf(gear(S.equip.tackle))==='lure';
  b.textContent={idle:casts>0?(curSpot&&curSpot.kind==='stream'?'毛バリを打つ':'投げる'):'投げ回数終了',gauge:'ここで投げる！',
    wait:curSpot&&curSpot.kind==='stream'?'ドリフト中…ライズを待て':isLure?'長押しで巻く（左右ドラッグで速さ）':'アタリを待て…',
    bite:'今だ！アワセろ！',fight:'押して巻く',circle:'取り込む！',caught:'釣り上げた！'}[p]||p;
  const tb=$('#twitchBtn');
  if(tb){const showT=p==='wait'&&!(curSpot&&curSpot.kind==='stream');
    tb.style.display=showT?'block':'none';
    if(showT)tb.textContent=isLure?'竿をしゃくる':'竿先で誘う'}
  const sw=$('#speedWrap');if(sw)sw.style.display=(p==='wait'&&isLure)?'block':'none';
  $('#gaugeWrap').style.display=p==='gauge'?'block':'none';
  $('#fightHud').style.display=p==='fight'?'block':'none';
  $('#circle').style.display=p==='circle'?'block':'none';
  $('#msg').style.display=(p==='gauge'||p==='fight'||p==='circle')?'none':'block';
  const banner=$('#dirBanner');if(banner&&p!=='fight')banner.style.display='none';
  if(p==='fight')updateDragUI();
  bgmHeatTarget={bite:.75,fight:.55,circle:.85,caught:.3,wait:.18,gauge:.25}[p]??.08;
  /* ファイト中はBGMを少し下げて、ドラグ・竿・リールの音が埋もれないようにする */
  bgmDuck=(p==='fight'||p==='circle')?.5:1;
  if(AC&&bgmGain)bgmGain.gain.setTargetAtTime((S.sound!==false?1:0)*(S.volBgm??.5)*.34*bgmDuck,AC.currentTime,.25);
  if(p!=='fight')lineTone(0,false);
  updateCondUI();
}
let gaugeTimer=null;
function action(){
  if(phase==='idle'){
    if(casts<=0){toast('釣行終了。釣り場へ戻ろう');session=null;show('spots');return}
    casts--;if(S.buff&&S.buff.casts>0){S.buff.casts--;if(S.buff.casts<=0)S.buff=null;save()}
    updateHUD();gauge=0;gaugeDir=1;setPhase('gauge');
    gaugeTimer=setInterval(()=>{gauge+=gaugeDir*2.2;if(gauge>100||gauge<0)gaugeDir*=-1;$('#gaugeFill').style.left=gauge+'%'},30);
  }
  else if(phase==='gauge'){clearInterval(gaugeTimer);castDone()}
  else if(phase==='wait'){
    /* 合わせはタイミングが命：前アタリで合わせると早合わせで逃げられる（ルアーは巻き操作なので対象外） */
    const b=biteState;
    if(b&&!b.isLure&&b.pre)earlyHookset();
    else if(b&&!b.isLure)$('#msg').textContent='まだだ…前アタリを待て';
  }
  else if(phase==='bite')startFight();
  else if(phase==='circle')circleTap();
}

/* ================= 釣り演出 ================= */
const fxLow=()=>S.quality==='low';
function fxEl(cls,html,ms){
  const layer=$('#fxLayer');if(!layer)return null;
  const el=document.createElement('div');el.className=cls;if(html)el.innerHTML=html;
  layer.appendChild(el);setTimeout(()=>el.remove(),ms||900);return el;
}
function splashBurst(n,gold){
  const layer=$('#fxLayer');if(!layer)return;
  const count=fxLow()?Math.ceil(n/3):n;
  for(let i=0;i<count;i++){
    const d=document.createElement('i');d.className='fxDrop';
    const ang=Math.random()*Math.PI,sp=70+Math.random()*190;
    d.style.left=(38+Math.random()*24)+'%';d.style.top=(56+Math.random()*10)+'%';
    d.style.setProperty('--dx',(Math.cos(ang)*sp*(Math.random()<.5?-1:1))+'px');
    d.style.setProperty('--dy',(-Math.sin(ang)*sp*.85+90)+'px');
    if(gold)d.style.background='linear-gradient(180deg,#fff6d8,#e8b44a)';
    d.style.animationDelay=(Math.random()*.12)+'s';
    layer.appendChild(d);setTimeout(()=>d.remove(),1000);
  }
  fxEl('fxRing','',850);
}
function stagePunch(shake){
  const host=$('#glHost');
  if(host){host.classList.remove('punch');void host.offsetWidth;host.classList.add('punch')}
  if(shake){const st=document.querySelector('.stage');
    if(st){st.classList.remove('shakeFx');void st.offsetWidth;st.classList.add('shakeFx')}}
}
function noiseBurst(dur=.35,vol=.5,freq=900){
  if(!AC||S.sound===false)return;
  const len=Math.floor(AC.sampleRate*dur),buf=AC.createBuffer(1,len,AC.sampleRate),d=buf.getChannelData(0);
  for(let i=0;i<len;i++)d[i]=(Math.random()*2-1)*(1-i/len);
  const src=AC.createBufferSource();src.buffer=buf;
  const f=AC.createBiquadFilter();f.type='bandpass';f.frequency.value=freq;f.Q.value=.7;
  const gn=AC.createGain();gn.gain.setValueAtTime(vol,AC.currentTime);
  gn.gain.exponentialRampToValueAtTime(.001,AC.currentTime+dur);
  src.connect(f);f.connect(gn);gn.connect(sfxGain);src.start();
}
function hitSound(big){
  noiseBurst(big?.55:.35,big?.8:.5,big?650:900);
  sfx(big?180:240,.28,'triangle',.55);
  setTimeout(()=>sfx(big?880:760,.22,'square',.28),60);
  if(big)setTimeout(()=>{sfx(1174,.3,'square',.3);noiseBurst(.4,.5,1400)},150);
}
function hitFx(big){
  fxEl('fxFlash'+(big?' gold':''),'',500);
  stagePunch(true);splashBurst(big?46:26,big);hitSound(big);
}
const FISH_SIL='<svg class="sil" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M2.6 12c3.6-4.7 8.2-7.2 12.7-7.2 2.9 0 5.1.8 5.7 1.2-.7 1.9-.7 10.1 0 12-.6.4-2.8 1.2-5.7 1.2C10.8 19.2 6.2 16.7 2.6 12Z M15.8 5.3c1.2-1.7 3-2.7 5.1-2.9-.2 2.1-1 4-2.5 5.4Z"/></svg>';
/* 大物判定：サイズ比だけだとワカサギ13cmでも「大物」になるので、絶対サイズとレア度も条件にする。
   ★4以上、または50cm以上かつその魚の最大サイズの85%以上。主クラスは別扱い */
function isBigCatch(f,size){return !!f&&!f.boss&&(f.rarity>=4||(size>=50&&size>=f.max*.85))}
function cutIn(kind){
  /* 正体は明かさない。主クラスは共通のマグロ絵（主の象徴）で魚種は特定されない。
     大物は従来の魚影シルエット。マグロ絵が未読込ならシルエットにフォールバック */
  const boss=kind==='boss';
  const maguro=boss&&window.ASSETS&&window.ASSETS['assets/boss-cutin-maguro.webp'];
  const art=maguro
    ?`<img class="cutinImg" src="${A('assets/boss-cutin-maguro.webp')}" alt="" aria-hidden="true">`
    :`<span style="color:${boss?'#ffd97a':'#bfe6ff'}">${FISH_SIL}</span>`;
  noiseBurst(boss?.5:.4,boss?.7:.5,boss?520:760);
  sfx(boss?196:262,.32,'triangle',.5);
  setTimeout(()=>sfx(boss?784:659,.26,'square',.26),70);
  fxEl('cutin'+(boss?' boss':''),
    `${art}<span class="ct font-mincho">${boss?'主クラス！':'大物！'}<span class="cs">${boss?'桁違いの引きだ':'重い手応えだ'}</span></span>`,
    boss?1500:1300);
  if(S.vibe&&navigator.vibrate)navigator.vibrate(boss?[90,50,90,50,220]:[80,40,140]);
}
/* かかった瞬間の「HIT!!」カットイン。待ち→ファイトの切り替えをはっきり見せる。
   大物・主の時は短めに出して、続けて大物／主カットインへつなぐ */
function hitCutIn(big,boss,hookGrade){
  const sub=hookGrade==='perfect'?'完璧な合わせ！':hookGrade==='late'?'遅い合わせ…':'かかった！';
  fxEl('hitCutin'+(big?' big short':''),
    `<span class="hitText">HIT!!</span><span class="hitSub">${sub}</span>`,
    big?700:950);
  if(S.vibe&&navigator.vibrate)navigator.vibrate(big?[80,40,130]:[60,30,90]);
}
function fanfare(rare,boss){
  const base=boss?523:rare?587:659;
  [1,1.25,1.5,2].forEach((m,i)=>setTimeout(()=>sfx(base*m,.42,'triangle',.42),i*110));
  if(rare||boss)[2.5,3,4].forEach((m,i)=>setTimeout(()=>sfx(base*m,.55,'triangle',.34),440+i*130));
  noiseBurst(.5,.35,1800);
}
function confettiFx(n){
  if(fxLow())return;
  const colors=['#ff5f6d','#ffc371','#f9f871','#47e5bc','#4facfe','#c471f5','#ff8fab'];
  for(let i=0;i<n;i++){
    const c=document.createElement('div');c.className='confettiPiece';
    const sz=6+Math.random()*8;
    c.style.cssText=`left:${Math.random()*100}vw;width:${sz}px;height:${sz*(0.4+Math.random()*0.9)}px;background:${colors[i%colors.length]};animation-duration:${1.6+Math.random()*1.6}s;animation-delay:${Math.random()*0.4}s`;
    document.body.appendChild(c);setTimeout(()=>c.remove(),3800);
  }
}
/* テンションで唸る糸の音 */
let lineOsc=null,lineGain=null;
function lineTone(tensionRatio,active){
  if(!AC||S.sound===false){active=false}
  if(active&&!lineOsc){
    /* 糸の唸りは控えめに。鋭い持続音（フォーン）にならないよう三角波・低め・小さく */
    lineOsc=AC.createOscillator();lineOsc.type='triangle';
    const f=AC.createBiquadFilter();f.type='lowpass';f.frequency.value=900;f.Q.value=.7;
    lineGain=AC.createGain();lineGain.gain.value=0;
    lineOsc.connect(f);f.connect(lineGain);lineGain.connect(sfxGain);lineOsc.start();
    lineOsc._f=f;
  }
  if(lineOsc){
    const t=AC.currentTime,r=Math.max(0,Math.min(1,tensionRatio));
    lineOsc.frequency.setTargetAtTime(220+r*420,t,.08);
    lineOsc._f.frequency.setTargetAtTime(600+r*700,t,.08);
    lineGain.gain.setTargetAtTime(active?Math.max(0,r-.35)*.07:0,t,.1);
  }
}
/* ドラグのジジジ音と竿のきしみ音（テンション連動） */
let dragNoiseBuf=null;
function clickNoiseBuf(){
  if(!dragNoiseBuf){
    const len=Math.floor(AC.sampleRate*.05);
    dragNoiseBuf=AC.createBuffer(1,len,AC.sampleRate);
    const d=dragNoiseBuf.getChannelData(0);
    for(let i=0;i<len;i++)d[i]=(Math.random()*2-1)*(1-i/len);
  }
  return dragNoiseBuf;
}
function dragClick(ratio,offset){
  if(!AC||S.sound===false)return;
  clickNoiseBuf();
  const t0=AC.currentTime+(offset||0);
  const src=AC.createBufferSource();src.buffer=dragNoiseBuf;
  const f=AC.createBiquadFilter();f.type='bandpass';f.frequency.value=2300+ratio*1800;f.Q.value=.8;
  const gn=AC.createGain();
  gn.gain.setValueAtTime(.34+ratio*.46,t0);
  gn.gain.exponentialRampToValueAtTime(.001,t0+.05);
  src.connect(f);f.connect(gn);gn.connect(sfxGain);src.start(t0);
}
/* 竿のきしみ：持続する電子音にせず、短いノイズの粒を不規則に重ねた
   「ギシッ／ミシッ」という軋みにする。低い共振＋速い減衰で、ピッチは揺らさない */
let creakNoiseBuf=null;
function rodCreak(ratio,dest,scale){
  if(!AC||S.sound===false)return;
  if(!creakNoiseBuf){
    const len=Math.floor(AC.sampleRate*.25);
    creakNoiseBuf=AC.createBuffer(1,len,AC.sampleRate);
    const d=creakNoiseBuf.getChannelData(0);
    let last=0;
    for(let i=0;i<len;i++){const w=Math.random()*2-1;last=(last+.35*w)/1.35;d[i]=last*2.2} /* 低域寄りのノイズ */
  }
  const t0=AC.currentTime;
  const grains=2+Math.floor(Math.random()*3); /* 2〜4粒 */
  let at=0;
  for(let i=0;i<grains;i++){
    const dur=.02+Math.random()*.04; /* 1粒20〜60msで短く切る */
    const src=AC.createBufferSource();src.buffer=creakNoiseBuf;
    src.playbackRate.value=.7+Math.random()*.5;
    const lp=AC.createBiquadFilter();lp.type='lowpass';
    lp.frequency.value=1500+ratio*900+Math.random()*400;lp.Q.value=.7;
    const bp=AC.createBiquadFilter();bp.type='bandpass';
    bp.frequency.value=420+Math.random()*320+ratio*260;bp.Q.value=.75; /* 低すぎるとスマホで聞こえないので中低域の共振に、帯域も広く */
    const gn=AC.createGain();
    const peak=(.34+ratio*.5)*(.65+Math.random()*.6)*(scale||1);
    gn.gain.setValueAtTime(0,t0+at);
    gn.gain.linearRampToValueAtTime(peak,t0+at+.004);
    gn.gain.exponentialRampToValueAtTime(.001,t0+at+dur);
    src.connect(lp);lp.connect(bp);bp.connect(gn);gn.connect(dest||sfxGain);
    src.start(t0+at,Math.random()*.15);src.stop(t0+at+dur+.02);
    at+=dur*(.35+Math.random()*.65); /* 粒の間隔を不規則にして軋みらしく（全体0.2秒以内） */
  }
  /* 竿の胴が鳴る低い一撃（短く減衰、ピッチはほぼ固定） */
  const o=AC.createOscillator();o.type='sine';
  const f0=80+Math.random()*24+ratio*18;
  o.frequency.setValueAtTime(f0,t0);
  o.frequency.exponentialRampToValueAtTime(f0*.85,t0+.09);
  const og=AC.createGain();
  og.gain.setValueAtTime((.05+ratio*.08)*(scale||1),t0);
  og.gain.exponentialRampToValueAtTime(.001,t0+.09);
  o.connect(og);og.connect(dest||sfxGain);o.start(t0);o.stop(t0+.11);
}
/* リールの巻き音：ハンドルを回すギアのカリカリ。巻いている間ずっと鳴る。
   ドラグ（高く鋭いジジジ）より低めの帯域で区別する */
function reelClick(intensity,offset){
  if(!AC||S.sound===false)return;
  clickNoiseBuf(); /* クリック用ノイズバッファをドラグと共用 */
  const t0=AC.currentTime+(offset||0);
  const src=AC.createBufferSource();src.buffer=dragNoiseBuf;
  src.playbackRate.value=.75+Math.random()*.2;
  const f=AC.createBiquadFilter();f.type='bandpass';
  f.frequency.value=1150+intensity*650;f.Q.value=1;
  const gn=AC.createGain();
  gn.gain.setValueAtTime(.2+intensity*.22,t0);
  gn.gain.exponentialRampToValueAtTime(.001,t0+.04);
  src.connect(f);f.connect(gn);gn.connect(sfxGain);src.start(t0);
}
/* ルアー巻き取り中（100ms tick）用：速さに比例した巻き音を次の100ms分鳴らす */
let reelAcc=0;
function reelRetrieveSound(speed){
  if(!AC||S.sound===false)return;
  const rate=7+speed*9; /* クリック/秒 */
  reelAcc+=rate*.1;
  let n=0;
  while(reelAcc>=1&&n<4){reelAcc-=1;reelClick(Math.min(1,speed*.55),n*.07+Math.random()*.02);n++}
  if(reelAcc>2)reelAcc=2;
}
/* ファイトの50ms tickから呼ぶ。魚が走って糸が出る時ほどドラグが速く鳴り、
   竿のしなり（テンション）が大きいほどきしみが頻繁・大きくなる */
function fightSounds(f,limit,struggling){
  if(!AC||S.sound===false)return;
  const ratio=Math.max(0,Math.min(1,f.tension/limit));
  const running=struggling||f.dir!==0;
  /* ドラグ：魚が走る／暴れる時に糸が滑り出してジジジ。ドラグが弱いほど滑りやすい */
  if(ratio>.16&&(running||f.holding)){
    const slip=1.25-(f.drag||3)*.09; /* drag1で1.16倍、drag5で0.8倍 */
    const rate=(13+ratio*40)*slip; /* クリック/秒 */
    f._dragAcc=(f._dragAcc||0)+rate*.05;
    let n=0;
    while(f._dragAcc>=1&&n<4){
      f._dragAcc-=1;
      dragClick(ratio,n*.024+Math.random()*.008);
      n++;
    }
    if(f._dragAcc>2)f._dragAcc=2;
  }else{
    f._dragAcc=0;
  }
  /* 竿のきしみ：しなりが大きい時に時々ギシッ */
  const now=Date.now();
  if(ratio>.26&&(running||f.holding)&&now>=(f._nextCreakAt||0)){
    rodCreak(ratio);
    f._nextCreakAt=now+(950-ratio*500)*(.55+Math.random()*.8);
  }
  /* リール巻き音：押して巻いている間ずっとカリカリ鳴る（負荷が大きいほど速く・大きく） */
  if(f.holding){
    const rate=15+ratio*13;
    f._reelAcc=(f._reelAcc||0)+rate*.05;
    let n=0;
    while(f._reelAcc>=1&&n<3){f._reelAcc-=1;reelClick(ratio,n*.03+Math.random()*.01);n++}
    if(f._reelAcc>2)f._reelAcc=2;
  }else f._reelAcc=0;
}
/* キャストの風切り音「シュッ」：ノイズを帯域フィルターで掃引して風を切る音に */
function castWhoosh(crit){
  if(!AC||S.sound===false)return;
  const dur=crit?.62:.48,t0=AC.currentTime;
  const len=Math.floor(AC.sampleRate*dur),buf=AC.createBuffer(1,len,AC.sampleRate),d=buf.getChannelData(0);
  let last=0;
  for(let i=0;i<len;i++){const w=Math.random()*2-1;last=(last+.45*w)/1.45;d[i]=last*2.4}
  const src=AC.createBufferSource();src.buffer=buf;
  const bp=AC.createBiquadFilter();bp.type='bandpass';bp.Q.value=1.4;
  bp.frequency.setValueAtTime(420,t0);
  bp.frequency.exponentialRampToValueAtTime(crit?2900:2300,t0+dur*.38);
  bp.frequency.exponentialRampToValueAtTime(650,t0+dur);
  const gn=AC.createGain();
  gn.gain.setValueAtTime(0,t0);
  gn.gain.linearRampToValueAtTime(crit?.5:.38,t0+dur*.3);
  gn.gain.exponentialRampToValueAtTime(.001,t0+dur);
  src.connect(bp);bp.connect(gn);gn.connect(sfxGain);src.start(t0);
}
let biteState=null;
function earlyHookset(){
  S.achStats=S.achStats||{};S.achStats.escapes=(S.achStats.escapes||0)+1;save();
  biteState=null;
  splashBurst(14,false);noiseBurst(.35,.4,600);
  toast('早合わせ！前アタリで合わせて魚が逃げた…本アタリまで待て');
  $('#msg').textContent='早合わせ…魚が逃げた';
  if(S.vibe&&navigator.vibrate)navigator.vibrate([160,70,160]);
  setPhase('idle');
}
function castDone(){
  const crit=gauge>88;
  /* 風を読むキャスト：着水位置は狙い＋風ドリフト。狙い目との誤差で精度が決まり、
     ピンポイントはレア率とアタリの速さに、外れはその逆に効く */
  const landingX=Math.max(-1.15,Math.min(1.15,aimX+windDrift()));
  const landErr=Math.abs(landingX-castTarget.x);
  const accuracy=landErr<=.2?'pinpoint':landErr<=.45?'good':'off';
  const accText=accuracy==='pinpoint'?`ピンポイント！${castTarget.label}に直撃`
    :accuracy==='good'?`${castTarget.label}の近くに落ちた`
    :wind.speed>=3?`風に流されて${castTarget.label}を外した…`:`${castTarget.label}を外した…`;
  toast((crit?'クリティカル！遠くへ飛んだ。':'キャスト！')+accText);
  castWhoosh(crit);setPhase('wait');
  const kind=tackleKindOf(gear(S.equip.tackle));
  const isLureCast=kind==='lure'&&curSpot.kind!=='stream';
  /* ルアーは実力寄り：投げた時点で狙いの魚が決まり、魚ごとに好みの巻き速度がある
     （繊細な魚はスロー、豪快な魚・力の強い魚は速巻き好み）。左右ドラッグで無段階に速さを
     変えられ、好みに合う速さで巻くほど食いやすく、速すぎると追ってきた魚影に見切られて
     反転される。遅すぎても反応は薄い。しゃくりは魚影が詰めた時（前アタリ時）に合わせると
     一番効く。標準の速さでただ巻くだけでもそこそこ釣れる（全体で約半分）。
     餌・毛バリは従来通り。 */
  const lureTarget=isLureCast?pickFish(crit,accuracy):null;
  const lurePref=lureTarget?Math.max(.35,Math.min(1.75,({'繊細':.6,'標準':1,'豪快':1.4}[lureTarget.bite]??1)+(lureTarget.power-4)*.03+(lureTarget.boss?.15:0))):1;
  biteState={crit,isLure:isLureCast,isFly:curSpot.kind==='stream',prog:0,pre:0,retrieving:false,drift:0,preStyle:null,castAt:performance.now(),
    target:lureTarget,pref:lurePref,speed:1,speedDrag:null,follow:false,turned:false,turnAt:0,preT:0,boost:1,boostUntil:0,
    twitchSeq:0,twitchCount:0,twitchAt:0,msgHoldUntil:0,biteAtMs:0,
    landingX,aimAtCast:aimX,accuracy,accMul:accuracy==='pinpoint'?1.25:accuracy==='good'?1:.75};
  $('#msg').textContent=biteState.isFly?'毛バリが流れている…':biteState.isLure?'長押しで巻く。左右ドラッグで速さを変えられる':'ウキが流れていく…';
  if(biteState.isLure)updateSpeedUI();
  const iv=setInterval(()=>{
    if(phase!=='wait'||!biteState){clearInterval(iv);return}
    const b=biteState;
    if(b.isLure){
      if(!b.retrieving){$('#msg').textContent='止めている間はアタリが進まない。長押しで巻く（左右ドラッグで速さ）';return}
      reelRetrieveSound(b.speed);
      const nowMs=performance.now(),d=b.speed-b.pref;
      const close=Math.exp(-Math.pow(d/.48,2)); /* 好みの速さに近いほど1 */
      b.prog+=.012*b.speed;
      if(b.prog>.22&&close>.32)b.follow=true;
      if(b.follow&&close>.68)b.preT++;else if(close<.4)b.preT=Math.max(0,b.preT-2);
      const preNow=b.preT>6;
      if(preNow&&!b.pre){b.pre=1;sfx(900,.08,'sine',.12)}
      if(!preNow&&close<.45)b.pre=0;
      /* 食う判定：好みの速さに合うほど、しゃくりのタイミングが合うほど上がる */
      const boost=nowMs<b.boostUntil?b.boost:1;
      const hazard=.0105*Math.pow(b.speed,.7)*close*(b.crit?1.25:1)*(1+((gear(S.equip.tackle).lure||3)-3)*.07)*boost*b.accMul*activityInfo().biteMul*(buffKind()==='bite'?1.25:1);
      if(Math.random()<hazard){clearInterval(iv);hooked=b.target;b.biteAtMs=performance.now();setPhase('bite');
        $('#msg').textContent='ガツン！手応え！';
        hitFx(!!(hooked&&(hooked.boss||hooked.rarity>=4)));if(S.vibe&&navigator.vibrate)navigator.vibrate([80,40,120]);
        setTimeout(()=>{if(phase==='bite'){toast('逃げられた…');biteState=null;setPhase('idle')}},1500);return}
      /* 追ってきたのに速すぎると見切って反転する */
      if(b.follow&&d>.55&&Math.random()<.010+(d-.55)*.03){
        clearInterval(iv);b.turned=true;b.turnAt=b.prog;
        toast('速すぎた！魚影に見切られて反転した。投げ直し');sfx(320,.18,'sine',.1);setPhase('idle');return}
      if(b.prog>1.4){clearInterval(iv);toast(b.follow?'見切られた。投げ直し':'反応なし。巻き切った。投げ直し');setPhase('idle');return}
      if(nowMs>b.msgHoldUntil)$('#msg').textContent=
        preNow?'コツコツ…前アタリだ。その速さを保って、しゃくってもいい':
        b.follow&&d>.35?'速すぎる？魚影が離れていく…少し緩めよう':
        b.follow&&d<-.35?'遅すぎる？魚影の反応が薄い…少し速くしよう':
        b.follow&&close>.68?'魚影が詰めてくる…その速さだ':
        b.follow?'魚影がルアーを追っている…':
        b.prog>.35&&close<.3?'反応が薄い。巻く速さを変えてみよう':'巻いて誘っている…';
      return;
    }
    else if(b.isFly){b.drift+=.008;b.prog+=.006*b.accMul*activityInfo().biteMul;$('#msg').textContent='毛バリが自然に流れている…';
      if(b.drift>1){clearInterval(iv);toast('流し切った。投げ直し');setPhase('idle');return}}
    else{b.drift+=.005;b.prog+=.007*b.accMul*activityInfo().biteMul;if(performance.now()>b.msgHoldUntil)$('#msg').textContent='ウキが少しずつ流れていく…'}
    if(b.prog>.45&&b.pre===0&&!b.isLure){b.pre=1;b.preStyle=['chon','mozo','yoko'][Math.floor(Math.random()*3)];
      $('#msg').textContent=b.isLure?'コツコツ…前アタリだ。巻き続けろ。':{chon:'チョンチョン…前アタリだ。まだ合わせるな。',mozo:'モゾモゾ沈む…前アタリ。魚が餌を咥え直している。',yoko:'ウキが横に走る…前アタリ。魚が餌を引いている。'}[b.preStyle];
      sfx(900,.08,'sine',.12)}
    if(!b.isLure&&b.prog>=1){clearInterval(iv);hooked=pickFish(b.crit,b.accuracy);b.biteAtMs=performance.now();setPhase('bite');
      $('#msg').textContent=b.isFly?'ライズ！毛バリが消えた！':b.isLure?'ガツン！手応え！':'ウキが沈んだ！本アタリ！';
      hitFx(!!(hooked&&(hooked.boss||hooked.rarity>=4)));if(S.vibe&&navigator.vibrate)navigator.vibrate([80,40,120]);
      setTimeout(()=>{if(phase==='bite'){toast('逃げられた…');biteState=null;setPhase('idle')}},1500)}
  },100);
}
/* ルアーの巻き速度：長押ししながら左右ドラッグで無段階に変わる（右＝速巻き、左＝遅巻き）。
   離して押し直しても速さは保持される。キーボードは←→でも調整できる。 */
function speedLabel(v){return v<.55?'超スロー':v<.8?'スロー':v<1.2?'標準':v<1.5?'速巻き':'超速巻き'}
function updateSpeedUI(){
  const b=biteState;if(!b||!b.isLure)return;
  const lab=$('#speedLab'),mark=$('#speedMark');
  if(lab)lab.textContent='巻き速度 '+speedLabel(b.speed);
  if(mark)mark.style.left=((b.speed-.3)/1.6*100)+'%';
  if(phase==='wait')$('#actionBtn').textContent=b.retrieving?'巻いている… '+speedLabel(b.speed)+'（左右ドラッグで速さ）':'長押しで巻く（左右ドラッグで速さ）';
}
document.addEventListener('pointerdown',e=>{
  if(phase==='wait'&&biteState&&biteState.isLure&&e.target.id==='actionBtn'){
    biteState.retrieving=true;
    biteState.speedDrag={id:e.pointerId,x:e.clientX,base:biteState.speed};
    updateSpeedUI();
  }
});
document.addEventListener('pointermove',e=>{
  const b=biteState;
  if(!b||!b.isLure||!b.speedDrag||e.pointerId!==b.speedDrag.id)return;
  b.speed=Math.max(.3,Math.min(1.9,b.speedDrag.base+(e.clientX-b.speedDrag.x)/110));
  updateSpeedUI();
});
document.addEventListener('pointerup',()=>{if(biteState){biteState.retrieving=false;biteState.speedDrag=null;if(biteState.isLure)updateSpeedUI()}});
document.addEventListener('pointercancel',()=>{if(biteState){biteState.retrieving=false;biteState.speedDrag=null}});
document.addEventListener('keydown',e=>{
  if(curScreen!=='fishing'||phase!=='wait'||!biteState||!biteState.isLure)return;
  if(e.key==='ArrowRight'){biteState.speed=Math.min(1.9,biteState.speed+.1);updateSpeedUI()}
  else if(e.key==='ArrowLeft'){biteState.speed=Math.max(.3,biteState.speed-.1);updateSpeedUI()}
});
/* 竿のアクション：ルアーはしゃくってダート、餌は竿先ちょんで誘う。
   左下の専用ボタン（長押し巻き・画面タップと競合しない）。連打防止にクールダウン付き。 */
function rodTwitch(){
  const b=biteState;
  if(phase!=='wait'||!b||b.isFly)return;
  const now=performance.now();
  if(now-b.twitchAt<650)return;
  b.twitchAt=now;b.twitchSeq++;b.twitchCount++;
  b.msgHoldUntil=now+1100;
  sfx(b.isLure?520:700,.09,'triangle',.1);
  if(S.vibe&&navigator.vibrate)navigator.vibrate(18);
  fxEl('fxRing','',850);
  if(b.isLure){
    b.prog=Math.min(1.35,b.prog+.01);
    /* しゃくりはタイミングが命：前アタリ（魚影が詰めた時）に合わせると一番効き、
       追っている最中は中くらい、反応がない時の連打はほとんど効かない（連打で減衰） */
    const preNow=b.preT>6;
    const base=preNow?2.2:b.follow?1.55:1.15;
    b.boost=1+(base-1)*Math.pow(.8,b.twitchCount-1);
    b.boostUntil=now+900;
    if(preNow){$('#msg').textContent='チョンチョン！魚影がルアーに詰め寄る…食え！';sfx(880,.12,'sine',.14)}
    else $('#msg').textContent=b.follow?'チョンチョン！ルアーがダートした。魚影が寄る…':'チョンチョン！ルアーがダートした';
  }else{
    /* 竿先ちょんで餌を動かして誘う。アタリが少し近づく（前アタリ後は控えめ） */
    b.prog=Math.min(.99,b.prog+(b.pre?.03:.045));
    b.drift+=.01;
    $('#msg').textContent=b.pre?'竿先ちょん…魚が餌に寄ってきた':'竿先ちょん。ウキが揺れて、餌が誘う…';
  }
}
function pickFish(crit,accuracy){
  const onBoat=mode!=='pier'&&mode!=='stream';
  const pool=FISH.filter(f=>f.spot===curSpot.id&&(f.where==='both'||f.where===(onBoat?'boat':'pier')));
  const lureBoost=1+(gear(S.equip.tackle).lure-3)*0.04;
  const w=pool.map(f=>{
    let x=f.weight;
    if(mode==='full'&&f.rarity>=3)x*=1.19;
    if(mode==='offshore'&&f.rarity>=3)x*=1.63;
    if(crit&&f.rarity>=3)x*=1.8;
    if(f.rarity>=3)x*=lureBoost;
    if(f.rarity>=3)x*=activityInfo().rareMul*(accuracy==='pinpoint'?1.6:accuracy==='off'?.65:1);
    if(f.boss)x*=.5; /* 主クラスはレア感のため出現率を半分に（2026-12-28） */
    if(f.rarity>=3&&buffKind()==='rare')x*=1.3; /* 料理バフ：レア率 */
    return x;
  });
  let r=Math.random()*w.reduce((a,b)=>a+b,0);
  for(let i=0;i<pool.length;i++){r-=w[i];if(r<=0)return pool[i]}
  return pool[0];
}
/* --- 難易度：スペース版オリジナル（App.tsx fishDifficulty / BOSS_FIGHT）移植 --- */
const BOSS_FIGHT={
  'mashu-itou':{struggleDuration:1.65,struggleInterval:.62,progress:.68,tension:1.4,releaseLoss:1.8,slack:.8,zone:.8,needle:1.14,missEscape:.1,missReset:60},
  'tokyo-kihada':{struggleDuration:1.65,struggleInterval:.62,progress:.68,tension:1.4,releaseLoss:1.8,slack:.8,zone:.8,needle:1.14,missEscape:.1,missReset:60},
  'towada-nushi':{struggleDuration:1.65,struggleInterval:.62,progress:.68,tension:1.4,releaseLoss:1.8,slack:.8,zone:.8,needle:1.14,missEscape:.1,missReset:60},
  'ashino-golden':{struggleDuration:1.65,struggleInterval:.62,progress:.68,tension:1.4,releaseLoss:1.8,slack:.8,zone:.8,needle:1.14,missEscape:.1,missReset:60},
  'oirase-nushi':{struggleDuration:1.55,struggleInterval:.65,progress:.78,tension:1.3,releaseLoss:1.68,slack:.84,zone:.8,needle:1.14,missEscape:.1,missReset:60},
  'suwa-nushi':{struggleDuration:1.78,struggleInterval:.56,progress:.62,tension:1.48,releaseLoss:1.9,slack:.74,zone:.76,needle:1.18,missEscape:.15,missReset:56},
  'kami-nushi':{struggleDuration:1.62,struggleInterval:.6,progress:.68,tension:1.38,releaseLoss:1.74,slack:.79,zone:.76,needle:1.18,missEscape:.15,missReset:56},
  'seto-oumadai':{struggleDuration:1.95,struggleInterval:.5,progress:.54,tension:1.6,releaseLoss:2.08,slack:.68,zone:.72,needle:1.22,missEscape:.2,missReset:52},
  'kerama-ryugu':{struggleDuration:1.95,struggleInterval:.5,progress:.54,tension:1.6,releaseLoss:2.08,slack:.68,zone:.72,needle:1.22,missEscape:.2,missReset:52},
  'shima-ayu-nushi':{struggleDuration:1.7,struggleInterval:.56,progress:.67,tension:1.42,releaseLoss:1.82,slack:.75,zone:.72,needle:1.22,missEscape:.2,missReset:52},
  'ooma-maguro-nushi':{struggleDuration:2.2,struggleInterval:.42,progress:.38,tension:1.8,releaseLoss:2.25,slack:.6,zone:.62,needle:1.35,missEscape:.25,missReset:45,fatigueStart:60,fatigueRate:.004,fatigueFloor:.55,fatigueMsgAt:90},
};
function durabilityFactor(d){return d>=50?1:d>=25?.85:d>0?.7:0}
function effStats(){
  const isFly=curSpot.kind==='stream';
  const rod=gear(S.equip[isFly?'flyrod':'rod']),reel=gear(S.equip.reel),line=gear(S.equip.line),tackle=gear(S.equip.tackle);
  const rf=durabilityFactor(S.dur[rod.id]??100),ef=durabilityFactor(S.dur[reel.id]??100),lf=durabilityFactor(S.dur[line.id]??100);
  return{isFly,rod,reel,line,tackle,
    rodPower:Math.max(1,(rod.stats.power??3)*rf),
    sensitivity:Math.max(1,(rod.stats.sensitivity??3)*rf),
    reelDrag:Math.max(1,(reel.stats.drag??3)*ef),
    retrieve:Math.max(1,(reel.stats.retrieve??3)*ef),
    linePower:Math.max(1,(line.stats.power??3)*lf)};
}
function fishDifficulty(fish,size,sensitivity,drag){
  const sizeRatio=fish.max>fish.min?Math.max(0,Math.min(1,(size-fish.min)/(fish.max-fish.min))):.5;
  const gearRelief=Math.max(0,sensitivity-3)+Math.max(0,drag-3)*.6;
  const boss=BOSS_FIGHT[fish.id];
  /* 難易度を一段上げる（2026-12-28）：小魚はほぼ据え置き、大物・主ほど効く hard 係数 */
  const hard=Math.min(1,Math.max(0,fish.power-3)/7*.7+Math.max(0,fish.rarity-2)/3*.3+(boss?.25:0));
  const zoneDeg=Math.max(boss?20:28,Math.min(68,70-fish.rarity*5-sizeRatio*14-fish.power*.9+gearRelief*1.4)*(boss?boss.zone:1))*(.98-hard*.08);
  const needleDegPerSec=Math.max(110,Math.min(boss?360:315,(115+fish.rarity*18+fish.power*6+sizeRatio*40)*(1-gearRelief*.016)*(boss?boss.needle:1)))*(1.02+hard*.08);
  return{sizeRatio,hard,progressScale:1/(1+sizeRatio*.35+(fish.rarity-1)*.04)/(1.02+hard*.13),
    tensionScale:(1+sizeRatio*.25)*(1.03+hard*.17),struggleScale:(1+sizeRatio*.25)*(1.02+hard*.1),
    struggleIntervalScale:1-hard*.12,runDurationScale:1+hard*.15,runIntervalScale:1-hard*.15,
    stamDrainScale:1-hard*.18,releaseScale:1.03+hard*.12,leanNeed:26+hard*10,
    slackLimitMs:(1700-sizeRatio*300)*(boss?boss.slack:1)*(.97-hard*.1),
    zoneDeg,niceDeg:boss?Math.max(5,zoneDeg*.2):Math.max(7,zoneDeg*.24),needleDegPerSec};
}
function lineLimit(){
  const e=effStats();
  const tuna=[e.rod,e.reel,e.line,e.tackle].filter(g=>g&&g.rank===5).length;
  const strength=e.linePower+(e.line.rank===5?2:0);
  const reelDrag=e.isFly?4+e.rodPower*.4:e.reelDrag;
  return Math.max(76,Math.min(124,Math.round(78+strength*2.2+e.rodPower*.8+reelDrag*.7+tuna*1.5)));
}
let landing=null;
function startFight(){
  const size=hooked.min+Math.random()*(hooked.max-hooked.min);
  const now=Date.now(),boss=!!BOSS_FIGHT[hooked.id];
  landing={misses:0};
  /* 合わせのタイミング：本アタリ直後の一瞬が完璧（感度の良い竿ほど窓が広い）。
     完璧は深く掛かってバレにくく、遅れると飲まれて糸が切れやすい */
  const hookDt=biteState&&biteState.biteAtMs?performance.now()-biteState.biteAtMs:600;
  const perfectMs=(545+effStats().sensitivity*35)*(buffKind()==='hook'?1.35:1);
  const hookGrade=hookDt<=perfectMs?'perfect':hookDt<=1100?'good':'late';
  const hook={grade:hookGrade,dt:Math.round(hookDt),
    label:hookGrade==='perfect'?'完璧な合わせ！':hookGrade==='good'?'合わせ成功':'遅い合わせ…飲まれている',
    tensionMul:hookGrade==='perfect'?.9:hookGrade==='late'?1.12:1,
    progMul:hookGrade==='perfect'?1.1:hookGrade==='late'?.94:1,
    slackMul:hookGrade==='perfect'?1.35:hookGrade==='late'?.72:1};
  toast(hook.label+(hookGrade==='perfect'?' 深く掛かってバレにくい'
    :hookGrade==='late'?' 糸が切れやすい。慎重に緩めろ':''));
  fight={size,hook,prog:(boss?4:6)+(hookGrade==='perfect'?3:0),
    tension:(boss?52:44)+(hookGrade==='late'?8:hookGrade==='perfect'?-4:0),
    stam:100,dir:0,drag:3,auto:true,holding:false,t:0,
    slackMs:0,struggling:false,struggleUntil:0,wasStruggling:false,tickCount:0,
    nextStruggle:now+(boss?900+Math.random()*1100:1400+Math.random()*1500),
    runUntil:0,nextRun:now+1600+Math.random()*1600,
    startedAt:now,fatigueMsgShown:false,staminaMsgShown:false,dangerWarned:false,autoDragAt:0};
  setPhase('fight');updateDragUI();
  $('#msg').textContent=boss?'主が現れた！桁違いに重い引きだ…慎重に寄せろ！':(size>=70||(hooked.power>=8&&size>=50)?'魚影が大きい…大物の気配！':size>=40||hooked.power>=6?'魚影はそこそこ大きい。何が来る？':size>=20?'魚影が見えてきた。まだ正体は分からない。':'魚影は小さめ。何がかかっているんだろう。');
  const bigFish=boss||isBigCatch(hooked,size)||(hooked.power>=8&&size>=50);
  hitFx(bigFish);
  hitCutIn(bigFish,boss,hookGrade);
  if(boss||bigFish)setTimeout(()=>cutIn(boss?'boss':'big'),620);
  if(boss)setTimeout(()=>{document.body.style.transition='filter .2s';document.body.style.filter='brightness(.7)';
    setTimeout(()=>document.body.style.filter='',700)},620);
}
function doEscape(reason){
  S.achStats=S.achStats||{};S.achStats.escapes=(S.achStats.escapes||0)+1;
  if(reason==='linebreak')S.achStats.lineBreaks=(S.achStats.lineBreaks||0)+1;
  save();
  const text={linebreak:'糸が切れた！テンションをかけすぎた。',slack:'緩みすぎて針が外れた…',landing:'取り込みで暴れて逃げられた…あと一歩だった。'}[reason]||'逃げられた…';
  if(fight)fight.holding=false;
  wear();toast(text);$('#msg').textContent=text;setPhase('idle');
  splashBurst(18,false);noiseBurst(.4,.4,500);[660,494,330].forEach((fr,i)=>setTimeout(()=>sfx(fr,.3,'triangle',.3),i*130));
  if(S.vibe&&navigator.vibrate)navigator.vibrate([240,90,240]);
}
const DRAG_LABEL=['','ゆるゆる','弱め','標準','強め','ガチガチ'];
function updateDragUI(){
  if(!fight)return;
  const autoBtn=$('#dragAutoBtn');
  if(autoBtn){autoBtn.textContent='ドラグ '+(fight.auto?'AUTO':'手動');autoBtn.classList.toggle('on',!!fight.auto)}
  const lab=$('#dragLab');if(lab)lab.textContent=DRAG_LABEL[fight.drag]+' '+fight.drag+'/5';
  const dots=$('#dragDots');if(dots)[...dots.children].forEach((d,i)=>d.classList.toggle('on',i<fight.drag));
  const down=$('#dragDownBtn'),up=$('#dragUpBtn');
  if(down)down.disabled=fight.drag<=1;
  if(up)up.disabled=fight.drag>=5;
}
function toggleDragAuto(){if(!fight)return;fight.auto=!fight.auto;updateDragUI()}
function changeDrag(d){if(!fight)return;fight.auto=false;fight.drag=Math.max(1,Math.min(5,fight.drag+d));updateDragUI()}
/* cast direction: drag left/right on the stage (idle/gauge) to aim */
let aimDrag=null;
document.addEventListener('pointerdown',e=>{
  if(curScreen!=='fishing'||(phase!=='idle'&&phase!=='gauge'))return;
  if(!e.target.closest||!e.target.closest('.stage'))return;
  if(e.target.id==='qualityBtn')return;
  aimDrag={id:e.pointerId,x:e.clientX,aim:aimX};
});
document.addEventListener('pointermove',e=>{
  if(!aimDrag||e.pointerId!==aimDrag.id)return;
  aimX=Math.max(-1,Math.min(1,aimDrag.aim+(e.clientX-aimDrag.x)/140));
});
document.addEventListener('pointerup',e=>{if(aimDrag&&e.pointerId===aimDrag.id)aimDrag=null});
document.addEventListener('pointercancel',e=>{if(aimDrag&&e.pointerId===aimDrag.id)aimDrag=null});
document.addEventListener('keydown',e=>{
  if(curScreen!=='fishing'||(phase!=='idle'&&phase!=='gauge'))return;
  if(e.key==='ArrowLeft')aimX=Math.max(-1,aimX-.2);
  else if(e.key==='ArrowRight')aimX=Math.min(1,aimX+.2);
});
/* long-press must not select text / open the copy menu on the stage */
document.addEventListener('contextmenu',e=>{
  if(e.target.closest&&e.target.closest('.stage,#actionBtn'))e.preventDefault();
});
document.addEventListener('selectstart',e=>{
  if(e.target.closest&&e.target.closest('.stage,#actionBtn'))e.preventDefault();
});
let dragX=0,lastX=null;
document.addEventListener('pointerdown',e=>{if(phase==='fight'&&e.target.id==='actionBtn'&&fight){fight.holding=true;lastX=e.clientX;$('#actionBtn').textContent='巻いている…（離すと緩む）'}});
document.addEventListener('pointermove',e=>{if(fight&&fight.holding&&lastX!==null)dragX=Math.max(-1,Math.min(1,(e.clientX-lastX)/60))});
document.addEventListener('pointerup',()=>{if(fight){fight.holding=false;if(phase==='fight')$('#actionBtn').textContent='押して巻く'}lastX=null;dragX=0});
/* ファイトループ：オリジナルと同じ50ms tick・同じ式 */
setInterval(()=>{
  if(phase!=='fight'||!fight||!hooked)return;
  const f=fight,now=Date.now(),e=effStats(),isFly=e.isFly;
  const boss=BOSS_FIGHT[hooked.id],power=hooked.power,stamina=hooked.stamina;
  const limit=lineLimit(),dangerAt=limit-14,warningAt=limit-24;
  const dragStat=isFly?4+e.rodPower*.4:e.reelDrag;
  const retrieve=isFly?3.5+e.rodPower*.35:e.retrieve;
  const diff=fishDifficulty(hooked,f.size,e.sensitivity,dragStat);
  f.t=(now-f.startedAt)/1000;
  const fatigue=boss?Math.max(boss.fatigueFloor??.7,1-Math.max(0,f.t-(boss.fatigueStart??35))*(boss.fatigueRate??.005)):1;
  if(boss&&!f.fatigueMsgShown&&f.t>(boss.fatigueMsgAt??55)){f.fatigueMsgShown=true;toast('主の動きが少し鈍ってきた…疲れてきている。このまま押し切れ！')}
  const stamFactor=.55+.45*(f.stam/100);
  if(now>=f.nextStruggle&&now>=f.struggleUntil){
    f.struggleUntil=now+(500+Math.random()*500+power*35+stamina*20)*diff.struggleScale*(boss?boss.struggleDuration:1)*fatigue*stamFactor;
    f.nextStruggle=f.struggleUntil+((Math.max(1100,3800-power*180-stamina*70)*(.75+Math.random()*.6))/diff.struggleScale)*(boss?boss.struggleInterval:1)*(1.25-.25*stamFactor)*diff.struggleIntervalScale;
    if(Math.random()<.85){f.dir=Math.random()<.5?-1:1;f.runUntil=f.struggleUntil+250}
  }
  const struggling=now<f.struggleUntil;
  if(now>=f.nextRun&&now>=f.runUntil){
    f.dir=Math.random()<.5?-1:1;
    f.runUntil=now+(850+power*85+Math.random()*450)*diff.runDurationScale;
    f.nextRun=f.runUntil+Math.max(900,2600-power*130)*(.7+Math.random()*.7)*diff.runIntervalScale;
  }
  if(now>=f.runUntil)f.dir=0;
  if(struggling&&!f.wasStruggling){splashBurst(16,!!boss);stagePunch(true);noiseBurst(.3,.45,700);sfx(150,.22,'triangle',.4)}
  f.struggling=struggling;f.wasStruggling=struggling;f.tickCount++;
  lineTone(f.tension/limit,f.holding||struggling);
  bgmHeatTarget=.5+(f.tension/limit)*.5;
  const lean=dragX>diff.leanNeed/60?1:dragX<-diff.leanNeed/60?-1:0;
  const leanCorrect=f.dir!==0&&lean===f.dir,leanWrong=f.dir!==0&&lean===-f.dir;
  const leanTension=leanCorrect?.52+diff.hard*.08:leanWrong?1.28+diff.hard*.1:f.dir!==0?.92+diff.hard*.04:1;
  const leanProgress=leanCorrect?1.3-diff.hard*.08:leanWrong?.75-diff.hard*.05:f.dir!==0?1.05:1;
  if(f.auto){
    const target=f.tension>=dangerAt?1:f.tension>=limit*.72?2:f.tension>=limit*.52?3:f.tension>=limit*.32?(struggling?3:4):struggling?3:5;
    if(target!==f.drag&&now-f.autoDragAt>350){f.autoDragAt=now;f.drag+=Math.sign(target-f.drag);updateDragUI()}
  }
  const danger=f.tension>=dangerAt;
  if(danger&&!f.dangerWarned){f.dangerWarned=true;if(S.vibe&&navigator.vibrate)navigator.vibrate([70,40,70])}
  if(f.tension<warningAt)f.dangerWarned=false;
  const assistTension=danger?.72:f.tension>=warningAt?.88:1;
  const dragTension=[0,.68,.84,1,1.2,1.45][f.drag]??1;
  const dragProgress=[0,.7,.87,1,1.15,1.32][f.drag]??1;
  const dragRelease=[0,1.45,1.2,1,.86,.74][f.drag]??1;
  if(f.holding){
    const drain=(.16+power*.013)*(struggling?1.7:1)*(leanCorrect?1.55:1)*(boss?.85:1)*(11-stamina)*.16*diff.stamDrainScale;
    f.stam=Math.max(0,f.stam-drain);
  }else if(!struggling)f.stam=Math.min(100,f.stam+.045);
  if(!f.staminaMsgShown&&f.stam<32){f.staminaMsgShown=true;toast('魚のスタミナが切れてきた…暴れが弱くなっている。今のうちに寄せろ！')}
  const rodMitigation=1-(e.rodPower-1)*.055;
  const dragMitigation=1-(dragStat-1)*.045;
  const lineStrength=e.linePower+(e.line.rank===5?2:0);
  const lineMitigation=Math.max(.55,Math.min(1.15,1-(lineStrength-3)*.04));
  const lineProgress=1+(lineStrength-3)*.012;
  const tunaPieces=(e.rod.rank===5?1:0)+(!isFly&&e.reel.rank===5?1:0)+(e.tackle&&e.tackle.rank===5?1:0)+(e.line.rank===5?1:0);
  const tunaTension=boss?Math.pow(.88,tunaPieces):1;
  const tunaProgress=boss?Math.pow(1.14,tunaPieces):1;
  const flyFactor=isFly?1.2:1;
  if(f.holding){
    f.prog+=(.5+retrieve*.15)*(1-power*.022)*(1-stamina*.014)*diff.progressScale*((boss?boss.progress:1)/Math.sqrt(fatigue))*tunaProgress*lineProgress*(danger?.55:1)*(struggling?.5:1)*leanProgress*dragProgress*(1+(1-f.stam/100)*.4)*(f.hook?f.hook.progMul:1);
    f.tension+=(.55+Math.sqrt(power)*.28)*(boss?boss.tension:1)*tunaTension*fatigue*diff.tensionScale*rodMitigation*dragMitigation*lineMitigation*flyFactor*(struggling?1.55:1)*leanTension*dragTension*assistTension*(.72+.28*stamFactor)*(f.hook?f.hook.tensionMul:1);
    if(danger)f.tension-=.25;
  }else{
    f.tension-=3.2*(leanCorrect?1.35:1);
    f.prog-=(.04+power*.013+stamina*.006+(struggling?.1:0))*(boss?boss.releaseLoss:1)*fatigue*dragRelease*diff.releaseScale*(leanCorrect?.55:leanWrong?1.35:1);
    if(struggling)f.tension+=.5*dragMitigation*leanTension*dragTension;
  }
  f.tension=Math.max(0,Math.min(limit+4,f.tension));
  f.prog=Math.max(0,Math.min(100,f.prog));
  fightSounds(f,limit,struggling);
  const slackThreshold=isFly?12:8;
  if(f.tension<slackThreshold)f.slackMs+=50;else f.slackMs=Math.max(0,f.slackMs-100);
  /* HUD */
  $('#tension').style.left=Math.min(100,f.tension/limit*100)+'%';
  const dangerEl=$('#tensionDanger');if(dangerEl)dangerEl.style.width=(14/limit*100)+'%';
  $('#tensionTxt').textContent='テンション '+Math.round(f.tension)+'% / 糸限界 '+limit+'%';
  const stateEl=$('#tensionState');
  if(stateEl){
    const st=f.tension>=dangerAt?['⚠ 危険！','#ff7a66']:f.tension>=warningAt?['警戒','#ff9a5c']:f.tension>=limit*.55?['注意','#e8b44a']:f.tension<15?['緩みすぎ','#e8b44a']:['安全','#7be3a8'];
    stateEl.textContent=st[0];stateEl.style.color=st[1];
  }
  $('#prog').style.width=f.prog+'%';$('#progTxt').textContent=Math.floor(f.prog)+'%';
  const stam=Math.max(0,f.stam),stamEl=$('#stam');
  stamEl.style.width=stam+'%';
  stamEl.style.background=stam<32?'linear-gradient(90deg,#2e9a6c,#7be3a8)':stam<65?'linear-gradient(90deg,#c99634,#e8b44a)':'linear-gradient(90deg,#c23a28,#e85a44)';
  const stamTxt=$('#stamTxt');stamTxt.textContent=stam<32?'疲れてきた！':Math.ceil(stam)+'%';
  stamTxt.style.color=stam<32?'#7be3a8':'#fff';
  const knob=$('#dragKnob');
  if(knob){
    knob.style.left='calc(50% + '+(dragX*42)+'%)';
    knob.textContent=lean<0?'◀':lean>0?'▶':'●';
    knob.style.background=leanCorrect?'#2e9a6c':leanWrong?'#d64533':'#3d5a6b';
  }
  const banner=$('#dirBanner');
  if(banner){
    if(f.dir===0)banner.style.display='none';
    else{
      banner.style.display='block';
      banner.classList.toggle('ok',leanCorrect);
      banner.textContent=(f.dir<0?'◀◀ 左へ！ ':'右へ！ ▶▶ ')+(leanCorrect?'いなせている！':'同じ方向へドラッグ！');
    }
  }
  if(f.prog>=100){f.holding=false;setPhase('circle');startCircle()}
  else if(f.tension>=limit)doEscape('linebreak');
  else if(f.slackMs>(isFly?diff.slackLimitMs*.8:diff.slackLimitMs)*(f.hook?f.hook.slackMul:1))doEscape('slack');
},50);
function wear(){
  [S.equip.rod,S.equip.reel,S.equip.line,S.equip.flyrod].forEach(id=>{
    if(gear(id))S.dur[id]=Math.max(0,(S.dur[id]??100)-3)});
  save();
}
let needle=0,circleTimer=null;
function startCircle(){
  /* オリジナル水準：ゾーン幅・金ゾーン・針速度は fishDifficulty から。
     ゾーン中心はランダム、針は少し離れた位置から回り始める。 */
  const e=effStats(),isFly=e.isFly;
  const dragStat=isFly?4:e.reelDrag;
  const diff=fishDifficulty(hooked,fight.size,e.sensitivity,dragStat);
  const zoneCenter=Math.random()*360;
  landing={misses:landing?landing.misses:0,angle:(zoneCenter+140+Math.random()*80)%360,
    zoneCenter,zoneDeg:diff.zoneDeg,niceDeg:diff.niceDeg,speed:diff.needleDegPerSec,laps:0};
  needle=landing.angle;
  splashBurst(30,!!BOSS_FIGHT[hooked.id]);stagePunch(false);noiseBurst(.45,.55,800);sfx(988,.25,'square',.3);
  const C=527.8,z=$('#circleZone'),n=$('#circleNice');
  z.setAttribute('stroke-dasharray',`${landing.zoneDeg/360*C} ${C}`);
  z.setAttribute('transform',`rotate(${landing.zoneCenter-landing.zoneDeg/2-90} 100 100)`);
  n.setAttribute('stroke-dasharray',`${landing.niceDeg/360*C} ${C}`);
  n.setAttribute('transform',`rotate(${landing.zoneCenter-landing.niceDeg/2-90} 100 100)`);
  $('#needle').setAttribute('transform',`rotate(${needle} 100 100)`);
  let last=performance.now();
  clearInterval(circleTimer);
  circleTimer=setInterval(()=>{
    if(phase!=='circle'||!landing){clearInterval(circleTimer);return}
    const now=performance.now(),dt=Math.min(.05,(now-last)/1000);last=now;
    landing.angle+=landing.speed*dt;
    if(landing.angle>=360){
      landing.angle-=360;landing.laps++;
      const lapLimit=BOSS_FIGHT[hooked.id]?3:4;
      if(landing.laps>=lapLimit){landing.angle=(landing.zoneCenter+180)%360;needle=landing.angle;circleTap();return}
    }
    needle=landing.angle;
    $('#needle').setAttribute('transform',`rotate(${needle} 100 100)`);
  },16);
}
function circleTap(){
  clearInterval(circleTimer);
  if(!landing)return;
  const diffDeg=Math.abs((((landing.angle-landing.zoneCenter)%360)+540)%360-180);
  if(diffDeg<=landing.niceDeg/2){land(1.2);return}
  if(diffDeg<=landing.zoneDeg/2){land(1.05);return}
  landing.misses++;
  wear();
  const boss=BOSS_FIGHT[hooked.id];
  const escapeChance=boss?Math.min(.85,boss.missEscape+(landing.misses-1)*.25)
    :landing.misses>=2?Math.min(.8,(landing.misses-1)*.2):0;
  if(Math.random()<escapeChance){doEscape('landing');return}
  const now=Date.now();
  fight.prog=boss?Math.max(34,boss.missReset-(landing.misses-1)*7):Math.max(45,68-landing.misses*6);
  fight.tension=boss?58:52;
  fight.slackMs=0;
  fight.struggleUntil=now+(boss?1300:900);
  fight.nextStruggle=fight.struggleUntil+(boss?1500:1600);
  fight.wasStruggling=true;fight.struggling=true;
  fight.dir=Math.random()<.5?-1:1;fight.runUntil=now+1400;
  fight.holding=false;
  setPhase('fight');
  toast(boss?`外した！主が暴れて大きく離れた…次に外すと逃げられる確率が上がる（${landing.misses}回目）。もう一度寄せろ！`
    :landing.misses>=2?`外した！暴れて離れた…次に外すと逃げられるかも（${landing.misses}回目）。もう一度寄せろ！`
    :'外した！魚が暴れて少し離れた。もう一度寄せて取り込め！');
  if(S.vibe&&navigator.vibrate)navigator.vibrate([160,70,160]);
}
function fishImgHTML(f,cls){
  return `<img src="${A(f.img)}" alt="${esc(f.name)}" loading="lazy" class="${cls||''} ${f.boss?'bossGlow':''}">`;
}

/* ================= Xシェア ================= */
const GAME_URL='https://rakurashi.github.io/fishing-game/';
let shareInfo=null;
function catchShareText(info){
  const f=info.fish,size=info.size.toFixed(1),price=yen(info.price);
  if(f.boss)return `【主クラス討伐！】${info.spotName}で「${f.name}」${size}cmを釣り上げた！売値${price}。主との激闘に勝った…！\nブラウザ釣りゲーム『日本全国釣り紀行』\n${GAME_URL}`;
  if(isBigCatch(f,info.size))return `【大物！】${info.spotName}で${f.name} ${size}cmを釣り上げた！売値${price}。\nブラウザ釣りゲーム『日本全国釣り紀行』\n${GAME_URL}`;
  return `${info.spotName}で${f.name} ${size}cmを釣り上げた！売値${price}。\nブラウザ釣りゲーム『日本全国釣り紀行』\n${GAME_URL}`;
}
function xIntentUrl(text){return 'https://x.com/intent/post?text='+encodeURIComponent(text)}
function shareTopX(){
  const text=`日本全国の名所11か所で釣るブラウザ釣りゲーム『日本全国釣り紀行』。魚を売って道具を揃え、船に乗って大物と主クラスを狙おう。\n${GAME_URL}`;
  window.open(xIntentUrl(text),'_blank','noopener');
}
function shareCatchX(){
  if(!shareInfo)return;
  window.open(xIntentUrl(catchShareText(shareInfo)),'_blank','noopener');
}
function loadImg(src){
  return new Promise((resolve,reject)=>{
    const img=new Image();
    img.onload=()=>resolve(img);
    img.onerror=reject;
    img.src=src;
  });
}
async function makeCatchShareImage(info){
  const W=1200,H=630,cv=document.createElement('canvas');
  cv.width=W;cv.height=H;
  const ctx=cv.getContext('2d');
  const grad=ctx.createLinearGradient(0,0,0,H);
  grad.addColorStop(0,'#0a2a47');grad.addColorStop(1,'#06182b');
  ctx.fillStyle=grad;ctx.fillRect(0,0,W,H);
  // 釣り場背景（読めれば）
  try{
    const bg=await loadImg(A(info.spotBg));
    const sc=Math.max(W/bg.width,H/bg.height);
    ctx.globalAlpha=.45;
    ctx.drawImage(bg,(W-bg.width*sc)/2,(H-bg.height*sc)/2,bg.width*sc,bg.height*sc);
    ctx.globalAlpha=1;
    ctx.fillStyle='rgba(6,24,43,.45)';ctx.fillRect(0,0,W,H);
  }catch(e){}
  // 枠（主クラスは金枠）
  ctx.lineWidth=info.fish.boss?14:6;
  ctx.strokeStyle=info.fish.boss?'#e8b44a':'rgba(126,193,224,.7)';
  ctx.strokeRect(ctx.lineWidth/2+6,ctx.lineWidth/2+6,W-ctx.lineWidth-12,H-ctx.lineWidth-12);
  if(info.fish.boss){
    ctx.lineWidth=3;ctx.strokeStyle='rgba(232,180,74,.65)';
    ctx.strokeRect(34,34,W-68,H-68);
  }
  ctx.textAlign='center';
  // ゲーム名
  ctx.fillStyle='#e8b44a';
  ctx.font='700 34px "Hiragino Mincho ProN","Yu Mincho",serif';
  ctx.fillText('日本全国釣り紀行',W/2,78);
  // 見出し
  const head=info.fish.boss?'主クラス討伐！':isBigCatch(info.fish,info.size)?'大物が釣れた！':'釣り上げた！';
  ctx.fillStyle='#fff';
  ctx.font='900 52px "Hiragino Sans","Noto Sans JP",sans-serif';
  ctx.fillText(head,W/2,142);
  // 魚イラスト
  try{
    const img=await loadImg(A(info.fish.img));
    const maxW=760,maxH=250,sc=Math.min(maxW/img.width,maxH/img.height);
    const w=img.width*sc,h=img.height*sc;
    if(info.fish.boss){ctx.shadowColor='rgba(232,180,74,.9)';ctx.shadowBlur=36}
    ctx.drawImage(img,(W-w)/2,160+(maxH-h)/2,w,h);
    ctx.shadowBlur=0;
  }catch(e){}
  // 魚名（長ければ縮小）
  let fs=64;
  ctx.font=`900 ${fs}px "Hiragino Mincho ProN","Yu Mincho",serif`;
  while(ctx.measureText(info.fish.name).width>W-140&&fs>30){fs-=4;ctx.font=`900 ${fs}px "Hiragino Mincho ProN","Yu Mincho",serif`}
  ctx.fillStyle=info.fish.boss?'#ffd97a':'#fff';
  ctx.fillText(info.fish.name,W/2,478);
  // サイズ・売値・釣り場
  ctx.fillStyle='#dceefb';
  ctx.font='700 36px "Hiragino Sans","Noto Sans JP",sans-serif';
  ctx.fillText(`${info.size.toFixed(1)}cm　売値 ${yen(info.price)}　＠${info.spotName}`,W/2,532);
  // URL
  ctx.fillStyle='rgba(220,238,251,.85)';
  ctx.font='500 26px "Hiragino Sans","Noto Sans JP",sans-serif';
  ctx.fillText(GAME_URL,W/2,582);
  return new Promise((resolve,reject)=>{
    cv.toBlob(b=>b?resolve(b):reject(new Error('画像生成に失敗')),'image/png');
  });
}
async function shareCatchImage(btn){
  if(!shareInfo)return;
  const info=shareInfo,text=catchShareText(info);
  if(btn){btn.disabled=true;btn.textContent='画像を作成中…'}
  try{
    const blob=await makeCatchShareImage(info);
    const file=new File([blob],'fishing-catch.png',{type:'image/png'});
    if(navigator.canShare&&navigator.canShare({files:[file]})){
      await navigator.share({files:[file],text});
    }else{
      // 非対応：画像ダウンロード＋X投稿画面
      const url=URL.createObjectURL(blob);
      const a=document.createElement('a');
      a.href=url;a.download='fishing-catch.png';
      document.body.appendChild(a);a.click();a.remove();
      setTimeout(()=>URL.revokeObjectURL(url),4000);
      toast('シェア画像を保存した。Xの投稿画面で画像を添付してね。');
      window.open(xIntentUrl(text),'_blank','noopener');
    }
  }catch(e){
    if(e&&e.name==='AbortError'){/* ユーザーがキャンセル */}
    else{toast('画像シェアに失敗した。Xでシェアを使ってね。');window.open(xIntentUrl(text),'_blank','noopener')}
  }finally{
    if(btn){btn.disabled=false;btn.textContent='画像でシェア'}
  }
}
function land(bonus){
  wear();setPhase('caught');
  const ratio=hooked.max>hooked.min?(fight.size-hooked.min)/(hooked.max-hooked.min):.5;
  const price=Math.round(hooked.baseValue*(0.7+0.6*ratio)*bonus);
  pending={fish:hooked,size:fight.size,price};
  shareInfo={fish:hooked,size:fight.size,price,spotName:curSpot.name,spotBg:curSpot.bg};
  const isNew=!S.dex[hooked.id];
  const estPrice=(f,size)=>Math.round(f.baseValue*(0.7+0.6*(f.max>f.min?Math.max(0,Math.min(1,(size-f.min)/(f.max-f.min))):.5)));
  const spotBestPrice=Math.max(
    FISH.filter(f=>f.spot===hooked.spot).reduce((m,f)=>Math.max(m,S.dex[f.id]?estPrice(f,S.dex[f.id]):0),0),
    (S.catchRecords||[]).filter(r=>r.spotId===hooked.spot).reduce((m,r)=>Math.max(m,r.price||0),0));
  if(price>spotBestPrice){S.catchRecords=S.catchRecords||[];S.catchRecords.push({fishId:hooked.id,spotId:hooked.spot,size:fight.size,price,at:Date.now()});if(S.catchRecords.length>200)S.catchRecords=S.catchRecords.slice(-200)}
  S.dex[hooked.id]=Math.max(S.dex[hooked.id]||0,fight.size);
  S.dexCount[hooked.id]=(S.dexCount[hooked.id]||0)+1;S.total++;
  if(hooked.boss){S.bossRecords=S.bossRecords||[];S.bossRecords.push({fishId:hooked.id,size:fight.size,at:Date.now()})}
  if(timeBand()==='夜'){S.achFlags=S.achFlags||{};S.achFlags.nightCatch=1}
  save();
  const head=hooked.boss||hooked.rarity>=5||(hooked.rarity>=4&&fight.size>=hooked.max*.85)?'すごいのが釣れた！'
    :hooked.rarity>=4?'レア魚だ！':isBigCatch(hooked,fight.size)?'大物だ！':'釣り上げた！';
  const chips=[];
  if(bonus>=1.2)chips.push('ナイス！取り込みボーナス 売値+20%');else if(bonus>1)chips.push('取り込み成功 売値+5%');
  if(hooked.boss)chips.push('主クラス討伐！'+(GD.bossTitles[hooked.id]?'「'+GD.bossTitles[hooked.id]+'」':''));
  if(hooked.local)chips.push(curSpot.name+'のご当地魚');
  if(isNew)chips.push('図鑑に新規登録！');
  if(fight.hook&&fight.hook.grade==='perfect')chips.push('完璧な合わせ！');
  else if(fight.hook&&fight.hook.grade==='late')chips.push('飲まれていたのに獲った');
  $('#catchBody').innerHTML=`
    <h2 class="screenTitle font-mincho">${head}</h2>
    <div class="fishArt catchPop ${hooked.boss?'boss-frame bossGlowFx':hooked.rarity>=4?'rareGlow':''}" style="margin-top:1rem;padding:1rem;border-radius:1.5rem">${(hooked.boss||hooked.rarity>=4)&&!fxLow()?'<div class="catchRays"></div>':''}${fishImgHTML(hooked)}</div>
    <p class="stars" style="font-size:1rem">${'★'.repeat(hooked.rarity)}<span class="off">${'★'.repeat(5-hooked.rarity)}</span> ${RARITY_LABEL[hooked.rarity]}${hooked.boss?' <span class="badge badgeGold">主クラス</span>':''}</p>
    <h3 class="font-mincho" style="margin:.25rem 0;font-size:2rem;font-weight:900">${hooked.name}</h3>
    <p>${fight.size.toFixed(1)}cm・売値 <b class="gold">${yen(price)}</b>${bonus>1?'（取り込みボーナス込み）':''}</p>
    <p class="dim" style="font-size:.875rem">${hooked.desc}</p>
    <p>${chips.map(c=>`<span class="badge glass-chip" style="margin:2px">${esc(c)}</span>`).join('')}</p>
    <button class="btn btnGold btnBlock" style="padding:1rem;font-size:1.125rem" onclick="sellPending()">売る（${yen(price)}）</button>
    <button class="btn glass-chip btnBlock" style="margin-top:.5rem;padding:1rem;font-size:1.125rem" onclick="tankPending()">水槽に入れる（${S.tank.length}/${S.tankCap}匹）</button>
    <button class="btn btnGreen btnBlock" style="margin-top:.5rem;padding:1rem;font-size:1.125rem" onclick="startCook('catch')">料理する（${dishFor(hooked).name}）</button>
    <div style="display:flex;gap:.5rem;margin-top:.5rem">
      <button class="btn glass-chip" style="flex:1;padding:.75rem;font-size:1rem;font-weight:700" onclick="shareCatchX()" aria-label="釣果をXでシェアする">Xでシェア</button>
      <button class="btn glass-chip" style="flex:1;padding:.75rem;font-size:1rem;font-weight:700" onclick="shareCatchImage(this)" aria-label="釣果のシェア画像を作って共有する">画像でシェア</button>
    </div>
    <p class="dim" style="font-size:.8125rem">料理は下処理から仕上げまで3工程あって、出来次第で生売りより高く売れる。食べると次の釣行にバフが付く。水槽で育てると売値は釣った時の+5%まで上がる。図鑑にはどちらでも記録される。<br>選択前に閉じたり更新したりすると、自動で売ったことになる。放流はない。</p>`;
  show('catch');fanfare(hooked.rarity>=4,hooked.boss);
  if(hooked.boss)confettiFx(90);else if(hooked.rarity>=4)confettiFx(45);
  if(S.vibe&&navigator.vibrate)navigator.vibrate(hooked.boss?[120,60,200]:120);
}

/* ================= 料理 =================
   釣る→料理する→売って稼ぐ／食べて強くなる→また釣る、の循環。
   料理売値は catchRecords（ランキング用・上限 base×1.56）には入れない。
   記録は釣り上げ時点の売値のままなので、ランキング整合は壊れない。 */
const DISH_METHODS=['刺身','塩焼き','煮付け','天ぷら','唐揚げ','味噌汁'];
const BUFF_BY_METHOD={'刺身':['rare','レア魚が出やすくなる'],'塩焼き':['hook','合わせの完璧判定が広がる'],'煮付け':['bite','アタリが速くなる'],'天ぷら':['bite','アタリが速くなる'],'唐揚げ':['hook','合わせの完璧判定が広がる'],'味噌汁':['rare','レア魚が出やすくなる']};
function buffKind(){return S.buff&&S.buff.casts>0?S.buff.kind:null}
function dishFor(f){
  const k=(window.FISH_KNOWLEDGE||{})[f.name];
  let method=null;
  if(k&&k.taste)for(const m of DISH_METHODS){if(k.taste.includes(m)){method=m;break}}
  if(!method){
    if(f.boss||f.rarity>=4)method='刺身';
    else if((f.max||99)<=22)method='唐揚げ';
    else if(SPOTS.find(sp=>sp.id===f.spot)&&SPOTS.find(sp=>sp.id===f.spot).kind==='stream')method='塩焼き';
    else method=['煮付け','味噌汁','塩焼き'][f.name.length%3];
  }
  return{method,name:f.name+'の'+method};
}
let cookCtx=null,cookTimer=null,cookPos=0,cookDir=1,cookDone=null;
let cookStep=0,cookScores=[],cookTimers=[],cookBusy=false;
function cookLater(fn,ms){cookTimers.push(setTimeout(fn,ms))}
function cookClearTimers(){cookTimers.forEach(clearTimeout);cookTimers=[];if(cookTimer){clearInterval(cookTimer);cookTimer=null}}
/* 料理は3工程：下処理 → 調理法ごとの中工程 → 仕上げ。
   各工程100点満点で、加重平均（下処理25%・中工程45%・仕上げ30%）が最終評価になる。
   全部完璧で「極上」。全体で10〜15秒程度。途中でやめても魚は消えない。 */
function cookStepNames(method){
  const prep=method==='刺身'?'捌く':method==='味噌汁'?'ぶつ切り':'下処理';
  const mid=method==='刺身'?'切り方':(method==='煮付け'||method==='味噌汁')?'煮込み':'火加減';
  const fin=method==='刺身'?'盛り付け':'仕上げ';
  return[prep,mid,fin];
}
function cookScoreWord(s){return s>=90?'完璧！':s>=70?'いい感じ':s>=45?'まあまあ':'雑…'}
function startCook(from){
  let fish,size,price,tankIndex=-1;
  if(from==='catch'){
    if(!pending)return;
    fish=pending.fish;size=pending.size;price=pending.price;
  }else{
    const t=S.tank[tankSel];if(!t)return;
    fish=fishById(t.id);size=tankValue(t).grown;price=tankValue(t).price;tankIndex=tankSel;
  }
  const dish=dishFor(fish);
  const cost=Math.max(30,Math.round(price*0.04));
  cookCtx={fish,size,price,from,tankIndex,dish,cost,prevHTML:from==='catch'?$('#catchBody').innerHTML:''};
  cookDone=null;cookStep=0;cookScores=[];cookBusy=false;
  show('catch');
  const names=cookStepNames(dish.method);
  $('#catchBody').innerHTML=`
    <h2 class="screenTitle font-mincho">料理する</h2>
    <div id="cookStage" class="fishArt ${fish.boss?'boss-frame bossGlowFx':''}" style="position:relative;margin-top:1rem;padding:1rem;border-radius:1.5rem;overflow:hidden">
      <div id="cookFish">${fishImgHTML(fish)}</div>
      <div id="cookFx" aria-hidden="true" style="position:absolute;inset:0;pointer-events:none"></div>
    </div>
    <h3 class="font-mincho" style="margin:.5rem 0 .25rem;font-size:1.75rem;font-weight:900">${dish.name}</h3>
    <p style="margin:.25rem 0">${fish.name} ${size.toFixed(1)}cm・生売り ${yen(price)}・材料費 ${yen(cost)}</p>
    <div id="cookStepBar" style="display:flex;gap:.5rem;justify-content:center;margin:.75rem 0 .25rem">${names.map((n,i)=>`<span data-step="${i}" class="glass-chip" style="padding:.3rem .8rem;border-radius:99px;font-size:.85rem;font-weight:700;opacity:.45">${i+1}. ${n}</span>`).join('')}</div>
    <div id="cookBody"></div>
    <button class="btn glass-chip btnBlock" style="margin-top:.5rem;padding:.75rem" onclick="cancelCook()">やめる（魚はそのまま）</button>`;
  cookRunStep();
}
function cookMarkStep(){
  document.querySelectorAll('#cookStepBar [data-step]').forEach(el=>{
    const i=+el.dataset.step;
    el.style.opacity=i===cookStep?'1':i<cookStep?'.75':'.45';
    el.style.outline=i===cookStep?'2px solid #f4c95f':'none';
    if(i<cookStep)el.textContent='✓ '+cookStepNames(cookCtx.dish.method)[i]+' '+Math.round(cookScores[i])+'点';
  });
}
function cookSteam(n){
  const fx=$('#cookFx');if(!fx)return;
  for(let i=0;i<n;i++){
    const s=document.createElement('span');s.className='cookSteam';
    s.style.left=(30+Math.random()*40)+'%';
    s.style.animationDelay=(Math.random()*.5)+'s';
    fx.appendChild(s);setTimeout(()=>s.remove(),2400);
  }
}
function cookStepDone(score){
  if(!cookCtx||cookBusy)return;
  cookBusy=true;cookClearTimers();
  score=Math.max(0,Math.min(100,Math.round(score)));
  cookScores[cookStep]=score;
  const name=cookStepNames(cookCtx.dish.method)[cookStep];
  cookMarkStep();
  const body=$('#cookBody');
  if(body)body.innerHTML=`<p class="font-mincho" style="font-size:1.4rem;font-weight:900;margin:.75rem 0">${name} ${score}点<span class="gold" style="margin-left:.5rem">${cookScoreWord(score)}</span></p>`;
  if(score>=90){sfx(1318,.25,'triangle',.35);cookSteam(5)}
  else if(score>=45)sfx(880,.18,'triangle',.25);
  else sfx(220,.25,'triangle',.3);
  cookLater(()=>{
    cookBusy=false;cookStep++;
    if(cookStep>=3)finishCook();else cookRunStep();
  },700);
}
function cookRunStep(){
  if(!cookCtx)return;
  cookMarkStep();
  const m=cookCtx.dish.method;
  if(cookStep===0)cookStepPrep();
  else if(cookStep===1){
    if(m==='刺身')cookStepCut();
    else if(m==='煮付け'||m==='味噌汁')cookStepSimmer();
    else cookStepHeat();
  }
  else cookStepFinish();
}
/* 工程1：下処理。魚をなぞる／連打で進捗をためる。速いほど高得点 */
function cookStepPrep(){
  const m=cookCtx.dish.method;
  const act=m==='刺身'?'魚をなぞって捌いて、皮を引こう':m==='味噌汁'?'魚をなぞってぶつ切りにしよう':'魚をなぞって鱗と汚れを落とそう';
  $('#cookBody').innerHTML=`
    <p class="dim" style="font-size:.9rem">${act}（連打でもOK）。手早いほど高得点。</p>
    <div style="height:1.1rem;border-radius:99px;overflow:hidden;background:rgba(255,255,255,.12);box-shadow:inset 0 2px 6px rgba(0,0,0,.5)">
      <div id="cookProg" style="height:100%;width:0%;border-radius:99px;background:linear-gradient(90deg,#3f9152,#8fe3a8);transition:width .08s"></div>
    </div>`;
  const stage=$('#cookStage');stage.style.touchAction='none';stage.style.cursor='pointer';
  const target=2200;let prog=0,started=0,lastX=0,lastY=0,down=false,lastSnd=0,done=false;
  const fishEl=$('#cookFish');
  function add(amount,x,y){
    if(done||!cookCtx)return;
    if(!started)started=performance.now();
    prog+=amount;
    const bar=$('#cookProg');if(bar)bar.style.width=Math.min(100,prog/target*100)+'%';
    if(fishEl)fishEl.style.filter=`brightness(${1+Math.min(.25,prog/target*.25)}) saturate(${1+Math.min(.3,prog/target*.3)})`;
    const now=performance.now();
    if(now-lastSnd>90){lastSnd=now;noiseBurst(.07,.1,2600)}
    if(x!=null){
      const fx=$('#cookFx'),r=stage.getBoundingClientRect();
      const d=document.createElement('span');d.className='cookSpark';
      d.style.left=(x-r.left)+'px';d.style.top=(y-r.top)+'px';
      fx.appendChild(d);setTimeout(()=>d.remove(),600);
    }
    if(prog>=target){
      done=true;cleanup();
      const sec=(performance.now()-started)/1000;
      cookStepDone(sec<=3?100:sec>=8?40:100-(sec-3)/5*60);
    }
  }
  function onDown(e){e.preventDefault();down=true;lastX=e.clientX;lastY=e.clientY;add(70,e.clientX,e.clientY)}
  function onMove(e){
    if(!down)return;
    const d=Math.hypot(e.clientX-lastX,e.clientY-lastY);
    lastX=e.clientX;lastY=e.clientY;
    if(d>2)add(d,e.clientX,e.clientY);
  }
  function onUp(){down=false}
  function cleanup(){
    stage.removeEventListener('pointerdown',onDown);
    stage.removeEventListener('pointermove',onMove);
    window.removeEventListener('pointerup',onUp);
    stage.style.touchAction='';stage.style.cursor='';
  }
  if(cookCtx)cookCtx.cleanup=cleanup;
  stage.addEventListener('pointerdown',onDown);
  stage.addEventListener('pointermove',onMove);
  window.addEventListener('pointerup',onUp);
  cookLater(()=>{if(!done&&cookCtx&&cookStep===0){done=true;cleanup();cookStepDone(prog/target*45)}},12000);
}
/* 工程2a：刺身の切り方。3回、真ん中で切る */
function cookStepCut(){
  let cuts=0;const scores=[];
  $('#cookBody').innerHTML=`
    <p class="dim" style="font-size:.9rem">包丁を入れるタイミングで「切る！」。真ん中の金色ほど切り口がきれい。あと<span id="cookCutsLeft">3</span>回。</p>
    <div style="position:relative;height:1.6rem;border-radius:99px;overflow:hidden;background:linear-gradient(90deg,#5b3a2a,#8a6a3a 25%,#3f9152 38%,#3f9152 62%,#8a6a3a 75%,#5b3a2a);box-shadow:inset 0 2px 6px rgba(0,0,0,.5)">
      <div style="position:absolute;left:46%;width:8%;top:0;bottom:0;background:linear-gradient(180deg,#f4c95f,#c99634)"></div>
      <div id="cookMark" style="position:absolute;top:-2px;bottom:-2px;width:6px;margin-left:-3px;border-radius:99px;background:#fff;box-shadow:0 0 10px rgba(255,255,255,.9);left:0%"></div>
    </div>
    <button class="btn btnRed btnBlock" style="margin-top:.75rem;padding:1rem;font-size:1.125rem" onclick="cookCut()">切る！</button>`;
  cookPos=0;cookDir=1;
  cookTimer=setInterval(()=>{
    cookPos+=cookDir*(2.6+cuts*.7);
    if(cookPos>=100){cookPos=100;cookDir=-1}
    if(cookPos<=0){cookPos=0;cookDir=1}
    const mk=$('#cookMark');if(mk)mk.style.left=cookPos+'%';
  },30);
  window.cookCut=function(){
    if(!cookCtx||cookStep!==1||cuts>=3)return;
    const d=Math.abs(cookPos-50);
    scores.push(Math.max(0,100-d*2.2));cuts++;
    sfx(1900,.06,'square',.14);noiseBurst(.09,.18,3200);
    if(S.vibe&&navigator.vibrate)navigator.vibrate(25);
    const fx=$('#cookFx');
    if(fx){const line=document.createElement('span');line.className='cookCutLine';
      line.style.left=(38+cuts*9)+'%';fx.appendChild(line)}
    const left=$('#cookCutsLeft');if(left)left.textContent=3-cuts;
    if(cuts>=3)cookStepDone(scores.reduce((a,b)=>a+b,0)/3);
  };
}
/* 工程2b：火加減。長押しで熱を入れて金色の帯で離す。入れすぎると焦げる */
function cookStepHeat(){
  const m=cookCtx.dish.method;
  const center=62+Math.random()*16;
  $('#cookBody').innerHTML=`
    <p class="dim" style="font-size:.9rem">ボタンを長押しして火を入れ、金色の帯で離そう。入れすぎると焦げる。</p>
    <div style="position:relative;height:1.6rem;border-radius:99px;overflow:hidden;background:linear-gradient(90deg,#3a4a5b,#8a6a3a 55%,#c95a2a 85%,#5b2a1a);box-shadow:inset 0 2px 6px rgba(0,0,0,.5)">
      <div style="position:absolute;left:${center-11}%;width:22%;top:0;bottom:0;background:rgba(63,145,82,.75)"></div>
      <div style="position:absolute;left:${center-4}%;width:8%;top:0;bottom:0;background:linear-gradient(180deg,#f4c95f,#c99634)"></div>
      <div id="cookHeat" style="position:absolute;left:0;top:0;bottom:0;width:0%;background:linear-gradient(90deg,rgba(255,180,80,.0),rgba(255,120,40,.85))"></div>
      <div id="cookMark" style="position:absolute;top:-2px;bottom:-2px;width:6px;margin-left:-3px;border-radius:99px;background:#fff;box-shadow:0 0 10px rgba(255,255,255,.9);left:0%"></div>
    </div>
    <button id="cookHoldBtn" class="btn btnRed btnBlock" style="margin-top:.75rem;padding:1rem;font-size:1.125rem;touch-action:none;user-select:none;-webkit-user-select:none">${m==='塩焼き'?'焼く（長押し）':'揚げる（長押し）'}</button>`;
  let heat=0,holding=false,done=false,lastT=0,steamAcc=0;
  const fishEl=$('#cookFish');
  function judge(){
    if(done)return;done=true;
    const d=Math.abs(heat-center);
    cookStepDone(heat>=100?15:Math.max(0,100-d*3.2));
  }
  function frame(t){
    if(done||!cookCtx)return;
    if(holding){
      const dt=Math.min(50,t-(lastT||t))/1000;lastT=t;
      heat+=dt*(16+heat*.55)*(1+Math.sin(t/90)*.12);
      const mk=$('#cookMark'),bar=$('#cookHeat');
      if(mk)mk.style.left=Math.min(100,heat)+'%';
      if(bar)bar.style.width=Math.min(100,heat)+'%';
      if(fishEl)fishEl.style.filter=`sepia(${Math.min(.65,heat/130)}) saturate(${1+heat/220}) brightness(${1-Math.max(0,heat-85)/160})`;
      steamAcc+=dt;
      if(steamAcc>.45){steamAcc=0;cookSteam(2);noiseBurst(.3,.14,1500+heat*14)}
      if(heat>=100){judge();return}
    }else lastT=t;
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
  const btn=$('#cookHoldBtn');
  const start=e=>{e.preventDefault();if(!holding){holding=true;noiseBurst(.4,.2,1200)}};
  const end=e=>{if(holding){holding=false;judge()}};
  btn.addEventListener('pointerdown',start);
  btn.addEventListener('pointerup',end);
  btn.addEventListener('pointerleave',end);
  btn.addEventListener('pointercancel',end);
  btn.addEventListener('keydown',e=>{if((e.key===' '||e.key==='Enter')&&!e.repeat)start(e)});
  btn.addEventListener('keyup',e=>{if(e.key===' '||e.key==='Enter')end(e)});
  cookLater(()=>{if(!done&&cookCtx&&cookStep===1)judge()},15000);
}
/* 工程2c：煮込み。温度を緑の帯に保つ。タップで火を強める */
function cookStepSimmer(){
  $('#cookBody').innerHTML=`
    <p class="dim" style="font-size:.9rem">煮込み中。温度が下がっていくので、タップで火を強めて緑の帯に保とう。</p>
    <div style="position:relative;height:1.6rem;border-radius:99px;overflow:hidden;background:linear-gradient(90deg,#3a4a5b,#8a6a3a 55%,#c95a2a 85%,#5b2a1a);box-shadow:inset 0 2px 6px rgba(0,0,0,.5)">
      <div style="position:absolute;left:55%;width:20%;top:0;bottom:0;background:rgba(63,145,82,.75)"></div>
      <div style="position:absolute;left:62%;width:6%;top:0;bottom:0;background:linear-gradient(180deg,#f4c95f,#c99634)"></div>
      <div id="cookMark" style="position:absolute;top:-2px;bottom:-2px;width:6px;margin-left:-3px;border-radius:99px;background:#fff;box-shadow:0 0 10px rgba(255,255,255,.9);left:50%"></div>
    </div>
    <div style="height:.55rem;border-radius:99px;overflow:hidden;background:rgba(255,255,255,.12);margin-top:.5rem">
      <div id="cookSimmerTime" style="height:100%;width:100%;background:linear-gradient(90deg,#f4c95f,#c99634)"></div>
    </div>
    <button class="btn btnRed btnBlock" style="margin-top:.75rem;padding:1rem;font-size:1.125rem" onclick="cookStoke()">火を強める</button>`;
  let temp=50,elapsed=0,scoreAcc=0,done=false;const total=4.5;
  window.cookStoke=function(){
    if(!cookCtx||cookStep!==1||done)return;
    temp=Math.min(100,temp+7);
    noiseBurst(.18,.14,700);cookSteam(1);
  };
  cookTimer=setInterval(()=>{
    if(done||!cookCtx)return;
    const dt=.05;elapsed+=dt;
    temp-=dt*(8.5+Math.random()*3);
    temp=Math.max(0,Math.min(100,temp));
    scoreAcc+=dt*(temp>=62&&temp<=68?1:temp>=55&&temp<=75?.75:.15);
    const mk=$('#cookMark');if(mk)mk.style.left=temp+'%';
    const tb=$('#cookSimmerTime');if(tb)tb.style.width=Math.max(0,(1-elapsed/total)*100)+'%';
    if(Math.random()<.14){noiseBurst(.12,.08,500);cookSteam(1)}
    if(elapsed>=total){done=true;cookStepDone(scoreAcc/total*100)}
  },50);
}
/* 工程3：仕上げ・盛り付けのタイミング */
function cookStepFinish(){
  const m=cookCtx.dish.method;
  $('#cookBody').innerHTML=`
    <p class="dim" style="font-size:.9rem">${m==='刺身'?'盛り付けのタイミング。真ん中の金色で止めよう。':'仕上げのタイミング。真ん中の金色で止めよう。'}</p>
    <div style="position:relative;height:1.6rem;border-radius:99px;overflow:hidden;background:linear-gradient(90deg,#5b3a2a,#8a6a3a 25%,#3f9152 38%,#3f9152 62%,#8a6a3a 75%,#5b3a2a);box-shadow:inset 0 2px 6px rgba(0,0,0,.5)">
      <div style="position:absolute;left:46%;width:8%;top:0;bottom:0;background:linear-gradient(180deg,#f4c95f,#c99634)"></div>
      <div id="cookMark" style="position:absolute;top:-2px;bottom:-2px;width:6px;margin-left:-3px;border-radius:99px;background:#fff;box-shadow:0 0 10px rgba(255,255,255,.9);left:0%"></div>
    </div>
    <button class="btn btnGold btnBlock" style="margin-top:.75rem;padding:1rem;font-size:1.125rem" onclick="cookFinishTap()">${m==='刺身'?'盛り付ける！':'ここで仕上げる！'}</button>`;
  cookPos=0;cookDir=1;
  cookTimer=setInterval(()=>{
    cookPos+=cookDir*2.8;
    if(cookPos>=100){cookPos=100;cookDir=-1}
    if(cookPos<=0){cookPos=0;cookDir=1}
    const mk=$('#cookMark');if(mk)mk.style.left=cookPos+'%';
  },30);
  window.cookFinishTap=function(){
    if(!cookCtx||cookStep!==2)return;
    cookSteam(4);
    cookStepDone(Math.max(0,100-Math.abs(cookPos-50)*2.4));
  };
}
function cancelCook(){
  cookClearTimers();cookBusy=false;
  if(cookCtx&&cookCtx.cleanup)cookCtx.cleanup();
  const from=cookCtx&&cookCtx.from,prevHTML=cookCtx&&cookCtx.prevHTML;cookCtx=null;cookDone=null;
  if(from==='tank'){show('tank');renderTank()}
  else if(pending){$('#catchBody').innerHTML=prevHTML;show('catch')}
}
function finishCook(){
  if(!cookCtx||cookDone)return;
  cookClearTimers();
  const total=cookScores[0]*.25+cookScores[1]*.45+cookScores[2]*.30;
  const grade=total>=88?['極上',1.35,15]:total>=70?['上手',1.22,12]:total>=48?['普通',1.12,10]:['いまいち',1.04,10];
  const sellPrice=Math.max(0,Math.round(cookCtx.price*grade[1])-cookCtx.cost);
  cookDone={grade:grade[0],mult:grade[1],buffCasts:grade[2],sellPrice};
  S.recipes=S.recipes||{};
  const rec=S.recipes[cookCtx.fish.id]||{count:0,best:'普通'};
  rec.count++;
  const rank={'焦げ気味':0,'いまいち':0,'普通':1,'上手':2,'極上':3};
  if(rank[grade[0]]>(rank[rec.best]??1))rec.best=grade[0];
  S.recipes[cookCtx.fish.id]=rec;
  S.achStats=S.achStats||{};S.achStats.cooks=(S.achStats.cooks||0)+1;
  if(grade[0]==='極上'){S.achFlags=S.achFlags||{};S.achFlags.cookPerfect=1}
  save();
  const buff=BUFF_BY_METHOD[cookCtx.dish.method];
  const names=cookStepNames(cookCtx.dish.method);
  const breakdown=names.map((n,i)=>`${n} ${Math.round(cookScores[i])}点`).join('・');
  $('#catchBody').innerHTML=`
    <h2 class="screenTitle font-mincho">${grade[0]}！</h2>
    <div class="fishArt ${cookCtx.fish.boss?'boss-frame bossGlowFx':''}" style="position:relative;margin-top:1rem;padding:1rem;border-radius:1.5rem;overflow:hidden">${fishImgHTML(cookCtx.fish)}<div id="cookFx" aria-hidden="true" style="position:absolute;inset:0;pointer-events:none"></div></div>
    <h3 class="font-mincho" style="margin:.5rem 0;font-size:1.75rem;font-weight:900">${cookCtx.dish.name}</h3>
    <p class="dim" style="font-size:.875rem;margin:.25rem 0">${breakdown}（総合 ${Math.round(total)}点）</p>
    <p>評価「${grade[0]}」で売値×${grade[1].toFixed(2)}（材料費 ${yen(cookCtx.cost)} を引いて <b class="gold">${yen(sellPrice)}</b>）</p>
    <p class="dim" style="font-size:.875rem">食べると「${buff[1]}」バフが${grade[2]}投ぶん付く（重ねがけはできず、新しいバフで上書き）。レシピ図鑑 ${Object.keys(S.recipes).length}/${FISH.length} 種。</p>
    <button class="btn btnGold btnBlock" style="padding:1rem;font-size:1.125rem" onclick="sellCooked()">料理を売る（${yen(sellPrice)}）</button>
    <button class="btn btnGreen btnBlock" style="margin-top:.5rem;padding:1rem;font-size:1.125rem" onclick="eatCooked()">食べて強くなる（バフ${grade[2]}投）</button>`;
  cookSteam(8);
  if(grade[0]==='極上'){fanfare(true,false);confettiFx(40)}
  if(typeof checkAchievements==='function')checkAchievements();
}
function consumeCooked(){
  if(!cookCtx)return null;
  const ctx=cookCtx;cookCtx=null;cookDone=null;
  if(ctx.from==='catch')pending=null;
  else if(ctx.tankIndex>=0){S.tank.splice(ctx.tankIndex,1);tankSel=Math.max(0,Math.min(tankSel,S.tank.length-1))}
  return ctx;
}
function afterCook(ctx){
  save();
  if(ctx.from==='tank'){show('tank');renderTank()}
  else{show('fishing');setPhase('idle');updateHUD();
    if(casts<=0){session=null;toast('釣行終了')}else $('#msg').textContent=targetHint()}
}
function sellCooked(){
  if(!cookCtx||!cookDone)return;
  const price=cookDone.sellPrice;
  const ctx=consumeCooked();
  S.money+=price;
  S.history.unshift({label:ctx.dish.name+'（料理）',amount:price,at:Date.now()});
  toast(ctx.dish.name+'を'+yen(price)+'で売った');
  afterCook(ctx);
}
function eatCooked(){
  if(!cookCtx||!cookDone)return;
  const castsN=cookDone.buffCasts;
  const ctx=consumeCooked();
  const buff=BUFF_BY_METHOD[ctx.dish.method];
  S.buff={kind:buff[0],casts:castsN,label:buff[1]};
  toast(ctx.dish.name+'を食べた。'+buff[1]+'（'+castsN+'投）');
  afterCook(ctx);
}
function sellPending(auto){
  if(!pending)return;
  S.money+=pending.price;
  S.history.unshift({label:pending.fish.name+' '+pending.size.toFixed(1)+'cm',amount:pending.price,at:Date.now()});
  save();pending=null;
  if(!auto){show('fishing');setPhase('idle');updateHUD();
    if(casts<=0){session=null;toast('釣行終了')}else $('#msg').textContent=targetHint()}
}
function tankPending(){
  if(S.tank.length>=S.tankCap)return toast('水槽がいっぱい');
  S.achFlags=S.achFlags||{};S.achFlags.tank=1;
  S.tank.push({id:pending.fish.id,size:pending.size,caughtSize:pending.size,base:pending.price,at:Date.now(),spot:curSpot.name});
  save();pending=null;show('fishing');setPhase('idle');updateHUD();
  if(casts>0)$('#msg').textContent=targetHint();
}
/* ================= 釣具屋 / 装備 ================= */
let shopCat='rod',equipCat='rod';
const SHOP_TABS=[['rod','竿'],['reel','リール'],['line','糸'],['flyrod','フライロッド'],['tackle','餌・ルアー・毛バリ']];
function tabsHTML(cat,fn,counts){
  const tabs=fn==='renderEquip'?SHOP_TABS.map(([k,l])=>[k,k==='flyrod'?'フライ':l]):SHOP_TABS;
  return `<div class="tabs" role="tablist" aria-label="${fn==='renderShop'?'商品カテゴリ':'装備のカテゴリ'}">${tabs.map(([k,label])=>{
    const n=counts?GEAR.filter(g=>g.cat===k&&S.owned.includes(g.id)).length:null;
    return `<button role="tab" aria-selected="${k===cat}" ${counts?`aria-label="${label}（${n}点）"`:''} class="${k===cat?'on':'glass-panel'}" onclick="${fn}('${k}')">${label}${counts?`<span style="margin-left:.375rem;font-size:.75rem;font-weight:700;opacity:.8">${n}点</span>`:''}</button>`}).join('')}</div>`;
}
function waterBadge(g){
  if(g.cat==='line')return['全水域','#7a5a1e'];
  if(g.cat==='flyrod'||tackleKindOf(g)==='kebari')return['渓流専用','#2e7d5b'];
  return['湖・海用','#2b5f8a'];
}
function badgesHTML(g,small){
  const owned=S.owned.includes(g.id),equipped=S.equip[g.cat]===g.id,[wl,wc]=waterBadge(g);
  const fs=small?'11px':'.75rem';
  return `<div class="badgeRow" style="gap:${small?'.375rem':'.5rem'}">
    <span class="badge glass-chip" style="font-size:${fs}">${g.maker}</span>
    <span class="badge badgeRank" style="font-size:${fs}">${RANK_LABEL[g.rank]}ランク</span>
    <span class="badge badgeWater" style="font-size:${fs};background:${wc}">${wl}</span>
    ${equipped?`<span class="badge badgeGold" style="font-size:${fs}">装備中</span>`:owned&&small!==true?`<span class="badge glass-chip" style="font-size:${fs};font-weight:700">所持</span>`:''}
    ${(S.dur[g.id]??100)<=0&&owned?`<span class="badge" style="font-size:${fs};background:#d64533;color:#fff">壊れている</span>`:''}
  </div>`;
}
function statsHTML(g){
  return itemStats(g).map(([label,v])=>`<div class="statBar"><span class="lab">${label}</span><div class="bar"><i style="width:${v*10}%"></i></div><span class="val">${v}</span></div>`).join('');
}
function itemStats(g){
  const s=g.stats;
  if(g.cat==='rod'||g.cat==='flyrod')return[['糸の強さ・粘り',s.power],['感度',s.sensitivity],[g.cat==='flyrod'?'キャスト精度':'飛距離',s.cast]];
  if(g.cat==='reel')return[['ドラグ滑らかさ',s.drag],['巻き速度',s.retrieve]];
  if(g.cat==='tackle')return[['集魚・レア率',s.lure]];
  return[['強さ（切れにくさ）',s.power],['感度',s.sensitivity],['飛距離',s.cast]];
}
function durabilityHTML(g){
  if(g.cat==='tackle')return'';
  const d=S.dur[g.id]??100,broken=d<=0,low=d<50;
  return `<div style="margin-top:.5rem"><p style="margin:0;font-size:11px;font-weight:700;color:${broken?'#ff7a66':low?'#e8b44a':'var(--dim)'}">耐久 ${d}/100${broken?'・壊れている（装備不可）':low?'・性能低下中':''}</p>
  <div class="bar durBar ${broken?'broken':low?'low':''}" style="margin-top:.125rem"><i style="width:${Math.max(0,Math.min(100,d))}%"></i></div></div>`;
}
function repairCost(g){
  const wearV=Math.max(0,100-(S.dur[g.id]??100));
  return wearV===0?0:Math.max(300,Math.round(g.price*0.0025*wearV/10)*10);
}
/* 修理ボタン（釣具屋・装備画面共通）。fromは修理後の再描画先。
   費用はrepairCost、修理チケットがあれば無料修理ボタンも出す。 */
function repairBtnHTML(g,from){
  if(!S.owned.includes(g.id)||g.cat==='tackle'||(S.dur[g.id]??100)>=100)return'';
  return `<button class="btn" style="background:#2e9a6c;color:#fff;padding:.625rem 1rem" ${S.money<repairCost(g)?'disabled':''} aria-label="${esc(g.fullName)}を${yen(repairCost(g))}で修理する" onclick="repair('${g.id}',false,'${from}')">修理 ${yen(repairCost(g))}</button>`
    +(S.repairTickets>0?`<button class="btn" style="background:rgba(46,154,108,.18);border:1px solid #2e9a6c;color:#7fd8b2;padding:.625rem 1rem" aria-label="修理チケットを使って${esc(g.fullName)}を無料で修理する" onclick="repair('${g.id}',true,'${from}')">修理チケットで無料（残り${S.repairTickets}枚）</button>`:'');
}
/* 装備の売却：売値は定価の70%×耐久率（10円単位切り捨て）。
   餌・ルアー・毛バリは耐久がないので70%。入門セット（初期配布）は売れない。 */
let sellConfirm=null;
function sellable(g){return g.price>0&&!STARTERS.includes(g.id)}
function sellPrice(g){
  const d=g.cat==='tackle'?100:Math.max(0,Math.min(100,S.dur[g.id]??100));
  return Math.floor(g.price*0.7*d/100/10)*10;
}
function sellBtnHTML(g,mode2){
  if(!S.owned.includes(g.id)||!sellable(g))return'';
  if(S.equip[g.cat]===g.id)
    return`<button class="btn glass-chip" style="padding:.625rem 1rem;color:var(--dim);opacity:.6" disabled title="装備中は売れない。外してから売ろう">売る（装備中）</button>`;
  return`<button class="btn" style="background:rgba(214,69,51,.12);border:1px solid rgba(214,69,51,.6);color:#ffb199;padding:.625rem 1rem" aria-label="${esc(g.fullName)}を${yen(sellPrice(g))}で売る" onclick="askSell('${g.id}','${mode2}')">売る ${yen(sellPrice(g))}</button>`;
}
function sellConfirmHTML(g,mode2){
  if(!sellConfirm||sellConfirm.id!==g.id||sellConfirm.mode!==mode2)return'';
  const d=g.cat==='tackle'?null:Math.max(0,Math.min(100,S.dur[g.id]??100));
  return`<div style="margin-top:.75rem;border:1px solid #d64533;border-radius:1rem;background:#1d0d0a;padding:.875rem">
    <p style="margin:0;font-weight:700;font-size:.875rem">${esc(g.fullName)}を${yen(sellPrice(g))}で売る？${d!==null?`（耐久 ${d}/100、売値は定価の70%×耐久率）`:''}この操作は取り消せない。</p>
    <div style="display:flex;gap:.5rem;margin-top:.625rem">
      <button class="btn" style="flex:1;background:#d64533;color:#fff;padding:.625rem" onclick="sellGear('${g.id}','${mode2}')">売る</button>
      <button class="btn glass-chip" style="flex:1;padding:.625rem" onclick="sellConfirm=null;${mode2==='shop'?'renderShop(shopCat)':'renderEquip(equipCat)'}">やめる</button>
    </div></div>`;
}
function askSell(id,mode2){
  sellConfirm={id,mode:mode2};
  if(mode2==='shop')renderShop(shopCat);else renderEquip(equipCat);
}
function sellGear(id,mode2){
  const g=gear(id);
  sellConfirm=null;
  if(!g||!S.owned.includes(id))return toast('持っていない装備');
  if(!sellable(g))return toast('入門セットは売れない');
  if(S.equip[g.cat]===id)return toast('装備中は売れない。外してから売ろう');
  const price=sellPrice(g);
  const d=g.cat==='tackle'?null:Math.max(0,Math.min(100,S.dur[id]??100));
  S.owned=S.owned.filter(x=>x!==id);
  delete S.dur[id];
  S.money+=price;
  S.history.unshift({label:g.fullName+'を売却'+(d!==null?'（耐久'+d+'/100）':''),amount:price,at:Date.now()});
  save();
  if(mode2==='shop')renderShop(shopCat);else renderEquip(equipCat);
  toast(g.fullName+'を'+yen(price)+'で売った');
}
function itemCardHTML(g,mode2){
  const owned=S.owned.includes(g.id),equipped=S.equip[g.cat]===g.id,locked=!owned&&!rankUnlocked(g.rank);
  const broken=(S.dur[g.id]??100)<=0;
  let action='';
  const repairBtn=repairBtnHTML(g,mode2);
  if(mode2==='shop'){
    if(equipped)action=`<span class="badge glass-chip" style="padding:.625rem 1.25rem;color:var(--dim)">装備中</span>`;
    else if(owned)action=`<button class="btn" style="background:var(--accent);color:#fff;padding:.625rem 1.25rem;${broken?'opacity:.5':''}" ${broken?'disabled':''} aria-label="${esc(g.fullName)}を装備する" onclick="equipItem('${g.id}')">${broken?'壊れていて装備不可':'装備する'}</button>`;
    else if(locked)action=`<button class="btn" style="background:#3d5a6b;color:var(--dim);padding:.625rem 1.25rem;opacity:1" disabled>未解放</button>`;
    else action=`<button class="btn" style="background:var(--gold);color:#3a2a08;padding:.625rem 1.25rem;${S.money<g.price?'opacity:.55':''}" ${S.money<g.price?'disabled':''} onclick="buy('${g.id}')">${S.money<g.price?'あと '+yen(g.price-S.money):'購入して装備'}</button>`;
  }else{
    action=equipped?`<span class="badge glass-chip" style="padding:.625rem 1.25rem;color:var(--dim)">装備中</span>`
      :`<button class="btn" style="background:var(--accent);color:#fff;padding:.625rem 1.25rem;${broken?'opacity:.5':''}" ${broken?'disabled':''} aria-label="${esc(g.fullName)}を装備する" onclick="equipItem('${g.id}')">${broken?'壊れていて装備不可':'装備する'}</button>`;
  }
  return `<article class="itemCard glass-panel ${mode2==='equip'?'equipCard':''}" style="${equipped?'border-color:var(--gold)':''}">
    ${itemArtHTML(g)}
    <div class="itemBody">
      ${badgesHTML(g,mode2==='equip')}
      <h4 class="font-mincho" style="font-weight:900">${esc(g.name)}</h4>
      <p class="dim" style="margin:.25rem 0 0;font-size:.875rem;line-height:1.43">${esc(g.target)}。${esc(g.desc)}</p>
      <div style="margin-top:.5rem">${statsHTML(g)}</div>
      ${owned?durabilityHTML(g):''}
      ${locked?`<p style="margin:.5rem 0 0;border-radius:1rem;background:rgba(42,33,16,.7);padding:.5rem .75rem;font-size:.875rem;font-weight:700;color:var(--gold)">🔒 まだ買えない装備。${unlockHint(g.rank)}</p>`:''}
      <div style="margin-top:.75rem;display:flex;align-items:center;gap:.5rem;flex-wrap:wrap">
        ${mode2==='shop'?`<span style="font-size:1.125rem;font-weight:900;color:var(--gold)">${g.price===0?'入門セット':yen(g.price)}</span>`:''}
        <span style="margin-left:auto;display:flex;gap:.5rem;flex-wrap:wrap">${repairBtn}${sellBtnHTML(g,mode2)}${action}</span>
      </div>
      ${sellConfirmHTML(g,mode2)}
    </div></article>`;
}
function renderShop(cat){
  shopCat=cat;
  const list=GEAR.filter(g=>g.cat===cat).sort((a,b)=>a.price-b.price);
  $('#shop').innerHTML=`
  <div class="shopBanner"><img src="${A('assets/shop-interior.webp')}" alt="竿の棚とリールのショーケース、ルアーの壁が並ぶ釣具店の店内"><div class="shade"></div>
    <div class="in"><h2 class="screenTitle screen-title font-mincho" style="text-shadow:0 2px 14px rgba(2,12,24,.8)">釣具屋</h2>
    <p style="margin:.25rem 0 0;font-size:.875rem;color:#d7e8f0">所持金 <b class="gold">${yen(S.money)}</b>。入門から旗艦まで、実勢価格帯のラインナップ。買った装備はすぐ性能に反映される。</p></div>
  </div>
  ${gachaPanelHTML()}
  ${tabsHTML(cat,'renderShop')}
  <div class="grid gridShop">${list.map(g=>itemCardHTML(g,'shop')).join('')}</div>
  <div class="glass-panel panel" style="margin-top:2rem;border-radius:1.5rem">
    <h3 class="font-mincho" style="margin:0;font-size:1.25rem;font-weight:900">収支履歴</h3>
    ${S.history.length?S.history.map(h=>{
      const label=typeof h==='string'?h:h.label,amount=typeof h==='string'?null:h.amount;
      const when=h.at?new Date(h.at):null;
      return `<div class="histRow"><span style="min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(label)}${when?` <span class="when">${when.getMonth()+1}/${when.getDate()} ${String(when.getHours()).padStart(2,'0')}:${String(when.getMinutes()).padStart(2,'0')}</span>`:''}</span>${amount!==null?`<b style="color:${amount>=0?'#3fae8c':'#ff7a66'}">${amount>=0?'+':'−'}${yen(Math.abs(amount))}</b>`:''}</div>`}).join('')
      :'<p class="sub">まだ入出金がない。魚を売ったり道具を買ったりするとここに残る。</p>'}
  </div>
  ${resetPanelHTML('shop')}`;
  renderHead();
}
function buy(id){
  const g=gear(id);
  if(S.money<g.price)return toast('お金が足りない');
  if(!rankUnlocked(g.rank))return toast('まだ解放されていないランク');
  S.money-=g.price;S.owned.push(id);S.equip[g.cat]=id;
  S.history.unshift({label:g.fullName+'を購入',amount:-g.price,at:Date.now()});
  save();renderShop(g.cat);toast('購入して装備した！');
}
function repair(id,useTicket,from){
  const g=gear(id),c=repairCost(g);
  const rerender=()=>{
    if(from==='equip'){renderEquip(equipCat);return}
    if(typeof from==='string'&&from.startsWith('picker:')){
      const[,key,cat]=from.split(':');
      renderEquip(equipCat);openSetPicker(key,cat);return;
    }
    renderShop(g.cat);
  };
  if(useTicket){
    if(!(S.repairTickets>0))return toast('修理チケットがない');
    S.repairTickets--;S.dur[id]=100;
    S.history.unshift({label:g.fullName+'を修理（修理チケット使用）',amount:0,at:Date.now()});
    save();rerender();toast('修理チケットで無料修理した（残り'+S.repairTickets+'枚）');
    return;
  }
  if(S.money<c)return toast('お金が足りない');
  S.money-=c;S.dur[id]=100;
  S.history.unshift({label:g.fullName+'を修理',amount:-c,at:Date.now()});
  save();rerender();toast('修理した');
}
/* ================= 装備ガチャ =================
   1回¥3,000／10連¥27,000。排出は解放済みランクのみ（入門セット除く）。
   高ランクは出にくい設定。定価購入が確実、ガチャは運試し。
   被りは修理チケット1枚に変換（修理が無料になる）。
   10連は10個目が保証枠で、上級ランク以上が1個確定する
   （上級が未解放の間は、解放済みで一番上のランクが確定）。
   保証枠の中身は通常の上級以上の比率通り（上級が大半、旗艦・マグロは稀）。 */
const GACHA_RATES={1:88,2:9.5,3:2,4:0.45,5:0.05};
const gachaPool=rank=>GEAR.filter(g=>g.rank===rank&&g.price>0);
const gachaUnlockedRanks=()=>[1,2,3,4,5].filter(r=>rankUnlocked(r)&&gachaPool(r).length);
function gachaRates(){
  const ranks=gachaUnlockedRanks();
  const total=ranks.reduce((a,r)=>a+GACHA_RATES[r],0);
  return ranks.map(r=>({rank:r,pct:GACHA_RATES[r]/total*100}));
}
/* 10連保証枠：上級（3）以上。未解放なら解放済みの最高ランクまで下げる。 */
function gachaGuarantee(){
  const ranks=gachaUnlockedRanks();
  const threshold=Math.min(3,Math.max(...ranks));
  const gr=ranks.filter(r=>r>=threshold);
  const total=gr.reduce((a,r)=>a+GACHA_RATES[r],0);
  return {threshold,rates:gr.map(r=>({rank:r,pct:GACHA_RATES[r]/total*100}))};
}
function gachaPanelHTML(){
  const fmtPct=pct=>pct>=10?pct.toFixed(0):pct.toFixed(pct<1?2:1);
  const rates=gachaRates().map(({rank,pct})=>`${RANK_LABEL[rank]} ${fmtPct(pct)}%`).join(' ／ ');
  const locked=[1,2,3,4,5].filter(r=>!rankUnlocked(r));
  const guarantee=gachaGuarantee();
  const guaranteeRates=guarantee.rates.map(({rank,pct})=>`${RANK_LABEL[rank]} ${fmtPct(pct)}%`).join(' ／ ');
  const guaranteeText=guarantee.threshold>=3
    ?`10連は10個目が<b>上級ランク以上確定</b>（保証枠の内訳：${guaranteeRates}）。`
    :guarantee.threshold===2
      ?`10連は10個目が<b>中級ランク確定</b>（今の解放状況で一番上のランク。上級が解放されると上級以上確定になる）。`
      :`10連は10個目が、解放済みで一番上のランク確定（今は入門のみ解放中なので入門。中級が解放されると中級確定、上級が解放されると上級以上確定になる）。`;
  return `<div class="glass-panel panel" style="margin-top:1rem;border-radius:1.5rem;border-color:rgba(232,180,74,.45)">
    <div style="display:flex;align-items:baseline;justify-content:space-between;gap:.5rem;flex-wrap:wrap">
      <h3 class="font-mincho" style="margin:0;font-size:1.25rem;font-weight:900">装備ガチャ</h3>
      <span class="badge badgeGold" style="font-size:.75rem">修理チケット ${S.repairTickets}枚</span>
    </div>
    <p class="sub" style="margin-top:.375rem">竿・リール・糸・フライロッド・餌ルアー毛バリからランダムで1点。高ランクほど出にくいので、欲しい装備は定価で買う方が確実。こちらは運試し用。すでに持っている装備が出たら、修理が無料になる<b style="color:var(--gold)">修理チケット</b>1枚に変わる。</p>
    <p style="margin:.5rem 0 0;font-size:.8125rem;font-weight:700;color:#bfe3f2">排出率（今の解放状況）：${rates}<br><span style="color:var(--gold)">${guaranteeText}</span><br><span style="color:var(--dim)">同ランク内は均等。${locked.length?`未解放の${locked.map(r=>RANK_LABEL[r]).join('・')}ランクは出ない（解放すると排出対象になる）。`:''}入門セットは出ない。</span></p>
    <div style="display:flex;gap:.5rem;margin-top:.75rem;flex-wrap:wrap">
      <button class="btn" style="flex:1;min-width:8rem;background:var(--accent);color:#fff;padding:.875rem;${S.money<3000?'opacity:.55':''}" ${S.money<3000?'disabled':''} onclick="gacha(1)">${S.money<3000?'あと '+yen(3000-S.money):'1回 '+yen(3000)}</button>
      <button class="btn" style="flex:1;min-width:8rem;background:var(--gold);color:#3a2a08;padding:.875rem;${S.money<27000?'opacity:.55':''}" ${S.money<27000?'disabled':''} onclick="gacha(10)">${S.money<27000?'あと '+yen(27000-S.money):'10連 '+yen(27000)+'（1回分お得）'}</button>
    </div>
  </div>`;
}
function gachaPick(rates){
  let x=Math.random()*100,rank=rates[rates.length-1].rank;
  for(const r of rates){if(x<r.pct){rank=r.rank;break}x-=r.pct}
  const pool=gachaPool(rank);
  return pool[Math.floor(Math.random()*pool.length)];
}
const gachaDraw=()=>gachaPick(gachaRates());
const gachaDrawGuaranteed=()=>gachaPick(gachaGuarantee().rates);
function gacha(n){
  const cost=n===10?27000:3000;
  if(S.money<cost)return toast('お金が足りない');
  S.money-=cost;
  const results=[];
  for(let i=0;i<n;i++){
    const g=(n===10&&i===n-1)?gachaDrawGuaranteed():gachaDraw();
    if(S.owned.includes(g.id)){S.repairTickets++;results.push({g,dup:true})}
    else{S.owned.push(g.id);results.push({g,dup:false})}
  }
  const news=results.filter(r=>!r.dup),dups=n-news.length;
  S.achFlags=S.achFlags||{};S.achStats=S.achStats||{};S.achFlags.gacha=1;
  if(results.some(r=>r.g.rank>=4))S.achFlags.gachaFlagship=1;
  if(results.some(r=>r.g.rank>=5))S.achFlags.gachaMaguro=1;
  S.achStats.gachaEntry=(S.achStats.gachaEntry||0)+results.filter(r=>r.g.rank===1).length;
  S.history.unshift({label:'装備ガチャ'+(n===10?' 10連':'')+(n===1?'（'+results[0].g.fullName+(results[0].dup?'・被り→修理チケット':'')+'）':'（新規'+news.length+'点・修理チケット'+dups+'枚）'),amount:-cost,at:Date.now()});
  save();renderShop(shopCat);playGachaAnim(results,()=>showGachaResult(results));
}
/* ガチャ演出：カプセルが落ちて揺れ、レア度の色（入門=青/中級=銀/上級=金/旗艦・マグロ=虹）で光って開く。タップでスキップ。 */
const GACHA_COLORS={1:['#8fd0ff','#4facfe','#1d6fb8'],2:['#ffffff','#cfd8e3','#7d8ea3'],3:['#ffe9a8','#e8b44a','#a8741a'],4:null,5:null};
/* 被りの旗艦・マグロは虹で煽らない（金止まり）。新規の時だけ虹。 */
const gachaTeaseRank=r=>(r.dup&&r.g.rank>=4)?3:r.g.rank;
function playGachaAnim(results,done){
  if(document.querySelector('.gachaStage'))return done();
  const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
  const best=Math.max(...results.map(gachaTeaseRank));
  const stage=document.createElement('div');stage.className='gachaStage';
  stage.setAttribute('role','dialog');stage.setAttribute('aria-label','装備ガチャ演出中。タップでスキップ');
  const capSize=results.length===1?'8.5rem':'4.6rem';
  const caps=results.map((r,i)=>{
    const rank=gachaTeaseRank(r),c=GACHA_COLORS[rank],rb=rank>=4;
    const vars=rb?'--gc:#ffd76d':`--gcL:${c[0]};--gc:${c[1]};--gcD:${c[2]}`;
    return `<div class="gachaCapWrap" style="--cap:${capSize};${vars}"><div class="gachaAura ${rb?'rainbow':''}" style="animation-delay:${i*0.09+0.55}s,${i*0.09+0.55}s"></div><div class="gachaCapGlow ${rb?'rainbow':''}" style="animation-delay:${i*0.09+0.6}s"></div><div class="gachaCap ${rb?'rainbow':''}" style="animation-delay:${i*0.09}s"><div class="capHalf capTop"></div><div class="capHalf capBot"></div></div></div>`;
  }).join('');
  const bc=GACHA_COLORS[best];
  stage.innerHTML=`<div class="gachaBurst ${best>=4?'rainbow':''}" style="${bc?`--gc:${bc[1]}`:''}"></div><div class="gachaCapsRow">${caps}</div><div class="gachaMsg">${best>=4?'……！？':'開封中'}</div><div class="gachaSkip">タップでスキップ</div>`;
  document.body.appendChild(stage);
  const timers=[];let finished=false;
  const later=(ms,fn)=>timers.push(setTimeout(fn,reduced?Math.min(ms,60):ms));
  const vibe=p=>{if(S.vibe&&navigator.vibrate)navigator.vibrate(p)};
  /* 落下音（10連はパラパラ） */
  results.forEach((r,i)=>later(430+i*90,()=>{sfx(150+Math.random()*40,.12,'sine',.35);vibe(18)}));
  /* 溜め：揺れ＋ラトル */
  later(980,()=>{stage.classList.add('shaking');stage.querySelector('.gachaMsg').textContent=best>=3?'……！！':'……'});
  for(let i=0;i<6;i++)later(1000+i*105,()=>sfx(900+Math.random()*700,.05,'square',.07));
  later(1050,()=>vibe([25,45,25,45,25]));
  /* 開封：光の爆発＋火花＋ファンファーレ（レア度で音程） */
  later(1680,()=>{
    stage.classList.remove('shaking');stage.classList.add('opening');
    stage.querySelector('.gachaMsg').textContent=best>=4?'🌈 虹色！！':best===3?'金色だ！':best===2?'銀色！':'開いた！';
    const colors=best>=4?['#ff5f6d','#ffc371','#f9f871','#47e5bc','#4facfe','#c471f5']:best===3?['#ffe9a8','#e8b44a','#fff6d8']:best===2?['#ffffff','#cfd8e3','#9fc3d8']:['#8fd0ff','#4facfe','#dff2fb'];
    for(let i=0;i<30;i++){
      const sp=document.createElement('div');sp.className='gachaSpark';
      const ang=Math.random()*Math.PI*2,dist=90+Math.random()*190;
      sp.style.cssText=`background:${colors[i%colors.length]};box-shadow:0 0 10px ${colors[i%colors.length]};--sx:${Math.cos(ang)*dist}px;--sy:${Math.sin(ang)*dist-40}px`;
      stage.appendChild(sp);
    }
    const base=[523,587,698,880,1047][best-1];
    [1,1.25,1.5,2].forEach((m,i)=>later(i*95,()=>sfx(base*m,.34,'triangle',.32)));
    if(best>=4)[2.5,3].forEach((m,i)=>later(380+i*110,()=>sfx(base*m,.5,'triangle',.3)));
    vibe(best>=4?[60,40,60,40,140]:best===3?[50,40,90]:45);
  });
  const finish=()=>{if(finished)return;finished=true;timers.forEach(clearTimeout);stage.remove();done()};
  stage.addEventListener('pointerdown',finish);
  later(2450,finish);
}
function showGachaResult(results){
  let ov=$('#gachaResult');
  if(!ov){ov=document.createElement('div');ov.id='gachaResult';document.body.appendChild(ov)}
  ov.style.cssText='position:fixed;inset:0;z-index:45;background:rgba(2,13,26,.78);padding:4rem .75rem .75rem;overflow-y:auto';
  const news=results.filter(r=>!r.dup).length,dups=results.length-news;
  const hasRainbow=results.some(r=>!r.dup&&r.g.rank>=4);
  const card=({g,dup},i)=>`<article class="itemCard glass-panel gachaCardIn ${!dup&&g.rank>=4?'gachaRainbow':'gachaR'+gachaTeaseRank({g,dup})}" style="animation-delay:${(i*0.18).toFixed(2)}s;${dup?'opacity:.75':''}">
    ${itemArtHTML(g)}
    <div class="itemBody">${badgesHTML(g,true)}
      <h4 class="font-mincho" style="font-weight:900">${esc(g.name)}</h4>
      <p class="${!dup&&g.rank>=4?'rainbowText':''}" style="margin:.375rem 0 0;font-size:${!dup&&g.rank>=4?'1.0625rem':'.875rem'};font-weight:900;${!dup&&g.rank>=4?'':`color:${dup?'#7fd8b2':'var(--gold)'}`}">${dup?'被り → 修理チケット+1枚':(!dup&&g.rank>=4?'🌈 ':'')+'NEW！ '+yen(g.price)+'相当'}</p>
      ${dup?'':`<div style="margin-top:.5rem"><button class="btn" style="background:var(--accent);color:#fff;padding:.5rem 1rem" onclick="gachaEquip('${g.id}')">装備する</button></div>`}
    </div></article>`;
  ov.innerHTML=`<div class="glass-panel" style="max-width:42rem;margin:0 auto;padding:1rem;max-height:calc(100dvh - 5rem);overflow-y:auto" role="dialog" aria-label="装備ガチャの結果">
    <div style="display:flex;align-items:center;justify-content:space-between">
      <h3 class="font-mincho ${hasRainbow?'rainbowText':''}" style="margin:0;font-size:${hasRainbow?'1.5rem':'1.25rem'};font-weight:900">${hasRainbow?'🌈 ':''}装備ガチャ${results.length===10?' 10連':''}の結果</h3>
      <button class="btn glass-chip" style="width:2.25rem;height:2.25rem;padding:0" aria-label="結果を閉じる" onclick="closeGachaResult()">×</button>
    </div>
    <p class="sub">新規${news}点${dups?'／被り'+dups+'点は修理チケットに変換（所持'+S.repairTickets+'枚）':''}。所持金 ${yen(S.money)}。</p>
    <div class="grid gachaReveal" style="grid-template-columns:1fr" id="gachaGrid">${results.map(card).join('')}</div>
    <button class="btn btnRed btnBlock" style="margin-top:1rem;padding:.875rem" onclick="closeGachaResult()">閉じる</button>
  </div>`;
  ov.onclick=e=>{if(e.target===ov)closeGachaResult()};
  if(hasRainbow){
    const fl=document.createElement('div');fl.className='rainbowFlash';document.body.appendChild(fl);setTimeout(()=>fl.remove(),1600);
    const rays=document.createElement('div');rays.className='rainbowRays';document.body.appendChild(rays);setTimeout(()=>rays.remove(),2400);
    const colors=['#ff5f6d','#ffc371','#f9f871','#47e5bc','#4facfe','#c471f5','#ff8fab'];
    for(let i=0;i<110;i++){
      const c=document.createElement('div');c.className='confettiPiece';
      const sz=6+Math.random()*8;
      c.style.cssText=`left:${Math.random()*100}vw;width:${sz}px;height:${sz*(0.4+Math.random()*0.9)}px;background:${colors[i%colors.length]};animation-duration:${1.6+Math.random()*1.6}s;animation-delay:${Math.random()*0.5}s;transform:rotate(${Math.random()*360}deg)`;
      document.body.appendChild(c);setTimeout(()=>c.remove(),3900);
    }
    if(S.vibe&&navigator.vibrate)navigator.vibrate([60,40,60,40,120]);
  }
  const gg=$('#gachaGrid');if(results.length>1&&innerWidth>=640)gg.style.gridTemplateColumns='repeat(2,1fr)';
  setTimeout(()=>gg.classList.remove('gachaReveal'),results.length*180+650);
}
function closeGachaResult(){const ov=$('#gachaResult');if(ov)ov.remove()}
function gachaEquip(id){const g=gear(id);S.equip[g.cat]=id;save();closeGachaResult();renderShop(g.cat);toast('装備を変更した。')}
function equipItem(id){
  const g=gear(id);S.equip[g.cat]=id;save();
  if(curScreen==='shop')renderShop(shopCat);else renderEquip(equipCat);
  toast('装備を変更した。');
}
let resetConfirm=null;
function resetPanelHTML(where){
  if(where==='shop')return `<div class="glass-panel panel" style="margin-top:1.5rem;border-radius:1.5rem">
    <h3 class="font-mincho" style="margin:0;font-size:1.25rem;font-weight:900">最初からやり直す</h3>
    <p class="sub">資金・装備・図鑑・ランキング・収支・水槽をすべて初期化する（初期資金 ¥10,000）。</p>
    ${resetConfirm==='shop'
      ?`<div style="display:flex;gap:.5rem;margin-top:.75rem"><button class="btn" style="flex:1;background:#d64533;color:#fff;padding:.75rem" onclick="doReset()">本当にリセットする</button><button class="btn glass-chip" style="flex:1;padding:.75rem" onclick="resetConfirm=null;renderShop(shopCat)">やめる</button></div>`
      :`<button class="btn glass-chip" style="margin-top:.75rem;padding:.625rem 1.25rem" onclick="resetConfirm='shop';renderShop(shopCat)">リセット…</button>`}
  </div>`;
  return `<div class="glass-panel panel" style="border-radius:1.5rem">
    <h3 class="font-mincho" style="margin:0;font-size:1.25rem;font-weight:900">最初からやり直す</h3>
    <p class="sub">資金・装備・図鑑・ランキング・収支・水槽をすべて初期化する。アカウント登録はそのまま残る。</p>
    ${resetConfirm==='account'
      ?`<div style="margin-top:.75rem;border:1px solid #d64533;border-radius:1rem;background:#1d0d0a;padding:1rem"><p style="margin:0;font-weight:700">セーブを最初からにリセットする？この操作は取り消せない。</p>
        <div style="display:flex;gap:.5rem;margin-top:.75rem"><button class="btn" style="flex:1;background:#d64533;color:#fff;padding:.75rem" onclick="doReset()">リセットする</button><button class="btn glass-chip" style="flex:1;padding:.75rem" onclick="resetConfirm=null;renderAccount()">やめる</button></div></div>`
      :`<button class="btn glass-chip btnBlock" style="margin-top:.75rem;padding:.875rem;color:#ff9a86" onclick="resetConfirm='account';renderAccount()">セーブをリセット（最初から）</button>`}
  </div>`;
}
async function doReset(){
  if(API_BASE&&auth){
    try{await api('/api/save',{method:'PUT',body:JSON.stringify({save:freshSave()})})}catch(e){}
  }
  localStorage.removeItem('fishing-save');localStorage.removeItem('fishing-save-chosen');location.reload();
}
/* --- 装備画面：湖・海用／渓流用／すべての持ち物の3タブ ---
   セットタブは仮選択（equipDraft）を編集し、「保存」でプリセットと現在の装備に反映する。 */
const SLOT_LABEL={rod:'竿',reel:'リール',line:'糸',flyrod:'フライロッド'};
const slotLabel=(key,cat)=>cat==='tackle'?(key==='stream'?'毛バリ':'餌・ルアー'):SLOT_LABEL[cat];
function ensureEquipDraft(){
  ensurePresets();
  if(!equipDraft)equipDraft={lakeSea:{...S.presets.lakeSea},stream:{...S.presets.stream}};
  Object.keys(PRESET_DEFS).forEach(key=>{
    if(!equipDraft[key])equipDraft[key]={...S.presets[key]};
    PRESET_DEFS[key].cats.forEach(cat=>{
      if(!presetItemOk(key,cat,equipDraft[key][cat]))equipDraft[key][cat]=S.presets[key][cat];
    });
  });
}
function equipDraftDirty(key){
  ensureEquipDraft();
  return PRESET_DEFS[key].cats.some(cat=>equipDraft[key][cat]!==S.presets[key][cat]);
}
function setEquipTab(tab){equipTab=tab;renderEquip(equipCat)}
function pickSetItem(key,cat,id){
  ensureEquipDraft();
  equipDraft[key][cat]=id;
  closeSetPicker();
  renderEquip(equipCat);
}
function discardEquipSet(key){
  ensureEquipDraft();
  equipDraft[key]={...S.presets[key]};
  renderEquip(equipCat);
  toast(PRESET_DEFS[key].label+'の未保存の変更を取り消した。');
}
function loadCurrentIntoDraft(key){
  ensureEquipDraft();
  const skipped=[];
  PRESET_DEFS[key].cats.forEach(cat=>{
    if(presetItemOk(key,cat,S.equip[cat]))equipDraft[key][cat]=S.equip[cat];
    else skipped.push(slotLabel(key,cat));
  });
  renderEquip(equipCat);
  toast('今の装備を'+PRESET_DEFS[key].label+'の仮選択に取り込んだ。「保存」で確定する。'+(skipped.length?'（今の'+skipped.join('・')+'はこのセット用ではないので前のまま）':''));
}
function saveEquipSet(key){
  ensureEquipDraft();
  if(!equipDraftDirty(key))return;
  const skipped=[];
  PRESET_DEFS[key].cats.forEach(cat=>{
    const id=equipDraft[key][cat];
    S.presets[key][cat]=id;
    if((S.dur[id]??100)<=0)skipped.push(gear(id).name);
    else S.equip[cat]=id;
  });
  save();
  renderEquip(equipCat);
  toast(PRESET_DEFS[key].label+'を保存して装備した。'+(skipped.length?'（壊れている'+skipped.join('・')+'は付け替えていない。装備画面か釣具屋で修理しよう）':''));
}
function equipTabsHTML(){
  ensureEquipDraft();
  const tabs=[['lakeSea','湖・海用'],['stream','渓流用'],['all','すべての持ち物']];
  return `<div class="tabs" role="tablist" aria-label="装備の表示切り替え" style="flex-wrap:nowrap">${tabs.map(([k,label])=>{
    const dirty=k!=='all'&&equipDraftDirty(k);
    return `<button role="tab" aria-selected="${k===equipTab}" aria-label="${label}${dirty?'（未保存の変更あり）':''}" class="${k===equipTab?'on':'glass-panel'}" style="flex:1;padding:.625rem .25rem;font-size:.9375rem" onclick="setEquipTab('${k}')">${label}${dirty?'<span style="margin-left:.25rem;font-size:.6875rem;font-weight:900;color:var(--gold)">●</span>':''}</button>`}).join('')}</div>`;
}
function equipSetHTML(key){
  ensureEquipDraft();
  const def=PRESET_DEFS[key],dirty=equipDraftDirty(key),cur=presetMatchesCurrent(key);
  const cards=def.cats.map(cat=>{
    const g=gear(equipDraft[key][cat]),changed=g.id!==S.presets[key][cat],repairBtn=repairBtnHTML(g,'equip');
    return `<div class="glass-panel" style="padding:.75rem;border-radius:1.25rem;${changed?'border-color:var(--gold)':''}">
    <button type="button" aria-label="${slotLabel(key,cat)}の${esc(g.name)}。タップして${slotLabel(key,cat)}の一覧から付け替える" onclick="openSetPicker('${key}','${cat}')" style="display:flex;gap:.75rem;align-items:flex-start;width:100%;padding:0;border:none;background:none;font:inherit;color:inherit;text-align:left;cursor:pointer">
      <span style="width:6.5rem;height:5rem;flex:0 0 auto;border:1px solid var(--border);border-radius:1rem;overflow:hidden;display:block">${itemArtHTML(g,'art')}</span>
      <span style="min-width:0;flex:1;display:block">
        <span style="display:flex;align-items:center;gap:.5rem;flex-wrap:wrap">
          <span style="font-size:.6875rem;font-weight:900;letter-spacing:.08em;color:var(--dim)">${slotLabel(key,cat)}</span>
          ${changed?'<span class="badge badgeGold" style="font-size:11px">変更あり（未保存）</span>':''}
          <span style="margin-left:auto;font-size:.75rem;font-weight:900;color:var(--gold)">付け替え ›</span>
        </span>
        <span class="font-mincho" style="display:block;margin:.25rem 0 0;font-size:1.0625rem;font-weight:900">${esc(g.name)}</span>
        ${badgesHTML(g,true)}
        <span style="display:block;margin-top:.375rem">${statsHTML(g)}</span>
        ${durabilityHTML(g)}
        ${changed?`<span class="dim" style="display:block;margin-top:.375rem;font-size:.75rem">保存済み：${esc(gear(S.presets[key][cat]).name)}</span>`:''}
      </span>
    </button>
    ${repairBtn?`<div style="display:flex;gap:.5rem;flex-wrap:wrap;margin-top:.625rem">${repairBtn}</div>`:''}
    </div>`}).join('');
  return `
  <p class="sub" style="margin-top:.75rem">${def.label}の装備。アイテムをタップすると、その枠専用の持ち物一覧が出て付け替えられる。付け替えたら最後に「保存」を押して確定する（保存するまでは仮選択で、今の装備には反映されない）。耐久が減った道具はカードの「修理」ボタンでその場で修理できる（修理チケット ${S.repairTickets}枚）。</p>
  <div class="glass-panel panel" style="margin-top:.75rem;${dirty?'border-color:var(--gold)':''}" role="status">
    <p style="margin:0;font-size:.9375rem;font-weight:900">${dirty?'<span style="color:var(--gold)">● 未保存の変更があります</span>':'保存済み'}${cur?' <span class="badge glass-chip" style="font-size:11px;font-weight:700">今の装備と一致</span>':''}</p>
    <div style="display:flex;gap:.5rem;margin-top:.625rem;flex-wrap:wrap">
      <button class="btn" style="flex:1 1 100%;background:${dirty?'var(--accent)':'#3d5a6b'};color:${dirty?'#fff':'var(--dim)'};padding:.75rem 1rem;font-size:1rem;${dirty?'':'opacity:.7'}" ${dirty?'':'disabled'} onclick="saveEquipSet('${key}')" aria-label="${def.label}の変更を保存して装備する">保存する${dirty?'（未保存の変更あり）':''}</button>
      ${dirty?`<button class="btn glass-chip" style="padding:.75rem 1rem;font-weight:700" onclick="discardEquipSet('${key}')">変更を取り消す</button>`:''}
      ${!dirty&&!cur?`<button class="btn" style="background:var(--gold);color:#3a2a08;padding:.75rem 1rem" onclick="applyPreset('${key}','equip')" aria-label="${def.label}を一括で装備する">このセットを装備</button>`:''}
      <button class="btn glass-chip" style="padding:.75rem 1rem;font-weight:700" onclick="loadCurrentIntoDraft('${key}')" aria-label="今の装備を${def.label}の仮選択に取り込む">今の装備を取り込む</button>
    </div>
  </div>
  <div style="display:flex;flex-direction:column;gap:.75rem;margin-top:.75rem">${cards}</div>
  <p style="margin:.75rem 0 0;font-size:.875rem;font-weight:700;color:#bfe3f2">${key==='stream'
    ?'フライロッドと毛バリは渓流専用。糸は全水域で使える。'
    :'竿・リールと餌／ルアーは湖・海用。糸は全水域で使える。'}</p>`;
}
function openSetPicker(key,cat){
  ensureEquipDraft();
  const def=PRESET_DEFS[key];
  const owned=GEAR.filter(g=>g.cat===cat&&presetItemOk(key,cat,g.id));
  let ov=$('#setPicker');
  if(!ov){ov=document.createElement('div');ov.id='setPicker';document.body.appendChild(ov)}
  ov.style.cssText='position:fixed;inset:0;z-index:40;background:rgba(2,13,26,.7);padding:4rem .75rem .75rem;overflow-y:auto';
  ov.onclick=e=>{if(e.target===ov)closeSetPicker()};
  ov.innerHTML=`<div class="glass-panel" style="max-width:42rem;margin:0 auto;padding:1rem;max-height:calc(100dvh - 5rem);overflow-y:auto" role="dialog" aria-label="${def.label}の${slotLabel(key,cat)}を選ぶ">
    <div style="display:flex;align-items:center;justify-content:space-between">
      <h3 class="font-mincho" style="margin:0;font-size:1.25rem;font-weight:900">${def.label}の${slotLabel(key,cat)}を選ぶ</h3>
      <button class="btn glass-chip" style="width:2.25rem;height:2.25rem;padding:0" aria-label="一覧を閉じる" onclick="closeSetPicker()">×</button>
    </div>
    <p class="sub">持っている${slotLabel(key,cat)}の一覧（${owned.length}点）。選ぶと仮選択になり、装備画面で「保存」を押すと確定する。壊れた道具は選べない（「修理」ボタンでその場で修理できる）。</p>
    <div class="grid" style="grid-template-columns:1fr" id="setPickerGrid">
    ${owned.map(g=>{
      const picked=equipDraft[key][cat]===g.id,saved=S.presets[key][cat]===g.id,broken=(S.dur[g.id]??100)<=0;
      return `<article class="itemCard glass-panel equipCard" style="${picked?'border-color:var(--gold)':''}">
        <div class="itemArt" style="height:5rem"><img src="${A(g.img)}" alt="" loading="lazy" style="width:100%;height:100%;object-fit:contain;padding:.375rem"></div>
        <div class="itemBody">${badgesHTML(g,true)}
          ${(picked||saved)?`<div class="badgeRow" style="margin-top:.375rem">${picked?'<span class="badge badgeGold" style="font-size:11px">仮選択中</span>':''}${saved?'<span class="badge glass-chip" style="font-size:11px;font-weight:700">保存済み</span>':''}</div>`:''}
          <h4 class="font-mincho" style="font-weight:900">${esc(g.name)}</h4>
          <div style="margin-top:.5rem">${statsHTML(g)}</div>${durabilityHTML(g)}
          <div style="margin-top:.75rem;display:flex;gap:.5rem;flex-wrap:wrap">${picked?'<span class="badge glass-chip" style="padding:.625rem 1.25rem;color:var(--dim)">仮選択中</span>'
            :`<button class="btn" style="background:var(--accent);color:#fff;padding:.625rem 1.25rem;${broken?'opacity:.5':''}" ${broken?'disabled':''} aria-label="${esc(g.fullName)}を仮選択する" onclick="pickSetItem('${key}','${cat}','${g.id}')">${broken?'壊れていて選べない':'これにする'}</button>`}
            ${repairBtnHTML(g,'picker:'+key+':'+cat)}
          </div>
        </div></article>`}).join('')||'<p class="sub">まだ持っていない。釣具屋で買おう。</p>'}
    </div></div>`;
  const pg=$('#setPickerGrid');if(innerWidth>=640)pg.style.gridTemplateColumns='repeat(2,1fr)';
}
function closeSetPicker(){const ov=$('#setPicker');if(ov)ov.remove()}
function renderEquip(cat){
  equipCat=cat;
  ensureEquipDraft();
  const total=S.owned.length;
  let body='';
  if(equipTab==='all'){
    const owned=GEAR.filter(g=>g.cat===cat&&S.owned.includes(g.id));
    body=`
  <p class="sub" style="margin-top:.75rem">購入した釣り具の一覧（${total}点）。「装備する」でその場で付け替えられる。耐久が減った竿・リール・毛バリ竿・糸は、各カードの「修理」ボタンでその場で修理（糸は巻き替え）できる。釣具屋でも修理できる。修理チケット ${S.repairTickets}枚（使うと修理が無料）。不要な装備は「売る」ボタンで売却できる（売値は定価の70%×耐久率、装備中と入門セットは売れない）。</p>
  <p style="margin:.75rem 0 0;font-size:.875rem;font-weight:700;color:#bfe3f2">フライロッドと毛バリは渓流専用、竿・リールと餌／ルアーは湖・海用。釣り場に合わない餌・毛バリのままだと出発できないので、準備画面で付け替えよう。</p>
  ${tabsHTML(cat,'renderEquip',true)}
  <div class="grid grid3" role="tabpanel">${owned.length?owned.map(g=>itemCardHTML(g,'equip')).join(''):`<p class="glass-panel panel" style="font-size:.875rem;font-weight:700;color:var(--dim)">${cat==='flyrod'?'フライロッド':SHOP_TABS.find(t=>t[0]===cat)[1]}はまだ持っていない。釣具屋で買おう。</p>`}</div>`;
  }else{
    body=equipSetHTML(equipTab);
  }
  $('#equip').innerHTML=`
  <h2 class="screenTitle screen-title font-mincho">装備</h2>
  ${equipTabsHTML()}
  ${body}
  <button class="btn btnRed btnBlock" style="margin-top:1.5rem;padding:.875rem" onclick="show('shop')">釣具屋で新しい道具を見る・修理する</button>`;
  renderHead();
}
/* 装備変更モーダル（準備画面から、原本EquipPicker準拠） */
let pickerCat='rod';
function openEquipPicker(cat){
  const sp=curSpot;if(!sp)return;
  const order=sp.kind==='stream'?['flyrod','line','tackle','rod','reel']:['rod','reel','line','tackle','flyrod'];
  pickerCat=cat&&order.includes(cat)?cat:order[0];
  let ov=$('#equipPicker');
  if(!ov){ov=document.createElement('div');ov.id='equipPicker';document.body.appendChild(ov)}
  const usable=g=>sp.kind==='stream'
    ?(g.cat==='flyrod'||g.cat==='line'||tackleKindOf(g)==='kebari')
    :(g.cat!=='flyrod'&&tackleKindOf(g)!=='kebari');
  const owned=GEAR.filter(g=>g.cat===pickerCat&&S.owned.includes(g.id));
  ov.style.cssText='position:fixed;inset:0;z-index:40;background:rgba(2,13,26,.7);padding:4rem .75rem .75rem;overflow-y:auto';
  ov.innerHTML=`<div class="glass-panel" style="max-width:42rem;margin:0 auto;padding:1rem;max-height:calc(100dvh - 5rem);overflow-y:auto" role="dialog" aria-label="装備を変更する">
    <div style="display:flex;align-items:center;justify-content:space-between">
      <h3 class="font-mincho" style="margin:0;font-size:1.25rem;font-weight:900">装備を変更する</h3>
      <button class="btn glass-chip" style="width:2.25rem;height:2.25rem;padding:0" aria-label="装備変更を閉じる" onclick="closeEquipPicker()">×</button>
    </div>
    <p class="sub">持っている道具から選んで装備する。壊れた道具は装備できない（釣具屋で修理）。</p>
    <p style="margin:.5rem 0 0;font-size:.875rem;font-weight:700;color:#bfe3f2">${sp.kind==='stream'
      ?'渓流ではフライロッドと毛バリを使う。通常の竿・リールと餌／ルアーはここでは使えない。糸は全水域で使える。'
      :'湖・海では通常の竿・リールと餌／ルアーを使う。フライロッドと毛バリは渓流専用でここでは使えない。糸は全水域で使える。'}</p>
    <div class="tabs" role="tablist" aria-label="装備のカテゴリ">${order.map(k=>{
      const label=k==='flyrod'?'フライ':SHOP_TABS.find(t=>t[0]===k)[1];
      const n=GEAR.filter(g=>g.cat===k&&S.owned.includes(g.id)).length;
      return `<button role="tab" aria-selected="${k===pickerCat}" aria-label="${label}（${n}点）" class="${k===pickerCat?'on':'glass-chip'}" onclick="openEquipPicker('${k}')">${label}<span style="margin-left:.375rem;font-size:.75rem;font-weight:700;opacity:.8">${n}点</span></button>`}).join('')}</div>
    <div class="grid" style="grid-template-columns:1fr" id="pickerGrid">
    ${owned.map(g=>{
      const eq=S.equip[g.cat]===g.id,ok=usable(g),broken=(S.dur[g.id]??100)<=0;
      return `<article class="itemCard glass-panel equipCard" style="${eq?'border-color:var(--gold)':''}${ok?'':';opacity:.6'}">
        <div class="itemArt" style="height:5rem">${''}<img src="${A(g.img)}" alt="" loading="lazy" style="width:100%;height:100%;object-fit:contain;padding:.375rem"></div>
        <div class="itemBody">${badgesHTML(g,true)}
          ${!ok?'<div class="badgeRow" style="margin-top:.375rem"><span class="badge" style="font-size:11px;background:#d64533;color:#fff">ここでは使えない</span>'+(eq?'<span class="badge badgeGold" style="font-size:11px">装備中（要付け替え）</span>':'')+'</div>':''}
          <h4 class="font-mincho" style="font-weight:900">${esc(g.name)}</h4>
          <div style="margin-top:.5rem">${statsHTML(g)}</div>${durabilityHTML(g)}
          <div style="margin-top:.75rem">${eq&&ok?'<span class="badge glass-chip" style="padding:.625rem 1.25rem;color:var(--dim)">装備中</span>'
            :!ok?`<span class="badge glass-chip" style="padding:.625rem 1.25rem;color:var(--dim)">${sp.kind==='stream'?'湖・海用・渓流では装備不可':'渓流専用・湖や海では装備不可'}</span>`
            :`<button class="btn" style="background:var(--accent);color:#fff;padding:.625rem 1.25rem;${broken?'opacity:.5':''}" ${broken?'disabled':''} onclick="pickerEquip('${g.id}')">${broken?'壊れていて装備不可':'装備する'}</button>`}
          </div>
        </div></article>`}).join('')||'<p class="sub">まだ持っていない。釣具屋で買おう。</p>'}
    </div></div>`;
  const pg=$('#pickerGrid');if(innerWidth>=640)pg.style.gridTemplateColumns='repeat(2,1fr)';
}
function closeEquipPicker(){const ov=$('#equipPicker');if(ov)ov.remove()}
function pickerEquip(id){const g=gear(id);S.equip[g.cat]=id;save();closeEquipPicker();renderPrep();renderHead();toast('装備を変更した。')}
/* ================= 図鑑 ================= */
let dexSpot='mashu';
function fishWhereLabel(f){return f.where==='boat'?'船のみ':f.where==='pier'?'桟橋のみ':'桟橋・船'}
function renderDex(spotId){
  dexSpot=spotId;const sp=SPOTS.find(s=>s.id===spotId);
  const fish=[...sp.fish].sort((a,b)=>a.rarity-b.rarity||(a.baseValue||0)-(b.baseValue||0));
  $('#dex').innerHTML=`
  <h2 class="screenTitle screen-title font-mincho">魚図鑑</h2>
  <p class="sub">登録 ${dexTotal()}/${FISH.length} 種。最大サイズと釣った回数を記録している。魚の画像をタップすると詳しい知識がポップアップで見られる。</p>
  <p class="sub">レシピ図鑑 ${Object.keys(S.recipes||{}).length}/${FISH.length} 種。釣った魚を料理すると、その魚の代表料理が記録される。</p>
  <div class="tabs" role="tablist" aria-label="釣り場ごとの図鑑" style="gap:.375rem">${SPOTS.map(s=>
    `<button role="tab" aria-selected="${s.id===spotId}" aria-label="${s.pref}・${s.name}の図鑑、登録${spotDex(s.id)}/${s.fish.length}種" class="${s.id===spotId?'on':'glass-panel'}" style="padding:.5rem .875rem" onclick="renderDex('${s.id}')">${s.name}<span style="margin-left:.375rem;font-size:.75rem;opacity:.8">${spotDex(s.id)}/${s.fish.length}種</span></button>`).join('')}</div>
  <div style="margin-top:1.25rem;display:flex;align-items:center;gap:.75rem">
    <img src="${A(sp.thumb)}" alt="" style="width:5rem;height:3rem;object-fit:cover;border-radius:.75rem;border:1px solid var(--border);box-shadow:0 10px 28px rgba(2,10,20,.45)">
    <h3 class="font-mincho" style="margin:0;font-size:1.25rem;font-weight:900">${sp.pref}・${sp.name}<span style="margin-left:.5rem;font-size:.875rem;font-weight:700;color:var(--dim)">${spotDex(sp.id)}/${sp.fish.length}</span></h3>
  </div>
  <div class="grid grid3">${fish.map(f=>{
    const got=S.dex[f.id];
    const img=`<img src="${A(f.img)}" alt="${got?esc(f.name):''}" loading="lazy" class="${got?'':'silhouette'}" style="max-height:100%;max-width:100%;object-fit:contain">`;
    return `<article class="dexCard glass-panel ${f.boss?'boss-frame bossCard':''}">
      <div class="fishArt">${got?`<button onclick="dexDetail('${f.id}')" aria-label="${esc(f.name)}の詳しい知識を見る" style="height:100%">${img}</button>`:img}</div>
      <p style="margin:.25rem 0 0;display:flex;flex-wrap:wrap;gap:.25rem .5rem;align-items:center;font-size:.75rem;font-weight:700;color:var(--gold)">${'★'.repeat(f.rarity)}${'☆'.repeat(5-f.rarity)} ${RARITY_LABEL[f.rarity]}
        <span style="color:var(--dim)">売値目安 ${yen(f.baseValue||0)}前後</span>
        <span class="badge badgeWhere" style="font-size:11px">${f.spot&&SPOTS.find(x=>x.id===f.spot).kind==='stream'?'毛バリ':fishWhereLabel(f)}</span>
        ${f.boss?'<span class="badge badgeGold" style="font-size:11px">主クラス</span>':''}
        ${got&&f.local&&!f.boss?'<span class="badge badgeLocal" style="font-size:11px">ご当地</span>':''}</p>
      <h4 class="font-mincho" style="margin:.125rem 0;font-size:1.25rem;font-weight:900">${got?f.name:'？？？'}</h4>
      ${got?`<p style="margin:.25rem 0 0;font-size:.875rem">最大 <b>${got.toFixed(1)}cm</b> ・ ${S.dexCount[f.id]||1}回釣った</p>
        <p class="dim" style="margin:.25rem 0 0;font-size:.875rem;line-height:1.43">${f.desc}</p>
        ${S.recipes&&S.recipes[f.id]?`<p style="margin:.375rem 0 0;font-size:.75rem;font-weight:700;color:#8fe3a8">レシピ：${dishFor(f).name}（${S.recipes[f.id].count}回・最高${S.recipes[f.id].best}）</p>`:''}
        <p style="margin:.375rem 0 0;font-size:.75rem;font-weight:700;color:var(--gold)">画像をタップで詳しい知識</p>`
      :`<p class="dim" style="margin:.25rem 0 0;font-size:.875rem">まだ釣っていない。${sp.name}で出会えるはず。</p>`}
    </article>`}).join('')}</div>`;
}
function dexDetail(id){
  const f=fishById(id),sp=SPOTS.find(s=>s.id===f.spot);
  if(!S.dex[id])return;
  const k=(window.FISH_KNOWLEDGE||{})[f.name];
  let ov=$('#dexDialog');if(!ov){ov=document.createElement('div');ov.id='dexDialog';document.body.appendChild(ov)}
  const rows=k?[['分類',k.classification],['日本ではどこで釣れるか',k.where],['釣れる季節・時期',k.season],['釣り方のコツ',k.tip],['生態・特徴',k.eco],['食べ方・味',k.taste],['豆知識',k.trivia]]:null;
  ov.style.cssText='position:fixed;inset:0;z-index:40;background:rgba(2,13,26,.75);padding:3.5rem .75rem .75rem;overflow-y:auto';
  ov.innerHTML=`<div class="glass-panel ${f.boss?'boss-frame':''}" style="max-width:36rem;margin:0 auto;padding:1.25rem;max-height:calc(100dvh - 4.5rem);overflow-y:auto" role="dialog" aria-label="${esc(f.name)}の詳しい知識">
    <div style="display:flex;align-items:flex-start;justify-content:space-between;gap:1rem">
      <div>
        <p style="margin:0;font-size:.75rem;font-weight:700;letter-spacing:.12em;color:var(--dim)">${sp.pref}・${sp.name} ／ ${'★'.repeat(f.rarity)} ${RARITY_LABEL[f.rarity]}${f.boss?' <span class="badge badgeGold" style="font-size:11px;margin-left:.5rem">主クラス</span>':''}</p>
        <h2 class="font-mincho" style="margin:.125rem 0 0;font-size:1.875rem;font-weight:900">${f.name}</h2>
      </div>
      <button class="btn glass-chip" style="width:2.25rem;height:2.25rem;padding:0;flex:0 0 auto" aria-label="閉じる" onclick="document.querySelector('#dexDialog').remove()">×</button>
    </div>
    <div style="margin-top:.5rem;border-radius:1.5rem;background:rgba(10,44,72,.6);padding:.5rem 0;text-align:center">
      <img src="${A(f.img)}" alt="${esc(f.name)}" style="max-height:11rem;width:100%;object-fit:contain">
    </div>
    <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:.5rem;margin-top:.75rem">
      ${[['最大サイズ記録',S.dex[id].toFixed(1)+'cm'],['釣った数',(S.dexCount[id]||1)+'回'],['売値目安',yen(f.baseValue||0)+'前後']].map(([l,v])=>
        `<div class="glass-chip" style="border-radius:1rem;padding:.625rem .5rem;text-align:center"><p style="margin:0;font-size:11px;color:var(--dim)">${l}</p><p style="margin:.125rem 0 0;font-weight:900">${v}</p></div>`).join('')}
    </div>
    <p style="margin:.75rem 0 0;font-size:.875rem;line-height:1.625;color:#d7e8f0">${f.desc}</p>
    ${rows?`<dl style="margin:.75rem 0 0;display:flex;flex-direction:column;gap:.75rem">${rows.map(([h,b])=>
      `<div style="border-radius:1rem;background:rgba(10,44,72,.55);padding:.75rem .875rem"><dt class="font-mincho" style="font-weight:900;color:var(--gold)">${h}</dt><dd style="margin:.25rem 0 0;font-size:.875rem;line-height:1.625;color:#d7e8f0">${esc(b||'')}</dd></div>`).join('')}</dl>`
    :'<p class="sub" style="margin-top:.75rem">この魚の詳しい知識はまだ用意できていない。</p>'}
    <button class="btn btnBlock" style="margin-top:1rem;background:var(--accent);color:#fff;padding:.75rem" onclick="document.querySelector('#dexDialog').remove()">図鑑に戻る</button>
  </div>`;
}
/* ================= 水槽 ================= */
let tankSel=0,tankConfirmSell=false;
const TANK_TIERS=[{cap:5,label:'小型水槽'},{cap:12,label:'大型水槽',price:30000},{cap:30,label:'巨大水槽',price:80000}];
const FILTER_TIERS=[{label:'標準ろ過',rate:1},{label:'強化ろ過',rate:1.5,price:20000},{label:'プロ仕様ろ過',rate:2,price:60000}];
const FEED_COST=50; /* 餌やり1回¥50（匹数によらず固定）。+1%成長なので売値¥5,000以上の魚なら少し儲かる */
function tankTier(){return TANK_TIERS.find(t=>t.cap===S.tankCap)||TANK_TIERS[0]}
function tankValue(t){
  const days=(Date.now()-t.at)/86400000,rate=FILTER_TIERS[S.filter].rate;
  /* 自動成長：放っておいて3日で+5%（ろ過装置で短縮、オフライン経過含む）。餌やりは1回+1%で早める */
  const grown=t.size*(1+Math.min(.05,days*(.05/3)*rate)+(t.fed||0)*.01);
  const price=Math.min(Math.round(t.base*1.05),Math.round(t.base*grown/t.size));
  return{grown,price,cap:Math.round(t.base*1.05)};
}
function renderTank(){
  const tier=tankTier(),next=TANK_TIERS[TANK_TIERS.indexOf(tier)+1];
  const filter=FILTER_TIERS[S.filter],nextFilter=FILTER_TIERS[S.filter+1];
  const total=S.tank.reduce((a,t)=>a+tankValue(t).price,0);
  if(tankSel>=S.tank.length)tankSel=0;
  const sel=S.tank[tankSel],selFish=sel?fishById(sel.id):null,selVal=sel?tankValue(sel):null;
  const feedCost=FEED_COST;
  $('#tank').innerHTML=`
  <div class="tankHead">
    <div><h2 class="screenTitle screen-title font-mincho">水槽</h2>
    <p class="sub">${tier.label}・${S.tank.length}/${S.tankCap}匹${S.tank.length?` ・ 合計売値 <b class="gold">${yen(total)}</b>`:''} ・ ${filter.label}（成長${filter.rate}倍）</p></div>
    <button class="btn btnRed" style="padding:.625rem 1.25rem" onclick="show('spots')">釣りに行く</button>
  </div>
  <div class="tankStage" id="tankStage">
    <div class="tankFallback">
    <img class="bg" src="${A('assets/aquarium.webp')}" alt="光の筋が差し込む巨大水槽の中。水草と岩と流木の間を魚が泳ぐ">
    ${Array.from({length:14},(_,i)=>`<span class="bubble anim-tank-bubble" style="left:${6+(i*29)%88}%;width:${4+(i%4)*2.4}px;height:${4+(i%4)*2.4}px;animation-duration:${7+(i%5)*1.7}s;animation-delay:${-i*1.35}s"></span>`).join('')}
    ${S.tank.length===0?''
    :S.tank.map((t,i)=>{
      const f=fishById(t.id);if(!f)return'';
      const seed=[...t.id].reduce((a,c)=>a+c.charCodeAt(0),0)*37+i*61,lane=10+(seed%52),dur=22+(seed%17),delay=-((seed*7)%30);
      const width=Math.max(11,Math.min(31,8.5+t.size*0.21));
      return `<button class="tankFish anim-tank-swim" style="top:${lane}%;width:${width}%;animation-duration:${dur}s;animation-delay:${delay}s;z-index:${i===tankSel?20:5}"
        aria-pressed="${i===tankSel}" aria-label="${f.name} ${tankValue(t).grown.toFixed(1)}cm、売値${yen(tankValue(t).price)}。詳細を見る"
        onclick="tankSel=${i};tankConfirmSell=false;renderTank()">
        <span class="anim-tank-bob" style="display:block;animation-delay:${-i*0.7}s;${i===tankSel?'filter:drop-shadow(0 0 10px rgba(232,180,74,.95))':''}">
        <img src="${A(f.img)}" alt="" class="${f.boss?'bossGlow':''}"></span></button>`;
    }).join('')}
    </div>
    <div id="tankGl" class="tankGl"></div>
    <div class="sheen"></div>
    ${S.tank.length===0?`<div class="tankEmpty"><h3 class="font-mincho">まだ魚がいない</h3>
      <p>魚を釣り上げたら「水槽に入れる」を選ぼう。放っておいても3日で約5%育って、売値は釣った時の+5%まで上がる。</p></div>`:''}
    <div class="tankTag glass-panel" style="left:.75rem">${tier.label}（容量${S.tankCap}匹）・${filter.label}${S.tank.length>=S.tankCap?' <b style="color:#ff9a86">満杯</b>':''}</div>
    ${S.tank.length?'<div class="tankTag glass-panel" style="right:.75rem">ドラッグで視点・魚をタップで詳細</div>':''}
  </div>
  ${sel&&selFish?`<div class="glass-panel panel anim-pop ${selFish.boss?'boss-frame':''}" style="margin-top:.75rem">
    <div style="display:flex;flex-wrap:wrap;align-items:center;gap:1rem">
      <img src="${A(selFish.img)}" alt="" class="${selFish.boss?'bossGlow':''}" style="width:12rem;max-width:100%;height:6rem;object-fit:contain">
      <div style="flex:1;min-width:220px">
        <p class="stars" style="font-size:.875rem">${'★'.repeat(selFish.rarity)}<span class="off">${'★'.repeat(5-selFish.rarity)}</span> ${RARITY_LABEL[selFish.rarity]}${selFish.boss?' <span class="badge badgeGold">主クラス</span>':''}</p>
        <h3 class="font-mincho" style="margin:.125rem 0;font-size:1.875rem;font-weight:900">${selFish.name}</h3>
        <p style="margin:.25rem 0">現在 <b>${selVal.grown.toFixed(1)}cm</b>${selVal.grown>sel.size+.05?`<span class="dim">（釣った時は${sel.size.toFixed(1)}cm、+${(selVal.grown-sel.size).toFixed(1)}cm成長）</span>`:''}
        ・ 現在の売値 <b class="gold">${yen(selVal.price)}</b>${selVal.price>=selVal.cap?' <span class="badge badgeGold">売値上限に達している</span>':''}</p>
        <p class="dim" style="margin:.125rem 0;font-size:.875rem">釣った時の売値 ${yen(sel.base)} ・ 売値の上限 ${yen(selVal.cap)}（釣った時の+5%まで）${selVal.price>=selVal.cap?'。これ以上育てても売値は上がらない。':`。あと${yen(selVal.cap-selVal.price)}まで上がる。`}</p>
        <p class="dim" style="margin:.125rem 0;font-size:.875rem">${sel.spot?esc(sel.spot)+'で':''}${new Date(sel.at).getFullYear()}年${new Date(sel.at).getMonth()+1}月${new Date(sel.at).getDate()}日に釣った魚。${selFish.desc}</p>
      </div>
      <div style="display:flex;flex-direction:column;gap:.5rem;width:100%;max-width:16rem">
        ${tankConfirmSell
          ?`<button class="btn btnRed" onclick="sellTank(${tankSel})">本当に売る（${yen(selVal.price)}）</button>
            <button class="btn glass-chip" onclick="tankConfirmSell=false;renderTank()">やめておく</button>`
          :`<button class="btn btnGold" onclick="tankConfirmSell=true;renderTank()">この魚を売る（${yen(selVal.price)}）</button>
            <button class="btn btnGreen" onclick="startCook('tank')">料理する（${dishFor(selFish).name}）</button>`}
      </div>
    </div>
    ${S.tank.length>1?`<div style="margin-top:.75rem;display:flex;flex-wrap:wrap;gap:.375rem" aria-label="水槽の魚一覧">
      ${S.tank.map((t,i)=>{const f=fishById(t.id);return `<button class="btn ${i===tankSel?'':f.boss?'boss-frame':'glass-chip'}"
        style="padding:.375rem .875rem;font-size:.875rem;${i===tankSel?'background:var(--accent);color:#fff':f.boss?'color:var(--gold)':''}"
        onclick="tankSel=${i};tankConfirmSell=false;renderTank()">${f.boss?'主クラス・':''}${f.name} ${tankValue(t).grown.toFixed(1)}cm${tankValue(t).price>=tankValue(t).cap?'・売値上限':''}</button>`}).join('')}
    </div>`:''}
  </div>`:''}
  <div class="careGrid">
    <div class="glass-panel panel"><h3 class="font-mincho">餌やり</h3>
      <p>放っておいても約${(3/filter.rate).toFixed(1).replace(/\.0$/,'')}日で5%育つ（オフライン中も${filter.rate>1?'、ろ過装置で短縮中':''}）。全員に餌をやると（1回¥50）、約1%ずつ大きくなるので成長を早められる。売値は釣った時の+5%が上限。</p>
      <button class="btn btnGreen btnBlock" ${!S.tank.length||S.money<feedCost?'disabled':''} onclick="feedAll()">
      ${!S.tank.length?'魚がいない':S.money<feedCost?`餌代が足りない（${yen(feedCost)}）`:`餌をやる（${yen(feedCost)}）`}</button></div>
    <div class="glass-panel panel"><h3 class="font-mincho">水槽の大きさ</h3>
      <p>現在は${tier.label}（${S.tankCap}匹まで）。${next?`${next.label}に買い替えると${next.cap}匹まで飼える。`:'これ以上大きな水槽はない。'}</p>
      ${next?`<button class="btn btnBlue btnBlock" ${S.money<next.price?'disabled':''} onclick="tankUpgrade()">
        ${S.money<next.price?`お金が足りない（${yen(next.price)}）`:`${next.label}にする（${yen(next.price)}）`}</button>`
        :'<p class="btn glass-chip btnBlock" style="color:var(--gold)">巨大水槽・最大サイズ</p>'}</div>
    <div class="glass-panel panel"><h3 class="font-mincho">ろ過装置</h3>
      <p>現在は${filter.label}（成長${filter.rate}倍）。${nextFilter?`${nextFilter.label}にすると成長が${nextFilter.rate}倍になる。`:'これ以上のろ過装置はない。'}</p>
      ${nextFilter?`<button class="btn btnBlue btnBlock" ${S.money<nextFilter.price?'disabled':''} onclick="filterUpgrade()">
        ${S.money<nextFilter.price?`お金が足りない（${yen(nextFilter.price)}）`:`${nextFilter.label}にする（${yen(nextFilter.price)}）`}</button>`
        :'<p class="btn glass-chip btnBlock" style="color:var(--gold)">プロ仕様・最高性能</p>'}</div>
  </div>
  <p class="centerNote" style="margin-top:.75rem;text-align:left">魚は死なない。売値は釣った時の+5%までしか上がらないので、上限に達したら売るか、お気に入りを観賞用に飼い続けるかは自由。水槽と魚はセーブされる。アカウント登録すれば、別端末でも同じ水槽を引き継げる。</p>`;
  renderHead();
  initTank3D();
}
/* --- 3D水槽（tank3d.js）。失敗時は従来2D表示のまま --- */
let tank3dHandle=null,tank3dLoading=null,tank3dFailed=false,tankFeedPending=false;
function tank3dOpts(){
  return{
    fish:S.tank.map((t,i)=>{const f=fishById(t.id);return f?{
      key:t.id+'|'+t.at+'|'+i,id:t.id,img:A(f.img),size:tankValue(t).grown,
      boss:!!f.boss,rarity:f.rarity,shape:f.shape,color:f.color,accent:f.accent}:null}).filter(Boolean),
    selected:tankSel,tierCap:S.tankCap,quality:S.quality||'auto',
    reduced:matchMedia('(prefers-reduced-motion: reduce)').matches,
    onSelect:i=>{if(curScreen!=='tank')return;tankSel=i;tankConfirmSell=false;renderTank()}
  };
}
function initTank3D(){
  const host=$('#tankGl'),stage=$('#tankStage');
  if(!host||tank3dFailed)return;
  if(tank3dHandle){
    tank3dHandle.attach(host);
    tank3dHandle.update(tank3dOpts());
    if(stage)stage.classList.add('tank3d-on');
    if(tankFeedPending){tankFeedPending=false;tank3dHandle.feed()}
    return;
  }
  if(!tank3dLoading)tank3dLoading=import('./tank3d.js?v=20261228bk').catch(()=>null);
  tank3dLoading.then(mod=>{
    if(curScreen!=='tank'||tank3dHandle)return;
    const host2=$('#tankGl'),stage2=$('#tankStage');
    if(!mod||!host2){tank3dFailed=true;return}
    try{
      const h=mod.mountTank3D(host2,tank3dOpts());
      if(!h||h.failed){tank3dFailed=true;return}
      tank3dHandle=h;
      if(stage2)stage2.classList.add('tank3d-on');
      if(tankFeedPending){tankFeedPending=false;h.feed()}
    }catch(e){console.error('tank3d init error',e);tank3dFailed=true}
  });
}
function stopTank3D(){
  tankFeedPending=false;
  if(tank3dHandle){try{tank3dHandle.dispose()}catch(e){}tank3dHandle=null}
}
function feedAll(){
  const cost=FEED_COST;
  if(S.money<cost)return toast('餌代が足りない');
  S.money-=cost;S.tank.forEach(t=>t.fed=(t.fed||0)+1);
  S.history.unshift({label:'水槽の餌やり',amount:-cost,at:Date.now()});
  save();tankFeedPending=true;renderTank();toast('餌をやった');
}
function sellTank(i){
  const t=S.tank[i],f=fishById(t.id),price=tankValue(t).price;
  S.money+=price;S.tank.splice(i,1);tankConfirmSell=false;
  S.history.unshift({label:f.name+'（水槽）',amount:price,at:Date.now()});
  save();renderTank();toast(f.name+'を'+yen(price)+'で売った');
}
function tankUpgrade(){
  const tier=tankTier(),next=TANK_TIERS[TANK_TIERS.indexOf(tier)+1];
  if(!next||S.money<next.price)return;
  S.money-=next.price;S.tankCap=next.cap;
  S.history.unshift({label:next.label+'に買い替え',amount:-next.price,at:Date.now()});
  save();renderTank();toast(next.label+'にした');
}
function filterUpgrade(){
  const next=FILTER_TIERS[S.filter+1];
  if(!next||S.money<next.price)return;
  S.money-=next.price;S.filter++;
  S.history.unshift({label:next.label+'に交換',amount:-next.price,at:Date.now()});
  save();renderTank();toast(next.label+'にした');
}
/* ================= ランキング / アカウント ================= */
let rankTab='money',rankSpot='mashu',rankData=null,rankError=null,rankLoading=false;
function rankingRowsHTML(tab){
  if(!API_BASE)return `<div class="glass-panel" style="margin-top:1rem;text-align:center;padding:2rem;border-radius:1.5rem;border-style:dashed">
    <p class="font-mincho" style="margin:0;font-size:1.25rem;font-weight:900">${tab==='money'?'まだ記録がありません':tab==='spot'?'まだこの釣り場の記録はない':'まだ主を釣った者はいない'}</p>
    <p class="sub">${tab==='money'?'登録済みユーザーが1匹釣ればランキング入りだ。':tab==='spot'?'登録済みユーザーがこの釣り場で1匹釣ればランキング入りだ。':'各釣り場の主クラスは滅多に現れない。最初の討伐者になろう。'}</p>
  </div>`;
  if(rankLoading)return `<div class="glass-panel" style="margin-top:1rem;text-align:center;padding:2rem;border-radius:1.5rem"><p class="sub">読み込み中…</p></div>`;
  if(rankError)return `<div class="glass-panel" style="margin-top:1rem;text-align:center;padding:2rem;border-radius:1.5rem;border-style:dashed">
    <p class="font-mincho" style="margin:0;font-size:1.25rem;font-weight:900">ランキングを取得できなかった</p>
    <p class="sub">${esc(rankError)}</p>
    <button class="btn glass-chip" style="margin-top:.75rem;padding:.625rem 1.25rem" onclick="rankData=null;renderRanking(rankTab)">もう一度読み込む</button>
  </div>`;
  const rows=tab==='spot'?((rankData&&rankData.spots&&rankData.spots[rankSpot])||[]):((rankData&&rankData[tab])||[]);
  if(!rows.length)return `<div class="glass-panel" style="margin-top:1rem;text-align:center;padding:2rem;border-radius:1.5rem;border-style:dashed">
    <p class="font-mincho" style="margin:0;font-size:1.25rem;font-weight:900">${tab==='money'?'まだ記録がありません':tab==='spot'?'まだこの釣り場の記録はない':'まだ主を釣った者はいない'}</p>
    <p class="sub">${tab==='money'?'登録済みユーザーが1匹釣ればランキング入りだ。':tab==='spot'?'登録済みユーザーがこの釣り場で1匹釣ればランキング入りだ。':'各釣り場の主クラスは滅多に現れない。最初の討伐者になろう。'}</p>
  </div>`;
  const medal=i=>i===0?'🥇':i===1?'🥈':i===2?'🥉':(i+1)+'位';
  return `<div class="glass-panel panel" style="margin-top:1rem;border-radius:1.5rem">
    ${rows.map((r,i)=>{
      const mine=auth&&r.username===auth.username;
      const main=tab==='money'
        ?`<b class="gold">${yen(r.money)}</b><span class="dim" style="font-size:.8125rem"> ・ 累計${r.total_catches}匹 ・ 図鑑${r.dex_count}種</span>`
        :tab==='spot'
        ?`<b class="gold">${esc(r.fish_name)} ${Number(r.size_cm).toFixed(1)}cm ・ ${yen(r.price_yen||0)}</b><span class="dim" style="font-size:.8125rem"> ・ ${new Date(r.caught_at).toLocaleDateString('ja-JP')}</span>`
        :`<b class="gold">${esc(r.fish_name)} ${Number(r.size_cm).toFixed(1)}cm</b><span class="dim" style="font-size:.8125rem"> ・ ${new Date(r.caught_at).toLocaleDateString('ja-JP')}</span>`;
      return `<div class="histRow" ${mine?'style="background:rgba(232,180,74,.12);border-radius:.75rem;padding-left:.5rem;padding-right:.5rem"':''}>
        <span style="min-width:3.2rem;font-weight:900">${medal(i)}</span>
        <span style="flex:1;min-width:0"><b>${esc(r.username)}</b>${mine?' <span class="badge badgeGold">あなた</span>':''}<br>${main}</span>
      </div>`;
    }).join('')}
  </div>`;
}
async function loadRanking(){
  if(!API_BASE||rankLoading)return;
  rankLoading=true;rankError=null;
  try{
    const [m,b,sp]=await Promise.all([api('/api/ranking/money'),api('/api/ranking/boss'),api('/api/ranking/spots').catch(()=>({ranking:{}}))]);
    rankData={money:m.ranking||[],boss:b.ranking||[],spots:sp.ranking||{}};
  }catch(e){rankError=e.message}
  rankLoading=false;
  if(curScreen==='ranking')renderRanking(rankTab);
}
function renderRanking(tab){
  rankTab=tab;
  if(API_BASE&&!rankData&&!rankLoading)loadRanking();
  const participation=auth
    ?`<p style="margin:0;font-size:.875rem;font-weight:700;line-height:1.625">「${esc(auth.username)}」としてランキング参加中（所持金 ${yen(S.money)}）。セーブは自動でサーバーにも保存される。</p>`
    :`<p style="margin:0;font-size:.875rem;font-weight:700;line-height:1.625">まだランキングに載っていない（所持金 ${yen(S.money)}）。アカウント登録すると、所持金・主の記録・釣り場別ランキングにユーザー名で載ります。今のセーブはそのまま引き継がれ、別端末でも続きが遊べる。</p>
    <button class="btn btnBlock" style="margin-top:.75rem;background:linear-gradient(180deg,#e8b44a,#c99634);color:#3a2a08;padding:.75rem;box-shadow:0 12px 28px rgba(201,150,52,.4)" onclick="show('account')">登録してランキングに載る</button>
    ${API_BASE?'':`<p class="sub" style="text-align:center">公開版のアカウント・ランキングサーバーは準備中。今のあなたの記録：累計 ${S.total}匹・図鑑 ${dexTotal()}/${FISH.length}種（端末内保存のため未掲載）</p>`}`;
  $('#ranking').innerHTML=`
  <h2 class="screenTitle screen-title font-mincho">ランキング</h2>
  <p class="sub">所持金の多い順。ランキングに載るのはアカウント登録済みユーザーのみ。</p>
  <div class="glass-panel panel" style="margin-top:1rem;border:1px solid var(--gold);border-radius:1.5rem">
    ${participation}
  </div>
  <div class="tabs" role="tablist" aria-label="ランキングの種類" style="gap:.375rem">
    <button role="tab" aria-selected="${tab==='money'}" class="${tab==='money'?'on':'glass-panel'}" style="flex:1;padding:.625rem .375rem;font-size:.9375rem" onclick="renderRanking('money')">所持金</button>
    <button role="tab" aria-selected="${tab==='boss'}" class="${tab==='boss'?'':'glass-panel'}" style="flex:1;padding:.625rem .375rem;font-size:.9375rem;${tab==='boss'?'background:linear-gradient(180deg,#e8b44a,#c99634);color:#3a2a08;border-radius:999px;font-weight:900':''}" onclick="renderRanking('boss')">主の記録（ボス）</button>
    <button role="tab" aria-selected="${tab==='spot'}" class="${tab==='spot'?'on':'glass-panel'}" style="flex:1;padding:.625rem .375rem;font-size:.9375rem" onclick="renderRanking('spot')">釣り場別</button>
  </div>
  ${tab==='boss'?'<p class="sub" style="margin-top:.75rem">主クラス（ボス魚）を釣り上げた記録。大きさ順。載るのはアカウント登録済みユーザーのみ（未登録時代の記録も、登録すれば載る）。</p>':''}
  ${tab==='spot'?`<p class="sub" style="margin-top:.75rem">釣り場ごとに、その場所で一番高く売れた魚（全魚種）の記録。金額（売値）の高い順で、サイズも表示される。載るのはアカウント登録済みユーザーのみ（未登録時代の記録も、登録すれば載る）。</p>
  <div style="display:flex;flex-wrap:wrap;gap:.375rem;margin-top:.5rem" role="tablist" aria-label="釣り場">
    ${SPOTS.map(sp=>`<button role="tab" aria-selected="${rankSpot===sp.id}" class="${rankSpot===sp.id?'on':'glass-panel'}" style="padding:.4375rem .75rem;font-size:.875rem;border-radius:999px" onclick="rankSpot='${sp.id}';renderRanking('spot')">${esc(sp.name)}</button>`).join('')}
  </div>`:''}
  ${rankingRowsHTML(tab)}`;
}
let accountBusy=false,accountError=null;
async function accountRegister(){
  if(accountBusy)return;
  const username=$('#regName').value.trim(),pw=$('#regPw').value,pw2=$('#regPw2').value;
  accountError=null;
  if(username.length<2||username.length>20)accountError='ユーザー名は2〜20文字で入力してください';
  else if(pw.length<8)accountError='パスワードは8文字以上で入力してください';
  else if(pw!==pw2)accountError='パスワード（確認）が一致しません';
  if(accountError){renderAccount();return}
  accountBusy=true;renderAccount();
  try{
    const d=await api('/api/register',{method:'POST',body:JSON.stringify({username,password:pw,save:S})});
    setAuth({token:d.token,username:d.username});
    S.achFlags=S.achFlags||{};S.achFlags.registered=1;save();
    rankData=null;toast('登録した。ランキングにも載るようになった。');
  }catch(e){accountError=e.message}
  accountBusy=false;renderAccount();renderHead();
}
async function accountLogin(){
  if(accountBusy)return;
  const username=$('#loginName').value.trim(),pw=$('#loginPw').value;
  accountError=null;accountBusy=true;renderAccount();
  try{
    const d=await api('/api/login',{method:'POST',body:JSON.stringify({username,password:pw})});
    setAuth({token:d.token,username:d.username});
    if(d.save)applyServerSave(d.save);
    S.achFlags=S.achFlags||{};S.achFlags.registered=1;save();
    rankData=null;toast('ログインした。セーブを引き継いだ。');
  }catch(e){accountError=e.message}
  accountBusy=false;renderAccount();renderHead();
}
async function accountLogout(){
  try{await api('/api/logout',{method:'POST',body:'{}'})}catch(e){}
  setAuth(null);rankData=null;toast('ログアウトした。この端末のセーブはそのまま残る。');
  renderAccount();renderHead();
}
function renderAccount(){
  const dis=API_BASE?'':'disabled';
  const statusPanel=auth
    ?`<div class="glass-panel panel" style="border-radius:1.5rem">
    <h3 class="font-mincho" style="margin:0;font-size:1.25rem;font-weight:900">「${esc(auth.username)}」でログイン中</h3>
    <p class="sub" style="line-height:1.625">セーブは自動でサーバーにも保存され、別端末でログインすれば続きが遊べる。ランキングにもユーザー名で載る。</p>
    <p class="sub">現在のセーブ：所持金 ${yen(S.money)}・累計${S.total}匹・図鑑${dexTotal()}種・水槽${S.tank.length}/${S.tankCap}匹</p>
    <button class="btn glass-chip btnBlock" style="margin-top:.75rem;padding:.75rem" onclick="accountLogout()">ログアウト</button>
  </div>`
    :`<div class="glass-panel panel" style="border-radius:1.5rem">
    <h3 class="font-mincho" style="margin:0;font-size:1.25rem;font-weight:900">端末内保存で遊んでいる</h3>
    <p class="sub" style="line-height:1.625">登録しなくても本編は全部遊べる。ただしランキングに載るのは登録済みユーザーのみ。登録すると、別端末で続きを遊べて、所持金ランキングと主の記録にユーザー名で載る。今のセーブはそのまま引き継がれる。</p>
    <p class="sub">現在のセーブ：所持金 ${yen(S.money)}・累計${S.total}匹・図鑑${dexTotal()}種・水槽${S.tank.length}/${S.tankCap}匹</p>
  </div>`;
  const forms=auth?'':`
  <div class="glass-panel panel" style="border-radius:1.5rem">
    <h3 class="font-mincho" style="margin:0;font-size:1.25rem;font-weight:900">登録してこのセーブを引き継ぐ</h3>
    ${API_BASE?'<p class="sub">今の端末内セーブをそのまま引き継いで登録する。未登録時代の記録もランキングに載る。</p>'
      :'<p class="sub">公開版のアカウント登録（ユーザー名＋パスワード）は準備中です。始まったら、ここから今のセーブを引き継いで登録できるようになります。それまでは端末内保存で遊んでください。</p>'}
    <label class="f"><span>ユーザー名（ゲーム専用・ランキング表示名）</span><input type="text" id="regName" ${dis} maxlength="20" autocomplete="username" placeholder="例：ドージ釣り師"></label>
    <label class="f"><span>パスワード（8文字以上・ゲーム専用）</span><input type="password" id="regPw" ${dis} autocomplete="new-password" placeholder="パスワード"></label>
    <label class="f"><span>パスワード（確認）</span><input type="password" id="regPw2" ${dis} autocomplete="new-password" placeholder="もう一度入力"></label>
    <button class="btn btnRed btnBlock" style="margin-top:1rem;padding:.875rem;font-size:1.125rem" ${dis||accountBusy?'disabled':''} onclick="accountRegister()">${accountBusy?'送信中…':'登録する（今のセーブを引き継ぐ）'}</button>
  </div>
  <div class="glass-panel panel" style="border-radius:1.5rem">
    <h3 class="font-mincho" style="margin:0;font-size:1.25rem;font-weight:900">すでに登録済みの人はこちら</h3>
    <p class="sub" style="line-height:1.625">ログインすると、そのアカウントのセーブに切り替わる。今の端末内保存のセーブには戻れなくなるので、引き継ぎたい場合は先に上の登録を済ませよう。</p>
    ${API_BASE?`
    <label class="f"><span>ユーザー名</span><input type="text" id="loginName" autocomplete="username" placeholder="ユーザー名"></label>
    <label class="f"><span>パスワード</span><input type="password" id="loginPw" autocomplete="current-password" placeholder="パスワード"></label>
    <button class="btn glass-chip btnBlock" style="margin-top:.75rem;padding:.75rem" ${accountBusy?'disabled':''} onclick="accountLogin()">${accountBusy?'送信中…':'ログイン'}</button>`
    :'<button class="btn glass-chip btnBlock" style="margin-top:.75rem;padding:.75rem" disabled>ログイン画面を開く（準備中）</button>'}
  </div>`;
  $('#account').innerHTML=`
  <h2 class="screenTitle screen-title font-mincho">アカウント</h2>
  <div style="display:flex;flex-direction:column;gap:1rem;margin-top:1rem">
  <div class="warnRed" role="alert" style="margin-top:0">⚠ これは趣味程度のゲームです。万一の情報流出に備え、普段使っているパスワードやユーザー名は絶対に入れないでください。ゲーム専用の名前とパスワードを使ってください。パスワードを忘れると復旧できません。</div>
  ${accountError?`<div class="warnRed" role="alert" style="margin-top:0">${esc(accountError)}</div>`:''}
  ${statusPanel}
  <div class="warnGold" role="alert" style="margin-top:0">⚠ 端末内保存のセーブは、この端末・このブラウザに保存されます。ブラウザのCookie・サイトデータを消去するとセーブも消えます。端末やブラウザを変えても引き継げません。大事なセーブはアカウント登録をおすすめします。</div>
  ${forms}
  ${resetPanelHTML('account')}
  <div>
    <button class="btn glass-chip btnBlock" style="padding:.875rem;color:#ff9a86" onclick="localStorage.removeItem('fishing-save-chosen');saveChoice()">端末内保存をやめて保存方法を選び直す</button>
    <p class="sub" style="text-align:center;font-size:.75rem">端末内保存をやめると、このセーブには戻れない。続けたい場合は先に登録しよう。</p>
  </div>
  </div>`;
}
/* ================= マニュアル / 設定 / 作成者 ================= */
const MANUAL_SECTIONS=[["1. 釣りの流れ", ["釣り場を選んで出発したら、画面をタップ（または下のボタン）でキャスト開始。もう一度タップで飛距離を決める。ゲージの左が浅場（小物が多い）、真ん中が中層、右が深場（大物・レアが多い）で、飛距離によって狙える場所と釣れる魚が変わる。右端の金色クリティカル帯でジャストに止めると一番遠くへ飛び、深場の沈み物際（渓流では対岸の流れの筋）に直撃して、物陰に付く強い魚・レア魚が出やすくなる。【風を読むキャスト】釣り画面の上に風向きと風速（例：風 右へ ▶ 4m）と狙い目（左の沈み物際・中央のポイント・右の岩陰、渓流では流れの筋）が表示される。キャストは風に流されるので、右へ流される風なら狙い目より少し左を狙う、という補正が要る。狙い目にピンポイントで落とすとレア魚が出やすくアタリも速く、外すとその逆になる。風は釣行ごとに変わり、釣行の途中でも時々変わるので、投げる前に風チップを確認しよう。竿を振りかぶって振り下ろす動きと、放物線を描くラインも見どころ。", "餌釣りはウキあり。チョンチョン・モゾモゾ・横走りは前アタリで、ここで合わせると逃げられる。ウキが大きく沈んで「！」が出たら本アタリ。【合わせのタイミング】前アタリで合わせると早合わせで魚が逃げる。本アタリの直後の一瞬で合わせると「完璧な合わせ！」で深く掛かり、ファイト中にバレにくく寄せも速い（感度の良い竿ほど完璧の窓が広い）。逆に合わせが遅れると餌を飲まれて糸が切れやすくなる。ルアーもガツンと来た瞬間の合わせが同じ判定になる。沈み方は魚で違い、繊細な魚はスッと消し込み、豪快な魚はバシャッと消える。感度の良い竿だと前アタリを言葉でも教えてくれる。ウキは風や流れで少しずつ移動していく。待っている間に左下の「竿先で誘う」ボタンを押すと、竿先をちょんと動かして餌を誘える。ウキが揺れてアタリが少し近づく。", "ルアーはウキなし。投げたら長押しで巻いて泳がせる。巻く速さは長押ししながら左右ドラッグで無段階に変えられる（右へドラッグで速巻き、左で遅巻き。キーボードは←→）。魚ごとに好みの速さがあって、繊細な魚はスロー、豪快な魚や力の強い魚は速巻きを好む。好みに合う速さで巻くほど食いやすく、速すぎると追ってきた魚影に見切られて反転され、遅すぎても反応は薄い。魚影の反応（詰めてくる／離れていく／反応が薄い）を見ながら速さを合わせるのが腕の見せどころ。標準の速さでただ巻くだけでもそこそこ釣れるので、最初はそのままで大丈夫。コツコツは前アタリ、ガツンと竿先が引き込まれたら本アタリ。アタリ判定は巻いている間だけ進み、止めている間は来ない。巻いている間に左下の「竿をしゃくる」ボタンを押すとルアーがダートする。しゃくりはタイミングが命で、前アタリで魚影が詰めた瞬間に合わせると一番効き、反応がない時の連打はほとんど効かない。ルアーのキャストはオーバーヘッド（上投げ）で、竿を頭上から振り下ろす。毛バリは勝手に流れて、ライズがなければ流れ切った時点で打ち直しになる（流れの筋に正確に落とすほど食われやすい）。", "このゲームは運だけじゃなく腕前が効く。キャストのクリティカル（金色帯ジャスト）、ルアーの巻き速度合わせ、しゃくりのタイミング、ファイトの方向合わせと緩める判断で、釣果は大きく変わる。かかったらファイト開始。操作は片手の親指ひとつ。画面か下のボタンを押しながら巻いて魚影を寄せ、魚が左右に走ったら押したまま同じ方向へドラッグして竿を倒す（キーボードはスペース＋←→）。いなせるとテンションが下がって魚も早く疲れる。小物の判定は甘めだが、大物・主ほど倒し方もシビアになる。魚が暴れたら指を離して緩めるのが基本。", "ドラグは最初からAUTO（自動調整）で、テンションに合わせて勝手に緩めたり締めたりしてくれる。自分で変えたい時は大きな「−弱める／＋強める」ボタンを押すと手動に切り替わり、「ドラグAUTO」ボタンで自動に戻る。糸の限界は固定ではなく、糸の強さを中心に竿のパワーとリールのドラグ性能で変わる（ファイト画面に「糸限界○%」と表示）。限界に近づくと警告が出て、ドラグが自動で少し緩むアシストも働くが、暴れている間も押し続けると限界を超えて糸が切れる。魚のスタミナが減ると暴れが弱くなるので、序盤は無理せず疲れさせるのも手。", "【ドラグと竿さばきは別物】ドラグはリールのブレーキ調整のこと。魚が強く引いた時に、どれくらいの力で糸がスプールから出ていくかを決める。ドラグが弱いと糸がズルズル出て切れにくいが魚を寄せにくく、強いと寄せやすいが糸に負担がかかって切れやすくなる。実際の釣りではリールのドラグノブを回して調整する。このゲームではファイト画面の「ドラグAUTO／−弱める／＋強める」がその操作で、AUTOならテンションを見て自動でブレーキの強さを変えてくれる。", "一方、左右に竿を倒すのは竿さばき（いなし）で、ドラグとは別の技術。魚が左右に走った時に同じ方向へ竿を倒すと、竿のしなりで引きを受け流して糸への負担を逃がせる。ゲームでは押しながら左右にドラッグする操作がこれに当たる。逆方向に倒すと魚と引っ張り合いになって糸に負担がかかる。つまり「ドラグ＝リールのブレーキの強さ」「竿を倒す＝竿の角度でいなす動き」で、両方を合わせて糸を切らさずに寄せるのがファイトの要。", "ファイト中は魚の正体は分からない。見えるのは水面下の魚影だけ。魚影・水しぶき・引きの強さで大物かどうかだけ分かる。アタリ待ちでは魚影が仕掛けに近づいてくるのが見える。", "釣り画面は3D表示で、水面の映り込みや霧、時間帯・天気で景色が変わる。動作が重いときは釣り画面左の「画質」ボタンか、メニューの「設定」で自動／高／中／低を切り替えられる（自動は端末の速さに合わせて調整する）。釣り上げた魚の表示や図鑑は今までどおりリアルなイラストで、水槽ではそのイラストの魚が3Dの水槽を泳ぐ。"]], ["2. 取り込み（円形タイミング判定）", ["魚を寄せ切ると、画面下に円形の判定が出る。針が円周を回るので、緑のゾーンに入った瞬間にタップすると釣り上げ成功。", "真ん中の金色ゾーンで止めると「ナイス！」で売値+20%ボーナス（普通の成功でも+5%）。ボーナスはその場で売るときだけ付く。", "外すと魚が暴れて少し離れ、もう一度寄せて再挑戦。何度も外すと逃げられる確率が上がる。大きい魚・レアな魚ほどゾーンが狭く針が速い。感度の良い竿やドラグの良いリールだと少し楽になる。", "釣り上げた瞬間に魚の正体・大きさ・売値が分かる。レア魚や大物は演出も派手になる。"]], ["3. 売る／水槽に入れる／料理する", ["釣り上げると「売る」か「水槽に入れる」かのポップアップが自動で出る。売ればその場でお金になる。選ぶ前にアプリを閉じたり更新したりすると、自動で売ったことになる。", "水槽は3D表示で、ドラッグすると視点が少し動き、泳ぐ魚をタップすると詳細が見られる。餌をやると魚が寄ってくる。水槽に入れた魚は泳いで育ち、放っておいても3日で約5%大きくなって売値が上がる（オフライン中も育ち、ろ過装置で短縮できる）。餌やり（1回¥50で約1%成長）で成長を早めることもできる。ただし売値の上限は釣った時の売値+5%までで、上限に達した魚には水槽画面で表示が出る。魚は死なない。水槽とろ過装置はアップグレードでき、入る匹数と育つ速さが上がる。", "図鑑とランキングには、売っても水槽に入れても記録される。","釣り上げた魚は「料理する」こともできる。魚ごとに代表料理（刺身・塩焼き・煮付け・天ぷら・唐揚げ・味噌汁）が決まっていて、料理は3工程ある。まず下処理（魚をなぞる／連打して鱗を落とす、刺身なら捌く）、次に調理法ごとの工程（刺身は切り方のタイミング3回、塩焼き・天ぷら・唐揚げは長押しの火加減、煮付け・味噌汁は温度を保つ煮込み）、最後に仕上げ・盛り付けのタイミング。各工程100点満点で、総合評価が「極上」なら生売りの×1.35、「上手」×1.22、「普通」×1.12、「いまいち」×1.04（材料費として売値の約4%を引く）。全部の工程を完璧にこなさないと極上にはならない。水槽の魚も料理でき、その場合は育った売値が元になる。途中でやめても魚は消えない。料理して売るか、食べてバフにするか選べる。"]], ["4. お金の仕組み", ["釣り場への入場は無料。お金がかかるのは船代（桟橋は無料、船は半日・1日・沖便で料金が違う）と釣り具・修理・水槽の餌やアップグレード。", "魚を売って稼ぐのが基本。売値は魚種と大きさで決まる市場価格寄りで、小物は数百円、大物や高級魚ほど高い。桟橋は無料なので、お金が尽きても釣りは続けられる。", "詰み防止の救済として、所持金がボート半日代（¥3,000）に届かない時は、釣り場一覧に「釣具屋で手伝う」ボタンが現れて日当¥3,000がもらえる。収支は釣具屋画面の下の履歴で確認できる。"]], ["5. 装備", ["竿・リール・糸・毛バリ竿・餌／ルアー／毛バリを釣具屋で買って装備する。買った道具は「装備」画面で一覧でき、装備の変更もできる。釣り場の準備画面と釣り画面（ファイト中以外）からも付け替えられる。装備した竿・リールは釣り画面の見た目にも反映され、色・長さ・太さ・大きさが商品ごとに変わる。", "装備には使える水域がある。フライロッドと毛バリは渓流専用、竿・リールと餌／ルアーは湖・海用。糸だけは全水域共通で、渓流ではリーダー代わりになる。合わない餌・毛バリのままだと出発できないので、準備画面の案内から付け替えよう。", "装備画面は「湖・海用」「渓流用」「すべての持ち物」の3タブ。湖・海用セット（竿・リール・糸・餌／ルアー）と渓流用セット（フライロッド・糸・毛バリ）は、アイテムをタップするとその枠専用の持ち物一覧が出て付け替えられ、最後に「保存」を押すとセットと今の装備に反映される（保存するまでは仮選択で、未保存の変更には表示が出る）。すべての持ち物タブでは所持品の一覧からその場で装備したり売ったりできる。釣り場の準備画面からも、保存したセットをワンタップで一括装備でき、その釣り場に合ったセットには「この釣り場向け」と表示される。", "良い竿は感度と粘り、良いリールはドラグと巻き速度が上がり、大物とのファイトが楽になる。糸は太さと強さのランクがあり、太い糸ほど切れにくく大物を寄せやすいが、飛距離は少し落ちる。細いPEは強さと飛距離と感度を両立する代わりに高価。餌やルアーは釣れる魚の傾向に影響する。", "【糸（ライン）装備】糸も竿やリールと同じ装備で、釣具屋の「糸」タブで買って「装備」や装備変更から付け替える。種類はナイロン（しなやかで安い）、フロロカーボン（沈みやすく根ズレに強い）、PE（細くて強く感度と飛距離も良いが高価）の3系統で、号数が大きいほど太くて強い。太い糸ほど糸の限界（切れるテンション）が上がり、テンションも上がりにくく大物を寄せやすいが、キャストの飛距離は少し落ちる。竿のパワーとリールのドラグ性能でも限界は少し上がり、耐久が減った装備では下がる。細い糸はよく飛んで感度も良いが、大物の突っ込みで切れやすい。狙う魚に合わせて選ぼう。糸にも耐久があり、ファイトや糸切れで傷んで強さが落ちる。装備画面か釣具屋で巻き替え（修理）すれば新品に戻る。最上位はマグロ専用のPE12号＋極太リーダーで、大間の主と戦うなら必須級。", "上級装備は最初から買えない。累計で釣った数・図鑑の登録数・解放した釣り場のどれかが条件に達すると買えるようになる。買えない道具には「あと○○で解放」と表示される。", "最上位はマグロ専用ランク。大間・遠洋向けの竿・リール・糸・仕掛けで、旗艦より高額だが大物戦で別格に効く（主との戦いで糸への負担が減り、寄せる速度が上がる）。竿もリールも見た目から大きく重厚になる。大間が開く頃に買えるようになる。"]], ["6. 耐久値と修理", ["竿・リール・毛バリ竿・糸には耐久値（100）があり、ファイトのたびに少し減る。大物をかけた時・糸切れ・取り込み判定を外した時は大きく減る。糸は傷むと強さが落ちて切れやすくなる。", "耐久が50を切ると性能が少し落ち、0になると壊れて装備できなくなる（道具自体は消えない）。", "修理は装備画面と釣具屋のどちらでもできる（糸は巻き替え）。各カードの「修理」ボタンから、修理チケットがあれば無料修理も選べる。修理代は装備の価格帯と減り具合で決まり、上級装備ほど高い。装備と釣具屋で耐久の残りを確認できる。"]], ["7. 釣り場と解放", ["最初は摩周湖と東京湾。前の釣り場の魚を5割半ほど図鑑に登録すると、次の釣り場が解放される（十和田湖は摩周湖か東京湾のどちらか）。順番は十和田湖・奥入瀬渓流・芦ノ湖・諏訪湖・上高地・瀬戸内海・四万十川・慶良間諸島、そして最終ステージの大間。解放条件と今の達成は釣り場一覧に「○種中○種（今 ○/○種）」と表示される。", "湖と海は桟橋（無料）と船が選べ、桟橋でしか釣れない魚・船でしか釣れない魚がいる。解放に船で釣れる魚が必要な場合は、釣り場一覧の解放条件にその旨が表示される。渓流は毛バリ専用で、流れの筋に正確に落とす精度勝負。", "最終ステージの大間だけは遠洋の沖合便のみで、桟橋・半日便・1日便では出られない。本マグロも大間の主も、沖合便でしか釣れない。", "時間帯（朝まずめ・昼・夕まずめ・夜）と天気で背景や魚の活性が変わる。【まずめとは】朝まずめは夜明け前後、夕まずめは日没前後の、薄暗い時間帯のこと。実際の釣りでも、この時間は魚が餌を追って活発に動くので「まずめ時」と呼ばれて一番釣れる時間とされている。このゲームの時間はゲーム内時刻で、現実の12時間で1日が回る2倍速（現実の0時＝ゲーム内0時）。ゲーム内4〜8時が朝まずめ、16〜19時が夕まずめで、トップ・準備画面・釣り画面に「ゲーム内 ○○:○○」と表示される。例えば現実の14時はゲーム内4時で朝まずめ、現実の20時はゲーム内16時で夕まずめになるので、遊ぶ時間帯が限られていてもまずめを狙える。まずめの間はレアな魚が出やすくなるので、大物を狙うならまずめ時がチャンス。【潮と活性】海の釣り場では潮がゲーム内約12.42時間周期で満ち引きし、上げ潮・下げ潮で潮が動く時間は魚の活性が上がり、満潮・干潮の潮止まりは渋くなる。準備画面の「今日のコンディション」で潮位グラフと時間帯ごとの活性、天気・風まで確認できる。釣り画面の上にも潮と活性（高・中・低）が表示されるので、活性が高い時間に船代を払う、渋い時間は桟橋で粘る、といった読みもできる。曇りや雨は魚の警戒が薄れて活性が上がり、晴天の昼は渋め。"]], ["8. ランキングと主クラス", ["ランキングは所持金の多い順、主の記録（ボス魚の大きさ順）、釣り場別（その場所で一番高く売れた魚の金額順、サイズも表示）の3種類で、どれもアカウント登録済みユーザーのみ載る。未登録の端末保存では載らないので、載りたい人は登録しよう（セーブはそのまま引き継がれる。未登録時代の記録も登録すれば載る）。", "各釣り場には主クラス（ボス魚）がいる。かかった瞬間に画面が暗転して「主が現れた」と表示され、引きも暴れも桁違いに重い。釣り上げると称号がもらえ、「主の記録」ランキングに誰が・どの主を・何cm・いつ釣ったかが残る（載るのは登録済みユーザーのみ。未登録時代の記録も、登録すれば載る）。", "主は本気で強い。暴れは長く頻繁で、巻いている間のテンションの上がりも速く、緩めると大きく離れる。取り込みの円形判定もゾーンが狭く針が速い上に、外すと初回から逃げられることがある。序盤の釣り場の主でも中級装備で1分近い激闘になり、後半の主は旗艦級の装備が前提。装備を整えてから挑もう。", "ただし主も無限の体力ではない。長く戦い続けると少しずつ疲れて動きが鈍るので、糸を切らさず冷静に緩め続けられれば、最後は必ず寄せられる。", "最終ボス「大間の主・巨大本マグロ」は他の主とは別格で、旗艦装備と上手い操作でも数分かかる。疲れ始めるのも遅いが、疲れ切れば大きく弱る。マグロ専用装備を揃えて、焦らず緩め続けるのが勝ち筋。売値は全魚で最高クラス。", "主クラス11種は、図鑑・釣果画面・主の記録・水槽のどこでも金枠と金色のオーラ付きで表示される（図鑑では一回り大きい）。登録済みの魚は画像をタップすると詳しい知識が見られる。"]], ["9. アカウントと端末内保存の注意", ["アカウント登録は任意。登録しなくても本編は全部遊べるが、ランキングに載るのは登録済みユーザーのみ。登録は、別端末で続きを遊びたい人と、ランキングに載りたい人向け。", "端末内保存のセーブは、この端末・このブラウザに保存される。ブラウザのCookie・サイトデータを消去するとセーブも消え、端末やブラウザを変えても引き継げない。", "パスワードを忘れると復旧できない。大事なセーブはアカウント登録がおすすめ。"]],["10. 装備ガチャと修理チケット",["釣具屋には装備ガチャがある。1回¥3,000、10連¥27,000で、竿・リール・糸・フライロッド・餌／ルアー／毛バリからランダムで1点が出る（入門セットは出ない）。排出されるのは解放済みのランクまでで、未解放の高ランク装備は出ない。10連では10個目が保証枠になり、上級ランク以上の装備が1個確定する（保証枠の中身は通常の上級以上の比率通りで、上級が大半、旗艦・マグロ専用は稀）。上級ランクがまだ解放されていない間は、解放済みの中で一番上のランクが確定する。","排出率は釣具屋のガチャ欄に、今の解放状況に合わせた数値で表示される。高ランクほど出にくい設定なので、欲しい装備を確実に手に入れたい時は定価で買う方が確実。ガチャは運試しと割り切ろう。","すでに持っている装備が出た場合は、修理チケット1枚に変換される。修理チケットを使うと、竿・リール・毛バリ竿・糸の修理（糸は巻き替え）が無料になる。所持枚数は釣具屋と装備画面で確認でき、修理ボタンから使える。","不要になった装備は、装備画面と釣具屋の「売る」ボタンで売却できる。売値は定価の70%×耐久率（10円単位切り捨て）で、耐久が減っているほど安くなる。餌・ルアー・毛バリは耐久がないので70%。装備中のものと入門セットは売れないので、売りたい時は先に付け替えよう。壊れた装備（耐久0）は¥0になるので、売る前に修理代と見比べるのも手。"]],["11. 実績",["メニューの「実績」から一覧が見られる。累計釣果・図鑑・主討伐・所持金・ガチャなど、条件を満たすと達成になり、画面中央にポップアップで知らせる。達成済みは色付き、未達成はグレーで進捗（○/○）も表示される。","金枠の「鬼畜実績」は図鑑コンプリートや主クラス全討伐など、達成が大変なもの。「ふざけた実績」は糸を切りまくるとか、財布が軽くなるとか、そういうやつ。","報酬はない。称号だけ。達成した実績はポップアップや一覧からXでシェアできる。実績の状態はセーブに保存され、アカウント登録すれば別端末にも引き継がれる。"]],["12. 料理とレシピ図鑑",["料理を食べると、次の釣行にバフが付く。刺身と味噌汁はレア魚が出やすく、塩焼きと唐揚げは合わせの完璧判定が広がり、煮付けと天ぷらはアタリが速くなる。持続は料理の評価次第で10〜15投。重ねがけはできず、新しく食べると上書きされる。残り投数は釣り画面の活性チップに表示される。","作った料理はレシピ図鑑に記録される（魚図鑑画面の上部に収集率、各魚のカードに料理名と最高評価）。全120種ぶんあるので、図鑑コンプリートのついでに集めてみよう。料理の売値はランキングの釣果記録には入らない（記録は釣り上げ時点の売値のまま）。"]]];
function renderManual(){
  $('#manual').innerHTML=`
  <h2 class="screenTitle screen-title font-mincho">マニュアル</h2>
  <p class="sub">遊び方と仕組みのまとめ。困ったらここを見よう。</p>
  ${MANUAL_SECTIONS.map(([title,body])=>`<article class="glass-panel panel manualCard" style="border-radius:1.25rem">
    <h3 class="font-mincho" style="font-weight:900">${title}</h3>
    ${body.map(line=>`<p>${esc(line)}</p>`).join('')}
  </article>`).join('')}
  <button class="btn btnRed btnBlock" style="margin-top:1.25rem;padding:1rem;font-size:1.125rem" onclick="show('spots')">釣りに行く（釣り場を選ぶ）</button>`;
}
function renderSettings(){
  const pop=$('#settingsPop');if(!pop)return;
  pop.style.display=settingsOpen?'block':'none';
  if(!settingsOpen){renderNav();return}
  pop.innerHTML=`
    <div style="display:flex;align-items:center;justify-content:space-between">
      <h2 class="font-mincho" style="margin:0;font-size:1.125rem;font-weight:900">設定</h2>
      <button class="btn glass-chip" style="width:2rem;height:2rem;padding:0" aria-label="設定を閉じる" onclick="settingsOpen=false;renderSettings()">×</button>
    </div>
    <p style="margin:.75rem 0 0;font-size:.875rem;font-weight:700">画質（3D釣り画面）</p>
    <div style="display:flex;gap:.375rem;margin-top:.375rem" role="group" aria-label="画質の選択">
      ${[['auto','自動'],['high','高'],['mid','中'],['low','低']].map(([v,label])=>
        `<button class="${S.quality===v?'on':'glass-chip'}" aria-pressed="${S.quality===v}" aria-label="画質を${label}にする" style="flex:1;border-radius:999px;padding:.5rem;font-size:.875rem;font-weight:900;${S.quality===v?'background:var(--accent);color:#fff':''}" onclick="S.quality='${v}';save();syncQualityToScene();renderSettings()">${label}</button>`).join('')}
    </div>
    <p style="margin:.125rem 0 0;font-size:11px;color:rgba(255,255,255,.75)">釣り画面の画質ボタンと連動する。自動は端末の速さに合わせて調整する。</p>
    <label class="f" style="display:flex;align-items:center;justify-content:space-between">
      <span style="margin:0">音全体</span>
      <input type="checkbox" aria-label="音全体のオンオフ" ${S.sound!==false?'checked':''} style="width:1.25rem;height:1.25rem;accent-color:#d64533" onchange="S.sound=this.checked;save()"></label>
    <label class="f" style="display:flex;align-items:center;justify-content:space-between">
      <span style="margin:0">バイブレーション（対応端末のみ）</span>
      <input type="checkbox" aria-label="バイブレーションのオンオフ" ${S.vibe?'checked':''} style="width:1.25rem;height:1.25rem;accent-color:#d64533" onchange="S.vibe=this.checked;save()"></label>
    ${[['volBgm','BGM'],['volSfx','効果音（アタリ・ドラグ等）'],['volAmb','環境音（水・風・鳥・船）']].map(([id,label])=>`
    <label class="f"><span style="display:flex;justify-content:space-between"><span>${label}</span><span style="color:var(--dim)">${Math.round((S[id]??0.5)*100)===0?'オフ':Math.round((S[id]??0.5)*100)+'%'}</span></span>
      <input type="range" min="0" max="1" step=".01" value="${S[id]??0.5}" aria-label="${label}の音量"
        oninput="S.${id}=+this.value;save();applyVolumes()" onchange="renderSettings()"></label>`).join('')}
    <p class="sub" style="margin-top:.75rem;font-size:.75rem;line-height:1.625">環境音は釣り場で変わる（湖は水音と鳥、海は波、渓流はせせらぎ、船上はエンジン音・船体に当たる波・きしみ）。ファイト中はBGMと糸の音が盛り上がる。音は最初のタップ以降に始まる。音量はこの端末に保存される。</p>`;
  renderNav();
}
function renderCreator(){
  $('#creator').innerHTML=`
  <h2 class="screenTitle screen-title font-mincho">作成者</h2>
  <div class="glass-panel" style="margin-top:1rem;padding:1.25rem;border-radius:1.5rem">
    <p style="margin:0;font-weight:700;line-height:1.625">「日本全国釣り紀行」は、AI秘書と暮らす日々の管理人が作ったブラウザ釣りゲームです。摩周湖から慶良間諸島まで、日本の有名な釣り場を巡って魚を集めよう。</p>
    <p class="dim" style="margin:.75rem 0 0;line-height:1.625">制作の裏側や日々の記録は、管理人のページで公開しています。</p>
    <a href="https://rakurashi.github.io/ai-hisho-diary/profile.html" target="_blank" rel="noopener noreferrer" style="text-decoration:none">
      <button class="btn btnBlock" style="margin-top:1.25rem;background:var(--accent);color:#fff;padding:.875rem 1.25rem">管理人ページを見る（外部サイト）↗</button></a>
    <p class="sub" style="text-align:center;font-size:.75rem;font-weight:700">※ 外部サイト「AI秘書と暮らす日々」へ移動します</p>
    <p class="dim" style="margin:1rem 0 0;line-height:1.625">バグ・不明点はメールでお知らせください。返信できない場合もありますが、確認して直します。</p>
    <p style="margin:.5rem 0 0"><a href="mailto:biwako@muse.ai?subject=%E3%80%8C%E6%97%A5%E6%9C%AC%E5%85%A8%E5%9B%BD%E9%87%A3%E3%82%8A%E7%B4%80%E8%A1%8C%E3%80%8D%E3%81%AB%E3%81%A4%E3%81%84%E3%81%A6" style="color:var(--gold);font-weight:700;text-decoration:underline;word-break:break-all">biwako@muse.ai</a></p>
  </div>`;
}
/* ================= 3D（scene3d.js：スペース版原本 scene3d.tsx 移植） =================
   写真背景を下に敷き、3D描画が始まったら切り替える。失敗時は写真のまま
   （絶対に無地にしない）。three.js は同梱ファイル、CDN不使用。 */
let sceneHandle=null,sceneLoading=null,glOK=false,propsRaf=null;
const QUALITY_TO_SCENE={auto:'auto',high:'2',mid:'1',low:'0'};
const QUALITY_FROM_SCENE={auto:'auto','2':'high','1':'mid','0':'low'};
function syncQualityToScene(){
  const v=QUALITY_TO_SCENE[S.quality]||'auto';
  try{localStorage.setItem('fishing-quality',v)}catch(e){}
  window.dispatchEvent(new CustomEvent('fishing-quality-change',{detail:v}));
  if(typeof tank3dHandle!=='undefined'&&tank3dHandle)tank3dHandle.setQuality(S.quality||'auto');
}
function cycleQuality(){if(sceneHandle)sceneHandle.cycleQuality()}
function glLoading(on){const el=$('#glLoading');if(el)el.style.display=on?'flex':'none'}
function glFallback(){
  glOK=false;glLoading(false);
  const fb=$('#glFallback'),host=$('#glHost'),qb=$('#qualityBtn');
  if(fb&&curSpot){fb.style.backgroundImage=`linear-gradient(rgba(5,20,38,.05),rgba(5,20,38,.35)),url(${A(curSpot.bg)})`;fb.style.display='block'}
  if(host)host.style.visibility='hidden';
  if(qb)qb.style.display='none';
  const m=$('#msg');if(m&&phase==='idle')m.textContent='3D表示が使えないため、写真背景で表示中';
}
function sceneProps(){
  const isStream=curSpot.kind==='stream';
  const rodItem=gear(S.equip[isStream?'flyrod':'rod']);
  const reelItem=gear(S.equip.reel);
  const b=biteState;
  let vp={idle:'idle',gauge:'gauge',wait:'waiting',bite:'bite',fight:'fight',circle:'landing',caught:'caught'}[phase]||'idle';
  if(phase==='wait'&&b&&performance.now()-b.castAt<720)vp='casting';
  const kind=tackleKindOf(gear(S.equip.tackle));
  /* 着水表示は狙い位置から風ドリフト分だけ流れて落ちる */
  let aimDisp=aimX;
  if(b&&b.landingX!==undefined&&(phase==='wait'||phase==='bite'||phase==='fight'||phase==='circle')){
    const k=phase==='wait'?Math.min(1,(performance.now()-b.castAt)/720):1;
    aimDisp=b.aimAtCast+(b.landingX-b.aimAtCast)*k;
  }
  return {
    spot:{id:curSpot.id,kind:curSpot.kind},
    phase:vp,
    bobberX:44+gauge*0.36,
    fakeDip:false,
    tension:fight?fight.tension:phase==='bite'?55:10,
    progress:fight?fight.prog:0,
    hooked:hooked?{def:{rarity:hooked.rarity,maxSize:hooked.max},sizeCm:fight?fight.size:hooked.min}:null,
    struggling:!!(fight&&fight.struggling),
    weather,timeBand:timeBand(),
    mode:{pier:'shore',stream:'free',half:'boat-half',full:'boat-full',offshore:'boat-offshore'}[mode]||'shore',
    flyDrift:b?b.drift:0,
    holding:!!((fight&&fight.holding)||(b&&b.retrieving)),
    rodRank:rodItem?rodItem.rank:1,
    reelRank:isStream?(rodItem?rodItem.rank:1):(reelItem?reelItem.rank:1),
    tackleKind:isStream?'kebari':kind,
    preBiteStyle:phase==='wait'&&b&&b.pre?b.preStyle:null,
    sinkStyle:hooked?(hooked.bite==='繊細'?'slow':hooked.bite==='豪快'?'fast':'normal'):'normal',
    runDir:fight?fight.dir:0,
    rodLean:(phase==='idle'||phase==='gauge')?aimX:(dragX>26/60?1:dragX<-26/60?-1:0),
    aimX:aimDisp,
    wind:{dir:wind.dir,speed:wind.speed},
    approach:phase==='wait'&&b?(b.isLure?(b.follow?(b.turned?Math.max(0,.85-(b.prog-b.turnAt)*1.2):Math.min(.9,b.prog*.9)):0):Math.min(1,b.prog)):0,
    lureRetrieve:b&&b.isLure?Math.min(1,b.prog):0,
    twitchSeq:b?b.twitchSeq||0:0,
    rigDrift:b?b.drift*10:0,
    rodItemId:rodItem?rodItem.id:undefined,
    reelItemId:reelItem?reelItem.id:undefined,
    qualityControl:true,
    bgSrc:A(curSpot.bg),
  };
}
function startPropsLoop(){
  if(propsRaf)return;
  const step=()=>{propsRaf=requestAnimationFrame(step);
    if(sceneHandle&&curScreen==='fishing'){try{sceneHandle.update(sceneProps())}catch(e){glFallback()}}};
  propsRaf=requestAnimationFrame(step);
}
async function init3D(){
  const host=$('#glHost'),fb=$('#glFallback'),qb=$('#qualityBtn');
  if(!host||!curSpot)return;
  /* 写真背景を先に敷く（読み込み中も無地にしない） */
  if(fb){fb.style.backgroundImage=`linear-gradient(rgba(5,20,38,.05),rgba(5,20,38,.35)),url(${A(curSpot.bg)})`;fb.style.display='block'}
  host.style.visibility='hidden';glLoading(true);
  syncQualityToScene();
  try{
    if(!sceneLoading)sceneLoading=import('./scene3d.js?v=20261228bl');
    const mod=await sceneLoading;
    if(sceneHandle){sceneHandle.dispose();sceneHandle=null}
    host.innerHTML='';
    let firstFrame=true;
    sceneHandle=mod.mountScene3D(host,sceneProps(),st=>{
      if(st.failed){glFallback();return}
      const qbtn=$('#qualityBtn');if(qbtn)qbtn.textContent=st.qualityLabel;
      const saved=(()=>{try{return localStorage.getItem('fishing-quality')}catch(e){return null}})();
      if(saved&&QUALITY_FROM_SCENE[saved]&&S.quality!==QUALITY_FROM_SCENE[saved]){S.quality=QUALITY_FROM_SCENE[saved];save()}
    });
    if(sceneHandle.failed){glFallback();return}
    if(qb){qb.style.display='';qb.textContent=sceneHandle.qualityLabel}
    startPropsLoop();
    /* 描画が始まってから写真を外す。5秒描けなければ写真フォールバック */
    const t0=performance.now();
    (function check(){
      const cv=host.querySelector('canvas');
      if(cv&&cv.width>10&&cv.height>10){
        requestAnimationFrame(()=>requestAnimationFrame(()=>{
          glOK=true;glLoading(false);host.style.visibility='visible';
          if(fb)fb.style.display='none';
        }));
        return;
      }
      if(performance.now()-t0>5000){glFallback();return}
      setTimeout(check,120);
    })();
  }catch(e){console.error('3D init error',e);glFallback()}
}
/* ================= 音 ================= */
let AC=null,ambGain,bgmGain,sfxGain,bgmTimer=null,bgmHeat=0,bgmHeatTarget=.08,bgmDuck=1;
let ambFilter=null,ambLfo=null,ambLfoGain=null,boatNodes=null,creakTimer=null;
function applyVolumes(){
  if(!AC)return;
  const on=S.sound!==false?1:0;
  ambGain.gain.value=on*(S.volAmb??.35)*.34;
  bgmGain.gain.value=on*(S.volBgm??.5)*.34*bgmDuck;
  sfxGain.gain.value=on*(S.volSfx??1);
}
function initAudio(){
  if(AC)return;
  try{
    AC=new (window.AudioContext||window.webkitAudioContext)();
    ambGain=AC.createGain();ambGain.connect(AC.destination);
    bgmGain=AC.createGain();bgmGain.connect(AC.destination);
    sfxGain=AC.createGain();sfxGain.connect(AC.destination);
    applyVolumes();
    const len=AC.sampleRate*2,buf=AC.createBuffer(1,len,AC.sampleRate),d=buf.getChannelData(0);
    let last=0;for(let i=0;i<len;i++){const w=Math.random()*2-1;last=(last+.02*w)/1.02;d[i]=last*3.2}
    const src=AC.createBufferSource();src.buffer=buf;src.loop=true;
    ambFilter=AC.createBiquadFilter();ambFilter.type='lowpass';ambFilter.frequency.value=450;
    ambLfo=AC.createOscillator();ambLfoGain=AC.createGain();
    ambLfo.frequency.value=.05;ambLfoGain.gain.value=.18;
    const ag=AC.createGain();ag.gain.value=.55;ambLfo.connect(ambLfoGain);ambLfoGain.connect(ag.gain);
    src.connect(ambFilter);ambFilter.connect(ag);ag.connect(ambGain);src.start();ambLfo.start();
    /* BGM：日本の田舎風。ヨナ抜き音階（ドレミソラ）の懐かしい旋律を篠笛風に、
       琴の爪弾きと三味線のバチを静かに添える。ファイトで熱くなる変化は維持 */
    const mf=m=>440*Math.pow(2,(m-69)/12); /* MIDI→周波数 */
    /* 8小節の旋律（ヨナ抜き：C D E G A のみ）。[小節,ステップ,MIDI,長さステップ] */
    const MELODY=[
      [0,0,76,6],[0,8,74,4],[0,12,72,4],
      [1,0,69,8],[1,8,72,4],[1,12,74,4],
      [2,0,76,6],[2,6,74,2],[2,8,72,4],[2,12,69,4],
      [3,0,67,8],[3,8,69,4],[3,12,72,4],
      [4,0,76,6],[4,8,79,4],[4,12,76,4],
      [5,0,74,8],[5,8,72,4],[5,12,74,4],
      [6,0,69,6],[6,6,72,2],[6,8,74,4],[6,12,76,4],
      [7,0,72,12],[7,12,67,4]];
    /* 小節ごとの和音（C→Am→F→G→C→Am→F→C）。伴奏の音もヨナ抜き内から選ぶ */
    const CHORDS=[
      {bass:48,pad:[60,64,67],koto:[72,76,79,74]},
      {bass:45,pad:[57,60,64],koto:[69,72,76,67]},
      {bass:41,pad:[57,60,64],koto:[69,72,76,74]},
      {bass:43,pad:[55,62,67],koto:[67,74,79,74]},
      {bass:48,pad:[60,64,67],koto:[72,76,79,74]},
      {bass:45,pad:[57,60,64],koto:[69,72,76,67]},
      {bass:41,pad:[57,60,64],koto:[69,72,76,74]},
      {bass:48,pad:[60,64,67],koto:[67,72,76,72]}];
    let step=0;
    const note=(fr,dur,type,vol,when=0)=>{const o=AC.createOscillator(),gn=AC.createGain();
      o.type=type;o.frequency.value=fr;const t0=AC.currentTime+when;
      gn.gain.setValueAtTime(0,t0);gn.gain.linearRampToValueAtTime(vol,t0+.02);
      gn.gain.exponentialRampToValueAtTime(.001,t0+dur);
      o.connect(gn);gn.connect(bgmGain);o.start(t0);o.stop(t0+dur+.05)};
    const flute=(midi,dur,vol)=>{ /* 篠笛風：息のノイズ＋ビブラート＋ゆっくりした立ち上がり */
      const fr=mf(midi),t0=AC.currentTime;
      const o=AC.createOscillator(),gn=AC.createGain();
      o.type='sine';o.frequency.value=fr;
      const vib=AC.createOscillator(),vibG=AC.createGain();
      vib.frequency.value=5.2;vibG.gain.setValueAtTime(0,t0);
      vibG.gain.linearRampToValueAtTime(fr*.006,t0+Math.min(.5,dur*.6));
      vib.connect(vibG);vibG.connect(o.frequency);
      gn.gain.setValueAtTime(0,t0);
      gn.gain.linearRampToValueAtTime(vol,t0+.09);
      gn.gain.setValueAtTime(vol,Math.max(t0+.09,t0+dur-.12));
      gn.gain.linearRampToValueAtTime(.0001,t0+dur);
      o.connect(gn);gn.connect(bgmGain);
      o.start(t0);o.stop(t0+dur+.05);vib.start(t0);vib.stop(t0+dur+.05);
      note(fr*2,dur*.7,'sine',vol*.14); /* 笛の倍音を薄く */
      const len=Math.floor(AC.sampleRate*Math.min(dur,.4)),buf=AC.createBuffer(1,len,AC.sampleRate),d=buf.getChannelData(0);
      for(let i=0;i<len;i++)d[i]=(Math.random()*2-1)*(1-i/len)*.5;
      const src=AC.createBufferSource();src.buffer=buf;
      const f=AC.createBiquadFilter();f.type='bandpass';f.frequency.value=fr*2;f.Q.value=1.2;
      const ng=AC.createGain();ng.gain.value=vol*.35;
      src.connect(f);f.connect(ng);ng.connect(bgmGain);src.start();
    };
    const koto=(midi,vol)=>{ /* 琴風：爪弾きの速い減衰＋倍音 */
      const fr=mf(midi);
      note(fr,1.1,'triangle',vol);note(fr*2,.5,'sine',vol*.4);note(fr*3.01,.25,'sine',vol*.15)};
    const shamisen=(midi,vol)=>{ /* 三味線風：バチの打撃ノイズ＋短く切れる胴鳴り */
      const fr=mf(midi),t0=AC.currentTime;
      const o=AC.createOscillator(),gn=AC.createGain(),f=AC.createBiquadFilter();
      o.type='square';o.frequency.value=fr;
      f.type='lowpass';f.frequency.setValueAtTime(2400,t0);
      f.frequency.exponentialRampToValueAtTime(700,t0+.18);
      gn.gain.setValueAtTime(vol,t0);
      gn.gain.exponentialRampToValueAtTime(.001,t0+.22);
      o.connect(f);f.connect(gn);gn.connect(bgmGain);o.start(t0);o.stop(t0+.3);
      const len=Math.floor(AC.sampleRate*.03),buf=AC.createBuffer(1,len,AC.sampleRate),d=buf.getChannelData(0);
      for(let i=0;i<len;i++)d[i]=(Math.random()*2-1)*(1-i/len);
      const src=AC.createBufferSource();src.buffer=buf;
      const hf=AC.createBiquadFilter();hf.type='highpass';hf.frequency.value=2500;
      const ng=AC.createGain();ng.gain.value=vol*.8;
      src.connect(hf);hf.connect(ng);ng.connect(bgmGain);src.start();
    };
    const tickBgm=()=>{
      if(!AC)return;
      bgmHeat+=(bgmHeatTarget-bgmHeat)*.08;
      const bar=Math.floor(step/16)%8,s=step%16,ch=CHORDS[bar],heat=bgmHeat;
      const stepMs=heat>.5?178:heat>.25?216:258; /* 静かでゆったり。ファイトで速くなる */
      if(s===0)ch.pad.forEach(m=>note(mf(m),3.4,'triangle',.016+heat*.014)); /* 薄い和音 */
      if(s===0)note(mf(ch.bass),1.6,'sine',.11+heat*.1);
      if(s===8)note(mf(ch.bass+7),1.0,'sine',.06+heat*.07);
      /* 旋律（篠笛） */
      MELODY.forEach(([b,st,midi,len])=>{
        if(b===bar&&st===s)flute(midi,len*stepMs/1000*.96,.052+heat*.03)});
      /* 琴：まばらな爪弾き。熱くなると密度が上がる */
      const kotoSteps=heat>.5?[0,4,6,8,12,14]:heat>.25?[0,6,8,14]:[0,8,14];
      if(kotoSteps.includes(s))koto(ch.koto[(bar+s)%4],.02+heat*.018);
      /* 三味線：裏拍のバチ。熱くなると刻みが増える */
      if(s===4||s===12||(heat>.35&&(s===0||s===8))||(heat>.6&&s%4===2))
        shamisen(ch.bass+24,.022+heat*.03);
      if(heat>.55&&s%2===1)noiseBurstBgm();
      step++;
      bgmTimer=setTimeout(tickBgm,stepMs);
    };
    const noiseBurstBgm=()=>{ /* ハイハット代わり（BGM側へ、ファイト時のみ） */
      const len=Math.floor(AC.sampleRate*.05),buf=AC.createBuffer(1,len,AC.sampleRate),d=buf.getChannelData(0);
      for(let i=0;i<len;i++)d[i]=(Math.random()*2-1)*(1-i/len);
      const src=AC.createBufferSource();src.buffer=buf;
      const f=AC.createBiquadFilter();f.type='highpass';f.frequency.value=6000;
      const gn=AC.createGain();gn.gain.value=.04;
      src.connect(f);f.connect(gn);gn.connect(bgmGain);src.start();
    };
    tickBgm();
    updateAmbient();
  }catch(e){}
}

/* 環境音を場所・船/桟橋/渓流で切り替える。船はエンジン＋船体に当たる波＋きしみ */
function updateAmbient(){
  if(!AC||!ambFilter)return;
  /* 船音（エンジン・船体・きしみ）は船モードの釣り画面／釣果画面だけ。桟橋・渓流・他画面では波音のみ */
  const onBoat=(curScreen==='fishing'||curScreen==='catch')&&(mode==='half'||mode==='full'||mode==='offshore');
  const kind=curSpot?curSpot.kind:'lake',t=AC.currentTime;
  ambFilter.frequency.setTargetAtTime(onBoat?520:kind==='stream'?1400:kind==='sea'?700:450,t,.6);
  if(ambLfo)ambLfo.frequency.setTargetAtTime(onBoat?.16:kind==='sea'?.12:.05,t,.6);
  if(ambLfoGain)ambLfoGain.gain.setTargetAtTime(onBoat?.30:.18,t,.6);
  if(onBoat&&!boatNodes){
    const g=AC.createGain();g.gain.value=0;g.connect(ambGain);
    /* エンジン：低いうなり＋回転の脈動 */
    const eng=AC.createOscillator();eng.type='sawtooth';eng.frequency.value=52;
    const eng2=AC.createOscillator();eng2.type='sine';eng2.frequency.value=104;
    const engF=AC.createBiquadFilter();engF.type='lowpass';engF.frequency.value=220;
    const engG=AC.createGain();engG.gain.value=.5;
    const pulse=AC.createOscillator();pulse.frequency.value=8.5;
    const pulseG=AC.createGain();pulseG.gain.value=.16;
    pulse.connect(pulseG);pulseG.connect(engG.gain);
    eng.connect(engF);eng2.connect(engF);engF.connect(engG);engG.connect(g);
    /* 波が船体に当たる音：帯域ノイズが周期的に寄せる */
    const len=AC.sampleRate*2,buf=AC.createBuffer(1,len,AC.sampleRate),d=buf.getChannelData(0);
    for(let i=0;i<len;i++)d[i]=Math.random()*2-1;
    const hull=AC.createBufferSource();hull.buffer=buf;hull.loop=true;
    const hullF=AC.createBiquadFilter();hullF.type='bandpass';hullF.frequency.value=420;hullF.Q.value=.8;
    const hullG=AC.createGain();hullG.gain.value=.16;
    const swell=AC.createOscillator();swell.frequency.value=.14;
    const swellG=AC.createGain();swellG.gain.value=.13;
    swell.connect(swellG);swellG.connect(hullG.gain);
    hull.connect(hullF);hullF.connect(hullG);hullG.connect(g);
    eng.start();eng2.start();pulse.start();hull.start();swell.start();
    boatNodes={g,osc:[eng,eng2,pulse,hull,swell]};
    g.gain.setTargetAtTime(.5,t,1.2);
    /* きしみ：時々ギシッと鳴る */
    const creak=()=>{
      if(!boatNodes)return;
      if(S.sound!==false&&curScreen==='fishing'&&(mode==='half'||mode==='full'||mode==='offshore')){
        rodCreak(.3,ambGain,.45); /* 船体のきしみも短いノイズの軋みで */
      }
      creakTimer=setTimeout(creak,3500+Math.random()*6000);
    };
    creakTimer=setTimeout(creak,1800);
  }else if(!onBoat&&boatNodes){
    const bn=boatNodes;boatNodes=null;
    if(creakTimer){clearTimeout(creakTimer);creakTimer=null}
    bn.g.gain.setTargetAtTime(0,t,.12); /* 桟橋へ移ったらすぐ消えるよう速くフェード */
    setTimeout(()=>{bn.osc.forEach(o=>{try{o.stop()}catch(e){}});try{bn.g.disconnect()}catch(e){}},700);
  }
}
document.addEventListener('pointerdown',()=>{initAudio();if(AC&&AC.state==='suspended')AC.resume()});
function sfx(fr,dur=.15,type='sine',vol=.3){
  if(!AC||S.sound===false)return;
  const o=AC.createOscillator(),g=AC.createGain();o.type=type;o.frequency.value=fr;
  g.gain.setValueAtTime(vol,AC.currentTime);g.gain.exponentialRampToValueAtTime(.001,AC.currentTime+dur);
  o.connect(g);g.connect(sfxGain);o.start();o.stop(AC.currentTime+dur);
}
/* ================= 保存方法の選択（初回） ================= */
function saveChoice(){
  if(localStorage.getItem('fishing-save-chosen'))return;
  const ov=document.createElement('div');ov.id='saveChoice';
  ov.innerHTML=`
    <img class="bg" src="${A('assets/spot-mashu.webp')}" alt=""><div class="shade"></div>
    <div class="in">
      <p class="kicker">北から南へ、竿一本</p>
      <h1 class="logo-text font-mincho">日本全国<br>釣り紀行</h1>
      <div class="card glass-panel">
        <h2 class="font-mincho">まず保存方法を選ぼう</h2>
        <p style="margin:.375rem 0 0;font-size:.875rem;line-height:1.625;color:var(--dim)">アカウント登録は任意。登録しなくても、釣り・水槽・釣具屋・図鑑など本編は全部遊べる。登録は、別端末で続きを遊びたい人と、ランキングに載りたい人向けの機能（ランキングは登録済みユーザーのみ）。</p>
        <button class="choiceBtn" onclick="localStorage.setItem('fishing-save-chosen','local');document.querySelector('#saveChoice').remove();toast('端末内保存で開始した。登録しなくても全部遊べる。')">
          <b>登録なしで遊ぶ（端末内保存）</b><span>すぐに釣りへ。後から登録すれば、このセーブを引き継げる。</span></button>
        <div class="warnGold" role="alert">⚠ 端末内保存のセーブは、この端末・このブラウザに保存されます。ブラウザのCookie・サイトデータを消去するとセーブも消えます。端末やブラウザを変えても引き継げません。大事なセーブはアカウント登録をおすすめします。</div>
        <button class="choiceBtn glass" onclick="localStorage.setItem('fishing-save-chosen','account');document.querySelector('#saveChoice').remove();show('account')">
          <b>ユーザー名とパスワードで登録／ログイン</b><span>別端末で続きを遊べる。ランキングの表示名はユーザー名になる。</span></button>
      </div>
    </div>`;
  document.body.appendChild(ov);
}
setBackdrop('mashu');renderHead();renderTitle();saveChoice();initAchievements();initAccount();initAccessCounter();
