const $=s=>document.querySelector(s), $$=s=>[...document.querySelectorAll(s)];
const yen=n=>'¥'+Math.round(n).toLocaleString();
const SPOTS=[
{id:'mashu',catch:'霧のカルデラ湖。澄み切った水にヒメマスが泳ぐ',name:'摩周湖',pref:'北海道',type:'lake',boat:[1500,2500],sky:['#7db8e8','#dff3ff'],water:0x1b5f7a,mtn:0x3d6b4f,fish:[['ウグイ',1,15,35,18],['ヒメマス',2,20,42,55],['ニジマス',2,25,55,48],['アメマス',3,30,65,62],['ブラウントラウト',3,30,70,70],['ワカサギ',1,6,12,30],['フナ',1,15,35,14],['コイ',2,35,80,22],['サクラマス',4,35,65,110],['摩周湖の主イトウ',5,90,160,420]]},
{id:'tokyo',catch:'大都会の湾。船で沖へ出れば大物も',name:'東京湾',pref:'東京',type:'sea',boat:[3500,5000,9000],sky:['#8fc7ee','#e8f6ff'],water:0x145a7d,mtn:0x5a7a8a,fish:[['アジ',1,12,30,42],['サバ',1,20,40,30],['イワシ',1,10,22,24],['カサゴ',2,15,32,75],['メバル',2,14,30,85],['シーバス',3,40,90,65],['タチウオ',3,60,130,58],['マダイ',3,25,70,95],['ヒラメ',3,35,85,105],['アナゴ',2,35,80,70],['カレイ',2,20,45,55],['クロダイ',3,30,60,80],['トラフグ',4,30,65,260],['沖の大キハダマグロ',5,90,170,380]]},
{id:'towada',catch:'山に囲まれた静かな湖',name:'十和田湖',pref:'青森・秋田',type:'lake',boat:[1500,2500],sky:['#86bde6','#e6f4ff'],water:0x1a5c74,mtn:0x40684e,fish:[['ヒメマス',2,18,40,58],['ワカサギ',1,6,12,30],['ウグイ',1,15,35,18],['ニジマス',2,25,55,48],['ブラウントラウト',3,30,70,70],['コイ',2,35,80,22],['フナ',1,15,35,14],['サクラマス',3,35,65,105],['アメマス',3,30,60,62],['レイクトラウト',4,50,95,130],['十和田湖の主ヒメマス',5,45,70,300]]},
{id:'oirase',catch:'苔と清流、毛バリの渓',name:'奥入瀬渓流',pref:'青森',type:'stream',boat:[],sky:['#9fd0b8','#eafff2'],water:0x2a7a72,mtn:0x2f5d3a,fish:[['ヤマメ',2,15,32,85],['イワナ',2,18,40,80],['アメマス',3,25,55,70],['ニジマス',2,25,55,48],['ウグイ',1,15,35,18],['カジカ',1,8,18,45],['尺ヤマメ',4,30,42,220],['ブラウントラウト',3,30,65,72],['サクラマス',3,35,60,105],['奥入瀬の主イワナ',5,45,70,320]]},
{id:'ashino',catch:'富士を望む湖。レイクトラウトの海',name:'芦ノ湖',pref:'神奈川',type:'lake',boat:[1800,3000],sky:['#8abfe8','#eaf6ff'],water:0x1d6280,mtn:0x466a52,fish:[['ワカサギ',1,6,12,30],['ニジマス',2,25,60,50],['ブラウントラウト',3,35,80,72],['レイクトラウト',4,50,100,135],['ブラックバス',3,30,60,35],['ブルーギル',1,10,22,10],['コイ',2,40,90,22],['フナ',1,15,38,14],['ヒメマス',2,20,42,58],['サクラマス',3,35,65,105],['芦ノ湖の主ブラウントラウト',5,85,130,380]]},
{id:'suwa',catch:'ワカサギとナマズの湖',name:'諏訪湖',pref:'長野',type:'lake',boat:[1200,2200],sky:['#93c2e8','#edf7ff'],water:0x205f78,mtn:0x4a6d55,fish:[['ワカサギ',1,6,12,32],['フナ',1,15,38,14],['コイ',2,40,95,22],['ブラックバス',3,30,62,35],['ブルーギル',1,10,22,10],['ウグイ',1,15,35,18],['ドジョウ',1,8,18,38],['ナマズ',3,45,95,42],['ヘラブナ',2,25,45,30],['ウナギ',4,45,90,150],['諏訪湖の主ナマズ',5,110,160,300]]},
{id:'kamikochi',catch:'穂高を背に、梓川の清流',name:'上高地・梓川',pref:'長野',type:'stream',boat:[],sky:['#a8d4ec','#f0faff'],water:0x2b7f7a,mtn:0x3a5f4a,fish:[['イワナ',2,18,42,82],['ヤマメ',2,15,34,88],['アメマス',3,25,58,70],['ニジマス',2,25,55,48],['カジカ',1,8,18,45],['ウグイ',1,15,35,18],['尺イワナ',4,30,45,230],['ブラウントラウト',3,30,65,72],['カワマス',3,25,50,78],['上高地の主イワナ',5,50,75,340]]},
{id:'setouchi',catch:'島々と穏やかな海、マダイの本場',name:'瀬戸内海',pref:'瀬戸内',type:'sea',boat:[3500,5000,9000],sky:['#8fc9ee','#fff3d8'],water:0x17607f,mtn:0x527a68,fish:[['アジ',1,12,32,42],['メバル',2,14,32,88],['カサゴ',2,15,34,78],['マダイ',3,25,75,98],['チヌ',3,30,62,82],['アオリイカ',3,20,45,120],['タチウオ',3,60,135,58],['ヒラメ',3,35,88,108],['ブリ',4,60,110,72],['サワラ',4,60,115,95],['瀬戸内の主マダイ',5,80,110,360]]},
{id:'shimanto',catch:'日本最後の清流、アカメが潜む',name:'四万十川',pref:'高知',type:'stream',boat:[],sky:['#9fd3c0','#effff4'],water:0x2a7d6e,mtn:0x315e3c,fish:[['アユ',2,15,30,110],['ウグイ',1,15,35,18],['オイカワ',1,8,16,28],['ヨシノボリ',1,5,12,25],['ナマズ',3,45,95,42],['ウナギ',4,45,95,155],['アカメ',4,60,130,180],['コイ',2,40,90,22],['フナ',1,15,38,14],['四万十の主アカメ',5,120,170,420]]},
{id:'kerama',catch:'エメラルドの海、GTの楽園',name:'慶良間諸島',pref:'沖縄',type:'sea',boat:[4500,6000,13000],sky:['#6fc3ee','#e0fbff'],water:0x0f6f8f,mtn:0x3f7a62,fish:[['グルクン',1,15,30,45],['ミーバイ',3,25,60,110],['タマン',3,35,80,95],['アカジン',4,35,75,180],['イラブチャー',2,25,55,70],['カツオ',3,40,80,55],['シイラ',3,70,140,48],['GT',4,80,150,160],['マグロ',4,80,160,150],['ハマフエフキ',3,30,65,90],['慶良間の主・竜宮のGT',5,140,190,450]]},
{id:'ooma',catch:'本州最北端、津軽海峡。黒いダイヤ、本マグロの海',name:'大間',pref:'青森',type:'sea',offshoreOnly:true,boat:[20000],sky:['#7fb6e0','#e8f4ff'],water:0x0d4f73,mtn:0x4a6a7a,fish:[['サバ',1,25,45,30],['ブリ',3,60,115,72],['ヒラマサ',4,70,140,130],['カツオ',3,45,85,55],['タラ',3,50,100,48],['アイナメ',2,25,55,75],['ソイ',2,25,55,85],['キハダマグロ',4,90,180,190],['メバチマグロ',4,90,190,210],['本マグロ',4,120,240,520],['大間の主・巨大本マグロ',5,200,280,900]]}];
let FISH=[];SPOTS.forEach((sp,si)=>sp.fish.forEach((f,i)=>FISH.push({id:sp.id+'-'+i,spot:sp.id,name:f[0],rarity:f[1],min:f[2],max:f[3],ppc:f[4],boss:f[1]===5,boatOnly:f[1]>=4||i>=sp.fish.length-3,local:i%3!==0,hue:(si*47+i*31)%360})));
const GEAR=[];
const MAKERS=['チマノ','ダイワイ','がまかち','メガバスン','テンリュ','メジャー工房','アブガル'];
const GEAR_DEF={
rod:[['ライト入門竿',8000],['ベーシック竿',12800],['ミディアム竿',18000],['バーサタイル竿',24800],['上級竿',35000],['感度特化竿',44800],['旗艦竿',60000],['最高峰竿',88000],['大物専用竿',118000],['マグロ専用竿',148000]],
reel:[['入門リール',13800],['ライトリール',16800],['中級リール',24800],['バーサタイルリール',29800],['上級リール',42000],['軽量特化リール',54800],['旗艦リール',68000],['最高峰リール',98000],['大物専用リール',118000],['マグロ専用リール',168000]],
lure:[['練り餌',380],['ミミズ餌',480],['ワカサギ仕掛け',680],['スプーン',780],['ミノー',1280],['バイブレーション',1480],['メタルジグ',1680],['タイラバ',1980],['ビッグベイト',3980],['マグロ用ジグ仕掛け',9800]],
flyrod:[['入門フライ竿',9800],['ライトフライ竿',13800],['中級フライ竿',19800],['渓流フライ竿',24800],['上級フライ竿',34800],['感度特化フライ竿',42800],['旗艦フライ竿',58000],['最高峰フライ竿',78000],['大物フライ竿',98000],['渓流スペシャル',128000]],
fly:[['パラシュート・アダムス',280],['エルクヘアカディス',320],['アントパターン',350],['ニンフ',380],['ビーズヘッドニンフ',420],['ストリーマー',520],['ウェットフライ',480],['テレストリアル',550],['スペシャルフライ',880],['主狙いスペシャル',1480]],
line:[['ナイロン1.5号',980],['ナイロン2号',1180],['ナイロン3号',1380],['PE0.8号',1980],['PE1号',2280],['PE1.5号',2580],['PE2号',2980],['PE3号',3480],['PE4号',3980],['PE6号',4980],['マグロ用極太糸',7980]]};
Object.entries(GEAR_DEF).forEach(([cat,items],ci)=>{const label={rod:'竿',reel:'リール',line:'糸',lure:'餌・ルアー',flyrod:'フライ竿',fly:'毛バリ'}[cat];
items.forEach(([n,price],i)=>GEAR.push({id:cat+i,cat,label,name:(cat==='line'||cat==='lure'||cat==='fly'?n:MAKERS[(ci+i)%MAKERS.length]+' '+n),price:i===0&&cat!=='line'?0:price,power:1+i*(cat==='line'?0.32:0.42),lure:2+i*0.8,dur:100,rank:i,unlock:i<4?0:i<7?30:80}));});
let S=JSON.parse(localStorage.getItem('fishing-save')||'null')||{money:50000,owned:GEAR.filter(g=>g.rank===0).map(g=>g.id),equip:{rod:'rod0',reel:'reel0',line:'line0',lure:'lure0',flyrod:'flyrod0',fly:'fly0'},dur:{},dex:{},tank:[],tankCap:5,total:0,quality:'auto',sound:true,vibe:true,volAmb:.7,volBgm:.25,volSfx:.8,history:[]};
const save=()=>localStorage.setItem('fishing-save',JSON.stringify(S));
const gear=id=>GEAR.find(g=>g.id===id);
const spotDex=id=>FISH.filter(f=>f.spot===id&&S.dex[f.id]).length;
const unlocked=i=>i<2||spotDex(SPOTS[i-1].id)>=Math.ceil(SPOTS[i-1].fish.length*.55);
let curSpot=null,mode='pier',casts=0,phase='idle',hooked=null,gauge=0,gaugeDir=1,fight=null,pending=null;
function toast(m){let t=$('#toast');t.textContent=m;t.classList.add('show');setTimeout(()=>t.classList.remove('show'),2600)}
function show(id){$$('.screen').forEach(e=>e.classList.remove('active'));$('#'+id).classList.add('active');$('#menu').classList.remove('open');renderHead();if(id==='spots')renderSpots();if(id==='shop')renderShop('rod');if(id==='equip')renderEquip('rod');if(id==='dex')renderDex(SPOTS[0].id);if(id==='tank')renderTank();}
function renderHead(){$('#money').textContent=yen(S.money)}
function fishSVG(f,size=120){let c=`hsl(${f.hue} 45% 55%)`,c2=`hsl(${f.hue} 60% 35%)`;return `<svg viewBox="0 0 220 90" width="${size}"><path d="M15 45 Q70 5 145 18 Q195 28 205 45 Q195 62 145 72 Q70 85 15 45Z" fill="${c}"/><path d="M15 45 L0 20 Q18 28 28 45 Q18 62 0 70Z" fill="${c2}"/><path d="M85 18 Q105 2 130 16 Q105 24 85 18Z" fill="${c2}"/><circle cx="178" cy="38" r="5" fill="#102"/><path d="M60 30 Q75 45 60 60 M95 25 Q110 45 95 65 M130 25 Q145 45 130 65" stroke="${c2}" fill="none" opacity=".5"/></svg>`}
const FISH_IMG={"ウグイ": "assets/fish/ウグイ.webp", "ヒメマス": "assets/fish/ヒメマス.webp", "ニジマス": "assets/fish/ニジマス.webp", "アメマス": "assets/fish/アメマス.webp", "ブラウントラウト": "assets/fish/ブラウントラウト.webp", "ワカサギ": "assets/fish/ワカサギ.webp", "フナ": "assets/fish/フナ.webp", "コイ": "assets/fish/コイ.webp", "サクラマス": "assets/fish/サクラマス.webp", "アジ": "assets/fish/アジ.webp", "サバ": "assets/fish/サバ.webp", "イワシ": "assets/fish/イワシ.webp", "カサゴ": "assets/fish/カサゴ.webp", "メバル": "assets/fish/メバル.webp", "シーバス": "assets/fish/シーバス.webp", "タチウオ": "assets/fish/タチウオ.webp", "マダイ": "assets/fish/マダイ.webp", "ヒラメ": "assets/fish/ヒラメ.webp", "アナゴ": "assets/fish/アナゴ.webp", "カレイ": "assets/fish/カレイ.webp", "クロダイ": "assets/fish/クロダイ.webp", "トラフグ": "assets/fish/トラフグ.webp", "ヤマメ": "assets/fish/ヤマメ.webp", "イワナ": "assets/fish/イワナ.webp", "カジカ": "assets/fish/カジカ.webp", "ブラックバス": "assets/fish/ブラックバス.webp", "ブルーギル": "assets/fish/ブルーギル.webp", "ドジョウ": "assets/fish/ドジョウ.webp", "ナマズ": "assets/fish/ナマズ.webp", "ヘラブナ": "assets/fish/ヘラブナ.webp", "ウナギ": "assets/fish/ウナギ.webp", "カワマス": "assets/fish/カワマス.webp", "レイクトラウト": "assets/fish/レイクトラウト.webp", "アオリイカ": "assets/fish/アオリイカ.webp", "チヌ": "assets/fish/チヌ.webp", "ブリ": "assets/fish/ブリ.webp", "サワラ": "assets/fish/サワラ.webp", "アユ": "assets/fish/アユ.webp", "オイカワ": "assets/fish/オイカワ.webp", "ヨシノボリ": "assets/fish/ヨシノボリ.webp", "アカメ": "assets/fish/アカメ.webp", "グルクン": "assets/fish/グルクン.webp", "ミーバイ": "assets/fish/ミーバイ.webp", "タマン": "assets/fish/タマン.webp", "アカジン": "assets/fish/アカジン.webp", "イラブチャー": "assets/fish/イラブチャー.webp", "カツオ": "assets/fish/カツオ.webp", "シイラ": "assets/fish/シイラ.webp", "GT": "assets/fish/GT.webp", "ハマフエフキ": "assets/fish/ハマフエフキ.webp", "アイナメ": "assets/fish/アイナメ.webp", "ソイ": "assets/fish/ソイ.webp", "タラ": "assets/fish/タラ.webp", "ヒラマサ": "assets/fish/ヒラマサ.webp", "キハダマグロ": "assets/fish/キハダマグロ.webp", "メバチマグロ": "assets/fish/メバチマグロ.webp", "本マグロ": "assets/fish/本マグロ.webp", "摩周湖の主イトウ": "assets/fish/摩周湖の主イトウ.webp", "十和田湖の主ヒメマス": "assets/fish/十和田湖の主ヒメマス.webp", "奥入瀬の主イワナ": "assets/fish/奥入瀬の主イワナ.webp", "芦ノ湖の主ブラウントラウト": "assets/fish/芦ノ湖の主ブラウントラウト.webp", "諏訪湖の主ナマズ": "assets/fish/諏訪湖の主ナマズ.webp", "上高地の主イワナ": "assets/fish/上高地の主イワナ.webp", "瀬戸内の主マダイ": "assets/fish/瀬戸内の主マダイ.webp", "四万十の主アカメ": "assets/fish/四万十の主アカメ.webp", "慶良間の主・竜宮のGT": "assets/fish/慶良間の主・竜宮のGT.webp", "大間の主・巨大本マグロ": "assets/fish/大間の主・巨大本マグロ.webp", "尺ヤマメ": "assets/fish/尺ヤマメ.webp", "尺イワナ": "assets/fish/尺イワナ.webp", "沖の大キハダマグロ": "assets/fish/沖の大キハダマグロ.webp", "マグロ": "assets/fish/マグロ.webp", "イトウ": "assets/fish/イトウ.webp"};
const A=p=>(window.ASSETS&&window.ASSETS[p])||p;
function fishImg(f,size=150){let src=FISH_IMG[f.name];return src?`<img src="${A(src)}" width="${size}" alt="${f.name}" loading="lazy" style="max-width:100%">`:fishSVG(f,size)}
function gearImg(g){return `<img src="${A('assets/gear/'+g.cat+Math.min(2,Math.floor(g.rank/4))+'.webp')}" width="120" loading="lazy" alt="" onerror="this.remove()" style="max-width:100%">`}
function renderSpots(){$('#spotList').innerHTML=(S.money<3000?`<div class="card warn">資金が心もとない…桟橋は無料、船は半日¥1,200から。<button class="big gold" onclick="S.money+=3000;S.history.unshift('釣具屋で手伝う 日当 ¥3,000');save();renderSpots();renderHead();toast('日当¥3,000をもらった')">釣具屋で手伝う（日当¥3,000）</button></div>`:'')+SPOTS.map((sp,i)=>{let un=unlocked(i),need=i?Math.ceil(SPOTS[i-1].fish.length*.55):0;return `<div class="card ${un?'':'locked'}" onclick="${un?`prep(${i})`:''}"><div class="spotArt" style="background:linear-gradient(rgba(0,0,0,.05),rgba(0,0,0,.45)),url(${A('assets/bg/'+sp.id+'.webp')}) center/cover"><span>${sp.name}</span></div><b>${i+1}. ${sp.name}</b><small>${sp.catch||''}</small><small>${sp.pref}・${sp.type==='stream'?'渓流（毛バリ）':sp.offshoreOnly?'海（遠洋船のみ）':'海・湖'}・図鑑 ${spotDex(sp.id)}/${sp.fish.length}種</small>${un?'':`<small class="warn">解放：${SPOTS[i-1].name}の図鑑 ${need}/${SPOTS[i-1].fish.length}種（5割半）</small>`}</div>`}).join('')}
function prep(i){curSpot=SPOTS[i];show('prep');let opts=curSpot.type==='stream'?[['stream','渓流',0,20]]:curSpot.offshoreOnly?[['offshore','遠洋・沖合便',20000,20]]:[['pier','桟橋',0,20],['half','船・半日便',curSpot.boat[0],15],['full','船・1日便',curSpot.boat[1],30],...(curSpot.boat[2]?[['offshore','沖合便',curSpot.boat[2],20]]:[])];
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
$('#catchBody').innerHTML=`<div class="${hooked.boss?'bossFrame':''}">${fishImg(hooked,320)}</div><div>${'★'.repeat(hooked.rarity)}${hooked.boss?' 主クラス':''}</div><h2>${hooked.name}</h2><p>${fight.size.toFixed(1)}cm・売値 ${yen(price)}${bonus>1?'（取り込みボーナス）':''}</p><button class="big gold" onclick="sellPending()">売る（${yen(price)}）</button><button class="big" onclick="tankPending()">水槽に入れる（${S.tank.length}/${S.tankCap}匹）</button><p><small>水槽で育てると売値は釣った時の+5%まで上がる。図鑑にはどちらでも記録される。</small></p>`;show('catch')}
function sellPending(){S.money+=pending.price;S.history.unshift(pending.fish.name+' '+yen(pending.price));save();pending=null;show('fishing');setPhase('idle')}
function tankPending(){if(S.tank.length>=S.tankCap)return toast('水槽がいっぱい');S.tank.push({id:pending.fish.id,size:pending.size,base:pending.price,at:Date.now()});save();pending=null;show('fishing');setPhase('idle')}
function tabs(el,cat,fn){el.innerHTML=[['rod','竿'],['reel','リール'],['line','糸'],['lure','餌・ルアー'],['flyrod','フライ竿'],['fly','毛バリ']].map(t=>`<button class="${t[0]===cat?'on':''}" onclick="${fn}('${t[0]}')">${t[1]}</button>`).join('')}
function renderShop(cat){tabs($('#shopTabs'),cat,'renderShop');$('#shopList').innerHTML=GEAR.filter(g=>g.cat===cat).sort((a,b)=>a.price-b.price).map(g=>{let owned=S.owned.includes(g.id);return `<div class="card">${gearImg(g)}<b>${g.name}</b><small>性能 ${g.power.toFixed(1)}・耐久 ${S.dur[g.id]??100}%</small><div>${owned?'所有済み':yen(g.price)}</div>${owned?`<button onclick="repair('${g.id}')">修理 ${yen((100-(S.dur[g.id]??100))*20)}</button>`:`<button onclick="buy('${g.id}')">買う</button>`}</div>`}).join('')}
function buy(id){let g=gear(id);if(S.money<g.price)return toast('お金が足りない');S.money-=g.price;S.owned.push(id);save();renderShop(g.cat);renderHead()}
function repair(id){let c=(100-(S.dur[id]??100))*20;if(S.money<c)return toast('お金が足りない');S.money-=c;S.dur[id]=100;save();renderShop(gear(id).cat)}
function renderEquip(cat){tabs($('#equipTabs'),cat,'renderEquip');let eq=gear(S.equip[cat]);$('#equipHead').innerHTML=`装備中：${eq.name}（性能 ${eq.power.toFixed(1)}・耐久 ${S.dur[eq.id]??100}%）`;
$('#equipList').innerHTML=GEAR.filter(g=>g.cat===cat&&S.owned.includes(g.id)).map(g=>`<div class="card">${gearImg(g)}<b>${g.name}</b><small>性能 ${g.power.toFixed(1)}・耐久 ${S.dur[g.id]??100}%</small><button onclick="S.equip.${cat}='${g.id}';save();renderEquip('${cat}')">${S.equip[cat]===g.id?'装備中':'装備する'}</button></div>`).join('')||'<p>所有なし</p>'}
function renderDex(spotId){$('#dexTabs').innerHTML=SPOTS.map(sp=>`<button class="${sp.id===spotId?'on':''}" onclick="renderDex('${sp.id}')">${sp.name} ${spotDex(sp.id)}/${sp.fish.length}</button>`).join('');
$('#dexList').innerHTML=FISH.filter(f=>f.spot===spotId).sort((a,b)=>a.rarity-b.rarity).map(f=>{let got=S.dex[f.id];return `<div class="card ${f.boss?'bossFrame':''}" onclick="dexDetail('${f.id}')"><div class="${got?'':'silhouette'}">${fishImg(f,170)}</div><b>${got?f.name:'？？？'}</b><small>${'★'.repeat(f.rarity)}${f.boss?' 主クラス':''}${got?'・最大 '+got.toFixed(1)+'cm':''}</small></div>`}).join('')}
function dexDetail(id){let f=FISH.find(x=>x.id===id),sp=SPOTS.find(s=>s.id===f.spot);if(!S.dex[id])return toast('未登録。'+sp.name+'で釣れる');$('#dexBody').innerHTML=`<div class="${f.boss?'bossFrame':''}">${fishImg(f,320)}</div><h2>${f.name}</h2><p>${sp.name}（${sp.pref}）で釣れる。${f.boatOnly?'船で狙う魚。':'桟橋からも狙える。'}大きさ ${f.min}〜${f.max}cm。</p><p><b>分類</b>：${f.boss?'主クラス（幻）':'レア度'+'★'.repeat(f.rarity)}</p><p><b>どこで釣れるか</b>：${sp.name}（${sp.pref}）${f.boatOnly?'・船のみ':'・桟橋からも可'}</p><p><b>季節</b>：通年。朝まずめ・夕まずめと天候の変化が狙い目。</p><p><b>コツ</b>：${sp.type==='stream'?'毛バリを自然に流し、ライズに合わせる。':'餌はウキの動き、ルアーは巻きの手応えでアタリを取る。深場ほど大物率が上がる。'}</p><p><b>生態</b>：${sp.name}の環境に適応し、大きさ${f.min}〜${f.max}cmほどに育つ。</p><p><b>食べ方</b>：鮮度が命。刺身・焼き・煮付けなど魚種に合わせて。</p><p><b>豆知識</b>：${f.local?'この釣り場のご当地魚。出現率が高め。':'各地で見られる魚。'}</p>`;show('dexDetail')}
function renderTank(){$('#tankList').innerHTML=S.tank.map((t,i)=>{let f=FISH.find(x=>x.id===t.id);let grown=t.size*(1+Math.min(.05,(Date.now()-t.at)/86400000*.005));let price=Math.min(Math.round(t.base*1.05),Math.round(t.base*grown/t.size));return `<div class="card">${fishImg(f,170)}<b>${f.name}</b><small>${grown.toFixed(1)}cm・売値 ${yen(price)}（上限+5%）</small><button onclick="feed(${i})">餌やり ¥100（+0.5%）</button><button onclick="sellTank(${i},${price})">売る</button></div>`}).join('')+`<div class="card"><b>水槽の大きさ</b><small>現在 ${S.tankCap}匹まで（小型5→大型12→巨大30）</small><button onclick="tankUpgrade()">${S.tankCap>=30?'最大の水槽':'水槽を大きくする'}</button><small>ろ過装置で成長が速くなる。魚は死なない。餌やり1回+0.5%、放置でも育つ。</small></div>`}
function tankUpgrade(){let next=S.tankCap<12?{cap:12,cost:30000,name:'大型水槽'}:S.tankCap<30?{cap:30,cost:80000,name:'巨大水槽'}:null;if(!next)return toast('最大の水槽');if(S.money<next.cost)return toast('お金が足りない');S.money-=next.cost;S.tankCap=next.cap;save();renderTank();renderHead();toast(next.name+'にした')}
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
if(mode!=='offshore'){let tex=new THREE.TextureLoader().load(A('assets/bg/'+sp.id+'.webp'));let bg=new THREE.Mesh(new THREE.PlaneGeometry(340,110),new THREE.MeshBasicMaterial({map:tex}));bg.position.set(0,28,-150);scene.add(bg);for(let i=0;i<7;i++){let m=new THREE.Mesh(new THREE.ConeGeometry(28+Math.random()*20,16+Math.random()*14,7),new THREE.MeshLambertMaterial({color:sp.mtn}));m.position.set(-90+i*30,4,-95-Math.random()*25);m.scale.z=.45;scene.add(m)}}
let deck=new THREE.Mesh(new THREE.BoxGeometry(16,.4,7),new THREE.MeshLambertMaterial({color:mode==='pier'?0x8a6a45:0xe8ecec}));deck.position.set(0,-.2,5);scene.add(deck);
if(mode!=='pier'&&mode!=='stream'){let rail=new THREE.Mesh(new THREE.CylinderGeometry(.06,.06,16),new THREE.MeshPhongMaterial({color:0xcccccc}));rail.rotation.z=Math.PI/2;rail.position.set(0,1,1.8);scene.add(rail)}
rodMesh=new THREE.Group();let rod=new THREE.Mesh(new THREE.CylinderGeometry(.025,.07,7),new THREE.MeshPhongMaterial({color:gear(S.equip.rod).rank>=4?0x222222:0x7a2a2a}));rod.position.y=3.5;rodMesh.add(rod);
let reel=new THREE.Mesh(new THREE.CylinderGeometry(.28,.28,.18,20),new THREE.MeshPhongMaterial({color:0xd4af37}));reel.rotation.x=Math.PI/2;reel.position.set(0,.7,.25);rodMesh.add(reel);
rodMesh.position.set(2.2,-1.2,2.5);rodMesh.rotation.set(.7,0,-.5);scene.add(rodMesh);
camera.position.set(0,2,8);camera.lookAt(0,1,-30)}
function draw2D(){let c=$('#gl'),x=c.getContext('2d');c.width=c.clientWidth;c.height=c.clientHeight;let g=x.createLinearGradient(0,0,0,c.height);g.addColorStop(0,curSpot.sky[0]);g.addColorStop(.55,curSpot.sky[1]);g.addColorStop(.56,'#17607f');g.addColorStop(1,'#0d3d5c');x.fillStyle=g;x.fillRect(0,0,c.width,c.height)}
renderHead();

