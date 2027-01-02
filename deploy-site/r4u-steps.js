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
    +'#r4gTabs[hidden],#r4gIntro[hidden],#r4gEdit[hidden],#r4gNav[hidden],#r4gHead[hidden],#r4gNav button[hidden]{display:none!important}'
    /* sticky step bar: 5 numbered steps joined by a line */
    +'#r4gTabs{position:static;margin:16px 0 0;padding:10px 0 8px;border-bottom:1px solid rgba(120,90,50,.12)}'
    +'#r4gTabs .r4g-row{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));max-width:560px;margin:0 auto}'
    +'#r4gTabs .r4g-st{position:relative;display:flex;flex-direction:column;align-items:center;gap:4px;padding:0 2px;border:0;background:none;font:inherit;cursor:pointer;color:#78716c;min-width:0}'
    +'#r4gTabs .r4g-st+.r4g-st::before{content:"";position:absolute;top:14px;right:calc(50% + 17px);width:calc(100% - 34px);height:2px;border-radius:2px;background:#e7e0d4}'
    +'#r4gTabs .r4g-st.past::before,#r4gTabs .r4g-st.on::before{background:#f59e0b}'
    +'#r4gTabs .r4g-st .n{width:30px;height:30px;border-radius:50%;display:grid;place-items:center;font-size:.82rem;font-weight:800;background:#fff;border:2px solid #e2dacb;color:#78716c;box-sizing:border-box;transition:background .2s,border-color .2s}'
    +'#r4gTabs .r4g-st .l{font-size:.74rem;font-weight:700;max-width:100%;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}'
    +'#r4gTabs .r4g-st.done .n{background:#16a34a;border-color:#16a34a;color:#fff}#r4gTabs .r4g-st.done .l{color:#15803d}'
    +'#r4gTabs .r4g-st.on .n{background:#ea580c;border-color:#ea580c;color:#fff;box-shadow:0 0 0 4px rgba(234,88,12,.16)}#r4gTabs .r4g-st.on .l{color:#9a3412}'
    +'#r4gTabs .r4g-st:hover .n{border-color:#f59e0b}#r4gTabs .r4g-st:focus-visible{outline:2px solid #b45309;outline-offset:2px;border-radius:8px}'
    /* step card header */
    +'#r4gIntro{margin:18px 0 12px}#r4gIntro .ey{display:block;font-size:.72rem;font-weight:800;letter-spacing:.07em;text-transform:uppercase;color:#c2410c}'
    +'#r4gIntro h3{margin:3px 0 4px;font-size:1.3rem;line-height:1.25;color:var(--text,#1c1917);text-wrap:balance}#r4gIntro p{margin:0;font-size:.9rem;line-height:1.5;color:var(--muted,#57534e);max-width:62ch}'
    /* review: edit-your-details card */
    +'#r4gEdit{margin:0 0 14px;padding:18px;border:1px solid #ece4d8;border-radius:20px;background:var(--card-bg,#fff);box-shadow:0 1px 2px rgba(40,30,10,.04),0 14px 30px -26px rgba(120,60,10,.45)}'
    +'#r4gEdit .eh{display:flex;gap:12px;align-items:flex-start}'
    +'#r4gEdit .ei{flex:none;width:42px;height:42px;border-radius:13px;display:grid;place-items:center;background:linear-gradient(135deg,#fb923c,#ea580c);color:#fff;box-shadow:0 8px 16px -10px rgba(234,88,12,.9)}#r4gEdit .ei svg{width:20px;height:20px}'
    +'#r4gEdit .eh b{display:block;font-size:1.02rem;color:var(--text,#1c1917);letter-spacing:-.01em}#r4gEdit .eh small{display:block;margin-top:3px;font-size:.82rem;color:var(--muted,#6b7280);line-height:1.45}'
    +'#r4gEdit .ec{display:grid;grid-template-columns:1fr;gap:0;margin-top:14px;border:1px solid #f0e8dc;border-radius:16px;overflow:hidden;background:#fffdfa}'
    +'#r4gEdit .ec button{display:flex;align-items:center;gap:12px;width:100%;min-width:0;padding:11px 12px 11px 11px;border:0;border-top:1px solid #f0e8dc;background:none;font:inherit;text-align:left;cursor:pointer;transition:background .15s}'
    +'#r4gEdit .ec button:first-child{border-top:0}'
    +'#r4gEdit .ec button:hover{background:#fff7ed}#r4gEdit .ec button:focus-visible{outline:2px solid #b45309;outline-offset:-2px}'
    +'#r4gEdit .ri{flex:none;width:36px;height:36px;border-radius:11px;display:grid;place-items:center;background:#fff1e4;color:#ea580c}#r4gEdit .ri svg{width:18px;height:18px}'
    +'#r4gEdit .rt{flex:1;min-width:0;display:flex;flex-direction:column;gap:1px}'
    +'#r4gEdit .rt b{font-size:.9rem;font-weight:750;color:#1c1917;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}'
    +'#r4gEdit .rt small{font-size:.76rem;color:#78716c;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}'
    +'#r4gEdit .ec button.empty .ri{background:#f5f2ed;color:#a8a29e}#r4gEdit .ec button.empty .rt small{color:#b45309}'
    +'#r4gEdit .rc{flex:none;width:16px;height:16px;color:#c9b8a2;transition:transform .15s}#r4gEdit .ec button:hover .rc{transform:translateX(2px);color:#ea580c}'
    +'@media(min-width:769px){#r4gEdit .ec{grid-template-columns:1fr 1fr;column-gap:0}'
      +'#r4gEdit .ec button{border-top:1px solid #f0e8dc}#r4gEdit .ec button:nth-child(-n+2){border-top:0}#r4gEdit .ec button:nth-child(odd){border-right:1px solid #f0e8dc}}'
    /* phone: a compact 2-column grid of tiles, not a full-height list */
    +'@media(max-width:768px){#r4gEdit{padding:14px 14px 12px}#r4gEdit .ei{width:34px;height:34px;border-radius:11px}#r4gEdit .ei svg{width:17px;height:17px}'
      +'#r4gEdit .eh{align-items:center;gap:10px}#r4gEdit .eh small .x{display:none}'
      +'#r4gEdit .ec{grid-template-columns:1fr 1fr;gap:8px;margin-top:12px;border:0;border-radius:0;overflow:visible;background:none}'
      +'#r4gEdit .ec button{gap:8px;padding:9px 9px;border:1px solid #f0e8dc!important;border-radius:12px;background:#fffdfa}'
      +'#r4gEdit .ec button:hover{background:#fff7ed}#r4gEdit .ec button:active{transform:scale(.98)}'
      +'#r4gEdit .ri{width:28px;height:28px;border-radius:9px}#r4gEdit .ri svg{width:15px;height:15px}'
      +'#r4gEdit .rt b{font-size:.8rem;line-height:1.2;white-space:normal;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical}#r4gEdit .rt small{font-size:.7rem}#r4gEdit .rc{display:none}'
      +'#r4gEdit .ec button.empty .rt small{font-size:0}#r4gEdit .ec button.empty .rt small::after{content:"Optional";font-size:.7rem}'
      +'#r4gEdit .ec button:last-child:nth-child(odd){grid-column:1/-1}}'
    +'@media(max-width:360px){#r4gEdit .ri{display:none}#r4gEdit .ec button{padding:9px 10px}}'
    /* Back / Next sit right after the step tools, above the resume */
    /* Back / Next always sit at the bottom of the screen (they used to move up and down with the content) */
    +'#step1>.nav-buttons,#step2>.nav-buttons,#r4sDet .r4s-nav,#r4gNav{position:sticky!important;bottom:calc(-1 * var(--r4mpb,64px));z-index:40;background:rgba(250,250,247,.95);-webkit-backdrop-filter:blur(8px);backdrop-filter:blur(8px);border-top:1px solid #ece6dc;box-shadow:0 -10px 24px -18px rgba(60,40,10,.35);padding:12px 0!important;margin-bottom:0!important}'
    +'@media(max-width:768px){#step1>.nav-buttons,#step2>.nav-buttons,#r4sDet .r4s-nav,#r4gNav{bottom:0;padding:10px 0 calc(10px + env(safe-area-inset-bottom,0px))!important;margin-bottom:0!important}}'
    +'@media(min-width:769px){html.r4g-ready #aiChatCta{bottom:calc(var(--r4navh,78px) + 16px)!important}html.r4-navpin #main{padding-bottom:0!important}}'
    +'html.r4-navpin #r4uFab,html.r4-navpin #r4uFab.up{bottom:calc(var(--r4navh,78px) + 14px + env(safe-area-inset-bottom,0px))!important}'
    /* phones: a fixed bar at the bottom of the screen (the page footer below the form would otherwise lift it) */
    +'@media(max-width:768px){html.r4-navpin #step1>.nav-buttons,html.r4-navpin #step2>.nav-buttons,html.r4-navpin #r4sDet .r4s-nav,html.r4-navpin #r4gNav{position:fixed!important;left:0;right:0;bottom:0;z-index:9000;margin:0!important;padding:10px 16px calc(10px + env(safe-area-inset-bottom,0px))!important}'
    /* phones: the pinned bar is solid (a 95% see-through blur showed the page behind as a grey smudge),
       and a lone Next button (no Back yet) spans the whole bar instead of leaving the left half empty */
    +'@media(max-width:768px){html.r4-navpin #step1>.nav-buttons,html.r4-navpin #step2>.nav-buttons,html.r4-navpin #r4sDet .r4s-nav,html.r4-navpin #r4gNav{background:#fafaf7!important;-webkit-backdrop-filter:none!important;backdrop-filter:none!important}'
    +'.r4n.r4-solo>.btn-primary{grid-column:1 / -1!important}}'
      +'html.r4-navpin #main{padding-bottom:calc(var(--r4navh,84px) + 16px)!important}html.r4-navpin #r4lnCard{bottom:calc(var(--r4navh,84px) + 12px)!important}html.r4-navpin #_buildStamp{bottom:calc(var(--r4navh,84px) + 4px)!important}}'
    +'#r4gEd .estep{display:flex;align-items:center;gap:12px;width:100%;box-sizing:border-box;margin:0 0 14px;padding:10px 10px 10px 10px;border-radius:16px;border:1px solid #fed7aa;background:linear-gradient(120deg,#fff 0%,#fff7ed 55%,#ffedd5 100%);color:#7c2d12;font-family:inherit;line-height:1.25;cursor:pointer;text-align:left;box-shadow:0 1px 2px rgba(124,45,18,.06),0 8px 20px -14px rgba(234,88,12,.55);transition:transform .16s ease,box-shadow .16s ease,border-color .16s ease;-webkit-tap-highlight-color:transparent}'
    +'#r4gEd .estep .esi{flex:none;width:40px;height:40px;border-radius:12px;display:grid;place-items:center;background:linear-gradient(135deg,#fb923c,#ea580c);color:#fff;box-shadow:0 6px 14px -8px rgba(234,88,12,.95),inset 0 1px 0 rgba(255,255,255,.25)}#r4gEd .estep .esi svg{width:20px;height:20px}'
    +'#r4gEd .estep .est{display:flex;flex-direction:column;gap:3px;min-width:0;flex:1 1 auto}'
    +'#r4gEd .estep .est b{font-size:.92rem;font-weight:800;color:#431407;letter-spacing:-.01em}#r4gEd .estep .est b em{font-style:normal;color:#c2410c}'
    +'#r4gEd .estep .est small{font-size:.74rem;font-weight:600;color:#9a6b4f}'
    +'#r4gEd .estep .esa{flex:none;width:32px;height:32px;border-radius:50%;display:grid;place-items:center;background:#fff;color:#ea580c;box-shadow:inset 0 0 0 1px #fed7aa;transition:transform .2s ease,background .2s ease,color .2s ease}#r4gEd .estep .esa svg{width:16px;height:16px}'
    +'#r4gEd .estep:hover{border-color:#fdba74;box-shadow:0 1px 2px rgba(124,45,18,.06),0 12px 26px -14px rgba(234,88,12,.7)}#r4gEd .estep:hover .esa{transform:translateX(3px);background:#ea580c;color:#fff;box-shadow:none}'
    +'#r4gEd .estep:active{transform:scale(.985)}#r4gEd .estep:focus-visible{outline:2px solid #ea580c;outline-offset:2px}'
    +'@media(prefers-reduced-motion:reduce){#r4gEd .estep,#r4gEd .estep .esa{transition:none}#r4gEd .estep:hover .esa{transform:none}}'
    +'#r4gNav{margin:18px 0 10px}#r4gNav.r4g-last{grid-template-columns:minmax(0,260px)!important}#r4gNav.r4g-last>#r4gBack{grid-column:1!important}'
    +'@media(max-width:768px){#r4gNav.r4g-last{grid-template-columns:1fr!important}}'
    +'#r4gHead{display:flex;align-items:center;gap:12px;margin:18px 0 10px}'
    +'#r4gHead .hi{flex:none;width:40px;height:40px;border-radius:12px;display:grid;place-items:center;background:#fff1e4;color:#ea580c}#r4gHead .hi svg{width:20px;height:20px}'
    +'#r4gHead .ht{flex:1;min-width:0;display:flex;flex-direction:column;gap:3px}'
    +'#r4gHead .ht b{font-size:1.08rem;line-height:1.2;letter-spacing:-.01em;color:var(--text,#1c1917)}'
    +'#r4gHead .hm{display:flex;align-items:center;flex-wrap:wrap;gap:4px 10px;font-size:.76rem;color:var(--muted,#78716c);line-height:1.3}'
    +'#r4gHead .lv{display:inline-flex;align-items:center;gap:5px;font-weight:700;color:#15803d}'
    +'#r4gHead .lv i{width:7px;height:7px;border-radius:50%;background:#22c55e;box-shadow:0 0 0 3px rgba(34,197,94,.18);animation:r4gLive 2.4s ease-in-out infinite}'
    +'@keyframes r4gLive{50%{box-shadow:0 0 0 5px rgba(34,197,94,.06)}}'
    +'#r4gHead .tp{position:relative;padding-left:10px}#r4gHead .tp::before{content:"";position:absolute;left:0;top:50%;width:3px;height:3px;margin-top:-1.5px;border-radius:50%;background:#c9bba8}'
    +'#r4gHead .tp-t{display:none}'
    /* page view: the live resume stays laid out (download, autosave, tools use it) but is covered by the pages */
    +'html.r4pv-on body:not(.pdf-printing):not(.ios-print-mode) #resumeOutput{height:var(--r4pvH)!important;min-height:0!important;max-height:none!important;overflow:hidden!important}'
    +'html.r4pv-on body:not(.pdf-printing):not(.ios-print-mode) #resumeOutput>*:not(.r4u-wm){opacity:0!important;pointer-events:none!important}'
    /* the preview watermark stays on top of the pages */
    +'html.r4pv-on body:not(.pdf-printing):not(.ios-print-mode) #resumeOutput>.r4u-wm{opacity:0!important;pointer-events:none!important}'
    /* the pages sit on a soft grey desk, like a PDF viewer, so white pages stand out on a white screen */
    +'html.r4pv-on body:not(.pdf-printing):not(.ios-print-mode) #resumeOutput{background:#eeebe5!important;border:1px solid #e4dfd6!important;border-radius:16px!important;padding:24px!important;box-sizing:border-box!important;box-shadow:inset 0 1px 3px rgba(60,40,10,.06)!important}'
    +'@media(max-width:768px){html.r4pv-on body:not(.pdf-printing):not(.ios-print-mode) #resumeOutput{padding:12px!important;border-radius:14px!important}}'
    +'body.pdf-printing #r4pvHost,body.ios-print-mode #r4pvHost{display:none!important}'
    +'@media print{#r4pvHost,#r4pvModal{display:none!important}}'
    /* Preview Resume window: the same page view */
    +'html.r4pvm-on #previewModalBody>.preview-scale-wrap{height:var(--r4pvH)!important;min-height:0!important;overflow:hidden!important}'
    +'html.r4pvm-on #previewModalBody>.preview-scale-wrap>*{opacity:0!important;pointer-events:none!important}'
    +'html.r4pvm-on #previewModalBody .pg-pagemark{display:none!important}'
    +'html.r4pvm-on body:not(.pdf-printing):not(.ios-print-mode) #previewModalBody>.r4u-wm{opacity:0!important;pointer-events:none!important}'
    +'body.pdf-printing #r4pvModal,body.ios-print-mode #r4pvModal{display:none!important}'
    +'@media(max-width:768px){#r4gHead{gap:10px;margin:14px 0 8px}#r4gHead .hi{display:none}#r4gHead .tp-t{display:inline}#r4gHead .tp-c{display:none}'
      +'#r4gHead .ht{gap:2px}#r4gHead .ht b{font-size:1rem}#r4gHead .hm{flex-wrap:nowrap;white-space:nowrap;gap:8px;font-size:.74rem}#r4gHead .tp{padding-left:8px}'
      +'#r4gEditBtn{height:38px;padding:0 13px 0 11px;font-size:.84rem;gap:6px}#r4gEditBtn svg{width:16px;height:16px}}'
    +'@media(prefers-reduced-motion:reduce){#r4gHead .lv i{animation:none}}'
    +'html.r4g-ready body:not(.pdf-printing):not(.ios-print-mode) #r4uViewBar{display:none!important}'
    +'@media(max-width:768px){'
      +'html.r4g-ready body:not(.pdf-printing):not(.ios-print-mode) #resumeOutput .resume-a4-page{cursor:pointer}'
      +'html.r4g-ready body:not(.pdf-printing):not(.ios-print-mode) #resumeOutput .resume-a4-page *{pointer-events:none!important;-webkit-user-select:none;user-select:none}}'
    +'#r4gEditBtn{flex:none;display:inline-flex;align-items:center;gap:7px;height:42px;padding:0 16px 0 13px;font:inherit;font-size:.88rem;font-weight:800;border-radius:12px;border:0;background:linear-gradient(135deg,#fb923c,#ea580c);color:#fff;cursor:pointer;box-shadow:0 8px 18px -10px rgba(234,88,12,.85);transition:transform .15s,box-shadow .15s}'
    +'#r4gEditBtn svg{width:17px;height:17px}#r4gEditBtn:hover{transform:translateY(-1px);box-shadow:0 12px 22px -12px rgba(234,88,12,.9)}#r4gEditBtn:focus-visible{outline:2px solid #b45309;outline-offset:2px}'
    +'@media(max-width:350px){#r4gHead .tp{display:none!important}}'
    /* once generated: tools stack in one column, and Generate becomes a quieter "Regenerate" */
    +'html.r4g-ready #s8Side{display:flex!important;flex-direction:column!important;gap:14px!important}'
    +'html.r4g-ready #s8Side>*{grid-column:auto!important;grid-row:auto!important;width:auto!important;margin:0!important;border-radius:16px!important}'
    +'html.r4g-ready #s8Side>#_r4uJdTailorBar,html.r4g-ready #s8Side>#_r4uRoastBar{border:1px solid #ece4d8!important;border-radius:18px!important}'
    /* Tailor & ATS: "Match a job" and "ATS score" side by side, like on phones */
    +'html[data-r4g="tailor"].r4g-ready #s8Side{flex-direction:row!important;flex-wrap:wrap!important}'
    +'html[data-r4g="tailor"].r4g-ready #s8Side>*{flex:1 1 100%!important;min-width:0}'
    +'html[data-r4g="tailor"].r4g-ready #s8Side>#_r4uJdTailorBar,html[data-r4g="tailor"].r4g-ready #s8Side>#_r4uRoastBar{flex:1 1 calc(50% - 7px)!important;align-content:flex-start!important}'
    +'html.r4g-ready #step8 .r4n>#generateBtn{background:#fff!important;color:#9a3412!important;border:1.5px solid #fdba74!important;box-shadow:none!important;font-size:0!important}'
    +'html.r4g-ready #step8 .r4n>#generateBtn::before{content:"Starts again from your details";font-size:.7rem}'
    +'html.r4g-ready #step8 .r4n>#generateBtn::after{content:"\\21bb  Regenerate with AI";font-size:.92rem;font-weight:750}'
    +'html.r4g-ready #step8 #generateBtn .regen-badge{font-size:.6rem}'
    /* only one Back: the pinned bar at the bottom has it, so the top row keeps just Regenerate */
    +'html.r4g-ready #step8 .r4n:not(#r4gNav)>button:not(#generateBtn){display:none!important}'
    +'html.r4g-ready #step8 .r4n:not(#r4gNav){display:flex!important;justify-content:flex-end!important;grid-template-columns:none!important}'
    +'html.r4g-ready #step8 .r4n:not(#r4gNav)>#generateBtn{flex:0 1 320px!important;width:auto!important;max-width:100%}'
    +'@media(max-width:768px){html.r4g-ready #step8 .r4n:not(#r4gNav)>#generateBtn{flex:1 1 100%!important}}'
    /* desktop: Regenerate is a page action — a compact button in the header, beside "Your resume is ready" */
    +'@media(min-width:769px){html.r4g-ready #step8{position:relative}'
    +'html.r4g-ready #step8>.step-title,html.r4g-ready #step8>.step-subtitle{padding-right:250px}'
    +'html.r4g-ready #step8 .r4n:not(#r4gNav){position:absolute!important;top:var(--r4rgTop,6px);right:0;margin:0!important;padding:0!important;border:0!important;background:none!important;box-shadow:none!important;z-index:2}'
    +'html.r4g-ready #step8 .r4n:not(#r4gNav)>#generateBtn{flex:none!important;display:inline-flex!important;align-items:center;justify-content:center;gap:0;min-height:0!important;height:42px;padding:0 18px!important;border-radius:12px!important;white-space:nowrap;transition:background .15s,border-color .15s,transform .15s}'
    +'html.r4g-ready #step8 .r4n:not(#r4gNav)>#generateBtn::before{display:none}'
    +'html.r4g-ready #step8 .r4n:not(#r4gNav)>#generateBtn::after{font-size:.88rem}'
    +'html.r4g-ready #step8 .r4n:not(#r4gNav)>#generateBtn:hover{background:#fff7ed!important;border-color:#fb923c!important;transform:translateY(-1px)}'
    +'html.r4g-ready #step8 .r4n:not(#r4gNav)>#generateBtn:focus-visible{outline:2px solid #ea580c;outline-offset:2px}}'
    /* narrower desktops: a shorter label, so the title keeps its line */
    +'@media(min-width:769px) and (max-width:1099px){html.r4g-ready #step8>.step-title,html.r4g-ready #step8>.step-subtitle{padding-right:160px}'
    +'html.r4g-ready #step8 .r4n:not(#r4gNav)>#generateBtn{padding:0 14px!important}html.r4g-ready #step8 .r4n:not(#r4gNav)>#generateBtn::after{content:"\\21bb  Regenerate"}}'
    /* Download step: one tidy card — Download PDF, three matching tiles, the how-to video as a small link */
    +'html.r4g-ready #step8 .resume-bar{display:flex!important;flex-direction:column!important;align-items:stretch!important;gap:0!important;margin:0 0 14px!important;padding:16px!important;border:1px solid #ece4d8!important;border-radius:20px!important;background:var(--card-bg,#fff)!important;box-shadow:0 1px 2px rgba(40,30,10,.04),0 14px 30px -26px rgba(120,60,10,.45)!important}'
    +'html.r4g-ready #step8 .resume-bar .resume-bar-left>h3,html.r4g-ready #step8 #resumeStatus{display:none!important}'
    +'html.r4g-ready #step8 .resume-bar .resume-bar-left{order:2;margin:12px 0 0!important;padding:0!important;display:flex;justify-content:center}'
    +'html.r4g-ready #step8 .resume-bar .r4g-wrap{margin:0!important}'
    +'html.r4g-ready #step8 .resume-bar .r4g-chip{font-size:.8rem!important;padding:6px 12px 6px 6px!important;background:#fff7ed!important;border:1px solid #fed7aa!important;border-radius:99px!important;box-shadow:none!important}'
    +'html.r4g-ready #step8 #dlActions:not([style*="none"]){order:1;display:grid!important;grid-template-columns:repeat(3,minmax(0,1fr))!important;gap:10px!important;margin:0!important;width:100%!important}'
    +'html.r4g-ready #step8 #dlActions .btn-dl-pdf{grid-column:1/-1!important;order:-1!important;margin:0!important}'
    +'html.r4g-ready #step8 #dlActions .btn-dl:not(.btn-dl-pdf){display:flex!important;flex-direction:column!important;align-items:center!important;justify-content:flex-start!important;gap:6px!important;width:100%!important;min-width:0!important;margin:0!important;padding:12px 10px!important;border-radius:14px!important;border:1px solid #ece4d8!important;background:#fff!important;box-shadow:none!important;transform:none!important}'
    +'html.r4g-ready #step8 #dlActions .btn-dl:not(.btn-dl-pdf):hover{border-color:#fdba74!important;background:#fffaf5!important}'
    +'html.r4g-ready #step8 #dlActions .btn-dl:not(.btn-dl-pdf) .dlt{align-items:center!important;text-align:center!important}'
    +'html.r4g-ready #step8 #dlActions .btn-dl:not(.btn-dl-pdf) .dlt b{font-size:.84rem!important;color:#1c1917!important;white-space:nowrap}'
    +'html.r4g-ready #step8 #dlActions .btn-dl:not(.btn-dl-pdf) .dlt small{display:block!important;font-size:.7rem!important;line-height:1.3!important;color:#78716c!important;white-space:normal!important;max-width:100%}'
    +'@media(max-width:340px){html.r4g-ready #step8 #dlActions .btn-dl:not(.btn-dl-pdf) .dlt small{display:none!important}}'
    /* sign-in nudge */
    +'#r4lnCard{position:fixed;right:20px;bottom:20px;z-index:100004;width:min(360px,calc(100vw - 24px));box-sizing:border-box;padding:18px 18px 14px;border-radius:20px;background:#fff;border:1px solid #f1e4d4;box-shadow:0 24px 50px -18px rgba(60,40,10,.45),0 2px 6px rgba(60,40,10,.08);transform:translateY(16px);opacity:0;transition:transform .28s ease,opacity .28s ease;font-family:inherit}'
    +'#r4lnCard.on{transform:none;opacity:1}'
    +'#r4lnCard .ln-x{position:absolute;top:10px;right:10px;width:30px;height:30px;border-radius:50%;border:0;background:#f5f2ed;color:#78716c;font-size:.8rem;cursor:pointer}'
    +'#r4lnCard .ln-top{display:flex;gap:12px;align-items:flex-start;padding-right:26px}'
    +'#r4lnCard .ln-ic{flex:none;width:42px;height:42px;border-radius:13px;display:grid;place-items:center;background:linear-gradient(135deg,#fb923c,#ea580c);color:#fff;box-shadow:0 8px 16px -10px rgba(234,88,12,.9)}#r4lnCard .ln-ic svg{width:22px;height:22px}'
    +'#r4lnCard b{display:block;font-size:1rem;color:#1c1917;letter-spacing:-.01em;margin-top:1px}#r4lnCard p{margin:4px 0 0;font-size:.84rem;line-height:1.45;color:#57534e}'
    +'#r4lnCard .ln-b{display:flex;gap:8px;margin-top:14px}'
    +'#r4lnCard .ln-go{flex:1;display:inline-flex;align-items:center;justify-content:center;gap:9px;height:44px;border-radius:12px;border:1.5px solid #dadce0;background:#fff;color:#1f1f1f;font:inherit;font-size:.9rem;font-weight:700;cursor:pointer}'
    +'#r4lnCard .ln-go svg{width:18px;height:18px}#r4lnCard .ln-go:hover{background:#f8fafc;border-color:#c6c9ce}'
    +'#r4lnCard .ln-no{height:44px;padding:0 14px;border-radius:12px;border:0;background:none;color:#78716c;font:inherit;font-size:.86rem;font-weight:700;cursor:pointer}'
    +'#r4lnCard .ln-f{margin-top:8px;font-size:.72rem;color:#a8a29e;text-align:center}'
    +'#r4lnCard button:focus-visible{outline:2px solid #b45309;outline-offset:2px}'
    +'@media(max-width:768px){#r4lnCard{left:12px;right:12px;bottom:calc(env(safe-area-inset-bottom,0px) + 12px);width:auto}}'
    +'@media(prefers-reduced-motion:reduce){#r4lnCard{transition:none}}'
    /* 60-second builder card, under the upload box */
    +'#step1 .r4p-sec[data-k="start"] #r4fEntry{margin:16px 0 0;padding:12px 14px;gap:12px;box-shadow:none}'
    +'#step1 .r4p-sec[data-k="start"] #r4fEntry .r4fe-ico{flex-basis:38px;height:38px;font-size:17px}'
    +'#step1 .r4p-sec[data-k="start"] #r4fEntry .r4fe-tx b{font-size:.95rem}'
    +'#step1 .r4p-sec[data-k="start"] #r4fEntry .r4fe-tx>span{font-size:.8rem}'
    +'#step1 .r4p-sec[data-k="start"] #r4fEntry[data-k="n"] .r4fe-tx::before{content:"No resume to upload?";font-size:.68rem;font-weight:800;letter-spacing:.06em;text-transform:uppercase;color:#b45309}'
    /* landing: the top bar bleeds to the page edges — match the page's real side padding (28px),
       it used 48px and made the whole page scroll sideways on tablets and laptops */
    +'@media(min-width:769px){html body #top-sticky-bar{margin-left:-28px!important;margin-right:-28px!important}}'
    /* the closed Edit details panel is fully hidden (not focusable off-screen) */
    +'#r4gEd:not(.on) .ep{visibility:hidden;transition:transform .25s ease,visibility 0s linear .25s}#r4gEd.on .ep{visibility:visible}'
    +'html.r4g-ready #_r4uNextBar .r4f-hide{display:none!important}'
    /* sign in first (visitors from guide / SEO pages) */
    +'html.r4-lock,html.r4-lock body{overflow:hidden!important;overscroll-behavior:none!important}html.r4-lock #main{overflow:hidden!important}'
    +'#r4seoGate{position:fixed;inset:0;overscroll-behavior:contain;touch-action:none;z-index:100006;display:flex;align-items:center;justify-content:center;padding:16px;background:rgba(28,25,23,.5);opacity:0;transition:opacity .2s}'
    +'#r4seoGate.on{opacity:1}'
    +'#r4seoGate .sg-card{width:100%;max-width:400px;max-height:calc(100vh - 32px);max-height:calc(100dvh - 32px);overflow-y:auto;overscroll-behavior:contain;touch-action:pan-y;box-sizing:border-box;background:#fff;border-radius:22px;padding:26px 22px 18px;text-align:center;box-shadow:0 30px 70px -20px rgba(0,0,0,.45);transform:translateY(10px);transition:transform .25s}'
    +'#r4seoGate.on .sg-card{transform:none}'
    +'#r4seoGate .sg-ic{width:52px;height:52px;margin:0 auto 12px;border-radius:16px;display:grid;place-items:center;background:linear-gradient(135deg,#fb923c,#ea580c);color:#fff;box-shadow:0 10px 20px -12px rgba(234,88,12,.9)}#r4seoGate .sg-ic svg{width:26px;height:26px}'
    +'#r4seoGate h2{margin:0 0 8px;font-size:1.3rem;line-height:1.25;color:#1c1917;letter-spacing:-.01em;text-wrap:balance}'
    +'#r4seoGate p{margin:0 0 12px;font-size:.92rem;line-height:1.5;color:#57534e}'
    +'#r4seoGate ul{list-style:none;margin:0 auto 10px;padding:0;display:inline-flex;flex-direction:column;gap:5px;text-align:left;font-size:.86rem;color:#44403c}'
    +'#r4seoGate li{padding-left:1.35em;text-indent:-1.35em}'
    +'#r4seoGate li::before{content:"✓";color:#16a34a;font-weight:800;margin-right:8px;display:inline-block;width:calc(1.35em - 8px);text-indent:0}'
    +'@media (max-height:700px){#r4seoGate .sg-ic{display:none}#r4seoGate h2{margin-top:2px}}'
    +'#r4seoGate .sg-more{margin:14px 0 10px;padding-top:14px;border-top:1px solid #f1ede6}'
    +'#r4seoGate .sg-free{margin:0 0 8px;font-size:.72rem;font-weight:800;letter-spacing:.08em;text-transform:uppercase;color:#15803d}'
    +'#r4seoGate p.sg-pass{margin:0;font-size:.8rem;line-height:1.45;color:#78716c}'
    +'#r4seoGate .sg-pass b{color:#9a3412}'
    +'#r4seoGate .sg-see{font:inherit;font-weight:700;color:#b45309;background:none;border:0;padding:0;cursor:pointer;text-decoration:underline;text-underline-offset:2px}'
    +'#r4lnCard .ln-perk{display:block;margin-top:4px;color:#15803d;font-weight:600}'
    +'#r4seoGate .sg-go{display:flex;align-items:center;justify-content:center;gap:10px;width:100%;height:50px;border-radius:14px;border:1.5px solid #dadce0;background:#fff;color:#1f1f1f;font:inherit;font-size:1rem;font-weight:700;cursor:pointer}'
    +'#r4seoGate .sg-go svg{width:20px;height:20px}#r4seoGate .sg-go:hover{background:#f8fafc}'
    +'#r4seoGate .sg-skip{margin-top:6px;width:100%;height:44px;border:0;background:none;color:#78716c;font:inherit;font-size:.88rem;font-weight:700;cursor:pointer;text-decoration:underline;text-underline-offset:3px}'
    +'#r4seoGate .sg-f{font-size:.74rem;color:#a8a29e}'
    +'#r4seoGate button:focus-visible{outline:2px solid #b45309;outline-offset:2px}'
    +'@media(prefers-reduced-motion:reduce){#r4seoGate,#r4seoGate .sg-card{transition:none}}'
    /* sign-in button while signed out: Google G and a FREE tag the bird lands on */
    +'#mhdrSaveBtn{position:relative;overflow:visible!important}'
    +'#mhdrSaveBtn.landing-signin{background:#fff;border:1.5px solid #e7e5e4;border-radius:999px;padding:7px 13px 7px 10px;gap:7px;box-shadow:0 1px 2px rgba(28,25,23,.06)}'
    +'#mhdrSaveBtn.landing-signin>svg{display:none}'
    +'#mhdrSaveBtn.landing-signin::before{content:"";width:15px;height:15px;flex-shrink:0;background:url(\"data:image/svg+xml,%3Csvg%20viewBox%3D%220%200%2048%2048%22%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%3E%3Cpath%20fill%3D%22%23FFC107%22%20d%3D%22M43.6%2020.5H42V20H24v8h11.3C33.7%2032.7%2029.2%2036%2024%2036c-6.6%200-12-5.4-12-12s5.4-12%2012-12c3.1%200%205.8%201.2%207.9%203.1l5.7-5.7C34%206.1%2029.3%204%2024%204%2012.9%204%204%2012.9%204%2024s8.9%2020%2020%2020%2020-8.9%2020-20c0-1.3-.1-2.4-.4-3.5z%22%2F%3E%3Cpath%20fill%3D%22%23FF3D00%22%20d%3D%22m6.3%2014.7%206.6%204.8C14.7%2015.1%2019%2012%2024%2012c3.1%200%205.8%201.2%207.9%203.1l5.7-5.7C34%206.1%2029.3%204%2024%204%2016.3%204%209.7%208.3%206.3%2014.7z%22%2F%3E%3Cpath%20fill%3D%22%234CAF50%22%20d%3D%22M24%2044c5.2%200%209.9-2%2013.4-5.2l-6.2-5.2C29.2%2035.1%2026.7%2036%2024%2036c-5.2%200-9.6-3.3-11.3-7.9l-6.5%205C9.5%2039.6%2016.2%2044%2024%2044z%22%2F%3E%3Cpath%20fill%3D%22%231976D2%22%20d%3D%22M43.6%2020.5H42V20H24v8h11.3c-.8%202.2-2.2%204.2-4.1%205.6l6.2%205.2C37%2039.2%2044%2034%2044%2024c0-1.3-.1-2.4-.4-3.5z%22%2F%3E%3C%2Fsvg%3E\") center/contain no-repeat}'
    +'#mhdrSaveBtn::after,#_authBtn:not(._signed-in)::after{content:"FREE";position:absolute!important;inset:-8px -7px auto auto!important;width:auto!important;height:auto!important;margin:0!important;transform:none;opacity:1;display:block!important;padding:2px 6px!important;border-radius:99px;background:#16a34a;color:#fff;font-size:9px;font-weight:800;letter-spacing:.06em;line-height:1.3;box-shadow:0 2px 6px -1px rgba(22,163,74,.55);pointer-events:none}'
    +'html.r4fly-wait #mhdrSaveBtn::after,html.r4fly-wait #_authBtn::after{opacity:0;transform:scale(0)}'
    +'html.r4fly-pop #mhdrSaveBtn::after,html.r4fly-pop #_authBtn:not(._signed-in)::after{animation:r4tagPop .6s cubic-bezier(.3,1.7,.5,1) both}'
    +'@keyframes r4tagPop{0%{transform:scale(0) rotate(-25deg)}100%{transform:none}}'
    +'#_authBtn:disabled::after,#_authBtn:disabled::before{display:none!important}'
    +'@media(min-width:769px){#_authBtn:not(._signed-in){position:relative;overflow:visible;background:#fff;border-color:#e7e5e4}#_authBtn:not(._signed-in):hover{border-color:#d6d3d1;background:#fafaf9}#_authBtn:not(._signed-in)>svg{display:none}#_authBtn:not(._signed-in)::before{content:"";width:16px;height:16px;flex-shrink:0;background:url(\"data:image/svg+xml,%3Csvg%20viewBox%3D%220%200%2048%2048%22%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%3E%3Cpath%20fill%3D%22%23FFC107%22%20d%3D%22M43.6%2020.5H42V20H24v8h11.3C33.7%2032.7%2029.2%2036%2024%2036c-6.6%200-12-5.4-12-12s5.4-12%2012-12c3.1%200%205.8%201.2%207.9%203.1l5.7-5.7C34%206.1%2029.3%204%2024%204%2012.9%204%204%2012.9%204%2024s8.9%2020%2020%2020%2020-8.9%2020-20c0-1.3-.1-2.4-.4-3.5z%22%2F%3E%3Cpath%20fill%3D%22%23FF3D00%22%20d%3D%22m6.3%2014.7%206.6%204.8C14.7%2015.1%2019%2012%2024%2012c3.1%200%205.8%201.2%207.9%203.1l5.7-5.7C34%206.1%2029.3%204%2024%204%2016.3%204%209.7%208.3%206.3%2014.7z%22%2F%3E%3Cpath%20fill%3D%22%234CAF50%22%20d%3D%22M24%2044c5.2%200%209.9-2%2013.4-5.2l-6.2-5.2C29.2%2035.1%2026.7%2036%2024%2036c-5.2%200-9.6-3.3-11.3-7.9l-6.5%205C9.5%2039.6%2016.2%2044%2024%2044z%22%2F%3E%3Cpath%20fill%3D%22%231976D2%22%20d%3D%22M43.6%2020.5H42V20H24v8h11.3c-.8%202.2-2.2%204.2-4.1%205.6l6.2%205.2C37%2039.2%2044%2034%2044%2024c0-1.3-.1-2.4-.4-3.5z%22%2F%3E%3C%2Fsvg%3E\") center/contain no-repeat}#_authBtn:not(._signed-in):disabled{background:#1c1917;color:#fff}}'
    +'@media(max-width:768px){#_authBtn::after{display:none!important}}'
    +'.r4perch{animation:r4perch 1s ease-out 1}'
    +'@keyframes r4perch{0%{box-shadow:0 0 0 0 rgba(22,163,74,.5)}100%{box-shadow:0 0 0 14px rgba(22,163,74,0)}}'
    /* the bird: the closed sign-in card flying to the sign-in button */
    +'#r4seoGate.fly{background:rgba(28,25,23,0)!important;transition:background .5s ease;pointer-events:none}'
    +'#r4bird{position:fixed;left:0;top:0;width:46px;height:46px;z-index:100008;pointer-events:none;will-change:transform}'
    +'#r4bird .b{position:absolute;inset:0;z-index:1;border-radius:50%;background:linear-gradient(135deg,#fb923c,#ea580c);display:grid;place-items:center;color:#fff;box-shadow:0 10px 22px -8px rgba(234,88,12,.85)}'
    +'#r4bird .b svg{width:24px;height:24px}'
    +'#r4bird .w{position:absolute;top:7px;width:27px;height:17px;background:linear-gradient(180deg,#fed7aa,#fdba74);border-radius:70% 70% 40% 40%/90% 90% 30% 30%}'
    +'#r4bird .w.l{right:29px;transform-origin:100% 75%}'
    +'#r4bird .w.r{left:29px;transform-origin:0 75%}'
    +'#r4bird.flap .w.l{animation:r4flapL .16s ease-in-out infinite alternate}'
    +'#r4bird.flap .w.r{animation:r4flapR .16s ease-in-out infinite alternate}'
    +'@keyframes r4flapL{from{transform:rotate(30deg)}to{transform:rotate(-40deg)}}'
    +'@keyframes r4flapR{from{transform:rotate(-30deg)}to{transform:rotate(40deg)}}'
    +'#r4bird.land .w{transition:transform .18s ease;transform:rotate(0) scale(.55)}'
    /* what sign-in gives, under the button */
    +'#r4perk{position:fixed;z-index:100007;width:min(300px,calc(100vw - 24px));box-sizing:border-box;background:#fff;border:1px solid #efe4d6;border-radius:16px;padding:14px 14px 12px;box-shadow:0 20px 44px -18px rgba(28,25,23,.4),0 2px 6px rgba(28,25,23,.06);color:#1c1917;transform-origin:var(--cx,85%) 0;animation:r4pkIn .42s cubic-bezier(.2,1.25,.4,1) both;font-family:inherit}'
    +'#r4perk::before{content:"";position:absolute;top:-7px;left:var(--cx,85%);width:12px;height:12px;margin-left:-6px;background:#fff;border-left:1px solid #efe4d6;border-top:1px solid #efe4d6;transform:rotate(45deg)}'
    +'#r4perk.out{animation:r4pkOut .22s ease-in both}'
    +'@keyframes r4pkIn{from{opacity:0;transform:translateY(-10px) scale(.82)}to{opacity:1;transform:none}}'
    +'@keyframes r4pkOut{to{opacity:0;transform:translateY(-8px) scale(.9)}}'
    +'#r4perk .pk-h{margin:0 26px 10px 0;font-size:.7rem;font-weight:800;letter-spacing:.08em;text-transform:uppercase;color:#15803d}'
    +'#r4perk ul{list-style:none;margin:0 0 12px;padding:0;display:flex;flex-direction:column;gap:8px;font-size:.85rem;line-height:1.35;color:#44403c}'
    +'#r4perk li{display:flex;gap:9px;align-items:center;opacity:0;animation:r4pkLi .42s cubic-bezier(.2,.9,.3,1) both;animation-delay:calc(.2s + var(--i) * .12s)}'
    +'#r4perk li i{flex-shrink:0;width:22px;height:22px;border-radius:50%;display:grid;place-items:center;font-style:normal;font-size:.72rem;font-weight:900;color:#16a34a;background:#dcfce7}'
    +'@keyframes r4pkLi{from{opacity:0;transform:translateX(-10px)}to{opacity:1;transform:none}}'
    +'#r4perk .pk-go{display:flex;align-items:center;justify-content:center;gap:8px;width:100%;height:42px;border-radius:12px;border:1.5px solid #dadce0;background:#fff;font:inherit;font-size:.88rem;font-weight:700;color:#1f1f1f;cursor:pointer;opacity:0;animation:r4pkLi .42s ease both;animation-delay:.72s}'
    +'#r4perk .pk-go:hover{background:#f8fafc}#r4perk .pk-go svg{width:17px;height:17px}'
    +'#r4perk .pk-x{position:absolute;top:6px;right:6px;width:32px;height:32px;border:0;background:none;color:#a8a29e;font-size:15px;cursor:pointer;border-radius:8px}'
    +'#r4perk button:focus-visible{outline:2px solid #b45309;outline-offset:2px}'
    +'@media(prefers-reduced-motion:reduce){#r4perk,#r4perk li,#r4perk .pk-go,#r4perk .pk-pass{animation:none;opacity:1}}'
    /* signed in: PASS tag on the account picture, the welcome card and the plan panel */
    +'#mhdrAvatar{position:relative;overflow:visible!important}#mhdrAvatar img{border-radius:50%}'
    +'html.r4acct-on #mhdrAvatar::after,html.r4acct-on #_authBtn._signed-in::after{content:"PASS";position:absolute!important;inset:-7px -9px auto auto!important;width:auto!important;height:auto!important;margin:0!important;display:block!important;padding:2px 5px!important;border-radius:99px;background:linear-gradient(135deg,#f59e0b,#ea580c);color:#fff;font-size:8.5px;font-weight:800;letter-spacing:.06em;line-height:1.3;box-shadow:0 2px 6px -1px rgba(234,88,12,.55);pointer-events:none;font-family:inherit}'
    /* on a pass: a small verified-style tick in the picture's corner (a "✓ PASS" pill wrapped onto two lines on phones);
       ending soon: the same round badge in amber with a clock. The account menu spells out the dates. */
    +'html.r4acct-pass #mhdrAvatar::after,html.r4acct-pass #_authBtn._signed-in::after{content:""!important;inset:auto -3px -3px auto!important;width:15px!important;height:15px!important;padding:0!important;border-radius:50%;background:#16a34a url("data:image/svg+xml,%3Csvg xmlns=%27http://www.w3.org/2000/svg%27 viewBox=%270 0 24 24%27 fill=%27none%27 stroke=%27white%27 stroke-width=%273.4%27 stroke-linecap=%27round%27 stroke-linejoin=%27round%27%3E%3Cpath d=%27M5 12.5l4.5 4.5L19 7.5%27/%3E%3C/svg%3E") center/9px no-repeat;box-shadow:0 0 0 2px #fff,0 1px 4px rgba(22,101,52,.35)}'
    +'html.r4acct-soon #mhdrAvatar::after,html.r4acct-soon #_authBtn._signed-in::after{background:#d97706 url("data:image/svg+xml,%3Csvg xmlns=%27http://www.w3.org/2000/svg%27 viewBox=%270 0 24 24%27 fill=%27none%27 stroke=%27white%27 stroke-width=%273.4%27 stroke-linecap=%27round%27 stroke-linejoin=%27round%27%3E%3Ccircle cx=%2712%27 cy=%2712%27 r=%278%27/%3E%3Cpath d=%27M12 8v4.5l3 2%27/%3E%3C/svg%3E") center/10px no-repeat;box-shadow:0 0 0 2px #fff,0 1px 4px rgba(180,83,9,.35)}'
    +'html.r4acct-pass #_authBtn._signed-in .auth-check{display:none!important}'
    +'#_authDropdown .r4am-pass.soon{background:#fffbeb;border-color:#fcd34d}#_authDropdown .r4am-pass.soon b{color:#b45309}'
    +'#_authDropdown .r4am-pass .r4am-sub{display:block!important;margin-top:3px;font-size:.76rem;color:#57534e}#_authDropdown .r4am-pass .r4am-sub.ok{color:#15803d;font-weight:700}'
    +'#_authDropdown .r4am-pass .r4am-wa{display:inline!important;width:auto!important;margin:0!important;padding:0!important;border:0!important;background:none!important;color:#b45309!important;font:inherit!important;font-weight:700!important;text-decoration:underline;cursor:pointer}'
    +'#r4perk .pk-soon{margin:-2px 0 10px;font-size:.8rem;line-height:1.45;color:#57534e}#r4perk .pk-soon b{color:#b45309}#r4perk.pk-acct.pk-end .pk-h{color:#b45309;text-transform:none;letter-spacing:0;font-size:.98rem;font-weight:800;padding-right:26px}'
    +'#r4perk .pk-left{display:block;font-size:.74rem;font-weight:600;color:#78716c;margin-top:1px}'
    +'#_authDropdown .r4am-pass .r4am-off,#r4perk .pk-off{display:inline;padding:0;border:0;background:none;font:inherit;font-weight:700;color:#b45309;text-decoration:underline;text-underline-offset:2px;cursor:pointer}'
    +'#r4perk .pk-auto{margin:8px 0 0;font-size:.8rem;line-height:1.45;color:#57534e}'
    +'#_authBtn._signed-in{position:relative;overflow:visible}'
    +'html.r4fly-pop #mhdrAvatar::after,html.r4fly-pop #_authBtn._signed-in::after{animation:r4tagPop .6s cubic-bezier(.3,1.7,.5,1) both}'
    +'html.r4fly-wait #mhdrAvatar::after{opacity:0;transform:scale(0)}'
    +'@media(max-width:768px){html.r4acct-on #_authBtn._signed-in::after{display:none!important}}'
    +'#r4seoGate .sg-ic.sg-ok{background:linear-gradient(135deg,#22c55e,#15803d);box-shadow:0 10px 20px -12px rgba(21,128,61,.9)}#r4seoGate .sg-ic.sg-ok svg{width:26px;height:26px}'
    +'#r4seoGate.sg-wel .sg-more{margin-top:4px}'
    +'#r4seoGate .sg-passbox{margin:0 0 14px;padding:12px;border:1px solid #f3dcc0;border-radius:14px;background:#fffaf3;text-align:left}'
    +'#r4seoGate .sg-passbox .pb-h{font-weight:800;font-size:.9rem;color:#9a3412;margin-bottom:2px}#r4seoGate .sg-passbox p{margin:0 0 10px;font-size:.8rem;line-height:1.45;color:#57534e}'
    +'.pk-chips{display:grid;grid-template-columns:1fr 1fr;gap:8px}'
    +'.pk-chip{position:relative;display:flex;flex-direction:column;align-items:center;gap:1px;padding:9px 6px;background:#fff;border:1.5px solid #eadfcd;border-radius:12px;cursor:pointer;font:inherit;color:#1c1917}'
    +'.pk-chip b{font-size:.78rem;color:#57534e;font-weight:700}.pk-chip span{font-size:1.02rem;font-weight:800}'
    +'.pk-chip.pk-best{border-color:#f59e0b;background:#fffbeb}.pk-chip i{position:absolute;top:-8px;left:50%;transform:translateX(-50%);font-style:normal;font-size:.58rem;font-weight:800;letter-spacing:.04em;text-transform:uppercase;background:#16a34a;color:#fff;padding:1px 7px;border-radius:99px;white-space:nowrap}'
    +'#r4seoGate .pk-chip.pk-best:not(.pk-sel){border-color:#eadfcd;background:#fff}#r4seoGate .pk-chip.pk-sel{border:2px solid #ea580c;background:#fff7ed;box-shadow:0 0 0 3px rgba(234,88,12,.12)}'
    +'.pk-chip:hover{border-color:#f59e0b}.pk-chip:focus-visible{outline:2px solid #b45309;outline-offset:2px}'
    +'#r4seoGate .sg-cont{background:linear-gradient(135deg,#f59e0b,#ea580c);color:#fff;border:0;justify-content:center}#r4seoGate .sg-cont:hover{background:linear-gradient(135deg,#f59e0b,#c2410c)}'
    +'#r4perk.pk-acct .pk-pass{border-top:1px solid #f1ede6;padding-top:11px;opacity:0;animation:r4pkLi .42s ease both;animation-delay:.7s}'
    +'#r4perk.pk-acct .pk-pass p{margin:0 0 9px;font-size:.8rem;line-height:1.45;color:#57534e}#r4perk.pk-acct .pk-pass b{color:#9a3412}'
    +'#r4perk.pk-acct .pk-wa{font-size:.84rem}'
    +'#_authDropdown .r4am-pass{display:flex!important;flex-direction:row!important;align-items:center;gap:10px;margin:10px 14px 4px;padding:10px 10px 10px 12px;border-radius:12px;background:#fffaf3;border:1px solid #f3dcc0;font-size:.8rem;line-height:1.35;color:#44403c;text-align:left}'
    +'#_authDropdown .r4am-pass>span:not(.pi){display:block!important;flex:1 1 auto!important;min-width:0;width:auto!important;white-space:normal}'
    +'#_authDropdown .r4am-pass>span:not(.pi) b{display:inline!important}'
    +'#_authDropdown .r4am-pass .r4am-see{display:inline-flex!important;align-items:center;width:auto!important;flex:0 0 auto!important;margin:0 0 0 auto!important;padding:7px 11px!important;border-radius:9px!important;background:linear-gradient(135deg,#f59e0b,#ea580c)!important;color:#fff!important;font:inherit;font-size:.76rem!important;font-weight:800!important;text-align:center!important;white-space:nowrap;border:0!important;cursor:pointer}'
    +'#_authDropdown .r4am-pass b{color:#9a3412}#_authDropdown .r4am-pass.on{background:#f0fdf4;border-color:#bbf7d0}#_authDropdown .r4am-pass.on b{color:#15803d}'
    +'#_authDropdown .r4am-pass .pi{display:grid!important;flex-shrink:0;width:24px;height:24px;border-radius:50%;display:grid;place-items:center;background:#fff;font-size:.8rem;font-weight:900;color:#16a34a}'

    /* regenerate? */
    +'#r4gConf{position:fixed;inset:0;z-index:100010;display:none;align-items:center;justify-content:center;padding:16px;background:rgba(28,25,23,.45)}#r4gConf.on{display:flex}'
    +'#r4gConf .cb{width:100%;max-width:420px;background:#fff;border-radius:20px;padding:22px;box-shadow:0 30px 60px -20px rgba(0,0,0,.4)}'
    +'#r4gConf h3{margin:0 0 6px;font-size:1.15rem;color:#1c1917}#r4gConf p{margin:0 0 18px;font-size:.92rem;line-height:1.5;color:#57534e}'
    +'#r4gConf .cbb{display:grid;grid-template-columns:1fr 1fr;gap:10px}#r4gConf .cbb button{min-height:48px;font-weight:750}'
    /* edit-details panel: right side on wide screens (resume stays visible), bottom sheet on phones */
    +'#r4gEd{position:fixed;inset:0;z-index:100001;pointer-events:none}'
    +'#r4gEd .ep{position:absolute;top:0;right:0;bottom:0;width:min(440px,42vw);display:flex;flex-direction:column;background:#fff;box-shadow:-20px 0 50px -24px rgba(60,40,10,.35);border-left:1px solid #ece4d8;transform:translateX(105%);transition:transform .25s ease;pointer-events:auto}'
    +'#r4gEd.on .ep{transform:none}'
    +'@media(min-width:769px){html.r4g-edopen #main{padding-right:min(440px,42vw)!important}}'
    +'#_buildStamp{display:none!important}'
    +'#tplSection.r4g-tplres{margin:4px 0 12px!important}#tplSection.r4g-tplres.tpl-folded{display:none!important}'
    /* ── Review tools, one system: neutral cards (1px #e7e0d6, 14px radius), one orange primary action,
       neutral secondary buttons, dark send. ── */
    +'#r4gHead{flex-wrap:wrap;row-gap:10px}#r4gHead .tb{display:flex;align-items:center;gap:8px;flex:none}'
    +'#r4gTplBtn{display:inline-flex;align-items:center;gap:8px;height:40px;padding:0 10px 0 11px;font:inherit;border:1px solid #e7e0d6;border-radius:11px;background:#fff;color:#1c1917;cursor:pointer;box-shadow:0 1px 2px rgba(28,25,23,.05);transition:border-color .15s,background .15s}'
    +'#r4gTplBtn[hidden]{display:none!important}#r4gTplBtn:hover{border-color:#d6c7b3;background:#fffcf8}#r4gTplBtn:focus-visible{outline:2px solid #b45309;outline-offset:2px}'
    +'#r4gTplBtn .ti{flex:none;width:17px;height:17px;color:#c2410c}#r4gTplBtn .tc{flex:none;width:15px;height:15px;color:#a8a29e;transition:transform .2s}#r4gTplBtn[aria-expanded="true"] .tc{transform:rotate(180deg)}'
    +'#r4gTplBtn .tt{display:flex;flex-direction:column;align-items:flex-start;line-height:1.1;min-width:0}#r4gTplBtn .tt small{font-size:.62rem;font-weight:700;letter-spacing:.06em;text-transform:uppercase;color:#a8a29e}'
    +'#r4gTplBtn .tt b{font-size:.84rem;font-weight:750;max-width:120px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}'
    +'html body #r4gEditBtn{height:40px;padding:0 15px 0 13px;border-radius:11px;background:#ea580c;box-shadow:0 1px 2px rgba(28,25,23,.08),0 6px 14px -8px rgba(234,88,12,.7);font-size:.86rem}html body #r4gEditBtn:hover{background:#c2410c;transform:none}'
    +'@media(max-width:768px){#r4gHead .tb{flex:1 1 100%;display:grid;grid-template-columns:1fr 1fr;gap:8px}#r4gHead #r4gTplBtn,html body #r4gHead #r4gEditBtn{height:46px;width:100%;justify-content:center}'
      +'#r4gTplBtn{justify-content:flex-start!important}#r4gTplBtn .tt{flex:1}#r4gTplBtn .tt b{max-width:none}html body #r4gHead #r4gEditBtn{font-size:.9rem}'
      +'#r4gHead:has(#r4gTplBtn[hidden]) .tb{grid-template-columns:1fr}}'
    /* Ask Resume AI: reads as a message box with a send button */
    +'html body #r4uAskBar{gap:10px;padding:8px 8px 8px 10px;border:1px solid #e7e0d6;border-radius:14px;background:#fff;box-shadow:0 1px 2px rgba(28,25,23,.05);transition:border-color .15s,box-shadow .15s}'
    +'html body #r4uAskBar:hover{border-color:#f0c79e;box-shadow:0 1px 2px rgba(28,25,23,.05),0 0 0 3px rgba(234,88,12,.07)}'
    +'html body #r4uAskBar .ab-av{width:36px;height:36px;border-radius:10px;background:#fff4e8;box-shadow:none;font-size:0;color:#ea580c}html body #r4uAskBar .ab-av::after{display:none}'
    +'html body #r4uAskBar .ab-av svg{width:19px;height:19px}'
    +'html body #r4uAskBar .ab-tx b{font-size:.88rem;font-weight:750;gap:6px}html body #r4uAskBar .ab-tx span{font-size:.78rem;color:#a8a29e;margin-top:1px}'
    +'html body #r4uAskBar .r4u-new{font-style:normal;font-size:.56rem!important;font-weight:800;letter-spacing:.06em;padding:2px 6px!important;border-radius:6px!important;background:#fff4e8!important;color:#c2410c!important;border:0!important;box-shadow:none!important;line-height:1.3}'
    +'html body #r4uAskBar .ab-go{width:38px;height:38px;border-radius:11px;background:#292524;color:#fff;box-shadow:none}html body #r4uAskBar .ab-go svg{width:16px;height:16px}html body #r4uAskBar:hover .ab-go{background:#ea580c}'
    /* Resume length + Text size: one settings card */
    +'html body #step8 .pcs-label{display:inline-flex;align-items:center;gap:9px;font-size:.84rem!important;font-weight:600!important;color:#292524!important}'
    +'html body #step8 .pcs-label::before{content:"";flex:none;width:16px;height:16px;background:#a8a29e;-webkit-mask:var(--r4ico) center/contain no-repeat;mask:var(--r4ico) center/contain no-repeat}'
    +'#pageCountStrip .pcs-label{--r4ico:url("data:image/svg+xml,%3Csvg xmlns=%27http://www.w3.org/2000/svg%27 viewBox=%270 0 24 24%27 fill=%27none%27 stroke=%27%23000%27 stroke-width=%272%27 stroke-linecap=%27round%27 stroke-linejoin=%27round%27%3E%3Cpath d=%27M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z%27/%3E%3Cpath d=%27M14 3v5h5%27/%3E%3C/svg%3E")}'
    +'#r4uFsRow .pcs-label{--r4ico:url("data:image/svg+xml,%3Csvg xmlns=%27http://www.w3.org/2000/svg%27 viewBox=%270 0 24 24%27 fill=%27none%27 stroke=%27%23000%27 stroke-width=%272%27 stroke-linecap=%27round%27 stroke-linejoin=%27round%27%3E%3Cpath d=%27M4 7V5h11v2M9.5 5v14M7.5 19h4M14 12v-1h6v1M17 11v8M15.5 19h3%27/%3E%3C/svg%3E")}'
    +'html body #pageCountStrip{border-color:#e7e0d6!important;padding:9px 10px 9px 14px!important;min-height:52px;box-sizing:border-box}html body #r4uFsRow{border-color:#e7e0d6!important;border-top-color:#f1ece4!important;padding:9px 10px 9px 14px!important;min-height:52px;box-sizing:border-box;box-shadow:0 1px 2px rgba(28,25,23,.05)!important}'
    +'html body #pageCountChip{font-size:.76rem!important;font-weight:700!important;padding:6px 11px!important;border-width:1px!important;border-radius:9px!important;box-shadow:none!important;line-height:1.2!important}'
    +'html body #r4uFsCtl{background:#f5f2ed!important;border:1px solid #ece6dc!important;border-radius:10px!important;padding:3px!important;gap:2px!important}'
    +'html body #r4uFsCtl button{min-width:38px!important;height:30px!important;padding:0 10px!important;border-radius:7px!important;font-size:.8rem!important;color:#78716c!important;font-weight:600!important}'
    /* Resume length badge: a soft status pill (green = fits 1 page, amber = more, with a "See why" action) */
    +'html body #pageCountChip{display:inline-flex!important;align-items:center;gap:6px;height:30px;padding:0 11px!important;border:1px solid transparent!important;border-radius:999px!important;font-size:.78rem!important;font-weight:700!important;letter-spacing:-.005em;white-space:nowrap;transition:background .15s,border-color .15s}'
    +'html body #pageCountChip.pc-ok{background:#ecfdf3!important;border-color:#c7ead5!important;color:#15803d!important;cursor:default!important}'
    +'html body #pageCountChip.pc-ok::before{content:"";width:14px;height:14px;flex:none;background:currentColor;-webkit-mask:url("data:image/svg+xml,%3Csvg xmlns=%27http://www.w3.org/2000/svg%27 viewBox=%270 0 24 24%27 fill=%27none%27 stroke=%27%23000%27 stroke-width=%272.6%27 stroke-linecap=%27round%27 stroke-linejoin=%27round%27%3E%3Cpath d=%27M5 12.5l4.5 4.5L19 7.5%27/%3E%3C/svg%3E") center/contain no-repeat;mask:url("data:image/svg+xml,%3Csvg xmlns=%27http://www.w3.org/2000/svg%27 viewBox=%270 0 24 24%27 fill=%27none%27 stroke=%27%23000%27 stroke-width=%272.6%27 stroke-linecap=%27round%27 stroke-linejoin=%27round%27%3E%3Cpath d=%27M5 12.5l4.5 4.5L19 7.5%27/%3E%3C/svg%3E") center/contain no-repeat}'
    +'html body #pageCountChip.pc-over{background:#fff7ed!important;border-color:#fcd9b6!important;color:#c2410c!important;cursor:pointer!important;padding-right:9px!important}'
    +'html body #pageCountChip.pc-over:hover{background:#ffedd5!important;border-color:#f9b98a!important}html body #pageCountChip.pc-over:focus-visible{outline:2px solid #c2410c;outline-offset:2px}'
    +'html body #pageCountChip .pc-w{display:inline-flex;align-items:center;gap:3px;padding-left:8px;margin-left:2px;border-left:1px solid #f6c9a0;font-weight:650;color:#9a3412}'
    +'html body #pageCountChip .pc-w::after{content:"";width:12px;height:12px;background:currentColor;-webkit-mask:url("data:image/svg+xml,%3Csvg xmlns=%27http://www.w3.org/2000/svg%27 viewBox=%270 0 24 24%27 fill=%27none%27 stroke=%27%23000%27 stroke-width=%272.6%27 stroke-linecap=%27round%27 stroke-linejoin=%27round%27%3E%3Cpath d=%27M6 9l6 6 6-6%27/%3E%3C/svg%3E") center/contain no-repeat;mask:url("data:image/svg+xml,%3Csvg xmlns=%27http://www.w3.org/2000/svg%27 viewBox=%270 0 24 24%27 fill=%27none%27 stroke=%27%23000%27 stroke-width=%272.6%27 stroke-linecap=%27round%27 stroke-linejoin=%27round%27%3E%3Cpath d=%27M6 9l6 6 6-6%27/%3E%3C/svg%3E") center/contain no-repeat;transition:transform .2s}'
    +'html body #pageCountChip[aria-expanded="true"] .pc-w::after{transform:rotate(180deg)}'
    /* Text size: calmer segmented control, the chosen size lifts out in white */
    +'html body #r4uFsCtl{height:34px;box-sizing:border-box;align-items:center}html body #r4uFsCtl button{height:26px!important;min-width:36px!important;border-radius:7px!important;transition:background .15s,color .15s,box-shadow .15s!important}'
    +'html body #r4uFsCtl button[aria-pressed="true"]{background:#fff!important;color:#1c1917!important;font-weight:750!important;box-shadow:0 1px 2px rgba(28,25,23,.12),0 0 0 1px rgba(28,25,23,.04)!important}'
    +'html body #r4uFsCtl button[aria-pressed="false"]:hover{color:#292524!important;background:rgba(255,255,255,.55)!important}'
    /* Desktop: one full-width settings bar, Resume length | Text size, lined up with the Ask bar and the resume */
    +'@media(min-width:769px){'
      +'html body #s8Main #pageCountStrip,html body #s8Main #r4uFsRow{display:inline-flex!important;align-items:center!important;justify-content:space-between!important;width:50%!important;height:56px;min-height:56px;margin:4px 0 14px!important;padding:0 12px 0 16px!important;vertical-align:top;box-sizing:border-box!important;background:#fff!important;border:1px solid #e7e0d6!important;box-shadow:0 1px 2px rgba(28,25,23,.05)!important}'
      +'html body #s8Main #pageCountStrip{border-radius:14px 0 0 14px!important;border-right:0!important}'
      +'html body #s8Main #r4uFsRow{border-radius:0 14px 14px 0!important;border-left:1px solid #efe9e0!important;padding-left:18px!important}'
      +'html body #s8Main #pageCountStrip:has(+#r4uFsRow[style*="display: none"]),html body #s8Main #pageCountStrip:last-child{width:auto!important;border-radius:14px!important;border-right:1px solid #e7e0d6!important}'
    +'}'
    /* Phone: the same two rows as one card */
    +'@media(max-width:768px){html body #step8 #pageCountStrip{border-radius:14px 14px 0 0!important;min-height:54px}html body #step8 #r4uFsRow{border-radius:0 0 14px 14px!important;min-height:54px}}'
    /* Next steps — "Use this resume for": same card system; each tool keeps its own colour as a soft tint */
    +'html body #_r4uNextBar.r4f-open{background:#fff!important;border:1px solid #e7e0d6!important;border-radius:14px!important;box-shadow:0 1px 2px rgba(28,25,23,.05)!important;padding:14px!important}'
    +'html body #_r4uNextBar .nb-h{margin:0 0 10px!important;gap:8px}html body #_r4uNextBar .nb-ok{display:none!important}'
    +'html body #_r4uNextBar .nb-t{font-size:.95rem!important;font-weight:750!important;color:#1c1917!important;letter-spacing:-.01em}'
    +'html body #_r4uNextBar .r4u-tl{border:1px solid #ece6dc!important;border-radius:12px!important;background:#fff!important;box-shadow:none!important;transition:border-color .15s,background .15s}'
    +'html body #_r4uNextBar .r4u-tl:hover{border-color:#d6c7b3!important;background:#fffcf8!important;transform:none!important}'
    +'html body #_r4uNextBar .r4u-tl b{font-size:.84rem!important;font-weight:750!important;color:#1c1917!important}html body #_r4uNextBar .r4u-tl small{font-size:.74rem!important;color:#78716c!important;line-height:1.3!important}'
    +'html body #_r4uNextBar .r4u-ic{box-shadow:none!important;border-radius:10px!important}'
    +'html body #_r4uNextBar svg[fill="#fff"]{fill:currentColor!important}html body #_r4uNextBar svg[stroke="#fff"]{stroke:currentColor!important}'
    +'html body #_r4uNextBar .nb-row>a:nth-child(1) .r4u-ic{background:#e8f7ee!important;color:#15803d!important}'
    +'html body #_r4uNextBar .nb-row>a:nth-child(2) .r4u-ic{background:#e8f1fb!important;color:#0a66c2!important}'
    +'html body #_r4uNextBar .nb-row>a:nth-child(3) .r4u-ic{background:#fef3e2!important;color:#b45309!important}'
    +'html body #_r4uNextBar .nb-row>a:nth-child(4) .r4u-ic{background:#fff0e6!important;color:#c2410c!important;font-size:16px!important}'
    +'html body #_r4uNextBar .nb-pf{margin-top:8px!important;border:1px solid #ece6dc!important;border-radius:12px!important;background:#fff!important;box-shadow:none!important;padding:10px 12px!important;gap:12px!important}'
    +'html body #_r4uNextBar .nb-pf:hover{border-color:#d6c7b3!important;background:#fffcf8!important}'
    +'html body #_r4uNextBar .nb-pf-ic{background:#f1edfd!important;color:#6d28d9!important;box-shadow:none!important;width:34px!important;height:34px!important;border-radius:10px!important}'
    +'html body #_r4uNextBar .nb-pf-tx b{font-size:.88rem!important;font-weight:750!important;color:#1c1917!important}html body #_r4uNextBar .nb-pf-tx small{font-size:.76rem!important;color:#78716c!important}'
    +'html body #_r4uNextBar .nb-pf-go{color:#a8a29e!important;font-size:1rem!important}'
    +'html body #step8 #_r4uNextBar.r4f-open{margin-bottom:0!important}'
    +'@media(max-width:768px){html body #_r4uNextBar .nb-row{display:grid!important;grid-template-columns:1fr 1fr!important;gap:8px!important}'
      +'html body #_r4uNextBar .r4u-tl{display:grid!important;grid-template-columns:34px 1fr;grid-template-rows:auto auto;column-gap:10px;row-gap:1px;align-items:center;justify-items:start;text-align:left!important;padding:10px!important;min-height:58px}'
      +'html body #_r4uNextBar .r4u-ic{grid-row:1 / span 2;width:34px!important;height:34px!important}html body #_r4uNextBar .r4u-ic svg{width:18px!important;height:18px!important}'
      +'html body #_r4uNextBar .r4u-tl b,html body #_r4uNextBar .r4u-tl small{text-align:left!important}'
      +'html body #_r4uNextBar .nb-pf-tx small{white-space:normal!important;overflow:visible!important;text-overflow:clip!important}'
      +'html body #_r4uNextBar .r4u-tl b{align-self:end;white-space:nowrap}html body #_r4uNextBar .r4u-tl small{align-self:start;max-width:none!important;white-space:normal;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;width:100%}}'
    +'@media(max-width:360px){html body #_r4uNextBar .r4u-tl{grid-template-columns:28px 1fr;column-gap:8px;padding:9px 8px!important}html body #_r4uNextBar .r4u-ic{width:28px!important;height:28px!important;border-radius:8px!important}html body #_r4uNextBar .r4u-ic svg{width:15px!important;height:15px!important}html body #_r4uNextBar .r4u-tl small{-webkit-line-clamp:3}}'
    /* WhatsApp "Edit & switch versions": the same card and a quiet secondary button */
    +'html body #step8 #_r4uWaConnectRow~#_r4uNextBar{margin-top:0!important}html body #step8 #s8Side>#_r4uWaConnectRow{margin-bottom:0!important}'
    +'html body #step8 #_r4uWaConnectRow{max-width:none!important;margin:0 0 12px!important;padding:10px 10px 10px 12px!important;gap:12px!important;border-radius:14px!important;background:#fff!important;border:1px solid #e7e0d6!important;box-shadow:0 1px 2px rgba(28,25,23,.05)!important}'
    +'html body #step8 #_r4uWaConnectRow>span:first-child{width:34px!important;height:34px!important;border-radius:10px!important;background:#e8f7ee!important}html body #step8 #_r4uWaConnectRow>span:first-child svg{fill:#16a34a!important;width:18px!important;height:18px!important}'
    +'html body #step8 #_r4uWaConnectRow>span:nth-child(2){font-size:.86rem!important;font-weight:700!important;color:#1c1917!important}html body #step8 #_r4uWaConnectRow>span:nth-child(2) span{font-weight:500!important;color:#78716c!important}'
    +'html body #step8 #_r4uWaConnectRow button{height:36px;padding:0 14px!important;border-radius:10px!important;border:1px solid #cfe9d8!important;background:#fff!important;color:#15803d!important;font-size:.8rem!important;font-weight:750!important}html body #step8 #_r4uWaConnectRow button:hover{background:#f3fbf6!important}'
    +'html body #r4uFsCtl button[style*="card-bg"]{color:#1c1917!important;font-weight:750!important;background:#fff!important;box-shadow:0 1px 2px rgba(28,25,23,.12),0 0 0 1px rgba(28,25,23,.04)!important}'
    +'html[data-r4g="review"] #_r4uWaConnectRow,html[data-r4g="tailor"] #_r4uWaConnectRow,html[data-r4g="download"] #_r4uWaConnectRow{display:none!important}'   /* WhatsApp connect: only on Next steps */   /* the UAT build label is never shown on screen */
    +'html[data-r4g]:not([data-r4g="download"]) #step8 .r4pn-3{display:none!important}'   /* step 4: the pass card only where the PDF is downloaded */
    +'html.r4g-edanim #r4pvHost{transition:left .35s cubic-bezier(.4,0,.2,1),width .35s cubic-bezier(.4,0,.2,1),height .35s cubic-bezier(.4,0,.2,1)}html.r4g-edanim #resumeOutput{transition:height .35s cubic-bezier(.4,0,.2,1)}'
    +'#r4gEd .ehd{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:16px 18px 10px}'
    +'#r4gEd .ehd b{display:block;font-size:1.05rem;color:#1c1917}#r4gEd .ehd small{display:block;font-size:.78rem;color:#15803d;font-weight:600;margin-top:2px}'
    +'#r4gEd .edone{font:inherit;font-weight:800;font-size:.9rem;padding:10px 18px;border-radius:12px;border:0;background:linear-gradient(135deg,#fbbf24,#f59e0b);color:#431407;cursor:pointer}'
    +'#r4gEd .etabs{display:flex;gap:8px;overflow-x:auto;scrollbar-width:none;padding:6px 18px 14px;border-bottom:1px solid #f1ebe1;scroll-padding:0 18px;-webkit-mask-image:linear-gradient(90deg,transparent 0,#000 16px,#000 calc(100% - 32px),transparent);mask-image:linear-gradient(90deg,transparent 0,#000 16px,#000 calc(100% - 32px),transparent)}'
    +'#r4gEd .etw{position:relative;flex:none}'
    +'#r4gEd .etn{position:absolute;top:10px;width:32px;height:32px;border-radius:50%;border:1px solid #eadfce;background:#fff;color:#9a3412;display:grid;place-items:center;padding:0;cursor:pointer;box-shadow:0 4px 12px -4px rgba(60,40,10,.28);opacity:0;pointer-events:none;transition:opacity .18s;z-index:2}'
    +'#r4gEd .etn svg{width:16px;height:16px}#r4gEd .etn.prev{left:8px}#r4gEd .etn.next{right:8px}'
    +'#r4gEd .etw.can-r .etn.next,#r4gEd .etw.can-l .etn.prev{opacity:1;pointer-events:auto}'
    +'#r4gEd .etn:hover{background:#fff7ed;border-color:#fdba74}'
    +'#r4gEd .etw .etabs{-webkit-mask-image:none;mask-image:none}'
    +'#r4gEd .etw.can-r .etabs{-webkit-mask-image:linear-gradient(90deg,#000 calc(100% - 64px),transparent calc(100% - 8px));mask-image:linear-gradient(90deg,#000 calc(100% - 64px),transparent calc(100% - 8px))}'
    +'#r4gEd .etw.can-l .etabs{-webkit-mask-image:linear-gradient(90deg,transparent 8px,#000 64px);mask-image:linear-gradient(90deg,transparent 8px,#000 64px)}'
    +'#r4gEd .etw.can-l.can-r .etabs{-webkit-mask-image:linear-gradient(90deg,transparent 8px,#000 64px,#000 calc(100% - 64px),transparent calc(100% - 8px));mask-image:linear-gradient(90deg,transparent 8px,#000 64px,#000 calc(100% - 64px),transparent calc(100% - 8px))}'
    +'#r4gEd .etabs::-webkit-scrollbar{display:none}#r4gEd .ehd,#r4gEd .etabs{flex:none}#r4gEd .etabs button{flex-shrink:0}'
    +'#r4gEd .etabs button{flex:none;display:inline-flex;align-items:center;gap:7px;height:40px;padding:0 14px 0 11px;border-radius:12px;border:0;background:#f6f1e9;color:#57534e;font:inherit;font-size:.84rem;font-weight:700;letter-spacing:-.005em;cursor:pointer;white-space:nowrap;transition:background .15s,color .15s,box-shadow .15s}'
    +'#r4gEd .etabs button svg{width:18px;height:18px;flex:none;color:#b49a7c}'
    +'#r4gEd .etabs button:hover{background:#efe6d9;color:#292524}'
    +'#r4gEd .etabs button.on{background:linear-gradient(135deg,#fb923c,#ea580c);color:#fff;box-shadow:0 8px 18px -10px rgba(234,88,12,.85)}#r4gEd .etabs button.on svg{color:#fff}'
    +'#r4gEd .etabs button:focus-visible{outline:2px solid #b45309;outline-offset:2px}'
    +'#r4gEd .ct,#r4gEdit .ct{display:inline-grid;place-items:center;min-width:19px;height:19px;padding:0 5px;box-sizing:border-box;border-radius:99px;background:#fff;color:#78716c;font-size:.68rem;font-weight:800;box-shadow:inset 0 0 0 1px #e7dccb}'
    +'#r4gEd .etabs button.on .ct{background:rgba(255,255,255,.24);color:#fff;box-shadow:none}'
    +'#r4gEd .ep{overflow:hidden}#r4gEd .ebody{flex:1 1 auto;min-height:0;overflow-y:auto;padding:14px 18px 28px;overscroll-behavior:contain}'
    +'#r4gEd .eg2{display:grid;grid-template-columns:1fr 1fr;gap:10px 12px}'
    +'#r4gEd .ebtn+.eshow-kr{margin-top:14px}'
    +'#r4gEd .eshow{display:flex;align-items:center;gap:9px;padding:10px 12px;margin:0 0 12px;border:1.5px solid #f1e6d4;border-radius:12px;background:#fffaf2;font-size:.88rem;font-weight:600;color:#44403c;cursor:pointer}#r4gEd .eshow input{width:18px;height:18px;accent-color:#d97706;margin:0}'
    +'#r4gEd .ef{display:flex;flex-direction:column;gap:4px;min-width:0}#r4gEd .ef span{font-size:.76rem;font-weight:700;color:#57534e}'
    +'#r4gEd .ef input,#r4gEd .ef textarea{font:inherit;font-size:16px;padding:9px 11px;border:1.5px solid #e7e0d4;border-radius:10px;background:#fffdf9;color:#1c1917;width:100%;box-sizing:border-box;min-width:0}'
    +'#r4gEd .ef textarea{resize:vertical;line-height:1.45}#r4gEd .ef input:focus,#r4gEd .ef textarea:focus{outline:none;border-color:#f59e0b;box-shadow:0 0 0 3px rgba(245,158,11,.18)}'
    +'#r4gEd .ewide{margin-top:10px}'
    +'#r4gEd .eitem{border:1px solid #ece4d8;border-radius:14px;padding:0 12px;margin-bottom:10px;background:#fff}'
    +'#r4gEd .eitem>summary{cursor:pointer;padding:12px 0;font-weight:750;font-size:.92rem;color:#1c1917;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}'
    +'#r4gEd .eitem[open]{padding-bottom:12px}#r4gEd .erow{display:flex;gap:14px;justify-content:flex-end;margin-top:10px}'
    +'#r4gEd .elink{font:inherit;font-size:.8rem;font-weight:700;border:0;background:none;color:#78716c;cursor:pointer;padding:4px 0}#r4gEd .edel{color:#b91c1c}'
    +'#r4gEd .ebtn{font:inherit;font-size:.86rem;font-weight:800;margin-top:12px;padding:10px 14px;border-radius:12px;border:1.5px solid #fdba74;background:#fff;color:#9a3412;cursor:pointer}'
    +'#r4gEd .eadd{width:100%;border-style:dashed}'
    +'#r4gEd .enote{font-size:.78rem;color:#78716c;margin:10px 0 0;line-height:1.45}'
    +'#r4gEd .eskills{display:flex;flex-wrap:wrap;gap:6px;margin-bottom:12px}'
    +'#r4gEd .eskill{font:inherit;font-size:.84rem;font-weight:650;padding:6px 10px;border-radius:99px;border:1px solid #e7e0d4;background:#faf7f2;color:#1c1917;cursor:pointer}#r4gEd .eskill i{font-style:normal;color:#a8a29e;margin-left:2px}'
    +'#r4gEd .eskill:hover{border-color:#fca5a5;background:#fef2f2}'
    +'@media(max-width:768px){'
      +'#r4gEd .ep{top:auto;left:0;width:auto;height:58vh;height:58dvh;border-left:0;border-radius:20px 20px 0 0;box-shadow:0 -18px 40px -16px rgba(60,40,10,.35);transform:translateY(105%)}'
      +'html.r4g-edopen body{padding-bottom:58vh}html.r4g-edopen #r4gTabs{position:static}'
      +'#r4gEd .ehd{padding:14px 16px 8px}#r4gEd .etabs{padding:6px 16px 14px;scroll-padding:0 16px}#r4gEd .ebody{padding:12px 16px 24px}'
      +'#r4gEd .eg2{grid-template-columns:1fr}'
      +'#r4gTabs{margin:14px 0 0;padding:10px 0 8px}#r4gTabs .r4g-st .l{font-size:.7rem}'
    +'}'
    +'@media(prefers-reduced-motion:reduce){#r4gEd .ep,html.r4g-edanim #r4pvHost,html.r4g-edanim #resumeOutput{transition:none!important}}'
    +'#s8Side>#r4rCoach{margin:14px 0 0!important}'
    /* changes show at once: a short glow on the resume, and on phones a pill when it is off-screen */
    +'.r4g-upd{animation:r4gUpd 1.6s ease-out}@keyframes r4gUpd{0%{box-shadow:0 0 0 0 rgba(234,88,12,.0)}20%{box-shadow:0 0 0 6px rgba(234,88,12,.35)}100%{box-shadow:0 0 0 0 rgba(234,88,12,0)}}'
    +'#r4gPill{position:fixed;left:50%;bottom:calc(env(safe-area-inset-bottom,0px) + 92px);transform:translate(-50%,20px);opacity:0;pointer-events:none;z-index:100002;display:flex;align-items:center;gap:8px;font:inherit;font-size:.9rem;font-weight:800;padding:11px 18px;border-radius:99px;border:0;background:#15803d;color:#fff;box-shadow:0 12px 28px -10px rgba(21,128,61,.6);transition:opacity .25s,transform .25s;cursor:pointer;white-space:nowrap}'
    +'#r4gPill.on{opacity:1;transform:translate(-50%,0);pointer-events:auto}'
    +'@media(prefers-reduced-motion:reduce){.r4g-upd{animation:none}#r4gPill{transition:none}}'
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
    try{ sessionStorage.setItem('_r4sSec',k); }catch(e){}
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
    detLi=ul.querySelector('.step-item[data-r4s="details"]');            /* already in the page HTML (no layout jump) */
    if(detLi){ detLi.removeAttribute('onclick'); detLi.onclick=null; }
    else { detLi=document.createElement('li'); detLi.className='step-item'; detLi.setAttribute('data-r4s','details');
      detLi.innerHTML='<div class="step-num"><span>3</span></div><span class="step-label">Details</span>';
      li2.parentNode.insertBefore(detLi,li2.nextSibling); }
    detLi.addEventListener('click',function(){ go(3); });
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
    mpb(); navWatch(); navSoon();
    if(JB.built) setTimeout(jfab,0);
    try{ var n0=curStep(); document.documentElement.classList.toggle('r4s-exp',n0===1||n0===2);   /* no floating Resume AI on Basic info and Experience */ }catch(e){}
    /* landing page: details mode off, or the "Your details" block shows under the hero */
    var n=curStep(); if(!n){ document.body.classList.remove('r4s-g3'); return; } var g=group(n);
    document.body.classList.toggle('r4s-g3',g===3);
    if(detLi){ detLi.classList.toggle('active',g===3); detLi.classList.toggle('completed',g===4); }
    header();
    if(g===4&&G8.built){ if(prevGroup!==4){ G8.on='review'; G8.seen={}; } g8apply(); }
    if(g!==4&&G8.built){ edClose(); pvOff(); }
    if(g===1&&S1.built){ if(prevGroup===2) S1.on='links'; s1tabs(); }
    if(g===2&&prevGroup!==2&&JB.built){ var L=jobs(); if(L.length){ JB.on=prevGroup===3?L[L.length-1]:L[0]; jtabs(); } }
    if(g===3){
      shape();
      var t=target, fresh=prevGroup!==3; target=null;
      var k=t?CARD[t.n]:null, o=order();
      /* a reload reopening this step comes back to the section the person was on */
      var sv=null; try{ sv=window._r4uQuickReload?sessionStorage.getItem('_r4sSec'):null; }catch(e){}
      if(fresh&&sv&&o.indexOf(sv)>=0&&!(t&&t.ex)) setSec(sv,true);
      else if(k&&(t.ex||(t.n>=4&&t.n<=6))) setSec(k,fresh);
      else if(fresh) setSec(prevGroup===4?o[o.length-1]:o[0],true);
      else tabs();
    }
    prevGroup=g;
  }
  /* "open exactly this section" travels in a flag of ours: other wrappers may sit outside ours */
  var goEx=false, wrapped=false;
  function go(n,ex){ goEx=!!ex; try{ window.goToStep(n); }catch(e){} goEx=false; }
  function wrap(){
    if(wrapped) return true;
    if(typeof window.goToStep!=='function') return false;
    if(window.goToStep.__r4s){ wrapped=true; return true; }
    var og=window.goToStep;
    /* lay the step out before the browser paints it (a later task let a half-ready frame show), then once more after */
    var w=function(n){ target={n:+n,ex:goEx||!!w.__ex}; w.__ex=0; goEx=false; var r=og.apply(this,arguments); var t0=target; try{ sync(); }catch(e){} if(t0&&!target) target=null; setTimeout(sync,0); return r; };
    w.__r4s=1; window.goToStep=w; wrapped=true; return true;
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
  window.r4uJobShow=function(card){ try{ if(jobs().indexOf(card)>=0) jshow(card); }catch(e){} };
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
    try{ ctBuild(W.contact); }catch(e){}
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
  function s1show(k,noScroll){ S1.on=k; if(k==='links') lkRefresh(); if(k==='contact') ctRefresh(); s1tabs(); if(!noScroll) s1top(); track('basic '+k); }
  function s1tabs(){
    var box=$('r4pTabs'); if(!box) return; var i=S1O.indexOf(S1.on);
    box.innerHTML=S1O.map(function(k){ var d=s1done(k)&&k!==S1.on; return '<button type="button" role="tab" data-k="'+k+'" class="r4s-tab'+(k===S1.on?' on':'')+(d?' done':'')+'" aria-selected="'+(k===S1.on)+'"><i>'+(d?'✓':S1T[k][0])+'</i>'+S1T[k][1]+'</button>'; }).join('');
    Array.prototype.forEach.call(box.querySelectorAll('button'),function(b){ b.onclick=function(){ s1show(b.getAttribute('data-k')); }; });
    var on=box.querySelector('.on'); if(on) try{ box.scrollLeft=Math.max(0,on.offsetLeft-(box.clientWidth-on.offsetWidth)/2); }catch(e){}
    Array.prototype.forEach.call(document.querySelectorAll('#step1 > .r4p-sec'),function(s){ s.classList.toggle('on',s.getAttribute('data-k')===S1.on); });
    /* the 60-second builder is the alternative to uploading: it sits under the upload box */
    var fe=$('r4fEntry'), sw=document.querySelector('#step1 > .r4p-sec[data-k="start"]'); if(fe&&sw&&fe.parentNode!==sw) sw.appendChild(fe);
    $('r4pCount').textContent='Section '+(i+1)+' of '+S1O.length;
    var bk=$('r4pBack'), nx=$('r4pNext');
    bk.style.display=i>0?'':'none'; if(i>0) bk.innerHTML=lbl('Back','← '+S1T[S1O[i-1]][1]);
    nx.innerHTML=lbl('Next',(i<S1O.length-1?S1T[S1O[i+1]][1]:'Experience')+' →');
    nx.style.gridColumn=i>0?'':'2';   /* stays on the right when there is no Back (desktop) */
    try{ nx.parentNode.classList.toggle('r4-solo',i===0); }catch(e){}   /* phones: full width when alone */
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


  /* ── Contact: icons, live checks, email domain + typo help, phone tidy-up, city suggestions,
        Enter moves on, and a live "on your resume" line. Only adds UI around the original inputs:
        their ids, values and oninput handlers are untouched, so saving and the preview work as before. ── */
  var CT={built:false};
  var CT_DOM=['gmail.com','yahoo.com','outlook.com','hotmail.com','icloud.com','rediffmail.com','yahoo.co.in','live.com'];
  var CT_FIX={'gmial.com':'gmail.com','gmal.com':'gmail.com','gmai.com':'gmail.com','gamil.com':'gmail.com','gnail.com':'gmail.com','gmail.co':'gmail.com','gmail.con':'gmail.com','gmail.cm':'gmail.com','gmail.in':'gmail.com','gmaill.com':'gmail.com','gmail.om':'gmail.com',
    'yaho.com':'yahoo.com','yahooo.com':'yahoo.com','yahoo.con':'yahoo.com','yahoo.co':'yahoo.com','yaoo.com':'yahoo.com','hotmial.com':'hotmail.com','hotmal.com':'hotmail.com','hotmail.con':'hotmail.com','outlok.com':'outlook.com','outloo.com':'outlook.com','outlook.con':'outlook.com','icloud.con':'icloud.com','redifmail.com':'rediffmail.com','rediffmail.con':'rediffmail.com'};
  var CT_CITY=('Mumbai|Maharashtra;Pune|Maharashtra;Nagpur|Maharashtra;Nashik|Maharashtra;Thane|Maharashtra;Navi Mumbai|Maharashtra;Aurangabad|Maharashtra;Delhi|India;New Delhi|Delhi;Noida|Uttar Pradesh;Greater Noida|Uttar Pradesh;Gurugram|Haryana;Faridabad|Haryana;Ghaziabad|Uttar Pradesh;'
    +'Bengaluru|Karnataka;Mysuru|Karnataka;Mangaluru|Karnataka;Hubballi|Karnataka;Hyderabad|Telangana;Warangal|Telangana;Chennai|Tamil Nadu;Coimbatore|Tamil Nadu;Madurai|Tamil Nadu;Tiruchirappalli|Tamil Nadu;Kolkata|West Bengal;Durgapur|West Bengal;Siliguri|West Bengal;'
    +'Ahmedabad|Gujarat;Surat|Gujarat;Vadodara|Gujarat;Rajkot|Gujarat;Gandhinagar|Gujarat;Jaipur|Rajasthan;Jodhpur|Rajasthan;Udaipur|Rajasthan;Kota|Rajasthan;Lucknow|Uttar Pradesh;Kanpur|Uttar Pradesh;Varanasi|Uttar Pradesh;Agra|Uttar Pradesh;Prayagraj|Uttar Pradesh;Meerut|Uttar Pradesh;'
    +'Patna|Bihar;Gaya|Bihar;Ranchi|Jharkhand;Jamshedpur|Jharkhand;Dhanbad|Jharkhand;Bhubaneswar|Odisha;Cuttack|Odisha;Raipur|Chhattisgarh;Bhopal|Madhya Pradesh;Indore|Madhya Pradesh;Gwalior|Madhya Pradesh;Jabalpur|Madhya Pradesh;Chandigarh|India;Ludhiana|Punjab;Amritsar|Punjab;Jalandhar|Punjab;Mohali|Punjab;'
    +'Dehradun|Uttarakhand;Haridwar|Uttarakhand;Shimla|Himachal Pradesh;Jammu|Jammu and Kashmir;Srinagar|Jammu and Kashmir;Guwahati|Assam;Shillong|Meghalaya;Imphal|Manipur;Kochi|Kerala;Thiruvananthapuram|Kerala;Kozhikode|Kerala;Thrissur|Kerala;Visakhapatnam|Andhra Pradesh;Vijayawada|Andhra Pradesh;Tirupati|Andhra Pradesh;Guntur|Andhra Pradesh;'
    +'Panaji|Goa;Margao|Goa;Puducherry|India;Dubai|UAE;Abu Dhabi|UAE;Singapore|Singapore;London|UK;Toronto|Canada;Remote|India').split(';').map(function(x){ x=x.split('|'); return {c:x[0],s:x[1],v:x[0]+', '+x[1]}; });
  var CT_IC={
    email:'<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2.5"/><path d="m4 7 8 6 8-6"/></svg>',
    phone:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6.6 3.5h2.6l1.4 4.1-2 1.4a12 12 0 0 0 6.4 6.4l1.4-2 4.1 1.4v2.6a2 2 0 0 1-2.2 2A16.6 16.6 0 0 1 4.6 5.7a2 2 0 0 1 2-2.2z"/></svg>',
    location:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 0 1 13 0c0 5.4-6.5 11-6.5 11z"/><circle cx="12" cy="10" r="2.4"/></svg>'};
  var CT_OK='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5.5 12.3l4 4L18.5 7.5"/></svg>';
  function ctCss(){
    if($('r4cCss')) return; var s=document.createElement('style'); s.id='r4cCss';
    s.textContent=''
    +'#step1 .r4c-g .form-label{transition:color .2s}'
    +'#step1 .r4c-g:focus-within .form-label{color:var(--accent,#b45309)}'
    +'.r4c-f{position:relative}'
    +'#step1 .r4c-f>input{padding-left:44px;padding-right:42px;min-height:48px;font-size:1rem;letter-spacing:.005em;transition:border-color .2s,box-shadow .2s,background-color .2s}'
    +'#step1 .r4c-f>input:hover{border-color:#c4b8a8}'
    +'#step1 .r4c-f>input:focus{border-color:var(--accent,#b45309);box-shadow:0 0 0 4px rgba(217,119,6,.14),0 6px 18px -10px rgba(180,83,9,.45);background:#fffdf9}'
    +'.r4c-ic{position:absolute;left:14px;top:50%;width:20px;height:20px;margin-top:-10px;color:#a8a29e;pointer-events:none;transition:color .2s,transform .2s}'
    +'.r4c-ic svg,.r4c-ok svg{width:100%;height:100%;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}'
    +'.r4c-f:focus-within .r4c-ic{color:var(--accent,#b45309);transform:scale(1.06)}'
    +'.r4c-f.ok .r4c-ic{color:#15803d}'
    +'#step1 .r4c-f.ok>input:not(:focus){border-color:#86c99b}'
    +'.r4c-ok{position:absolute;right:12px;top:50%;width:22px;height:22px;margin-top:-11px;border-radius:50%;background:#16a34a;color:#fff;padding:4px;opacity:0;transform:scale(.4);transition:opacity .2s,transform .25s cubic-bezier(.34,1.56,.64,1);pointer-events:none}'
    +'.r4c-ok svg{stroke-width:3}'
    +'.r4c-f.ok .r4c-ok{opacity:1;transform:scale(1)}'
    +'.r4c-hint{min-height:0;font-size:.8rem;line-height:1.4;color:var(--muted,#6b7280);margin-top:7px}'
    +'.r4c-hint:empty{display:none}'
    +'.r4c-hint.warn{color:#b45309}'
    +'.r4c-hint b{font-weight:700;color:var(--text,#1a1a1a)}'
    +'.r4c-chip{display:inline-block;margin:0 6px 2px 0;font:inherit;font-size:.8rem;font-weight:600;padding:5px 11px;border-radius:999px;border:1px solid #f1d9b9;background:#fff7ed;color:#9a3412;cursor:pointer;transition:background .15s,border-color .15s,transform .1s;animation:r4cIn .18s ease-out both}'
    +'.r4c-chip:hover,.r4c-chip.on{background:#ffedd5;border-color:#f59e0b}'
    +'.r4c-chip:active{transform:scale(.96)}'
    +'.r4c-fix{font:inherit;font-size:.8rem;font-weight:700;padding:0;border:0;background:none;color:#9a3412;text-decoration:underline;text-underline-offset:3px;cursor:pointer}'
    +'.r4c-cnt{font-variant-numeric:tabular-nums}'
    +'.r4c-dd{position:absolute;left:0;right:0;top:calc(100% + 6px);z-index:40;background:#fff;border:1px solid #ece6dc;border-radius:12px;box-shadow:0 14px 34px -12px rgba(60,40,20,.28);padding:6px;margin:0;list-style:none;animation:r4cIn .16s ease-out both}'
    +'.r4c-dd li{display:flex;align-items:center;gap:10px;padding:10px 12px;border-radius:8px;cursor:pointer;font-size:.93rem;color:var(--text,#1a1a1a)}'
    +'.r4c-dd li .r4c-cn{font-weight:500}'
    +'.r4c-dd li span{color:var(--muted,#6b7280);font-size:.82rem}'
    +'.r4c-dd li mark{background:none;color:var(--accent,#b45309);font-weight:700}'
    +'.r4c-dd li.on,.r4c-dd li:hover{background:#fff4e6}'
    +'.r4c-dd li svg{width:16px;height:16px;flex:none;fill:none;stroke:#c2410c;stroke-width:1.8}'
    +'#r4cCard{margin-top:6px;border:1px dashed #e7d7c1;border-radius:14px;background:linear-gradient(180deg,#fffaf3,#fff);padding:14px 16px 15px}'
    +'#r4cCard .r4c-k{font-size:.66rem;font-weight:800;letter-spacing:.09em;text-transform:uppercase;color:#b45309;margin-bottom:9px;display:flex;align-items:center;gap:6px}'
    +'#r4cCard .r4c-k:before{content:"";width:6px;height:6px;border-radius:50%;background:#f59e0b;box-shadow:0 0 0 3px rgba(245,158,11,.18)}'
    +'#r4cCard .r4c-nm{font-family:Georgia,"Times New Roman",serif;font-size:1.15rem;font-weight:700;color:#1c1917;line-height:1.25}'
    +'#r4cCard .r4c-jt{font-size:.82rem;color:#57534e;margin-top:2px}'
    +'#r4cCard .r4c-ln{display:flex;flex-wrap:wrap;gap:4px 14px;margin-top:9px;font-size:.84rem;color:#292524}'
    +'#r4cCard .r4c-ln span{display:inline-flex;align-items:center;gap:5px;min-width:0;overflow-wrap:anywhere;transition:color .25s,background-color .4s;border-radius:4px}'
    +'#r4cCard .r4c-ln span.e{color:#a8a29e;font-style:italic}'
    +'#r4cCard .r4c-ln span.f{background:#fef3c7}'
    +'#r4cCard .r4c-ln svg{width:14px;height:14px;flex:none;fill:none;stroke:currentColor;stroke-width:1.8;opacity:.75}'
    +'#step1.r4p-mode .r4p-sec[data-k="contact"] .form-grid-2:last-of-type{margin-bottom:0}'
    +'@media (hover:hover) and (pointer:fine){#step1 .r4c-g .phone-link{display:none!important}}'
    +'@keyframes r4cIn{from{opacity:0;transform:translateY(-3px)}to{opacity:1;transform:none}}'
    +'@media (prefers-reduced-motion:reduce){.r4c-ok,.r4c-ic,.r4c-chip,.r4c-dd{transition:none!important;animation:none!important}}';
    document.head.appendChild(s);
  }
  function ctEmailOk(v){ return /^[^\s@]+@[^\s@.]+(\.[^\s@.]+)*\.[a-z]{2,}$/i.test(v); }
  function ctDigits(v){ return String(v||'').replace(/\D/g,''); }
  function ctPhoneOk(v){ var d=ctDigits(v); return d.length>=10&&d.length<=13; }
  /* Indian numbers read as "+91 98765 43210"; anything else is left as typed */
  function ctPhoneFmt(v){ var d=ctDigits(v);
    if(d.length===12&&/^91[6-9]/.test(d)) d=d.slice(2); else if(d.length===11&&/^0[6-9]/.test(d)) d=d.slice(1); else if(!(d.length===10&&/^[6-9]/.test(d))) return v;
    if(String(v).trim().charAt(0)==='+'&&!/^\+\s*91/.test(String(v).trim())) return v;
    return '+91 '+d.slice(0,5)+' '+d.slice(5); }
  function ctSet(inp,v){ inp.value=v; try{ inp.dispatchEvent(new Event('input',{bubbles:true})); inp.dispatchEvent(new Event('change',{bubbles:true})); }catch(e){} }
  function ctWrap(id){
    var inp=$(id); if(!inp||inp.parentNode.classList.contains('r4c-f')) return null;
    var w=document.createElement('div'); w.className='r4c-f'; inp.parentNode.insertBefore(w,inp); w.appendChild(inp);
    var ic=document.createElement('span'); ic.className='r4c-ic'; ic.innerHTML=CT_IC[id]; w.insertBefore(ic,inp);
    var ok=document.createElement('span'); ok.className='r4c-ok'; ok.innerHTML=CT_OK; w.appendChild(ok);
    var h=document.createElement('div'); h.className='r4c-hint'; h.id='r4cH-'+id; h.setAttribute('aria-live','polite'); w.parentNode.insertBefore(h,w.nextSibling);
    var g=inp.closest('.form-group'); if(g) g.classList.add('r4c-g');
    inp.setAttribute('aria-describedby',h.id); inp.setAttribute('enterkeyhint','next');
    return {i:inp,w:w,h:h};
  }
  function ctHint(f,html,warn){ if(f.h.innerHTML!==html) f.h.innerHTML=html; f.h.classList.toggle('warn',!!warn); }
  function ctNextField(id){
    var order=['email','phone','location'], i=order.indexOf(id);
    if(i<order.length-1){ var n=$(order[i+1]); if(n){ n.focus(); try{ n.setSelectionRange(n.value.length,n.value.length); }catch(e){} } }
    else { var nx=$('r4pNext'); if(nx){ $(id).blur(); nx.click(); } }
  }
  /* phones: keep the focused field (and the city list under it) clear of the sticky header, the Back/Next bar and the keyboard */
  function ctReveal(inp,room){
    try{
      if(!window.matchMedia('(max-width: 768px)').matches) return;
      setTimeout(function(){
        var g=inp.closest('.form-group')||inp, r=g.getBoundingClientRect(), vh=window.visualViewport?window.visualViewport.height:window.innerHeight;
        var hdr=$('mobileHeader'), top=hdr&&getComputedStyle(hdr).display!=='none'?hdr.getBoundingClientRect().bottom:0;
        var nav=$('r4pNav'), bot=vh; if(nav&&/fixed|sticky/.test(getComputedStyle(nav).position)) bot=Math.min(bot,nav.getBoundingClientRect().top);
        var need=r.bottom+(room||0)+12;
        if(r.top>=top+8&&need<=bot) return;
        var dy=r.top-top-12; var m=$('main');
        if(getComputedStyle(document.body).position==='fixed'&&m) m.scrollTo({top:Math.max(0,m.scrollTop+dy),behavior:'smooth'});
        else window.scrollTo({top:Math.max(0,window.scrollY+dy),behavior:'smooth'});
      },60);
    }catch(e){}
  }
  function ctBuild(sec){
    if(CT.built||!sec) return; var E=ctWrap('email'), P=ctWrap('phone'), Lc=ctWrap('location'); if(!E||!P||!Lc) return;
    CT.built=true; CT.E=E; CT.P=P; CT.L=Lc; ctCss();
    E.i.setAttribute('autocomplete','email'); E.i.setAttribute('inputmode','email'); E.i.setAttribute('autocapitalize','off'); E.i.setAttribute('autocorrect','off'); E.i.setAttribute('spellcheck','false');
    P.i.setAttribute('autocomplete','tel'); P.i.setAttribute('inputmode','tel');
    Lc.i.setAttribute('autocomplete','off'); Lc.i.setAttribute('role','combobox'); Lc.i.setAttribute('aria-autocomplete','list'); Lc.i.setAttribute('aria-expanded','false');

    /* email: domain chips after "@", "did you mean" for common typos */
    function eHint(blurred){
      var v=String(E.i.value||'').trim(), at=v.indexOf('@'), ok=ctEmailOk(v); E.w.classList.toggle('ok',ok);
      if(at>0&&at===v.lastIndexOf('@')){
        var dom=v.slice(at+1).toLowerCase(), fix=CT_FIX[dom];
        if(fix){ ctHint(E,'Did you mean <button type="button" class="r4c-fix" data-v="'+esc(v.slice(0,at+1)+fix)+'">'+esc(v.slice(0,at+1)+fix)+'</button>?',true); return; }
        if(!blurred&&CT_DOM.indexOf(dom)<0){ var m=CT_DOM.filter(function(d){ return d.indexOf(dom)===0&&d!==dom; }).slice(0,4);
          if(m.length){ ctHint(E,m.map(function(d){ return '<button type="button" class="r4c-chip" data-v="'+esc(v.slice(0,at+1)+d)+'">@'+esc(d)+'</button>'; }).join('')); return; } }
      }
      if(blurred&&v&&!ok){ ctHint(E,'That doesn\u2019t look like an email yet \u2014 e.g. <b>name@gmail.com</b>',true); return; }
      ctHint(E,'');
    }
    E.h.addEventListener('mousedown',function(e){ if(e.target.closest('button')) e.preventDefault(); });
    E.h.addEventListener('click',function(e){ var b=e.target.closest('button[data-v]'); if(!b) return; ctSet(E.i,b.getAttribute('data-v')); try{ E.i.focus(); E.i.setSelectionRange(E.i.value.length,E.i.value.length); }catch(x){} eHint(); track(b.classList.contains('r4c-fix')?'email typo fixed':'email domain chip'); });
    E.i.addEventListener('input',function(){ eHint(); ctCard('e'); });
    E.i.addEventListener('blur',function(){ var v=E.i.value, t=v.trim(); if(t!==v) ctSet(E.i,t); eHint(true); });
    E.i.addEventListener('focus',function(){ eHint(); ctReveal(E.i,40); });
    P.i.addEventListener('focus',function(){ ctReveal(P.i,30); });

    /* phone: digits only (plus + - ( ) and spaces), a counter while typing, tidy "+91 98765 43210" on leaving */
    function pHint(blurred){
      var v=String(P.i.value||''), d=ctDigits(v), ok=ctPhoneOk(v); P.w.classList.toggle('ok',ok);
      if(!d){ ctHint(P,''); return; }
      if(!blurred&&!ok&&v.trim().charAt(0)!=='+'&&d.length<10){ ctHint(P,'<span class="r4c-cnt"><b>'+d.length+'</b> of 10 digits</span>'); return; }
      if(blurred&&!ok){ ctHint(P,d.length<10?'Looks short \u2014 a mobile number has 10 digits':'Looks long \u2014 check the number',true); return; }
      ctHint(P,'');
    }
    P.i.addEventListener('input',function(){ var v=P.i.value, c=v.replace(/[^\d+\-()\s]/g,''); if(c!==v){ var pos=P.i.selectionStart-(v.length-c.length); P.i.value=c; try{ P.i.setSelectionRange(pos,pos); }catch(e){} } pHint(); ctCard('p'); });
    P.i.addEventListener('blur',function(){ var v=P.i.value, f=ctPhoneFmt(v.trim()); if(f!==v) ctSet(P.i,f); pHint(true); ctCard(); });

    /* location: suggestions for Indian cities (and a few abroad), arrow keys + Enter */
    var dd=null, act=-1, list=[];
    function lClose(){ if(dd){ dd.remove(); dd=null; } act=-1; list=[]; Lc.i.setAttribute('aria-expanded','false'); Lc.i.removeAttribute('aria-activedescendant'); }
    function lPaint(){ if(!dd) return; Array.prototype.forEach.call(dd.children,function(li,i){ li.classList.toggle('on',i===act); li.setAttribute('aria-selected',i===act); }); if(act>=0) Lc.i.setAttribute('aria-activedescendant','r4cO'+act); }
    function lOpen(){
      var q=String(Lc.i.value||'').trim().toLowerCase(); if(q.length<2||q.indexOf(',')>=0){ lClose(); return; }
      var a=CT_CITY.filter(function(x){ return x.c.toLowerCase().indexOf(q)===0; }), b=CT_CITY.filter(function(x){ return x.c.toLowerCase().indexOf(q)>0; });
      list=a.concat(b).slice(0,5); if(!list.length){ lClose(); return; }
      if(!dd){ dd=document.createElement('ul'); dd.className='r4c-dd'; dd.id='r4cDd'; dd.setAttribute('role','listbox'); Lc.w.appendChild(dd); Lc.i.setAttribute('aria-controls','r4cDd'); Lc.i.setAttribute('aria-expanded','true');
        dd.addEventListener('mousedown',function(e){ e.preventDefault(); });
        dd.addEventListener('click',function(e){ var li=e.target.closest('li'); if(li) lPick(+li.getAttribute('data-i')); }); }
      dd.innerHTML=list.map(function(x,i){ var c=esc(x.c), k=x.c.toLowerCase().indexOf(q); if(k>=0) c=esc(x.c.slice(0,k))+'<mark>'+esc(x.c.slice(k,k+q.length))+'</mark>'+esc(x.c.slice(k+q.length));
        return '<li role="option" id="r4cO'+i+'" data-i="'+i+'">'+CT_IC.location+'<b class="r4c-cn">'+c+'</b><span>'+esc(x.s)+'</span></li>'; }).join('');
      act=-1; lPaint();
    }
    function lPick(i){ var x=list[i]; if(!x) return; ctSet(Lc.i,x.v); lClose(); lHint(); ctCard('l'); track('city suggestion'); setTimeout(function(){ try{ Lc.i.focus(); Lc.i.setSelectionRange(Lc.i.value.length,Lc.i.value.length); }catch(e){} },0); }
    function lHint(){ Lc.w.classList.toggle('ok',!dd&&String(Lc.i.value||'').trim().length>=2); }
    Lc.i.addEventListener('input',function(){ if(document.activeElement===Lc.i) lOpen(); lHint(); ctCard('l'); });
    Lc.i.addEventListener('focus',function(){ ctReveal(Lc.i,250); ctHint(Lc,String(Lc.i.value||'').trim()?'':'City and state is enough \u2014 no full address'); });
    Lc.i.addEventListener('blur',function(){ setTimeout(function(){ lClose(); lHint(); },120); var v=Lc.i.value, t=v.trim().replace(/\s+/g,' ').replace(/\s*,\s*/g,', '); if(t!==v) ctSet(Lc.i,t); ctHint(Lc,''); lHint(); });

    /* Enter moves on; arrows drive the city list */
    sec.addEventListener('keydown',function(e){
      var id=e.target&&e.target.id; if(!/^(email|phone|location)$/.test(id||'')) return;
      if(id==='location'&&dd){
        if(e.key==='ArrowDown'){ e.preventDefault(); act=(act+1)%list.length; lPaint(); return; }
        if(e.key==='ArrowUp'){ e.preventDefault(); act=(act-1+list.length)%list.length; lPaint(); return; }
        if(e.key==='Escape'){ lClose(); return; }
        if(e.key==='Enter'&&act>=0){ e.preventDefault(); lPick(act); return; }
      }
      if(e.key==='Tab'&&id==='email'){ var c=E.h.querySelector('.r4c-chip'); if(c&&!e.shiftKey&&String(E.i.value).slice(-1)==='@'){ /* "name@" + Tab → first suggestion */ e.preventDefault(); c.click(); return; } }
      if(e.key==='Enter'&&!e.isComposing){ e.preventDefault(); ctNextField(id); }
    });

    /* live "on your resume" line */
    var card=document.createElement('div'); card.id='r4cCard'; card.setAttribute('aria-hidden','true');
    card.innerHTML='<div class="r4c-k">On your resume</div><div class="r4c-nm"></div><div class="r4c-jt"></div><div class="r4c-ln"><span data-k="e"></span><span data-k="p"></span><span data-k="l"></span></div>';
    sec.appendChild(card);
    sec.addEventListener('focusin',function(){ ctCard(); });
    ctRefresh();
  }
  var ctFlashT=0;
  function ctCard(flash){
    var card=$('r4cCard'); if(!card) return;
    var nm=[s1val('firstName'),s1val('lastName')].filter(Boolean).join(' '), jt=s1val('jobTitle');
    var n=card.querySelector('.r4c-nm'), j=card.querySelector('.r4c-jt');
    n.textContent=nm||'Your name'; n.style.color=nm?'':'#a8a29e'; j.textContent=jt; j.style.display=jt?'':'none';
    var vals={e:[s1val('email'),'your.email@gmail.com','email'],p:[s1val('phone'),'phone number','phone'],l:[s1val('location'),'City, State','location']};
    Object.keys(vals).forEach(function(k){ var s=card.querySelector('[data-k="'+k+'"]'), v=vals[k], html=CT_IC[v[2]]+esc(v[0]||v[1]);
      if(s.innerHTML!==html) s.innerHTML=html; s.classList.toggle('e',!v[0]); });
    if(flash){ var f=card.querySelector('[data-k="'+flash+'"]'); if(f){ f.classList.add('f'); clearTimeout(ctFlashT); ctFlashT=setTimeout(function(){ Array.prototype.forEach.call(card.querySelectorAll('.f'),function(x){ x.classList.remove('f'); }); },500); } }
  }
  function ctRefresh(){
    if(!CT.built) return;
    CT.E.w.classList.toggle('ok',ctEmailOk(s1val('email'))); CT.P.w.classList.toggle('ok',ctPhoneOk(s1val('phone'))); CT.L.w.classList.toggle('ok',s1val('location').length>=2);
    ctCard();
  }

  /* ── Typing layer for every field in the builder (all steps, all sections, entries added later too).
        Works by event delegation and never moves an input: ids, values and the original oninput
        handlers stay as they were. Adds: a calmer focus glow, 16px text (no zoom-on-focus on iPhone),
        green ticks, suggestion lists (job titles, degrees), tidy-ups on leaving a field (dates →
        "Jun 2022", names → "Asha", links without https://), soft hints, Enter → next field. ── */
  var TY={on:false,dd:null,ddFor:null,ddAct:-1,ddList:[],ddPick:null};
  var TY_TITLES=('Software Engineer;Senior Software Engineer;Software Developer;Full Stack Developer;Frontend Developer;Backend Developer;Java Developer;Python Developer;Android Developer;iOS Developer;Web Developer;DevOps Engineer;Cloud Engineer;QA Engineer;Test Engineer;Data Analyst;Data Scientist;Data Engineer;Machine Learning Engineer;Business Analyst;Product Manager;Project Manager;Program Manager;Scrum Master;UI/UX Designer;Graphic Designer;'
    +'Digital Marketing Executive;Digital Marketing Manager;Marketing Executive;Marketing Manager;SEO Executive;Social Media Manager;Content Writer;Copywriter;Sales Executive;Sales Manager;Business Development Executive;Business Development Manager;Relationship Manager;Account Manager;Key Account Manager;Customer Support Executive;Customer Service Representative;Customer Success Manager;Telecaller;'
    +'HR Executive;HR Manager;HR Generalist;Talent Acquisition Specialist;Recruiter;Accountant;Senior Accountant;Chartered Accountant;Accounts Executive;Financial Analyst;Finance Manager;Auditor;Tax Consultant;Bank Officer;Operations Executive;Operations Manager;Supply Chain Executive;Logistics Coordinator;Purchase Executive;Store Manager;Retail Sales Associate;'
    +'Admin Executive;Office Assistant;Receptionist;Front Office Executive;Data Entry Operator;Back Office Executive;Teacher;Primary Teacher;Assistant Professor;Lecturer;Tutor;Nurse;Staff Nurse;Pharmacist;Lab Technician;Medical Representative;Doctor;Mechanical Engineer;Civil Engineer;Electrical Engineer;Electronics Engineer;Site Engineer;Production Engineer;Quality Engineer;Maintenance Engineer;'
    +'Hotel Manager;Chef;Delivery Executive;Driver;Electrician;Technician;Security Guard;Intern;Marketing Intern;Software Intern;Fresher;Consultant;Team Lead;Team Leader').split(';');
  var TY_DEG=('B.Tech;B.Tech Computer Science;B.Tech Mechanical Engineering;B.Tech Electronics;B.Tech Civil Engineering;B.E.;B.E. Computer Science;B.Sc;B.Sc Computer Science;B.Sc Nursing;B.Com;B.Com (Hons);BBA;BCA;BA;BA English;BA Economics;B.Ed;B.Pharm;BDS;MBBS;LLB;B.Arch;B.Des;'
    +'M.Tech;M.E.;M.Sc;M.Com;MBA;MBA Marketing;MBA Finance;MBA HR;MCA;MA;M.Ed;M.Pharm;LLM;Ph.D;PGDM;CA;CS;CMA;Diploma;Diploma in Engineering;Polytechnic Diploma;ITI;12th (HSC);12th Science;12th Commerce;12th Arts;10th (SSC)').split(';');
  var TY_ACR={iit:'IIT',iim:'IIM',nit:'NIT',iiit:'IIIT',bits:'BITS',aiims:'AIIMS',vit:'VIT',srm:'SRM',mit:'MIT',iisc:'IISc',ignou:'IGNOU',cbse:'CBSE',icse:'ICSE',du:'DU',jnu:'JNU',amu:'AMU',bhu:'BHU',tcs:'TCS',hcl:'HCL',ibm:'IBM',sbi:'SBI',hdfc:'HDFC',icici:'ICICI',lic:'LIC',isro:'ISRO',drdo:'DRDO',ongc:'ONGC',bhel:'BHEL',ntpc:'NTPC',kpmg:'KPMG',ey:'EY',pwc:'PwC',lnt:'L&T',
    it:'IT',hr:'HR',ui:'UI',ux:'UX','ui/ux':'UI/UX',ai:'AI',ml:'ML',seo:'SEO',qa:'QA',ceo:'CEO',cto:'CTO',cfo:'CFO',coo:'COO',vp:'VP',avp:'AVP',sr:'Sr',jr:'Jr',bpo:'BPO',kpo:'KPO',mba:'MBA',bba:'BBA',bca:'BCA',mca:'MCA',pgdm:'PGDM',iti:'ITI',btech:'B.Tech',mtech:'M.Tech',bcom:'B.Com',mcom:'M.Com',bsc:'B.Sc',msc:'M.Sc',ba:'BA',ma:'MA',phd:'Ph.D',llb:'LLB',mbbs:'MBBS',ca:'CA',sql:'SQL',aws:'AWS',ii:'II',iii:'III',iv:'IV',pvt:'Pvt',ltd:'Ltd',llp:'LLP',inc:'Inc'};
  var TY_SMALL={of:1,and:1,in:1,for:1,the:1,at:1,to:1,'&':1,on:1};
  var TY_MON=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
  function tyTitle(v){ /* only when the whole thing was typed in lower case — never touch "eBay" or "McKinsey" */
    if(!/[a-z]/.test(v)||/[A-Z]/.test(v)) return v;
    return v.split(/(\s+)/).map(function(w,i){ if(/^\s+$/.test(w)||!w) return w; var k=w.toLowerCase(), bare=k.replace(/[.,()]/g,'');
      if(TY_ACR[k]) return TY_ACR[k]; if(TY_ACR[bare]&&bare.length===k.length) return TY_ACR[bare];
      if(i>0&&TY_SMALL[k]) return k;
      return k.replace(/(^|[.\-\/(])([a-z])/g,function(m,a,b){ return a+b.toUpperCase(); }); }).join('');
  }
  function tyDate(v){ /* "06/2022", "2022-06", "june 22", "jun2022" → "Jun 2022"; "present"/"current" → "Present" */
    var s=String(v||'').trim(), l=s.toLowerCase(), m, mo=-1, y=null; if(!s) return {v:'',ok:true};
    if(/^(present|current|currently|now|till date|till now|ongoing|today|working)$/.test(l)) return {v:'Present',ok:true};
    if((m=l.match(/^(\d{1,2})\s*[\/\-. ]\s*(\d{4}|\d{2})$/))){ mo=+m[1]-1; y=m[2]; }
    else if((m=l.match(/^(\d{4})\s*[\/\-. ]\s*(\d{1,2})$/))){ y=m[1]; mo=+m[2]-1; }
    else if((m=l.match(/^([a-z]{3,9})\.?\s*[,'\-\/]?\s*(\d{4}|\d{2})$/))){ for(var i=0;i<12;i++){ if(m[1].indexOf(TY_MON[i].toLowerCase())===0&&('january february march april may june july august september october november december'.split(' ')[i]).indexOf(m[1])===0){ mo=i; break; } } y=m[2]; if(mo<0&&m[1]==='sept') mo=8; }
    else if(/^(19|20)\d{2}$/.test(l)) return {v:s,ok:true};
    if(mo<0||mo>11||y===null) return {v:s,ok:false};
    if(y.length===2){ var yy=+y, cy=new Date().getFullYear()%100; y=String(yy<=cy+6?2000+yy:1900+yy); }
    return {v:TY_MON[mo]+' '+y,ok:true};
  }
  function tyYm(v){ var d=tyDate(v); if(!d.ok||!d.v) return null; if(d.v==='Present') return 999999; var m=d.v.match(/^(?:([A-Z][a-z]{2}) )?(\d{4})$/); if(!m) return null; return +m[2]*100+(m[1]?TY_MON.indexOf(m[1])+1:1); }
  function tyYearOk(v){ var s=String(v||'').trim(), ny=new Date().getFullYear(); if(!s) return null; if(/pursuing|present|expected|ongoing|appearing/i.test(s)) return true;
    var ys=s.match(/\b(19|20)\d{2}\b/g); if(!ys) return false; return ys.every(function(y){ return +y>=1950&&+y<=ny+6; }); }
  function tyLink(v,host){ /* drop https://, www. and a trailing slash */
    var s=String(v||'').trim(); if(!s) return s; s=s.replace(/^https?:\/\//i,'').replace(/^www\./i,'').replace(/[?#].*$/,'').replace(/\/+$/,''); if(host&&new RegExp('^'+host.replace('.','\\.'),'i').test(s)) s=s.charAt(0).toLowerCase()+s.slice(1); return s; }

  /* what each field is — by id (and by class for the Key achievements rows, which have none) */
  function tyKind(el){
    if(!el||!el.matches) return null; if(el.closest('.r4c-f')) return null; /* Contact has its own */
    if(!el.closest('#step1,#step2,#step3,#step4,#step5,#step6,#step7,#step8')) return null;
    var id=el.id||'';
    if(el.matches('input[type="checkbox"],input[type="radio"],input[type="file"],input[type="hidden"],select,button')) return null;
    if(/^(skillInput|ghUsername)$/.test(id)) return 'own';
    if(/^(firstName|lastName)$/.test(id)) return 'name';
    if(id==='jobTitle'||/^exp-title-\d+$/.test(id)) return 'title';
    if(/^exp-co-\d+$/.test(id)||/^edu-sch-\d+$/.test(id)||/^award-org-\d+$/.test(id)) return 'org';
    if(/^exp-start-\d+$/.test(id)) return 'start';
    if(/^exp-end-\d+$/.test(id)) return 'end';
    if(/^edu-deg-\d+$/.test(id)) return 'deg';
    if(/^(edu-yr|award-year)-\d+$/.test(id)) return 'year';
    if(/^edu-gpa-\d+$/.test(id)) return 'gpa';
    if(id==='linkedin') return 'linkedin';
    if(id==='github') return 'github';
    if(el.closest('.r4l-row')||el.matches('input[type="url"]')) return 'url';
    if(el.matches('textarea,[contenteditable="true"]')) return 'long';
    if(el.matches('input')) return 'text';
    return null;
  }
  function tyCss(){
    if($('r4tCss')) return; var s=document.createElement('style'); s.id='r4tCss';
    var F='.step-content input[type="text"],.step-content input[type="url"],.step-content input:not([type]),.step-content textarea';
    var tick="url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24'%3E%3Ccircle cx='12' cy='12' r='11' fill='%2316a34a'/%3E%3Cpath d='M7 12.3l3.3 3.3L17.2 8.7' fill='none' stroke='%23fff' stroke-width='2.6' stroke-linecap='round' stroke-linejoin='round'/%3E%3C/svg%3E\")";
    s.textContent=''
    +F.split(',').map(function(x){ return x+':not(#skillInput)'; }).join(',')+'{font-size:1rem;min-height:46px;transition:border-color .2s,box-shadow .2s,background-color .2s,background-size .25s cubic-bezier(.34,1.56,.64,1)}'
    +'.step-content textarea{min-height:96px;line-height:1.5}'
    +F.split(',').map(function(x){ return x+':hover'; }).join(',')+'{border-color:#c4b8a8}'
    +F.split(',').map(function(x){ return x+':focus'; }).join(',')+',.step-content #skillInput:focus{border-color:var(--accent,#b45309);box-shadow:0 0 0 4px rgba(217,119,6,.14),0 6px 18px -10px rgba(180,83,9,.45);background-color:#fffdf9}'
    +'@media (pointer:coarse){.step-content #skillInput{font-size:16px!important}}'   /* phones: no iPhone zoom when tapping it */
    +'.step-content .rte-wrap{transition:border-color .2s,box-shadow .2s}'
    +'.step-content .rte-wrap:focus-within{border-color:var(--accent,#b45309)!important;box-shadow:0 0 0 4px rgba(217,119,6,.14)}'
    +'.step-content .form-group .form-label{transition:color .2s}'
    +'.step-content .form-group:focus-within>.form-label{color:var(--accent,#b45309)}'
    +'.step-content input.r4t-k{background-image:'+tick+';background-repeat:no-repeat;background-position:right 12px center;background-size:0 0;padding-right:40px}'
    +'.step-content input.r4t-k.r4t-ok{background-size:20px 20px}'
    +'.step-content input.r4t-k.r4t-ok:not(:focus){border-color:#86c99b}'
    +'.r4t-hint{font-size:.8rem;line-height:1.4;color:var(--muted,#6b7280);margin-top:7px}'
    +'.r4t-hint:empty{display:none}'
    +'.r4t-hint.warn{color:#b45309}'
    +'.r4t-hint b{color:var(--text,#1a1a1a)}'
    +'.r4t-chip{display:inline-block;margin:0 6px 2px 0;font:inherit;font-size:.8rem;font-weight:600;padding:5px 11px;border-radius:999px;border:1px solid #f1d9b9;background:#fff7ed;color:#9a3412;cursor:pointer;transition:background .15s,border-color .15s,transform .1s;animation:r4cIn .18s ease-out both}'
    +'.r4t-chip:hover{background:#ffedd5;border-color:#f59e0b}.r4t-chip:active{transform:scale(.96)}'
    +'.r4t-rel{position:relative}'
    +'.r4t-dd{position:absolute;z-index:40;background:#fff;border:1px solid #ece6dc;border-radius:12px;box-shadow:0 14px 34px -12px rgba(60,40,20,.28);padding:6px;margin:0;list-style:none;max-height:260px;overflow:auto;animation:r4cIn .16s ease-out both}'
    +'.r4t-dd li{padding:10px 12px;border-radius:8px;cursor:pointer;font-size:.93rem;color:var(--text,#1a1a1a)}'
    +'.r4t-dd li mark{background:none;color:var(--accent,#b45309);font-weight:700}'
    +'.r4t-dd li.on,.r4t-dd li:hover{background:#fff4e6}'
    +'@keyframes r4cIn{from{opacity:0;transform:translateY(-3px)}to{opacity:1;transform:none}}'
    +'@media (prefers-reduced-motion:reduce){.step-content input,.r4t-chip,.r4t-dd{transition:none!important;animation:none!important}}';
    document.head.appendChild(s);
  }
  function tyHintEl(el,make){
    var n=el.nextElementSibling; if(n&&n.classList.contains('r4t-hint')) return n; if(!make) return null;
    var h=document.createElement('div'); h.className='r4t-hint'; h.setAttribute('aria-live','polite'); el.parentNode.insertBefore(h,el.nextSibling); return h;
  }
  function tyHint(el,html,warn){ var h=tyHintEl(el,!!html); if(!h) return; if(h.innerHTML!==(html||'')) h.innerHTML=html||''; h.classList.toggle('warn',!!warn); }
  function tyOk(el,ok){ el.classList.add('r4t-k'); el.classList.toggle('r4t-ok',!!ok); }
  function tyVal(el){ return String(el.isContentEditable?el.textContent:el.value||'').trim(); }
  /* the tick: shown once a field looks complete */
  function tyCheck(el,k){
    var v=tyVal(el); if(el.matches('textarea,[contenteditable="true"]')) return;
    /* free text: a tick only once they've moved on — "data an" isn't done yet */
    if(k==='name'||k==='title'||k==='org'||k==='deg'||k==='text') return tyOk(el,v.length>=2&&document.activeElement!==el);
    if(k==='start'||k==='end'){ var d=tyDate(v); return tyOk(el,!!v&&d.ok); }
    if(k==='year') return tyOk(el,tyYearOk(v)===true);
    if(k==='gpa') return tyOk(el,/\d/.test(v));
    if(k==='linkedin'||k==='github'||k==='url') return tyOk(el,/^[^\s]+\.[a-z]{2,}(\/\S*)?$/i.test(tyLink(v)));
  }
  function tySet(el,v){ if(el.value===v) return; el.value=v; try{ el.dispatchEvent(new Event('input',{bubbles:true})); el.dispatchEvent(new Event('change',{bubbles:true})); }catch(e){} }
  /* suggestion list (job titles, degrees) under the field */
  function tyDdClose(){ if(TY.dd){ TY.dd.remove(); } if(TY.ddFor){ TY.ddFor.setAttribute('aria-expanded','false'); TY.ddFor.removeAttribute('aria-activedescendant'); } TY.dd=null; TY.ddFor=null; TY.ddAct=-1; TY.ddList=[]; }
  function tyDdPaint(){ if(!TY.dd) return; Array.prototype.forEach.call(TY.dd.children,function(li,i){ li.classList.toggle('on',i===TY.ddAct); li.setAttribute('aria-selected',i===TY.ddAct); if(i===TY.ddAct) try{ li.scrollIntoView({block:'nearest'}); }catch(e){} }); if(TY.ddAct>=0&&TY.ddFor) TY.ddFor.setAttribute('aria-activedescendant','r4tO'+TY.ddAct); }
  function tyDdOpen(el,src){
    var q=tyVal(el).toLowerCase(); if(q.length<2){ tyDdClose(); return; }
    var a=src.filter(function(x){ return x.toLowerCase().indexOf(q)===0; }), b=src.filter(function(x){ var i=x.toLowerCase().indexOf(q); return i>0&&/[\s(\/.]/.test(x.charAt(i-1)); });
    var list=a.concat(b).filter(function(x){ return x.toLowerCase()!==q; }).slice(0,6); if(!list.length){ tyDdClose(); return; }
    var host=el.parentNode; host.classList.add('r4t-rel');
    if(!TY.dd||TY.ddFor!==el){ tyDdClose(); var d=document.createElement('ul'); d.className='r4t-dd'; d.id='r4tDd'; d.setAttribute('role','listbox'); host.appendChild(d); TY.dd=d; TY.ddFor=el;
      el.setAttribute('role','combobox'); el.setAttribute('aria-autocomplete','list'); el.setAttribute('aria-controls','r4tDd'); el.setAttribute('aria-expanded','true');
      d.addEventListener('mousedown',function(e){ e.preventDefault(); });
      d.addEventListener('click',function(e){ var li=e.target.closest('li'); if(li) tyDdChoose(+li.getAttribute('data-i')); }); }
    TY.dd.style.top=(el.offsetTop+el.offsetHeight+6)+'px'; TY.dd.style.left=el.offsetLeft+'px'; TY.dd.style.width=el.offsetWidth+'px';
    TY.ddList=list; TY.dd.innerHTML=list.map(function(x,i){ var k=x.toLowerCase().indexOf(q), h=esc(x.slice(0,k))+'<mark>'+esc(x.slice(k,k+q.length))+'</mark>'+esc(x.slice(k+q.length)); return '<li role="option" id="r4tO'+i+'" data-i="'+i+'">'+h+'</li>'; }).join('');
    TY.ddAct=-1; tyDdPaint();
  }
  function tyDdChoose(i){ var el=TY.ddFor, v=TY.ddList[i]; if(!el||v==null) return; tyDdClose(); tySet(el,v); tyCheck(el,tyKind(el)); track('typing suggestion '+(tyKind(el)||'')); try{ el.focus(); el.setSelectionRange(v.length,v.length); }catch(e){} }
  /* phones: keep the field clear of the sticky header, the Back/Next bar and the keyboard */
  function tyReveal(el,room){
    try{ if(!window.matchMedia('(max-width: 768px)').matches) return;
      setTimeout(function(){
        var g=el.closest('.form-group')||el, r=g.getBoundingClientRect(), vh=window.visualViewport?window.visualViewport.height:window.innerHeight;
        var hdr=$('mobileHeader'), top=hdr&&getComputedStyle(hdr).display!=='none'?hdr.getBoundingClientRect().bottom:0, bot=vh;
        Array.prototype.forEach.call(document.querySelectorAll('.step-content.active .nav-buttons'),function(n){ if(n.offsetParent&&/fixed|sticky/.test(getComputedStyle(n).position)){ var t=n.getBoundingClientRect().top; if(t>vh*0.5) bot=Math.min(bot,t); } });
        if(r.top>=top+8&&r.bottom+(room||0)+12<=bot) return;
        var dy=r.top-top-12, m=$('main');
        if(getComputedStyle(document.body).position==='fixed'&&m) m.scrollTo({top:Math.max(0,m.scrollTop+dy),behavior:'smooth'});
        else window.scrollTo({top:Math.max(0,window.scrollY+dy),behavior:'smooth'});
      },60);
    }catch(e){}
  }
  function tyFields(el){ var st=el.closest('.step-content'); if(!st) return [];
    return Array.prototype.filter.call(st.querySelectorAll('input,textarea,[contenteditable="true"]'),function(x){ return x.offsetParent&&!x.disabled&&!x.readOnly&&!x.matches('input[type="checkbox"],input[type="radio"],input[type="file"],input[type="hidden"]')&&!x.closest('.rte-toolbar'); }); }
  function tyLive(el,k,blurred,typed){
    var v=tyVal(el);
    if(k==='title'&&typed&&document.activeElement===el) tyDdOpen(el,TY_TITLES);
    if(k==='deg'&&typed&&document.activeElement===el) tyDdOpen(el,TY_DEG);
    if(k==='start'||k==='end'){
      var d=tyDate(v);
      if(!v) tyHint(el,k==='end'&&!blurred?'<button type="button" class="r4t-chip" data-v="Present">Still working here</button>':'');
      else if(!d.ok) tyHint(el,blurred?'Try a month and year \u2014 e.g. <b>Jun 2022</b>':'',true);
      else if(d.v!==v&&!blurred) tyHint(el,'Will read as <b>'+esc(d.v)+'</b>');
      else tyHint(el,'');
      if(k==='end'&&blurred&&d.ok&&v){ var sId=el.id.replace('end','start'), s=$(sId), a=s&&tyYm(s.value), b=tyYm(d.v); if(a&&b&&b<a) tyHint(el,'This is before the start date \u2014 check the order',true); }
    }
    if(k==='year'){ var ok=tyYearOk(v); tyHint(el,blurred&&v&&ok===false?'Use a 4-digit year \u2014 e.g. <b>2021</b>, or \u201cPursuing\u201d':(!blurred&&!v&&/^edu-yr/.test(el.id)?'<button type="button" class="r4t-chip" data-v="Pursuing">Still studying</button>':''),blurred&&ok===false); }
    if(k==='gpa'){ var n=parseFloat(v), h=''; if(!blurred&&/^\d+(\.\d+)?$/.test(v)){ if(n<=10) h='<button type="button" class="r4t-chip" data-v="'+v+'/10">'+esc(v)+'/10</button>'+(n<=4?'<button type="button" class="r4t-chip" data-v="'+v+'/4">'+esc(v)+'/4</button>':''); else if(n<=100) h='<button type="button" class="r4t-chip" data-v="'+v+'%">'+esc(v)+'%</button>'; } tyHint(el,h); }
    if(k==='linkedin'||k==='github'){ var host=k==='linkedin'?'linkedin.com/in/':'github.com/', bare=/^[a-z0-9][a-z0-9\-_]{1,38}$/i.test(v);
      tyHint(el,bare?'<button type="button" class="r4t-chip" data-v="'+esc(host+v)+'">Use '+esc(host+v)+'</button>':''); }
    tyCheck(el,k);
  }
  function tyBlur(el,k){
    var v=el.isContentEditable?null:el.value, t;
    if(v!=null){
      t=v.replace(/\s+/g,' ').trim();
      if(k==='name'||k==='title'||k==='org'||k==='deg') t=tyTitle(t);
      if(k==='start'||k==='end'){ var d=tyDate(t); if(d.ok) t=d.v; }
      if(k==='linkedin') t=tyLink(t,'linkedin.com'); if(k==='github') t=tyLink(t,'github.com'); if(k==='url') t=tyLink(t);
      if(k==='long') t=v.replace(/[ \t]+$/gm,'').replace(/^\s+|\s+$/g,'');
      if(t!==v) tySet(el,t);
    }
    tyLive(el,k,true);
    if(TY.ddFor===el) setTimeout(function(){ if(TY.ddFor===el) tyDdClose(); },120);
  }
  function tyScan(){ Array.prototype.forEach.call(document.querySelectorAll('.step-content.active input'),function(el){ if(!el.offsetParent) return; var k=tyKind(el); if(k&&k!=='own'&&k!=='long'&&tyVal(el)) tyCheck(el,k); }); }
  function tyInit(){
    if(TY.on) return; TY.on=true; tyCss();
    document.addEventListener('focusin',function(e){ var el=e.target, k=tyKind(el); if(!k) return;
      if(!el.__r4t){ el.__r4t=1;
        if(el.matches('input')) el.setAttribute('enterkeyhint','next');
        if(k==='name'){ el.setAttribute('autocomplete',el.id==='firstName'?'given-name':'family-name'); el.setAttribute('autocapitalize','words'); }
        if(k==='title'){ el.setAttribute('autocomplete','off'); if(el.id==='jobTitle') el.setAttribute('autocomplete','organization-title'); }
        if(k==='deg') el.setAttribute('autocomplete','off');
        if(k==='org') el.setAttribute('autocapitalize','words');
        if(/^award-year-/.test(el.id)) el.setAttribute('inputmode','numeric');
        if(k==='linkedin'||k==='github'||k==='url'){ el.setAttribute('inputmode','url'); el.setAttribute('autocapitalize','off'); el.setAttribute('spellcheck','false'); }
      }
      if(k==='own') return;
      tyReveal(el,(k==='title'||k==='deg')?260:(k==='long'?0:40)); tyLive(el,k,false);
    });
    document.addEventListener('input',function(e){ var el=e.target, k=tyKind(el); if(!k||k==='own') return; tyLive(el,k,false,e.isTrusted!==false); });
    /* values filled without typing (chips, upload, restored progress) still get their ticks */
    var scanT=0; document.addEventListener('click',function(){ clearTimeout(scanT); scanT=setTimeout(tyScan,180); },true); setTimeout(tyScan,1500);
    document.addEventListener('focusout',function(e){ var el=e.target, k=tyKind(el); if(!k||k==='own') return; tyBlur(el,k); });
    /* chips inside hints: keep focus in the field, then fill it */
    document.addEventListener('mousedown',function(e){ if(e.target.closest&&e.target.closest('.r4t-hint button')) e.preventDefault(); },true);
    document.addEventListener('click',function(e){ var b=e.target.closest&&e.target.closest('.r4t-hint button[data-v]'); if(!b) return; var h=b.parentNode, el=h.previousElementSibling; if(!el) return;
      tySet(el,b.getAttribute('data-v')); var k=tyKind(el); tyHint(el,''); tyCheck(el,k); track('typing chip '+(k||'')); try{ el.focus(); el.setSelectionRange(el.value.length,el.value.length); }catch(x){} });
    document.addEventListener('keydown',function(e){
      var el=e.target, k=tyKind(el); if(!k||k==='own') return;
      if(TY.dd&&TY.ddFor===el){
        if(e.key==='ArrowDown'){ e.preventDefault(); TY.ddAct=(TY.ddAct+1)%TY.ddList.length; tyDdPaint(); return; }
        if(e.key==='ArrowUp'){ e.preventDefault(); TY.ddAct=(TY.ddAct-1+TY.ddList.length)%TY.ddList.length; tyDdPaint(); return; }
        if(e.key==='Escape'){ tyDdClose(); return; }
        if(e.key==='Enter'&&TY.ddAct>=0){ e.preventDefault(); tyDdChoose(TY.ddAct); return; }
      }
      /* Enter in a one-line field → the next field (textareas and the bullet editor keep Enter for new lines) */
      if(e.key!=='Enter'||e.defaultPrevented||e.isComposing||e.shiftKey||!el.matches('input')) return;
      var all=tyFields(el), i=all.indexOf(el); e.preventDefault(); tyDdClose();
      if(i>=0&&i<all.length-1){ var n=all[i+1]; try{ n.focus(); if(n.setSelectionRange&&n.value!=null) n.setSelectionRange(n.value.length,n.value.length); }catch(x){} }
      else el.blur();
    });
  }
  tyInit();

  /* ── "On your resume": a live card under every section showing how that part will read on the
        resume, updated as they type. Contact has its own (#r4cCard); Upload and Generate need none. ── */
  var RV={el:null,t:0,last:''};
  var RV_STEP={step2:'exp',step5:'edu',step6:'skills',step7:'extras',step3:'awards',step4:'ka'};
  var RV_NAME={you:'Header',links:'Header',exp:'Experience',edu:'Education',skills:'Skills',extras:'More sections',awards:'Awards & certifications',ka:'Key achievements'};
  function rvCss(){
    if($('r4vCss')) return; var s=document.createElement('style'); s.id='r4vCss';
    s.textContent=''
    +'#r4vCard{margin:18px 0 6px;border:1px dashed #e7d7c1;border-radius:14px;background:linear-gradient(180deg,#fffaf3,#fff);padding:14px 16px 15px;color:#292524}'
    +'#r4vCard .r4v-k{font-size:.66rem;font-weight:800;letter-spacing:.09em;text-transform:uppercase;color:#b45309;margin-bottom:10px;display:flex;align-items:center;gap:6px}'
    +'#r4vCard .r4v-k:before{content:"";width:6px;height:6px;border-radius:50%;background:#f59e0b;box-shadow:0 0 0 3px rgba(245,158,11,.18)}'
    +'#r4vCard .r4v-k span{color:#a8a29e;font-weight:700}'
    +'#r4vCard .r4v-h{font-family:Georgia,"Times New Roman",serif;font-size:.78rem;font-weight:700;letter-spacing:.12em;text-transform:uppercase;color:#1c1917;border-bottom:1px solid #e7e1d8;padding-bottom:4px;margin:2px 0 9px}'
    +'#r4vCard .r4v-nm{font-family:Georgia,"Times New Roman",serif;font-size:1.15rem;font-weight:700;color:#1c1917;line-height:1.25}'
    +'#r4vCard .r4v-jt{font-size:.82rem;color:#57534e;margin-top:2px}'
    +'#r4vCard .r4v-ln{display:flex;flex-wrap:wrap;gap:4px 14px;margin-top:9px;font-size:.84rem}'
    +'#r4vCard .r4v-ln span{display:inline-flex;align-items:center;gap:5px;min-width:0;overflow-wrap:anywhere}'
    +'#r4vCard .r4v-ln svg{width:14px;height:14px;flex:none;fill:none;stroke:currentColor;stroke-width:1.8;opacity:.75}'
    +'#r4vCard .r4v-e+.r4v-e{margin-top:11px;padding-top:11px;border-top:1px dotted #ece6dc}'
    +'#r4vCard .r4v-r{display:flex;justify-content:space-between;align-items:baseline;gap:12px}'
    +'#r4vCard .r4v-r b{font-size:.93rem;color:#1c1917;min-width:0;overflow-wrap:anywhere}'
    +'#r4vCard .r4v-d{font-size:.78rem;color:#57534e;white-space:nowrap;font-variant-numeric:tabular-nums}'
    +'#r4vCard .r4v-s{font-size:.84rem;color:#57534e;margin-top:1px}'
    +'#r4vCard .r4v-p{font-size:.84rem;margin-top:4px;line-height:1.5;overflow-wrap:anywhere}'
    +'#r4vCard ul{margin:5px 0 0;padding-left:18px;font-size:.84rem;line-height:1.5}'
    +'#r4vCard li{margin:1px 0;overflow-wrap:anywhere}'
    +'#r4vCard .r4v-sk{font-size:.86rem;line-height:1.6}'
    +'#r4vCard .r4v-sk i{font-style:normal;color:#d6b98f;margin:0 7px}'
    +'#r4vCard .e{color:#a8a29e!important;font-style:italic;font-weight:400!important}'
    +'#r4vCard .r4v-note{font-size:.8rem;color:#92400e;background:#fef3c7;border-radius:8px;padding:7px 10px;margin-top:8px}'
    +'#r4vCard .r4v-more{font-size:.78rem;color:#a8a29e;margin-top:8px}';
    document.head.appendChild(s);
  }
  function rvV(id){ var e=$(id); return e?String(e.value||'').trim():''; }
  function rvT(v,ph,tag){ tag=tag||'span'; return v?'<'+tag+'>'+esc(v)+'</'+tag+'>':'<'+tag+' class="e">'+esc(ph)+'</'+tag+'>'; }
  function rvLines(el){ if(!el) return [];
    var li=el.querySelectorAll('li'); if(li.length) return Array.prototype.map.call(li,function(x){ return String(x.textContent||'').trim(); }).filter(Boolean);
    var t=el.isContentEditable||el.tagName==='DIV'?(el.children.length?Array.prototype.map.call(el.children,function(c){ return c.textContent||''; }).join('\n'):el.textContent):el.value;
    return String(t||'').split(/\n+/).map(function(l){ return l.replace(/^[\s•\-*▪●]+/,'').trim(); }).filter(Boolean); }
  function rvNums(prefix){ var seen={}; return Array.prototype.map.call(document.querySelectorAll('[id^="'+prefix+'"]'),function(e){ var m=e.id.slice(prefix.length).match(/^\d+$/); return m?+m[0]:null; }).filter(function(n){ if(n==null||seen[n]) return false; seen[n]=1; return true; }); }
  function rvDates(a,b){ a=tyDate(a).v||a; b=tyDate(b).v||b; if(!a&&!b) return '<span class="r4v-d e">Start \u2013 End</span>'; return '<span class="r4v-d">'+esc([a,b].filter(Boolean).join(' \u2013 '))+'</span>'; }
  function rvHeader(k){
    var nm=[rvV('firstName'),rvV('lastName')].filter(Boolean).join(' '), jt=rvV('jobTitle'), parts=[];
    var add=function(ic,v,ph){ if(v) parts.push('<span>'+ic+esc(v)+'</span>'); else if(ph) parts.push('<span class="e">'+ic+esc(ph)+'</span>'); };
    var IL='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/></svg>';
    add(CT_IC.email,rvV('email')); add(CT_IC.phone,rvV('phone')); add(CT_IC.location,rvV('location'));
    add(IL,tyLink(rvV('linkedin')),k==='links'?'linkedin.com/in/yourname':''); add(IL,tyLink(rvV('github')),k==='links'?'github.com/yourname':'');
    if(k==='links'){ try{ lkRead().forEach(function(x){ add(IL,x.u); }); }catch(e){} }
    return '<div class="r4v-nm'+(nm?'':' e')+'">'+esc(nm||'Your name')+'</div>'+(jt||k==='you'?'<div class="r4v-jt'+(jt?'':' e')+'">'+esc(jt||'Professional title')+'</div>':'')+(parts.length?'<div class="r4v-ln">'+parts.join('')+'</div>':'');
  }
  function rvExp(){
    var ns=rvNums('exp-title-'); if(!ns.length) return '';
    return '<div class="r4v-h">Experience</div>'+ns.map(function(n){
      var b=rvLines($('exp-desc-'+n));
      return '<div class="r4v-e"><div class="r4v-r">'+rvT(rvV('exp-title-'+n),'Job title','b')+rvDates(rvV('exp-start-'+n),rvV('exp-end-'+n))+'</div><div class="r4v-s">'+rvT(rvV('exp-co-'+n),'Company')+'</div>'
        +(b.length?'<ul>'+b.map(function(x){ return '<li>'+esc(x)+'</li>'; }).join('')+'</ul>':'<ul><li class="e">Your achievements here \u2014 or let AI write them</li></ul>')+'</div>'; }).join('');
  }
  function rvEdu(){
    var ns=rvNums('edu-deg-'); if(!ns.length) return '<div class="r4v-h">Education</div><div class="r4v-p e">Tap \u201c+ Add Education\u201d to add your degree</div>';
    return '<div class="r4v-h">Education</div>'+ns.map(function(n){ var y=rvV('edu-yr-'+n), g=rvV('edu-gpa-'+n);
      return '<div class="r4v-e"><div class="r4v-r">'+rvT(rvV('edu-deg-'+n),'Degree / qualification','b')+(y?'<span class="r4v-d">'+esc(y)+'</span>':'<span class="r4v-d e">Year</span>')+'</div><div class="r4v-s">'+rvT(rvV('edu-sch-'+n),'Institution')+(g?' \u00b7 '+esc(/gpa|cgpa|%|grade/i.test(g)?g:'GPA '+g):'')+'</div></div>'; }).join('');
  }
  function rvSkills(){
    var box=$('skillTags'), sk=box?Array.prototype.map.call(box.children,function(c){ return String(c.textContent||'').replace(/[×✕✖]/g,'').trim(); }).filter(Boolean):[];
    return '<div class="r4v-h">Skills</div>'+(sk.length?'<div class="r4v-sk">'+sk.map(esc).join('<i>\u2022</i>')+'</div>':'<div class="r4v-p e">Add skills \u2014 they show here as recruiters will see them</div>');
  }
  function rvExtras(){
    var out=[];
    Array.prototype.forEach.call(document.querySelectorAll('#customSectionEntries .entry-card[id^="custom-"]'),function(card){
      if(card.classList.contains('r4l-card')||card.style.display==='none') return;
      var n=card.id.slice(7), inc=$('custom-resume-'+n); if(inc&&inc.type==='checkbox'&&!inc.checked) return;
      var sel=$('custom-title-sel-'+n), t=(sel&&sel.value&&sel.value!=='_other'?sel.value:'')||rvV('custom-title-'+n);
      var pt=rvV('custom-proj-title-'+n), st=rvV('custom-start-'+n), en=rvV('custom-end-'+n), b=rvLines($('custom-content-'+n));
      var body=(pt||st||en?'<div class="r4v-r">'+rvT(pt,'Entry title','b')+(st||en?rvDates(st,en):'')+'</div>':'')
        +(b.length?(b.length>1?'<ul>'+b.map(function(x){ return '<li>'+esc(x)+'</li>'; }).join('')+'</ul>':'<div class="r4v-p">'+esc(b[0])+'</div>'):'<div class="r4v-p e">Write a line or two here</div>');
      out.push('<div class="r4v-e"><div class="r4v-h'+(t?'':' e')+'">'+esc(t||'Section title')+'</div>'+body+'</div>');
    });
    return out.length?out.join(''):'<div class="r4v-h">More sections</div><div class="r4v-p e">Add Languages, Projects or a section of your own \u2014 it shows here</div>';
  }
  function rvAwards(){
    var ns=rvNums('award-name-'); if(!ns.length) return '<div class="r4v-h">Awards &amp; certifications</div><div class="r4v-p e">Optional \u2014 add one and it shows here</div>';
    return '<div class="r4v-h">Awards &amp; certifications</div>'+ns.map(function(n){ var y=rvV('award-year-'+n), o=rvV('award-org-'+n), d=rvV('award-desc-'+n);
      return '<div class="r4v-e"><div class="r4v-r">'+rvT(rvV('award-name-'+n),'Award or certification','b')+(y?'<span class="r4v-d">'+esc(y)+'</span>':'')+'</div>'+(o?'<div class="r4v-s">'+esc(o)+'</div>':'')+(d?'<div class="r4v-p">'+esc(d)+'</div>':'')+'</div>'; }).join('');
  }
  function rvKa(){
    var inc=$('kaIncResume'), cards=Array.prototype.filter.call(document.querySelectorAll('#step4 .ka-entry'),function(c){ return c.offsetParent; });
    var h='<div class="r4v-h">Key achievements</div>';
    if(!cards.length) h+='<div class="r4v-p e">Optional \u2014 add one or tap \u201cSuggest 5 with AI\u201d</div>';
    h+=cards.map(function(c){ var sel=c.querySelector('select'), ti=c.querySelector('.ka-row input[type="text"]'), ds=c.querySelector('textarea'), ur=c.querySelector('input[type="url"]');
      var e=sel?String(sel.value||'').trim():'', t=ti?String(ti.value||'').trim():'', d=ds?String(ds.value||'').trim():'', u=ur?String(ur.value||'').trim():'';
      return '<div class="r4v-e"><div class="r4v-r"><b'+(t?'':' class="e"')+'>'+(e&&e.length<5?esc(e)+' ':'')+esc(t||'Achievement title')+'</b></div>'+(d?'<div class="r4v-p">'+esc(d)+'</div>':'<div class="r4v-p e">One or two lines on the impact</div>')+(u?'<div class="r4v-s">'+esc(tyLink(u))+'</div>':'')+'</div>'; }).join('');
    if(inc&&!inc.checked) h+='<div class="r4v-note">Hidden from your resume right now \u2014 tick \u201cShow Key Achievements on my resume\u201d to include it.</div>';
    return h;
  }
  function rvWhere(){
    var st=document.querySelector('.step-content.active'); if(!st) return null;
    if(st.id==='step1'){ if(!st.classList.contains('r4p-mode')||(S1.on!=='you'&&S1.on!=='links')) return null; var sec=st.querySelector(':scope > .r4p-sec.on'); return sec?{k:S1.on,host:sec,before:null}:null; }
    var k=RV_STEP[st.id]; if(!k) return null;
    var nav=st.querySelector(':scope > #r4jNav')||null;
    return {k:k,host:st,before:nav};
  }
  function rvRender(){
    var w=rvWhere(), el=RV.el;
    if(!w){ if(el&&el.parentNode) el.parentNode.removeChild(el); return; }
    rvCss();
    if(!el){ el=RV.el=document.createElement('div'); el.id='r4vCard'; el.setAttribute('aria-hidden','true'); }
    var body=w.k==='you'||w.k==='links'?rvHeader(w.k):w.k==='exp'?rvExp():w.k==='edu'?rvEdu():w.k==='skills'?rvSkills():w.k==='extras'?rvExtras():w.k==='awards'?rvAwards():rvKa();
    if(!body){ if(el.parentNode) el.parentNode.removeChild(el); return; }
    var html='<div class="r4v-k">On your resume <span>\u00b7 '+esc(RV_NAME[w.k])+'</span></div>'+body;
    if(el.parentNode!==w.host||(w.before&&el.nextSibling!==w.before)||(!w.before&&el!==w.host.lastElementChild)){ if(w.before) w.host.insertBefore(el,w.before); else w.host.appendChild(el); }
    if(html!==RV.last){ el.innerHTML=html; RV.last=html; }
  }
  /* throttle, not debounce: steady typing still updates the card every ~120ms */
  function rvSoon(){ if(RV.t) return; RV.t=setTimeout(function(){ RV.t=0; RV.n=(RV.n||0)+1; rvRender(); },120); }
  function rvInit(){
    ['input','change','keyup'].forEach(function(t){ document.addEventListener(t,function(e){ if(e.target&&e.target.closest&&e.target.closest('.step-content')) rvSoon(); },true); });
    document.addEventListener('click',function(){ setTimeout(rvSoon,100); },true);
    /* sections switching, entries added or removed, skills added — anything not typed */
    try{ new MutationObserver(function(ms){ for(var i=0;i<ms.length;i++){ var t=ms[i].target; if(!(RV.el&&(t===RV.el||RV.el.contains(t)))){ rvSoon(); return; } } })
      .observe($('main')||document.body,{subtree:true,childList:true,attributes:true,attributeFilter:['class','style']}); }catch(e){}
    setTimeout(rvRender,1200);
  }
  rvInit();

  /* ── Bullet lines in the rich-text boxes ──
     The site reads these boxes with innerText. A box on a step that is not
     showing has no layout, so innerText drops its line breaks and
     "line one" + Enter + "line two" came out as "line onelinetwo" on the
     resume. Read the line breaks from the markup instead when it's hidden. */
  function rteText(el){
    var out='', pre=/pre/.test((getComputedStyle(el).whiteSpace)||'');
    var BLK=/^(DIV|P|LI|UL|OL|H[1-6]|BLOCKQUOTE|TR)$/;
    (function walk(n){ for(var c=n.firstChild;c;c=c.nextSibling){
      if(c.nodeType===3){ out+=pre?c.nodeValue:c.nodeValue.replace(/[\r\n\t ]+/g,' '); continue; }
      if(c.nodeType!==1) continue;
      if(c.tagName==='BR'){ out+='\n'; continue; }
      var b=BLK.test(c.tagName);
      if(b&&out&&out.slice(-1)!=='\n') out+='\n';
      walk(c);
      if(b&&out&&out.slice(-1)!=='\n') out+='\n';
    } })(el);
    return out.replace(/\u00a0/g,' ').replace(/ *\n */g,'\n').replace(/\n+$/,'');
  }
  try{ (function(){ var orig=window._rteGetText; if(typeof orig!=='function') return;
    window._rteGetText=function(id){ var el=document.getElementById(id);
      if(el&&el.contentEditable==='true'&&!el.getClientRects().length){ try{ return rteText(el); }catch(e){} }
      return orig.apply(this,arguments); };
  })(); }catch(e){}
  /* The description is cleaned to plain text + b/i/u before the template splits it into bullets
     on <br>/<div>. The clean-up also removed those line breaks, so every line typed with Enter
     printed as one long bullet. Keep each line as a <br> so the template sees the lines. */
  try{ (function(){ var orig=window._sanitizeRich; if(typeof orig!=='function') return;
    window._sanitizeRich=function(h){
      if(!h||!/<(br|div|p|li|h[1-6])\b/i.test(String(h))) return orig.apply(this,arguments);
      var s=String(h).replace(/<br\s*\/?>/gi,'\n').replace(/<\/?(div|p|li|h[1-6])\b[^>]*>/gi,'\n');
      var lines=String(orig(s)).split(/\n+/).map(function(x){ return x.replace(/\u00a0/g,' ').trim(); }).filter(function(x){ return x.replace(/<[^>]*>/g,'').trim(); });
      return lines.join('<br>');
    };
  })(); }catch(e){}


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


  /* ── Generate step, once the resume exists: a guided "finish your resume" flow.
       Five steps in the order people work: review → tailor → ATS → download → next.
       • A sticky step bar stays on screen, so any step is one tap away.
       • Each step shows its own tools, then Back / Next, then the resume (always visible).
       • "Edit details" edits the generated resume itself and re-draws it as you type —
         no regenerating. Contact details are copied back to the form too.
       Existing blocks are only hidden per step (never moved), so every existing button keeps
       working with the page's own layout code. ── */
  var G8={on:'review',built:false,seen:{}};
  var G8T=[['review','Review','Review & edit'],['tailor','Tailor & ATS','Tailor & ATS check'],['download','Download','Download & share'],['next','Next steps','Next steps']];
  var G8I={review:'Read it through. Fix anything with Edit details — your resume changes as you type.',
    tailor:'Make it past the screening: match it to the job you’re applying for, then check your ATS score and fix what’s weak, one step at a time.',
    download:'Happy with it? Download the PDF, share a link, get a Word file or write a cover letter.',
    next:'Put your resume to work: job alerts, a sharper LinkedIn, interview practice and more.'};
  var G8M={review:['r4gEdit','pageCountStrip','r4uFsRow','pageAdvisorPanel','r4tn','editBadge','r4uAskBar'],
    tailor:['_r4uJdTailorBar','_r4uRoastBar','atsScoreCard','r4rCoach'],
    download:['@bar','clSection'], next:['_r4uNextBar','portfolioBanner'], never:['editHint','sumCard']};
  function g8el(k){ if(k==='@bar'){ var st=$('step8'); return st?st.querySelector('.resume-bar'):null; } if(k==='@res'){ var ro=$('resumeOutput'); return ro&&ro.parentElement&&!/^(s8|step)/.test(ro.parentElement.id||'')?ro.parentElement:ro; } return $(k); }
  function g8ready(){ return !!document.querySelector('#resumeOutput .resume-a4-page'); }
  function g8mk(tag,id,cls,html){ var e=document.createElement(tag); e.id=id; if(cls) e.className=cls; if(html) e.innerHTML=html; return e; }
  /* Each tab's blocks are hidden by CSS from the current tab (html[data-r4g]), not only by the
     .r4g-off class: a block placed late (e.g. the ATS coach on the Review tab) then never shows on
     the wrong tab for a frame and pushes the resume down and back. */
  function g8tabCss(){
    if($('r4gTabCss')) return; var mem={}; Object.keys(G8M).forEach(function(k){ G8M[k].forEach(function(id){ (mem[id]=mem[id]||[]).push(k); }); });
    var q='body:not(.pdf-printing):not(.ios-print-mode) #step8', out=[];
    Object.keys(mem).forEach(function(id){
      var sel=id==='@bar'?'.resume-bar':(id.charAt(0)==='@'?null:'#'+id); if(!sel) return;
      var nots=mem[id].map(function(k){ return ':not([data-r4g="'+k+'"])'; }).join('');
      var h='html.r4g-ready'+nots+' '+q;
      out.push(h+' '+sel+','+h+' #s8Grid #s8Side > '+sel+','+h+' #s8Grid #s8Main > '+sel);
    });
    var el=document.createElement('style'); el.id='r4gTabCss'; el.textContent=out.join(',')+'{display:none!important}'; document.head.appendChild(el);
  }
  function g8build(){
    if(G8.built) return; var st=$('step8'); if(!st) return; G8.built=true; g8tabCss();
    G8.bar=g8mk('div','r4gTabs'); G8.bar.setAttribute('role','tablist'); G8.bar.setAttribute('aria-label','Finish your resume');
    G8.intro=g8mk('div','r4gIntro');
    G8.edit=g8mk('div','r4gEdit','',
      '<div class="eh"><span class="ei" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M4 20h4L19 9a2.8 2.8 0 0 0-4-4L4 16z"/><path d="m13.5 6.5 4 4"/></svg></span><div><b>Edit your details</b><small>Tap a section to change it.<span class="x"> Your resume updates as you type — no need to regenerate.</span></small></div></div><div class="ec"></div>');
    G8.nav=g8mk('div','r4gNav','nav-buttons r4n','<button type="button" class="btn-secondary" id="r4gBack"></button><button type="button" class="btn-primary" id="r4gNext"></button>');
    G8.head=g8mk('div','r4gHead','','<span class="hi" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5M9 13h6M9 17h4"/></svg></span>'
      +'<div class="ht"><b>Your resume</b><span class="hm"><span class="lv"><i></i>Updates live</span><span class="tp tp-t">Tap to edit</span><span class="tp tp-c">Click any part to edit</span></span></div>'
      +'<div class="tb"><button type="button" id="r4gTplBtn" aria-expanded="false" hidden><svg class="ti" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3.5" y="3.5" width="17" height="17" rx="2.5"/><path d="M3.5 9h17M9.5 9v11.5"/></svg><span class="tt"><small>Template</small><b>—</b></span><svg class="tc" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg></button>'
      +'<button type="button" id="r4gEditBtn"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 20h4L19 9a2.8 2.8 0 0 0-4-4L4 16z"/><path d="m13.5 6.5 4 4"/></svg><span>Edit details</span></button></div>');
    [G8.bar,G8.intro,G8.edit,G8.nav,G8.head].forEach(function(e){ e.hidden=true; st.appendChild(e); });
    G8.nav.querySelector('#r4gBack').onclick=function(){ var i=g8i(); if(i>0) g8show(G8T[i-1][0]); else { try{ goToStep(7); }catch(e){} } };
    G8.nav.querySelector('#r4gNext').onclick=function(){ var i=g8i(); if(i<G8T.length-1) g8show(G8T[i+1][0]); };
    G8.head.querySelector('#r4gEditBtn').onclick=function(){ edOpen(G8.ed&&G8.ed.sec||'contact'); };
    G8.head.querySelector('#r4gTplBtn').onclick=function(){
      var t=$('tplSection'); if(!t) return;
      if(t.classList.contains('tpl-folded')){ var su=$('tplSum'); if(su) su.click(); track('template (toolbar)'); }
      else { var hd=t.querySelector('.tpl-hide'); if(hd) hd.click(); }
      setTimeout(g8tplSync,60);
    };
    setInterval(g8tplSync,700);
    st.addEventListener('click',function(e){ var t=e.target; if(!(t.closest&&t.closest('#generateBtn'))) return;
      /* regenerating rewrites the resume from the form: don't silently drop changes made here */
      if(G8.allow){ G8.allow=false; } else if(g8ready()&&g8edited()){ e.preventDefault(); e.stopPropagation(); if(e.stopImmediatePropagation) e.stopImmediatePropagation(); g8confirm(); return; }
      G8.gen=Date.now(); G8.edited=false; edClose(); g8show('review',true); },true);
    /* anything that scrolls to a block in another step (e.g. the Cover letter tile) opens that step first */
    var siv=Element.prototype.scrollIntoView;
    if(!siv.__r4g){ var w=function(){ try{ var h=this.closest&&this.closest('[data-r4g]'); if(h&&h.classList.contains('r4g-off')){ var k=String(h.getAttribute('data-r4g')).split(' ')[0]; if(k!=='never') g8show(k,true); } }catch(e){} return siv.apply(this,arguments); }; w.__r4g=1; Element.prototype.scrollIntoView=w; }
    try{ new MutationObserver(function(){ clearTimeout(G8.t); G8.t=setTimeout(g8apply,60); }).observe(st,{childList:true,subtree:true}); }catch(e){}
    setInterval(function(){ if(st.classList.contains('active')) g8apply(); },1500);
    window.addEventListener('resize',function(){ if(st.classList.contains('active')) g8apply(); });
    document.addEventListener('click',function(e){
      if(!g8phone()||!document.documentElement.classList.contains('r4g-ready')||!st.classList.contains('active')) return;
      var pg=e.target.closest&&e.target.closest('#resumeOutput .resume-a4-page'); if(!pg) return;
      e.preventDefault(); edOpen(g8secAt(pg,e.clientX,e.clientY)); track('edit details from resume tap'); },true);
  }
  function g8phone(){ return !!(window.matchMedia&&window.matchMedia('(max-width:768px)').matches); }
  /* which part of the resume is at this point: the nearest section title above it, in the same column */
  /* which Edit details section a tap on the resume belongs to: the section box the tap falls in
     (any column), else the nearest heading above it in the same column */
  function g8secOf(t){
    t=String(t||'').replace(/\s+/g,' ').trim().toLowerCase(); var L=LD()||{}, n=function(v){ return String(v||'').toLowerCase().replace(/[^a-z0-9]+/g,''); }, nt=n(t);
    var cs=(L.customSections||[]); for(var i=0;i<cs.length;i++){ var ct=n(cs[i]&&cs[i].title); if(cs[i]&&cs[i].includeInResume!==false&&ct&&(ct===nt||(nt.length>3&&(ct.indexOf(nt)>=0||nt.indexOf(ct)>=0)))) return 'cs'+i; }
    if(/key achievement|highlight/.test(t)) return 'ka';
    if(/summary|profile|about|objective/.test(t)) return 'summary';
    if(/experience|employment|work history|career/.test(t)) return 'experience';
    if(/education|academ|qualification/.test(t)) return 'education';
    if(/skill|competenc|expertise|technolog|tools/.test(t)) return 'skills';
    if(/award|achievement|honou?r|certif|licen/.test(t)) return 'awards';
    return null;
  }
  function g8secAt(pg,x,y){
    var HS='.r-sec-t', hit=null, area=1e12;
    Array.prototype.forEach.call(pg.querySelectorAll('.r-sec'),function(sc){ var r=sc.getBoundingClientRect();
      if(x>=r.left-2&&x<=r.right+2&&y>=r.top-2&&y<=r.bottom+2&&r.width*r.height<area&&sc.querySelector(HS)){ area=r.width*r.height; hit=sc; } });
    var head=hit?hit.querySelector(HS):null;
    if(!head){ var bt=-1e9;
      Array.prototype.forEach.call(pg.querySelectorAll(HS),function(h){ var r=h.getBoundingClientRect(), box=(h.closest&&h.closest('.r-sec'))||h.parentNode, br=box.getBoundingClientRect();
        if(r.top<=y+4&&x>=Math.min(r.left,br.left)-12&&x<=Math.max(r.right,br.right,r.left+160)+12&&r.top>bt){ bt=r.top; head=h; } }); }
    return (head&&g8secOf(head.textContent))||'contact';
  }
  function g8edited(){ if(G8.edited) return true; try{ return manuallyEdited===true; }catch(e){ return false; } }
  /* "Template: X · Change" sits with the resume (under "Your resume") once there is one, so the
     look can be changed right where it is seen; before that it stays where the template is first picked. */
  function g8tpl(ready, res){
    var t=$('tplSection'); if(!t||!t.parentNode) return;
    if(!G8.tplMark){ G8.tplMark=document.createComment('tplSection home'); t.parentNode.insertBefore(G8.tplMark,t); }
    if(ready&&res&&res.parentNode){
      if(t.parentNode!==res.parentNode||t.nextElementSibling!==res) res.parentNode.insertBefore(t,res);
      if(G8.head.parentNode===res.parentNode&&t.previousElementSibling!==G8.head) res.parentNode.insertBefore(G8.head,t);
      t.classList.add('r4g-tplres'); g8tplSync();
    } else if(G8.tplMark.parentNode&&G8.tplMark.nextSibling!==t){ G8.tplMark.parentNode.insertBefore(t,G8.tplMark.nextSibling); t.classList.remove('r4g-tplres'); g8tplSync(); }
  }
  /* WhatsApp "Edit & switch versions" shows right above "Use this resume for". "Use this resume
     for" is kept glued after Download -> Tailor -> ATS by their own placers, and all of those are
     hidden on Next steps, so the row goes just before that run - it looks directly above the card
     and no placer fights over the spot. */
  function g8waPlace(){
    var w=$('_r4uWaConnectRow'), n=$('_r4uNextBar'); if(!w||!n||!n.parentNode) return;
    var at=null, k=n.parentNode.firstElementChild;
    for(; k; k=k.nextElementSibling){ if(k.classList&&k.classList.contains('resume-bar')){ at=k; break; } }
    if(!at) return;
    if(at.previousElementSibling&&at.previousElementSibling.classList.contains('r4pn')) at=at.previousElementSibling;   /* the pass card stays next to Download */
    if(at.previousElementSibling!==w) at.parentNode.insertBefore(w,at);
  }
  function g8tplSync(){
    try{ g8waPlace(); }catch(e){}
    var bt=$('r4gTplBtn'), t=$('tplSection'); if(!bt) return;
    var on=!!(t&&t.classList.contains('r4g-tplres')); if(bt.hidden===on) bt.hidden=!on;
    if(!on) return;
    var nm=(t.querySelector('#tplSum .ts-t b')||{}).textContent||''; nm=nm.trim()||'Choose';
    var b=bt.querySelector('.tt b'); if(b.textContent!==nm) b.textContent=nm;
    var open=!t.classList.contains('tpl-folded'); if(bt.getAttribute('aria-expanded')!==String(open)) bt.setAttribute('aria-expanded',String(open));
    bt.setAttribute('aria-label','Template: '+nm+(open?' — hide templates':' — change template'));
  }
  function g8i(){ for(var i=0;i<G8T.length;i++) if(G8T[i][0]===G8.on) return i; return 0; }
  function g8show(k,quiet){ if(G8.on===k){ g8apply(); if(!quiet) g8top(); return; } G8.on=k; G8.quiet=Date.now()+900; g8apply(); if(!quiet){ g8top(); track('generate step '+k); } }
  function g8place(st,el,after){ if(after&&after.parentNode===st&&after.nextElementSibling!==el) st.insertBefore(el,after.nextElementSibling); }
  function g8apply(){
    var st=$('step8'); if(!st||!G8.built) return;
    var ready=g8ready();
    document.documentElement.classList.toggle('r4g-ready',ready);
    /* order: Back/Generate · step bar · step card (intro + edit card) · tools · resume · Back/Next (pinned to the bottom of the screen) */
    var top=st.querySelector(':scope > .nav-buttons:not(#r4gNav)');
    g8place(st,G8.bar,top); g8place(st,G8.intro,G8.bar); g8place(st,G8.edit,G8.intro);
    var res=g8el('@res');
    if(res&&res.parentNode){ if(res.previousElementSibling!==G8.head&&res.previousElementSibling!==$('tplSection')) res.parentNode.insertBefore(G8.head,res); var s8=$('step8'); if(s8&&s8.lastElementChild!==G8.nav) s8.appendChild(G8.nav); }
    g8tpl(ready, res);
    [G8.bar,G8.intro,G8.nav,G8.head].forEach(function(e){ if(e.hidden!==!ready) e.hidden=!ready; });
    G8.edit.hidden=true;   /* the "Edit details" button above the resume is the way in; the editor has a tab per section */
    document.documentElement.setAttribute('data-r4g',ready?G8.on:'');
    var mem={}; Object.keys(G8M).forEach(function(k){ G8M[k].forEach(function(id){ (mem[id]=mem[id]||[]).push(k); }); });
    Object.keys(mem).forEach(function(id){ var e=g8el(id); if(!e) return; var tl=mem[id].join(' ');
      if(e.getAttribute('data-r4g')!==tl) e.setAttribute('data-r4g',tl);
      var off=ready&&mem[id].indexOf(G8.on)<0; if(e.classList.contains('r4g-off')!==off) e.classList.toggle('r4g-off',off); });
    g8coach(); g8title(ready); if(ready) pvSoon(); else pvOff();
    if(ready){ var ro=$('resumeOutput'); if(ro&&ro.getAttribute('data-view')==='edit'){ var vb=document.querySelector('#r4uViewBar [data-v="pdf"]'); if(vb) try{ vb.click(); }catch(e){} } }
    if(!ready){ edClose(); return; }
    g8watch();
    /* the step bar scrolls with the page (not sticky) */
    var i=g8i(); G8.seen[G8.on]=1;
    var html='<div class="r4g-row">'+G8T.map(function(t,j){ var on=j===i, done=!on&&G8.seen[t[0]]&&j<i;
      return '<button type="button" role="tab" data-k="'+t[0]+'" class="r4g-st'+(on?' on':'')+(done?' done':'')+(j<i?' past':'')+'" aria-selected="'+on+'" aria-label="Step '+(j+1)+' of '+G8T.length+': '+t[2]+'"><span class="n">'+(done?'✓':(j+1))+'</span><span class="l">'+t[1]+'</span></button>'; }).join('')+'</div>';
    if(G8.bar.getAttribute('data-h')!==html){ G8.bar.setAttribute('data-h',html); G8.bar.innerHTML=html;
      Array.prototype.forEach.call(G8.bar.querySelectorAll('button'),function(b){ b.onclick=function(){ g8show(b.getAttribute('data-k')); }; }); }
    var ih='<span class="ey">Step '+(i+1)+' of '+G8T.length+'</span><h3>'+esc(G8T[i][2])+'</h3><p>'+esc(G8I[G8.on])+'</p>';
    if(G8.intro.getAttribute('data-ih')!==ih){ G8.intro.setAttribute('data-ih',ih); G8.intro.innerHTML=ih; }
    var bk=$('r4gBack'), nx=$('r4gNext');
    /* compare with the label we last wrote, not innerHTML: the tap ripple adds a span inside the
       button on press, and rewriting the button mid-press made the browser drop the click */
    var bh=lbl('Back','← '+(i>0?G8T[i-1][2]:'Details')); if(bk.getAttribute('data-l')!==bh){ bk.setAttribute('data-l',bh); bk.innerHTML=bh; }
    if(i<G8T.length-1){ var nh=lbl('Next step',G8T[i+1][2]+' →'); if(nx.getAttribute('data-l')!==nh){ nx.setAttribute('data-l',nh); nx.innerHTML=nh; } nx.hidden=false; } else nx.hidden=true;
    G8.nav.classList.toggle('r4g-last',i===G8T.length-1);
    if(G8.on==='review') edChips();
    /* "Use this resume for" is the whole Next steps step: always open there */
    if(G8.on==='next'){ var nbx=$('_r4uNextBar'); if(nbx&&nbx.classList.contains('r4f-folded')){ var sm=nbx.querySelector('.r4f-sum'); if(sm) try{ sm.click(); }catch(e){} } }
    var sec=$('mhdrSection'); if(sec&&curStep()===8&&sec.textContent!==G8T[i][2]) sec.textContent=G8T[i][2];
  }
  /* the page title says what this page is now */
  function g8title(ready){
    var st=$('step8'); if(!st) return; var t=st.querySelector('.step-title'), s=st.querySelector('.step-subtitle'); if(!t) return;
    if(G8.t0==null){ G8.t0=t.textContent; G8.s0=s?s.textContent:''; }
    var tt=ready?'Your resume is ready':G8.t0, ss=ready?'Four quick steps to make it count. Every change shows on your resume straight away.':G8.s0;
    if(t.textContent!==tt) t.textContent=tt; if(s&&s.textContent!==ss) s.textContent=ss;
    /* Regenerate sits beside the title on desktop: line it up with the title, and say what it does on hover */
    var gb=$('generateBtn'); if(gb){
      if(ready){ if(gb.getAttribute('title')!=='Starts again from your details'){ gb.setAttribute('title','Starts again from your details'); gb.setAttribute('aria-label','Regenerate with AI — starts again from your details'); }
        var top=Math.max(0,Math.round(t.offsetTop+(t.offsetHeight-42)/2)); if(st.style.getPropertyValue('--r4rgTop')!==top+'px') st.style.setProperty('--r4rgTop',top+'px'); }
      else if(gb.getAttribute('title')==='Starts again from your details'){ gb.removeAttribute('title'); gb.removeAttribute('aria-label'); }
    }
  }
  function g8coach(){
    var c=$('r4rCoach')||G8.coach; if(!c) return; G8.coach=c;
    var side=$('s8Side'), st=$('step8');
    if(side){ var jd=$('_r4uRoastBar'); if(!(jd&&jd.parentNode===side)) jd=$('_r4uJdTailorBar'); if(c.parentNode!==side){ if(jd&&jd.parentNode===side) side.insertBefore(c,jd.nextSibling); else side.appendChild(c); } }
    else if(!document.body.contains(c)||(c.parentNode&&c.parentNode.id==='s8Side')){ var sum=$('sumCard'); if(sum&&sum.parentNode) sum.parentNode.insertBefore(c,sum); else if(st&&G8.nav&&G8.nav.parentNode) G8.nav.parentNode.insertBefore(c,G8.nav); }
  }
  /* "regenerate?" — only when there are changes it would replace */
  function g8confirm(){
    var m=$('r4gConf'); if(!m){ m=g8mk('div','r4gConf','',
      '<div class="cb" role="alertdialog" aria-modal="true" aria-labelledby="r4gConfT"><h3 id="r4gConfT">Regenerate your resume?</h3>'
      +'<p>AI will rewrite your resume from the details in Basic info, Experience and Details. The changes you made on this page will be replaced.</p>'
      +'<div class="cbb"><button type="button" class="btn-secondary" data-a="keep">Keep my changes</button><button type="button" class="btn-primary" data-a="go">Regenerate anyway</button></div></div>');
      document.body.appendChild(m);
      m.addEventListener('click',function(e){ var a=e.target.closest&&e.target.closest('[data-a]'); if(e.target===m||(a&&a.getAttribute('data-a')==='keep')){ m.classList.remove('on'); track('regenerate cancelled'); return; }
        if(a&&a.getAttribute('data-a')==='go'){ m.classList.remove('on'); G8.allow=true; G8.edited=false; track('regenerate confirmed'); var gb=$('generateBtn'); if(gb) gb.click(); } }); }
    m.classList.add('on'); var k=m.querySelector('[data-a="keep"]'); if(k) try{ k.focus(); }catch(e){}
  }

  /* ── Edit details: edits the generated resume (lastResumeData) and re-draws it ── */
  var EDS=[['contact','user','Name & contact'],['summary','text','Professional summary'],['ka','star','Key achievements'],['experience','case','Experience'],['education','cap','Education'],['skills','tool','Skills'],['awards','medal','Awards']];
  /* one matching set of line icons (emoji render differently on every phone) */
  var EDI={user:'<circle cx="12" cy="8" r="4"/><path d="M4.5 20.5c.8-3.6 3.9-5.5 7.5-5.5s6.7 1.9 7.5 5.5"/>',
    text:'<path d="M5 6h14M5 10.5h14M5 15h9M5 19.5h6"/>',
    case:'<rect x="3" y="7" width="18" height="13" rx="2.5"/><path d="M9 7V5.5A1.5 1.5 0 0 1 10.5 4h3A1.5 1.5 0 0 1 15 5.5V7M3 12.5h18"/>',
    cap:'<path d="M2.5 9.5 12 5l9.5 4.5L12 14z"/><path d="M6.5 11.6v4.4c0 1.4 2.5 3 5.5 3s5.5-1.6 5.5-3v-4.4M21.5 9.5V15"/>',
    tool:'<path d="M14.5 4.5a4.5 4.5 0 0 0-5.6 5.6L3.5 15.5a1.8 1.8 0 0 0 2.5 2.5l2.5-2.5 2.9-2.9a4.5 4.5 0 0 0 5.6-5.6l-2.7 2.7-2.3-.5-.5-2.3z"/>',
    medal:'<circle cx="12" cy="15" r="5.5"/><path d="M8.8 10.5 6.5 3.5h4l1.5 3.5 1.5-3.5h4l-2.3 7"/>',
    star:'<path d="m12 3.5 2.6 5.3 5.8.8-4.2 4.1 1 5.8-5.2-2.7-5.2 2.7 1-5.8-4.2-4.1 5.8-.8z"/>',
    pin:'<path d="M7 3.5h10a1 1 0 0 1 1 1V21l-6-4-6 4V4.5a1 1 0 0 1 1-1z"/>'};
  function edIco(k){ return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+(EDI[k]||EDI.pin)+'</svg>'; }
  /* how many entries a list section has, shown as a small count */
  /* Key Achievements live in their own store (window.__keyAchiev); the editor works on a copy */
  function kaReal(A){ return (Array.isArray(A)?A:[]).filter(function(a){ return a&&(String(a.title||'').trim()||String(a.desc||'').trim()); }); }
  function kaOf(L){ return kaReal(L&&Array.isArray(L.keyAchievements)?L.keyAchievements:window.__keyAchiev); }
  function edCount(k,L){ L=L||{}; var a=null;
    if(k==='ka') return kaOf(L).length||null;
    if(k==='experience'||k==='education'||k==='awards'||k==='skills') a=L[k];
    else if(/^cs\d+$/.test(k)){ var c=(L.customSections||[])[+k.slice(2)]; if(c){ var t=document.createElement('div'); t.innerHTML=c.content||''; return t.children.length||String(t.textContent||'').split(/\n/).filter(function(x){ return x.trim(); }).length; } }
    return Array.isArray(a)?a.length:null; }
  /* what's in a section, in a few words: [text, has content] */
  function edMeta(k,L){
    function pl(n,one,many){ return n+' '+(n===1?one:many); }
    var n=edCount(k,L);
    if(k==='contact'){ var nm=[L.firstName,L.lastName].filter(Boolean).join(' '), bits=[nm,L.email||L.phone].filter(Boolean); return bits.length?[bits.join(' · '),1]:['Add your name and contact',0]; }
    if(k==='summary'){ var t=String(L.summary||'').replace(/<[^>]*>/g,' ').trim(), w=t?t.split(/\s+/).length:0; return w?[pl(w,'word','words'),1]:['Not added yet',0]; }
    if(k==='experience'){ var j=(L.experience||[])[0]; return n?[pl(n,'job','jobs')+(j&&j.title?' · latest: '+j.title:''),1]:['No jobs yet',0]; }
    if(k==='education') return n?[pl(n,'entry','entries'),1]:['Not added yet',0];
    if(k==='skills'){ var sk=(L.skills||[]).slice(0,3).map(function(x){ return typeof x==='string'?x:(x&&(x.name||x.skill))||''; }).filter(Boolean); return n?[sk.join(', ')+(n>3?' +'+(n-3):''),1]:['No skills yet',0]; }
    if(k==='awards') return n?[pl(n,'award','awards'),1]:['Optional — add one',0];
    if(k==='ka') return n?[pl(n,'achievement','achievements')+(window.__kaIncludeResume===false?' · hidden':''),1]:['Optional — add one',0];
    return n?[pl(n,'point','points'),1]:['Empty',0];
  }
  function edTab(sv,L,on,role){ var n=edCount(sv[0],L);
    return '<button type="button"'+(role?' role="tab" aria-selected="'+!!on+'"':'')+' data-s="'+sv[0]+'" class="'+(on?'on':'')+'">'+edIco(sv[1])+'<span>'+esc(sv[2])+'</span>'+(n?'<b class="ct">'+n+'</b>':'')+'</button>'; }
  function LD(){ try{ return lastResumeData||null; }catch(e){ return null; } }
  function edCustom(){ var L=(G8.ed&&G8.ed.open&&G8.ed.D)||LD(); return (L&&Array.isArray(L.customSections)?L.customSections:[]).map(function(c,ix){ return {c:c,ix:ix}; }).filter(function(o){ return o.c&&o.c.includeInResume!==false&&String(o.c.title||'').trim(); }); }
  function edList(){ return EDS.concat(edCustom().map(function(o){ return ['cs'+o.ix,'pin',String(o.c.title).trim()]; })); }
  function edChips(){
    var box=G8.edit.querySelector('.ec'); if(!box) return;
    var L=LD()||{}, h=edList().map(function(sv){ var m=edMeta(sv[0],L);
      return '<button type="button" data-s="'+sv[0]+'" class="'+(m[1]?'':'empty')+'"><span class="ri">'+edIco(sv[1])+'</span><span class="rt"><b>'+esc(sv[2])+'</b><small>'+esc(m[0])+'</small></span>'
        +'<svg class="rc" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m9 6 6 6-6 6"/></svg></button>'; }).join('');
    if(box.getAttribute('data-h')!==h){ box.setAttribute('data-h',h); box.innerHTML=h;
      Array.prototype.forEach.call(box.querySelectorAll('button'),function(b){ b.onclick=function(){ edOpen(b.getAttribute('data-s')); }; }); }
  }
  function edBuild(){
    if(G8.ed) return G8.ed;
    var d=g8mk('div','r4gEd','','<div class="ep" role="dialog" aria-modal="false" aria-labelledby="r4gEdT">'
      +'<div class="ehd"><div><b id="r4gEdT">Edit your details</b><small>Your resume updates as you type</small></div><button type="button" class="edone">Done</button></div>'
      +'<div class="etw"><div class="etabs" role="tablist"></div>'
      +'<button type="button" class="etn prev" aria-label="Previous sections" tabindex="-1"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m15 6-6 6 6 6"/></svg></button>'
      +'<button type="button" class="etn next" aria-label="More sections" tabindex="-1"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m9 6 6 6-6 6"/></svg></button></div>'
      +'<div class="ebody"></div></div>');
    document.body.appendChild(d);
    d.querySelector('.edone').onclick=function(){ edClose(true); };
    /* the section row scrolls sideways: show ‹ › when there is more to see */
    var tb=d.querySelector('.etabs'), tw=d.querySelector('.etw');
    d.querySelector('.etn.next').onclick=function(){ tb.scrollBy({left:Math.max(120,tb.clientWidth*0.7),behavior:'smooth'}); };
    d.querySelector('.etn.prev').onclick=function(){ tb.scrollBy({left:-Math.max(120,tb.clientWidth*0.7),behavior:'smooth'}); };
    tb.addEventListener('scroll',etEdges,{passive:true}); window.addEventListener('resize',etEdges);
    d.addEventListener('keydown',function(e){ if(e.key==='Escape') edClose(true); });
    G8.ed={el:d,sec:'contact'}; return G8.ed;
  }
  /* the ATS calculator's guided fixes open Edit details on the right section */
  window.r4uEditOpen=function(sec){ try{ edOpen(sec); }catch(e){} };
  function edOpen(sec){
    var L=LD(); if(!L) return; var ed=edBuild();
    /* the editor works on its own copy: the app rebuilds parts of the resume data from the page
       (autosave, cloud sync), which would otherwise swap out what is being edited */
    if(!ed.open||!ed.D){ try{ if(typeof _captureResumeOutputEdits==='function') _captureResumeOutputEdits(); }catch(e){} ed.vid=edVid(); ed.D=JSON.parse(JSON.stringify(LD())); ed.D.keyAchievements=JSON.parse(JSON.stringify(kaReal(window.__keyAchiev))); }
    ed.open=true; ed.el.classList.add('on'); edAnim(); document.documentElement.classList.add('r4g-edopen'); try{ PV.sync(); }catch(e){}
    try{ window.dispatchEvent(new Event('resize')); }catch(e){}
    edSec(sec||ed.sec); track('edit details '+(sec||''));
  }
  function etEdges(){ var ed=G8.ed; if(!ed) return; var tb=ed.el.querySelector('.etabs'), tw=ed.el.querySelector('.etw'); if(!tb||!tw) return;
    var max=tb.scrollWidth-tb.clientWidth; tw.classList.toggle('can-l',tb.scrollLeft>4); tw.classList.toggle('can-r',max>4&&tb.scrollLeft<max-4); }
  /* first time the panel opens on this visit: a small sideways nudge shows the row scrolls */
  function etNudge(){ var ed=G8.ed; if(!ed) return; var tb=ed.el.querySelector('.etabs'); if(!tb) return; try{ if(sessionStorage.getItem('_r4gEtNudge')) return; }catch(e){}
    if(tb.scrollWidth-tb.clientWidth<24||tb.scrollLeft>4) return; try{ sessionStorage.setItem('_r4gEtNudge','1'); }catch(e){}
    try{ if(window.matchMedia&&window.matchMedia('(prefers-reduced-motion: reduce)').matches) return; }catch(e){}
    setTimeout(function(){ try{ tb.scrollTo({left:56,behavior:'smooth'}); setTimeout(function(){ tb.scrollTo({left:0,behavior:'smooth'}); },520); }catch(e){} },450); }
  function edAnim(){ var de=document.documentElement; de.classList.add('r4g-edanim'); clearTimeout(G8.eat); G8.eat=setTimeout(function(){ de.classList.remove('r4g-edanim'); try{ PV.soon(); }catch(e){} },480); }
  function edClose(user){ var ed=G8.ed; if(!ed||!ed.open) return; ed.open=false; ed.el.classList.remove('on'); edAnim(); document.documentElement.classList.remove('r4g-edopen'); try{ PV.sync(); }catch(e){}
    try{ window.dispatchEvent(new Event('resize')); }catch(e){}
    clearTimeout(G8.et); if(user) edRender(); ed.D=null;
    if(user){ var b=$('r4gEditBtn'); if(b) try{ b.focus({preventScroll:true}); }catch(e){} } }
  function edSec(sec){
    var ed=G8.ed, L=ed&&ed.D; if(!ed||!L) return; var list=edList(); if(!list.some(function(s){ return s[0]===sec; })) sec='contact'; ed.sec=sec;
    var tabs=ed.el.querySelector('.etabs');
    tabs.innerHTML=list.map(function(sv){ return edTab(sv,L,sv[0]===sec,true); }).join('');
    Array.prototype.forEach.call(tabs.querySelectorAll('button'),function(b){ b.onclick=function(){ edSec(b.getAttribute('data-s')); }; });
    var on=tabs.querySelector('.on'); if(on) try{ tabs.scrollLeft=Math.max(0,on.offsetLeft-(tabs.clientWidth-on.offsetWidth)/2); }catch(e){}
    etEdges(); requestAnimationFrame(etEdges); etNudge();
    var body=ed.el.querySelector('.ebody'); body.innerHTML=''; body.scrollTop=0;
    /* every section can also be edited in its full step of the builder */
    var SL={contact:['About you',function(){ go(1); try{ s1show('you',true); }catch(e){} },'Contact details'],experience:['Experience',function(){ go(2); }],education:['Education',function(){ go(STEP.edu,true); }],skills:['Skills',function(){ go(STEP.skills,true); }],awards:['Awards',function(){ go(STEP.awards,true); }],ka:['Key achievements',function(){ go(STEP.ka,true); }]};
    var sl=SL[sec]||(/^cs/.test(sec)?['More sections',function(){ go(STEP.extras,true); }]:null);
    if(sl){ var sb=document.createElement('button'); sb.type='button'; sb.className='estep'; sb.innerHTML='<span class="esi" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="16" rx="3"/><path d="M7 9h6M7 13h10M7 17h4"/></svg></span><span class="est"><b>Full <em>'+esc(sl[2]||sl[0])+'</em> editor</b><small>More fields and guidance · Edits saved</small></span><span class="esa" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14M13 6l6 6-6 6"/></svg></span>'; sb.setAttribute('aria-label','Open the full '+(sl[2]||sl[0])+' editor. Your edits here are saved first.');
      sb.onclick=function(){ edClose(true); track('edit details → step '+sec); setTimeout(sl[1],60); }; body.appendChild(sb); }
    if(sec==='contact') edContact(body,L);
    else if(sec==='summary') edSummary(body,L);
    else if(sec==='experience') edItems(body,L,'experience',{one:'job',add:'+ Add a job',fields:[['title','Job title'],['company','Company'],['startDate','Start','e.g. Jan 2021'],['endDate','End','Present']],bullets:'bullets',alias:ED_AL.experience,head:function(x){ return [edGet(x,'title',ED_AL.experience),edGet(x,'company',ED_AL.experience)].filter(Boolean).join(' · ')||'New job'; },blank:{title:'',company:'',co:'',startDate:'',start:'',endDate:'',end:'',bullets:[]},top:true});
    else if(sec==='education') edItems(body,L,'education',{one:'entry',add:'+ Add education',fields:[['deg','Degree / course'],['sch','School / university'],['yr','Year'],['gpa','Grade / GPA','optional']],alias:ED_AL.education,head:function(x){ return [edGet(x,'deg',ED_AL.education),edGet(x,'sch',ED_AL.education)].filter(Boolean).join(' · ')||'New entry'; },blank:{deg:'',sch:'',yr:'',gpa:''}});
    else if(sec==='awards') edItems(body,L,'awards',{one:'award',add:'+ Add an award',fields:[['name','Award'],['org','Given by'],['year','Year'],['desc','Short note','optional']],alias:ED_AL.awards,head:function(x){ return edGet(x,'name',ED_AL.awards)||'New award'; },blank:{name:'',org:'',year:'',desc:''}});
    else if(sec==='skills') edSkills(body,L);
    else if(sec==='ka') edKA(body,L);
    else if(/^cs\d+$/.test(sec)) edCustomSec(body,L,+sec.slice(2));
    edScrollTo(sec);
  }
  /* The same detail can be stored under the AI's names (company, startDate…) or the form's (co, start…);
     the resume shows the first one present, in this order. Read what the resume shows, write every name. */
  var ED_AL={experience:{company:['co','company'],startDate:['start','startDate'],endDate:['end','endDate']},
    education:{deg:['deg','degree'],sch:['sch','school','institution'],yr:['yr','year'],gpa:['gpa','grade']},
    awards:{name:['name','title'],org:['org','issuer'],year:['year','date'],desc:['desc','description']}};
  function edGet(x,k,al){ var ks=(al&&al[k])||[k]; for(var i=0;i<ks.length;i++){ var v=x[ks[i]]; if(v!=null&&String(v).trim()!=='') return String(v); } return ''; }
  function edSet(x,k,v,al){ var ks=(al&&al[k])||[k]; ks.forEach(function(n){ if(n===ks[0]||n===k||(n in x)) x[n]=v; }); x[k]=v; }
  /* before the resume is drawn: fill an empty copy of a detail from its other name, so an empty
     form-side field (co, start…) can never hide the value the AI stored (company, startDate…) */
  function edNorm(d){
    if(!d||typeof d!=='object') return d;
    [['experience',ED_AL.experience],['education',ED_AL.education],['awards',ED_AL.awards]].forEach(function(sv){ var arr=d[sv[0]]; if(!Array.isArray(arr)) return;
      arr.forEach(function(x){ if(!x||typeof x!=='object') return; Object.keys(sv[1]).forEach(function(k){ var ks=sv[1][k], v=edGet(x,k,sv[1]); if(!v) return;
        ks.forEach(function(n){ if(n in x&&(x[n]==null||String(x[n]).trim()==='')) x[n]=v; }); if(!(ks[0] in x)) x[ks[0]]=v; }); }); });
    return d;
  }
  (function wrapRO(n){ var f=window.renderOutput; if(typeof f!=='function'||f.__edn){ if(!f&&n<100) setTimeout(function(){ wrapRO(n+1); },150); return; }
    var w=function(d){ try{ edNorm(d); }catch(e){} return f.apply(this,arguments); }; for(var k in f){ try{ w[k]=f[k]; }catch(e){} } w.__edn=1; window.renderOutput=w; })(0);
  function edField(lbl,val,ph,multi){ var w=document.createElement('label'); w.className='ef';
    w.innerHTML='<span>'+esc(lbl)+'</span>'+(multi?'<textarea rows="'+multi+'"></textarea>':'<input type="text">');
    var i=w.querySelector('input,textarea'); i.value=val==null?'':String(val); if(ph) i.placeholder=ph; return {w:w,i:i}; }
  function edContact(body,L){
    var F=[['firstName','First name'],['lastName','Last name'],['jobTitle','Headline / job title'],['email','Email'],['phone','Phone'],['location','City, country'],['linkedin','LinkedIn','linkedin.com/in/…'],['github','GitHub','github.com/…']];
    var g=document.createElement('div'); g.className='eg2'; body.appendChild(g);
    F.forEach(function(f){ var x=edField(f[1],L[f[0]],f[2]); g.appendChild(x.w);
      x.i.addEventListener('input',function(){ L[f[0]]=x.i.value; var fe=$(f[0]); if(fe&&fe.tagName==='INPUT') fe.value=x.i.value; edApply(); }); });
    var n=document.createElement('p'); n.className='enote'; n.textContent='Also saved to your Basic info, so a new version keeps them.'; body.appendChild(n);
  }
  function edSummary(body,L){
    var cur=String(L.summary||''); if(/<[a-z]/i.test(cur)){ var tm=document.createElement('div'); tm.innerHTML=cur; cur=tm.textContent||''; }
    var x=edField('Professional summary',cur.trim(),'2–3 lines on who you are and what you’re great at',7); body.appendChild(x.w);
    var c=document.createElement('p'); c.className='enote'; body.appendChild(c);
    function cnt(){ var w=String(x.i.value||'').trim().split(/\s+/).filter(Boolean).length; c.textContent=w+' words · 40–80 words reads best.'; }
    cnt(); x.i.addEventListener('input',function(){ L.summary=x.i.value; cnt(); edApply(); });
    if(typeof window.r4uOpenSummaryEditor==='function'){ var b=document.createElement('button'); b.type='button'; b.className='ebtn'; b.textContent='✨ Write or improve it with AI';
      b.onclick=function(){ edClose(true); try{ window.r4uOpenSummaryEditor(); }catch(e){} }; body.appendChild(b); }
    /* the one-line "Key results" strip the premium designs add under the summary */
    var sw=document.createElement('label'); sw.className='eshow eshow-kr';
    sw.innerHTML='<input type="checkbox"> <span>Show a “Key results” line under my summary</span>';
    var kc=sw.querySelector('input'); kc.checked=L.keyResultsOff!==true; body.appendChild(sw);
    var kn=document.createElement('p'); kn.className='enote'; kn.textContent='It picks your 3 strongest numbers from your summary and bullets, and updates when they change.'; body.appendChild(kn);
    kc.onchange=function(){ L.keyResultsOff=!kc.checked; try{ if(window._r4uKeyResultsOn) window._r4uKeyResultsOn(kc.checked); }catch(e){} try{ if(window.r4t) window.r4t('c','Key results line '+(kc.checked?'on':'off')); }catch(e){} edApply(true); };
  }
  function lines(v){ return String(v||'').split(/\n/).map(function(s){ return s.replace(/^\s*[•\-\*▪●]\s*/,'').trim(); }).filter(Boolean); }
  function edItems(body,L,key,o){
    if(!Array.isArray(L[key])) L[key]=[];
    var arr=L[key], wrap=document.createElement('div'); body.appendChild(wrap);
    var add=document.createElement('button'); add.type='button'; add.className='ebtn eadd'; add.textContent=o.add;
    function draw(openIx){
      wrap.innerHTML='';
      if(!arr.length){ var e=document.createElement('p'); e.className='enote'; e.textContent='Nothing here yet.'; wrap.appendChild(e); }
      arr.forEach(function(x,ix){
        var card=document.createElement('details'); card.className='eitem'; if(ix===openIx||(openIx==null&&ix===0)) card.open=true;
        var sm=document.createElement('summary'); sm.textContent=o.head(x); card.appendChild(sm);
        var g=document.createElement('div'); g.className='eg2'; card.appendChild(g);
        o.fields.forEach(function(f){ var fx=edField(f[1],edGet(x,f[0],o.alias),f[2]); g.appendChild(fx.w);
          fx.i.addEventListener('input',function(){ edSet(x,f[0],fx.i.value,o.alias); sm.textContent=o.head(x); edApply(); }); });
        if(o.bullets){ var bx=edField('What you did — one point per line',(x[o.bullets]||[]).join('\n'),'Led…\nGrew…\nCut…',6); bx.w.classList.add('ewide'); card.appendChild(bx.w);
          bx.i.addEventListener('input',function(){ x[o.bullets]=lines(bx.i.value); edApply(); }); }
        var row=document.createElement('div'); row.className='erow';
        if(ix>0){ var up=document.createElement('button'); up.type='button'; up.className='elink'; up.textContent='↑ Move up';
          up.onclick=function(){ arr.splice(ix-1,0,arr.splice(ix,1)[0]); draw(ix-1); edApply(true); }; row.appendChild(up); }
        var rm=document.createElement('button'); rm.type='button'; rm.className='elink edel'; rm.textContent='Remove this '+o.one;
        rm.onclick=function(){ if(rm.getAttribute('data-sure')!=='1'){ rm.setAttribute('data-sure','1'); rm.textContent='Tap again to remove'; return; } arr.splice(ix,1); draw(Math.max(0,ix-1)); edApply(true); };
        row.appendChild(rm); card.appendChild(row); wrap.appendChild(card);
      });
    }
    add.onclick=function(){ var n=JSON.parse(JSON.stringify(o.blank)); if(o.top){ arr.unshift(n); draw(0); } else { arr.push(n); draw(arr.length-1); }
      var c=wrap.querySelectorAll('details')[o.top?0:arr.length-1]; if(c){ var f=c.querySelector('input'); if(f) try{ f.focus(); c.scrollIntoView({block:'nearest'}); }catch(e){} } };
    draw(); body.appendChild(add);
  }
  function edSkills(body,L){
    if(!Array.isArray(L.skills)) L.skills=[];
    var sk=L.skills, list=document.createElement('div'); list.className='eskills'; body.appendChild(list);
    function nm(s){ return typeof s==='string'?s:(s&&(s.name||s.skill||s.title))||String(s); }
    function draw(){ list.innerHTML=''; sk.forEach(function(s,ix){ var b=document.createElement('button'); b.type='button'; b.className='eskill'; b.setAttribute('aria-label','Remove '+nm(s));
        b.innerHTML=esc(nm(s))+' <i aria-hidden="true">✕</i>'; b.onclick=function(){ sk.splice(ix,1); draw(); edApply(true); }; list.appendChild(b); });
      if(!sk.length){ var e=document.createElement('p'); e.className='enote'; e.textContent='No skills yet — add a few below.'; list.appendChild(e); } }
    var x=edField('Add a skill','', 'Type a skill and press Enter — or paste a list'); body.appendChild(x.w);
    var ad=document.createElement('button'); ad.type='button'; ad.className='ebtn'; ad.textContent='Add'; body.appendChild(ad);
    function push(){ var v=String(x.i.value||''); if(!v.trim()) return; v.split(/[,;\n]/).map(function(s){ return s.trim(); }).filter(Boolean).forEach(function(s){
        if(!sk.some(function(k){ return nm(k).toLowerCase()===s.toLowerCase(); })) sk.push(s); }); x.i.value=''; draw(); edApply(true); try{ x.i.focus(); }catch(e){} }
    x.i.addEventListener('keydown',function(e){ if(e.key==='Enter'){ e.preventDefault(); push(); } });
    ad.onclick=push; draw();
    var n=document.createElement('p'); n.className='enote'; n.textContent='Tap a skill to remove it.'; body.appendChild(n);
  }
  function edKA(body,L){
    var sw=document.createElement('label'); sw.className='eshow';
    sw.innerHTML='<input type="checkbox"> <span>Show Key achievements on my resume</span>';
    var cb=sw.querySelector('input'); cb.checked=window.__kaIncludeResume!==false; body.appendChild(sw);
    cb.onchange=function(){ try{ window.pfKaToggleResume(cb.checked); }catch(e){} edApply(true); };
    edItems(body,L,'keyAchievements',{one:'achievement',add:'+ Add an achievement',fields:[['title','Title','e.g. Revenue growth'],['desc','What you achieved','one line with the result']],
      head:function(x){ return x.title||'New achievement'; },blank:{icon:'🏆',title:'',desc:'',link:''}});
    var n=document.createElement('p'); n.className='enote'; n.textContent='Remove them all, or untick the box, to leave this section off your resume.'; body.appendChild(n);
  }
  function edCustomSec(body,L,ix){
    var c=(L.customSections||[])[ix]; if(!c){ edSec('contact'); return; }
    var t=edField('Section title',c.title); body.appendChild(t.w);
    var tmp=document.createElement('div'); tmp.innerHTML=c.content||'';
    var ls=tmp.children.length?Array.prototype.map.call(tmp.children,function(e){ return e.textContent; }):String(tmp.textContent||'').split(/\n/);
    var x=edField('What to show — one point per line',ls.map(function(s){ return s.trim(); }).filter(Boolean).join('\n'),'',8); x.w.classList.add('ewide'); body.appendChild(x.w);
    t.i.addEventListener('input',function(){ if(!t.i.value.trim()) return; c.title=t.i.value; edApply(); var on=G8.ed.el.querySelector('.etabs .on span'); if(on) on.textContent=t.i.value; });
    x.i.addEventListener('input',function(){ c.content=x.i.value.split(/\n/).map(function(s){ return s.trim(); }).filter(Boolean).map(function(s){ return '<div>'+esc(s)+'</div>'; }).join(''); edApply(); });
  }
  function edCounts(){ var ed=G8.ed; if(!ed||!ed.D) return; Array.prototype.forEach.call(ed.el.querySelectorAll('.etabs button'),function(b){
      var n=edCount(b.getAttribute('data-s'),ed.D), c=b.querySelector('.ct'); if(n){ if(!c){ c=document.createElement('b'); c.className='ct'; b.appendChild(c); } if(c.textContent!==String(n)) c.textContent=n; } else if(c) c.remove(); }); }
  function edApply(now){ G8.edited=true; edCounts(); clearTimeout(G8.et); G8.et=setTimeout(edRender,now?0:350); }
  function edVid(){ try{ return (typeof _currentVersionId!=='undefined'?_currentVersionId:window._currentVersionId)||null; }catch(e){ return window._currentVersionId||null; } }
  /* another resume/version was opened: this editor's copy belongs to the old one — close it, never write it back */
  function edDrop(){ var ed=G8.ed; if(!ed) return; clearTimeout(G8.et); if(ed.open) edClose(false); ed.D=null; }
  /* before switching version / starting a new resume: keep what was just typed (on the current one), then close */
  function edBeforeSwitch(){ var ed=G8.ed; if(!ed||!ed.open) return; try{ if(G8.et){ clearTimeout(G8.et); G8.et=0; edRender(); } }catch(e){} edDrop(); }
  window.r4uEdBeforeSwitch=edBeforeSwitch;
  (function wrapSw(n){ var done=0; ['_switchVersion','_dvSwitch','_r4uNewResume'].forEach(function(nm){ var f=window[nm]; if(typeof f!=='function'){ return; } done++; if(f.__edsw) return;
      var w=function(){ try{ edBeforeSwitch(); }catch(e){} return f.apply(this,arguments); }; for(var k in f){ try{ w[k]=f[k]; }catch(e){} } w.__edsw=1; window[nm]=w; try{ if(nm==='_switchVersion') _switchVersion=w; }catch(e){} try{ if(nm==='_dvSwitch') _dvSwitch=w; }catch(e){} });
    if(done<3&&n<60) setTimeout(function(){ wrapSw(n+1); },250); })(0);
  function edRender(){
    var L=LD(), D=G8.ed&&G8.ed.D; if(!L) return;
    if(D&&G8.ed.vid!==edVid()){ edDrop(); return; }
    if(D) Object.keys(D).forEach(function(k){ L[k]=JSON.parse(JSON.stringify(D[k])); });
    if(D&&Array.isArray(D.keyAchievements)){ var ka=JSON.parse(JSON.stringify(kaReal(D.keyAchievements)));
      if(JSON.stringify(ka)!==JSON.stringify(kaReal(window.__keyAchiev))){ window.__keyAchiev=ka; L.keyAchievements=ka.slice();
        try{ localStorage.setItem('_keyAchiev',JSON.stringify(ka)); }catch(e){}
        try{ if(window.__kaSyncData) window.__kaSyncData(); }catch(e){}
        try{ if(window.__kaCloudSave) window.__kaCloudSave(); }catch(e){}
        try{ if(window.pfRenderKa) window.pfRenderKa(); }catch(e){} } }
    var snap=null; try{ snap=typeof _snapResumeStyles==='function'?_snapResumeStyles():null; }catch(e){}
    try{ renderOutput(L); }catch(e){ return; }
    try{ if(typeof _applyResumeStyles==='function') _applyResumeStyles(snap); }catch(e){}
    try{ manuallyEdited=true; }catch(e){}
    try{ if(typeof _triggerPageCount==='function') _triggerPageCount(true); }catch(e){}
    try{ if(typeof window._collectCloudData==='function'){ var cd=window._collectCloudData(); if(cd&&(cd.summary||(cd.experience&&cd.experience.length))) localStorage.setItem('_r4uResumeData',JSON.stringify(cd)); }
      var pg=document.querySelector('#resumeOutput .resume-a4-page'); if(pg){ localStorage.setItem('_lastResumeOutput',pg.outerHTML); localStorage.setItem('_r4uSnapTime',''+Date.now()); } }catch(e){}
    if(G8.ed&&G8.ed.open) setTimeout(function(){ edScrollTo(G8.ed.sec,true); },60);
  }
  /* keep the part being edited in view on the resume */
  function edScrollTo(sec,soft){
    try{
      var pg=document.querySelector('#resumeOutput .resume-a4-page'); if(!pg) return; var el=null;
      var want={contact:null,summary:/summary|profile|about/i,experience:/experience|employment|work history/i,education:/education|academ|qualification/i,skills:/skill/i,awards:/award|honou?r/i,ka:/key achievement/i}[sec];
      if(/^cs\d+$/.test(sec)){ var c=(LD().customSections||[])[+sec.slice(2)]; want=c?new RegExp('^\\s*'+String(c.title||'').trim().replace(/[.*+?^${}()|[\]\\]/g,'\\$&'),'i'):null; }
      if(want) el=pvHeading(want);
      if(want&&!el){ var hs=pg.querySelectorAll('.r-sec-t,h1,h2,h3,h4,h5,[class*="sec-title"],[class*="section-title"]');
        for(var i=0;i<hs.length;i++){ var tx=String(hs[i].textContent||'').trim(); if(tx.length<40&&want.test(tx)){ el=hs[i]; break; } } }
      if(!el) el=(document.documentElement.classList.contains('r4pv-on')&&PV.host)?PV.host:pg;
      var hd=$('mobileHeader'), off=(hd&&getComputedStyle(hd).display!=='none')?Math.max(0,hd.getBoundingClientRect().bottom):0;
      if(G8.bar&&!G8.bar.hidden&&getComputedStyle(G8.bar).position==='sticky') off=Math.max(off,(parseFloat(G8.bar.style.top)||0)+G8.bar.offsetHeight+(off?0:40)); off+=10;
      var r=el.getBoundingClientRect(), sheetTop=G8.ed&&G8.ed.open?G8.ed.el.querySelector('.ep').getBoundingClientRect().top:innerHeight;
      if(soft&&r.top>=off&&r.top<sheetTop-40) return;
      var m=$('main');
      if(getComputedStyle(document.body).position==='fixed'&&m){ var mr=m.getBoundingClientRect(); m.scrollTo({top:Math.max(0,m.scrollTop+r.top-mr.top-off-8),behavior:'smooth'}); }
      else window.scrollTo({top:Math.max(0,window.scrollY+r.top-off),behavior:'smooth'});
    }catch(e){}
  }
  /* ── PDF-like page view: the resume is shown as real A4 pages, split where the downloaded PDF
       splits them. The PDF is printed by Chrome at A4 with no page margins, the page's own
       top/bottom padding repeated on every page, bullets / award / education / key-achievement
       items kept whole and headings kept with their first line — the same rules are applied here.
       The live resume stays in place (invisible) so download, autosave and every tool keep working
       on it; the pages are copies drawn on top, inside a shadow root so no other code ever sees
       duplicate resume elements. Used twice: the Generate step and the Preview Resume window. ── */
  var A4W=793.7, A4H=1122.52, PVGAP=18;
  function pvStyles(){
    var els=document.querySelectorAll('style,link[rel="stylesheet"]'), sig=els.length+':', out=[], imp=[];
    for(var i=0;i<els.length;i++){ var e=els[i]; if(e.tagName==='STYLE'){ var t=e.textContent||''; sig+=t.length+','; out.push(t); } else { sig+='L'+e.href+','; imp.push('@import url("'+e.href+'");'); } }
    return {sig:sig,text:imp.concat(out)};   /* @import is only valid at the top */
  }
  function pvPrinting(){ var b=document.body.classList; return b.contains('pdf-printing')||b.contains('ios-print-mode'); }
  /* cfg: id, onCls (html class while shown), ctxId (id-scoped template rules), box() = the element the
     pages cover, live() = the live resume page, want(), watch() = elements to observe, tap(page,x,y) */
  function pvMake(cfg){
    var P={host:null,root:null,sig:'',css:'',t:0,busy:false,pages:[],sc:0,n:0};
    function build(){
      if(P.host) return;
      var h=document.createElement('div'); h.id=cfg.id; h.setAttribute('aria-label','Your resume, page by page, as it will look in the PDF');
      P.host=h; P.root=h.attachShadow?h.attachShadow({mode:'open'}):null; if(!P.root){ P.host=null; return; }
      P.root.innerHTML='<style class="pvBase"></style><style>'
        +':host{display:block;overflow:hidden}'
        +'.pv-ro{display:block!important;position:relative!important;padding:0!important;margin:0!important;width:auto!important;height:auto!important;min-height:0!important;max-height:none!important;background:none!important;border:0!important;box-shadow:none!important;overflow:visible!important;zoom:1!important;transform:none!important}'
        +'.pv-stack{position:absolute;left:0;top:0;transform-origin:0 0;width:'+A4W+'px}'
        +'.pv-pg{position:relative;width:'+A4W+'px;height:'+A4H+'px;background:#fff;overflow:hidden;box-shadow:0 0 0 1px rgba(28,25,23,.12),0 2px 4px rgba(28,25,23,.06),0 16px 34px -16px rgba(28,25,23,.38);border-radius:2px;cursor:'+(cfg.tap?'pointer':'default')+'}'
        +'.pv-pg+.pv-pg{margin-top:var(--pvgap)}'
        +'.pv-pg *{pointer-events:none!important;-webkit-user-select:none;user-select:none}'
        +'.pv-cl{position:absolute;left:0;right:0;overflow:hidden}'
        +'.pv-cl>.resume-a4-page,.pv-m>.resume-a4-page{position:absolute!important;left:0!important;top:0;margin:0!important;zoom:1!important;transform:none!important;box-shadow:none!important;border-radius:0!important;width:'+A4W+'px!important;max-width:none!important}'
        +'.pv-m{position:absolute;left:0;top:0;width:'+A4W+'px;visibility:hidden;pointer-events:none}'
        +'.pv-m>.resume-a4-page{position:relative!important}'
        +'.pv-wm{position:absolute;inset:0;z-index:5;pointer-events:none;background-repeat:repeat}'
        +'.pv-n{position:absolute;right:10px;bottom:8px;font:600 11px/1 system-ui,sans-serif;color:#a8a29e;letter-spacing:.02em}'
        +'mark.r4phm{background:#fde68a;color:inherit;border-radius:2px;box-shadow:0 0 0 1.5px #f59e0b;padding:0 1px}'
        +'.pv-pg.upd{animation:pvUpd 1.6s ease-out}@keyframes pvUpd{20%{box-shadow:0 0 0 6px rgba(234,88,12,.35)}100%{box-shadow:0 0 0 1px rgba(28,25,23,.12),0 2px 4px rgba(28,25,23,.06),0 16px 34px -16px rgba(28,25,23,.38)}}'
        +'@media(prefers-reduced-motion:reduce){.pv-pg.upd{animation:none}}'
        +'</style><div id="'+cfg.ctxId+'" class="pv-ro"><div class="pv-m"></div><div class="pv-stack"></div></div>';
      P.wrap=P.root.getElementById(cfg.ctxId); P.m=P.root.querySelector('.pv-m'); P.stack=P.root.querySelector('.pv-stack');
      if(cfg.tap) h.addEventListener('click',function(e){
        var path=e.composedPath?e.composedPath():[], pg=null; for(var i=0;i<path.length;i++){ if(path[i].classList&&path[i].classList.contains('pv-pg')){ pg=path[i]; break; } }
        if(!pg) return; var cp=pg.querySelector('.resume-a4-page'); if(cp) cfg.tap(cp,e.clientX,e.clientY);
      });
      var obs=function(ms){ for(var i=0;i<ms.length;i++){ var m=ms[i]; if(m.type==='attributes'&&m.target===P.boxEl) continue;
        /* other code may hide stray elements in its container: put the page view back */
        if(m.type==='attributes'&&m.target===P.host){ if(P.host.style.display==='none'){ P.host.style.removeProperty('display'); P.soon(); } continue; } if(m.type==='childList'&&[].concat([].slice.call(m.addedNodes),[].slice.call(m.removedNodes)).every(function(n){ return n===P.host; })) continue; P.soon(); return; } };
      try{ cfg.watch().forEach(function(w){ if(w) new MutationObserver(obs).observe(w,{childList:true,subtree:true,characterData:true,attributes:true,attributeFilter:['style','class','src']}); }); }catch(e){}
      window.addEventListener('resize',function(){ P.soon(); });
      try{ if(document.fonts&&document.fonts.addEventListener) document.fonts.addEventListener('loadingdone',function(){ P.fontGen=(P.fontGen||0)+1; P.soon(); }); }catch(e){}
    }
    /* first draw straight away (same frame), so the plain resume never shows before the page view;
       later changes are batched */
    /* (only once at a time, and never while it is failing to measure: drawing can add/remove the
       page view, which is itself a change it watches — immediate redraws would then never stop) */
    P.soon=function(){ clearTimeout(P.t); var now=Date.now();
      if(!P.busy&&!P.fails&&now-(P.now||0)>250&&!document.documentElement.classList.contains(cfg.onCls)){ P.now=now; try{ if(cfg.want()&&cfg.live()){ sync(); if(document.documentElement.classList.contains(cfg.onCls)) return; } }catch(e){} }
      P.t=setTimeout(sync,140); };
    P.off=function(){
      document.documentElement.classList.remove(cfg.onCls);
      if(P.host&&P.host.parentNode) P.host.parentNode.removeChild(P.host);
    };
    function sync(){
      if(P.busy) return;
      if(!cfg.want()){ P.off(); return; }
      var live=cfg.live(), box=cfg.box(); if(!live||!box||!box.parentNode) return;
      P.busy=true; P.boxEl=box;
      try{
        build(); if(!P.host){ P.busy=false; return; }
        if(P.host.style.display==='none') P.host.style.removeProperty('display');
        var wrap=box.parentNode;
        if(P.host.parentNode!==wrap||P.host.previousElementSibling!==box) wrap.insertBefore(P.host,box.nextSibling);
        if(getComputedStyle(wrap).position==='static') wrap.style.position='relative';
        var st=pvStyles(); if(st.sig!==P.css){ P.css=st.sig; P.root.querySelector('.pvBase').textContent=st.text.join('\n'); }
        /* same classes / attributes as the live container so id-scoped template rules apply */
        var ctx=cfg.ctx?cfg.ctx():box; P.wrap.className='pv-ro '+((ctx&&ctx.className)||''); if(ctx&&ctx.getAttribute&&ctx.getAttribute('data-view')) P.wrap.setAttribute('data-view',ctx.getAttribute('data-view'));
        var cl=live.cloneNode(true); Array.prototype.forEach.call(cl.querySelectorAll('[contenteditable]'),function(e){ e.removeAttribute('contenteditable'); }); cl.removeAttribute('contenteditable');
        cl.classList.remove('r4g-upd'); cl.style.removeProperty('zoom'); cl.style.removeProperty('transform');
        P.m.innerHTML=''; P.m.appendChild(cl);
        document.documentElement.classList.add(cfg.onCls);
        /* phones shrink the page's side margins to 8mm; the PDF (printed at A4 width) keeps 16mm */
        var c0=getComputedStyle(cl); if(Math.abs(parseFloat(c0.paddingLeft)-30.24)<0.6&&Math.abs(parseFloat(c0.paddingRight)-30.24)<0.6&&window.matchMedia&&window.matchMedia('(max-width:768px)').matches){ cl.style.paddingLeft='16mm'; cl.style.paddingRight='16mm'; }
        var cs=getComputedStyle(cl), pt=parseFloat(cs.paddingTop)||0, pb=parseFloat(cs.paddingBottom)||0;
        var Z=pvZones(cl), PG=pvBreaks(Z,pt,pb);
        /* never show empty pages: if the copy could not be measured (hidden, fonts still loading,
           a browser quirk), show the normal preview instead and try again shortly */
        var txtN=String(cl.textContent||'').replace(/\s+/g,'').length, mh=cl.getBoundingClientRect().height, cov=Z.length?Z[Z.length-1][1]:0;
        if(txtN>20&&(!Z.length||mh<60||cov<40||P.host.getClientRects().length===0)){
          P.fails=(P.fails||0)+1; P.sig=''; P.off(); P.busy=false; if(P.fails<25) setTimeout(sync,300); return;
        }
        P.fails=0;
        var rcs=getComputedStyle(box), pL=parseFloat(rcs.paddingLeft)||0, pR=parseFloat(rcs.paddingRight)||0, pT=parseFloat(rcs.paddingTop)||0, pB=parseFloat(rcs.paddingBottom)||0;
        var W=(box.clientWidth-pL-pR)||wrap.clientWidth, sc=Math.min(1,W/A4W), gap=PVGAP/sc;
        /* this view's own copy of the preview watermark, on every page */
        var wmE=cfg.wm&&cfg.wm(), wmBg=wmE?(wmE.style.backgroundImage||getComputedStyle(wmE).backgroundImage):''; if(wmBg==='none') wmBg='';
        var sig=PG.map(function(p){ return Math.round(p[0])+'-'+Math.round(p[1]); }).join('|')+'#'+cl.innerHTML.length+':'+cl.textContent.length+':'+(cl.getAttribute('style')||'')+':'+(cl.className||'')+':'+wmBg.length+':f'+(P.fontGen||0);
        var anim=document.documentElement.classList.contains('r4g-edanim');
        P.stack.style.transition=anim?'transform .35s cubic-bezier(.4,0,.2,1)':'';
        if(sig===P.sig&&P.sc!==sc){ P.sc=sc; P.stack.style.setProperty('--pvgap',gap+'px'); P.stack.style.transform='scale('+sc+')'; }
        if(sig!==P.sig){
          P.sig=sig; P.sc=sc; P.stack.innerHTML=''; P.pages=PG;
          PG.forEach(function(p,k){
            var pg=document.createElement('div'); pg.className='pv-pg'; pg.setAttribute('role','img'); pg.setAttribute('aria-label','Page '+(k+1)+' of '+PG.length);
            var c=document.createElement('div'); c.className='pv-cl'; c.style.top=(k===0?0:pt)+'px'; c.style.height=Math.max(0,(k===0?p[1]:p[1]-p[0]))+'px';
            var cp=cl.cloneNode(true); cp.style.top=(k===0?0:-p[0])+'px'; c.appendChild(cp); pg.appendChild(c);
            if(wmBg){ var wd=document.createElement('div'); wd.className='pv-wm'; wd.style.backgroundImage=wmBg; pg.appendChild(wd); }
            if(PG.length>1){ var nn=document.createElement('span'); nn.className='pv-n'; nn.textContent=(k+1)+' / '+PG.length; pg.appendChild(nn); }
            P.stack.appendChild(pg);
          });
          P.stack.style.setProperty('--pvgap',gap+'px');
          P.stack.style.transform='scale('+sc+')';
          try{ if(cfg.post) cfg.post(P.stack); }catch(e){}
        }
        var H=Math.ceil((PG.length*A4H+(PG.length-1)*gap)*sc);
        var bb=rcs.boxSizing==='border-box'?pT+pB+(parseFloat(rcs.borderTopWidth)||0)+(parseFloat(rcs.borderBottomWidth)||0):0;
        var hv=(H+bb)+'px'; if(box.style.getPropertyValue('--r4pvH')!==hv) box.style.setProperty('--r4pvH',hv);
        var x=Math.round(box.offsetLeft+box.clientLeft+pL+Math.max(0,(W-A4W*sc)/2));
        var css='position:absolute;z-index:2;overflow:hidden;contain:paint;top:'+(box.offsetTop+box.clientTop+pT)+'px;left:'+x+'px;width:'+Math.ceil(A4W*sc)+'px;height:'+H+'px';
        if(P.host.style.cssText!==css) P.host.style.cssText=css;
        P.n=PG.length;
      }catch(e){ try{ console.warn('[r4pv]',e); }catch(_){} P.off(); }
      P.busy=false;
    }
    P.sync=sync;
    return P;
  }
  /* Generate step */
  var PV=pvMake({id:'r4pvHost',onCls:'r4pv-on',ctxId:'resumeOutput',
    box:function(){ return $('resumeOutput'); },
    live:function(){ return document.querySelector('#resumeOutput .resume-a4-page'); },
    want:function(){ return document.documentElement.classList.contains('r4g-ready')&&curStep()===8&&!pvPrinting()&&!!document.querySelector('#resumeOutput .resume-a4-page'); },
    watch:function(){ return [$('resumeOutput')]; },
    wm:function(){ var r=$('resumeOutput'); return r&&r.querySelector(':scope > .r4u-wm'); },
    post:function(st){ phMark(st); },
    tap:function(cp,x,y){ edOpen(g8secAt(cp,x,y)); track('edit details from resume tap'); }});
  /* Preview Resume window (any step) */
  function pvmBody(){ return $('previewModalBody'); }
  var PVM=pvMake({id:'r4pvModal',onCls:'r4pvm-on',ctxId:'previewModalBody',
    box:function(){ var b=pvmBody(); return b&&b.querySelector('.preview-scale-wrap'); },
    ctx:function(){ var b=pvmBody(); return b&&b.querySelector('.resume-output-card'); },
    live:function(){ var b=pvmBody(); return b&&b.querySelector('.preview-scale-wrap .resume-a4-page'); },
    want:function(){ var o=$('previewModalOverlay'), b=pvmBody(); return !!(o&&b&&getComputedStyle(o).display!=='none'&&b.querySelector('.preview-scale-wrap .resume-a4-page'))&&!pvPrinting(); },
    wm:function(){ var b=pvmBody(); return b&&b.querySelector(':scope > .r4u-wm'); },
    post:function(st){ phMark(st); },
    watch:function(){ return [pvmBody(),$('previewModalOverlay')]; }});
  function pvSoon(){ PV.soon(); }
  function pvOff(){ PV.off(); }
  function pvModalInit(){ var o=$('previewModalOverlay'); if(!o||PVM.init) return; PVM.init=1;
    try{ new MutationObserver(function(){ PVM.soon(); }).observe(o,{attributes:true,attributeFilter:['class','style']}); }catch(e){}
    try{ new MutationObserver(function(){ PVM.soon(); }).observe(pvmBody(),{childList:true}); }catch(e){}
    PVM.soon(); }
  /* places where a page may NOT be cut: every text line, every small box, every bullet /
     award / education / key-achievement item, and a heading together with its first line */
  function pvZones(pg){
    var t0=pg.getBoundingClientRect().top, Z=[], KW=[];
    function add(a,b){ if(b-a>0.5) Z.push([a-t0,b-t0]); }
    var tw=document.createTreeWalker(pg,NodeFilter.SHOW_TEXT,null), rg=document.createRange(), n;
    while((n=tw.nextNode())){ if(!/\S/.test(n.nodeValue)) continue; rg.selectNodeContents(n); var rs=rg.getClientRects(); for(var i=0;i<rs.length;i++) if(rs[i].height>0&&rs[i].width>0) add(rs[i].top,rs[i].bottom); }
    Array.prototype.forEach.call(pg.querySelectorAll('*'),function(e){
      var b=e.getBoundingClientRect(); if(!(b.height>0&&b.width>0)) return;
      if(e.matches('li,.r-award,.r-edu,.r-ka-item,img,svg,canvas')){ if(b.height<600) add(b.top,b.bottom); return; }
      if(b.height<90){ var cs=getComputedStyle(e); if((cs.backgroundColor&&!/rgba\(0, 0, 0, 0\)|transparent/.test(cs.backgroundColor))||parseFloat(cs.borderTopWidth)>0||parseFloat(cs.borderBottomWidth)>0) add(b.top,b.bottom); }
      if(e.matches('.r-sec-t,.r-exp-top,.r-co')) KW.push([b.top-t0,b.bottom-t0]);
    });
    function merge(L){ L.sort(function(a,b){ return a[0]-b[0]; }); var M=[]; L.forEach(function(z){ var l=M[M.length-1]; if(l&&z[0]<=l[1]+0.5){ if(z[1]>l[1]) l[1]=z[1]; } else M.push([z[0],z[1]]); }); return M; }
    var M=merge(Z);
    KW.forEach(function(k){ for(var i=0;i<M.length;i++){ if(M[i][0]>=k[1]-1){ Z.push([k[0],M[i][1]]); return; } } });
    return merge(Z);
  }
  function pvBreaks(Z,pt,pb){
    var P=[], s=0, k=0, end=Z.length?Z[Z.length-1][1]:0;
    while(k<30){
      var lim=k===0?A4H-pb:s+(A4H-pt-pb);
      if(end<=lim+0.5){ P.push([s,end]); break; }
      var cut=null, next=null;
      for(var i=0;i<Z.length;i++){ if(Z[i][0]<s-0.5) continue; if(Z[i][1]<=lim+0.5) cut=Z[i][1]; else { if(cut!==null) next=Z[i][0]; break; } }
      if(cut===null||cut<=s+40||next===null){ cut=lim; next=lim; }      /* a block taller than a page: cut it */
      P.push([s,cut]); s=next; k++;
    }
    return P;
  }
  /* the visible copy of a section heading (for keeping the edited part in view) */
  function pvHeading(re){
    if(!PV.root||!document.documentElement.classList.contains('r4pv-on')) return null;
    var pgs=PV.stack.querySelectorAll('.pv-pg');
    for(var i=0;i<pgs.length;i++){ var c=pgs[i].querySelector('.pv-cl').getBoundingClientRect(), hs=pgs[i].querySelectorAll('.r-sec-t');
      for(var j=0;j<hs.length;j++){ var r=hs[j].getBoundingClientRect(); if(r.top>=c.top-1&&r.bottom<=c.bottom+1&&r.height>0&&re.test(String(hs[j].textContent||'').trim())) return hs[j]; } }
    return null;
  }
  function pvFlash(){ if(!PV.root) return; Array.prototype.forEach.call(PV.stack.querySelectorAll('.pv-pg'),function(p){ p.classList.remove('upd'); void p.offsetWidth; p.classList.add('upd'); }); }

  /* changes made by any tool show at once: glow the resume; on phones offer a jump to it */
  function g8sig(){ var pg=document.querySelector('#resumeOutput .resume-a4-page'); if(!pg) return ''; var t=pg.textContent||''; var h=0; for(var i=0;i<t.length;i++){ h=(h*31+t.charCodeAt(i))|0; } return t.length+':'+h+':'+(typeof currentTemplate!=='undefined'?currentTemplate:''); }
  function g8watch(){
    /* generating has finished (button usable again): stop treating the next render as the new resume */
    var gb=$('generateBtn'); if(G8.gen&&gb&&!gb.disabled&&Date.now()-G8.gen>3000){ G8.gen=0; G8.quiet=Date.now()+1500; G8.sig=g8sig(); }
    var ro=$('resumeOutput'); if(!ro||ro.__r4g) return; ro.__r4g=1; G8.sig=g8sig(); G8.gen=0;
    try{ new MutationObserver(function(){ clearTimeout(G8.wt); G8.wt=setTimeout(function(){
      var sg=g8sig(); if(!sg||sg===G8.sig){ G8.sig=sg||G8.sig; return; } var first=!G8.sig; G8.sig=sg;
      var gb=$('generateBtn'); if(gb&&gb.disabled) return;                       /* still generating */
      if(G8.gen){ G8.gen=0; G8.quiet=Date.now()+1500; G8.sig=sg; G8.edited=false; return; }   /* the freshly generated resume */
      if(first||Date.now()<(G8.quiet||0)) return; var st=$('step8'); if(!st||!st.classList.contains('active')) return;
      g8changed(); },450); }).observe(ro,{childList:true,subtree:true,characterData:true}); }catch(e){}
  }
  /* "Resume updated" answers something the person just did — never a load or a background restore */
  var lastGesture=0;
  ['pointerdown','touchstart','keydown'].forEach(function(ev){ document.addEventListener(ev,function(e){ if(e.isTrusted!==false) lastGesture=Date.now(); },true); });
  function g8changed(){
    if(Date.now()-lastGesture>8000) return;
    var box=g8el('@res'), pg=document.querySelector('#resumeOutput .resume-a4-page'); if(!box||!pg) return;
    if(document.documentElement.classList.contains('r4pv-on')){ setTimeout(pvFlash,200); pg=PV.host||pg; } else { pg.classList.remove('r4g-upd'); void pg.offsetWidth; pg.classList.add('r4g-upd'); }
    if(!(G8.ed&&G8.ed.open)) track('resume updated in '+G8.on);
    if(G8.ed&&G8.ed.open) return;            /* the editor keeps the resume in view itself */
    var r=pg.getBoundingClientRect(), vh=window.innerHeight||800;
    if(r.top>vh-120||r.bottom<120){
      var pl=$('r4gPill'); if(!pl){ pl=document.createElement('button'); pl.type='button'; pl.id='r4gPill'; document.body.appendChild(pl);
        pl.onclick=function(){ pl.classList.remove('on'); try{ var t=document.documentElement.classList.contains('r4pv-on')&&PV.host?PV.host:document.querySelector('#resumeOutput .resume-a4-page'); t.scrollIntoView({block:'start',behavior:'smooth'}); }catch(e){} }; }
      pl.textContent='✓ Resume updated — See it ↓'; pl.classList.add('on'); clearTimeout(G8.pt); G8.pt=setTimeout(function(){ pl.classList.remove('on'); },5000);
    }
  }
  /* bring the step bar and its step card to the top of the screen */
  function g8top(){
    try{
      var t=G8.bar; if(!t||t.hidden||!G8.intro||G8.intro.hidden) return; var m=$('main');
      var hd=$('mobileHeader'), off=(hd&&getComputedStyle(hd).display!=='none')?Math.max(0,hd.getBoundingClientRect().bottom):0;
      off+=8;
      var r=t.getBoundingClientRect();
      if(getComputedStyle(document.body).position==='fixed'&&m){ var mr=m.getBoundingClientRect(); off+=parseFloat(getComputedStyle(m).paddingTop)||0; m.scrollTo({top:Math.max(0,m.scrollTop+r.top-mr.top-off),behavior:'smooth'}); return; }
      window.scrollTo({top:Math.max(0,window.scrollY+r.top-off),behavior:'smooth'});
    }catch(e){}
  }

  /* ── Sign-in nudge: visitors who aren't signed in are asked, once in a while and never mid-task,
       to sign in so their resume is saved. "Not now" waits 3 days, ✕ waits until the next visit. ── */
  var LN={K:'r4u_loginNudge',S:'r4u_loginNudgeS',active:0,last:Date.now(),typing:0,readyAt:0,el:null};
  function lnSignedIn(){
    try{ if(typeof _fbAuth!=='undefined'&&_fbAuth&&_fbAuth.currentUser) return true; }catch(e){}
    var b=$('_authBtn'); return !!(b&&b.textContent&&!/sign\s*in/i.test(b.textContent)&&!/signing/i.test(b.textContent));
  }
  /* Signed in on this device before, and the sign-in hasn't finished loading yet (slow phone or network):
     don't ask them to sign in while we don't know — they most likely are. */
  function authPending(){ var had=false; try{ had=localStorage.getItem('_r4uHadAccount')==='1'; }catch(e){} return had&&!window.__r4uAuthKnown&&!lnSignedIn(); }
  function lnCan(){
    if(authPending()||oneTapOpen()) return false;
    try{ if(+(localStorage.getItem(LN.K)||0)>Date.now()) return false; if(sessionStorage.getItem(LN.S)) return false; }catch(e){}
    var sk=seoSkips(); if(sk.n>=SEO.MAX||sk.until>Date.now()) return false;   /* one shared rule for sign-in pop-ups */
    return typeof signInWithGoogle==='function'&&!lnSignedIn();
  }
  function lnVisible(e){ if(!e) return false; var c=getComputedStyle(e); return c.display!=='none'&&c.visibility!=='hidden'&&+c.opacity>.05&&e.getClientRects().length>0; }
  function lnBusy(){
    if(Date.now()-LN.typing<6000) return true;
    var a=document.activeElement; if(a&&(/^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName)||a.isContentEditable)) return true;
    var de=document.documentElement, b=document.body.classList;
    if(de.classList.contains('r4u-chat-open')||de.classList.contains('r4g-edopen')||de.classList.contains('r4a-open')||b.contains('pdf-printing')||b.contains('ios-print-mode')) return true;
    if(document.querySelector('#r4uGenLoad.on,#r4gConf.on,#pvTplSheet.on,.ai-panel-open,#tipsBackdrop.show,#tipsBackdrop.on')) return true;
    var ov=$('previewModalOverlay'); if(ov&&lnVisible(ov)) return true;
    var tb=$('tipsBackdrop'); if(tb&&lnVisible(tb)) return true; var rt=$('resumeTips'); if(rt&&lnVisible(rt)&&getComputedStyle(rt).position==='fixed') return true;
    /* any other full-screen overlay or dialog that is open */
    var dl=document.querySelectorAll('[role="dialog"],[aria-modal="true"],.modal,.modal-overlay,[id$="Modal"],[id$="Overlay"]');
    for(var i=0;i<dl.length;i++){ if(dl[i].id==='r4lnCard'||dl[i].closest('#r4lnCard')) continue; var c=getComputedStyle(dl[i]); if((c.position==='fixed'||c.position==='absolute')&&lnVisible(dl[i])&&dl[i].getBoundingClientRect().width>innerWidth*0.5) return true; }
    return false;
  }
  function lnTick(){
    if(!LN.el&&document.visibilityState==='visible'&&Date.now()-LN.last<60000) LN.active+=5;
    var ready=document.documentElement.classList.contains('r4g-ready');
    if(ready&&!LN.readyAt) LN.readyAt=Date.now(); if(!ready) LN.readyAt=0;
    if(LN.el||!lnCan()) return;
    var due=LN.active>=90||(LN.readyAt&&Date.now()-LN.readyAt>=25000);
    if(due&&!lnBusy()) lnShow();
  }
  function lnHide(why){
    var el=LN.el; if(!el) return; LN.el=null; el.classList.remove('on');
    setTimeout(function(){ if(el.parentNode) el.parentNode.removeChild(el); },300);
    try{ sessionStorage.setItem(LN.S,'1'); }catch(e){}
    if(why==='later'||why==='closed') seoSaidNo();   /* "Not now" or ✕ counts as a no, like the dialog */
    track('login nudge '+why);
  }
  function lnShow(){
    var hasRes=false; try{ hasRes=!!lastResumeData; }catch(e){}
    var started=hasRes||curStep()>1||['firstName','lastName','jobTitle','email','phone','summary'].some(function(id){ var e=$(id); return !!(e&&String(e.value||'').trim()); });
    var T=hasRes?['Save your resume to your account','Sign in to keep this resume, edit it later and download it again from any device.']
      :started?['Don’t lose your progress','Sign in with Google to save what you’ve entered and carry on from any device.']
      :['Keep everything you create','Sign in with Google to save your resumes, cover letters and job alerts in one place.'];
    T[1]+=' <span class="ln-perk">Free with sign-in: 15 days of job alerts, a cover letter &amp; LinkedIn rewrite every month.</span>';
    var el=document.createElement('div'); el.id='r4lnCard'; el.setAttribute('role','dialog'); el.setAttribute('aria-labelledby','r4lnT'); el.setAttribute('aria-describedby','r4lnD');
    el.innerHTML='<button type="button" class="ln-x" aria-label="Close">✕</button>'
      +'<div class="ln-top"><span class="ln-ic" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M7 18a4.5 4.5 0 0 1-.6-8.96A6 6 0 0 1 18 9a4 4 0 0 1 .5 7.97"/><path d="m9 15 3 3 3-3M12 18v-7"/></svg></span>'
      +'<div><b id="r4lnT">'+T[0]+'</b><p id="r4lnD">'+T[1]+'</p></div></div>'
      +'<div class="ln-b"><button type="button" class="ln-go"><svg viewBox="0 0 48 48" aria-hidden="true"><path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"/><path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z"/><path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"/></svg>Continue with Google</button>'
      +'<button type="button" class="ln-no">Not now</button></div>'
      +'<div class="ln-f">Free · we never post anything</div>';
    document.body.appendChild(el); LN.el=el;
    el.querySelector('.ln-go').onclick=function(){ lnHide('sign in'); try{ signInWithGoogle(); }catch(e){} };
    el.querySelector('.ln-no').onclick=function(){ lnHide('later'); };
    el.querySelector('.ln-x').onclick=function(){ lnHide('closed'); };
    el.addEventListener('keydown',function(e){ if(e.key==='Escape') lnHide('closed'); });
    requestAnimationFrame(function(){ el.classList.add('on'); });
    track('login nudge shown'+(hasRes?' (resume)':started?' (started)':' (visit)'));
  }
  function lnInit(){
    if(LN.init) return; LN.init=1;
    ['pointerdown','pointermove','keydown','scroll','touchstart','wheel'].forEach(function(ev){ document.addEventListener(ev,function(){ LN.last=Date.now(); },{passive:true,capture:true}); });
    document.addEventListener('input',function(){ LN.typing=Date.now(); LN.last=Date.now(); },true);
    setInterval(function(){ try{ if(LN.el&&lnSignedIn()) lnHide('signed in'); lnTick(); }catch(e){} },5000);
    window.r4uLoginNudge=function(){ try{ sessionStorage.removeItem(LN.S); localStorage.removeItem(LN.K); }catch(e){} lnShow(); };   /* for testing / support */
  }
  /* ── Visitors arriving from a guide / SEO page (or a keyword URL that serves the builder) are asked
       to sign in first, so their resume is saved from the start. They can continue without it. ── */
  var SEO={S:'r4u_seoSignIn',K:'r4u_seoSkip',WAIT:7*864e5,MAX:2};   /* K: {n: times skipped, until: no dialog before this time} */
  function seoSaidNo(){ if(window.__r4uPreview) return; var sk=seoSkips(); try{ localStorage.setItem(SEO.K,JSON.stringify({n:sk.n+1,until:Date.now()+SEO.WAIT})); }catch(e){} }
  /* Google One Tap closed by the person: the same "no" as this dialog's, and no dialog this visit */
  window._r4uSignInSaidNo=function(){ seoSaidNo(); try{ sessionStorage.setItem(SEO.S,'1'); sessionStorage.setItem(LN.S,'1'); }catch(e){} };
  function oneTapOpen(){ return window.__r4uOneTap==='open'; }
  function seoSkips(){ try{ var v=JSON.parse(localStorage.getItem(SEO.K)||'{}'); return {n:+v.n||0,until:+v.until||0}; }catch(e){ return {n:0,until:0}; } }
  /* Keep the page behind a pop-up still (iPhone Safari ignores overflow:hidden on the body, so the
     body is pinned in place and put back where it was when the pop-up closes). */
  var SL={n:0};
  function scrollLock(on){
    var H=document.documentElement, B=document.body;
    if(on){ if(SL.n++) return; SL.y=window.pageYOffset||0; H.classList.add('r4-lock');
      if(getComputedStyle(B).position!=='fixed'){ SL.pin=1; SL.st=B.getAttribute('style')||''; B.style.position='fixed'; B.style.top=(-SL.y)+'px'; B.style.left='0'; B.style.right='0'; B.style.width='100%'; } else SL.pin=0;
    } else { if(!SL.n||--SL.n) return; H.classList.remove('r4-lock');
      if(SL.pin){ if(SL.st) B.setAttribute('style',SL.st); else B.removeAttribute('style'); try{ window.scrollTo(0,SL.y); }catch(e){} } }
  }
  window.r4uScrollLock=scrollLock;
  /* tells the landing tutorial video to wait: 'wait' while we decide, 'open' while the pop-up shows, 'done' after */
  window.r4uGate='done';
  function seoFrom(){
    try{
      var path=location.pathname||'/';
      if(/^\/rate\//.test(path)) return '';                                  /* the rating page: no sign-in pop-up */
      if(path!=='/'&&path!=='/index.html') return path;                       /* keyword URL serving the builder */
      var nav=''; try{ var ne=performance.getEntriesByType&&performance.getEntriesByType('navigation')[0]; nav=ne&&ne.name||''; }catch(e){}
      if(/[?&]rate=1/.test(location.search+' '+nav)) return '';                 /* came to rate (WhatsApp /rate page or a "Rate us" link): no sign-in pop-up */
      if(/[?&](import|upload)=1/.test(location.search+' '+nav)) return 'upload-from-guide';      /* the app strips these from the address bar */
      /* anyone else landing on the home page, signed out (not automated browsers, and not links
         that open something specific: a pass, the preview, an interview unlock) */
      var land='';
      if(!navigator.webdriver&&!/[?&](pass|prompts|unlock|r4intro)=/.test(location.search+' '+nav)){
        var r0=document.referrer||''; land=/^https?:\/\/([^\/]*\.)?(google|bing|yahoo|duckduckgo|ecosia|yandex|baidu|brave)\./i.test(r0)?'landing-search':'landing';
      }
      var r=document.referrer; if(!r) return land;
      var u=new URL(r); if(u.origin!==location.origin) return land;
      if(u.pathname==='/'||u.pathname==='/index.html') return land;
      if(/^\/(r|p|t)\//.test(u.pathname)) return '';
      if(/^\/rate\/?$/.test(u.pathname)) return '';                              /* the rating page */                           /* shared resume / portfolio links */
      return u.pathname;
    }catch(e){ return ''; }
  }
  function seoInit(){
    var from=seoFrom(); if(!from) return;
    try{ if(sessionStorage.getItem(SEO.S)) return; }catch(e){}
    /* Sign-in pop-ups (this dialog and the small card) share one rule: a "no" to either rests both
       for 7 days, and after two "no"s they stop for good. The in-page cards and the pass sheet stay. */
    var sk=seoSkips(); if(sk.n>=SEO.MAX||sk.until>Date.now()) return;
    var t0=Date.now(), touched=0, introAt=0; window.r4uGate='wait';
    /* from a search engine, the page is shown first: the sign-in dialog waits for their first tap or
       scroll (Google ranks pages down when a pop-up covers them straight away) */
    if(from==='landing-search') ['pointerdown','wheel','keydown','touchstart'].forEach(function(ev){   /* real input only: the page scrolls itself on load */ window.addEventListener(ev,function(){ if(!touched) touched=Date.now(); },{passive:true,capture:true,once:true}); });
    (function wait(){
      if(lnSignedIn()){ window.r4uGate='done'; return; }
      if(Date.now()-t0<2600){ setTimeout(wait,300); return; }                 /* give the sign-in state time to load */
      if(oneTapOpen()){ setTimeout(wait,400); return; }                           /* Google's "Continue as …" box is up: it goes first */
      try{ if(sessionStorage.getItem(SEO.S)){ window.r4uGate='done'; return; } }catch(e){}   /* … and they closed it */
      if(authPending()){                                                       /* signed in here before: wait for the sign-in to load (up to 15 s), never guess */
        if(Date.now()-t0<15000){ setTimeout(wait,400); return; }
        window.r4uGate='done'; return;
      }
      if(/^landing/.test(from)){
        if(window.__r4uIntroGo&&!window.__r4uIntroDone){ setTimeout(wait,300); return; }   /* after the intro */
        if(!introAt) introAt=Date.now(); if(Date.now()-introAt<900){ setTimeout(wait,300); return; }
        if(from==='landing-search'&&(!touched||Date.now()-touched<1200)){ setTimeout(wait,400); return; }
        var po=$('payOverlay'); if(po&&getComputedStyle(po).display!=='none'){ setTimeout(wait,1000); return; }
        if(Date.now()-LN.typing<5000){ setTimeout(wait,1000); return; }
      }
      if(document.querySelector('#r4uGenLoad.on')||document.body.classList.contains('pdf-printing')) { setTimeout(wait,1000); return; }
      seoShow(from);
    })();
  }
  /* the cheapest pass in the visitor's currency (₹49 in India, $6.99 elsewhere) */
  function passFrom(){
    try{ var rg=(typeof _getPayRegion==='function'&&_getPayRegion()==='INR')?'INR':'USD', P=window.__r4uPasses;
      if(P&&P['7d']&&P['7d'][rg]&&P['7d'][rg].d) return P['7d'][rg].d; return rg==='INR'?'₹49':'$6.99'; }catch(e){ return '₹49'; }
  }
  /* ── The sign-in card becomes a bird: when someone closes "Sign in before you start", the card
       folds into a small bird that flies to the sign-in button, lands on it (the FREE tag pops up)
       and what sign-in gives for free unfolds under the button. ── */
  var CLOUD='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M7 18a4.5 4.5 0 0 1-.6-8.96A6 6 0 0 1 18 9a4 4 0 0 1 .5 7.97"/><path d="m9 15 3 3 3-3M12 18v-7"/></svg>', GSVG='<svg viewBox="0 0 48 48" aria-hidden="true"><path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"/><path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z"/><path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"/></svg>';
  function signBtn(){
    var ids=['mhdrSaveBtn','_authBtn'];
    for(var i=0;i<ids.length;i++){
      var e=$(ids[i]); if(!e||e.classList.contains('_signed-in')) continue;
      var r=e.getBoundingClientRect(), cs=getComputedStyle(e);
      if(r.width>20&&r.height>10&&r.bottom>0&&r.top<innerHeight&&r.right>0&&r.left<innerWidth&&cs.visibility!=='hidden'&&cs.display!=='none') return e;
    }
    return null;
  }
  function seoFly(g, tgt, onLand){
    var card=g.querySelector('.sg-card'), t=tgt||signBtn(), red=false;
    try{ red=matchMedia('(prefers-reduced-motion: reduce)').matches; }catch(e){}
    if(!t||!card||!card.animate||red) return false;
    var H=document.documentElement; H.classList.remove('r4fly-pop'); H.classList.add('r4fly-wait');
    var cr=card.getBoundingClientRect(), tr=t.getBoundingClientRect();
    var sx=cr.left+cr.width/2, sy=cr.top+Math.min(cr.height/2,220), ex=tr.right-6, ey=tr.top-4, dir=ex>=sx?1:-1;
    g.classList.add('fly');
    card.animate([{transform:'none',opacity:1},{transform:'scale(.6)',opacity:.65,offset:.5},{transform:'scale(.12)',opacity:0,borderRadius:'50%'}],{duration:440,easing:'cubic-bezier(.55,0,.75,.2)',fill:'forwards'});
    var bird=document.createElement('div'); bird.id='r4bird'; bird.className='flap'; bird.setAttribute('aria-hidden','true');
    bird.innerHTML='<i class="w l"></i><i class="w r"></i><span class="b">'+CLOUD+'</span>';
    bird.style.transform='translate('+(sx-23)+'px,'+(sy-23)+'px) scale(0)';
    document.body.appendChild(bird);
    /* a swooping path: up and away from the target first, then across to land on the button */
    var p1x=sx-110*dir, p1y=sy-(sy-ey)*.6, p2x=ex-80*dir, p2y=Math.max(ey-50,10), fr=[], N=24;
    for(var k=0;k<=N;k++){
      var u=k/N, m=1-u;
      var x=m*m*m*sx+3*m*m*u*p1x+3*m*u*u*p2x+u*u*u*ex, y=m*m*m*sy+3*m*m*u*p1y+3*m*u*u*p2y+u*u*u*ey;
      var dx=3*m*m*(p1x-sx)+6*m*u*(p2x-p1x)+3*u*u*(ex-p2x), dy=3*m*m*(p1y-sy)+6*m*u*(p2y-p1y)+3*u*u*(ey-p2y), len=Math.sqrt(dx*dx+dy*dy)||1;
      var tilt=Math.max(-22,Math.min(22,dx/len*22)), sc=u<.1?u/.1:1-.48*u;
      fr.push({transform:'translate('+(x-23).toFixed(1)+'px,'+(y-23).toFixed(1)+'px) rotate('+tilt.toFixed(1)+'deg) scale('+sc.toFixed(3)+')'});
    }
    var landed=false;
    function land(){
      if(landed) return; landed=true;
      bird.classList.remove('flap'); bird.classList.add('land');
      var fin='translate('+(ex-23)+'px,'+(ey-23)+'px)';
      try{ bird.animate([{transform:fin+' scale(.52)'},{transform:fin+' scale(.62,.4)',offset:.3},{transform:fin+' scale(.5)',offset:.55},{transform:fin+' scale(0)',opacity:0}],{duration:560,easing:'ease-in-out',fill:'forwards'}).onfinish=function(){ bird.remove(); }; }catch(e){ bird.remove(); }
      setTimeout(function(){ if(bird.parentNode) bird.remove(); },900);
      setTimeout(function(){
        H.classList.remove('r4fly-wait'); H.classList.add('r4fly-pop');
        t.classList.add('r4perch'); setTimeout(function(){ t.classList.remove('r4perch'); },1100);
        (onLand||perkShow)(t);
      },300);
    }
    var a=bird.animate(fr,{duration:1350,delay:260,easing:'cubic-bezier(.42,0,.3,1)',fill:'forwards'});
    a.onfinish=land;
    setTimeout(land,2400);                               /* a hidden tab can pause animations: never leave it mid-air */
    setTimeout(function(){ if(g.parentNode) g.parentNode.removeChild(g); },520);
    track('bird flew to sign-in');
    return true;
  }
  var PK={el:null,t:0};
  function perkHide(now){
    var e=PK.el; if(!e) return; PK.el=null; clearTimeout(PK.t);
    if(window.r4uGate==='open'&&!$('r4seoGate')) window.r4uGate='done';
    if(now){ e.remove(); return; }
    e.classList.add('out'); setTimeout(function(){ e.remove(); },240);
  }
  function perkShow(btn, acct){
    if(!btn||(!acct&&lnSignedIn())) return;
    perkHide(true);
    var r=btn.getBoundingClientRect(), W=Math.min(300,innerWidth-24);
    var left=(r.left+r.width/2>innerWidth/2)?r.right-W+8:r.left-8; left=Math.max(12,Math.min(left,innerWidth-W-12));
    var cx=Math.max(20,Math.min(W-20,r.left+r.width/2-left));
    var e=document.createElement('div'); e.id='r4perk'; e.setAttribute('role','dialog'); e.setAttribute('aria-label',acct?'Your plan':'Free with Google sign-in');
    e.style.left=left+'px'; e.style.top=(r.bottom+12)+'px'; e.style.setProperty('--cx',cx+'px');
    var items=['Your resume saved on every device','15 days of daily job alerts on WhatsApp','A cover letter &amp; LinkedIn rewrite every month','A mock interview every month'];
    if(acct){ e.className='pk-acct'+(passSoon(passOn())?' pk-end':''); e.innerHTML=acctHtml(); }
    else e.innerHTML='<button type="button" class="pk-x" aria-label="Close">✕</button><div class="pk-h">Free with Google sign-in</div>'
      +'<ul>'+items.map(function(x,i){ return '<li style="--i:'+i+'"><i aria-hidden="true">✓</i><span>'+x+'</span></li>'; }).join('')+'</ul>'
      +'<button type="button" class="pk-go">'+GSVG+'<span>Continue with Google</span></button>';
    document.body.appendChild(e); PK.el=e;
    if(acct) acctWire(e, function(){ perkHide(true); });
    e.querySelector('.pk-x').onclick=function(){ perkHide(); track('perks closed'); };
    var go=e.querySelector('.pk-go'); if(go&&!acct) go.onclick=function(){ perkHide(true); track('perks → sign in'); try{ signInWithGoogle(); }catch(err){} };
    e.addEventListener('keydown',function(ev){ if(ev.key==='Escape') perkHide(); });
    function later(){ clearTimeout(PK.t); PK.t=setTimeout(function(){ if(PK.el!==e) return; if(e.matches(':hover')||e.contains(document.activeElement)){ later(); return; } perkHide(); },12000); }
    later();
    var y0=window.scrollY;
    function off(ev){
      if(PK.el!==e){ cleanup(); return; }
      if(ev.type==='scroll'){ if(Math.abs(window.scrollY-y0)>80){ perkHide(); cleanup(); } return; }
      if(ev.type==='resize'){ perkHide(true); cleanup(); return; }
      if(!e.contains(ev.target)&&!btn.contains(ev.target)){ perkHide(); cleanup(); }
    }
    function cleanup(){ window.removeEventListener('scroll',off,true); window.removeEventListener('resize',off); document.removeEventListener('pointerdown',off,true); }
    setTimeout(function(){ window.addEventListener('scroll',off,{passive:true,capture:true}); window.addEventListener('resize',off); document.addEventListener('pointerdown',off,true); },50);
    track(acct?'plan shown':'perks shown');
  }
  window._r4uPerkShow=function(){ var t=signBtn(); if(t) perkShow(t); };
  /* phones and tablets: there's no hover, so tapping the sign-in button opens the same list
     (any time, not only when the bird brings it); "Continue with Google" — or a second tap on
     the button while it's open — signs in */
  (function(){
    var fine=false; try{ fine=matchMedia('(hover:hover) and (pointer:fine)').matches; }catch(e){}
    if(fine) return;
    document.addEventListener('click',function(ev){
      if(!ev.isTrusted) return;
      var b=ev.target&&ev.target.closest&&ev.target.closest('#_authBtn:not(._signed-in),#mhdrSaveBtn');
      if(!b||b.disabled||lnSignedIn()||PK.el) return;
      ev.preventDefault(); ev.stopPropagation(); if(ev.stopImmediatePropagation) ev.stopImmediatePropagation();
      perkShow(b); track('perks opened from sign-in button');
    },true);
  })();
  /* desktop: hovering the sign-in button shows the same list */
  (function(){
    var fine=false; try{ fine=matchMedia('(hover:hover) and (pointer:fine)').matches; }catch(e){}
    if(!fine) return;
    var hv=0;
    document.addEventListener('mouseover',function(ev){
      var b=ev.target&&ev.target.closest&&ev.target.closest('#_authBtn:not(._signed-in),#mhdrSaveBtn');
      if(b&&!b.disabled&&!PK.el){ clearTimeout(hv); hv=setTimeout(function(){ if(b.matches(':hover')) perkShow(b); },350); }
    });
  })();
  /* ── Signed in: the same idea for people with an account. Once per account on this device, a
       welcome card says what their account gives them (or that their Job Hunt Pass is on). Closing
       it sends the bird to their account picture, a PASS tag lands there, and their plan unfolds
       under it: the free allowance and the pass from ₹49, or what their pass covers and until when.
       The account menu carries the same pass line. ── */
  function acctUid(){ try{ return (typeof _fbUser!=='undefined'&&_fbUser&&_fbUser.uid)||''; }catch(e){ return ''; } }
  function acctName(){ try{ var n=String((_fbUser&&_fbUser.displayName)||'').trim().split(/\s+/)[0]; return n.replace(/[<>&"]/g,'').slice(0,20); }catch(e){ return ''; } }
  function passOn(){ try{ var u=typeof window._r4uPassUntil==='function'?window._r4uPassUntil():0; return u&&u>Date.now()?u:0; }catch(e){ return 0; } }
  /* calendar days from today to the pass's last day (0 = ends today) */
  function passDays(u){ var a=new Date(), b=new Date(u); a.setHours(0,0,0,0); b.setHours(0,0,0,0); return Math.round((b-a)/864e5); }
  /* auto-renewal on: the pass renews by itself, so no "ending soon" nudges */
  function autoSt(){ try{ var a=typeof window._r4uAutoState==='function'?window._r4uAutoState():null; return a&&a.on?a:null; }catch(e){ return null; } }
  function passSoon(u){ return !!u&&passDays(u)<=3&&!autoSt(); }
  function passRel(u){ var d=passDays(u); return d<=0?'ends today':d===1?'ends tomorrow':'ends in '+d+' days'; }
  function passLeft(u){ var d=passDays(u); return d<=0?'Last day today':d===1?'1 day left':d+' days left'; }
  window._r4uPassSoon=function(){ var u=passOn(); return passSoon(u)?u:0; };
  function passDate(u){ try{ return window._r4uFmtPassDate?window._r4uFmtPassDate(u):new Date(u).toLocaleDateString('en-IN',{day:'numeric',month:'short'}); }catch(e){ return ''; } }
  function pPrice(p){ try{ var rg=(typeof _getPayRegion==='function'&&_getPayRegion()==='INR')?'INR':'USD', P=window.__r4uPasses; if(P&&P[p]&&P[p][rg]&&P[p][rg].d) return P[p][rg].d; return p==='30d'?(rg==='INR'?'₹149':'$11.99'):(rg==='INR'?'₹49':'$6.99'); }catch(e){ return ''; } }
  function acctBtn(){
    var ids=['mhdrAvatar','_authBtn'];
    for(var i=0;i<ids.length;i++){
      var e=$(ids[i]); if(!e) continue; if(ids[i]==='_authBtn'&&!e.classList.contains('_signed-in')) continue;
      var r=e.getBoundingClientRect(), cs=getComputedStyle(e);
      if(r.width>16&&r.height>16&&r.bottom>0&&r.top<innerHeight&&r.right>0&&r.left<innerWidth&&cs.display!=='none'&&cs.visibility!=='hidden') return e;
    }
    return null;
  }
  var FREEPLAN=['Your resumes saved to your account','15 days of daily job alerts on WhatsApp','A cover letter &amp; LinkedIn rewrite every month','A mock interview every month'];
  var PASSPLAN=['Unlimited PDFs — download, WhatsApp or email','Daily job alerts on WhatsApp','Unlimited mock interviews &amp; model answers','Unlimited cover letters &amp; LinkedIn rewrites'];
  function li(list, plain){ return '<ul>'+list.map(function(x,i){ return plain?'<li>'+x+'</li>':'<li style="--i:'+i+'"><i aria-hidden="true">✓</i><span>'+x+'</span></li>'; }).join('')+'</ul>'; }
  function chipsHtml(){ return '<div class="pk-chips"><button type="button" class="pk-chip" data-pass="7d"><b>7 days</b><span>'+pPrice('7d')+'</span></button><button type="button" class="pk-chip pk-best" data-pass="30d"><b>30 days</b><span>'+pPrice('30d')+'</span><i>Best value</i></button></div>'; }
  function acctHtml(){
    var u=passOn();
    if(u&&passSoon(u)) return '<button type="button" class="pk-x" aria-label="Close">✕</button><div class="pk-h">⏳ Your Job Hunt Pass '+passRel(u)+'</div>'
      +'<p class="pk-soon">It runs until <b>'+passDate(u)+'</b>. Renew now to keep unlimited PDFs, job alerts, interview prep and cover letters — the new days start when this pass ends, so you lose nothing.</p>'
      +chipsHtml();
    var au=u?autoSt():null;
    if(u) return '<button type="button" class="pk-x" aria-label="Close">✕</button><div class="pk-h">Job Hunt Pass · until '+passDate(u)+'<span class="pk-left">'+passLeft(u)+'</span></div>'+li(PASSPLAN)
      +(au?'<p class="pk-auto">🔁 Renews automatically'+(au.next?' on '+passDate(au.next):'')+' · <button type="button" class="pk-off">Turn off</button></p>':'')
      +'<button type="button" class="pk-go pk-wa">Connect WhatsApp for job alerts</button>';
    return '<button type="button" class="pk-x" aria-label="Close">✕</button><div class="pk-h">Your free plan</div>'+li(FREEPLAN)
      +'<div class="pk-pass"><p><b>Job Hunt Pass</b> — unlimited PDFs, job alerts, interview prep and cover letters.</p>'+chipsHtml()+'</div>';
  }
  function openPass(p, from){
    try{ if(typeof window._r4uChoosePass==='function') window._r4uChoosePass(p); openPayModal(null); if(typeof window._r4uChoosePass==='function') window._r4uChoosePass(p); }catch(e){}
    track(from+' → pass '+p);
  }
  function acctWire(root, done){
    root.querySelectorAll('[data-pass]').forEach(function(b){ b.onclick=function(){ if(done) done(); setTimeout(function(){ openPass(b.getAttribute('data-pass'),'plan'); },120); }; });
    var wa=root.querySelector('.pk-wa'); if(wa) wa.onclick=function(){ try{ window._r4uConnectWa(wa); }catch(e){} };
    var po=root.querySelector('.pk-off'); if(po) po.onclick=function(){ if(done) done(); try{ window._r4uAutoOff(); }catch(e){} };
    /* alerts already running for this account: say so instead of offering to connect */
    if(wa&&typeof window._r4uAlerts==='function') window._r4uAlerts(function(st){
      if(!wa.parentNode) return;
      if(st&&st.on){ var s=document.createElement('p'); s.className='pk-waon'; s.style.cssText='margin:10px 0 0;text-align:center;font-size:.86rem;font-weight:700;color:#15803d';
        s.textContent='\u2713 Job alerts are on'+(st.masked?' for '+st.masked:'')+'.'; wa.parentNode.replaceChild(s,wa); }
      else if(st&&st.known) wa.textContent='Turn on job alerts on WhatsApp';
    });
  }
  /* PASS tag on the account picture: orange while on the free plan, green with a tick during a pass */
  function acctMark(){
    var H=document.documentElement, on=!!acctUid(), p=on&&!!passOn();
    H.classList.toggle('r4acct-on',on); H.classList.toggle('r4acct-pass',p);
    H.classList.toggle('r4acct-soon',p&&passSoon(passOn()));
  }
  /* the account menu: one line about the pass under "New resume / Save now" */
  var alLoading=false;
  function menuRow(){
    /* a pass holder's job-alert status is loaded as soon as we know of the pass, not when the
       menu first opens, so the menu never shows "Connect WhatsApp" to someone whose alerts run */
    var u0=acctUid()&&passOn(), st0=u0&&typeof window._r4uAlertState==='function'?window._r4uAlertState():null;
    if(u0&&!st0&&!alLoading&&typeof window._r4uAlerts==='function'){ alLoading=true; window._r4uAlerts(function(){ alLoading=false; menuRow(); }); }
    var m=$('_authDropdown'); if(!m||!acctUid()) return;
    var acts=m.querySelector('.r4am-acts'); if(!acts) return;
    var u=passOn(), soon=passSoon(u), st=u&&typeof window._r4uAlertState==='function'?window._r4uAlertState():null;
    var wa=!u||soon?'':(st&&st.on?'on':(st&&st.known?'k':'n'));
    var au=u?autoSt():null;
    var want=u?(soon?'soon'+passDays(u):'on'+passDays(u))+wa+(au?'a'+(au.next||0):''):'off', row=m.querySelector('.r4am-pass');
    if(row&&row.getAttribute('data-s')===want) return;
    if(row) row.remove();
    row=document.createElement('div'); row.className='r4am-pass'+(u?(soon?' soon':' on'):''); row.setAttribute('data-s',want);
    var waHtml=wa==='on'?'<span class="r4am-sub ok">✓ Job alerts are on'+(st.masked?' for '+String(st.masked).replace(/[<>&"]/g,''):'')+'</span>'
      :'<span class="r4am-sub"><button type="button" class="r4am-wa">'+(wa==='k'?'Turn on job alerts on WhatsApp':'Connect WhatsApp for job alerts')+'</button></span>';
    row.innerHTML=soon?'<span class="pi" aria-hidden="true">⏳</span><span><b>Job Hunt Pass '+passRel(u)+'</b><span class="r4am-sub">Until '+passDate(u)+' · renewing adds days after it</span></span><button type="button" class="r4am-see">Renew</button>'
      :u?'<span class="pi" aria-hidden="true">✓</span><span><b>Job Hunt Pass</b> active until '+passDate(u)+' · '+passLeft(u).replace('Last day today','last day today')
        +(au?'<span class="r4am-sub r4am-auto">🔁 Renews automatically'+(au.next?' on '+passDate(au.next):'')+' · <button type="button" class="r4am-off">Turn off</button></span>':'')+waHtml+'</span>'
      :'<span class="pi" aria-hidden="true">🎯</span><span><b>Job Hunt Pass</b><span class="r4am-sub">From '+pPrice('7d')+' for 7 days</span></span><button type="button" class="r4am-see">See passes</button>';
    acts.parentNode.insertBefore(row, acts.nextSibling);
    var see=row.querySelector('.r4am-see'); if(see) see.onclick=function(ev){ ev.stopPropagation(); try{ m.style.display='none'; }catch(e){} openPass(soon?(curPass()||'7d'):'7d', soon?'account menu renew':'account menu'); };
    var wb=row.querySelector('.r4am-wa'); if(wb) wb.onclick=function(ev){ ev.stopPropagation(); try{ window._r4uConnectWa(wb); }catch(e){} };
    var ob=row.querySelector('.r4am-off'); if(ob) ob.onclick=function(ev){ ev.stopPropagation(); try{ m.style.display='none'; }catch(e){} try{ window._r4uAutoOff(); }catch(e){} track('account menu turn off auto-renew'); };
  }
  /* the pass's last 3 days: once a day, unfold the plan under the account picture with Renew */
  function curPass(){ try{ var p=String(localStorage.getItem('r4u_paid')||'').split(':')[2]; return p==='30d'||p==='7d'?p:''; }catch(e){ return ''; } }
  var SOONK='_r4uPassSoonDay_';
  function soonFlag(){
    var uid=acctUid(), u=passOn(); if(!uid||!passSoon(u)) return;
    if(typeof window._r4uAutoChecked==='function'&&!window._r4uAutoChecked()) return;   /* wait: it may renew by itself */
    if(window.r4uGate==='open'||$('r4seoGate')||PK.el||$('r4bird')) return;
    try{ var o=$('payOverlay'); if(o&&getComputedStyle(o).display!=='none') return; }catch(e){}
    var today=new Date().toDateString(); try{ if(localStorage.getItem(SOONK+uid)===today) return; }catch(e){ return; }
    var b=acctBtn(); if(!b) return;
    try{ localStorage.setItem(SOONK+uid,today); }catch(e){}
    perkShow(b,true); track('pass ending soon shown ('+passRel(u)+')');
  }
  var WEL={K:'r4u_wel_', N:'r4u_weln_', EVERY:4};   /* shown at sign-in, then again on every 4th signed-in page load (free plan only) */
  function welShow(force, again){
    if($('r4seoGate')) return false;
    var uid=acctUid(), u=passOn(), nm=acctName();
    if(!uid&&!force) return false;
    if(!force) try{ localStorage.setItem(WEL.K+uid,'1'); localStorage.setItem(WEL.N+uid,'0'); }catch(e){}
    var g=document.createElement('div'); g.id='r4seoGate'; g.className='sg-wel'; g.setAttribute('role','dialog'); g.setAttribute('aria-modal','true'); g.setAttribute('aria-labelledby','r4seoT');
    var TICK='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6 9 17l-5-5"/></svg>';
    g.innerHTML='<div class="sg-card">'
      +'<span class="sg-ic sg-ok" aria-hidden="true">'+TICK+'</span>'
      +'<h2 id="r4seoT">'+(u||again?'Welcome back'+(nm?', '+nm:''):'You’re signed in'+(nm?', '+nm:''))+'</h2>'
      +'<p>'+(u?'Your Job Hunt Pass is active until <b>'+passDate(u)+'</b>. Everything below is unlimited.':again?'Your resume is saved to your account.':'Your resume now saves to your account automatically.')+'</p>'
      +'<div class="sg-more"><div class="sg-free">'+(u?'In your pass':'Free with your account')+'</div>'+li(u?PASSPLAN:FREEPLAN.slice(1),true)+'</div>'
      +(u?'':'<div class="sg-passbox"><div class="pb-h">🎯 Job Hunt Pass</div><p>When you start applying: unlimited PDFs, daily job alerts, interview prep and cover letters.</p>'+chipsHtml()+'</div>')
      +'<button type="button" class="sg-go sg-cont">Continue</button>'
      +(u?'<button type="button" class="sg-skip pk-wa">Connect WhatsApp for job alerts</button>':'<button type="button" class="sg-skip sg-later">Skip for now</button>')
      +'</div>';
    document.body.appendChild(g); window.r4uGate='open'; scrollLock(true);
    var H=document.documentElement; if(!again){ H.classList.remove('r4fly-pop'); H.classList.add('r4fly-wait'); }   /* the PASS tag arrives with the bird (first time only) */
    g.addEventListener('touchmove',function(e){ var c=g.querySelector('.sg-card'); if(!(c&&c.contains(e.target)&&c.scrollHeight>c.clientHeight+1)) e.preventDefault(); },{passive:false});
    var closed=false;
    function close(why, fly, quiet){
      if(closed) return; closed=true; scrollLock(false); track('welcome '+why);
      setTimeout(function(){ if(!$('r4bird')) H.classList.remove('r4fly-wait'); },300);
      window.r4uGate=fly?'open':'done'; if(fly) setTimeout(function(){ if(!PK.el&&!$('r4bird')) window.r4uGate='done'; },4000);
      var t=acctBtn()||(force?signBtn():null), land=quiet?function(){ window.r4uGate='done'; }:function(b){ perkShow(b,true); };
      if(fly&&t&&seoFly(g,t,land)) return;
      g.classList.remove('on'); setTimeout(function(){ if(g.parentNode) g.parentNode.removeChild(g); },250);
      if(fly){ if(t) setTimeout(function(){ land(t); },260); else window.r4uGate='done'; }
    }
    if(u){
      g.querySelector('.sg-cont').onclick=function(){ close('continue', true); };
      g.addEventListener('keydown',function(e){ if(e.key==='Escape') close('closed', true); });
      acctWire(g.querySelector('.sg-card'), function(){ close('see passes'); });
    } else {
      /* free plan: pick 7 or 30 days (30 picked), Continue opens the payment sheet for it;
         "Skip for now" just closes — the bird still takes the PASS tag to their account picture */
      var sel='30d', cont=g.querySelector('.sg-cont'), chips=g.querySelectorAll('.sg-passbox [data-pass]');
      var pick=function(p){
        sel=p; chips.forEach(function(c){ var on=c.getAttribute('data-pass')===p; c.classList.toggle('pk-sel',on); c.setAttribute('aria-pressed',on?'true':'false'); });
        cont.textContent='Continue with '+(p==='30d'?'30':'7')+' days · '+pPrice(p);
      };
      chips.forEach(function(c){ c.onclick=function(){ pick(c.getAttribute('data-pass')); track('welcome picked '+c.getAttribute('data-pass')); }; });
      pick('30d');
      cont.onclick=function(){ close('continue → pass '+sel); setTimeout(function(){ openPass(sel,'welcome'); },120); };
      g.querySelector('.sg-later').onclick=function(){ close('skipped', !again, true); };
      g.addEventListener('keydown',function(e){ if(e.key==='Escape') close('skipped', !again, true); });
    }
    requestAnimationFrame(function(){ g.classList.add('on'); try{ g.querySelector('.sg-cont').focus(); }catch(e){} });
    track('welcome shown'+(u?' (pass)':'')+(again?' (again)':''));
    return true;
  }
  window._r4uPreviewWelcome=function(){ var o=$('r4seoGate'); if(o) o.remove(); welShow(true); };
  function welInit(){
    var t0=0, counted=null;
    /* each signed-in page load counts once — a reload, or a tab the browser restores (bfcache included) */
    function countView(uid){
      if(counted===uid) return; counted=uid;
      try{ if(localStorage.getItem(WEL.K+uid)) localStorage.setItem(WEL.N+uid,String((+localStorage.getItem(WEL.N+uid)||0)+1)); }catch(e){}
    }
    window.addEventListener('pageshow',function(e){ if(e.persisted){ counted=null; t0=0; } });
    setInterval(function(){ try{ acctMark(); menuRow(); soonFlag(); }catch(e){} },1500);
    document.addEventListener('click',function(){ setTimeout(function(){ try{ menuRow(); }catch(e){} },60); },true);
    (function tick(){
      setTimeout(tick,1200);
      var uid=acctUid(); if(!uid){ t0=0; return; }
      if(!t0) t0=Date.now();
      countView(uid);
      var seen; try{ seen=!!localStorage.getItem(WEL.K+uid); if(seen&&(+localStorage.getItem(WEL.N+uid)||0)<WEL.EVERY) return; }catch(e){ return; }
      if(navigator.webdriver||window.__r4uPreview) return;
      if(Date.now()-t0<2500) return;                                          /* let the account and its pass sync */
      if(window.__r4uIntroGo&&!window.__r4uIntroDone) return;
      if(/[?&](pass|prompts|unlock)=/.test(location.search)) return;
      try{ if(sessionStorage.getItem('_r4uPassResume')) return; }catch(e){}   /* they signed in to buy: the pass sheet comes back instead */
      var H=document.documentElement, po=$('payOverlay');
      if($('r4seoGate')||$('r4lnCard')||PK.el||window.r4uGate==='open'||H.classList.contains('r4-lock')||H.classList.contains('r4g-edopen')) return;
      if(po&&getComputedStyle(po).display!=='none') return;
      if(document.querySelector('#r4uGenLoad.on')||document.body.classList.contains('pdf-printing')) return;
      if(Date.now()-LN.typing<5000||document.hidden) return;
      var a=document.activeElement; if(a&&(/^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName)||a.isContentEditable)) return;
      if(seen&&passOn()) return;                                              /* pass holders: once is enough */
      welShow(false, seen);
    })();
  }
  window._r4uPreviewSignIn=function(){ var o=$('r4seoGate'); if(o) o.remove(); try{ sessionStorage.removeItem(SEO.S); }catch(e){} seoShow('preview'); };
  window._r4uPreviewNudge=function(){ if(LN.el) lnHide('preview'); lnShow(); };
  function seoShow(from, feat){
    if($('r4seoGate')) return;
    try{ if(typeof window._r4uOneTapCancel==='function') window._r4uOneTapCancel(); }catch(e){}
    try{ sessionStorage.setItem(SEO.S,'1'); sessionStorage.setItem(LN.S,'1'); }catch(e){}   /* the later nudge isn't needed this visit */
    var up=/upload|import/.test(from);
    var g=document.createElement('div'); g.id='r4seoGate'; g.setAttribute('role','dialog'); g.setAttribute('aria-modal','true'); g.setAttribute('aria-labelledby','r4seoT');
    g.innerHTML='<div class="sg-card">'
      +'<span class="sg-ic" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M7 18a4.5 4.5 0 0 1-.6-8.96A6 6 0 0 1 18 9a4 4 0 0 1 .5 7.97"/><path d="m9 15 3 3 3-3M12 18v-7"/></svg></span>'
      +'<h2 id="r4seoT">'+(feat?feat.h:up?'Sign in to save your resume':'Sign in before you start')+'</h2>'
      +'<p>'+(feat?feat.p:up?'We’ll read your resume next. Sign in with Google so it’s saved to your account — edit it, download it or share it again from any device.'
               :'Your resume is saved to your account from the first line — pick up where you left off on any device.')+'</p>'
      +'<button type="button" class="sg-go"><svg viewBox="0 0 48 48" aria-hidden="true"><path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"/><path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z"/><path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"/></svg>Continue with Google</button>'
      +'<button type="button" class="sg-skip">'+(feat?'Not now':'Continue without signing in')+'</button>'
      +'<div class="sg-more"><div class="sg-free">What you get — free</div>'
      +'<ul><li>15 days of daily job alerts on WhatsApp</li><li>A free cover letter &amp; LinkedIn rewrite every month</li><li>A free mock interview every month</li></ul>'
      +'<p class="sg-pass">Need more later? <b>Job Hunt Pass</b> from '+passFrom()+' · 7 days. <button type="button" class="sg-see">See passes</button></p></div>'
      +'<div class="sg-f">Free · we never post anything</div></div>';
    document.body.appendChild(g); window.r4uGate='open'; scrollLock(true);
    /* touch-drags outside the card must not move the page underneath */
    g.addEventListener('touchmove',function(e){ var c=g.querySelector('.sg-card'); if(!(c&&c.contains(e.target)&&c.scrollHeight>c.clientHeight+1)) e.preventDefault(); },{passive:false});
    g.addEventListener('wheel',function(e){ var c=g.querySelector('.sg-card'); if(!(c&&c.contains(e.target)&&c.scrollHeight>c.clientHeight+1)) e.preventDefault(); },{passive:false});
    var closed=false;
    function close(why, fly){
      if(closed) return; closed=true; scrollLock(false); track('seo sign-in '+why);
      /* while the bird flies and the free benefits show, other pop-ups (the "How it works" video) wait */
      window.r4uGate=fly?'open':'done'; if(fly) setTimeout(function(){ if(!PK.el&&!$('r4bird')) window.r4uGate='done'; },4000);
      if(fly&&seoFly(g)) return;                       /* the card flies to the sign-in button */
      g.classList.remove('on'); setTimeout(function(){ if(g.parentNode) g.parentNode.removeChild(g); },250);
        if(fly){ var t=signBtn(); if(t) setTimeout(function(){ perkShow(t); },260); else window.r4uGate='done'; }   /* reduced motion: just show what's free */
    }
    g.querySelector('.sg-go').onclick=function(){ close('google'); try{ signInWithGoogle(); }catch(e){} };
    /* signed in meanwhile (the sign-in finished loading, or in another tab): the card goes away by itself */
    var sw=setInterval(function(){ if(closed){ clearInterval(sw); return; } if(lnSignedIn()){ clearInterval(sw); close('closed: signed in meanwhile'); } },500);
    /* from a feature: "Not now" just closes — it isn't a "no" to the page-load dialog */
    function skipped(){ if(feat){ try{ if(feat.no) feat.no(); }catch(e){} } else seoSaidNo(); }
    g.querySelector('.sg-skip').onclick=function(){ skipped(); close('skipped', !feat); };
    g.querySelector('.sg-see').onclick=function(){ close('see passes'); setTimeout(function(){ try{ if(typeof window._r4uChoosePass==='function') window._r4uChoosePass('7d'); openPayModal(null); if(typeof window._r4uChoosePass==='function') window._r4uChoosePass('7d'); }catch(e){} },260); };
    g.addEventListener('keydown',function(e){ if(e.key==='Escape'){ skipped(); close('skipped', !feat); } });
    requestAnimationFrame(function(){ g.classList.add('on'); try{ g.querySelector('.sg-go').focus(); }catch(e){} });
    track('seo sign-in shown ('+String(from).slice(0,60)+')');
  }
  /* Features that need an account (job alerts, cover letter) ask with the same dialog, headed for that feature */
  var FEAT={
    alerts:{h:'Sign in to get job alerts', p:'Fresh jobs for your role on WhatsApp every morning — the first 15 days are free with your Google account.'},
    cover:{h:'Sign in to write your cover letter', p:'One cover letter a month is free with your Google account — unlimited with a Job Hunt Pass.'},
    pdf:{h:'Sign in to get your PDF', p:'We’ll send your resume PDF to your Google email or your WhatsApp. It comes with the Job Hunt Pass.'}
  };
  window._r4uSignInFor=function(key, onNo){
    var f=FEAT[key];
    if(!f||$('r4seoGate')||lnSignedIn()){ try{ signInWithGoogle(); }catch(e){} return; }
    if(PK.el) try{ perkHide(true); }catch(e){}
    seoShow('feature: '+key, {h:f.h, p:f.p, no:onNo});
  };
  /* ── Prompt preview: open UAT with ?prompts=1 to see every way the Job Hunt Pass is introduced,
       in order, with the rule for each, without having to reach each state. Nothing is saved,
       tracked or bought from it. Not available on the live site. ── */
  function pjOn(){
    var h=location.hostname, test=h==='localhost'||h==='127.0.0.1'||/\.netlify\.app$/.test(h);
    try{ if(test&&/[?&]prompts=1/.test(location.search)) sessionStorage.setItem('r4u_prompts','1'); return test&&sessionStorage.getItem('r4u_prompts')==='1'; }catch(e){ return false; }
  }
  var PJ=[
    {h:'Signed out', rows:[
      {w:'Lands on the home page, or arrives from a guide page', k:'pop', show:'signin', r:'After the intro; from Google search, after their first tap or scroll. Closing it folds the card into a bird that flies to the sign-in button and the free benefits unfold there. A “no” rests every sign-in pop-up for 7 days; after two “no”s they stop for good.'},
      {w:'Signed out, any time', k:'card', st:'', r:'The sign-in button carries a FREE tag. On a computer, pointing at it shows the free benefits.', perk:1},
      {w:'About a minute into the builder', k:'pop', show:'nudge', r:'Only if the sign-in dialog didn’t show this visit. Same 7-day rest and two-“no” limit.'},
      {w:'Resume about 25% filled in', k:'card', st:'1', r:'In the page, never a pop-up. No price. ✕ hides it for 3 days.'}]},
    {h:'Signed in', rows:[
      {w:'First time signed in on this device', k:'pop', show:'welcome', r:'Once per account. Says what their account gives free, with both passes. “Continue” sends the bird to their account picture: a PASS tag lands there and their plan unfolds (with a pass: its end date and what it covers). The account menu always has a Job Hunt Pass line.'}]},
    {h:'Signed in, no pass', rows:[
      {w:'On Experience', k:'card', st:'1b', r:'Offers the 15 free days of job alerts — only if this account\u2019s alerts are off and its free days are unused (asked from the server). Shown until they tap it; ✕ hides it for 3 days.'},
      {w:'On Experience, free days used', k:'card', st:'1c', r:'The account\u2019s WhatsApp number has used its 15 free days: offers the Job Hunt Pass instead. Nothing shows if alerts are already on.'},
      {w:'On the Details steps, 50% or more done', k:'card', st:'2', pct:60, r:'One quiet line with the lowest price. ✕ hides it for 3 days.'},
      {w:'After Generate', k:'card', st:'3', until:0, r:'Above the download buttons, with both passes. ✕ hides it for this visit.'}]},
    {h:'When they need it', rows:[
      {w:'Taps Download PDF, “See passes”, or a pass link', k:'pop', show:'sheet', r:'Always, because they asked. Buying needs sign-in, and the sheet asks for it.'},
      {w:'Uses up a free tool (cover letter, LinkedIn rewrite, mock interview)', k:'note', r:'A pass card on that tool’s page. Each is free again after 30 days.'},
      {w:'Last 2 days of the free job alerts', k:'note', r:'The daily WhatsApp alert adds one line: when the free days end, and that a pass keeps them going.'}]},
    {h:'Has a pass', rows:[
      {w:'After Generate', k:'card', st:'3', until:Date.now()+5*864e5, r:'Nothing is sold while a pass is active. They see its end date and can connect WhatsApp.'}]}
  ];
  function pjInit(){
    if(window.__r4uPreview) return; window.__r4uPreview=true;
    try{ Object.defineProperty(window,'r4t',{get:function(){ return function(){}; },set:function(){},configurable:true}); }catch(e){}   /* no analytics from the preview */
    function noPay(){ var f=function(){ try{ showToast('Preview only: no payment is taken here.'); }catch(e){} }; f.__r4uSignGuard=true; window.startRazorpayPayment=f; }
    noPay(); setTimeout(noPay,2000); setTimeout(noPay,5000);
    var css=document.createElement('style'); css.textContent=
      '#r4pj{position:fixed;inset:0;z-index:100010;background:#f5f5f4;overflow-y:auto;-webkit-overflow-scrolling:touch;font-size:15px;color:#1c1917}'
      +'#r4pj .pj-in{max-width:560px;margin:0 auto;padding:18px 16px 60px}'
      +'#r4pj .pj-top{display:flex;justify-content:space-between;align-items:center;gap:10px;margin-bottom:4px}'
      +'#r4pj h1{font-size:1.15rem;margin:0}#r4pj .pj-sub{margin:0 0 18px;color:#57534e;font-size:.85rem;line-height:1.45}'
      +'#r4pj h2{margin:22px 0 8px;font-size:.72rem;letter-spacing:.09em;text-transform:uppercase;color:#78716c}'
      +'#r4pj .pj-row{background:#fff;border:1px solid #e7e5e4;border-radius:14px;padding:12px 14px;margin-bottom:10px}'
      +'#r4pj .pj-w{font-weight:700;font-size:.9rem;display:flex;align-items:center;gap:8px;flex-wrap:wrap}'
      +'#r4pj .pj-k{font-size:.66rem;font-weight:800;letter-spacing:.06em;text-transform:uppercase;padding:2px 7px;border-radius:99px;background:#f5f5f4;color:#57534e}'
      +'#r4pj .pj-k.pop{background:#fff1e6;color:#9a3412}#r4pj .pj-r{margin:4px 0 0;color:#57534e;font-size:.82rem;line-height:1.45}'
      +'#r4pj .pj-demo{margin-top:10px}#r4pj .pj-demo .r4pn{margin:0}'
      +'#r4pj button.pj-show{margin-top:10px;font:inherit;font-size:.85rem;font-weight:700;color:#fff;background:#c2410c;border:0;border-radius:10px;padding:8px 14px;cursor:pointer}'
      +'#r4pj .pj-x{font:inherit;font-size:.82rem;font-weight:700;background:#fff;border:1px solid #d6d3d1;border-radius:10px;padding:6px 10px;cursor:pointer}'
      +'#r4pjPill{position:fixed;left:12px;bottom:12px;z-index:100009;font:inherit;font-size:.8rem;font-weight:800;color:#fff;background:#1c1917;border:0;border-radius:99px;padding:9px 14px;box-shadow:0 6px 18px rgba(0,0,0,.25);cursor:pointer}';
    document.head.appendChild(css);
    var pill=document.createElement('button'); pill.type='button'; pill.id='r4pjPill'; pill.textContent='Prompt preview'; pill.onclick=open; document.body.appendChild(pill);
    function open(){
      var old=$('r4pj'); if(old) old.remove();
      ['r4seoGate','r4lnCard'].forEach(function(id){ var e=$(id); if(e) e.remove(); });
      try{ if(typeof closePayModal==='function') closePayModal(); }catch(e){}
      var o=document.createElement('div'); o.id='r4pj'; o.setAttribute('role','dialog'); o.setAttribute('aria-label','Prompt preview');
      o.innerHTML='<div class="pj-in"><div class="pj-top"><h1>How the Job Hunt Pass is introduced</h1><button type="button" class="pj-x">Close</button></div>'
        +'<p class="pj-sub">Every prompt, in the order a visitor meets them. Grey labels are in the page; orange ones open on top. Buttons here don’t do anything; use “Show it” to open a pop-up as a visitor sees it. Test only: nothing is saved or bought.</p></div>';
      var inn=o.firstChild;
      PJ.forEach(function(g){
        var h=document.createElement('h2'); h.textContent=g.h; inn.appendChild(h);
        g.rows.forEach(function(r){
          var row=document.createElement('div'); row.className='pj-row';
          row.innerHTML='<div class="pj-w"><span class="pj-k'+(r.k==='pop'?' pop':'')+'">'+(r.k==='pop'?'Pop-up':r.k==='card'?'In the page':'Elsewhere')+'</span>'+r.w+'</div><p class="pj-r">'+r.r+'</p>';
          if(r.perk){ r.show='perk'; r.k='card'; }
          if(r.k==='card'&&r.st&&typeof window._r4uPnMake==='function'){
            var d=document.createElement('div'); d.className='pj-demo';
            try{ d.appendChild(window._r4uPnMake(r.st, r.pct||0, 'until' in r?{until:r.until}:null)); }catch(e){}
            d.addEventListener('click',function(e){ e.stopPropagation(); e.preventDefault(); },true);
            row.appendChild(d);
          }
          if(r.show){
            var b=document.createElement('button'); b.type='button'; b.className='pj-show'; b.textContent='Show it';
            b.onclick=function(){ o.remove(); setTimeout(function(){
              if(r.show==='signin') window._r4uPreviewSignIn();
              else if(r.show==='nudge') window._r4uPreviewNudge();
              else if(r.show==='perk') window._r4uPerkShow();
              else if(r.show==='welcome') window._r4uPreviewWelcome();
              else { try{ if(typeof window._r4uChoosePass==='function') window._r4uChoosePass('7d'); openPayModal(null); }catch(e){} }
            },150); };
            row.appendChild(b);
          }
          inn.appendChild(row);
        });
      });
      o.querySelector('.pj-x').onclick=function(){ o.remove(); };
      document.body.appendChild(o);
    }
    setTimeout(open, 400);
  }
  /* ── Keep the generated resume when moving between steps ──
     The app copies the Basic-info form over the generated resume on every step change
     (_syncLastResumeData). That is right when the person changed something in the form, but it
     also threw away the AI-written text, Edit-details changes and "Make it stronger" additions
     whenever they merely visited another step. Now each section is only replaced from the form
     if the form's version of that section changed since the resume was made. ── */
  var SY={base:typeof WeakMap!=='undefined'?new WeakMap():null, KEYS:['summary','experience','education','skills','awards','customSections','keyAchievements','languages','certifications','projects']};
  /* the form alone (collectData); _collectCloudData mixes in the generated resume once it has been edited */
  function syForm(){ try{ var f=typeof collectData==='function'?collectData():window._collectCloudData(); return JSON.parse(JSON.stringify(f||{})); }catch(e){ return null; } }
  function syPick(F,k){ var v=F?F[k]:undefined;
    if(k==='experience') return JSON.stringify((v||[]).map(function(e){ return [e.title,e.co,e.start,e.end,(e.bullets||[]).join('\n'),e.rawDesc||'']; }));
    if(k==='education') return JSON.stringify((v||[]).map(function(e){ return [e.deg,e.sch,e.yr,e.gpa]; }));
    return JSON.stringify(v==null?null:v); }
  function syBaseNow(){ try{ var L=lastResumeData; if(L&&SY.base){ var F=syForm(); if(F) SY.base.set(L,F); } }catch(e){} }
  window.r4uFormBaseNow=syBaseNow;   /* call after writing new form content into the resume yourself */
  function syWrap(){
    var orig=window._syncLastResumeData; if(typeof orig!=='function'||orig.__r4keep||!SY.base) return !!(orig&&orig.__r4keep);
    var w=function(){
      var L=null; try{ L=lastResumeData; }catch(e){}
      if(!L) return orig.apply(this,arguments);
      var F=syForm(), B=SY.base.get(L), keep={};
      if(!B&&F){ B=F; SY.base.set(L,F); }                 /* first time we see this resume: the form it came from */
      SY.KEYS.forEach(function(k){ if(L[k]!==undefined&&F&&B&&syPick(F,k)===syPick(B,k)) keep[k]=JSON.parse(JSON.stringify(L[k])); });
      var r=orig.apply(this,arguments);
      try{ var L2=lastResumeData; if(L2){ var changed=false; Object.keys(keep).forEach(function(k){ if(JSON.stringify(L2[k])!==JSON.stringify(keep[k])){ L2[k]=keep[k]; changed=true; } });
        if(F) SY.base.set(L2,F);
        if(changed){ try{ var snap=typeof _snapResumeStyles==='function'?_snapResumeStyles():null; renderOutput(L2); if(typeof _applyResumeStyles==='function') _applyResumeStyles(snap); }catch(e){} } } }catch(e){}
      return r;
    };
    w.__r4keep=1; window._syncLastResumeData=w; return true;
  }
  if(!syWrap()){ var syn=0, syi=setInterval(function(){ if(syWrap()||++syn>40) clearInterval(syi); },300); }
  /* a newly generated resume: remember the form it was made from */
  var syLast=null; setInterval(function(){ try{ var L=lastResumeData; if(L&&L!==syLast){ syLast=L; if(SY.base&&!SY.base.get(L)) syBaseNow(); } }catch(e){} },700);

  function mpb(){ try{ var m=$('main'); if(!m) return; var v=getComputedStyle(m).paddingBottom; if(document.documentElement.style.getPropertyValue('--r4mpb')!==v) document.documentElement.style.setProperty('--r4mpb',v); }catch(e){} }
  mpb(); window.addEventListener('resize',function(){ clearTimeout(window.__r4mpbT); window.__r4mpbT=setTimeout(function(){ mpb(); navFit(); },150); }); setTimeout(mpb,1500); setInterval(mpb,2000);
  /* Back / Next always at the bottom of the screen: on a long section they stick there (CSS sticky);
     on a short one the empty space goes above them instead of below. Re-measured whenever the
     section's height changes. */
  var NAVSEL='#step1>.nav-buttons,#step2>.nav-buttons,#r4sDet .r4s-nav';
  function navFit(){
    try{
      var de=document.documentElement, n=curStep(); de.classList.toggle('r4-navpin',n>=1&&n<=8); mpb();
      var all=document.querySelectorAll(NAVSEL), nav=null;
      Array.prototype.forEach.call(all,function(e){ if(e.getClientRects().length&&getComputedStyle(e).display!=='none') nav=e; });
      Array.prototype.forEach.call(all,function(e){ if(e!==nav&&e.style.marginTop) e.style.marginTop=''; });
      if(!nav&&n===8){ var gn=$('r4gNav'); if(gn&&gn.getClientRects().length) nav=gn; }
      if(!nav) return;
      var hh=Math.ceil(nav.getBoundingClientRect().height)+'px'; if(de.style.getPropertyValue('--r4navh')!==hh) de.style.setProperty('--r4navh',hh);
      if(getComputedStyle(nav).position==='fixed'){ if(nav.style.marginTop) nav.style.marginTop=''; return; }
      if(nav.id==='r4gNav') return;
      var m=$('main'), desk=m&&getComputedStyle(m).overflowY==='auto';
      nav.style.marginTop=''; var base=parseFloat(getComputedStyle(nav).marginTop)||0, r=nav.getBoundingClientRect(), bottom, avail;
      if(desk){ var mr=m.getBoundingClientRect(); bottom=r.bottom-mr.top+m.scrollTop; avail=m.clientHeight; }
      else { bottom=r.bottom+(window.pageYOffset||0); avail=window.innerHeight; }
      var extra=Math.floor(avail-bottom);
      if(extra>1){ var mt=base+extra; nav.style.marginTop=mt+'px';
        /* margins can merge with the element above: correct by what is still left */
        var r2=nav.getBoundingClientRect(), b2=desk?r2.bottom-m.getBoundingClientRect().top+m.scrollTop:r2.bottom+(window.pageYOffset||0), left=Math.floor(avail-b2);
        if(left>0) nav.style.marginTop=(mt+left)+'px'; }
    }catch(e){}
  }
  window.r4uNavFit=navFit;
  var nfT=0; function navSoon(){ if(nfT) return; nfT=requestAnimationFrame(function(){ nfT=0; navFit(); }); }
  function navWatch(){
    if(typeof ResizeObserver==='undefined') return;
    var ro=new ResizeObserver(navSoon), m=$('main');
    ['step1','step2','r4sDet'].forEach(function(id){ var e=$(id); if(e&&!e.__r4nf){ e.__r4nf=1; ro.observe(e); } });
    if(m&&!m.__r4nf){ m.__r4nf=1; ro.observe(m); }
  }
  function init(){
    if(pjOn()) pjInit(); else { lnInit(); seoInit(); }
    if(!WEL.init){ WEL.init=1; welInit(); }   /* in the preview, pop-ups open only from its "Show it" buttons */
    pvModalInit(); var pvmi=setInterval(function(){ if(PVM.init) clearInterval(pvmi); else pvModalInit(); },1500);
    if(!build()) return false;
    /* on the live site the page's own scripts can finish loading after this file: keep trying until goToStep exists */
    if(!wrap()){ var wn=0, wi=setInterval(function(){ if(wrap()||++wn>300) clearInterval(wi); },50); }
    hits();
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

  /* ── Blanks the person must fill: [X], [X]%, [retention/engagement/revenue], [Company]…
       The AI writes these where it needs a real detail. They are outlined in the form, highlighted
       on the resume, and the person can't move on, generate or download until they are filled. ── */
  var PHR=/\[[^\[\]\n<>]{1,60}\]/g;
  function phIn(t){ var m=String(t||'').match(PHR)||[]; return m.filter(function(x){ return !/^\[\s*\d+\s*\]$/.test(x); }); }
  function phHtml(t){ return esc(String(t||'')).replace(/\[[^\[\]\n<>]{1,60}\]/g,function(x){ return /^\[\s*\d+\s*\]$/.test(x)?x:'<mark>'+x+'</mark>'; }); }
  /* resume page view (screen only): highlight the blanks */
  function phMark(root){
    if(!root) return; var w=document.createTreeWalker(root,NodeFilter.SHOW_TEXT,null,false), L=[], n;
    while((n=w.nextNode())){ if(n.nodeValue&&n.nodeValue.indexOf('[')>=0&&phIn(n.nodeValue).length&&!(n.parentNode&&n.parentNode.classList&&n.parentNode.classList.contains('r4phm'))) L.push(n); }
    L.forEach(function(t){ var f=document.createDocumentFragment(), s0=t.nodeValue, last=0; s0.replace(PHR,function(m,i){ if(/^\[\s*\d+\s*\]$/.test(m)) return m;
        if(i>last) f.appendChild(document.createTextNode(s0.slice(last,i))); var mk=document.createElement('mark'); mk.className='r4phm'; mk.textContent=m; f.appendChild(mk); last=i+m.length; return m; });
      if(last<s0.length) f.appendChild(document.createTextNode(s0.slice(last))); t.parentNode.replaceChild(f,t); });
  }
  var PH_STEP={1:'Basic info',2:'Experience',3:'Details',4:'Details',5:'Details',6:'Details',7:'Details'};
  function phVal(el){ return el.isContentEditable?(el.innerText||el.textContent||''):(el.value||''); }
  function phFields(scope){ return Array.prototype.filter.call(scope.querySelectorAll('input[type=text],input:not([type]),input[type=url],textarea,[contenteditable="true"]'),function(el){ return !(el.parentNode&&el.parentNode.closest&&el.parentNode.closest('[contenteditable="true"]')); }); }
  function phLabel(el){
    var g=el.closest('.form-group,.ef,label'), lb=g&&g.querySelector('.form-label,span');
    var t=String((lb&&lb.textContent)||el.getAttribute('aria-label')||el.placeholder||'').replace(/\s+/g,' ').trim().replace(/[*:]+$/,'');
    var card=el.closest('.entry-card'), job='';
    if(card){ var ti=card.querySelector('input[id^="exp-title"],input[id*="title"]'), co=card.querySelector('input[id^="exp-company"],input[id*="company"]'); job=[ti&&ti.value,co&&co.value].filter(Boolean).join(' at '); }
    return (job?job+' — ':'')+(t.length>48?t.slice(0,46)+'…':t||'This field');
  }
  /* blanks in the form steps from..to (inclusive) */
  function phForm(from,to){
    var out=[]; for(var n=from;n<=to;n++){ var st=$('step'+n); if(!st) continue;
      phFields(st).forEach(function(el){ var v=phVal(el), ph=phIn(v); if(!ph.length) return;
        var line=v.split(/\n/).filter(function(l){ return phIn(l).length; }).slice(0,2).join(' · ');
        out.push({step:n,el:el,ph:ph,where:PH_STEP[n]+' · '+phLabel(el),text:line.length>180?line.slice(0,178)+'…':line}); }); }
    return out;
  }
  /* blanks in the finished resume (what the PDF will print) */
  function phResume(){
    var pg=document.querySelector('#resumeOutput .resume-a4-page'); if(!pg) return [];
    var out=[], seen=[];
    var w=document.createTreeWalker(pg,NodeFilter.SHOW_TEXT,null,false), n;
    while((n=w.nextNode())){ if(!n.nodeValue||n.nodeValue.indexOf('[')<0||!phIn(n.nodeValue).length) continue;
      var blk=n.parentNode&&n.parentNode.closest?n.parentNode.closest('li,p,.r-bullet,.r-award,.r-ka-item,div'):null; if(!blk||seen.indexOf(blk)>=0) continue; seen.push(blk);
      var sc=blk.closest('.r-sec'), h=sc&&sc.querySelector('.r-sec-t'), sec=(h&&g8secOf(h.textContent))||(blk.closest('.r-sec')?'experience':'contact');
      var t=String(blk.innerText||blk.textContent||'').replace(/\s+/g,' ').trim();
      out.push({sec:sec,where:(h?h.textContent.replace(/\s+/g,' ').trim():'Header'),ph:phIn(t),text:t.length>180?t.slice(0,178)+'…':t}); }
    return out;
  }
  /* outline fields that hold a blank, with a note under them */
  function phTick(){
    try{
      var scopes=[]; for(var n=1;n<=7;n++){ var st=$('step'+n); if(st) scopes.push(st); } var ed=$('r4gEd'); if(ed) scopes.push(ed);
      scopes.forEach(function(sc){ phFields(sc).forEach(function(el){
        /* each field has its own note, right under it (a rich editor: under its whole box) */
        var bad=phIn(phVal(el)).length>0, hint=el.__phHint&&el.__phHint.isConnected?el.__phHint:null;
        if(el.classList.contains('r4ph-bad')!==bad) el.classList.toggle('r4ph-bad',bad);
        if(bad&&!hint){ var anc=el.isContentEditable?(el.parentNode&&el.parentNode.querySelector(':scope > .rt-toolbar, :scope > [class*="toolbar"]')?el.parentNode:el):el;
          if(anc===el&&el.parentNode&&el.parentNode.tagName==='LABEL') anc=el.parentNode.lastElementChild||el;
          hint=document.createElement('div'); hint.className='r4ph-hint'; hint.setAttribute('role','note'); anc.parentNode.insertBefore(hint,anc.nextSibling); el.__phHint=hint; }
        if(hint){ if(!bad){ hint.remove(); el.__phHint=null; } else { var t='Replace '+phIn(phVal(el)).slice(0,3).map(function(x){ return '<mark>'+esc(x)+'</mark>'; }).join(' ')+' with your real detail.'; if(hint.innerHTML!==t) hint.innerHTML=t; } }
      }); });
      phBar();
    }catch(e){}
  }
  /* Generate step: "N blanks to fill" above the tabs */
  function phBar(){
    /* above the Regenerate row: the Generate step keeps its own blocks in order after that row */
    var st=$('step8'), anc=st&&st.querySelector(':scope > .nav-buttons:not(#r4gNav)'); if(!st||!anc) return;
    var on=document.documentElement.classList.contains('r4g-ready'), L=on?phResume():[];
    var b=$('r4phBar');
    if(!L.length){ if(b) b.remove(); return; }
    if(!b){ b=document.createElement('button'); b.type='button'; b.id='r4phBar'; b.onclick=function(){ phDlg('resume',phResume()); track('blanks bar'); }; }
    if(b.parentNode!==st||b.nextElementSibling!==anc) st.insertBefore(b,anc);
    var cnt=L.reduce(function(a,x){ return a+x.ph.length; },0);
    var h='<span class="pi">!</span><span class="pt"><b>'+cnt+' blank'+(cnt===1?'':'s')+' to fill before you download</b><small>Your resume still has '+(cnt===1?'a placeholder like ':'placeholders like ')+'<mark>'+esc(L[0].ph[0])+'</mark> — tap to fix'+(cnt===1?' it':' them')+'</small></span><span class="pc">Fix now</span>';
    if(b.innerHTML!==h) b.innerHTML=h;
  }
  /* the list of blanks, each with a way straight to it */
  function phDlg(kind,L,why){
    var m=$('r4phDlg'); if(!m){ m=document.createElement('div'); m.id='r4phDlg'; document.body.appendChild(m);
      m.addEventListener('click',function(e){ if(e.target===m||(e.target.closest&&e.target.closest('[data-x]'))) m.classList.remove('on'); });
      /* while it is open the page behind stays still; only the list scrolls */
      try{ new MutationObserver(function(){ var on=m.classList.contains('on'); if(on&&!m.__lk){ m.__lk=1; scrollLock(true); } else if(!on&&m.__lk){ m.__lk=0; scrollLock(false); } }).observe(m,{attributes:true,attributeFilter:['class']}); }catch(e){}
      m.addEventListener('touchmove',function(e){ var ul=e.target.closest&&e.target.closest('#r4phDlg ul'); if(!ul||ul.scrollHeight<=ul.clientHeight+1) e.preventDefault(); },{passive:false});
      document.addEventListener('keydown',function(e){ if(e.key==='Escape'&&m.classList.contains('on')) m.classList.remove('on'); }); }
    var cnt=L.reduce(function(a,x){ return a+x.ph.length; },0);
    var title=cnt+' blank'+(cnt===1?'':'s')+' to fill first';
    var sub=why||(kind==='resume'?'These placeholders would print in your PDF. Replace each one with your real detail.':'Replace each placeholder with your real detail, then carry on.');
    m.innerHTML='<div class="pb" role="alertdialog" aria-modal="true" aria-labelledby="r4phT"><div class="ph"><span class="pi">!</span><div><h3 id="r4phT">'+title+'</h3><p>'+esc(sub)+'</p></div></div>'
      +'<ul>'+L.slice(0,40).map(function(x,i){ return '<li><div class="pw">'+esc(x.where)+'</div><div class="pq">'+phHtml(x.text)+'</div><button type="button" class="pf" data-i="'+i+'">Fix this</button></li>'; }).join('')+'</ul>'
      +(L.length>40?'<p class="pm">…and '+(L.length-40)+' more</p>':'')
      +'<div class="pa"><button type="button" class="btn-secondary" data-x>Not now</button><button type="button" class="btn-primary" data-i="0">Fix the first one</button></div></div>';
    Array.prototype.forEach.call(m.querySelectorAll('[data-i]'),function(bt){ bt.onclick=function(){ m.classList.remove('on'); phGo(kind,L[+bt.getAttribute('data-i')]); }; });
    m.classList.add('on'); var f=m.querySelector('.pa .btn-primary'); try{ f.focus(); }catch(e){}
    track('blanks shown '+kind+' '+cnt);
  }
  var phPass=0;
  function phGo(kind,x){
    if(!x) return;
    if(kind==='resume'){ try{ edOpen(x.sec); }catch(e){} setTimeout(function(){ var ed=$('r4gEd'); var f=ed&&Array.prototype.filter.call(ed.querySelectorAll('input,textarea'),function(i){ return phIn(i.value).length; })[0]; phFocus(f); },380); return; }
    phPass=Date.now(); try{ if(curStep()!==x.step) goToStep(x.step); }catch(e){}
    setTimeout(function(){ var e=phLive(x); if(e) e.__phX=x; phFocus(e); },260);
  }
  /* the field may have been redrawn when its step opened: find the live one */
  function phLive(x){
    var el=x.el; if(el&&el.isConnected&&el.offsetParent!==null) return el;
    try{ var L=phForm(x.step,x.step), m=L.filter(function(y){ return y.where===x.where&&y.text===x.text; })[0]||L.filter(function(y){ return y.where===x.where; })[0]||L[0]; if(m) return m.el; }catch(e){}
    return el;
  }
  function phFocus(el){
    if(!el) return; try{ el.scrollIntoView({block:'center',behavior:'smooth'}); }catch(e){}
    el.classList.remove('r4ph-flash'); void el.offsetWidth; el.classList.add('r4ph-flash');
    setTimeout(function(){ try{ if(!el.isConnected&&el.__phX) el=phLive(el.__phX); el.focus({preventScroll:true});
      if(el.isContentEditable){ var r=document.createRange(), sel=window.getSelection(), w=document.createTreeWalker(el,NodeFilter.SHOW_TEXT,null,false), n; while((n=w.nextNode())){ var i=n.nodeValue.search(PHR); if(i>=0){ var m=n.nodeValue.match(PHR)[0]; r.setStart(n,i); r.setEnd(n,i+m.length); sel.removeAllRanges(); sel.addRange(r); break; } } }
      else if(el.setSelectionRange){ var v=el.value, j=v.search(PHR); if(j>=0) el.setSelectionRange(j,j+v.match(PHR)[0].length); }
    }catch(e){} },420);
  }
  /* gates */
  var phNav=0;
  document.addEventListener('click',function(e){ var t=e.target; if(t&&t.closest&&t.closest('.nav-buttons,.r4s-nav,#r4jNav,.steps-list,#mobileHeader,.mhdr,[data-step],#r4sNext')) phNav=Date.now(); },true);
  function phWrapNav(){
    var g=window.goToStep; if(typeof g!=='function'||g.__ph) return !!g;
    var w=function(n){
      try{ var cur=curStep(), to=+n;
        if(Date.now()-phNav<1500&&Date.now()-phPass>1500&&cur>=1&&cur<=7&&to>cur){
          /* the step being left (Details = all of its sections), up to the step being opened */
          var lo=(cur>=3&&cur<=7)?3:cur, hi=to>=8?7:(cur>=3&&cur<=7?7:Math.min(7,to-1)), L=phForm(lo,Math.max(lo,hi));
          if(L.length){ phNav=0; phDlg('form',L,'Replace each placeholder with your real detail before you move on.'); return; } }
      }catch(e){}
      return g.apply(this,arguments); };
    w.__ph=1; for(var k in g){ try{ w[k]=g[k]; }catch(e){} } window.goToStep=w; return true;
  }
  function phWrapFn(name,kind){
    var f=window[name]; if(typeof f!=='function'||f.__ph) return;
    var w=function(){ var L=kind==='form'?phForm(1,7):phResume();
      if(kind==='resume'&&!document.querySelector('#resumeOutput .resume-a4-page')) return f.apply(this,arguments);
      if(L.length){ phDlg(kind,L,kind==='form'?'Fill these in first — the AI writes your resume from them.':null); return; }
      return f.apply(this,arguments); };
    w.__ph=1; window[name]=w;
  }
  function phInit(){
    if(!$('r4phCss')){ var c=document.createElement('style'); c.id='r4phCss'; c.textContent=''
      +'.r4ph-bad{border-color:#f59e0b!important;box-shadow:0 0 0 3px rgba(245,158,11,.22)!important;background-color:#fffbeb!important}'
      +'.r4ph-hint{display:block;margin:6px 0 0;font-size:.78rem;font-weight:600;color:#92400e;line-height:1.7;overflow-wrap:anywhere}'
      +'.r4ph-hint::before{content:"!";display:inline-grid;place-items:center;vertical-align:1px;margin-right:6px;width:16px;height:16px;border-radius:50%;background:#f59e0b;color:#fff;font-size:.68rem;font-weight:800}'
      +'.r4ph-hint mark{white-space:normal}'
      +'.r4ph-hint mark,#r4phDlg mark,#r4phBar mark{background:#fde68a;color:#78350f;border-radius:3px;padding:0 3px;font-weight:700}'
      +'@keyframes r4phF{0%,100%{box-shadow:0 0 0 3px rgba(245,158,11,.22)}40%{box-shadow:0 0 0 6px rgba(245,158,11,.55)}}.r4ph-flash{animation:r4phF .9s ease 2}'
      +'#r4phBar{display:flex;align-items:center;gap:12px;width:100%;margin:0 0 14px;padding:12px 14px;border:1.5px solid #fcd34d;border-radius:14px;background:#fffbeb;text-align:left;font:inherit;cursor:pointer;color:#78350f}'
      +'#r4phBar .pi,#r4phDlg .pi{flex:none;width:30px;height:30px;border-radius:50%;background:#f59e0b;color:#fff;font-weight:800;display:grid;place-items:center}'
      +'#r4phBar .pt{flex:1;min-width:0}#r4phBar b{display:block;font-size:.92rem}#r4phBar small{display:block;margin-top:2px;font-size:.78rem;color:#92400e}'
      +'#r4phBar .pc{flex:none;font-weight:800;font-size:.84rem;padding:8px 12px;border-radius:10px;background:#f59e0b;color:#fff}'
      +'#r4phBar:focus-visible{outline:2px solid #b45309;outline-offset:2px}'
      +'@media(max-width:768px){#r4phBar{margin:0 0 12px}#r4phBar .pc{display:none}}'
      +'#r4phDlg{position:fixed;inset:0;z-index:100050;background:rgba(28,25,23,.45);display:none;align-items:center;justify-content:center;padding:16px}'
      +'#r4phDlg.on{display:flex}'
      +'#r4phDlg .pb{width:min(520px,100%);max-height:calc(100vh - 32px);max-height:calc(100dvh - 32px);display:flex;flex-direction:column;overflow:hidden;background:#fff;border-radius:18px;padding:20px;box-shadow:0 24px 60px -20px rgba(0,0,0,.45)}'
      +'#r4phDlg .ph,#r4phDlg .pa,#r4phDlg .pm{flex:none}'
      +'#r4phDlg .ph{display:flex;gap:12px;align-items:flex-start}#r4phDlg h3{margin:2px 0 4px;font-size:1.08rem}#r4phDlg .ph p{margin:0;color:#57534e;font-size:.88rem;line-height:1.45}'
      +'#r4phDlg ul{list-style:none;margin:14px -4px 0;padding:0 4px 2px;display:flex;flex-direction:column;gap:10px;flex:1 1 auto;min-height:0;overflow-y:auto;overscroll-behavior:contain;-webkit-overflow-scrolling:touch;touch-action:pan-y}'
      +'#r4phDlg li{flex:none}'
      +'#r4phDlg li{border:1px solid #f1e6d4;border-radius:12px;padding:10px 12px;background:#fffdf8;display:grid;grid-template-columns:1fr auto;gap:4px 10px;align-items:center}'
      +'#r4phDlg .pw{grid-column:1;font-size:.74rem;font-weight:700;color:#a16207;text-transform:none}'
      +'#r4phDlg .pq{grid-column:1;font-size:.86rem;color:#292524;line-height:1.45;word-break:break-word}'
      +'#r4phDlg .pf{grid-column:2;grid-row:1 / span 2;font:inherit;font-size:.8rem;font-weight:700;color:#9a3412;background:#fff7ed;border:1.5px solid #fdba74;border-radius:10px;padding:7px 10px;cursor:pointer;white-space:nowrap}'
      +'#r4phDlg .pm{margin:8px 0 0;font-size:.8rem;color:#78716c}'
      +'#r4phDlg .pa{display:flex;gap:10px;justify-content:flex-end;margin-top:16px}#r4phDlg .pa button{flex:0 1 auto}'
      +'@media(max-width:480px){#r4phDlg{align-items:flex-end;padding:0}#r4phDlg .pb{border-radius:18px 18px 0 0;max-height:85vh;max-height:85dvh;padding:18px 16px calc(14px + env(safe-area-inset-bottom,0px))}#r4phDlg .pa button{flex:1}}';
      document.head.appendChild(c); }
    phWrapNav(); setTimeout(phWrapNav,800);
    ['generateResume'].forEach(function(f){ phWrapFn(f,'form'); });
    ['downloadPDF','downloadDoc','_r4uShareResumeQR'].forEach(function(f){ phWrapFn(f,'resume'); });
    setTimeout(function(){ phWrapFn('generateResume','form'); ['downloadPDF','downloadDoc','_r4uShareResumeQR'].forEach(function(f){ phWrapFn(f,'resume'); }); },1500);
    setInterval(phTick,700); document.addEventListener('input',function(){ clearTimeout(phTick.t); phTick.t=setTimeout(phTick,120); },true);
    window.r4uBlanks={form:phForm,resume:phResume,dialog:phDlg};
  }
  phInit();
  var tries=0;
  (function boot(){ if(init()) return; if(++tries<100) setTimeout(boot,150); })();
})();

/* ✕ on a job / education / other entry card removed it at once — one stray tap on a phone lost a whole
   job. It still removes at once (no extra question), but an "Undo" bar brings it back for 6 seconds. */
(function(){
  'use strict';
  if(window.__r4uEntryUndo) return; window.__r4uEntryUndo=1;
  var bar=null, tm=0, pending=null;
  function css(){ if(document.getElementById('r4uUndoCss')) return; var s=document.createElement('style'); s.id='r4uUndoCss';
    s.textContent='#r4uUndo{position:fixed;left:50%;bottom:calc(var(--r4navh,84px) + 14px + env(safe-area-inset-bottom,0px));transform:translate(-50%,20px);z-index:100050;display:flex;align-items:center;gap:14px;max-width:calc(100vw - 24px);padding:10px 10px 10px 16px;border-radius:14px;background:#1c1917;color:#fafaf9;font:600 .88rem/1.3 system-ui,-apple-system,"Segoe UI",sans-serif;box-shadow:0 14px 30px -12px rgba(0,0,0,.5);opacity:0;pointer-events:none;transition:opacity .18s,transform .18s}'
      +'#r4uUndo.on{opacity:1;transform:translate(-50%,0);pointer-events:auto}#r4uUndo span{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}'
      +'#r4uUndo button{flex:none;border:0;border-radius:10px;padding:8px 14px;background:#f97316;color:#fff;font:800 .86rem system-ui,sans-serif;cursor:pointer}'
      +'@media(prefers-reduced-motion:reduce){#r4uUndo{transition:none}}';
    document.head.appendChild(s); }
  function hide(){ if(bar) bar.classList.remove('on'); pending=null; }
  function show(msg,undo){
    css(); if(!bar){ bar=document.createElement('div'); bar.id='r4uUndo'; bar.setAttribute('role','status'); bar.innerHTML='<span></span><button type="button">Undo</button>'; document.body.appendChild(bar);
      bar.querySelector('button').onclick=function(){ var u=pending; hide(); if(u) u(); }; }
    bar.querySelector('span').textContent=msg; pending=undo; bar.classList.add('on'); clearTimeout(tm); tm=setTimeout(hide,6000);
  }
  function regen(){ try{ if(typeof markNeedsRegen==='function') markNeedsRegen(); }catch(e){} }
  document.addEventListener('click',function(e){
    var b=e.target&&e.target.closest&&e.target.closest('.entry-remove'); if(!b) return;
    if((b.getAttribute('onclick')||'').indexOf(".closest('.entry-card').remove()")<0) return;
    var card=b.closest('.entry-card'); if(!card||!card.parentNode) return;
    e.stopPropagation(); e.preventDefault();
    var par=card.parentNode, nx=card.nextSibling, inp=card.querySelector('input[type=text],input:not([type])'), name=inp&&inp.value?String(inp.value).trim():'';
    card.remove(); regen();
    show('Removed'+(name?' “'+(name.length>32?name.slice(0,31)+'…':name)+'”':''),function(){ try{ par.insertBefore(card,nx&&nx.parentNode===par?nx:null); }catch(er){ par.appendChild(card); } regen();
      if(par.id==='experienceEntries'&&window.r4uJobShow) setTimeout(function(){ window.r4uJobShow(card); },60);
      try{ card.scrollIntoView({block:'center',behavior:'smooth'}); }catch(er){} });
  },true);
})();
