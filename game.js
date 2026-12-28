const $=s=>document.querySelector(s), $$=s=>[...document.querySelectorAll(s)];
const yen=n=>'¥'+Math.round(n).toLocaleString();
const SPOTS=[
{id:'mashu',name:'摩周湖',pref:'北海道',type:'lake',boat:[3000,5000],sky:['#7db8e8','#dff3ff'],water:0x1b5f7a,mtn:0x3d6b4f,fish:[['ウグイ',1,15,35,18],['ヒメマス',2,20,42,55],['ニジマス',2,25,55,48],['アメマス',3,30,65,62],['ブラウントラウト',3,30,70,70],['ワカサギ',1,6,12,30],['フナ',1,15,35,14],['コイ',2,35,80,22],['サクラマス',4,35,65,110],['摩周湖の主イトウ',5,90,160,420]]},
{id:'tokyo',name:'東京湾',pref:'東京',type:'sea',boat:[7000,10000,17000],sky:['#8fc7ee','#e8f6ff'],water:0x145a7d,mtn:0x5a7a8a,fish:[['アジ',1,12,30,42],['サバ',1,20,40,30],['イワシ',1,10,22,24],['カサゴ',2,15,32,75],['メバル',2,14,30,85],['シーバス',3,40,90,65],['タチウオ',3,60,130,58],['マダイ',3,25,70,95],['ヒラメ',3,35,85,105],['アナゴ',2,35,80,70],['カレイ',2,20,45,55],['クロダイ',3,30,60,80],['トラフグ',4,30,65,260],['沖の大キハダマグロ',5,90,170,380]]},
{id:'towada',name:'十和田湖',pref:'青森・秋田',type:'lake',boat:[3000,5000],sky:['#86bde6','#e6f4ff'],water:0x1a5c74,mtn:0x40684e,fish:[['ヒメマス',2,18,40,58],['ワカサギ',1,6,12,30],['ウグイ',1,15,35,18],['ニジマス',2,25,55,48],['ブラウントラウト',3,30,70,70],['コイ',2,35,80,22],['フナ',1,15,35,14],['サクラマス',3,35,65,105],['アメマス',3,30,60,62],['レイクトラウト',4,50,95,130],['十和田湖の主ヒメマス',5,45,70,300]]},
{id:'oirase',name:'奥入瀬渓流',pref:'青森',type:'stream',boat:[],sky:['#9fd0b8','#eafff2'],water:0x2a7a72,mtn:0x2f5d3a,fish:[['ヤマメ',2,15,32,85],['イワナ',2,18,40,80],['アメマス',3,25,55,70],['ニジマス',2,25,55,48],['ウグイ',1,15,35,18],['カジカ',1,8,18,45],['尺ヤマメ',4,30,42,220],['ブラウントラウト',3,30,65,72],['サクラマス',3,35,60,105],['奥入瀬の主イワナ',5,45,70,320]]},
{id:'ashino',name:'芦ノ湖',pref:'神奈川',type:'lake',boat:[3500,6000],sky:['#8abfe8','#eaf6ff'],water:0x1d6280,mtn:0x466a52,fish:[['ワカサギ',1,6,12,30],['ニジマス',2,25,60,50],['ブラウントラウト',3,35,80,72],['レイクトラウト',4,50,100,135],['ブラックバス',3,30,60,35],['ブルーギル',1,10,22,10],['コイ',2,40,90,22],['フナ',1,15,38,14],['ヒメマス',2,20,42,58],['サクラマス',3,35,65,105],['芦ノ湖の主ブラウントラウト',5,85,130,380]]},
{id:'suwa',name:'諏訪湖',pref:'長野',type:'lake',boat:[2500,4500],sky:['#93c2e8','#edf7ff'],water:0x205f78,mtn:0x4a6d55,fish:[['ワカサギ',1,6,12,32],['フナ',1,15,38,14],['コイ',2,40,95,22],['ブラックバス',3,30,62,35],['ブルーギル',1,10,22,10],['ウグイ',1,15,35,18],['ドジョウ',1,8,18,38],['ナマズ',3,45,95,42],['ヘラブナ',2,25,45,30],['ウナギ',4,45,90,150],['諏訪湖の主ナマズ',5,110,160,300]]},
{id:'kamikochi',name:'上高地・梓川',pref:'長野',type:'stream',boat:[],sky:['#a8d4ec','#f0faff'],water:0x2b7f7a,mtn:0x3a5f4a,fish:[['イワナ',2,18,42,82],['ヤマメ',2,15,34,88],['アメマス',3,25,58,70],['ニジマス',2,25,55,48],['カジカ',1,8,18,45],['ウグイ',1,15,35,18],['尺イワナ',4,30,45,230],['ブラウントラウト',3,30,65,72],['カワマス',3,25,50,78],['上高地の主イワナ',5,50,75,340]]},
{id:'setouchi',name:'瀬戸内海',pref:'瀬戸内',type:'sea',boat:[7000,10000,17000],sky:['#8fc9ee','#fff3d8'],water:0x17607f,mtn:0x527a68,fish:[['アジ',1,12,32,42],['メバル',2,14,32,88],['カサゴ',2,15,34,78],['マダイ',3,25,75,98],['チヌ',3,30,62,82],['アオリイカ',3,20,45,120],['タチウオ',3,60,135,58],['ヒラメ',3,35,88,108],['ブリ',4,60,110,72],['サワラ',4,60,115,95],['瀬戸内の主マダイ',5,80,110,360]]},
{id:'shimanto',name:'四万十川',pref:'高知',type:'stream',boat:[],sky:['#9fd3c0','#effff4'],water:0x2a7d6e,mtn:0x315e3c,fish:[['アユ',2,15,30,110],['ウグイ',1,15,35,18],['オイカワ',1,8,16,28],['ヨシノボリ',1,5,12,25],['ナマズ',3,45,95,42],['ウナギ',4,45,95,155],['アカメ',4,60,130,180],['コイ',2,40,90,22],['フナ',1,15,38,14],['四万十の主アカメ',5,120,170,420]]},
{id:'kerama',name:'慶良間諸島',pref:'沖縄',type:'sea',boat:[9000,12000,26000],sky:['#6fc3ee','#e0fbff'],water:0x0f6f8f,mtn:0x3f7a62,fish:[['グルクン',1,15,30,45],['ミーバイ',3,25,60,110],['タマン',3,35,80,95],['アカジン',4,35,75,180],['イラブチャー',2,25,55,70],['カツオ',3,40,80,55],['シイラ',3,70,140,48],['GT',4,80,150,160],['マグロ',4,80,160,150],['ハマフエフキ',3,30,65,90],['慶良間の主・竜宮のGT',5,140,190,450]]},
{id:'ooma',name:'大間',pref:'青森',type:'sea',offshoreOnly:true,boat:[38000],sky:['#7fb6e0','#e8f4ff'],water:0x0d4f73,mtn:0x4a6a7a,fish:[['サバ',1,25,45,30],['ブリ',3,60,115,72],['ヒラマサ',4,70,140,130],['カツオ',3,45,85,55],['タラ',3,50,100,48],['アイナメ',2,25,55,75],['ソイ',2,25,55,85],['キハダマグロ',4,90,180,190],['メバチマグロ',4,90,190,210],['本マグロ',4,120,240,520],['大間の主・巨大本マグロ',5,200,280,900]]}];
let FISH=[];SPOTS.forEach((sp,si)=>sp.fish.forEach((f,i)=>FISH.push({id:sp.id+'-'+i,spot:sp.id,name:f[0],rarity:f[1],min:f[2],max:f[3],ppc:f[4],boss:f[1]===5,boatOnly:f[1]>=4||i>=sp.fish.length-3,local:i%3!==0,hue:(si*47+i*31)%360})));
const GEAR=[];
[['rod','竿'],['reel','リール'],['line','糸'],['lure','餌・ルアー'],['flyrod','フライ竿'],['fly','毛バリ']].forEach(([cat,label],ci)=>{
 const makers=['チマノ','ダイワイ','がまかち','メガバスン','テンリュ','メジャー工房','アブガル'];
 const names={rod:['入門竿','ミディアム竿','上級竿','旗艦竿','マグロ専用竿'],reel:['入門リール','中級リール','上級リール','旗艦リール','マグロ専用リール'],line:['ナイロン2号','PE1号','PE2号','PE4号','マグロ用極太糸'],lure:['練り餌','ミノー','メタルジグ','ワカサギ仕掛け','マグロ用ジグ仕掛け'],flyrod:['入門フライ竿','中級フライ竿','上級フライ竿','旗艦フライ竿','渓流スペシャル'],fly:['パラシュート・アダムス','エルクヘアカディス','ストリーマー','ニンフ','スペシャルフライ']}[cat];
 names.forEach((n,i)=>GEAR.push({id:cat+i,cat,label,name:makers[(ci+i)%makers.length]+' '+n,price:[0,6800,18000,42000,98000][i]*(cat==='lure'||cat==='fly'?0.15:cat==='line'?0.25:1)+(cat==='rod'&&i===4?50000:cat==='reel'&&i===4?70000:0),power:1+i*0.55,lure:2+i*1.5,dur:100,rank:i}));
});
let S=JSON.parse(localStorage.getItem('fishing-save')||'null')||{money:50000,owned:GEAR.filter(g=>g.rank===0).map(g=>g.id),equip:{rod:'rod0',reel:'reel0',line:'line0',lure:'lure0',flyrod:'flyrod0',fly:'fly0'},dur:{},dex:{},tank:[],tankCap:10,total:0,quality:'auto',sound:true,vibe:true,history:[]};
const save=()=>localStorage.setItem('fishing-save',JSON.stringify(S));
const gear=id=>GEAR.find(g=>g.id===id);
const spotDex=id=>FISH.filter(f=>f.spot===id&&S.dex[f.id]).length;
const unlocked=i=>i<2||spotDex(SPOTS[i-1].id)>=Math.ceil(SPOTS[i-1].fish.length*.55);
let curSpot=null,mode='pier',casts=0,phase='idle',hooked=null,gauge=0,gaugeDir=1,fight=null,pending=null;
function toast(m){let t=$('#toast');t.textContent=m;t.classList.add('show');setTimeout(()=>t.classList.remove('show'),2600)}
function show(id){$$('.screen').forEach(e=>e.classList.remove('active'));$('#'+id).classList.add('active');$('#menu').classList.remove('open');renderHead();if(id==='spots')renderSpots();if(id==='shop')renderShop('rod');if(id==='equip')renderEquip('rod');if(id==='dex')renderDex(SPOTS[0].id);if(id==='tank')renderTank();}
function renderHead(){$('#money').textContent=yen(S.money)}
function fishSVG(f,size=120){let c=`hsl(${f.hue} 45% 55%)`,c2=`hsl(${f.hue} 60% 35%)`;return `<svg viewBox="0 0 220 90" width="${size}"><path d="M15 45 Q70 5 145 18 Q195 28 205 45 Q195 62 145 72 Q70 85 15 45Z" fill="${c}"/><path d="M15 45 L0 20 Q18 28 28 45 Q18 62 0 70Z" fill="${c2}"/><path d="M85 18 Q105 2 130 16 Q105 24 85 18Z" fill="${c2}"/><circle cx="178" cy="38" r="5" fill="#102"/><path d="M60 30 Q75 45 60 60 M95 25 Q110 45 95 65 M130 25 Q145 45 130 65" stroke="${c2}" fill="none" opacity=".5"/></svg>`}
function renderSpots(){$('#spotList').innerHTML=SPOTS.map((sp,i)=>{let un=unlocked(i),need=i?Math.ceil(SPOTS[i-1].fish.length*.55):0;return `<div class="card ${un?'':'locked'}" onclick="${un?`prep(${i})`:''}"><div class="spotArt" style="background:linear-gradient(${sp.sky[0]},${sp.sky[1]} 55%,#${sp.water.toString(16)} 56%)"><span>${sp.name}</span></div><b>${i+1}. ${sp.name}</b><small>${sp.pref}・${sp.type==='stream'?'渓流（毛バリ）':sp.offshoreOnly?'海（遠洋船のみ）':'海・湖'}・図鑑 ${spotDex(sp.id)}/${sp.fish.length}種</small>${un?'':`<small class="warn">解放：${SPOTS[i-1].name}の図鑑 ${need}/${SPOTS[i-1].fish.length}種（5割半）</small>`}</div>`}).join('')}
function prep(i){curSpot=SPOTS[i];show('prep');let opts=curSpot.type==='stream'?[['stream','渓流',0,20]]:curSpot.offshoreOnly?[['offshore','遠洋・沖合便',38000,20]]:[['pier','桟橋',0,20],['half','船・半日便',curSpot.boat[0],15],['full','船・1日便',curSpot.boat[1],30],...(curSpot.boat[2]?[['offshore','沖合便',curSpot.boat[2],20]]:[])];
$('#prepBody').innerHTML=`<h2>${curSpot.name}</h2><p>${curSpot.pref}・図鑑 ${spotDex(curSpot.id)}/${curSpot.fish.length}種</p><p>装備：${curSpot.type==='stream'?gear(S.equip.flyrod).name+' / '+gear(S.equip.fly).name:gear(S.equip.rod).name+' / '+gear(S.equip.reel).name+' / '+gear(S.equip.line).name}</p>`+opts.map(o=>`<button class="big" onclick="depart('${o[0]}',${o[2]},${o[3]})">${o[1]}　${o[2]?yen(o[2]):'無料'}・${o[3]}投</button>`).join('')+`<button onclick="show('equip')">装備を変更</button>`}
function depart(m,cost,n){if(S.money<cost)return toast('お金が足りない');S.money-=cost;mode=m;casts=n;save();show('fishing');init3D();setPhase('idle');$('#fishTitle').textContent=curSpot.name+'・'+({pier:'桟橋',half:'船 半日便',full:'船 1日便',offshore:'沖合便',stream:'渓流'})[m];updateHUD()}
function updateHUD(){$('#casts').textContent='残り'+casts+'投';renderHead()}
function setPhase(p){phase=p;let b=$('#actionBtn');b.textContent={idle:'キャスト開始',gauge:'ここで投げる！',wait:curSpot&&curSpot.type==='stream'?'流れている…':mode==='pier'?'ウキを見ている…':'巻く（長押し）',bite:'アワセ！！',fight:'押して巻く＋左右ドラッグ',circle:'タイミングでタップ！'}[p]||p;$('#gaugeWrap').style.display=p==='gauge'?'block':'none';$('#fightHud').style.display=p==='fight'?'block':'none';$('#circle').style.display=p==='circle'?'block':'none'}
let gaugeTimer=null;
function action(){if(phase==='idle'){if(casts<=0)return toast('釣行終了');casts--;updateHUD();gauge=0;gaugeDir=1;setPhase('gauge');gaugeTimer=setInterval(()=>{gauge+=gaugeDir*2.2;if(gauge>100||gauge<0)gaugeDir*=-1;$('#gaugeFill').style.width=gauge+'%'},30)}
else if(phase==='gauge'){clearInterval(gaugeTimer);castDone()}
else if(phase==='bite'){startFight()}
else if(phase==='circle'){circleTap()}}
function castDone(){let crit=gauge>88;toast(crit?'クリティカル！遠くへ飛んだ':'キャスト！');setPhase('wait');let delay=1800+Math.random()*3500;setTimeout(()=>{if(phase!=='wait')return;hooked=pickFish(crit);setPhase('bite');$('#msg').textContent='アタリ！';if(S.vibe&&navigator.vibrate)navigator.vibrate(120);setTimeout(()=>{if(phase==='bite'){toast('逃げられた…');setPhase('idle')}},1400)},delay)}
function pickFish(crit){let pool=FISH.filter(f=>f.spot===curSpot.id&&((mode==='pier'&&!f.boatOnly)||mode!=='pier'));let w=pool.map(f=>{let x=[0,40,26,12,4,1.2][f.rarity];if(mode==='full')x*=f.rarity>=3?1.19:1;if(mode==='offshore')x*=f.rarity>=3?1.63:1;if(crit&&f.rarity>=3)x*=1.8;if(f.local)x*=1.7;return x});let r=Math.random()*w.reduce((a,b)=>a+b,0);for(let i=0;i<pool.length;i++){r-=w[i];if(r<=0)return pool[i]}return pool[0]}
function startFight(){let size=hooked.min+Math.random()*(hooked.max-hooked.min);let pow=(gear(S.equip.rod).power+gear(S.equip.reel).power+gear(S.equip.line).power)/3;if(curSpot.type==='stream')pow=(gear(S.equip.flyrod).power+gear(S.equip.fly).power+gear(S.equip.line).power)/3;
fight={size,prog:15,tension:45,stam:100,dir:Math.random()<.5?-1:1,drag:3,auto:true,holding:false,t:0,power:hooked.rarity*(hooked.boss?2.2:1)*(size/hooked.max),gearPow:pow};
setPhase('fight');$('#msg').textContent=hooked.boss?'主が現れた！':'かかった！魚影は'+(size>hooked.max*.8?'大きい':'小さめ');if(hooked.boss)document.body.classList.add('bossFlash');setTimeout(()=>document.body.classList.remove('bossFlash'),900)}
let dragX=0,lastX=null;
document.addEventListener('pointerdown',e=>{if(phase==='fight'&&e.target.id==='actionBtn'){fight.holding=true;lastX=e.clientX}});
document.addEventListener('pointermove',e=>{if(fight&&fight.holding&&lastX!==null){dragX=Math.max(-1,Math.min(1,(e.clientX-lastX)/60));}});
document.addEventListener('pointerup',()=>{if(fight)fight.holding=false;lastX=null});
setInterval(()=>{if(phase!=='fight'||!fight)return;fight.t+=.1;if(Math.random()<.04)fight.dir*=-1;
let limit=82+gear(S.equip.line).power*10;let correct=dragX*fight.dir>0.2;
if(fight.holding){fight.prog+= (correct?1.5:.7)*fight.gearPow;fight.tension+=fight.power*1.5-(correct?1.2:0)-(fight.auto?0.8:0);fight.stam-=1.1}
else{fight.prog-=.35;fight.tension-=2.2}
if(fight.tension>limit*.88&&fight.auto)fight.tension-=1.5; // assist
fight.tension=Math.max(0,Math.min(130,fight.tension));fight.prog=Math.max(0,Math.min(100,fight.prog));
$('#tension').style.width=Math.min(100,fight.tension)+'%';$('#tensionTxt').textContent='テンション '+Math.round(fight.tension)+'% / 糸の限界 '+Math.round(limit)+'%';
$('#prog').style.width=fight.prog+'%';$('#stam').style.width=Math.max(0,fight.stam)+'%';
$('#dirTxt').textContent=fight.dir<0?'◀ 左へ走る！反対へドラッグ':'右へ走る！反対へドラッグ ▶';
if(fight.tension>=limit){toast('糸が切れた…');wear();setPhase('idle')}
else if(fight.prog>=100){setPhase('circle');startCircle()}
else if(fight.stam<=0){fight.prog=Math.min(100,fight.prog+2)}},100);
function wear(){[S.equip.rod,S.equip.reel,S.equip.line].forEach(id=>S.dur[id]=Math.max(0,(S.dur[id]??100)-3));save()}
let needle=0,circleTimer=null;
function startCircle(){needle=0;circleTimer=setInterval(()=>{needle=(needle+4+hooked.rarity)%360;$('#needle').style.transform=`rotate(${needle}deg)`},30)}
function circleTap(){clearInterval(circleTimer);let zone=hooked.boss?28:55-hooked.rarity*6;let d=Math.min(Math.abs(needle-270),360-Math.abs(needle-270));if(d>zone){toast('取り込み失敗！もう少し巻いて');fight.prog=72;setPhase('fight');return}
let bonus=d<10?1.2:1.05;land(bonus)}
function land(bonus){wear();let price=Math.round(hooked.ppc*fight.size*bonus);pending={fish:hooked,size:fight.size,price};S.dex[hooked.id]=Math.max(S.dex[hooked.id]||0,fight.size);S.total++;save();
$('#catchBody').innerHTML=`<div class="${hooked.boss?'bossFrame':''}">${fishSVG(hooked,260)}</div><div>${'★'.repeat(hooked.rarity)}${hooked.boss?' 主クラス':''}</div><h2>${hooked.name}</h2><p>${fight.size.toFixed(1)}cm・売値 ${yen(price)}${bonus>1?'（取り込みボーナス）':''}</p><button class="big gold" onclick="sellPending()">売る（${yen(price)}）</button><button class="big" onclick="tankPending()">水槽に入れる（${S.tank.length}/${S.tankCap}匹）</button><p><small>水槽で育てると売値は釣った時の+5%まで上がる。図鑑にはどちらでも記録される。</small></p>`;show('catch')}
function sellPending(){S.money+=pending.price;S.history.unshift(pending.fish.name+' '+yen(pending.price));save();pending=null;show('fishing');setPhase('idle')}
function tankPending(){if(S.tank.length>=S.tankCap)return toast('水槽がいっぱい');S.tank.push({id:pending.fish.id,size:pending.size,base:pending.price,at:Date.now()});save();pending=null;show('fishing');setPhase('idle')}
function tabs(el,cat,fn){el.innerHTML=[['rod','竿'],['reel','リール'],['line','糸'],['lure','餌・ルアー'],['flyrod','フライ竿'],['fly','毛バリ']].map(t=>`<button class="${t[0]===cat?'on':''}" onclick="${fn}('${t[0]}')">${t[1]}</button>`).join('')}
function renderShop(cat){tabs($('#shopTabs'),cat,'renderShop');$('#shopList').innerHTML=GEAR.filter(g=>g.cat===cat).sort((a,b)=>a.price-b.price).map(g=>{let owned=S.owned.includes(g.id);return `<div class="card"><b>${g.name}</b><small>性能 ${g.power.toFixed(1)}・耐久 ${S.dur[g.id]??100}%</small><div>${owned?'所有済み':yen(g.price)}</div>${owned?`<button onclick="repair('${g.id}')">修理 ${yen((100-(S.dur[g.id]??100))*20)}</button>`:`<button onclick="buy('${g.id}')">買う</button>`}</div>`}).join('')}
function buy(id){let g=gear(id);if(S.money<g.price)return toast('お金が足りない');S.money-=g.price;S.owned.push(id);save();renderShop(g.cat);renderHead()}
function repair(id){let c=(100-(S.dur[id]??100))*20;if(S.money<c)return toast('お金が足りない');S.money-=c;S.dur[id]=100;save();renderShop(gear(id).cat)}
function renderEquip(cat){tabs($('#equipTabs'),cat,'renderEquip');let eq=gear(S.equip[cat]);$('#equipHead').innerHTML=`装備中：${eq.name}（性能 ${eq.power.toFixed(1)}・耐久 ${S.dur[eq.id]??100}%）`;
$('#equipList').innerHTML=GEAR.filter(g=>g.cat===cat&&S.owned.includes(g.id)).map(g=>`<div class="card"><b>${g.name}</b><small>性能 ${g.power.toFixed(1)}・耐久 ${S.dur[g.id]??100}%</small><button onclick="S.equip.${cat}='${g.id}';save();renderEquip('${cat}')">${S.equip[cat]===g.id?'装備中':'装備する'}</button></div>`).join('')||'<p>所有なし</p>'}
function renderDex(spotId){$('#dexTabs').innerHTML=SPOTS.map(sp=>`<button class="${sp.id===spotId?'on':''}" onclick="renderDex('${sp.id}')">${sp.name} ${spotDex(sp.id)}/${sp.fish.length}</button>`).join('');
$('#dexList').innerHTML=FISH.filter(f=>f.spot===spotId).sort((a,b)=>a.rarity-b.rarity).map(f=>{let got=S.dex[f.id];return `<div class="card ${f.boss?'bossFrame':''}" onclick="dexDetail('${f.id}')"><div class="${got?'':'silhouette'}">${fishSVG(f,150)}</div><b>${got?f.name:'？？？'}</b><small>${'★'.repeat(f.rarity)}${f.boss?' 主クラス':''}${got?'・最大 '+got.toFixed(1)+'cm':''}</small></div>`}).join('')}
function dexDetail(id){let f=FISH.find(x=>x.id===id),sp=SPOTS.find(s=>s.id===f.spot);if(!S.dex[id])return toast('未登録。'+sp.name+'で釣れる');$('#dexBody').innerHTML=`<div class="${f.boss?'bossFrame':''}">${fishSVG(f,260)}</div><h2>${f.name}</h2><p>${sp.name}（${sp.pref}）で釣れる。${f.boatOnly?'船で狙う魚。':'桟橋からも狙える。'}大きさ ${f.min}〜${f.max}cm。</p><p>釣り方：${sp.type==='stream'?'毛バリを自然に流し、ライズに合わせる。':'餌はウキの動き、ルアーは巻きの手応えでアタリを取る。'}朝夕と天候の変化が狙い目。</p>`;show('dexDetail')}
function renderTank(){$('#tankList').innerHTML=S.tank.map((t,i)=>{let f=FISH.find(x=>x.id===t.id);let grown=t.size*(1+Math.min(.05,(Date.now()-t.at)/86400000*.005));let price=Math.min(Math.round(t.base*1.05),Math.round(t.base*grown/t.size));return `<div class="card">${fishSVG(f,150)}<b>${f.name}</b><small>${grown.toFixed(1)}cm・売値 ${yen(price)}（上限+5%）</small><button onclick="feed(${i})">餌やり ¥100（+0.5%）</button><button onclick="sellTank(${i},${price})">売る</button></div>`}).join('')||'<p>水槽は空っぽ。釣った魚を入れよう。</p>'}
function feed(i){if(S.money<100)return toast('お金が足りない');S.money-=100;S.tank[i].size*=1.005;save();renderTank();renderHead()}
function sellTank(i,p){S.money+=p;S.tank.splice(i,1);save();renderTank();renderHead()}
// 3D
let renderer,scene,camera,rodMesh,animId;
function init3D(){let c=$('#gl');if(!window.THREE){draw2D();return}
if(renderer){buildScene();return}
renderer=new THREE.WebGLRenderer({canvas:c,antialias:true});scene=new THREE.Scene();camera=new THREE.PerspectiveCamera(60,1,.1,500);
buildScene();let resize=()=>{let w=c.clientWidth,h=c.clientHeight;renderer.setSize(w,h,false);let q=S.quality;renderer.setPixelRatio(q==='low'?1:q==='mid'?Math.min(1.5,devicePixelRatio):Math.min(2,devicePixelRatio));camera.aspect=w/h;camera.updateProjectionMatrix()};resize();window.onresize=resize;
let t=0;(function loop(){animId=requestAnimationFrame(loop);t+=.016;if(scene.userData.water)scene.userData.water.material.color.offsetHSL(0,0,Math.sin(t)*.0004);if(rodMesh)rodMesh.rotation.z=-.5+(phase==='fight'?dragX*.35:Math.sin(t)*.02);camera.position.y=2+Math.sin(t*1.3)*.05;renderer.render(scene,camera)})()}
function buildScene(){while(scene.children.length)scene.remove(scene.children[0]);let sp=curSpot;
scene.background=new THREE.Color(sp.sky[0]);scene.fog=new THREE.Fog(sp.sky[1],40,180);
scene.add(new THREE.HemisphereLight(0xffffff,0x335577,1.1));let sun=new THREE.DirectionalLight(0xfff2cc,1.2);sun.position.set(30,50,20);scene.add(sun);
let water=new THREE.Mesh(new THREE.PlaneGeometry(400,400,48,48),new THREE.MeshPhongMaterial({color:sp.water,shininess:180,specular:0xaaddff,transparent:true,opacity:.94}));
water.rotation.x=-Math.PI/2;scene.add(water);scene.userData.water=water;
if(mode!=='offshore'){for(let i=0;i<7;i++){let m=new THREE.Mesh(new THREE.ConeGeometry(28+Math.random()*20,16+Math.random()*14,7),new THREE.MeshLambertMaterial({color:sp.mtn}));m.position.set(-90+i*30,4,-95-Math.random()*25);m.scale.z=.45;scene.add(m)}}
let deck=new THREE.Mesh(new THREE.BoxGeometry(16,.4,7),new THREE.MeshLambertMaterial({color:mode==='pier'?0x8a6a45:0xe8ecec}));deck.position.set(0,-.2,5);scene.add(deck);
if(mode!=='pier'&&mode!=='stream'){let rail=new THREE.Mesh(new THREE.CylinderGeometry(.06,.06,16),new THREE.MeshPhongMaterial({color:0xcccccc}));rail.rotation.z=Math.PI/2;rail.position.set(0,1,1.8);scene.add(rail)}
rodMesh=new THREE.Group();let rod=new THREE.Mesh(new THREE.CylinderGeometry(.025,.07,7),new THREE.MeshPhongMaterial({color:gear(S.equip.rod).rank>=4?0x222222:0x7a2a2a}));rod.position.y=3.5;rodMesh.add(rod);
let reel=new THREE.Mesh(new THREE.CylinderGeometry(.28,.28,.18,20),new THREE.MeshPhongMaterial({color:0xd4af37}));reel.rotation.x=Math.PI/2;reel.position.set(0,.7,.25);rodMesh.add(reel);
rodMesh.position.set(2.2,-1.2,2.5);rodMesh.rotation.set(.7,0,-.5);scene.add(rodMesh);
camera.position.set(0,2,8);camera.lookAt(0,1,-30)}
function draw2D(){let c=$('#gl'),x=c.getContext('2d');c.width=c.clientWidth;c.height=c.clientHeight;let g=x.createLinearGradient(0,0,0,c.height);g.addColorStop(0,curSpot.sky[0]);g.addColorStop(.55,curSpot.sky[1]);g.addColorStop(.56,'#17607f');g.addColorStop(1,'#0d3d5c');x.fillStyle=g;x.fillRect(0,0,c.width,c.height)}
renderHead();