// --- Audio: ambient + quiet BGM (Web Audio) ---
let AC=null,ambGain,bgmGain,sfxGain,bgmTimer=null;
function initAudio(){if(AC)return;try{AC=new (window.AudioContext||window.webkitAudioContext)();
ambGain=AC.createGain();ambGain.gain.value=S.volAmb*.5;ambGain.connect(AC.destination);
bgmGain=AC.createGain();bgmGain.gain.value=S.volBgm*.18;bgmGain.connect(AC.destination);
sfxGain=AC.createGain();sfxGain.gain.value=S.volSfx;sfxGain.connect(AC.destination);
let len=AC.sampleRate*2,buf=AC.createBuffer(1,len,AC.sampleRate),d=buf.getChannelData(0),last=0;
for(let i=0;i<len;i++){let w=Math.random()*2-1;last=(last+.02*w)/1.02;d[i]=last*3.2}
let src=AC.createBufferSource();src.buffer=buf;src.loop=true;
let filt=AC.createBiquadFilter();filt.type='lowpass';filt.frequency.value=curSpot&&curSpot.type==='stream'?1400:curSpot&&curSpot.type==='sea'?700:450;
let lfo=AC.createOscillator(),lg=AC.createGain();lfo.frequency.value=curSpot&&curSpot.type==='sea'?.12:.05;lg.gain.value=.18;
let ag=AC.createGain();ag.gain.value=.55;lfo.connect(lg);lg.connect(ag.gain);
src.connect(filt);filt.connect(ag);ag.connect(ambGain);src.start();lfo.start();
let chords=[[261,329,392],[220,261,329],[174,220,261],[196,246,293]],ci=0;
let playChord=()=>{if(!AC)return;chords[ci++%4].forEach(fr=>{let o=AC.createOscillator(),g=AC.createGain();o.type='sine';o.frequency.value=fr;g.gain.setValueAtTime(0,AC.currentTime);g.gain.linearRampToValueAtTime(.16,AC.currentTime+1.2);g.gain.linearRampToValueAtTime(0,AC.currentTime+4.4);o.connect(g);g.connect(bgmGain);o.start();o.stop(AC.currentTime+4.6)})};
playChord();bgmTimer=setInterval(playChord,4600);}catch(e){}}
document.addEventListener('pointerdown',()=>{initAudio();if(AC&&AC.state==='suspended')AC.resume()},{once:false});
function sfx(fr,dur=.15,type='sine',vol=.3){if(!AC)return;let o=AC.createOscillator(),g=AC.createGain();o.type=type;o.frequency.value=fr;g.gain.setValueAtTime(vol,AC.currentTime);g.gain.exponentialRampToValueAtTime(.001,AC.currentTime+dur);o.connect(g);g.connect(sfxGain);o.start();o.stop(AC.currentTime+dur)}
// --- Bite detail: pre-bite / lure retrieve / float & fly drift ---
let biteState=null;
const _castDone=castDone;
castDone=function(){let crit=gauge>88;toast(crit?'クリティカル！遠くへ飛んだ':'キャスト！');sfx(600,.2,'sine',.15);setPhase('wait');
let isLure=curSpot.type!=='stream'&&/ミノー|ジグ|スプーン|バイブ|ビッグベイト|タイラバ/.test(gear(S.equip.lure).name);
let isFly=curSpot.type==='stream';
biteState={crit,isLure,isFly,prog:0,pre:0,retrieving:false,drift:0};
$('#msg').textContent=isFly?'毛バリが流れている…':isLure?'長押しで巻いて誘う':'ウキが流れていく…';
let iv=setInterval(()=>{if(phase!=='wait'||!biteState){clearInterval(iv);return}
let b=biteState;
if(b.isLure){if(!b.retrieving){$('#msg').textContent='止めている間はアタリが進まない。長押しで巻く';return}b.prog+=.012}
else if(b.isFly){b.drift+=.008;b.prog+=.006;$('#msg').textContent='毛バリが自然に流れている…';if(b.drift>1){clearInterval(iv);toast('流し切った。投げ直し');setPhase('idle');return}}
else{b.drift+=.005;b.prog+=.007;$('#msg').textContent='ウキが少しずつ流れていく…'}
if(b.prog>.45&&b.pre===0){b.pre=1;$('#msg').textContent=['チョンチョン…前アタリ','モゾモゾ…前アタリ','ウキが横走り…前アタリ'][Math.floor(Math.random()*3)];sfx(900,.08,'sine',.12)}
if(b.prog>=1){clearInterval(iv);hooked=pickFish(b.crit);setPhase('bite');$('#msg').textContent=b.isFly?'ライズ！毛バリが消えた！':b.isLure?'ガツン！手応え！':'ウキが沈んだ！本アタリ！';sfx(1200,.2,'square',.2);if(S.vibe&&navigator.vibrate)navigator.vibrate([80,40,120]);
setTimeout(()=>{if(phase==='bite'){toast('逃げられた…');setPhase('idle')}},1400)}
if(b.isLure&&b.prog>1.4){clearInterval(iv);toast('巻き切った。投げ直し');setPhase('idle')}},100)};
document.addEventListener('pointerdown',e=>{if(phase==='wait'&&biteState&&biteState.isLure&&e.target.id==='actionBtn')biteState.retrieving=true});
document.addEventListener('pointerup',()=>{if(biteState)biteState.retrieving=false});

