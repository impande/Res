/* r4u-steps.js — the form in 4 steps instead of 8.
   About you → Experience → Details → Generate.
   "Details" holds the old steps 3–7 (Awards, Key Achievements, Education, Skills, Extras) and
   shows them ONE SECTION AT A TIME, with tabs on top and Back / Next below, in the order that
   suits the person's job (a teacher sees Education first, a developer sees Skills first).
   Every section stays fully editable — whatever was filled in elsewhere is here too.
   The 8 internal steps are untouched, so everything that uses goToStep(n) keeps working. */
(function(){
  'use strict';
  if(window.__r4uSteps) return; window.__r4uSteps=1;
  function $(id){ return document.getElementById(id); }
  function esc(s){ return String(s==null?'':s).replace(/[&<>"]/g,function(c){ return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]; }); }
  function track(l){ try{ if(window.r4t) window.r4t('c','Details: '+l); }catch(e){} }

  /* internal step → card */
  var CARD={3:'awards',4:'ka',5:'edu',6:'skills',7:'extras'};
  var STEP={awards:3,ka:4,edu:5,skills:6,extras:7};
  var META={
    edu:{ico:'🎓',t:'Education',list:'#educationEntries .entry-card',unit:['entry','entries']},
    skills:{ico:'💡',t:'Skills',list:'#skillTags > *',unit:['skill','skills']},
    extras:{ico:'➕',t:'Extra sections',list:'#customSectionEntries .entry-card',unit:['section','sections']},
    awards:{ico:'🏆',t:'Awards & certifications',list:'#awardEntries .entry-card',unit:['entry','entries']},
    ka:{ico:'⭐',t:'Key achievements',list:'#keyAchievEntries .entry-card',unit:['achievement','achievements']}
  };
  var FICO={teach:'📚',health:'🩺',tech:'🛠️',data:'📊',product:'🧭',design:'🎨',sales:'🗣️',finance:'📑',hr:'🤝',ops:'🚚',legal:'⚖️',core:'⚙️',govt:'🏛️',service:'🌐'};
  function group(n){ return n<=2?n:(n<=7?3:4); }
  function curStep(){ var a=document.querySelector('.step-content.active'); var m=a&&/^step(\d)$/.exec(a.id); return m?+m[1]:0; }
  function prof(){ try{ return window.R4U_ROLE?window.R4U_ROLE.current():null; }catch(e){ return null; } }
  function bp(){ var p=prof(); return p&&p.bp?p.bp:(window.R4U_ROLE?window.R4U_ROLE.blueprint('general',null,''):null); }

  function css(){
    var s=document.createElement('style'); s.id='r4sCss'; s.textContent=''
    +'#r4sDet{display:none}'
    +'body.r4s-g3 #r4sDet{display:block}'
    +'body.r4s-g3 #r4sDet .step-content{display:none!important}'
    +'body.r4s-g3 #r4sDet .step-content.r4s-on{display:block!important;animation:r4sIn .25s ease-out}'
    +'@keyframes r4sIn{from{opacity:0;transform:translateY(8px)}to{opacity:1;transform:none}}'
    +'#r4sDet .r4s-tabs{display:flex;gap:8px;overflow-x:auto;scrollbar-width:none;margin:0 0 14px;padding:2px 2px 4px}'
    +'#r4sDet .r4s-tabs::-webkit-scrollbar{display:none}'
    +'#r4sDet .r4s-tab{flex:0 0 auto;display:flex;align-items:center;gap:6px;font:inherit;font-size:.82rem;font-weight:650;padding:8px 13px;border-radius:99px;border:1.5px solid var(--border,#e5e5e0);background:var(--card-bg,#fff);color:var(--muted,#6b7280);cursor:pointer;white-space:nowrap}'
    +'#r4sDet .r4s-tab.done{color:#15803d;border-color:#bbf7d0;background:#f0fdf4}'
    +'#r4sDet .r4s-tab.on{color:#9a3412;border-color:#ea580c;background:#fff7ed;box-shadow:0 0 0 3px rgba(234,88,12,.12)}'
    +'#r4sDet .r4s-tab i{font-style:normal}'
    +'#r4sDet .r4s-count{font-size:.78rem;font-weight:700;color:var(--muted,#6b7280);margin:0 0 6px}'
    +'#r4sDet .r4s-card{padding:4px 20px 20px}'
    +'#r4sDet .r4s-hd{cursor:default;padding:16px 0 12px}'
    +'#r4sDet .r4s-ico{flex:0 0 46px;height:46px;font-size:1.35rem;border-radius:12px;background:#fff7ed}'
    +'#r4sDet .r4s-tx b{font-size:1.25rem}'
    +'#r4sDet .r4s-chev{display:none}'
    +'#r4sDet .r4s-nav{padding:14px 0 0;margin:6px 0 0}'
    +'@media(max-width:768px){#r4sDet .r4s-nav{margin-bottom:84px}}'
    +'#r4sDet .r4s-nav{display:flex;align-items:stretch;gap:10px}'
    +'#r4sDet .r4s-nav button{display:flex;flex-direction:column;justify-content:center;gap:1px;line-height:1.2;white-space:normal;text-align:center;min-width:0;padding:9px 14px;overflow-wrap:anywhere}'
    +'#r4sDet .r4s-nav button small{font-size:.7rem;font-weight:600;opacity:.75;letter-spacing:.02em}'
    +'#r4sDet .r4s-nav button span{font-size:.92rem;font-weight:750}'
    +'#r4sDet .r4s-nav .btn-secondary{flex:0 1 38%}'
    +'#r4sDet .r4s-nav .btn-primary{flex:1 1 62%;max-width:360px;margin-left:auto}'
    +'#r4sDet .step-content>.step-title,#r4sDet .step-content>.step-subtitle,#r4sDet .step-content>.nav-buttons{display:none!important}'
    +'#r4sDet .r4s-top h2{margin:0 0 4px}'
    +'#r4sDet .r4s-sub{color:var(--muted,#6b7280);font-size:.9rem;line-height:1.5;margin:0 0 16px}'
    +'#r4sDet .r4s-sub b{color:var(--text,#1a1a1a)}'
    +'.r4s-card{background:var(--card-bg,#fff);border:1px solid var(--border,#e5e5e0);border-radius:14px;margin:0 0 12px;padding:0 16px 16px;box-shadow:0 1px 2px rgba(0,0,0,.03)}'
    +'.r4s-card.r4s-shut{padding-bottom:0}'
    +'.r4s-card.r4s-shut>:not(.r4s-hd){display:none!important}'
    +'.r4s-card .entry-card{background:var(--surface,#f4f4ef)}'
    +'.r4s-hd{display:flex;align-items:center;gap:12px;width:100%;background:none;border:0;padding:14px 0;margin:0;font:inherit;text-align:left;cursor:pointer;color:var(--text,#1a1a1a)}'
    +'.r4s-hd:focus-visible{outline:2px solid var(--accent,#b45309);outline-offset:2px;border-radius:8px}'
    +'.r4s-ico{flex:0 0 38px;height:38px;border-radius:10px;background:var(--surface,#f4f4ef);display:flex;align-items:center;justify-content:center;font-size:1.15rem}'
    +'.r4s-tx{flex:1;min-width:0;display:flex;flex-direction:column;gap:2px}'
    +'.r4s-tx b{font-size:1rem;font-weight:750}'
    +'.r4s-meta{font-size:.78rem;color:var(--muted,#6b7280)}'
    +'.r4s-meta.ok{color:#15803d;font-weight:650}'
    +'.r4s-meta.rec{color:#b45309;font-weight:650}'
    +'.r4s-chev{flex:0 0 auto;width:28px;height:28px;border-radius:50%;display:flex;align-items:center;justify-content:center;color:var(--muted,#6b7280);transition:transform .2s}'
    +'.r4s-card:not(.r4s-shut) .r4s-chev{transform:rotate(180deg)}'
    +'.r4s-quick{display:flex;flex-wrap:wrap;gap:8px;margin:0 0 12px}'
    +'.r4s-quick button{font:inherit;font-size:.8rem;font-weight:650;padding:7px 12px;border-radius:99px;border:1px dashed var(--accent,#b45309);background:transparent;color:var(--accent,#b45309);cursor:pointer}'
    +'.r4s-quick button.rec{border-style:solid;background:rgba(245,158,11,.10)}'
    +'.r4s-quick small{flex-basis:100%;font-size:.76rem;color:var(--muted,#6b7280)}'
    +'.r4s-nav{display:flex;justify-content:space-between;gap:10px;margin:18px 0 8px}'
    /* phone header: 4 segments */
    +'#mobileHdr .mhdr-bar-track::after{background:repeating-linear-gradient(90deg,transparent 0,transparent calc(25% - 1.5px),var(--bg,#fff) calc(25% - 1.5px),var(--bg,#fff) 25%)!important}'
    +'#mobileHdr .mhdr-seg-hit{display:none!important}'
    +'#mobileHdr .r4s-hit{position:absolute;top:-9px;height:25px;width:25%;background:transparent;border:0;margin:0;padding:0;cursor:pointer;z-index:3;-webkit-tap-highlight-color:transparent}'
    +'.steps-list .step-item.r4s-hide{display:none!important}'
    +'@media (prefers-reduced-motion:reduce){.r4s-chev{transition:none}}';
    document.head.appendChild(s);
  }

  /* ── build the Details page once ── */
  var det=null, cardsEl=null, userToggled={};
  function build(){
    if(det) return true;
    var s3=$('step3'), s7=$('step7'); if(!s3||!s7||!s3.parentNode) return false;
    css();
    det=document.createElement('div'); det.id='r4sDet';
    det.innerHTML='<div class="r4s-top"><h2 class="step-title">Your details</h2><p class="r4s-sub" id="r4sSub"></p></div><div class="r4s-tabs" id="r4sTabs" role="tablist"></div><div class="r4s-count" id="r4sCount"></div><div id="r4sCards"></div>'
      +'<div class="r4s-nav nav-buttons"><button type="button" class="btn-secondary" id="r4sBack">← Back</button><button type="button" class="btn-primary" id="r4sNext">Next: Generate →</button></div>';
    s3.parentNode.insertBefore(det,s3);
    cardsEl=$('r4sCards');
    [3,4,5,6,7].forEach(function(n){
      var el=$('step'+n), k=CARD[n], m=META[k];
      el.classList.add('r4s-card'); el.setAttribute('data-r4s',k);
      var hd=document.createElement('div'); hd.className='r4s-hd';
      hd.innerHTML='<span class="r4s-ico" aria-hidden="true">'+m.ico+'</span><span class="r4s-tx"><b class="r4s-t">'+esc(m.t)+'</b><span class="r4s-meta"></span></span><span class="r4s-chev" aria-hidden="true">⌄</span>';
      el.insertBefore(hd,el.firstChild);
      cardsEl.appendChild(el);
      var lst=document.querySelector(m.list.split(' ')[0]);
      if(lst){ try{ new MutationObserver(soonMeta).observe(lst,{childList:true,subtree:k==='extras'||k==='edu'||k==='awards'||k==='ka',characterData:false}); }catch(e){} }
    });
    $('r4sBack').addEventListener('click',function(){ var o=order(), i=o.indexOf(curK); if(i>0) setSec(o[i-1]); else { try{ goToStep(2); }catch(e){} } });
    $('r4sNext').addEventListener('click',function(){ var o=order(), i=o.indexOf(curK); if(i>=0&&i<o.length-1) setSec(o[i+1]); else { try{ goToStep(8); }catch(e){} } });
    /* the step before and after point here */
    try{ var nb=$('step2').querySelector('.nav-buttons .btn-primary'); if(nb) nb.textContent='Next: Details →'; }catch(e){}
    try{ var bb=$('step8').querySelector('.nav-buttons .btn-secondary'); if(bb) bb.textContent='← Back: Details'; }catch(e){}
    sidebar();
    return true;
  }
  function setShut(k,shut){
    var el=$('step'+STEP[k]); if(!el) return;
    el.classList.toggle('r4s-shut',!!shut);
    var hd=el.querySelector('.r4s-hd'); if(hd) hd.setAttribute('aria-expanded',shut?'false':'true');
  }
  /* entries that actually have something typed in them (an empty starter card doesn't count) */
  function count(k){
    try{
      var els=document.querySelectorAll(k==='ka'?'#keyAchievEntries > *':META[k].list);
      if(k==='skills') return els.length;
      return Array.prototype.filter.call(els,function(c){
        return Array.prototype.some.call(c.querySelectorAll('input[type="text"],input:not([type]),textarea,[contenteditable="true"]'),function(f){ return String(f.value!=null&&f.tagName!=='DIV'?f.value:f.textContent).trim().length>0; });
      }).length;
    }catch(e){ return 0; }
  }

  /* card titles, counts, order and which start open — all from the role */
  var lastOrderKey='';
  function shape(){
    if(!det) return;
    var b=bp(), p=prof(), order=orderOf(b);
    var recSecs=b?b.sections.filter(function(s){ return s.rec&&s.id!=='cert'&&(s.kind==='list'||s.kind==='text'||s.kind==='items'); }):[];
    var role=p&&p.family!=='general'?p.label:'';
    var key=order.join()+'|'+(b&&b.family)+'|'+(p&&p.level);
    if(key!==lastOrderKey){ lastOrderKey=key; order.forEach(function(k){ var el=$('step'+STEP[k]); if(el) cardsEl.appendChild(el); }); }
    var sub=$('r4sSub');
    if(sub) sub.innerHTML=(role?'Arranged for <b>'+esc(p.title||role)+'</b>. ':'')+'One section at a time — fill it in, then tap Next.';
    var x=$('step7'); if(x){ var t=x.querySelector('.r4s-t'); if(t) t.textContent='More sections';
      var ic=x.querySelector('.r4s-ico'); if(ic) ic.textContent='🧩'; }
    order.forEach(function(k,i){
      var el=$('step'+STEP[k]); if(!el) return;
      var n=count(k), meta=el.querySelector('.r4s-meta'), m=META[k];
      var rec=(k==='edu'||k==='skills')||(k==='extras'&&recSecs.length>0);
      if(meta){
        if(n){ meta.className='r4s-meta ok'; meta.textContent='✓ '+n+' '+(n===1?m.unit[0]:m.unit[1])+' added'; }
        else if(rec&&k==='extras'){ meta.className='r4s-meta rec'; meta.textContent='Suggested: '+recSecs.map(function(s){ return s.title; }).slice(0,3).join(', '); }
        else if(rec){ meta.className='r4s-meta rec'; meta.textContent=role?'Recommended for '+role:'Recommended'; }
        else { meta.className='r4s-meta'; meta.textContent='Optional — add if you have any'; }
      }
    });
    tabs(order);
    quick(b);
  }
  function orderOf(b){ return (b&&b.cards)||['edu','skills','extras','awards','ka']; }
  function order(){ return orderOf(bp()); }
  function title(k){ var el=$('step'+STEP[k]), t=el&&el.querySelector('.r4s-t'); return t?t.textContent:META[k].t; }
  /* one section at a time */
  var curK=null;
  function tabs(o){
    var box=$('r4sTabs'); if(!box) return; o=o||order(); if(!curK||o.indexOf(curK)<0) curK=o[0];
    box.innerHTML=o.map(function(k){ var n=count(k), el=$('step'+STEP[k]), ic=el&&el.querySelector('.r4s-ico');
      return '<button type="button" role="tab" class="r4s-tab'+(k===curK?' on':'')+(n?' done':'')+'" data-k="'+k+'" aria-selected="'+(k===curK)+'"><i>'+(n&&k!==curK?'✓':(ic?ic.textContent:META[k].ico))+'</i>'+esc(title(k))+'</button>'; }).join('');
    Array.prototype.forEach.call(box.querySelectorAll('.r4s-tab'),function(b){ b.onclick=function(){ setSec(b.getAttribute('data-k')); track('tab '+b.getAttribute('data-k')); }; });
    var on=box.querySelector('.on'); if(on) try{ box.scrollLeft=Math.max(0,on.offsetLeft-(box.clientWidth-on.offsetWidth)/2); }catch(e){}
    var i=o.indexOf(curK);
    $('r4sCount').textContent='Section '+(i+1)+' of '+o.length;
    var nx=$('r4sNext'), bk=$('r4sBack');
    if(nx){ nx.innerHTML='<small>Next</small><span>'+esc(i<o.length-1?title(o[i+1]):'Generate')+' →</span>'; nx.setAttribute('aria-label','Next: '+(i<o.length-1?title(o[i+1]):'Generate')); }
    if(bk){ bk.innerHTML='<small>Back</small><span>← '+esc(i>0?title(o[i-1]):'Experience')+'</span>'; bk.setAttribute('aria-label','Back: '+(i>0?title(o[i-1]):'Experience')); }
    Array.prototype.forEach.call(document.querySelectorAll('#r4sCards .r4s-card'),function(c){ c.classList.toggle('r4s-on',c.getAttribute('data-r4s')===curK); });
  }
  function setSec(k,noScroll){
    if(!STEP[k]) return; curK=k; tabs();
    var nb=document.querySelector('#mhdrSection'); if(nb&&document.body.classList.contains('r4s-g3')) nb.textContent=title(k);
    if(!noScroll) toTabs();
  }
  /* bring the section tabs into view, below the phone's sticky header */
  function toTabs(){
    try{
      var t=$('r4sTabs'); if(!t) return;
      var m=$('main'), fixed=getComputedStyle(document.body).position==='fixed';
      if(fixed&&m){ var mr=m.getBoundingClientRect(), tr=t.getBoundingClientRect(); m.scrollTo({top:Math.max(0,m.scrollTop+tr.top-mr.top-16),behavior:'smooth'}); return; }
      var hdr=$('mobileHeader'), off=hdr&&getComputedStyle(hdr).display!=='none'?hdr.getBoundingClientRect().bottom:0;
      var y=window.scrollY+t.getBoundingClientRect().top-off-12;
      if(t.getBoundingClientRect().top<off+4||t.getBoundingClientRect().top>window.innerHeight*0.5) window.scrollTo({top:Math.max(0,y),behavior:'smooth'});
    }catch(e){}
  }
  var metaT=0; function soonMeta(){ clearTimeout(metaT); metaT=setTimeout(function(){ shape(); },200); }

  /* An extra section like Languages or Certifications needs only a title and its content;
     "entry title" and start/end dates are for things that happened over time (projects, internships…) */
  var DATED=/project|volunteer|intern|case stud|moot|articleship|experience|research|training|course|work/i;
  function tidyCustom(){
    Array.prototype.forEach.call(document.querySelectorAll('#customSectionEntries .entry-card[id^="custom-"]'),function(card){
      var n=card.id.replace('custom-',''), sel=$('custom-title-sel-'+n), inp=$('custom-title-'+n);
      var t=(sel&&sel.value&&sel.value!=='_other'?sel.value:'')||(inp?inp.value:'')||'';
      var pt=$('custom-proj-title-'+n), st=$('custom-start-'+n), en=$('custom-end-'+n);
      var has=[pt,st,en].some(function(f){ return f&&String(f.value||'').trim(); });
      var show=!t.trim()||DATED.test(t)||has;
      [pt,st].forEach(function(f){ var row=f&&f.closest('.form-row'); if(row) row.style.display=show?'':'none'; });
      if(pt){ var lb=pt.closest('.form-group'); lb=lb&&lb.querySelector('.form-label'); if(lb&&/project/i.test(t)&&!lb.__r4s){ lb.__r4s=1; lb.firstChild.nodeValue='Project name '; } }
    });
  }
  var tidyT=0; function soonTidy(){ clearTimeout(tidyT); tidyT=setTimeout(tidyCustom,80); }

  /* one-tap buttons for the sections this role needs, inside the extras card */
  function quick(b){
    var x=$('step7'); if(!x||!b) return;
    var box=x.querySelector('.r4s-quick');
    if(!box){ box=document.createElement('div'); box.className='r4s-quick'; var hd=x.querySelector('.r4s-hd'); x.insertBefore(box,hd.nextSibling); }
    var have={}; Array.prototype.forEach.call(document.querySelectorAll('#customSectionEntries input[id^="custom-title-"]'),function(i){ have[String(i.value||'').trim().toLowerCase()]=1; });
    var list=b.sections.filter(function(s){ return s.id!=='cert'&&(s.kind==='list'||s.kind==='text'||s.kind==='items')&&!have[s.title.toLowerCase()]; });
    var sig=list.map(function(s){ return s.id; }).join();
    if(box.getAttribute('data-sig')===sig) return; box.setAttribute('data-sig',sig);
    box.innerHTML='<small>Projects, languages, activities — anything else that strengthens your resume. '+(list.length?'Suggested for your job:':'')+'</small>'
      +list.map(function(s){ return '<button type="button" class="'+(s.rec?'rec':'')+'" data-t="'+esc(s.title)+'">+ '+esc(s.title)+'</button>'; }).join('');
    Array.prototype.forEach.call(box.querySelectorAll('button'),function(btn){ btn.addEventListener('click',function(){
      var t=btn.getAttribute('data-t'); track('quick add '+t);
      try{ addCustomSection(t,''); }catch(e){ return; }
      setTimeout(function(){
        var last=null, hi=-1; Array.prototype.forEach.call(document.querySelectorAll('#customSectionEntries .entry-card[id^="custom-"]'),function(c){ var n=+c.id.replace('custom-',''); if(n>hi){ hi=n; last=c; } });   /* the newest entry (new ones go on top) */
        if(last){ try{ last.scrollIntoView({block:'center',behavior:'smooth'}); }catch(e){} var c=last.querySelector('[contenteditable="true"]'); if(c) try{ c.focus(); }catch(e){} }
      },60);
    }); });
  }

  /* ── sidebar + phone header show 4 steps ── */
  var detLi=null;
  function sidebar(){
    var ul=document.querySelector('.steps-list'); if(!ul||detLi) return;
    [3,4,5,6,7].forEach(function(n){ var li=ul.querySelector('.step-item[data-step="'+n+'"]'); if(li) li.classList.add('r4s-hide'); });
    var li2=ul.querySelector('.step-item[data-step="2"]'); if(!li2) return;
    detLi=document.createElement('li'); detLi.className='step-item'; detLi.setAttribute('data-r4s','details');
    detLi.innerHTML='<div class="step-num"><span>3</span></div><span class="step-label">Details</span>';
    detLi.addEventListener('click',function(){ go(3); });
    li2.parentNode.insertBefore(detLi,li2.nextSibling);
    var g=ul.querySelector('.step-item[data-step="8"] .step-num span'); if(g) g.textContent='4';
  }
  function hits(){
    var track_=document.querySelector('#mobileHdr .mhdr-bar-track'); if(!track_||track_.__r4s) return; track_.__r4s=1;
    ['About you','Experience','Details','Generate'].forEach(function(nm,i){
      var b=document.createElement('button'); b.type='button'; b.className='r4s-hit'; b.style.left=(i*25)+'%'; b.title='Go to '+nm; b.setAttribute('aria-label','Go to step '+(i+1)+': '+nm);
      b.addEventListener('click',function(e){ try{ e.preventDefault(); e.stopPropagation(); }catch(_){} go([1,2,3,8][i]); });
      track_.appendChild(b);
    });
  }
  var hdrBusy=false;
  function header(){
    if(hdrBusy) return; hdrBusy=true;
    try{
      var n=curStep(); if(!n){ hdrBusy=false; return; } var g=group(n);
      var st=$('mhdrStep'), want='Step '+g+' of 4'; if(st&&st.textContent!==want) st.textContent=want;
      var f=$('mhdrBarFill'), w=(g/4*100)+'%'; if(f&&f.style.width!==w) f.style.width=w;
      var sec=$('mhdrSection'); if(sec&&g===3&&curK){ var tt=title(curK); if(sec.textContent!==tt) sec.textContent=tt; }
    }catch(e){}
    hdrBusy=false;
  }

  /* ── keep everything in step with the active internal step ── */
  var target=null, prevGroup=0;
  function sync(){
    var n=curStep(); if(!n) return; var g=group(n);
    document.body.classList.toggle('r4s-g3',g===3);
    if(detLi){ detLi.classList.toggle('active',g===3); detLi.classList.toggle('completed',g===4); }
    header();
    if(g===3){
      shape();
      var t=target, fresh=prevGroup!==3; target=null;
      var k=t?CARD[t.n]:null, o=order();
      if(k&&(t.ex||(t.n>=4&&t.n<=6))) setSec(k,fresh);
      else if(fresh) setSec(prevGroup===4?o[o.length-1]:o[0],true);
      else tabs();
    }
    prevGroup=g;
  }
  function go(n,ex){ var w=window.goToStep; try{ if(ex) w.__ex=1; w(n); }catch(e){} }
  function wrap(){
    if(typeof window.goToStep!=='function'||window.goToStep.__r4s) return !!(window.goToStep&&window.goToStep.__r4s);
    var og=window.goToStep;
    var w=function(n){ target={n:+n,ex:!!w.__ex}; w.__ex=0; var r=og.apply(this,arguments); setTimeout(sync,0); return r; };
    w.__r4s=1; window.goToStep=w; return true;
  }

  function init(){
    if(!build()) return false;
    wrap(); hits();
    Array.prototype.forEach.call(document.querySelectorAll('.step-content'),function(s){ try{ new MutationObserver(function(){ setTimeout(sync,0); }).observe(s,{attributes:true,attributeFilter:['class']}); }catch(e){} });
    var st=$('mhdrStep'), f=$('mhdrBarFill');
    try{ if(st) new MutationObserver(header).observe(st,{childList:true,characterData:true,subtree:true}); }catch(e){}
    try{ if(f) new MutationObserver(header).observe(f,{attributes:true,attributeFilter:['style']}); }catch(e){}
    var jt=$('jobTitle'); if(jt) jt.addEventListener('input',soonMeta);
    var cse=$('customSectionEntries'); if(cse){ try{ new MutationObserver(soonTidy).observe(cse,{childList:true}); }catch(e){} }
    document.addEventListener('input',function(e){ if(e.target&&e.target.id&&/^custom-title-/.test(e.target.id)) soonTidy(); },true);
    document.addEventListener('change',function(e){ if(e.target&&e.target.id&&/^custom-title-sel-/.test(e.target.id)) soonTidy(); },true);
    soonTidy();
    document.addEventListener('input',function(e){ if(e.target&&e.target.id&&/^custom-title-/.test(e.target.id)) soonMeta(); },true);
    sync();
    window.r4uDetails={open:function(k){ if(STEP[k]) go(STEP[k],true); else go(3); }, shape:shape};
    return true;
  }
  var tries=0;
  (function boot(){ if(init()) return; if(++tries<100) setTimeout(boot,150); })();
})();
