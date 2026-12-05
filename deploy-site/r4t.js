/* r4t.js — first-party, anonymous usage tracking for Resume For You.
   No cookies and no third parties: events go to our own /.netlify/functions/track.
   Records page views, taps on buttons/links (their visible label only), and builder
   milestones. Never records names, contact details, anything typed, or resume text.
   Opt out on this browser: add ?notrack=1 to any page (?notrack=0 to undo). */
(function(){
  'use strict';
  if(window.__r4t) return; window.__r4t=1;
  var EP='/.netlify/functions/track';
  function lg(k){ try{ return window.localStorage.getItem(k); }catch(e){ return null; } }
  function ls(k,v){ try{ if(v==null) window.localStorage.removeItem(k); else window.localStorage.setItem(k,v); }catch(e){} }
  try{ var nt=new URLSearchParams(location.search).get('notrack'); if(nt==='1') ls('r4u_notrack','1'); else if(nt==='0') ls('r4u_notrack',null); }catch(e){}
  function rid(){ return Date.now().toString(36)+Math.random().toString(36).slice(2,8); }
  var vid=lg('r4t_vid'); if(!vid){ vid='v'+rid(); ls('r4t_vid',vid); }
  /* our own AI/function calls carry this browser's random id, so fair-use limits can tell people on a
     shared connection apart; a 'too many requests' reply shows a friendly message */
  (function(){
    var of=window.fetch; if(typeof of!=='function'||of.__r4uV) return; var bound=of.bind(window), lastMsg=0;
    var w=function(input,init){
      try{ if(typeof input==='string'&&/^(\/|https?:\/\/[^/]+\/)\.netlify\/functions\//.test(input)&&(input.charAt(0)==='/'||input.indexOf(location.origin+'/')===0)){
        var h=new Headers((init&&init.headers)||{}); if(!h.has('X-R4u-V')) h.set('X-R4u-V',vid); init=Object.assign({},init||{},{headers:h}); } }catch(e){}
      var pr=bound(input,init);
      try{ pr.then(function(r){ if(r&&r.status===429&&/\.netlify\/functions\//.test(r.url||'')){ r.clone().json().then(function(j){ if(j&&j.code==='rate_limited'&&Date.now()-lastMsg>20000){ lastMsg=Date.now(); if(typeof window.showToast==='function') window.showToast(j.error,'error'); } }).catch(function(){}); } },function(){}); }catch(e){}
      return pr;
    };
    w.__r4uV=1; window.fetch=w;
  })();
  var noop=function(){}; window.r4t=noop;
  if(lg('r4u_notrack')==='1') return;
  var testing=lg('r4t_test')==='1';
  if(!testing && (navigator.webdriver || /bot|crawl|spider|slurp|lighthouse|headless|preview|facebookexternalhit|whatsapp\//i.test(navigator.userAgent||''))) return;

  var sid=null, first=false;
  try{ var ss=window.sessionStorage, last=+ss.getItem('r4t_last')||0; sid=ss.getItem('r4t_sid');
    if(!sid||Date.now()-last>30*60*1000){ sid='s'+rid(); ss.setItem('r4t_sid',sid); first=true; }
    ss.setItem('r4t_last',String(Date.now())); }catch(e){ sid='s'+rid(); first=true; }

  var UA=navigator.userAgent||'', touchMac=navigator.maxTouchPoints>1&&/Mac/.test(navigator.platform||'');
  var DEV=/iPad|Tablet/i.test(UA)||touchMac?'tablet':/Mobi|Android|iPhone|iPod/i.test(UA)?'mobile':'desktop';
  var OS=/Android/i.test(UA)?'Android':(/iPhone|iPad|iPod/i.test(UA)||touchMac)?'iOS':/Windows/i.test(UA)?'Windows':/Mac/i.test(UA)?'Mac':/CrOS/i.test(UA)?'ChromeOS':/Linux/i.test(UA)?'Linux':'Other';
  function source(){
    try{ var u=new URLSearchParams(location.search).get('utm_source'); if(u) return u.toLowerCase().replace(/[^a-z0-9._-]/g,'').slice(0,30)||'utm'; }catch(e){}
    var h=''; try{ h=document.referrer?new URL(document.referrer).hostname:''; }catch(e){}
    if(!h) return 'direct'; if(h===location.hostname) return 'internal';
    if(/(^|\.)google\./.test(h)) return 'google'; if(/bing\.com$/.test(h)) return 'bing'; if(/duckduckgo/.test(h)) return 'duckduckgo';
    if(/whatsapp|wa\.me/.test(h)) return 'whatsapp'; if(/facebook|fb\.com|fb\.me/.test(h)) return 'facebook'; if(/instagram/.test(h)) return 'instagram';
    if(/linkedin|lnkd\.in/.test(h)) return 'linkedin'; if(/(^|\.)t\.co$|twitter|(^|\.)x\.com$/.test(h)) return 'x'; if(/youtube|youtu\.be/.test(h)) return 'youtube';
    if(/chatgpt|openai|perplexity|claude\.ai|gemini/.test(h)) return 'ai-chat';
    return h.replace(/^www\./,'').slice(0,40);
  }
  function path(){ var p=location.pathname||'/'; p=p.replace(/index\.html$/,''); return p.slice(0,120); }
  /* labels only: emails, long numbers and extra spaces removed, kept short */
  function clean(s){ return String(s||'').replace(/[\w.+-]+@[\w-]+\.[\w.]+/g,'[email]').replace(/\+?\d[\d\s-]{4,}\d/g,'#').replace(/\s+/g,' ').trim().slice(0,48); }

  var q=[], timer=0;
  function push(e,l,x){ q.push({e:e,p:path(),l:l?clean(l):'',x:x?String(x).slice(0,60):'',t:Date.now()}); if(q.length>=25) flush(); else if(!timer) timer=setTimeout(flush,4000); }
  function flush(beacon){
    clearTimeout(timer); timer=0; if(!q.length) return;
    var batch=q.splice(0,40), body={v:vid,s:sid,d:DEV,o:OS,ev:batch};
    if(first){ body.first=1; body.src=source(); body.lp=path(); body.w=Math.round(window.innerWidth||0); first=false; }
    var json=JSON.stringify(body);
    try{ if((beacon||document.visibilityState==='hidden') && navigator.sendBeacon && navigator.sendBeacon(EP,new Blob([json],{type:'text/plain'}))) { if(q.length) flush(beacon); return; } }catch(e){}
    try{ fetch(EP,{method:'POST',headers:{'Content-Type':'text/plain'},body:json,keepalive:true}).catch(function(){}); }catch(e){}
    if(q.length) setTimeout(flush,200);
  }
  window.r4t=function(e,l,x){ try{ push(String(e).slice(0,20),l,x); }catch(_){} };
  document.addEventListener('visibilitychange',function(){ if(document.visibilityState==='hidden') flush(true); });
  window.addEventListener('pagehide',function(){ flush(true); });

  push('pv',document.title);

  /* taps on buttons and links: the visible label only; typing inside the resume is never read */
  var SEL='a,button,[role="button"],[data-track],summary,select,input[type="checkbox"],input[type="radio"],input[type="submit"],input[type="button"]';
  document.addEventListener('click',function(ev){
    try{
      var t=ev.target; if(!t||!t.closest) return; var el=t.closest(SEL); if(!el) return;
      if(el.closest('[contenteditable="true"]')&&!el.matches('a,button')) return;
      var lab=el.getAttribute('data-track')||el.getAttribute('aria-label')||(el.tagName==='SELECT'?'':el.innerText)||el.getAttribute('title')||(/^(submit|button)$/.test(el.type||'')?el.value:'')||el.id||el.tagName.toLowerCase();
      var x='';
      if(el.tagName==='A'){ var h=el.getAttribute('href')||''; try{ var u=new URL(h,location.href); x=u.host===location.host?u.pathname:u.host; }catch(e){ x=h.slice(0,40); } }
      else if(el.id) x='#'+el.id;
      push('c',lab,x);
      if(el.id==='payNowBtn') push('pay_tap');
      if(el.id==='generateBtn'||/^\s*(re-?)?generate\b/i.test(lab)){ window.__r4tGen=Date.now(); [2000,4000,8000,15000,30000].forEach(function(d){ setTimeout(function(){ if(window.__r4tCheck) window.__r4tCheck(); },d); }); }
    }catch(e){}
  },true);

  /* resume builder milestones (only on pages that have the builder) */
  function builder(){
    var steps=document.querySelectorAll('.step-content'); if(!steps.length) return;
    var lastStep='', seenGen=false, payOn=false;
    /* every step change is recorded at once (people can tap Next quickly) */
    function stepCheck(){ try{ var a=document.querySelector('.step-content.active'), n=a?String(a.id).replace('step',''):''; if(n&&n!==lastStep){ lastStep=n; push('step','Step '+n); } }catch(e){} }
    function check(){
      stepCheck();
      try{
        /* every tap on Generate that produces a resume counts; a resume already there on load counts once */
        var has=!!document.querySelector('#resumeOutput .resume-a4-page'), ld=document.getElementById('r4uGenLoad'), busy=!!(ld&&ld.classList.contains('on'));
        if(window.__r4tGen&&has&&!busy&&Date.now()-window.__r4tGen>1200){ window.__r4tGen=0; seenGen=true; push('gen'); }
        else if(!seenGen&&has&&!window.__r4tGen){ seenGen=true; push('gen'); }
        var po=document.getElementById('payOverlay'), on=!!po&&getComputedStyle(po).display!=='none';
        if(on&&!payOn) push('pay_open'); payOn=on;
      }catch(e){}
    }
    try{ new MutationObserver(function(){ clearTimeout(check._t); check._t=setTimeout(check,250); }).observe(document.body,{subtree:true,attributes:true,attributeFilter:['class','style'],childList:true}); }catch(e){}
    try{ var so=new MutationObserver(stepCheck); Array.prototype.forEach.call(steps,function(el){ so.observe(el,{attributes:true,attributeFilter:['class']}); }); }catch(e){}
    check(); window.__r4tCheck=check;
    /* Resume AI chat opened */
    var tries=0; (function wrap(){ var f=window.r4uOpenAskChat; if(typeof f==='function'&&!f.__r4t){ var w=function(){ push('ai_open'); return f.apply(this,arguments); }; w.__r4t=1; window.r4uOpenAskChat=w; } else if(tries++<20) setTimeout(wrap,1000); })();
  }
  if(document.readyState==='loading') document.addEventListener('DOMContentLoaded',builder); else builder();
})();
