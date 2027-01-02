/* r4u-intro.js — a short logo intro on the home page, on every visit, reload and back/forward return.
   ~3s (a line of story is typed, then signed with the logo), never blocks: the page loads underneath and a tap skips it.
   It waits for the page to be on screen (a typed address the browser preloads, a background tab), people who prefer
   reduced motion get a calm still card that fades, and only the test switches ?t=1 / ?r4intro=0 skip it. */
(function(){
  'use strict';
  var D=document, W=window, H;
  if(W.__r4uIntro) return; W.__r4uIntro=1;
  (function wait(){ if(D.documentElement){ H=D.documentElement; init(); } else setTimeout(wait,0); })();
  function init(){
  function want(){
    try{
      if(/[?&]r4intro=1(&|$)/.test(location.search)) return true;           /* preview / QA */
      if(!/^\/(index\.html)?$/.test(location.pathname)) return false;      /* home page only */
      if(/[?&](t=1|r4intro=0)(&|$)/.test(location.search)) return false;   /* test switches */
      return true;
    }catch(e){ return false; }
  }
  /* the home page decides during parse (W.__r4uIntroGo) and paints the cover; this file just plays it.
     If it arrived too late (the cover was already lifted), the page is in use: don't start. */
  var go=W.__r4uIntroGo, pv=/[?&]r4intro=1(&|$)/.test(location.search);
  if(go===false) return;
  if(go===true){ if(!pv&&!H.classList.contains('r4i-on')) return; } else if(!want()) return;
  W.__r4uIntroStarted=1;
  var CALM=false; try{ CALM=!!(W.matchMedia&&matchMedia('(prefers-reduced-motion: reduce)').matches); }catch(e){}
  var onScreen=function(){ return !D.prerendering&&D.visibilityState==='visible'; };
  /* paint the cream cover before anything else, then build the stage as soon as <body> exists */
  H.classList.add('r4i-on');
  var css=D.createElement('style'); css.id='r4uIntroCss';
  css.textContent='html.r4i-on::after{content:"";position:fixed;inset:0;z-index:2147483000;background:#fffaf2}'
   +'#r4i{visibility:visible;position:fixed;inset:0;z-index:2147483001;display:grid;place-items:center;background:radial-gradient(70vmax 60vmax at 40% 38%,#fff3e0 0,#fffaf2 55%,#fdf6ea 100%);cursor:pointer;-webkit-tap-highlight-color:transparent;overflow:hidden}'
   +'#r4i .pg{position:relative;width:max-content;max-width:90vw;font-family:"Iowan Old Style","Palatino Linotype",Palatino,"Book Antiqua",Georgia,"Noto Serif","Times New Roman",serif;color:#1c1917;text-align:left}'
   +'#r4i .l{display:block;white-space:pre}#r4i .l1{font-size:clamp(24px,6.4vw,40px);line-height:1.3;color:#5b524a}'
   +'#r4i .l2{position:relative;font-size:clamp(31px,8.4vw,54px);line-height:1.2;font-weight:700;letter-spacing:-.012em;margin-top:.12em}#r4i .l2 .o{color:#ea580c}'
   +'#r4i .ch{opacity:0}#r4i .yw{position:relative}#r4i .ul{position:absolute;left:-2px;top:88%;width:calc(100% + 6px);height:5px;overflow:visible;pointer-events:none}#r4i .ul path{fill:none;stroke:#f97316;stroke-width:5;stroke-linecap:round;stroke-dasharray:1;stroke-dashoffset:1}'
   +'#r4i .cr{position:absolute;left:0;top:0;width:3px;border-radius:2px;transform-origin:0 0}#r4i .cr i{display:block;width:100%;height:100%;border-radius:2px;background:#f97316}'
   +'#r4i .sg{display:flex;align-items:center;gap:12px;margin-top:clamp(22px,5vh,36px);opacity:0}'
   +'#r4i .mk{position:relative;width:clamp(44px,11vw,56px);height:clamp(44px,11vw,56px);flex:none}#r4i .mk svg{position:absolute;inset:0;width:100%;height:100%;overflow:visible}'
   +'#r4i .sn{font:800 clamp(17px,4.4vw,22px)/1.1 Inter,system-ui,-apple-system,"Segoe UI",sans-serif;letter-spacing:-.02em;color:#1c1917}#r4i .sn b{color:#ea580c;font-weight:800}#r4i .sn small{display:block;margin-top:3px;font-weight:600;font-size:.62em;letter-spacing:.02em;color:#8a7f74}'
   +'#r4i .sk{position:absolute;bottom:calc(22px + env(safe-area-inset-bottom,0px));left:0;right:0;text-align:center;font:600 12px/1 Inter,system-ui,sans-serif;color:#b5a89a;letter-spacing:.08em;text-transform:uppercase;opacity:0}';
  (D.head||H).appendChild(css);
  var R="M79.69034090909088 365.0909090909091V146.90909090909093H173.86647727272725Q198.15624999999997 146.90909090909093 216.3735795454545 155.7514204545455Q234.59090909090907 164.59375000000003 244.7116477272727 181.21306818181822Q254.83238636363635 197.8323863636364 254.83238636363635 221.05681818181822Q254.83238636363635 244.49431818181822 244.44531249999997 260.58096590909093Q234.0582386363636 276.6676136363637 215.36150568181813 284.8707386363637Q196.6647727272727 293.0738636363637 171.73579545454544 293.0738636363637H115.48579545454542V247.05113636363637H159.80397727272725Q170.24431818181816 247.05113636363637 177.64843749999997 244.44105113636365Q185.05255681818178 241.83096590909093 189.0475852272727 236.07812500000003Q193.04261363636363 230.32528409090912 193.04261363636363 221.05681818181822Q193.04261363636363 211.68181818181822 189.0475852272727 205.76917613636368Q185.05255681818178 199.85653409090912 177.64843749999997 197.03338068181822Q170.24431818181816 194.2102272727273 159.80397727272725 194.2102272727273H138.92329545454544V365.0909090909091ZM207.53124999999997 264.9488636363637 262.0767045454545 365.0909090909091H197.7301136363636L144.46306818181816 264.9488636363637Z", U="M276.0767045454545 351.00000000000006V331.97727272727275L312.3607954545454 274.90909090909093H329.622159090909V300.2727272727273H319.7585227272727L300.2073863636363 331.2727272727273V331.97727272727275H353.7528409090909V351.00000000000006ZM319.934659090909 365.0909090909091V345.1875L320.46306818181813 336.90909090909093V274.90909090909093H343.3607954545454V365.0909090909091ZM405.52284090909086 335.5V297.4545454545455H429.82965909090905V365.0909090909091H406.7557954545454V352.23295454545456H406.05125Q403.8495454545454 358.70596590909093 398.3452840909091 362.33877840909093Q392.84102272727273 365.97159090909093 385.26715909090905 365.97159090909093Q378.1776704545454 365.97159090909093 372.8715625 362.71306818181824Q367.56545454545454 359.4545454545455 364.6371875 353.7301136363637Q361.7089204545454 348.00568181818187 361.66488636363636 340.60795454545456V297.4545454545455H385.97170454545454V335.5Q386.0157386363636 340.5198863636364 388.54769886363636 343.38210227272725Q391.07965909090905 346.2443181818182 395.65920454545454 346.2443181818182Q398.6975568181818 346.2443181818182 400.92127840909086 344.9453125Q403.145 343.64630681818187 404.3559375 341.2464488636364Q405.566875 338.84659090909093 405.52284090909086 335.5Z";
  var L1='Every career has a story.', L2="Let’s write yours.";
  function chars(t,from){ return t.split('').map(function(c,i){ return '<span class="ch'+(from!=null&&i>=from?' o':'')+'">'+(c===' '?' ':c)+'</span>'; }).join(''); }
  var built=false, waiting=false;
  function build(){
    if(built) return;
    /* the page is loading out of sight (the browser preloads a typed address, or it's a background tab):
       keep the cover and start the moment people can see it, so nobody misses it */
    if(!onScreen()){ if(!waiting){ waiting=true; var on=function(){ if(!onScreen()) return; waiting=false; D.removeEventListener('visibilitychange',on); D.removeEventListener('prerenderingchange',on); build(); };
      D.addEventListener('visibilitychange',on); D.addEventListener('prerenderingchange',on); } return; }
    if(!D.body) return;
    built=true;
    /* the cover gave way (the page was on screen 10s without this file, see index.html): the page is in use — skip */
    if(!pv&&!H.classList.contains('r4i-on')){ W.__r4uIntroSkipped=1; W.__r4uIntroDone=1; try{ W.dispatchEvent(new Event('r4u-intro-done')); }catch(e){} return; }
    try{ var old=D.getElementById('r4i'); if(old) old.remove(); }catch(e){}
    var o=D.createElement('div'); o.id='r4i'; o.setAttribute('role','presentation'); o.setAttribute('aria-hidden','true');
    /* the underline lives inside the word "yours", so it stays under it even if the text re-flows
       after the intro starts (Safari on iPhone can lay the page out again while it is still loading) */
    var yi=L2.indexOf('yours');
    o.innerHTML='<div class="pg"><span class="l l1">'+chars(L1)+'</span><span class="l l2">'+chars(L2.slice(0,yi))
      +'<span class="yw">'+chars('yours',0)+'<svg class="ul" viewBox="0 0 200 16" preserveAspectRatio="none" aria-hidden="true"><path pathLength="1" d="M3 9C38 4 80 12 120 7S178 5 197 9"/></svg></span>'
      +chars(L2.slice(yi+5),0)+'</span>'
      +'<div class="cr"><i></i></div>'
      +'<div class="sg"><div class="mk"><svg viewBox="0 0 512 512" aria-hidden="true"><defs><linearGradient id="r4ig" x1=".1" y1="0" x2=".9" y2="1"><stop offset="0" stop-color="#fcc23a"/><stop offset=".48" stop-color="#f7931a"/><stop offset="1" stop-color="#d9520b"/></linearGradient></defs>'
      +'<rect width="512" height="512" rx="118" fill="url(#r4ig)"/><path d="'+R+'" fill="#fff"/><path d="'+U+'" fill="#fff"/></svg></div>'
      +'<div class="sn">Resume For <b>You</b><small>Free AI resume builder</small></div></div></div>'
      +'<div class="sk">'+((W.matchMedia&&matchMedia('(pointer:fine)').matches)?'Click or press any key to skip':'Tap to skip')+'</div>';
    D.body.appendChild(o); H.classList.remove('r4i-on');
    run(o);
  }
  var outAt=3000, A=[], PH=0, STILL=/[?&]r4still=1(&|$)/.test(location.search);
  function an(el,kf,op){ if(!el||!el.animate) return null; var a=el.animate(kf,Object.assign({fill:'both',easing:'cubic-bezier(.2,.8,.2,1)'},op)); if(STILL) a.pause(); A.push({a:a,t0:PH}); return a; }
  function run(o){
    var q=function(s){ return o.querySelector(s); }, pg=q('.pg'), mk=q('.mk'), cr=q('.cr');
    var P=pg.getBoundingClientRect(), l1=[].slice.call(o.querySelectorAll('.l1 .ch')), l2=[].slice.call(o.querySelectorAll('.l2 .ch'));
    var h2=l2[0].getBoundingClientRect().height; cr.style.height=h2+'px';
    /* a human typing rhythm: a little uneven, a breath after commas and full stops */
    var t=260, stops=[], kf=[];
    function line(list,startT){
      var r0=list[0].getBoundingClientRect(), sy=r0.height/h2; t=startT;
      stops.push({t:t,x:r0.left-P.left,y:r0.top-P.top,s:sy});
      list.forEach(function(sp,i){ var ch=sp.textContent;
        an(sp,[{opacity:0,transform:'translateY(.08em)'},{opacity:1,transform:'none'}],{duration:90,delay:t,easing:'ease-out'});
        var r=sp.getBoundingClientRect(); stops.push({t:t,x:r.right-P.left+1,y:r0.top-P.top,s:sy});
        t+=30+((i*37+11)%23)+(ch===' '?14:0)+(/[.,]/.test(ch)?120:0); });
      return t;
    }
    var e1=line(l1,260), e2=line(l2,e1+180);
    /* the caret follows the text and blinks whenever the writer pauses */
    var T=e2+400; stops.forEach(function(p){ kf.push({offset:Math.min(1,p.t/T),transform:'translate('+p.x+'px,'+p.y+'px) scaleY('+p.s+')',easing:'step-end'}); });
    kf.unshift({offset:0,transform:kf[0].transform,easing:'step-end'}); kf.push({offset:1,transform:kf[kf.length-1].transform});
    an(cr,kf,{duration:T,easing:'linear'});
    an(cr.firstChild,[{opacity:1},{opacity:1,offset:.5},{opacity:0,offset:.51},{opacity:0}],{duration:900,iterations:Infinity,easing:'linear'});
    an(cr,[{opacity:1},{opacity:0}],{duration:200,delay:e2+300,easing:'linear',composite:'replace'});
    /* the caret's path was measured once; if the text re-flows while it types, hide the caret rather than let it drift */
    try{ var w0=Math.round(P.width), h0=Math.round(P.height), ro=new ResizeObserver(function(){ var b=pg.getBoundingClientRect(); if(Math.round(b.width)!==w0||Math.round(b.height)!==h0){ cr.style.visibility='hidden'; ro.disconnect(); } }); ro.observe(pg); }catch(e){}
    /* a hand-drawn underline under "yours" */
    var ul=q('.ul');
    an(ul.firstChild,[{strokeDashoffset:1},{strokeDashoffset:0}],{duration:420,delay:e2-60,easing:'cubic-bezier(.5,0,.3,1)'});
    /* then it is signed */
    an(q('.sg'),[{opacity:0,transform:'translateY(10px)'},{opacity:1,transform:'none'}],{duration:380,delay:e2+220});
    an(mk,[{transform:'scale(.4) rotate(-14deg)'},{transform:'scale(1.12) rotate(3deg)',offset:.6},{transform:'none'}],{duration:520,delay:e2+220,easing:'cubic-bezier(.34,1.56,.64,1)'});
    an(q('.sk'),[{opacity:0},{opacity:1}],{duration:300,delay:600});
    outAt=Math.round(e2+1000);
    if(CALM){ A.forEach(function(x){ try{ if(x.a.effect&&x.a.effect.getTiming().iterations===Infinity) x.a.cancel(); else x.a.finish(); }catch(e){} }); cr.style.visibility='hidden'; outAt=1600; }
    var done=false;
    function out(){
      if(done) return; done=true;
      if(CALM){ PH=outAt; an(o,[{opacity:1},{opacity:0}],{duration:320,easing:'ease-out'}); if(!STILL) setTimeout(finish,340); return; }
      var tgt=null; try{ var c=[].slice.call(D.querySelectorAll('.mhdr-logo img, .logo-icon img, img.r4u-mk')).filter(function(e){ var r=e.getBoundingClientRect(); return r.width>8&&r.top>-2&&r.top<innerHeight; })[0]; if(c) tgt=c.getBoundingClientRect(); }catch(e){}
      var m=mk.getBoundingClientRect(), fly=tgt?[{transform:'none'},{transform:'translate('+((tgt.left+tgt.width/2)-(m.left+m.width/2))+'px,'+((tgt.top+tgt.height/2)-(m.top+m.height/2))+'px) scale('+(tgt.width/m.width)+')'}]:[{transform:'none',opacity:1},{transform:'scale(.6)',opacity:0}];
      PH=outAt;
      an(mk,fly,{duration:560,easing:'cubic-bezier(.6,0,.2,1)'});
      an(o.querySelector('.l1'),[{opacity:1,transform:'none'},{opacity:0,transform:'translateY(-14px)'}],{duration:280});
      an(o.querySelector('.l2'),[{opacity:1,transform:'none'},{opacity:0,transform:'translateY(-14px)'}],{duration:280,delay:40});
      an(o.querySelector('.ul'),[{opacity:1},{opacity:0}],{duration:240,delay:40});
      an(o.querySelector('.sn'),[{opacity:1},{opacity:0}],{duration:200}); an(cr,[{opacity:0},{opacity:0}],{duration:1});
      an(o.querySelector('.sk'),[{opacity:1},{opacity:0}],{duration:150});
      var bgf=an(o,[{backgroundColor:'rgba(255,250,242,1)'},{backgroundColor:'rgba(255,250,242,0)'}],{duration:420,delay:180,easing:'ease-in'});
      o.style.background='transparent';
      an(mk,[{opacity:1},{opacity:0}],{duration:120,delay:540});
      if(!STILL) setTimeout(finish,640);
    }
    function finish(){ try{ o.remove(); }catch(e){}
      /* the main button: a single soft light passes across it while it lifts a touch, then settles */
      var b=CALM?null:D.querySelector('.r4u-cta-primary'), r=b&&b.getBoundingClientRect();
      if(r&&r.width&&r.top<innerHeight&&r.bottom>0){
        var cs=getComputedStyle(b), sh0=cs.boxShadow&&cs.boxShadow!=='none'?cs.boxShadow:'0 0 0 rgba(0,0,0,0)', pos0=b.style.position, iso0=b.style.isolation;
        if(cs.position==='static') b.style.position='relative';
        b.style.isolation='isolate';   /* the light runs over the button's surface, beneath its text */
        var sw=D.createElement('span'), bw=Math.max(60,r.width*.32);
        sw.setAttribute('aria-hidden','true');
        sw.style.cssText='position:absolute;inset:0;border-radius:inherit;overflow:hidden;pointer-events:none;z-index:-1';
        sw.innerHTML='<i style="position:absolute;top:-30%;bottom:-30%;left:0;width:'+bw+'px;background:linear-gradient(100deg,rgba(255,255,255,0) 0,rgba(255,255,255,.2) 30%,rgba(255,255,255,.7) 50%,rgba(255,255,255,.2) 70%,rgba(255,255,255,0) 100%);transform:translateX(-'+bw+'px) skewX(-18deg)"></i>';
        b.appendChild(sw); PH=outAt+640;
        an(sw.firstChild,[{transform:'translateX(-'+(bw*1.4)+'px) skewX(-18deg)'},{transform:'translateX('+(r.width+bw*.4)+'px) skewX(-18deg)'}],{duration:1050,delay:40,easing:'cubic-bezier(.45,.05,.3,1)'});
        an(b,[{transform:'none',boxShadow:sh0},{transform:'translateY(-2px) scale(1.012)',boxShadow:'0 2px 4px rgba(0,0,0,.05),0 26px 46px -20px rgba(224,125,10,.62)',offset:.42},{transform:'none',boxShadow:sh0}],{duration:1100,easing:'cubic-bezier(.3,.6,.3,1)',fill:'none'});
        setTimeout(function(){ try{ sw.remove(); b.style.position=pos0; b.style.isolation=iso0; }catch(e){} },STILL?99999:1400); }
      W.__r4uIntroDone=1; try{ W.dispatchEvent(new Event('r4u-intro-done')); }catch(e){} }
    o.addEventListener('pointerdown',function(e){ e.preventDefault(); out(); });
    D.addEventListener('keydown',function k(){ D.removeEventListener('keydown',k); out(); });
    W.__r4uIntroOut=out; W.__r4uIntroAnims=A;
    if(!STILL) W.__r4uIntroTimer=setTimeout(out,outAt);
    /* preview: step the whole intro to time t (ms) */
    W.__r4iSeek=function(t){ if(t>=outAt) out(); if(t>=outAt+640&&!W.__r4uIntroDone) finish();
      A.forEach(function(x){ try{ x.a.pause(); x.a.currentTime=Math.max(0,t-x.t0); }catch(e){} });
 };
  }
  /* start as soon as <body> exists — not at the end of the (large) page — so it plays while the rest loads.
     The cover stays until then: no timer lifts it early (the stage itself can always be skipped with a tap). */
  (function soon(){ if(built||waiting) return; if(D.body) build(); else setTimeout(soon,16); })();
  D.addEventListener('DOMContentLoaded',build);
  /* back/forward: the browser shows its saved copy of the page without loading it — play it again */
  W.addEventListener('pageshow',function(e){
    if(!e.persisted||pv||!want()) return;
    try{ if(W.__r4uIntroOut&&D.getElementById('r4i')) return; }catch(x){}
    A=[]; PH=0; built=false; W.__r4uIntroDone=0; W.__r4uIntroSkipped=0; H.classList.add('r4i-on'); build();
  });
  }
})();
