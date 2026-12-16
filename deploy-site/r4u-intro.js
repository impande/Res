/* r4u-intro.js — the home page intro, once per browser session (~4.5s, skippable).
   A short line of story is typed onto a sheet the way a person types (an uneven rhythm, one slip
   corrected), signed with the logo, and the logo then flies into the header.
   Never blocks: the page loads underneath; a tap or any key skips it; the home page decides during
   parse whether to show it at all (reduced motion, deep links and a signed-in return never see it). */
(function(){
  'use strict';
  var D=document, W=window, H;
  if(W.__r4uIntro) return; W.__r4uIntro=1;
  (function wait(){ if(D.documentElement){ H=D.documentElement; init(); } else setTimeout(wait,0); })();
  function init(){
  function want(){
    try{
      if(/[?&]r4intro=1(&|$)/.test(location.search)) return true;
      if(!/^\/(index\.html)?$/.test(location.pathname)) return false;
      if(location.hash||/[?&](?!utm_|gclid|fbclid)[^=&]+=/.test(location.search)) return false;
      if(W.matchMedia&&matchMedia('(prefers-reduced-motion: reduce)').matches) return false;
      if(W._r4uQuickReload) return false;
      if(sessionStorage.getItem('r4uIntroSeen')) return false;
      sessionStorage.setItem('r4uIntroSeen','1'); return true;
    }catch(e){ return false; }
  }
  /* the home page decides during parse (W.__r4uIntroGo) and paints the cover; this file just plays it.
     If it arrived too late (the cover was already lifted), the page is in use: don't start. */
  var go=W.__r4uIntroGo, pv=/[?&]r4intro=1(&|$)/.test(location.search);
  if(go===false) return;
  if(go===true){ if(!pv&&!H.classList.contains('r4i-on')) return; } else if(!want()) return;
  W.__r4uIntroStarted=1;
  H.classList.add('r4i-on');
  var SERIF='"Iowan Old Style","Charter","Palatino Linotype",Palatino,"Book Antiqua",Georgia,"Noto Serif","Times New Roman",serif',
      SANS='Inter,system-ui,-apple-system,"Segoe UI",Roboto,sans-serif';
  var css=D.createElement('style'); css.id='r4uIntroCss';
  css.textContent='html.r4i-on::after{content:"";position:fixed;inset:0;z-index:2147483000;background:#fffaf2}'
   +'#r4i{position:fixed;inset:0;z-index:2147483001;display:grid;place-items:center;background:#f6f1e9;background:radial-gradient(90vmax 70vmax at 50% 40%,#fbf7f1 0,#f4eee5 70%,#efe8dd 100%);cursor:pointer;-webkit-tap-highlight-color:transparent;overflow:hidden}'
   +'#r4i .sh{position:relative;box-sizing:border-box;width:max-content;max-width:calc(100vw - 32px);padding:clamp(22px,min(5.4vw,5.6vh),52px) clamp(22px,min(5.6vw,6.4vh),64px) clamp(18px,min(4.4vw,4vh),38px);background:#fffdf9;border-radius:6px;'
   +  'box-shadow:0 1px 0 rgba(255,255,255,.9) inset,0 0 0 1px rgba(60,40,20,.06),0 2px 4px rgba(60,40,20,.05),0 18px 40px -12px rgba(60,40,20,.22);opacity:0}'
   +'#r4i .ey{display:flex;align-items:center;gap:10px;font:600 clamp(10.5px,1.3vh,12.5px)/1 '+SANS+';letter-spacing:.16em;text-transform:uppercase;color:#a0948a;margin-bottom:clamp(14px,3.4vw,22px)}#r4i .ey i{flex:1;height:1px;background:#ece5db;min-width:24px}'
   +'#r4i .tx{position:relative;font-family:'+SERIF+';color:#1c1917;font-kerning:normal;-webkit-font-smoothing:antialiased}'
   +'#r4i .l{position:relative;display:block;white-space:pre}#r4i .l1{font-size:clamp(20px,min(5.5vw,4.6vh),42px);line-height:1.32;color:#4d453e}'
   +'#r4i .l2{font-size:clamp(26px,min(7.3vw,6vh),58px);line-height:1.22;font-weight:700;letter-spacing:-.014em;margin-top:.06em}#r4i .l2 .o{color:#c2410c}'
   +'#r4i .ch{opacity:0}#r4i .ty{position:absolute;top:0;opacity:0}'
   +'#r4i .ul{position:absolute;height:.3em;overflow:visible;pointer-events:none}#r4i .ul path{fill:none;stroke:#ea580c;stroke-width:3.2;stroke-linecap:round;stroke-dasharray:1;stroke-dashoffset:1;vector-effect:non-scaling-stroke}'
   +'#r4i .cr{position:absolute;left:0;top:0;width:2px;transform-origin:0 0;pointer-events:none}#r4i .cr i{display:block;width:100%;height:100%;background:#1c1917;border-radius:1px}'
   +'#r4i .ft{display:flex;align-items:center;gap:10px;margin-top:clamp(18px,4.6vw,30px);padding-top:clamp(12px,3vw,16px);border-top:1px solid #ece5db;opacity:0}'
   +'#r4i .mk{position:relative;width:clamp(30px,4vh,40px);height:clamp(30px,4vh,40px);flex:none}#r4i .mk svg{position:absolute;inset:0;width:100%;height:100%;overflow:visible}'
   +'#r4i .sn{font:700 clamp(14px,1.9vh,18px)/1.15 '+SANS+';letter-spacing:-.01em;color:#1c1917}#r4i .sn b{color:#ea580c;font-weight:700}'
   +'#r4i .sd{margin-left:auto;padding-left:14px;font:500 clamp(11.5px,1.5vh,14px)/1.2 '+SANS+';color:#a0948a;white-space:nowrap}'
   +'#r4i .sk{position:absolute;bottom:calc(20px + env(safe-area-inset-bottom,0px));left:0;right:0;text-align:center;font:500 11px/1 '+SANS+';color:#ab9f94;letter-spacing:.06em;opacity:0}';
  (D.head||H).appendChild(css);
  var R="M79.69034090909088 365.0909090909091V146.90909090909093H173.86647727272725Q198.15624999999997 146.90909090909093 216.3735795454545 155.7514204545455Q234.59090909090907 164.59375000000003 244.7116477272727 181.21306818181822Q254.83238636363635 197.8323863636364 254.83238636363635 221.05681818181822Q254.83238636363635 244.49431818181822 244.44531249999997 260.58096590909093Q234.0582386363636 276.6676136363637 215.36150568181813 284.8707386363637Q196.6647727272727 293.0738636363637 171.73579545454544 293.0738636363637H115.48579545454542V247.05113636363637H159.80397727272725Q170.24431818181816 247.05113636363637 177.64843749999997 244.44105113636365Q185.05255681818178 241.83096590909093 189.0475852272727 236.07812500000003Q193.04261363636363 230.32528409090912 193.04261363636363 221.05681818181822Q193.04261363636363 211.68181818181822 189.0475852272727 205.76917613636368Q185.05255681818178 199.85653409090912 177.64843749999997 197.03338068181822Q170.24431818181816 194.2102272727273 159.80397727272725 194.2102272727273H138.92329545454544V365.0909090909091ZM207.53124999999997 264.9488636363637 262.0767045454545 365.0909090909091H197.7301136363636L144.46306818181816 264.9488636363637Z", U="M276.0767045454545 351.00000000000006V331.97727272727275L312.3607954545454 274.90909090909093H329.622159090909V300.2727272727273H319.7585227272727L300.2073863636363 331.2727272727273V331.97727272727275H353.7528409090909V351.00000000000006ZM319.934659090909 365.0909090909091V345.1875L320.46306818181813 336.90909090909093V274.90909090909093H343.3607954545454V365.0909090909091ZM405.52284090909086 335.5V297.4545454545455H429.82965909090905V365.0909090909091H406.7557954545454V352.23295454545456H406.05125Q403.8495454545454 358.70596590909093 398.3452840909091 362.33877840909093Q392.84102272727273 365.97159090909093 385.26715909090905 365.97159090909093Q378.1776704545454 365.97159090909093 372.8715625 362.71306818181824Q367.56545454545454 359.4545454545455 364.6371875 353.7301136363637Q361.7089204545454 348.00568181818187 361.66488636363636 340.60795454545456V297.4545454545455H385.97170454545454V335.5Q386.0157386363636 340.5198863636364 388.54769886363636 343.38210227272725Q391.07965909090905 346.2443181818182 395.65920454545454 346.2443181818182Q398.6975568181818 346.2443181818182 400.92127840909086 344.9453125Q403.145 343.64630681818187 404.3559375 341.2464488636364Q405.566875 338.84659090909093 405.52284090909086 335.5Z";
  /* what is typed; one slip ("stroy") is made and corrected, as people do */
  var L1='Every career has a story.', L2='Let’s write yours.', SLIP=L1.indexOf('story')+2, SLIPT='ro';
  function chars(t,o){ return t.split('').map(function(c,i){ return '<span class="ch'+(o!=null&&i>=o?' o':'')+'">'+c+'</span>'; }).join(''); }
  function build(){
    var o=D.createElement('div'); o.id='r4i'; o.setAttribute('role','presentation'); o.setAttribute('aria-hidden','true');
    var fine=W.matchMedia&&matchMedia('(pointer:fine)').matches;
    o.innerHTML='<div class="sh"><div class="ey">Your story<i></i></div>'
      +'<div class="tx"><span class="l l1">'+chars(L1)+SLIPT.split('').map(function(c){ return '<span class="ty">'+c+'</span>'; }).join('')+'</span>'
      +'<span class="l l2">'+chars(L2,L2.indexOf('yours'))+'</span>'
      +'<svg class="ul" viewBox="0 0 200 12" preserveAspectRatio="none" aria-hidden="true"><path pathLength="1" d="M2 7.5C40 4.6 86 8.8 128 6.2S182 5.2 198 6.6"/></svg>'
      +'<div class="cr"><i></i></div></div>'
      +'<div class="ft"><div class="mk"><svg viewBox="0 0 512 512" aria-hidden="true"><defs><linearGradient id="r4ig" x1=".1" y1="0" x2=".9" y2="1"><stop offset="0" stop-color="#fcc23a"/><stop offset=".48" stop-color="#f7931a"/><stop offset="1" stop-color="#d9520b"/></linearGradient></defs>'
      +'<rect width="512" height="512" rx="118" fill="url(#r4ig)"/><path d="'+R+'" fill="#fff"/><path d="'+U+'" fill="#fff"/></svg></div>'
      +'<div class="sn">Resume For <b>You</b></div><div class="sd">Free AI resume builder</div></div></div>'
      +'<div class="sk">'+(fine?'Click or press any key to skip':'Tap to skip')+'</div>';
    D.body.appendChild(o); H.classList.remove('r4i-on');
    run(o);
  }
  var outAt=4000, A=[], PH=0, STILL=/[?&]r4still=1(&|$)/.test(location.search);
  function an(el,kf,op){ if(!el||!el.animate) return null; var a=el.animate(kf,Object.assign({fill:'both',easing:'cubic-bezier(.2,.8,.2,1)'},op)); if(STILL) a.pause(); A.push({a:a,t0:PH}); return a; }
  function run(o){
    var q=function(s){ return o.querySelector(s); }, sh=q('.sh'), tx=q('.tx'), mk=q('.mk'), cr=q('.cr');
    var l1=[].slice.call(o.querySelectorAll('.l1 .ch')), l2=[].slice.call(o.querySelectorAll('.l2 .ch')), ty=[].slice.call(o.querySelectorAll('.l1 .ty'));
    var P=tx.getBoundingClientRect(), box=function(e){ var r=e.getBoundingClientRect(); return {l:r.left-P.left,r:r.right-P.left,t:r.top-P.top,h:r.height}; };
    /* the slip sits exactly where the right letters will go */
    ty.forEach(function(s,i){ s.style.left=(box(l1[SLIP]).l)+'px'; if(i) s.style.left=(box(ty[0]).r)+'px'; });
    var h2=box(l2[0]).h; cr.style.height=h2+'px';
    var stops=[], t=0, seed=7;
    function rnd(){ seed=(seed*9301+49297)%233280; return seed/233280; }
    function at(x,y,s){ stops.push({t:t,x:x,y:y+s*h2*.12,s:s*.8}); }   /* the caret spans the letters, not the whole line box */
    function key(sp,tt){ an(sp,[{opacity:0},{opacity:1}],{duration:40,delay:tt,easing:'linear'}); }
    function gap(c,next){ /* a typist: quick inside a word, a beat between words, longer after punctuation */
      var g=24+rnd()*22; if(c===' ') g+=28+rnd()*24; if(/[.,]/.test(c)) g+=120; if(next===' ') g*=.85; return g; }
    function line(list,y,sy,start,slip){
      t=start; var b0=box(list[0]); at(b0.l,y,sy);
      for(var i=0;i<list.length;i++){
        if(slip&&i===SLIP){                 /* type the slip, notice, rub it out, carry on */
          ty.forEach(function(s){ key(s,t); at(box(s).r,y,sy); t+=38+rnd()*12; });
          t+=170;
          for(var k=ty.length-1;k>=0;k--){ an(ty[k],[{opacity:1},{opacity:0}],{duration:20,delay:t,easing:'linear',fill:'forwards'}); at(k?box(ty[k-1]).r:box(list[i-1]).r,y,sy); t+=58; }
          t+=40;
        }
        key(list[i],t); at(box(list[i]).r,y,sy); t+=gap(list[i].textContent,list[i+1]&&list[i+1].textContent);
      }
      return t;
    }
    var b1=box(l1[0]), b2=box(l2[0]);
    var e1=line(l1,b1.t,b1.h/h2,400,true), e2=line(l2,b2.t,1,e1+160,false);
    /* the caret: it moves with each key and blinks only while the writer pauses */
    var T=e2+500, kf=[]; stops.forEach(function(p){ kf.push({offset:Math.min(1,p.t/T),transform:'translate('+p.x+'px,'+p.y+'px) scaleY('+p.s+')',easing:'step-end'}); });
    kf.unshift({offset:0,transform:kf[0].transform,easing:'step-end'}); kf.push({offset:1,transform:kf[kf.length-1].transform});
    an(cr,kf,{duration:T,easing:'linear'});
    an(cr,[{opacity:0},{opacity:1,offset:.001},{opacity:1}],{duration:e2+260,delay:300,easing:'linear'});
    an(cr.firstChild,[{opacity:1},{opacity:1,offset:.55},{opacity:0,offset:.56},{opacity:0}],{duration:1000,iterations:Infinity,easing:'linear'});
    /* a pen line under "yours" */
    var ys=l2.slice(L2.indexOf('yours'),L2.indexOf('yours')+5), a0=box(ys[0]), a1=box(ys[4]), ul=q('.ul');
    ul.style.left=(a0.l-1)+'px'; ul.style.top=(a0.t+a0.h*.9)+'px'; ul.style.width=(a1.r-a0.l+4)+'px';
    an(ul.firstChild,[{strokeDashoffset:1},{strokeDashoffset:0}],{duration:420,delay:e2+20,easing:'cubic-bezier(.5,0,.25,1)'});
    /* signed */
    an(q('.ft'),[{opacity:0,transform:'translateY(6px)'},{opacity:1,transform:'none'}],{duration:380,delay:e2+200});
    an(mk,[{transform:'scale(.6)'},{transform:'scale(1.06)',offset:.6},{transform:'none'}],{duration:440,delay:e2+200,easing:'cubic-bezier(.34,1.4,.64,1)'});
    /* the sheet slides in (started last: every position above is measured with it at rest) */
    an(sh,[{opacity:0,transform:'translateY(14px) scale(.985)'},{opacity:1,transform:'none'}],{duration:420,delay:60});
    an(q('.ey'),[{opacity:0},{opacity:1}],{duration:300,delay:260});
    an(q('.sk'),[{opacity:0},{opacity:1}],{duration:300,delay:900});
    outAt=Math.round(e2+950);
    var done=false;
    function out(){
      if(done) return; done=true;
      var tgt=null; try{ var c=[].slice.call(D.querySelectorAll('.mhdr-logo img, .logo-icon img, img.r4u-mk')).filter(function(e){ var r=e.getBoundingClientRect(); return r.width>8&&r.top>-2&&r.top<innerHeight; })[0]; if(c) tgt=c.getBoundingClientRect(); }catch(e){}
      var m=mk.getBoundingClientRect(), fly=tgt?[{transform:'none'},{transform:'translate('+((tgt.left+tgt.width/2)-(m.left+m.width/2))+'px,'+((tgt.top+tgt.height/2)-(m.top+m.height/2))+'px) scale('+(tgt.width/m.width)+')'}]:[{transform:'none',opacity:1},{transform:'scale(.6)',opacity:0}];
      PH=outAt;
      /* the logo leaves the sheet for the header; the sheet settles away */
      var mc=mk.cloneNode(true), mr=m; mc.style.cssText='position:fixed;left:'+mr.left+'px;top:'+mr.top+'px;width:'+mr.width+'px;height:'+mr.height+'px;margin:0;z-index:2';
      o.appendChild(mc); mk.style.visibility='hidden';
      an(mc,fly,{duration:620,easing:'cubic-bezier(.65,0,.25,1)'});
      an(sh,[{opacity:1,transform:'none'},{opacity:0,transform:'translateY(-10px) scale(.97)'}],{duration:380,easing:'cubic-bezier(.4,0,.6,1)'});
      an(q('.sk'),[{opacity:1},{opacity:0}],{duration:150});
      an(o,[{backgroundColor:'rgba(246,241,233,1)'},{backgroundColor:'rgba(246,241,233,0)'}],{duration:460,delay:160,easing:'ease-in'});
      o.style.background='transparent';
      an(mc,[{opacity:1},{opacity:0}],{duration:140,delay:600});
      if(!STILL) setTimeout(finish,760);
    }
    function finish(){ try{ o.remove(); }catch(e){}
      /* the main button: a single soft light passes across it while it lifts a touch, then settles */
      var b=D.querySelector('.r4u-cta-primary'), r=b&&b.getBoundingClientRect();
      if(r&&r.width&&r.top<innerHeight&&r.bottom>0){
        var cs=getComputedStyle(b), sh0=cs.boxShadow&&cs.boxShadow!=='none'?cs.boxShadow:'0 0 0 rgba(0,0,0,0)', pos0=b.style.position, iso0=b.style.isolation;
        if(cs.position==='static') b.style.position='relative';
        b.style.isolation='isolate';   /* the light runs over the button's surface, beneath its text */
        var sw=D.createElement('span'), bw=Math.max(60,r.width*.32);
        sw.setAttribute('aria-hidden','true');
        sw.style.cssText='position:absolute;inset:0;border-radius:inherit;overflow:hidden;pointer-events:none;z-index:-1';
        sw.innerHTML='<i style="position:absolute;top:-30%;bottom:-30%;left:0;width:'+bw+'px;background:linear-gradient(100deg,rgba(255,255,255,0) 0,rgba(255,255,255,.2) 30%,rgba(255,255,255,.7) 50%,rgba(255,255,255,.2) 70%,rgba(255,255,255,0) 100%);transform:translateX(-'+bw+'px) skewX(-18deg)"></i>';
        b.appendChild(sw); PH=outAt+760;
        an(sw.firstChild,[{transform:'translateX(-'+(bw*1.4)+'px) skewX(-18deg)'},{transform:'translateX('+(r.width+bw*.4)+'px) skewX(-18deg)'}],{duration:1050,delay:80,easing:'cubic-bezier(.45,.05,.3,1)'});
        an(b,[{transform:'none',boxShadow:sh0},{transform:'translateY(-2px) scale(1.012)',boxShadow:'0 2px 4px rgba(0,0,0,.05),0 26px 46px -20px rgba(224,125,10,.62)',offset:.42},{transform:'none',boxShadow:sh0}],{duration:1100,easing:'cubic-bezier(.3,.6,.3,1)',fill:'none'});
        setTimeout(function(){ try{ sw.remove(); b.style.position=pos0; b.style.isolation=iso0; }catch(e){} },STILL?99999:1400); }
      W.__r4uIntroDone=1; try{ W.dispatchEvent(new Event('r4u-intro-done')); }catch(e){} }
    o.addEventListener('pointerdown',function(e){ e.preventDefault(); out(); });
    D.addEventListener('keydown',function k(){ D.removeEventListener('keydown',k); out(); });
    W.__r4uIntroOut=out; W.__r4uIntroAnims=A;
    if(!STILL) W.__r4uIntroTimer=setTimeout(out,outAt);
    /* preview: step the whole intro to time t (ms) */
    W.__r4iSeek=function(t){ if(t>=outAt) out(); if(t>=outAt+760&&!W.__r4uIntroDone) finish();
      A.forEach(function(x){ try{ x.a.pause(); x.a.currentTime=Math.max(0,t-x.t0); }catch(e){} }); };
  }
  if(D.body) build(); else D.addEventListener('DOMContentLoaded',build);
  setTimeout(function(){ H.classList.remove('r4i-on'); },3000);   /* the cover only; the stage itself can always be skipped */
  }
})();
