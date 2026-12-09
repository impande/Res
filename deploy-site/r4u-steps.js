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
    /* Basic info, one section at a time */
    +'#step1.r4p-mode>.r4p-sec{display:none}'
    +'#step1.r4p-mode>.r4p-sec.on{display:block;animation:r4sIn .25s ease-out}'
    +'#step1.r4p-mode>.r4p-orignav{display:none!important}'
    +'#r4pTabs{display:flex;gap:8px;overflow-x:auto;scrollbar-width:none;margin:6px 0 10px;padding:2px 2px 4px}'
    +'#r4pTabs::-webkit-scrollbar{display:none}'
    +'#r4pTabs .r4s-tab{flex:0 0 auto;display:flex;align-items:center;gap:6px;font:inherit;font-size:.82rem;font-weight:650;padding:8px 13px;border-radius:99px;border:1.5px solid var(--border,#e5e5e0);background:var(--card-bg,#fff);color:var(--muted,#6b7280);cursor:pointer;white-space:nowrap}'
    +'#r4pTabs .r4s-tab.done{color:#15803d;border-color:#bbf7d0;background:#f0fdf4}'
    +'#r4pTabs .r4s-tab.on{color:#9a3412;border-color:#ea580c;background:#fff7ed;box-shadow:0 0 0 3px rgba(234,88,12,.12)}'
    +'#r4pTabs .r4s-tab i{font-style:normal}'
    +'#r4pCount{font-size:.78rem;font-weight:700;color:var(--muted,#6b7280);margin:0 0 10px}'
    +'#step1 .r4p-gh{margin-top:14px}'
    +'#r4lBox{margin-top:6px;padding-top:14px;border-top:1px dashed var(--border,#e5e5e0)}'
    +'#r4lBox .r4l-h{font-size:.78rem;font-weight:700;letter-spacing:.06em;text-transform:uppercase;color:var(--muted,#6b7280)}'
    +'#r4lBox .r4l-h span{text-transform:none;letter-spacing:0;font-weight:500}'
    +'#r4lBox .r4l-p{font-size:.8rem;color:var(--muted,#6b7280);margin:4px 0 10px;line-height:1.4}'
    +'#r4lRows{display:grid;gap:8px}'
    +'.r4l-row{display:grid;grid-template-columns:minmax(0,150px) minmax(0,1fr) 40px;gap:8px;align-items:center}'
    +'.r4l-row select,.r4l-row input{width:100%;font:inherit;font-size:16px;padding:11px 12px;border-radius:10px;border:1.5px solid var(--input-border,#d5d5cf);background:var(--input-bg,#fff);color:var(--text,#1a1a1a);min-height:46px}'
    +'.r4l-x{width:40px;height:40px;border-radius:50%;border:0;background:rgba(0,0,0,.05);color:var(--muted,#6b7280);font-size:1rem;cursor:pointer}'
    +'.r4l-add{margin-top:10px;font:inherit;font-size:.9rem;font-weight:700;color:var(--accent,#b45309);background:transparent;border:1.5px dashed rgba(180,83,9,.45);border-radius:12px;padding:10px 14px;cursor:pointer;width:100%}'
    +'@media(max-width:480px){.r4l-row{grid-template-columns:minmax(0,1fr) 40px;background:var(--surface,#f4f4ef);border-radius:14px;padding:10px}.r4l-row select{grid-column:1/-1}.r4l-row input{grid-column:1}}'
    +'#customSectionEntries .r4l-card{display:none!important}'
    /* Generate step tabs */
    +'body:not(.pdf-printing):not(.ios-print-mode) .r4g-off{display:none!important}'
    /* beat the Generate layout's own id rules (e.g. html body #s8Grid #s8Side > #_r4uRoastBar) */
    +['_r4uRoastBar','_r4uJdTailorBar','r4uAskBar','r4rCoach','atsScoreCard','_r4uNextBar','portfolioBanner','clSection','pageCountStrip','r4uFsRow','pageAdvisorPanel','sumCard','editHint','r4tn','editBadge'].map(function(id){
        var q='html body:not(.pdf-printing):not(.ios-print-mode) #step8';
        return q+' #'+id+'.r4g-off,'+q+' #s8Grid #s8Side > #'+id+'.r4g-off,'+q+' #s8Grid #s8Main > #'+id+'.r4g-off{display:none!important}'; }).join('')
    +'html body:not(.pdf-printing):not(.ios-print-mode) #step8 .resume-bar.r4g-off,html body:not(.pdf-printing):not(.ios-print-mode) #step8 #s8Grid #s8Side > .resume-bar.r4g-off{display:none!important}'
    +'#r4gTabs[hidden],#r4gNav[hidden],#r4gNav button[hidden]{display:none!important}'
    +'#r4gTabs{display:flex;gap:8px;overflow-x:auto;scrollbar-width:none;margin:14px 0 12px;padding:2px 2px 4px}'
    +'#r4gTabs::-webkit-scrollbar{display:none}'
    +'#r4gTabs .r4s-tab{flex:0 0 auto;display:flex;align-items:center;gap:6px;font:inherit;font-size:.84rem;font-weight:700;padding:9px 14px;border-radius:99px;border:1.5px solid var(--border,#e5e5e0);background:var(--card-bg,#fff);color:var(--muted,#6b7280);cursor:pointer;white-space:nowrap}'
    +'#r4gTabs .r4s-tab.done{color:#15803d;border-color:#bbf7d0;background:#f0fdf4}'
    +'#r4gTabs .r4s-tab.on{color:#9a3412;border-color:#ea580c;background:#fff7ed;box-shadow:0 0 0 3px rgba(234,88,12,.12)}'
    +'#r4gTabs .r4s-tab i{font-style:normal}'
    +'#s8Side>#r4rCoach{margin:14px 0 0!important}'
    /* changes show at once: a short glow on the resume, and on phones a pill when it is off-screen */
    +'.r4g-upd{animation:r4gUpd 1.6s ease-out}@keyframes r4gUpd{0%{box-shadow:0 0 0 0 rgba(234,88,12,.0)}20%{box-shadow:0 0 0 6px rgba(234,88,12,.35)}100%{box-shadow:0 0 0 0 rgba(234,88,12,0)}}'
    +'#r4gPill{position:fixed;left:50%;bottom:calc(env(safe-area-inset-bottom,0px) + 92px);transform:translate(-50%,20px);opacity:0;pointer-events:none;z-index:100002;display:flex;align-items:center;gap:8px;font:inherit;font-size:.9rem;font-weight:800;padding:11px 18px;border-radius:99px;border:0;background:#15803d;color:#fff;box-shadow:0 12px 28px -10px rgba(21,128,61,.6);transition:opacity .25s,transform .25s;cursor:pointer;white-space:nowrap}'
    +'#r4gPill.on{opacity:1;transform:translate(-50%,0);pointer-events:auto}'
    +'@media(prefers-reduced-motion:reduce){.r4g-upd{animation:none}#r4gPill{transition:none}}'
    +'#r4gIntro[hidden]{display:none!important}'
    +'#r4gIntro{display:flex;flex-direction:column;gap:2px;margin:0 0 14px;padding:10px 14px;border-radius:12px;background:#fff7ed;border:1px solid #fed7aa;font-size:.86rem;line-height:1.45;color:#7c2d12}'
    +'#r4gIntro b{font-size:.74rem;letter-spacing:.04em;text-transform:uppercase;color:#b45309}'
    +'#r4gNav{margin-top:18px}@media(max-width:768px){#r4gNav{margin-bottom:84px}}'
    +'#r4pNav{margin-top:16px}@media(max-width:768px){#r4pNav{margin-bottom:84px}}'
    /* the same Back / Next buttons on every step */
    +'.r4n{display:grid!important;grid-template-columns:minmax(0,2fr) minmax(0,3fr);gap:10px;align-items:stretch}'
    +'.r4n>button{display:flex;flex-direction:column;justify-content:center;align-items:center;gap:1px;line-height:1.25;text-align:center;min-width:0;width:100%;max-width:none;margin:0;min-height:58px;padding:9px 14px}'
    +'.r4n>button>.r4s-sm{font-size:.7rem;font-weight:600;opacity:.75;letter-spacing:.02em}'
    +'.r4n>button>.r4s-lb{font-size:.92rem;font-weight:750;max-width:100%;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}'
    +'.r4n>.btn-primary:only-child,.r4n>.btn-accent:only-child{grid-column:2}'
    +'@media(min-width:769px){.r4n{grid-template-columns:minmax(0,260px) minmax(0,340px);justify-content:space-between}}'
    +'#step8 .r4n>#generateBtn{font-size:.92rem;font-weight:750}'
    +'#step8 .r4n>#generateBtn::before{content:"Last step";font-size:.7rem;font-weight:600;opacity:.75;letter-spacing:.02em}'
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
      +'<div class="r4s-nav r4n nav-buttons"><button type="button" class="btn-secondary" id="r4sBack">← Back</button><button type="button" class="btn-primary" id="r4sNext">Next: Generate →</button></div>';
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
    try{ var n1=$('step1').querySelector('.nav-buttons'); if(n1){ n1.classList.add('r4n'); var b1=n1.querySelector('.btn-primary'); if(b1) b1.innerHTML=lbl('Next','Experience →'); } }catch(e){}
    try{ var n8=$('step8').querySelector('.nav-buttons'); if(n8){ n8.classList.add('r4n'); var bb=n8.querySelector('.btn-secondary'); if(bb) bb.innerHTML=lbl('Back','← Details'); } }catch(e){}
    sidebar();
    return true;
  }
  function lbl(top,main){ return '<span class="r4s-sm">'+esc(top)+'</span><span class="r4s-lb" title="'+esc(main)+'">'+esc(main)+'</span>'; }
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
      return Array.prototype.filter.call(els,function(c){ if(c.classList.contains('r4l-card')) return false;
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
    if(nx){ nx.innerHTML=lbl('Next',(i<o.length-1?title(o[i+1]):'Generate')+' →'); nx.setAttribute('aria-label','Next: '+(i<o.length-1?title(o[i+1]):'Generate')); }
    if(bk){ bk.innerHTML=lbl('Back','← '+(i>0?title(o[i-1]):'Experience')); bk.setAttribute('aria-label','Back: '+(i>0?title(o[i-1]):'Experience')); }
    Array.prototype.forEach.call(document.querySelectorAll('#r4sCards .r4s-card'),function(c){ c.classList.toggle('r4s-on',c.getAttribute('data-r4s')===curK); });
    /* the section on screen is the "current step" for everything else (Resume AI suggestions, tips…) */
    if(document.body.classList.contains('r4s-g3')){ var want=STEP[curK]; if(curStep()!==want){
      [3,4,5,6,7].forEach(function(n){ var el=$('step'+n); if(el) el.classList.toggle('active',n===want); });
      try{ currentStep=want; }catch(e){} } }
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
    if(JB.built) setTimeout(jfab,0);
    try{ var n0=curStep(); document.documentElement.classList.toggle('r4s-exp',n0===1||n0===2);   /* no floating Resume AI on Basic info and Experience */ }catch(e){}
    var n=curStep(); if(!n) return; var g=group(n);
    document.body.classList.toggle('r4s-g3',g===3);
    if(detLi){ detLi.classList.toggle('active',g===3); detLi.classList.toggle('completed',g===4); }
    header();
    if(g===4&&G8.built){ if(prevGroup!==4){ G8.on='review'; G8.seen={}; } g8apply(); }
    if(g===1&&S1.built){ if(prevGroup===2) S1.on='links'; s1tabs(); }
    if(g===2&&prevGroup!==2&&JB.built){ var L=jobs(); if(L.length){ JB.on=prevGroup===3?L[L.length-1]:L[0]; jtabs(); } }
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


  /* ── Experience step: one job at a time, with tabs, like the Details step;
       bullet ideas sit inside each job, for that job's own title ── */
  var JB={on:null, built:false};
  function jcss(){
    if($('r4jCss')) return; var s=document.createElement('style'); s.id='r4jCss'; s.textContent=''
    +'#step2.r4j-mode>.add-entry-btn:not(#r4jMore),#step2.r4j-mode>.nav-buttons:not(#r4jNav){display:none!important}'
    +'#r4jMore{margin:12px 0 0}'
    +'#r4jPop{position:fixed;left:50%;top:var(--r4jTop,16px);z-index:100001;transform:translate(-50%,-12px);opacity:0;pointer-events:none;width:min(440px,calc(100vw - 24px));display:flex;gap:12px;align-items:flex-start;background:#fffbeb;color:#1c1917;border:1.5px solid #f59e0b;border-radius:16px;padding:14px 12px 14px 14px;box-shadow:0 18px 40px -14px rgba(120,53,15,.45);transition:opacity .25s,transform .25s}'
    +'#r4jPop.on{opacity:1;transform:translate(-50%,0);pointer-events:auto}'
    +'#r4jPop .pi{flex:0 0 40px;height:40px;border-radius:12px;background:#fde68a;display:grid;place-items:center;font-size:1.25rem;font-style:normal}'
    +'#r4jPop .pt{flex:1;min-width:0}'
    +'#r4jPop .pt b{display:block;font-size:1.02rem;font-weight:800;line-height:1.3;margin:1px 0 3px}'
    +'#r4jPop .pt span{display:block;font-size:.92rem;line-height:1.5;color:#44403c}'
    +'#r4jPop .pok{margin-top:10px;font:inherit;font-size:.86rem;font-weight:800;padding:8px 16px;border-radius:99px;border:0;background:#1c1917;color:#fff;cursor:pointer}'
    +'#r4jPop .px{flex:0 0 36px;width:36px;height:36px;border-radius:50%;border:0;background:rgba(0,0,0,.06);color:#44403c;font-size:1.15rem;line-height:1;cursor:pointer;display:grid;place-items:center}'
    +'#r4jPop .px:hover{background:rgba(0,0,0,.1)}'
    +'@media(min-width:769px){#r4jPop{left:auto;right:24px;transform:translate(0,-12px)}#r4jPop.on{transform:none}}'
    +'@media(prefers-reduced-motion:reduce){#r4jPop{transition:none}}'
    +'#experienceEntries.r4j>.entry-card{display:none}'
    +'#experienceEntries.r4j>.entry-card.r4j-on{display:block;animation:r4sIn .25s ease-out}'
    +'@keyframes r4sIn{from{opacity:0;transform:translateY(8px)}to{opacity:1;transform:none}}'
    +'#r4jTabs{display:flex;gap:8px;overflow-x:auto;scrollbar-width:none;margin:4px 0 10px;padding:2px 2px 4px}'
    +'#r4jTabs::-webkit-scrollbar{display:none}'
    +'#r4jTabs button{flex:0 0 auto;display:flex;flex-direction:column;align-items:flex-start;gap:1px;max-width:220px;font:inherit;text-align:left;padding:8px 14px;border-radius:14px;border:1.5px solid var(--border,#e5e5e0);background:var(--card-bg,#fff);color:var(--text,#1a1a1a);cursor:pointer}'
    +'#r4jTabs button b{font-size:.84rem;font-weight:750;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:190px}'
    +'#r4jTabs button small{font-size:.72rem;color:var(--muted,#6b7280);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:190px}'
    +'#r4jTabs button.on{border-color:#ea580c;background:#fff7ed;box-shadow:0 0 0 3px rgba(234,88,12,.12)}'
    +'#r4jTabs button.on b{color:#9a3412}'
    +'#r4jTabs button.add{border-style:dashed;justify-content:center;color:var(--accent,#b45309);font-weight:750;font-size:.84rem}'
    +'#r4jCount{font-size:.78rem;font-weight:700;color:var(--muted,#6b7280);margin:0 0 6px}'
    +'#r4jEmpty{border:1.5px dashed var(--border,#e5e5e0);border-radius:14px;padding:18px;text-align:center;color:var(--muted,#6b7280);font-size:.9rem;line-height:1.5}'
    +'#r4jEmpty button{margin-top:10px}'
    +'#r4jNav{margin-top:14px}'
    +'@media(max-width:768px){#r4jNav{margin-bottom:84px}}'
    /* ✨ Ask AI inside each job (replaces Generate / Improve bullets / bullet ideas) */
    +'#experienceEntries [id^="gen-bullets-btn-"],#experienceEntries .r4u-ibc-panel,#experienceEntries .r4j-id,#experienceEntries .field-tip{display:none!important}'
    +'.r4a-line{display:flex;align-items:center;gap:10px;flex-wrap:wrap}.r4a-line small{font-size:.78rem;color:#78716c;line-height:1.35;flex:1;min-width:160px}'
    +'#r4jEmpty[hidden],.r4a [hidden]{display:none!important}'
    +'html.r4a-open #r4uFab,html.r4s-exp #r4uFab{display:none!important}'
    +'.r4a{margin-top:12px}'
    +'.r4a-btn{display:inline-flex;align-items:center;gap:7px;font:inherit;font-size:.9rem;font-weight:800;padding:10px 18px;border-radius:99px;border:0;background:linear-gradient(135deg,#1c1917,#44403c);color:#fff;cursor:pointer;box-shadow:0 8px 18px -10px rgba(0,0,0,.5)}'
    +'.r4a-btn span{font-size:1rem}'
    +'.r4a-p{border:1.5px solid #fdba74;background:#fffbf5;border-radius:16px;padding:14px;animation:r4sIn .2s ease-out}'
    +'.r4a-hd{display:flex;align-items:center;justify-content:space-between;gap:8px}'
    +'.r4a-hd b{font-size:1rem;font-weight:800;color:#1c1917}'
    +'.r4a-x{width:32px;height:32px;border-radius:50%;border:0;background:rgba(0,0,0,.06);font-size:1rem;cursor:pointer;color:#44403c}'
    +'.r4a-sub{font-size:.8rem;color:#78716c;margin:2px 0 10px;line-height:1.4}'
    +'.r4a-acts{display:flex;flex-wrap:wrap;gap:8px}'
    +'.r4a-acts button{font:inherit;font-size:.84rem;font-weight:700;padding:9px 13px;border-radius:12px;border:1.5px solid #fed7aa;background:#fff;color:#7c2d12;cursor:pointer;text-align:left}'
    +'.r4a-acts button:hover{border-color:#f59e0b;background:#fff7ed}'
    +'.r4a-acts button.two{display:flex;flex-direction:column;align-items:flex-start;gap:2px}'
    +'.r4a-acts button small{font-size:.74rem;font-weight:600;color:#a16207;line-height:1.3;overflow-wrap:anywhere}'
    +'.r4a-ask{display:flex;gap:8px;margin:2px 0 10px}'
    +'.r4a-or{font-size:.74rem;font-weight:700;color:#a8a29e;margin:0 0 6px}'
    +'.r4a-ask input{flex:1;min-width:0;font:inherit;font-size:16px;padding:10px 12px;border-radius:12px;border:1.5px solid #e7e5e4;background:#fff}'
    +'.r4a-ask button{font:inherit;font-weight:800;font-size:.86rem;padding:0 16px;border-radius:12px;border:0;background:#f59e0b;color:#431407;cursor:pointer}'
    +'.r4a-sub b{color:#44403c}.r4a-chg{font:inherit;font-size:.8rem;font-weight:800;border:0;background:none;color:#b45309;cursor:pointer;padding:0;text-decoration:underline}'
    +'.r4a-tf{margin-top:12px;background:#fff;border:1.5px solid #fdba74;border-radius:12px;padding:12px}'
    +'.r4a-tf label{display:block;font-size:.86rem;font-weight:800;margin-bottom:6px;color:#1c1917}'
    +'.r4a-tt,.r4a-tj{display:block;width:100%;font:inherit;font-size:16px;border-radius:12px;border:1.5px solid #e7e5e4;padding:10px 12px;background:#fff}'
    +'.r4a-tj{margin-top:8px;min-height:74px}'
    +'.r4a-out:empty{display:none}.r4a-out{margin:0 0 4px}'
    +'.r4a-p{scroll-margin-top:150px}'
    +'.r4a-q{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;margin:0 0 10px;padding:9px 12px;border-radius:12px;background:#fff;border:1px solid #fed7aa}'
    +'.r4a-q span{font-size:.86rem;font-weight:800;color:#7c2d12;line-height:1.4;flex:1;min-width:0}'
    +'.r4a-back{font:inherit;font-size:.8rem;font-weight:800;border:0;background:none;color:#b45309;cursor:pointer;padding:2px 0;white-space:nowrap}'
    +'.r4a-opts[hidden]{display:none!important}'
    +'.r4a-wait{display:flex;align-items:center;gap:10px;font-size:.86rem;font-weight:700;color:#7c2d12;padding:10px 2px}'
    +'.r4a-wait i{width:18px;height:18px;border-radius:50%;border:3px solid #fde68a;border-top-color:#ea580c;animation:r4aSpin .7s linear infinite}'
    +'@keyframes r4aSpin{to{transform:rotate(360deg)}}'
    +'.r4a-res{background:#fff;border:1px solid #f1e4d4;border-radius:12px;padding:12px}'
    +'.r4a-note{font-size:.84rem;font-weight:700;color:#7c2d12;margin-bottom:8px;line-height:1.4}'
    +'.r4a-bl{list-style:none;margin:0;padding:0;display:grid;gap:6px}'
    +'.r4a-bl label{display:flex;gap:9px;align-items:flex-start;font-size:.88rem;line-height:1.45;cursor:pointer;padding:7px 8px;border-radius:9px;background:#fafaf9}'
    +'.r4a-bl input{margin-top:3px;accent-color:#ea580c;flex:0 0 auto}'
    +'.r4a mark{background:#ffedd5;color:#9a3412;font-weight:800;border-radius:3px;padding:0 2px}'
    +'.r4a-kw{display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin-top:10px}'
    +'.r4a-kw small{font-size:.74rem;color:#78716c;font-weight:700;width:100%}'
    +'.r4a-kw span{font-size:.74rem;font-weight:700;padding:3px 9px;border-radius:99px;background:#ecfdf5;color:#065f46;border:1px solid #a7f3d0}'
    +'.r4a-tip{font-size:.78rem;color:#9a3412;margin-top:8px}'
    +'.r4a-do{display:flex;flex-wrap:wrap;gap:8px;margin-top:12px}'
    +'.r4a-do button{font:inherit;font-size:.86rem;font-weight:800;padding:9px 15px;border-radius:12px;border:1.5px solid #e7e5e4;background:#fff;color:#292524;cursor:pointer}'
    +'.r4a-do .pri{background:linear-gradient(135deg,#fbbf24,#f59e0b);border-color:#f59e0b;color:#431407}'
    +'.r4a-do .gh{border-color:transparent;background:none;color:#78716c}'
    +'.r4a-score{display:flex;align-items:baseline;gap:10px;margin-bottom:6px}.r4a-score b{font-size:2rem;font-weight:900}.r4a-score span{font-size:.84rem;font-weight:700;color:#57534e}'
    +'.r4a-h{font-size:.82rem;font-weight:800;margin:10px 0 4px}'
    +'.r4a-res ul:not(.r4a-bl){margin:0;padding-left:18px;font-size:.86rem;line-height:1.5;color:#44403c}'
    +'.r4a-ex{display:grid;gap:6px}.r4a-ex button{text-align:left;font:inherit;font-size:.84rem;line-height:1.4;padding:8px 10px;border-radius:10px;border:1px solid #f1e4d4;background:#fffdf9;cursor:pointer}'
    +'.r4a-ex button::before{content:"+ ";color:#ea580c;font-weight:800}.r4a-ex button.used{opacity:.45}'
    +'.r4a-done{font-size:.88rem;font-weight:800;color:#15803d;padding:8px 2px}'
    +'.r4a-err{font-size:.86rem;font-weight:700;color:#b91c1c;padding:8px 2px}'
    +'#r4rIdeas{display:none!important}';
    document.head.appendChild(s);
  }
  function jobs(){ var e=$('experienceEntries'); return e?Array.prototype.filter.call(e.children,function(c){ return c.classList.contains('entry-card')&&/^exp-\d+$/.test(c.id); }):[]; }
  function jv(card,f){ var n=card.id.replace('exp-',''), el=$('exp-'+f+'-'+n); return el?String(el.value||'').trim():''; }
  function jlabel(card){ var t=jv(card,'title'), c=jv(card,'co'), s=jv(card,'start'), e=jv(card,'end');
    return {t:t||'New job', s:[c,(s||e)?(s+(e?' – '+e:'')):''].filter(Boolean).join(' · ')||'Fill in the details'}; }
  function jbuild(){
    var st=$('step2'), ent=$('experienceEntries'); if(!st||!ent) return false;
    if(JB.built) return true; JB.built=true; jcss();
    st.classList.add('r4j-mode'); ent.classList.add('r4j');
    try{ var sub=st.querySelector('.step-subtitle'); if(sub) sub.textContent='Add your jobs, newest first. Write a few words for each — ✨ Ask AI can write them or make them stronger and ATS-ready.'; }catch(e){}
    var tabs=document.createElement('div'); tabs.id='r4jTabs'; tabs.setAttribute('role','tablist');
    var cnt=document.createElement('div'); cnt.id='r4jCount';
    var empty=document.createElement('div'); empty.id='r4jEmpty'; empty.hidden=true;
    empty.innerHTML='No jobs added yet. Start with your current or most recent job.<br>Fresher? You can skip this — internships and projects go in Details.<br><button type="button" class="btn-primary" id="r4jFirst">+ Add your current or latest job</button>';
    ent.parentNode.insertBefore(tabs,ent); ent.parentNode.insertBefore(cnt,ent); ent.parentNode.insertBefore(empty,ent);
    var nav=document.createElement('div'); nav.id='r4jNav'; nav.className='nav-buttons r4n';
    nav.innerHTML='<button type="button" class="btn-secondary" id="r4jBack"></button><button type="button" class="btn-primary" id="r4jNext"></button>';
    ent.parentNode.insertBefore(nav,ent.nextSibling);
    var more=document.createElement('button'); more.type='button'; more.id='r4jMore'; more.className='add-entry-btn'; more.textContent='+ Add another job';
    ent.parentNode.insertBefore(more,nav); more.onclick=jadd;
    $('r4jFirst').onclick=jadd;
    $('r4jBack').onclick=function(){ if(jsort()){ jshow(JB.on); return; } var L=jobs(), i=L.indexOf(JB.on); if(i>0) jshow(L[i-1]); else { try{ goToStep(1); }catch(e){} } };
    $('r4jNext').onclick=function(){ if(jsort()){ jshow(JB.on); return; } var L=jobs(), i=L.indexOf(JB.on); if(i>=0&&i<L.length-1) jshow(L[i+1]); else { try{ goToStep(3); }catch(e){} } };
    try{ new MutationObserver(function(){ setTimeout(jsync,0); }).observe(ent,{childList:true}); }catch(e){}
    ent.addEventListener('input',function(e){ if(e.target&&/^exp-(title|co|start|end)-/.test(e.target.id||'')) jtabs(); if(e.target&&/^exp-desc-/.test(e.target.id||'')) jideas(e.target.closest('.entry-card'),false); });
    ent.addEventListener('change',function(e){ if(e.target&&/^exp-title-/.test(e.target.id||'')){ jtabs(); jideas(e.target.closest('.entry-card'),true); } if(e.target&&/^exp-(start|end)-/.test(e.target.id||'')) setTimeout(jsort,50); });
    ent.addEventListener('click',function(e){ var c=e.target&&e.target.closest&&e.target.closest('.exp-title-chip'); if(c) setTimeout(function(){ jtabs(); var card=c.closest('.entry-card'); if(card) jideas(card,true); },60); });
    jsync();
    return true;
  }
  var popT=0;
  /* a notice that stays until the person closes it (sticky), or fades after a few seconds;
     it sits at the top, under the phone header, so it never covers the fields being filled */
  function jpop(ico,title,text,sticky){
    var el=$('r4jPop'); if(!el){ el=document.createElement('div'); el.id='r4jPop'; el.setAttribute('role','status'); el.setAttribute('aria-live','polite'); document.body.appendChild(el); }
    try{ var hdr=$('mobileHeader'), off=hdr&&getComputedStyle(hdr).display!=='none'?Math.max(0,hdr.getBoundingClientRect().bottom):0; el.style.setProperty('--r4jTop',(off+10)+'px'); }catch(e){}
    el.innerHTML='<i class="pi" aria-hidden="true">'+ico+'</i><div class="pt"><b>'+esc(title)+'</b>'+(text?'<span>'+esc(text)+'</span>':'')+(sticky?'<button type="button" class="pok">Got it</button>':'')+'</div><button type="button" class="px" aria-label="Close">✕</button>';
    var close=function(){ el.classList.remove('on'); clearTimeout(popT); };
    el.querySelector('.px').onclick=close; var okb=el.querySelector('.pok'); if(okb) okb.onclick=function(){ close(); track('dates tip got it'); };
    clearTimeout(popT); requestAnimationFrame(function(){ el.classList.add('on'); });
    if(!sticky) popT=setTimeout(close,4500);
  }
  function jadd(){
    try{ addExperience(true); }catch(e){ return; }
    setTimeout(function(){ var L=jobs(), hi=null, n=-1; L.forEach(function(c){ var k=+c.id.replace('exp-',''); if(k>n){ n=k; hi=c; } });
      if(hi){ var ent=$('experienceEntries'); if(ent&&ent.lastElementChild!==hi) ent.appendChild(hi);   /* added at the end; its dates will sort it */
        jshow(hi); var t=hi.querySelector('[id^="exp-title-"]'); if(t) try{ t.focus({preventScroll:true}); }catch(e){}
        if(jobs().length>1) jpop('📅','New job added at the end','Type its start and end dates — it will then move into the right place, with your newest job first.',true); }
      track('job add'); },60);
  }
  /* "Jan 2021" / "2021" / "Present" → a sortable number */
  var MON={jan:0,feb:1,mar:2,apr:3,may:4,jun:5,jul:6,aug:7,sep:8,oct:9,nov:10,dec:11};
  function jdate(v,isEnd){ v=String(v||'').trim(); if(!v) return null;
    if(/present|current|now|till|date|ongoing/i.test(v)) return 9999;
    var y=v.match(/(19|20)\d{2}/); if(!y) return null; var m=v.toLowerCase().match(/jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec/);
    return +y[0]+(m?MON[m[0]]/12:(isEnd?0.99:0)); }
  function jkey(c){ var e=jdate(jv(c,'end'),true), s=jdate(jv(c,'start'),false); if(e==null&&s==null) return null; return [e==null?s:e, s==null?0:s]; }
  /* jobs sort themselves by date, newest first, as soon as dates are typed */
  function jsort(){
    var ent=$('experienceEntries'); if(!ent) return; var L=jobs();
    var dated=L.filter(function(c){ return jkey(c); }), undated=L.filter(function(c){ return !jkey(c); });
    var sorted=dated.slice().sort(function(a,b){ var A=jkey(a), B=jkey(b); return (B[0]-A[0])||(B[1]-A[1]); }).concat(undated);
    if(sorted.every(function(c,i){ return c===L[i]; })) return false;
    sorted.forEach(function(c){ ent.appendChild(c); });
    JB.noteUntil=Date.now()+2800; jtabs(); setTimeout(jtabs,2900);
    jpop('✅','Moved into place','Jobs are sorted by date, newest first.');
    track('jobs sorted'); return true;
  }
  function jsync(){
    var L=jobs(); if(!JB.on||L.indexOf(JB.on)<0) JB.on=L[0]||null;
    L.forEach(function(c){ jideas(c,false); });
    jtabs();
  }
  function jshow(card,noScroll){ JB.on=card; jtabs(); jfab(); if(!noScroll) jtop(); track('job tab'); }
  function jtabs(){
    var box=$('r4jTabs'); if(!box) return; var L=jobs(), i=L.indexOf(JB.on);
    box.innerHTML=L.map(function(c,k){ var l=jlabel(c); return '<button type="button" role="tab" data-k="'+k+'" class="'+(c===JB.on?'on':'')+'" aria-selected="'+(c===JB.on)+'"><b>'+esc(l.t)+'</b><small>'+esc(l.s)+'</small></button>'; }).join('')
      ;
    Array.prototype.forEach.call(box.querySelectorAll('button[data-k]'),function(b){ b.onclick=function(){ var to=jobs()[+b.getAttribute('data-k')]; jsort(); jshow(to); }; });
    var on=box.querySelector('.on'); if(on) try{ box.scrollLeft=Math.max(0,on.offsetLeft-(box.clientWidth-on.offsetWidth)/2); }catch(e){}
    L.forEach(function(c){ c.classList.toggle('r4j-on',c===JB.on); });
    $('r4jEmpty').hidden=L.length>0; box.style.display=L.length>1?'':'none'; var mo=$('r4jMore'); if(mo){ mo.style.display=L.length?'':'none'; mo.textContent=L.length===1?'+ Add your previous job':'+ Add another job'; }
    var cn=$('r4jCount'), note=JB.noteUntil&&Date.now()<JB.noteUntil;
    cn.textContent=note?'✓ Moved into place — jobs are sorted by date, newest first':(L.length>1?'Job '+(i+1)+' of '+L.length+' · most recent first':''); cn.style.color=note?'#15803d':'';
    var bk=$('r4jBack'), nx=$('r4jNext');
    bk.innerHTML=lbl('Back','← '+(i>0?jlabel(L[i-1]).t:'Basic info'));
    nx.innerHTML=lbl('Next',(i>=0&&i<L.length-1?jlabel(L[i+1]).t:'Details')+' →');
  }
  function jtop(){
    try{
      var t=$('r4jTabs'); if(!t) return; var m=$('main');
      if(getComputedStyle(document.body).position==='fixed'&&m){ var mr=m.getBoundingClientRect(), tr=t.getBoundingClientRect(); m.scrollTo({top:Math.max(0,m.scrollTop+tr.top-mr.top-16),behavior:'smooth'}); return; }
      var hdr=$('mobileHeader'), off=hdr&&getComputedStyle(hdr).display!=='none'?hdr.getBoundingClientRect().bottom:0;
      var r=t.getBoundingClientRect(); if(r.top<off+4||r.top>window.innerHeight*0.5) window.scrollTo({top:Math.max(0,window.scrollY+r.top-off-12),behavior:'smooth'});
    }catch(e){}
  }
  /* ── ✨ Ask AI, inside each job: writes, strengthens, adds numbers, tailors to the target
       job, checks ATS, or follows any request — and shows the result for review first ── */
  function jbul(n){ var el=$('exp-desc-'+n); if(!el) return []; return String(el.innerText||el.textContent||'').split(/\n+/).map(function(l){ return l.replace(/^[\s•\-*–·]+/,'').trim(); }).filter(Boolean); }
  function jset(n,list,mode){
    var el=$('exp-desc-'+n); if(!el) return;
    var all=(mode==='add'?jbul(n):[]).concat(list);
    el.innerHTML=all.map(function(b){ return '<div>• '+esc(b)+'</div>'; }).join('');
    try{ el.dispatchEvent(new Event('input',{bubbles:true})); }catch(e){}
    try{ if(typeof markNeedsRegen==='function') markNeedsRegen(); }catch(e){}
  }
  function tgObj(){ try{ var o=JSON.parse(localStorage.getItem('r4u_atsTarget')||'null'); return o&&o.title?o:null; }catch(e){ return null; } }
  function myTitle(){ var t=$('jobTitle'); return t&&t.value.trim()?t.value.trim():''; }
  function tgtJob(){ var o=tgObj(); return o?o.title:myTitle(); }
  var ASK={
    write:'Write 4 strong bullets for this job from its title and any notes below. Use [X] for every specific number the candidate must fill in.',
    strong:'Rewrite the bullets so they are stronger and ATS-friendly: strong action verbs, clear results, the keywords recruiters search for. Keep every fact.',
    numbers:'Rewrite the bullets so each one shows a result or scale (how many, how much, how fast, %). Where the number is not known, put [X] at the right spot.',
    tailor:'Tailor the bullets to the target job (and the job ad if given): lead with the most relevant work and use its keywords wherever they are true.'
  };
  function aiJob(n,kind,extra,jd){
    var card=$('exp-'+n), bl=jbul(n), tg=tgtJob()||jv(card,'title');
    if(!bl.length&&kind!=='ats'&&kind!=='ask') kind='write';
    var ats=kind==='ats';
    var p='ASK-AI-JOB task: '+kind+'\nYou are improving ONE job entry on a resume so it reads well to recruiters and passes ATS (applicant tracking system) screening.\n'
      +(tgObj()?'Target job the candidate is applying for: '+tg:'Target job: not given; write for the candidate\'s own professional title: '+tg)+'\nThis job: '+(jv(card,'title')||'(no title)')+(jv(card,'co')?' at '+jv(card,'co'):'')+((jv(card,'start')||jv(card,'end'))?' ('+jv(card,'start')+' – '+jv(card,'end')+')':'')+'\n'
      +'Current bullets:\n'+(bl.length?bl.map(function(b){ return '- '+b; }).join('\n'):'(none yet)')+'\n'
      +(jd?'Job ad to match:\n"""'+String(jd).slice(0,3000)+'"""\n':'')
      +(ats?'Instruction: Review these bullets as an ATS screener and a recruiter for the target job. Score them 0-100.\nOutput ONLY JSON: {"score":0,"good":["what works, max 3"],"fix":["specific fixes, max 4"],"missing":["important keywords for the target job that are missing, max 6"]}'
          :'Instruction: '+(kind==='ask'?String(extra||''):ASK[kind])+'\n'
           +'Rules: Use only facts from the current bullets or the instruction. Never invent employers, tools, numbers or awards; where a number would clearly help and is missing, write [X]. '
           +'Start every bullet with a strong action verb ('+(/present|current/i.test(jv(card,'end'))?'present':'past')+' tense). 3-6 bullets, each under 25 words, no "I", no filler. '
           +'Use the words a recruiter for "'+tg+'" would search for, only where true.\n'
           +(kind==='ask'?'If the request is to ADD new bullet(s), return ONLY the new bullet(s) and set "mode" to "add"; otherwise return the full revised list and set "mode" to "replace".\n':'')
           +'Output ONLY JSON: {"mode":"replace","bullets":["..."],"note":"one short sentence on what you changed","keywords":["ATS keywords now covered, max 6"]}');
    return fetch('/.netlify/functions/generate',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({prompt:p,task:'rewrite'})})
      .then(function(r){ return r.json().catch(function(){ return {}; }).then(function(j){ if(!r.ok||!j||!j.text) throw new Error('ai'); return j.text; }); })
      .then(function(t){ t=String(t); var a=t.indexOf('{'), b=t.lastIndexOf('}'); if(a<0||b<a) throw new Error('json'); return {kind:kind,data:JSON.parse(t.slice(a,b+1))}; });
  }
  function jideas(card,refresh){
    if(!card) return;
    var n=card.id.replace('exp-',''), w=card.querySelector('.r4a');
    var p=window.R4U_ROLE?window.R4U_ROLE.profile(jv(card,'title')||tgtJob(),null):null;
    var role=p&&p.family!=='general'?p.label:'';
    if(!w){
      w=document.createElement('div'); w.className='r4a';
      var gb=$('gen-bullets-btn-'+n), anchor=gb||($('exp-desc-'+n)&&$('exp-desc-'+n).closest('.rte-wrap'));
      if(anchor&&anchor.parentNode) anchor.parentNode.insertBefore(w,anchor.nextSibling); else card.appendChild(w);
      w.innerHTML='<div class="r4a-line"><button type="button" class="r4a-btn" aria-expanded="false"><span aria-hidden="true">✨</span> Ask Resume AI</button><small class="r4a-msg"></small></div>'
        +'<div class="r4a-p" hidden><div class="r4a-hd"><b>✨ Resume AI · this job</b><button type="button" class="r4a-x" aria-label="Close">✕</button></div>'
        +'<div class="r4a-sub"></div><div class="r4a-q" hidden></div><div class="r4a-out" aria-live="polite"></div>'
        +'<div class="r4a-opts">'
        +'<div class="r4a-ask"><input type="text" placeholder="Ask anything — e.g. “I led a team of 12, add that”"><button type="button">Ask</button></div>'
        +'<div class="r4a-or">or tap one:</div><div class="r4a-acts"></div>'
        +'<div class="r4a-tf" hidden><label>Which job are you applying for?</label><input type="text" class="r4a-tt" placeholder="e.g. Senior Product Manager">'
        +'<textarea class="r4a-tj" rows="3" placeholder="Paste the job ad (optional) — gives the best keywords"></textarea>'
        +'<div class="r4a-do"><button type="button" class="pri" data-tsave>🎯 Save and tailor my bullets</button><button type="button" class="gh" data-tcancel>Cancel</button></div></div>'
        +'</div></div>';
      var btn=w.querySelector('.r4a-btn'), pan=w.querySelector('.r4a-p');
      var line=w.querySelector('.r4a-line');
      var openP=function(o){ pan.hidden=!o; btn.setAttribute('aria-expanded',String(o)); line.hidden=o; jfab(); if(o){ jacts(card); track('ask ai open'); } };
      btn.onclick=function(){ openP(true); };
      w.querySelector('.r4a-x').onclick=function(){ openP(false); };
      w.querySelector('[data-tcancel]').onclick=function(){ w.querySelector('.r4a-tf').hidden=true; };
      w.querySelector('[data-tsave]').onclick=function(){
        var t=String(w.querySelector('.r4a-tt').value||'').trim(), j=String(w.querySelector('.r4a-tj').value||'').trim();
        if(t.length<2){ w.querySelector('.r4a-tt').focus(); return; }
        var old=tgObj()||{}; try{ localStorage.setItem('r4u_atsTarget',JSON.stringify({title:t,jd:j.length>=40?j:'',kws:(old.title===t&&old.kws)||[]})); }catch(e){}
        w.querySelector('.r4a-tf').hidden=true; track('target set');
        Array.prototype.forEach.call(document.querySelectorAll('#experienceEntries .entry-card'),function(c){ if(c.querySelector('.r4a')) jacts(c); });
        jrun(card,'tailor');
      };
      var inp=w.querySelector('.r4a-ask input');
      var ask=function(){ var q=inp.value.trim(); if(q.length<3){ inp.focus(); return; } jrun(card,'ask',q); };
      w.querySelector('.r4a-ask button').onclick=ask; inp.onkeydown=function(e){ if(e.key==='Enter'){ e.preventDefault(); ask(); } };
    }
    var msg=w.querySelector('.r4a-msg'); if(msg) msg.textContent=jbul(n).length?'Make these lines stronger and ATS-ready, or ask for any change.':'Type a few words about this job — or let AI write the bullets for you.';
    if(refresh||!w.getAttribute('data-r')){ w.setAttribute('data-r',role); if(!w.querySelector('.r4a-p').hidden) jacts(card); }
  }
  function jacts(card){
    var n=card.id.replace('exp-',''), w=card.querySelector('.r4a'), has=jbul(n).length>0, tg=tgtJob();
    var p=window.R4U_ROLE?window.R4U_ROLE.profile(jv(card,'title')||tg,null):null;
    var to=tgObj(), sub=w.querySelector('.r4a-sub');
    sub.innerHTML=to?'Writing for the job you’re applying for: <b>'+esc(to.title)+'</b> · <button type="button" class="r4a-chg">Change</button><br>You review every change before it’s used.'
      :'Writing for your title'+(myTitle()?' <b>'+esc(myTitle())+'</b>':'')+'. Applying for a different job? <button type="button" class="r4a-chg">Set it</button><br>You review every change before it’s used.';
    sub.querySelector('.r4a-chg').onclick=function(){ jtarget(card); };
    var A=[]; if(has){ A.push(['strong','💪 Make them stronger & ATS-ready']); A.push(['numbers','🔢 Add numbers']); } else A.push(['write','✍️ Write bullets for me']);
    A.push(to?['tailor','🎯 Tailor to my target job',to.title]:['settarget','🎯 Tailor to a job I’m applying for','Add its title or paste the job ad']);
    if(has) A.push(['ats','🔍 ATS check']);
    if(p&&p.bullets&&p.bullets.length) A.push(['ideas','💡 Example bullets']);
    var box=w.querySelector('.r4a-acts');
    box.innerHTML=A.map(function(a){ return '<button type="button" data-k="'+a[0]+'"'+(a[2]?' class="two"':'')+'><span>'+esc(a[1])+'</span>'+(a[2]?'<small>'+esc(a[2])+'</small>':'')+'</button>'; }).join('');
    Array.prototype.forEach.call(box.querySelectorAll('button'),function(b){ b.onclick=function(){ var k=b.getAttribute('data-k'); if(k==='ideas') jexamples(card,p); else if(k==='settarget') jtarget(card); else jrun(card,k); }; });
  }
  /* ask which job they are applying for (and optionally the ad); shared with Resume AI's ATS target */
  function jtarget(card){
    var w=card.querySelector('.r4a'), f=w.querySelector('.r4a-tf'), o=tgObj();
    if(!w.querySelector('.r4a-q').hidden) junfocus(card);
    f.hidden=false; w.querySelector('.r4a-tt').value=o?o.title:''; w.querySelector('.r4a-tj').value=o&&o.jd?o.jd:'';
    try{ f.scrollIntoView({block:'center',behavior:'smooth'}); }catch(e){} setTimeout(function(){ try{ w.querySelector('.r4a-tt').focus({preventScroll:true}); }catch(e){} },250);
  }
  /* while a job's Resume AI is open, the floating Resume AI button would only repeat it */
  function jfab(){ var any=Array.prototype.some.call(document.querySelectorAll('#experienceEntries .r4a-p'),function(x){ return !x.hidden&&x.offsetParent!==null; }); document.documentElement.classList.toggle('r4a-open',any); }
  function jexamples(card,p){
    var n=card.id.replace('exp-',''), out=card.querySelector('.r4a-out'); jfocus(card,'💡 Example bullets');
    out.innerHTML='<div class="r4a-res"><div class="r4a-note">💡 Strong bullets for '+esc(p.label)+' — tap one to add it, then replace the [brackets] with your real numbers.</div><div class="r4a-ex">'
      +p.bullets.map(function(b){ return '<button type="button">'+esc(b)+'</button>'; }).join('')+'</div></div>';
    Array.prototype.forEach.call(out.querySelectorAll('.r4a-ex button'),function(b){ b.onclick=function(){ jset(n,[b.textContent],'add'); b.classList.add('used'); track('example used'); }; });
  }
  var KLBL={write:'✍️ Write bullets for me',strong:'💪 Make them stronger & ATS-ready',numbers:'🔢 Add numbers',tailor:'🎯 Tailor to my target job',ats:'🔍 ATS check'};
  /* show a result in place of the options, right under the panel title */
  function jfocus(card,label){
    var w=card.querySelector('.r4a'), q=w.querySelector('.r4a-q'), o=w.querySelector('.r4a-opts');
    q.innerHTML='<span>'+esc(label)+'</span><button type="button" class="r4a-back">← Other options</button>'; q.hidden=false; o.hidden=true;
    q.querySelector('.r4a-back').onclick=function(){ junfocus(card); };
    try{ w.querySelector('.r4a-p').scrollIntoView({block:'start',behavior:'smooth'}); }catch(e){}
  }
  function junfocus(card){ var w=card.querySelector('.r4a'); w.querySelector('.r4a-q').hidden=true; w.querySelector('.r4a-opts').hidden=false; w.querySelector('.r4a-out').innerHTML=''; }
  function jrun(card,kind,extra){
    var n=card.id.replace('exp-',''), out=card.querySelector('.r4a-out'), had=jbul(n).length>0;
    jfocus(card,kind==='ask'?'You asked: “'+String(extra||'').slice(0,120)+'”':(KLBL[kind]||'Resume AI'));
    out.innerHTML='<div class="r4a-wait"><i></i>'+({write:'Writing bullets…',strong:'Making them stronger…',numbers:'Finding where numbers go…',tailor:'Tailoring to your target job…',ats:'Checking like an ATS would…',ask:'Working on it…'}[kind]||'Working on it…')+'</div>';
    track('ask ai '+kind);
    aiJob(n,kind,extra,(tgObj()||{}).jd||'').then(function(r){
      var d=r.data||{};
      if(r.kind==='ats'){
        var sc=Math.max(0,Math.min(100,+d.score||0)), col=sc>=75?'#15803d':sc>=50?'#b45309':'#b91c1c';
        out.innerHTML='<div class="r4a-res"><div class="r4a-score"><b style="color:'+col+'">'+sc+'</b><span>ATS score for this job</span></div>'
          +((d.good||[]).length?'<div class="r4a-h">✅ What works</div><ul>'+d.good.map(function(x){ return '<li>'+esc(x)+'</li>'; }).join('')+'</ul>':'')
          +((d.fix||[]).length?'<div class="r4a-h">🛠 Fix these</div><ul>'+d.fix.map(function(x){ return '<li>'+esc(x)+'</li>'; }).join('')+'</ul>':'')
          +((d.missing||[]).length?'<div class="r4a-h">🔑 Missing keywords</div><div class="r4a-kw">'+d.missing.map(function(x){ return '<span>'+esc(x)+'</span>'; }).join('')+'</div>':'')
          +'<div class="r4a-do"><button type="button" class="pri" data-fix>✨ Fix it for me</button></div></div>';
        out.querySelector('[data-fix]').onclick=function(){ jrun(card,'ask','Apply these fixes: '+(d.fix||[]).join('; ')+(d.missing&&d.missing.length?'. Work in these keywords where they are true: '+d.missing.join(', '):'')+'. Keep every fact.'); };
        return;
      }
      var list=(d.bullets||[]).map(function(x){ return String(x||'').replace(/^[\s•\-*]+/,'').trim(); }).filter(Boolean).slice(0,8);
      if(!list.length) throw new Error('empty');
      var addMode=had&&String(d.mode||'').toLowerCase()==='add';
      out.innerHTML='<div class="r4a-res">'+(d.note?'<div class="r4a-note">✨ '+esc(d.note)+'</div>':'')
        +'<ul class="r4a-bl">'+list.map(function(b,i){ return '<li><label><input type="checkbox" checked data-i="'+i+'"><span>'+esc(b).replace(/\[X\]/g,'<mark>[X]</mark>')+'</span></label></li>'; }).join('')+'</ul>'
        +((d.keywords||[]).length?'<div class="r4a-kw"><small>ATS keywords covered:</small>'+d.keywords.map(function(x){ return '<span>'+esc(x)+'</span>'; }).join('')+'</div>':'')
        +(list.some(function(b){ return /\[X\]/.test(b); })?'<div class="r4a-tip">Replace each <mark>[X]</mark> with your real number after adding.</div>':'')
        +(addMode?'<div class="r4a-do"><button type="button" class="pri" data-m="add">Add to my bullets</button><button type="button" class="gh" data-again>↻ Try again</button></div></div>'
          :'<div class="r4a-do"><button type="button" class="pri" data-m="replace">'+(had?'Use these':'Add these')+'</button>'+(had?'<button type="button" data-m="add">Add to mine</button>':'')+'<button type="button" class="gh" data-again>↻ Try again</button></div></div>');
      Array.prototype.forEach.call(out.querySelectorAll('[data-m]'),function(b){ b.onclick=function(){
        var pick=Array.prototype.filter.call(out.querySelectorAll('.r4a-bl input'),function(c){ return c.checked; }).map(function(c){ return list[+c.getAttribute('data-i')]; });
        if(!pick.length) return; jset(n,pick,b.getAttribute('data-m')); track('ask ai used '+kind);
        out.innerHTML='<div class="r4a-done">✓ Updated this job'+(pick.some(function(x){ return /\[X\]/.test(x); })?' — now replace each [X] with your real number':'')+'.</div>';
        jacts(card); setTimeout(function(){ if(out.querySelector('.r4a-done')) junfocus(card); },2600);
      }; });
      out.querySelector('[data-again]').onclick=function(){ jrun(card,kind,extra); };
    }).catch(function(){ out.innerHTML='<div class="r4a-err">The AI is busy right now — please try again in a moment.</div>'; });
  }


  /* ── Basic info: one section at a time (Quick start · About you · Contact · Links), like the other steps ── */
  var S1={on:null,built:false};
  var S1T={start:['📄','Upload resume'],you:['👤','About you'],contact:['📞','Contact'],links:['🔗','Links']};
  var S1O=['start','you','contact','links'];
  function s1val(id){ var e=$(id); return e?String(e.value||'').trim():''; }
  function s1done(k){
    if(k==='you') return !!(s1val('firstName')&&s1val('lastName')&&s1val('jobTitle'));
    if(k==='contact') return !!s1val('email');
    if(k==='links') return !!(s1val('linkedin')||s1val('github')||lkRead().length);
    return false;
  }
  function s1build(){
    var st=$('step1'), nav=st&&st.querySelector(':scope > .nav-buttons'); if(!st||!nav||S1.built) return S1.built;
    S1.built=true; st.classList.add('r4p-mode');
    var W={}; S1O.forEach(function(k){ var d=document.createElement('div'); d.className='r4p-sec'; d.setAttribute('data-k',k); W[k]=d; });
    var tabs=document.createElement('div'); tabs.id='r4pTabs'; tabs.setAttribute('role','tablist');
    var cnt=document.createElement('div'); cnt.id='r4pCount';
    var first=st.querySelector(':scope > .hero-upload-wrap')||st.querySelector(':scope > .prefill-section');
    st.insertBefore(tabs,first); st.insertBefore(cnt,first);
    S1O.forEach(function(k){ st.insertBefore(W[k],nav); });
    var grp=function(id){ var e=$(id); return e&&(e.closest('.form-grid-2')||e.closest('.form-group')); };
    var mv=function(el,k){ if(el&&el.parentNode) W[k].appendChild(el); };
    mv(st.querySelector(':scope > .hero-upload-wrap'),'start');
    mv(st.querySelector(':scope > .photo-section-label'),'you'); mv($('photoSection'),'you'); mv(grp('firstName'),'you');
    var jt=$('jobTitle'), jg=jt&&jt.closest('.form-group'); mv(jg,'you');
    mv(grp('email'),'contact');
    var li=$('linkedin'), lig=li&&li.closest('.form-group'), loc=grp('location'); mv(loc,'contact'); if(lig) W.links.appendChild(lig);
    var gh=$('github'); mv(gh&&gh.closest('.form-group'),'links'); lkBuild(W.links);
    /* GitHub import fills in your details, so it sits with the resume upload (it's an import, not a link) */
    var pf=st.querySelector(':scope > .prefill-section'); mv(pf,'start');
    if(pf){ var pt=pf.querySelector('.prefill-title'), pd=pf.querySelector('.prefill-desc'); if(pt) pt.textContent='Developer? Import from GitHub'; if(pd) pd.textContent='Fills in your name, location and links from your public GitHub profile.'; pf.classList.add('r4p-gh'); }
    nav.classList.add('r4p-orignav');
    var n2=document.createElement('div'); n2.id='r4pNav'; n2.className='nav-buttons r4n';
    n2.innerHTML='<button type="button" class="btn-secondary" id="r4pBack"></button><button type="button" class="btn-primary" id="r4pNext"></button>';
    st.insertBefore(n2,nav);
    $('r4pBack').onclick=function(){ var i=S1O.indexOf(S1.on); if(i>0) s1show(S1O[i-1]); };
    $('r4pNext').onclick=function(){ var i=S1O.indexOf(S1.on); if(i<S1O.length-1) s1show(S1O[i+1]); else s1finish(); };
    st.addEventListener('input',function(e){ if(e.target&&/^(firstName|lastName|jobTitle|email|linkedin|github)$/.test(e.target.id||'')) s1tabs(); });
    /* a successful upload fills the form → show "About you" so they can check it */
    var bar=$('uploadStatusBar'); if(bar){ try{ new MutationObserver(function(){ var t=String(bar.innerText||'').trim(); if(/^✓/.test(t)&&S1.on==='start'&&bar.style.display!=='none') setTimeout(function(){ s1show('you'); },900); }).observe(bar,{childList:true,subtree:true,characterData:true,attributes:true,attributeFilter:['style']}); }catch(e){} }
    S1.on=s1val('firstName')?'you':'start'; s1tabs();
    return true;
  }
  function s1finish(){
    var req=[['firstName','you'],['lastName','you'],['jobTitle','you'],['email','contact']];
    try{ goToStep(2); }catch(e){}
    setTimeout(function(){
      var st=$('step1'); if(!st||!st.classList.contains('active')) return;
      for(var i=0;i<req.length;i++){ if(!s1val(req[i][0])){ s1show(req[i][1]); var f=$(req[i][0]); setTimeout(function(){ try{ f.focus(); }catch(e){} },300); return; } }
    },80);
  }
  function s1show(k,noScroll){ S1.on=k; if(k==='links') lkRefresh(); s1tabs(); if(!noScroll) s1top(); track('basic '+k); }
  function s1tabs(){
    var box=$('r4pTabs'); if(!box) return; var i=S1O.indexOf(S1.on);
    box.innerHTML=S1O.map(function(k){ var d=s1done(k)&&k!==S1.on; return '<button type="button" role="tab" data-k="'+k+'" class="r4s-tab'+(k===S1.on?' on':'')+(d?' done':'')+'" aria-selected="'+(k===S1.on)+'"><i>'+(d?'✓':S1T[k][0])+'</i>'+S1T[k][1]+'</button>'; }).join('');
    Array.prototype.forEach.call(box.querySelectorAll('button'),function(b){ b.onclick=function(){ s1show(b.getAttribute('data-k')); }; });
    var on=box.querySelector('.on'); if(on) try{ box.scrollLeft=Math.max(0,on.offsetLeft-(box.clientWidth-on.offsetWidth)/2); }catch(e){}
    Array.prototype.forEach.call(document.querySelectorAll('#step1 > .r4p-sec'),function(s){ s.classList.toggle('on',s.getAttribute('data-k')===S1.on); });
    $('r4pCount').textContent='Section '+(i+1)+' of '+S1O.length;
    var bk=$('r4pBack'), nx=$('r4pNext');
    bk.style.display=i>0?'':'none'; if(i>0) bk.innerHTML=lbl('Back','← '+S1T[S1O[i-1]][1]);
    nx.innerHTML=lbl('Next',(i<S1O.length-1?S1T[S1O[i+1]][1]:'Experience')+' →');
    nx.style.gridColumn=i>0?'':'2';   /* stays on the right when there is no Back */
    var sec=$('mhdrSection'); if(sec&&curStep()===1){ sec.textContent=S1T[S1.on][1]; }
  }
  function s1top(){
    try{
      var t=$('r4pTabs'); if(!t) return; var m=$('main');
      if(getComputedStyle(document.body).position==='fixed'&&m){ var mr=m.getBoundingClientRect(), tr=t.getBoundingClientRect(); m.scrollTo({top:Math.max(0,m.scrollTop+tr.top-mr.top-16),behavior:'smooth'}); return; }
      var hdr=$('mobileHeader'), off=hdr&&getComputedStyle(hdr).display!=='none'?hdr.getBoundingClientRect().bottom:0;
      var r=t.getBoundingClientRect(); if(r.top<off+4||r.top>window.innerHeight*0.5) window.scrollTo({top:Math.max(0,window.scrollY+r.top-off-12),behavior:'smooth'});
    }catch(e){}
  }


  /* ── other links (portfolio, website, Behance…) — kept in a "Links" section, so every design shows them ── */
  var LTYPES=['Portfolio','Personal website','Behance','Dribbble','Medium','Kaggle','Stack Overflow','YouTube','Other'];
  function lkCard(){ var hit=null; Array.prototype.forEach.call(document.querySelectorAll('#customSectionEntries .entry-card[id^="custom-"]'),function(c){ var n=c.id.slice(7), t=$('custom-title-'+n); if(t&&/^links$/i.test(String(t.value||'').trim())) hit=c; }); return hit; }
  function lkRead(){
    var c=lkCard(); if(!c) return [];
    var el=$('custom-content-'+c.id.slice(7)); if(!el) return [];
    /* read line by line from the markup (the section is usually hidden, where innerText loses the line breaks) */
    var lines=el.children.length?Array.prototype.map.call(el.children,function(c){ return c.textContent||''; }):String(el.textContent||'').split(/\n+|(?=•)/);
    return lines.map(function(l){ l=l.replace(/^[\s•\-*]+/,'').trim(); if(!l) return null;
      var m=l.match(/^([^:]{2,24}):\s*(\S.*)$/); return m&&!/^https?$/i.test(m[1])?{t:m[1].trim(),u:m[2].trim()}:{t:'Other',u:l}; }).filter(Boolean);
  }
  function lkWrite(list){
    list=list.filter(function(x){ return x.u; });
    var html=list.map(function(x){ return '<div>• '+esc(x.t)+': '+esc(x.u)+'</div>'; }).join(''), c=lkCard();
    if(!c){ if(!list.length) return; try{ addCustomSection('Links',html); }catch(e){} c=lkCard(); if(c) lkHide(c); lkSoon(); return; }
    lkHide(c);
    var n=c.id.slice(7), el=$('custom-content-'+n);
    if(!list.length){ var rm=c.querySelector('.entry-remove'); if(rm) rm.click(); else c.remove(); return; }
    if(el&&el.innerHTML!==html){ el.innerHTML=html; try{ el.dispatchEvent(new Event('input',{bubbles:true})); }catch(e){} }
    try{ if(typeof markNeedsRegen==='function') markNeedsRegen(); }catch(e){}
    try{ if(typeof updatePreview==='function') updatePreview(); }catch(e){}
    lkSoon();
  }
  var lkT=0;
  function lkSave(){ clearTimeout(lkT); lkT=setTimeout(function(){ var box=$('r4lRows'); if(!box) return;
    lkWrite(Array.prototype.map.call(box.querySelectorAll('.r4l-row'),function(r){ return {t:r.querySelector('select').value,u:String(r.querySelector('input').value||'').trim().replace(/^https?:\/\//i,'')}; })); },400); }
  function lkRow(box,x){
    var r=document.createElement('div'); r.className='r4l-row';
    r.innerHTML='<select aria-label="Link type">'+LTYPES.map(function(t){ return '<option'+(x&&x.t===t?' selected':'')+'>'+t+'</option>'; }).join('')+(x&&LTYPES.indexOf(x.t)<0?'<option selected>'+esc(x.t)+'</option>':'')+'</select>'
      +'<input type="text" inputmode="url" autocapitalize="off" autocorrect="off" spellcheck="false" placeholder="e.g. behance.net/yourname" value="'+esc(x?x.u:'')+'">'
      +'<button type="button" class="r4l-x" aria-label="Remove link">✕</button>';
    r.querySelector('input').addEventListener('input',lkSave); r.querySelector('select').addEventListener('change',lkSave);
    r.querySelector('.r4l-x').onclick=function(){ r.remove(); lkSave(); track('link remove'); };
    box.appendChild(r); return r;
  }
  function lkBuild(sec){
    if($('r4lBox')) return;
    var w=document.createElement('div'); w.id='r4lBox';
    w.innerHTML='<div class="r4l-h">Other links <span>(optional)</span></div><p class="r4l-p">Portfolio, personal website, Behance, Kaggle… They show at the top of your resume, next to your LinkedIn and GitHub.</p><div id="r4lRows"></div><button type="button" class="r4l-add">+ Add another link</button>';
    sec.appendChild(w);
    var box=$('r4lRows'); lkRead().forEach(function(x){ lkRow(box,x); });
    w.querySelector('.r4l-add').onclick=function(){ var r=lkRow(box,null); try{ r.querySelector('input').focus(); }catch(e){} track('link add'); };
  }
  /* the Links entry is storage only: never its own section, never listed under More sections */
  function lkHide(c){
    if(!c) return; c.classList.add('r4l-card');
    var cb=c.querySelector('input[type="checkbox"]'); if(cb&&cb.checked){ cb.checked=false; try{ cb.dispatchEvent(new Event('change',{bubbles:true})); }catch(e){} }
  }
  var GLOBE='<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><path d="M2 12h20M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/></svg>';
  /* add the links to the header contact line, after LinkedIn and GitHub, on every rendered resume */
  function lkHead(page){
    var row=page.querySelector('.r-contact'); if(!row) return;
    var list=lkRead().filter(function(x){ return x.u; }), sig=list.map(function(x){ return x.u; }).join('|');
    if(row.getAttribute('data-r4l')===sig&&(!sig||row.querySelector('.r4l-ci'))) return;
    Array.prototype.forEach.call(row.querySelectorAll('.r4l-ci,.r4l-sep'),function(n){ n.remove(); });
    row.setAttribute('data-r4l',sig); if(!list.length) return;
    var cis=row.querySelectorAll('.r-ci'), last=cis[cis.length-1], sep=row.querySelector('.r-sep');
    var svg=last&&last.querySelector('svg'), w=svg?(svg.getAttribute('width')||'12'):'12';
    list.forEach(function(x){
      if(last){ var sp=document.createElement('span'); sp.className=(sep?sep.className:'r-sep')+' r4l-sep'; sp.textContent=sep?sep.textContent:'·'; row.appendChild(document.createTextNode(' ')); row.appendChild(sp); row.appendChild(document.createTextNode(' ')); }
      var ci=document.createElement('span'); ci.className='r-ci r4l-ci';
      var url=/^https?:\/\//i.test(x.u)?x.u:'https://'+x.u;
      ci.innerHTML=GLOBE.replace(/width="12" height="12"/,'width="'+w+'" height="'+w+'"')+'<a href="'+esc(url)+'" target="_blank">'+esc(x.u.replace(/^https?:\/\//i,'').replace(/\/$/,''))+'</a>';
      if(svg){ var ns=ci.querySelector('svg'); ns.setAttribute('class',svg.getAttribute('class')||''); ns.setAttribute('style',svg.getAttribute('style')||''); }
      row.appendChild(ci); last=ci;
    });
  }
  var placing=false;
  function lkPlaceAll(){ if(placing) return; placing=true; try{ var c=lkCard(); if(c) lkHide(c); Array.prototype.forEach.call(document.querySelectorAll('.resume-a4-page'),lkHead); }catch(e){} placing=false; }
  var plT=0; function lkSoon(){ clearTimeout(plT); plT=setTimeout(lkPlaceAll,30); }
  try{ new MutationObserver(function(ms){ if(placing) return; for(var i=0;i<ms.length;i++){ var a=ms[i].addedNodes; for(var j=0;j<a.length;j++){ var x=a[j]; if(x.nodeType===1&&!(x.classList&&(x.classList.contains('r4l-ci')||x.classList.contains('r4l-sep')))&&(x.classList.contains('resume-a4-page')||x.querySelector&&x.querySelector('.resume-a4-page')||x.closest&&x.closest('.resume-a4-page'))){ lkSoon(); return; } } } }).observe(document.body,{childList:true,subtree:true}); }catch(e){}
  function lkRefresh(){ var box=$('r4lRows'); if(!box) return; if(box.contains(document.activeElement)) return; box.innerHTML=''; lkRead().forEach(function(x){ lkRow(box,x); }); }


  /* ── Generate step: once the resume exists, its tools come in tabs like the other steps.
       Nothing is moved (the page's own layout code keeps arranging the blocks); a tab only
       hides the blocks that belong to the other tabs, so every existing button keeps working.
       The tabs follow the order people actually work in: review → tailor → ATS → download → next.
       Each tool appears in the step where it is needed (the resume itself in Review and Download). ── */
  var G8={on:'review',built:false};
  var G8T=[['review','✏️','Review & edit'],['tailor','🎯','Tailor to a job'],['ats','✅','ATS check'],['download','⬇️','Download'],['next','🚀','Next steps']];
  var G8I={review:'Check every line — tap any text on your resume to change it. For bigger changes, chat with Resume AI.',
    tailor:'Applying for a specific job? Paste the job ad to see which keywords you’re missing, and use the tips for your role.',
    ats:'See how applicant-tracking systems read your resume, and fix what’s weak in one tap.',
    download:'Happy with it? Download the PDF, share a link, get a Word file or write a cover letter.',
    next:'Put your resume to work: job alerts, a sharper LinkedIn, interview practice and more.'};
  var G8M={review:['pageCountStrip','r4uFsRow','pageAdvisorPanel','sumCard','editHint','r4tn','editBadge','@res','r4uAskBar'],
    tailor:['_r4uJdTailorBar','r4rCoach','@res'], ats:['_r4uRoastBar','atsScoreCard','@res'],
    download:['@res','@bar','clSection'], next:['_r4uNextBar','portfolioBanner','@res']};
  function g8el(k){ if(k==='@bar'){ var st=$('step8'); return st?st.querySelector('.resume-bar'):null; } if(k==='@res'){ var ro=$('resumeOutput'); return ro&&ro.parentElement&&!/^(s8|step)/.test(ro.parentElement.id||'')?ro.parentElement:ro; } return $(k); }
  function g8ready(){ return !!document.querySelector('#resumeOutput .resume-a4-page'); }
  function g8build(){
    if(G8.built) return; var st=$('step8'); if(!st) return; G8.built=true;
    var tabs=document.createElement('div'); tabs.id='r4gTabs'; tabs.setAttribute('role','tablist');
    var nav=document.createElement('div'); nav.id='r4gNav'; nav.className='nav-buttons r4n';
    nav.innerHTML='<button type="button" class="btn-secondary" id="r4gBack"></button><button type="button" class="btn-primary" id="r4gNext"></button>';
    var intro=document.createElement('div'); intro.id='r4gIntro';
    st.appendChild(tabs); st.appendChild(intro); st.appendChild(nav);
    $('r4gBack').onclick=function(){ var i=g8i(); if(i>0) g8show(G8T[i-1][0]); else { try{ goToStep(7); }catch(e){} } };
    $('r4gNext').onclick=function(){ var i=g8i(); if(i<G8T.length-1) g8show(G8T[i+1][0]); };
    /* generating again: show the new resume */
    st.addEventListener('click',function(e){ var t=e.target; if(t.closest&&t.closest('#generateBtn')){ G8.gen=Date.now(); g8show('review',true); } },true);
    /* anything that scrolls to a block in another tab (e.g. the Cover letter tile) opens that tab first */
    var siv=Element.prototype.scrollIntoView;
    if(!siv.__r4g){ var w=function(){ try{ var h=this.closest&&this.closest('[data-r4g]'); if(h&&h.classList.contains('r4g-off')){ g8show(String(h.getAttribute('data-r4g')).split(' ')[0],true); } }catch(e){} return siv.apply(this,arguments); }; w.__r4g=1; Element.prototype.scrollIntoView=w; }
    try{ new MutationObserver(function(){ clearTimeout(G8.t); G8.t=setTimeout(g8apply,60); }).observe(st,{childList:true,subtree:true}); }catch(e){}
    setInterval(function(){ if(st.classList.contains('active')) g8apply(); },1500);
  }
  function g8i(){ for(var i=0;i<G8T.length;i++) if(G8T[i][0]===G8.on) return i; return 0; }
  function g8show(k,quiet){ if(G8.on===k){ g8apply(); return; } G8.on=k; G8.quiet=Date.now()+900; g8apply(); if(!quiet){ g8top(); track('generate tab '+k); } }
  function g8apply(){
    var st=$('step8'); if(!st||!G8.built) return;
    var ready=g8ready(), tabs=$('r4gTabs'), nav=$('r4gNav'), intro=$('r4gIntro');
    /* keep the tab bar right under Back / Generate, and the tab nav at the very end */
    var top=st.querySelector(':scope > .nav-buttons:not(#r4gNav)')||st.querySelector('.nav-buttons:not(#r4gNav)');
    if(top&&top.parentNode===st&&top.nextElementSibling!==tabs) st.insertBefore(tabs,top.nextElementSibling);
    if(tabs.nextElementSibling!==intro) st.insertBefore(intro,tabs.nextElementSibling);
    if(st.lastElementChild!==nav) st.appendChild(nav);
    tabs.hidden=!ready; nav.hidden=!ready; intro.hidden=!ready;
    document.documentElement.setAttribute('data-r4g',ready?G8.on:'');
    var mem={}; Object.keys(G8M).forEach(function(k){ G8M[k].forEach(function(id){ (mem[id]=mem[id]||[]).push(k); }); });
    Object.keys(mem).forEach(function(id){ var e=g8el(id); if(!e) return; var tl=mem[id].join(' ');
      if(e.getAttribute('data-r4g')!==tl) e.setAttribute('data-r4g',tl);
      var off=ready&&mem[id].indexOf(G8.on)<0; if(e.classList.contains('r4g-off')!==off) e.classList.toggle('r4g-off',off); });
    g8coach();
    if(!ready) return;
    g8watch();
    var i=g8i(), done={}; G8.seen=G8.seen||{}; G8.seen[G8.on]=1;
    G8T.forEach(function(t,j){ if(j<i&&G8.seen[t[0]]) done[t[0]]=1; });
    var ih='<b>Step '+(i+1)+' of '+G8T.length+'</b><span>'+esc(G8I[G8.on])+'</span>'; if(intro.innerHTML!==ih) intro.innerHTML=ih;
    var html=G8T.map(function(t){ var on=t[0]===G8.on; return '<button type="button" role="tab" data-k="'+t[0]+'" class="r4s-tab'+(on?' on':'')+(done[t[0]]&&!on?' done':'')+'" aria-selected="'+on+'"><i>'+(done[t[0]]&&!on?'✓':t[1])+'</i>'+t[2]+'</button>'; }).join('');
    if(tabs.getAttribute('data-h')!==html){ tabs.setAttribute('data-h',html); tabs.innerHTML=html;
      Array.prototype.forEach.call(tabs.querySelectorAll('button'),function(b){ b.onclick=function(){ g8show(b.getAttribute('data-k')); }; });
      var on=tabs.querySelector('.on'); if(on) try{ tabs.scrollLeft=Math.max(0,on.offsetLeft-(tabs.clientWidth-on.offsetWidth)/2); }catch(e){} }
    var bk=$('r4gBack'), nx=$('r4gNext');
    var bh=lbl('Back','← '+(i>0?G8T[i-1][2]:'Details')); if(bk.innerHTML!==bh) bk.innerHTML=bh;
    if(i<G8T.length-1){ var nh=lbl('Next',G8T[i+1][2]+' →'); if(nx.innerHTML!==nh) nx.innerHTML=nh; nx.hidden=false; } else nx.hidden=true;
    var sec=$('mhdrSection'); if(sec&&curStep()===8&&sec.textContent!==G8T[i][2]) sec.textContent=G8T[i][2];
  }
  function g8coach(){
    var c=$('r4rCoach')||G8.coach; if(!c) return; G8.coach=c;
    var side=$('s8Side'), st=$('step8');
    if(side){ var jd=$('_r4uJdTailorBar'); if(c.parentNode!==side){ if(jd&&jd.parentNode===side) side.insertBefore(c,jd.nextSibling); else side.appendChild(c); } }
    else if(!document.body.contains(c)||(c.parentNode&&c.parentNode.id==='s8Side')){ var sum=$('sumCard'); if(sum&&sum.parentNode) sum.parentNode.insertBefore(c,sum); else if(st) st.insertBefore(c,$('r4gNav')); }
  }
  /* changes made by any tool show at once: glow the resume; on phones offer a jump to it */
  function g8sig(){ var pg=document.querySelector('#resumeOutput .resume-a4-page'); if(!pg) return ''; var t=pg.textContent||''; var h=0; for(var i=0;i<t.length;i++){ h=(h*31+t.charCodeAt(i))|0; } return t.length+':'+h+':'+(typeof currentTemplate!=='undefined'?currentTemplate:''); }
  function g8watch(){
    /* generating has finished (button usable again): stop treating the next render as the new resume */
    var gb=$('generateBtn'); if(G8.gen&&gb&&!gb.disabled&&Date.now()-G8.gen>3000){ G8.gen=0; G8.quiet=Date.now()+1500; G8.sig=g8sig(); }
    var ro=$('resumeOutput'); if(!ro||ro.__r4g) return; ro.__r4g=1; G8.sig=g8sig(); G8.gen=0;
    try{ new MutationObserver(function(){ clearTimeout(G8.wt); G8.wt=setTimeout(function(){
      var sg=g8sig(); if(!sg||sg===G8.sig){ G8.sig=sg||G8.sig; return; } var first=!G8.sig; G8.sig=sg;
      var gb=$('generateBtn'); if(gb&&gb.disabled) return;                       /* still generating */
      if(G8.gen){ G8.gen=0; G8.quiet=Date.now()+1500; G8.sig=sg; return; }         /* the freshly generated resume */
      if(first||Date.now()<(G8.quiet||0)) return; var st=$('step8'); if(!st||!st.classList.contains('active')) return;
      g8changed(); },450); }).observe(ro,{childList:true,subtree:true,characterData:true}); }catch(e){}
  }
  function g8changed(){
    var box=g8el('@res'), pg=document.querySelector('#resumeOutput .resume-a4-page'); if(!box||!pg) return;
    pg.classList.remove('r4g-upd'); void pg.offsetWidth; pg.classList.add('r4g-upd'); track('resume updated in '+G8.on);
    var r=pg.getBoundingClientRect(), vh=window.innerHeight||800;
    if(r.top>vh-120||r.bottom<120){
      var pl=$('r4gPill'); if(!pl){ pl=document.createElement('button'); pl.type='button'; pl.id='r4gPill'; document.body.appendChild(pl);
        pl.onclick=function(){ pl.classList.remove('on'); try{ pg=document.querySelector('#resumeOutput .resume-a4-page'); pg.scrollIntoView({block:'start',behavior:'smooth'}); }catch(e){} }; }
      pl.textContent='✓ Resume updated — See it ↓'; pl.classList.add('on'); clearTimeout(G8.pt); G8.pt=setTimeout(function(){ pl.classList.remove('on'); },5000);
    }
  }
  function g8top(){
    try{
      var t=$('r4gTabs'); if(!t) return; var m=$('main');
      if(getComputedStyle(document.body).position==='fixed'&&m){ var mr=m.getBoundingClientRect(), tr=t.getBoundingClientRect(); m.scrollTo({top:Math.max(0,m.scrollTop+tr.top-mr.top-16),behavior:'smooth'}); return; }
      var hdr=$('mobileHeader'), off=hdr&&getComputedStyle(hdr).display!=='none'?hdr.getBoundingClientRect().bottom:0;
      var r=t.getBoundingClientRect(); if(r.top<off+4||r.top>window.innerHeight*0.5) window.scrollTo({top:Math.max(0,window.scrollY+r.top-off-12),behavior:'smooth'});
    }catch(e){}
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
    s1build(); g8build();
    /* one Resume AI: on the Experience step the floating "Ask Resume AI" opens the helper of the job on screen */
    document.addEventListener('click',function(e){
      var f=e.target&&e.target.closest&&e.target.closest('#r4uFab'); if(!f) return;
      var st=$('step2'); if(!st||!st.classList.contains('active')||!JB.on||!document.body.contains(JB.on)) return;
      var w=JB.on.querySelector('.r4a'); if(!w) return;
      e.preventDefault(); e.stopImmediatePropagation();
      var b=w.querySelector('.r4a-btn'); if(b&&w.querySelector('.r4a-p').hidden) b.click();
      setTimeout(function(){ try{ w.scrollIntoView({block:'center',behavior:'smooth'}); }catch(_){} var i=w.querySelector('.r4a-ask input'); if(i&&window.innerWidth>=769) try{ i.focus({preventScroll:true}); }catch(_){} },60);
      track('fab → job helper');
    },true);
    jbuild();
    return true;
  }
  var tries=0;
  (function boot(){ if(init()) return; if(++tries<100) setTimeout(boot,150); })();
})();
