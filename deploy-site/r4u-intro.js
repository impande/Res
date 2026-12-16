/* r4u-intro.js — a short logo intro on the home page, once per browser session.
   ~1.2s, never blocks: the page loads underneath, a tap skips it, and it never shows to people who
   prefer reduced motion, who land deep in the site, or who are being taken straight to their resume. */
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
      if(location.hash||/[?&](?!utm_|gclid|fbclid)[^=&]+=/.test(location.search)) return false;
      if(W.matchMedia&&matchMedia('(prefers-reduced-motion: reduce)').matches) return false;
      if(W._r4uQuickReload) return false;                                  /* opening their resume */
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
  /* paint the cream cover before anything else, then build the stage as soon as <body> exists */
  H.classList.add('r4i-on');
  var css=D.createElement('style'); css.id='r4uIntroCss';
  css.textContent='html.r4i-on::after{content:"";position:fixed;inset:0;z-index:2147483000;background:#fffaf2}'
   +'#r4i{position:fixed;inset:0;z-index:2147483001;display:grid;place-items:center;background:radial-gradient(60vmax 60vmax at 50% 42%,#fff3e0 0,#fffaf2 55%,#fdf6ea 100%);cursor:pointer;-webkit-tap-highlight-color:transparent;overflow:hidden}'
   +'#r4i .st{display:flex;flex-direction:column;align-items:center;gap:18px}'
   +'#r4i .mk{position:relative;width:min(34vmin,168px);height:min(34vmin,168px)}#r4i .mk svg{position:absolute;inset:0;width:100%;height:100%;overflow:visible}'
   +'#r4i .ring{position:absolute;inset:-10%;border-radius:30%;border:3px solid rgba(249,115,22,.55);opacity:0}'
   +'#r4i .glow{position:absolute;inset:-35%;border-radius:50%;background:radial-gradient(closest-side,rgba(251,146,60,.42),rgba(251,146,60,0));opacity:0}'
   +'#r4i .wm{font:800 clamp(28px,7.2vmin,46px)/1 Inter,system-ui,-apple-system,"Segoe UI",sans-serif;letter-spacing:-.03em;color:#1c1917;display:flex;white-space:pre}'
   +'#r4i .wm span{display:inline-block;opacity:0}#r4i .wm .o{color:#ea580c}'
   +'#r4i .tg{font:600 clamp(13px,3.4vmin,17px)/1.3 Inter,system-ui,sans-serif;color:#8a7f74;letter-spacing:.02em;opacity:0}'
   +'#r4i .sk{position:absolute;bottom:calc(22px + env(safe-area-inset-bottom,0px));left:0;right:0;text-align:center;font:600 12px/1 Inter,system-ui,sans-serif;color:#b5a89a;letter-spacing:.08em;text-transform:uppercase;opacity:0}';
  (D.head||H).appendChild(css);
  var R="M79.69034090909088 365.0909090909091V146.90909090909093H173.86647727272725Q198.15624999999997 146.90909090909093 216.3735795454545 155.7514204545455Q234.59090909090907 164.59375000000003 244.7116477272727 181.21306818181822Q254.83238636363635 197.8323863636364 254.83238636363635 221.05681818181822Q254.83238636363635 244.49431818181822 244.44531249999997 260.58096590909093Q234.0582386363636 276.6676136363637 215.36150568181813 284.8707386363637Q196.6647727272727 293.0738636363637 171.73579545454544 293.0738636363637H115.48579545454542V247.05113636363637H159.80397727272725Q170.24431818181816 247.05113636363637 177.64843749999997 244.44105113636365Q185.05255681818178 241.83096590909093 189.0475852272727 236.07812500000003Q193.04261363636363 230.32528409090912 193.04261363636363 221.05681818181822Q193.04261363636363 211.68181818181822 189.0475852272727 205.76917613636368Q185.05255681818178 199.85653409090912 177.64843749999997 197.03338068181822Q170.24431818181816 194.2102272727273 159.80397727272725 194.2102272727273H138.92329545454544V365.0909090909091ZM207.53124999999997 264.9488636363637 262.0767045454545 365.0909090909091H197.7301136363636L144.46306818181816 264.9488636363637Z", U="M276.0767045454545 351.00000000000006V331.97727272727275L312.3607954545454 274.90909090909093H329.622159090909V300.2727272727273H319.7585227272727L300.2073863636363 331.2727272727273V331.97727272727275H353.7528409090909V351.00000000000006ZM319.934659090909 365.0909090909091V345.1875L320.46306818181813 336.90909090909093V274.90909090909093H343.3607954545454V365.0909090909091ZM405.52284090909086 335.5V297.4545454545455H429.82965909090905V365.0909090909091H406.7557954545454V352.23295454545456H406.05125Q403.8495454545454 358.70596590909093 398.3452840909091 362.33877840909093Q392.84102272727273 365.97159090909093 385.26715909090905 365.97159090909093Q378.1776704545454 365.97159090909093 372.8715625 362.71306818181824Q367.56545454545454 359.4545454545455 364.6371875 353.7301136363637Q361.7089204545454 348.00568181818187 361.66488636363636 340.60795454545456V297.4545454545455H385.97170454545454V335.5Q386.0157386363636 340.5198863636364 388.54769886363636 343.38210227272725Q391.07965909090905 346.2443181818182 395.65920454545454 346.2443181818182Q398.6975568181818 346.2443181818182 400.92127840909086 344.9453125Q403.145 343.64630681818187 404.3559375 341.2464488636364Q405.566875 338.84659090909093 405.52284090909086 335.5Z";
  function build(){
    var o=D.createElement('div'); o.id='r4i'; o.setAttribute('role','presentation'); o.setAttribute('aria-hidden','true');
    var word='Resume For You', wm=word.split('').map(function(c,i){ return '<span'+(i>=10?' class="o"':'')+'>'+(c===' '?'&nbsp;':c)+'</span>'; }).join('');
    o.innerHTML='<div class="st"><div class="mk"><div class="glow"></div><div class="ring"></div>'
      +'<svg viewBox="0 0 512 512" aria-hidden="true"><defs><linearGradient id="r4ig" x1=".1" y1="0" x2=".9" y2="1"><stop offset="0" stop-color="#fcc23a"/><stop offset=".48" stop-color="#f7931a"/><stop offset="1" stop-color="#d9520b"/></linearGradient>'
      +'<radialGradient id="r4ih" cx=".28" cy=".18" r=".75"><stop offset="0" stop-color="#fff" stop-opacity=".26"/><stop offset=".6" stop-color="#fff" stop-opacity="0"/></radialGradient>'
      +'<linearGradient id="r4is" x1="0" x2="1"><stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset=".5" stop-color="#fff" stop-opacity=".55"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>'
      +'<clipPath id="r4ic"><rect width="512" height="512" rx="118"/></clipPath></defs>'
      +'<g class="tile"><rect width="512" height="512" rx="118" fill="url(#r4ig)"/><rect width="512" height="512" rx="118" fill="url(#r4ih)"/>'
      +'<path class="pr" d="'+R+'" fill="#fff" fill-opacity="0" stroke="#fff" stroke-width="10" stroke-linejoin="round"/>'
      +'<path class="pu" d="'+U+'" fill="#fff"/>'
      +'<g clip-path="url(#r4ic)"><g transform="rotate(18 256 256)"><rect class="shine" x="-320" y="-120" width="200" height="760" fill="url(#r4is)"/></g></g></g></svg></div>'
      +'<div class="wm">'+wm+'</div><div class="tg">Free AI resume builder</div></div><div class="sk">'+((W.matchMedia&&matchMedia('(pointer:fine)').matches)?'Click or press any key to skip':'Tap to skip')+'</div>';
    D.body.appendChild(o); H.classList.remove('r4i-on');
    run(o);
  }
  var A=[], PH=0, STILL=/[?&]r4still=1(&|$)/.test(location.search);
  function an(el,kf,op){ if(!el||!el.animate) return null; var a=el.animate(kf,Object.assign({fill:'both',easing:'cubic-bezier(.2,.8,.2,1)'},op)); if(STILL) a.pause(); A.push({a:a,t0:PH}); return a; }
  function run(o){
    var q=function(s){ return o.querySelector(s); }, mk=q('.mk'), tile=q('.tile'), pr=q('.pr'), pu=q('.pu');
    var len=0; try{ len=pr.getTotalLength(); }catch(e){ len=1400; } pr.style.strokeDasharray=len; pr.style.strokeDashoffset=len;
    an(q('.glow'),[{opacity:0,transform:'scale(.6)'},{opacity:1,transform:'scale(1)'},{opacity:.55,transform:'scale(1.05)'}],{duration:900,delay:40});
    an(mk,[{transform:'scale(.55) rotate(-10deg)',opacity:0},{transform:'scale(1.08) rotate(2deg)',opacity:1,offset:.65},{transform:'scale(1) rotate(0)',opacity:1}],{duration:520,delay:40,easing:'cubic-bezier(.34,1.56,.64,1)'});
    an(q('.ring'),[{opacity:.9,transform:'scale(.9)'},{opacity:0,transform:'scale(1.45)'}],{duration:700,delay:330,easing:'ease-out'});
    an(pr,[{strokeDashoffset:len,fillOpacity:0},{strokeDashoffset:0,fillOpacity:0,offset:.7},{strokeDashoffset:0,fillOpacity:1}],{duration:520,delay:280,easing:'ease-in-out'});
    an(pu,[{transform:'translateY(60px)',opacity:0},{transform:'translateY(0)',opacity:1}],{duration:380,delay:560});
    an(q('.shine'),[{transform:'translateX(0)'},{transform:'translateX(1000px)'}],{duration:620,delay:700,easing:'ease-in-out'});
    [].forEach.call(o.querySelectorAll('.wm span'),function(s,i){ an(s,[{opacity:0,transform:'translateY(14px)'},{opacity:1,transform:'translateY(0)'}],{duration:320,delay:640+i*22}); });
    an(q('.tg'),[{opacity:0,transform:'translateY(8px)'},{opacity:1,transform:'none'}],{duration:320,delay:900});
    an(q('.sk'),[{opacity:0},{opacity:1}],{duration:300,delay:500});
    var done=false, outAt=1180;
    function out(){
      if(done) return; done=true;
      var tgt=null; try{ var c=[].slice.call(D.querySelectorAll('.mhdr-logo img, .logo-icon img, img.r4u-mk')).filter(function(e){ var r=e.getBoundingClientRect(); return r.width>8&&r.top>-2&&r.top<innerHeight; })[0]; if(c) tgt=c.getBoundingClientRect(); }catch(e){}
      var m=mk.getBoundingClientRect(), fly=tgt?[{transform:'none'},{transform:'translate('+((tgt.left+tgt.width/2)-(m.left+m.width/2))+'px,'+((tgt.top+tgt.height/2)-(m.top+m.height/2))+'px) scale('+(tgt.width/m.width)+')'}]:[{transform:'none',opacity:1},{transform:'scale(.6)',opacity:0}];
      PH=outAt;
      an(mk,fly,{duration:520,easing:'cubic-bezier(.6,0,.2,1)'});
      an(q('.glow'),[{opacity:.55},{opacity:0}],{duration:300});
      an(q('.wm'),[{opacity:1,transform:'none'},{opacity:0,transform:'translateY(-10px)'}],{duration:260});
      an(q('.tg'),[{opacity:1},{opacity:0}],{duration:200}); an(q('.sk'),[{opacity:1},{opacity:0}],{duration:150});
      var bgf=an(o,[{backgroundColor:'rgba(255,250,242,1)'},{backgroundColor:'rgba(255,250,242,0)'}],{duration:420,delay:180,easing:'ease-in'});
      o.style.background='transparent';
      an(mk,[{opacity:1},{opacity:0}],{duration:120,delay:500});
      if(!STILL) setTimeout(finish,640);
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
  if(D.body) build(); else D.addEventListener('DOMContentLoaded',build);
  setTimeout(function(){ H.classList.remove('r4i-on'); },3000);   /* never leave the cover up */
  }
})();
