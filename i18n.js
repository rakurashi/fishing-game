/* 言語設定（日本語 / English / 한국어）
   選択は localStorage 'fishing-lang' に保存。未選択時はブラウザ言語で判定。
   日本語以外では辞書ファイル（i18n-en.js / i18n-ko.js）を読み込み、
   DOM のテキスト・属性を辞書で置換する。ゲーム本体のロジックには触らない。 */
(function(){
  'use strict';
  var saved=null;
  try{saved=localStorage.getItem('fishing-lang')}catch(e){}
  var lang=(saved==='ja'||saved==='en'||saved==='ko')?saved:null;
  if(!lang){
    var nav=(navigator.language||'ja').toLowerCase();
    lang=nav.indexOf('ko')===0?'ko':(nav.indexOf('en')===0?'en':'ja');
  }
  window.FISHING_LANG=lang;
  document.documentElement.lang=lang==='ko'?'ko':(lang==='en'?'en':'ja');

  /* 設定画面への言語選択の差し込み（日本語表示でも出す） */
  function injectLangRow(){
    var pop=document.getElementById('settingsPop');
    if(!pop||document.getElementById('langRow'))return;
    if(!pop.firstChild)return; /* 設定が描画されるまで待つ */
    var row=document.createElement('div');
    row.id='langRow';
    row.setAttribute('data-no-i18n','1');
    row.style.cssText='margin:0 0 1rem;padding-bottom:1rem;border-bottom:1px solid var(--border)';
    var names={ja:'日本語',en:'English',ko:'한국어'};
    var label={ja:'言語',en:'Language',ko:'언어'}[lang];
    row.innerHTML='<p style="margin:0 0 .5rem;font-size:.875rem;font-weight:900">'+label+'</p>'+
      '<div style="display:flex;gap:.375rem">'+
      ['ja','en','ko'].map(function(l){
        var on=l===lang;
        return '<button type="button" data-lang-btn="'+l+'" aria-pressed="'+on+'" style="flex:1;border-radius:999px;padding:.5rem;font-size:.875rem;font-weight:900;'+
          (on?'background:var(--accent);color:#fff':'background:rgba(255,255,255,.08);color:inherit')+'">'+names[l]+'</button>';
      }).join('')+'</div>';
    row.addEventListener('click',function(e){
      var b=e.target.closest('[data-lang-btn]');if(!b)return;
      var l=b.getAttribute('data-lang-btn');
      if(l===lang)return;
      try{localStorage.setItem('fishing-lang',l)}catch(err){}
      location.reload();
    });
    pop.insertBefore(row,pop.firstChild);
  }
  function watchSettings(){
    injectLangRow();
    var pop=document.getElementById('settingsPop');
    if(pop)new MutationObserver(injectLangRow).observe(pop,{childList:true});
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',watchSettings);
  else watchSettings();

  if(lang==='ja')return;

  /* 辞書を同期読み込み（ゲーム本体より前に置く前提） */
  var ver='';
  try{
    var src=(document.currentScript&&document.currentScript.src)||'';
    var m=src.match(/[?&]v=([^&]+)/);if(m)ver='?v='+m[1];
  }catch(e){}
  if(!window.I18N_DICT){
    document.write('<script src="i18n-'+lang+'.js'+ver+'"><\/script>');
  }

  function start(){
    var dict=window.I18N_DICT||{};
    var JP=/[\u3040-\u30ff\u4e00-\u9fff]/;
    /* 先頭文字で索引して候補を絞る */
    var byFirst={};
    Object.keys(dict).forEach(function(k){
      if(!k)return;
      var c=k.charAt(0);
      (byFirst[c]=byFirst[c]||[]).push(k);
    });
    Object.keys(byFirst).forEach(function(c){
      byFirst[c].sort(function(a,b){return b.length-a.length});
    });
    var cache=new Map();
    function translate(str){
      if(!str||!JP.test(str))return str;
      if(cache.has(str))return cache.get(str);
      var out=str;
      var trimmed=str.trim();
      if(dict[trimmed]!==undefined){
        out=str.replace(trimmed,dict[trimmed]);
      }else{
        var seen={},cands=[];
        for(var i=0;i<str.length;i++){
          var c=str.charAt(i);
          if(seen[c])continue;seen[c]=1;
          var list=byFirst[c];
          if(list)for(var j=0;j<list.length;j++)cands.push(list[j]);
        }
        cands.sort(function(a,b){return b.length-a.length});
        for(var n=0;n<cands.length;n++){
          var k=cands[n];
          if(out.indexOf(k)!==-1)out=out.split(k).join(dict[k]);
          if(!JP.test(out))break;
        }
      }
      /* 日本語の句読点・括弧の後始末 */
      out=out.replace(/。/g,'. ').replace(/、/g,', ')
             .replace(/「/g,'“').replace(/」/g,'”')
             .replace(/（/g,' (').replace(/）/g,') ')
             .replace(/：/g,': ').replace(/・/g,' · ')
             .replace(/\s{2,}/g,' ').replace(/\s+([.,!?%])/g,'$1')
             .replace(/(\d)([a-z]{2,})/g,function(m,n,w){return w==='cm'||w==='mm'?m:n+' '+w})
             .replace(/\(\s+/g,'(').replace(/\s+\)/g,')');
      if(lang==='ko'){
        out=out.replace(/\.\s/g,'. ').replace(/“/g,'‘').replace(/”/g,'’');
      }
      cache.set(str,out);
      return out;
    }
    window.FISHING_TR=translate;

    var ATTRS=['aria-label','title','placeholder','alt'];
    function translateNode(node){
      if(!node)return;
      if(node.nodeType===3){
        var p=node.parentElement;
        if(p&&(p.closest('[data-no-i18n]')||p.tagName==='SCRIPT'||p.tagName==='STYLE'))return;
        var v=node.nodeValue;
        if(v&&JP.test(v)){
          var t=translate(v);
          if(t!==v)node.nodeValue=t;
        }
        return;
      }
      if(node.nodeType!==1)return;
      if(node.closest&&node.closest('[data-no-i18n]'))return;
      if(node.tagName==='SCRIPT'||node.tagName==='STYLE')return;
      ATTRS.forEach(function(a){
        var v=node.getAttribute&&node.getAttribute(a);
        if(v&&JP.test(v))node.setAttribute(a,translate(v));
      });
      /* Xシェアの本文も訳す */
      if(node.tagName==='A'&&node.href&&node.href.indexOf('x.com/intent/post')!==-1){
        try{
          var u=new URL(node.href);
          var text=u.searchParams.get('text');
          if(text&&JP.test(text)){
            u.searchParams.set('text',translate(text));
            node.href=u.toString();
          }
        }catch(e){}
      }
      var walker=document.createTreeWalker(node,NodeFilter.SHOW_TEXT);
      var texts=[];
      while(walker.nextNode())texts.push(walker.currentNode);
      texts.forEach(translateNode);
      if(node.querySelectorAll){
        node.querySelectorAll('[aria-label],[title],[placeholder],[alt],a[href*="x.com/intent/post"]').forEach(function(el){
          if(el!==node)translateNode(el);
        });
      }
    }

    function translateAll(){
      if(document.title&&JP.test(document.title))document.title=translate(document.title);
      var meta=document.querySelector('meta[name="description"]');
      if(meta&&JP.test(meta.content))meta.content=translate(meta.content);
      translateNode(document.body);
    }
    if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',translateAll);
    else translateAll();

    var pending=new Set(),scheduled=false;
    function flush(){
      scheduled=false;
      var nodes=[...pending];pending.clear();
      nodes.forEach(translateNode);
    }
    new MutationObserver(function(muts){
      muts.forEach(function(mu){
        if(mu.type==='characterData')pending.add(mu.target);
        else if(mu.type==='attributes')pending.add(mu.target);
        else mu.addedNodes.forEach(function(n){pending.add(n)});
      });
      if(!scheduled){scheduled=true;requestAnimationFrame(flush)}
    }).observe(document.documentElement,{
      childList:true,subtree:true,characterData:true,
      attributes:true,attributeFilter:ATTRS
    });
  }
  /* document.write した辞書はこのスクリプトの直後に実行されるため、
     本体開始は次のタスクへ回して辞書の読み込みを待つ */
  if(window.I18N_DICT)start();
  else{
    var tries=0;
    (function wait(){
      if(window.I18N_DICT||++tries>100)start();
      else setTimeout(wait,10);
    })();
  }
})();