// --- Fidelity pass: weather/time, first-save choice, richer screens ---
let weather='晴れ';
function timeBand(){let h=new Date().getHours();return h>=4&&h<8?'朝まずめ':h>=8&&h<16?'昼':h>=16&&h<19?'夕まずめ':'夜'}
const _depart=depart;
depart=function(m,cost,n){weather=['晴れ','晴れ','曇り','雨','霧'][Math.floor(Math.random()*5)];_depart(m,cost,n);
$('#fishTitle').textContent=curSpot.name+'・'+timeBand()+'・'+weather+'・残り'+casts+'投';
toast(cost?'乗船料'+yen(cost)+'を支払った':'入場無料で釣行開始')};
if(!localStorage.getItem('fishing-save-chosen')){
 let ov=document.createElement('div');ov.id='saveChoice';
 ov.style.cssText='position:fixed;inset:0;z-index:60;background:linear-gradient(rgba(5,20,38,.35),rgba(5,20,38,.85)),url('+A('assets/bg/mashu.webp')+') center/cover;display:flex;flex-direction:column;justify-content:center;padding:24px;text-align:center';
 ov.innerHTML=`<div>北から南へ、竿一本</div><h1 style="font-family:serif;font-size:52px;margin:8px">日本全国<br>釣り紀行</h1>
 <h2>まず保存方法を選ぼう</h2><p>登録は任意。本編は全部遊べる。ランキングに載るのは登録済みユーザーのみ。</p>
 <button class="big" style="background:#1d6fb8" onclick="localStorage.setItem('fishing-save-chosen','local');document.querySelector('#saveChoice').remove()">登録なしで遊ぶ（端末内保存）</button>
 <div class="card" style="border-color:#f2c14e">端末内保存のセーブは、この端末・このブラウザに保存されます。ブラウザのCookie・サイトデータを消去するとセーブも消えます。端末やブラウザを変えても引き継げません。</div>
 <button class="big" onclick="localStorage.setItem('fishing-save-chosen','account');document.querySelector('#saveChoice').remove();show('account')">ユーザー名とパスワードで登録／ログイン</button>
 <div class="card" style="border-color:#e85d4a">これは趣味程度のゲームです。万一の情報流出に備え、普段使っているパスワードやユーザー名は絶対に入れないでください。ゲーム専用の名前とパスワードを使ってください。パスワードを忘れると復旧できません。</div>`;
 document.body.appendChild(ov);
}
// catch headings/chips
const _land=land;
land=function(bonus){_land(bonus);let h=hooked.boss?'すごいのが釣れた！':hooked.rarity>=4?'レア魚だ！':fight.size>hooked.max*.85?'大物だ！':'釣り上げた！';
$('#catchBody').insertAdjacentHTML('afterbegin',`<h2>${h}</h2>`);
let chips=[];if(bonus>=1.2)chips.push('ナイス！取り込みボーナス 売値+20%');else if(bonus>1)chips.push('取り込み成功 売値+5%');
if(hooked.boss)chips.push('主クラス討伐！');if(hooked.local)chips.push(curSpot.name+'のご当地魚');
$('#catchBody').insertAdjacentHTML('beforeend',chips.map(c=>`<span class="chip" style="position:static;display:inline-block;margin:3px">${c}</span>`).join('')+'<p><small>選択前に閉じたり更新したりすると、自動で売ったことになる。放流はない。</small></p>');
sfx(hooked.boss?520:880,.35,'triangle',.3);if(S.vibe&&navigator.vibrate)navigator.vibrate(hooked.boss?[120,60,200]:120)};
// shop status bars + unlock display (wrap renderShop output post-process via MutationObserver-free interval)
setInterval(()=>{$$('#shopList .card,#equipList .card').forEach(c=>{if(c.dataset.done)return;c.dataset.done=1;
let m=c.textContent.match(/性能 ([\d.]+)/);if(m){let v=Math.min(10,parseFloat(m[1])*2);c.insertAdjacentHTML('beforeend',`<div class="bar"><i style="width:${v*10}%"></i></div><small>粘り・感度・飛距離／ドラグ・巻速／集魚／強さ（性能 ${m[1]}）</small>`)}})},800);
// tank swimming animation
const _renderTank=renderTank;
renderTank=function(){_renderTank();let stage=document.createElement('div');
stage.style.cssText='position:relative;height:320px;border-radius:18px;overflow:hidden;background:linear-gradient(rgba(10,60,90,.25),rgba(5,30,60,.55)),url('+A('assets/bg/kerama.webp')+') center/cover;margin-bottom:12px';
S.tank.slice(0,12).forEach((t,i)=>{let f=FISH.find(x=>x.id===t.id);let el=document.createElement('div');
el.innerHTML=fishImg(f,110);el.style.cssText=`position:absolute;left:${5+((i*37)%70)}%;top:${10+((i*23)%65)}%;animation:swim ${6+i}s ease-in-out infinite alternate;cursor:pointer;${f.boss?'filter:drop-shadow(0 0 10px gold)':''}`;
el.title=f.name;stage.appendChild(el)});
if(!S.tank.length)stage.innerHTML='<div style="position:absolute;inset:0;display:flex;align-items:center;justify-content:center">まだ魚がいない。釣った魚を入れよう。</div>';
let list=$('#tankList');list.insertAdjacentElement('beforebegin',stage);
if(!document.querySelector('#swimStyle')){let st=document.createElement('style');st.id='swimStyle';st.textContent='@keyframes swim{from{transform:translateX(0) scaleX(1)}49%{transform:translateX(60px) scaleX(1)}50%{transform:translateX(60px) scaleX(-1)}to{transform:translateX(-40px) scaleX(-1)}}';document.head.appendChild(st)}};
