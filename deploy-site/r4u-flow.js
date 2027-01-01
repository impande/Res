/* r4u-flow.js — "a finished resume first, then make it better", in 3 steps.
   1. Pick the job (and your name)                 — or upload an old resume
   2. Tell me about your work, in your own words   — typed or spoken
   3. The AI writes the whole resume (real designs, swipe to compare), then asks
      for what is still missing ONE question at a time — chosen for the job
      (a teacher is asked about CTET and classes, a developer about GitHub…).
      Every answer lands on the resume at once and the score goes up.
   Everything is written into the normal form, so "Edit everything" opens the
   full editor with it all filled in. Finishing goes to the Generate step. */
(function(){
  'use strict';
  if(window.__r4uFlow) return; window.__r4uFlow=1;
  function $(id){ return document.getElementById(id); }
  function esc(s){ return String(s==null?'':s).replace(/[&<>"']/g,function(c){ return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]; }); }
  function lg(k){ try{ return localStorage.getItem(k); }catch(e){ return null; } }
  function ls(k,v){ try{ localStorage.setItem(k,v); }catch(e){} }
  function track(l){ try{ if(window.r4t) window.r4t('c','Flow: '+l); }catch(e){} }
  function stepEvent(n){ try{ if(window.r4t) window.r4t('step','Step '+n); }catch(e){} }
  var wide=function(){ return window.matchMedia&&window.matchMedia('(min-width:900px)').matches; };
  var reduced=function(){ return window.matchMedia&&window.matchMedia('(prefers-reduced-motion: reduce)').matches; };
  var YEAR=new Date().getFullYear();
  var SR=window.SpeechRecognition||window.webkitSpeechRecognition||null;
  var POPULAR=['Teacher','Software Engineer','Sales Executive','Accountant','Staff Nurse','HR Executive','Data Analyst','Civil Engineer','Customer Support','Fresher'];

  /* ── data: the normal form is the source of truth ── */
  function read(){
    var d={}; try{ if(typeof window._collectCloudData==='function') d=window._collectCloudData()||{}; }catch(e){}
    return { firstName:d.firstName||'', lastName:d.lastName||'', jobTitle:d.jobTitle||'', email:d.email||'', phone:d.phone||'', location:d.location||'',
      linkedin:d.linkedin||'', github:d.github||'', summary:d.summary||'',
      experience:(d.experience||[]).filter(function(e){ return e&&(e.title||e.co); }).map(function(e){ return {title:e.title||'',co:e.co||'',start:e.start||'',end:e.end||'',bullets:(e.bullets&&e.bullets.length)?e.bullets.slice():(e.desc?String(e.desc).split(/•/).map(function(x){ return x.trim(); }).filter(Boolean):[])}; }),
      education:(d.education||[]).filter(function(e){ return e&&(e.deg||e.sch||e.degree); }).map(function(e){ return {degree:e.deg||e.degree||'',school:e.sch||e.school||'',year:e.yr||e.year||'',gpa:e.gpa||''}; }),
      skills:(d.skills||[]).slice(), awards:(d.awards||[]).slice(), customSections:(d.customSections||[]).slice() };
  }
  var D=read(), D0=null, touched={}, finishAfter=false;
  function touch(){ for(var i=0;i<arguments.length;i++) touched[arguments[i]]=1; }
  function write(){
    try{
      if(typeof populateFormFromParsed!=='function') return;
      /* loading the form clears the generated resume (lastResumeData); keep it, and add the answers to it */
      var keepL=null; try{ keepL=lastResumeData; }catch(e){}
      var F=read(); for(var k in touched) F[k]=D[k];
      populateFormFromParsed({firstName:F.firstName,lastName:F.lastName,jobTitle:F.jobTitle,email:F.email,phone:F.phone,location:F.location,linkedin:F.linkedin,github:F.github,summary:F.summary,
        experience:F.experience.map(function(e){ return {title:e.title,co:e.co,start:e.start,end:e.end,bullets:e.bullets&&e.bullets.length?e.bullets:undefined}; }),
        education:F.education, skills:F.skills, awards:F.awards, customSections:F.customSections});
      try{ var jt=$('jobTitle'); if(jt) jt.dispatchEvent(new Event('input',{bubbles:true})); }catch(e){}
      if(keepL){ try{ if(!lastResumeData) lastResumeData=keepL; }catch(e){} mergeOutput(true); }
      else { try{ if(typeof markNeedsRegen==='function') markNeedsRegen(); }catch(e){} }
    }catch(e){ console.warn('[flow] write failed',e); }
  }
  function years(){
    if(!D.experience.length) return 0;
    var y=window.R4U_ROLE?window.R4U_ROLE.yearsOf(D.experience):null; return y==null?null:y;
  }
  function prof(){ return window.R4U_ROLE?window.R4U_ROLE.profile(D.jobTitle||'',years()):null; }
  function bp(){ var p=prof(); return p&&p.bp?p.bp:(window.R4U_ROLE?window.R4U_ROLE.blueprint('general',null,''):null); }
  function first(){ return (D.firstName||'').split(' ')[0]; }
  function fresher(){ return !D.experience.length||years()===0; }
  function secHtml(lines){ return lines.map(function(l){ return '<div>• '+esc(l)+'</div>'; }).join(''); }
  function plain(h){ return String(h||'').replace(/<br\s*\/?>/gi,' ').replace(/<[^>]+>/g,'').replace(/\s+/g,' ').replace(/\s+([?:!.,])/g,'$1').trim(); }

  /* ── score: how complete and convincing the resume is ── */
  function score(){
    var s=0, bl=[], num=/\d/;
    D.experience.forEach(function(e){ bl=bl.concat(e.bullets||[]); });
    if(D.firstName) s+=4; if(D.jobTitle) s+=4; if(D.email) s+=8; if(D.phone) s+=5; if(D.location) s+=3;
    if(D.summary) s+=8;
    if(D.experience.length||D.customSections.length) s+=12;
    if(bl.length>=3) s+=6;
    var numeric=bl.filter(function(b){ return num.test(b)&&!/\[X\]/.test(b); }).length; s+=Math.min(10,numeric*4);
    var x=bl.filter(function(b){ return /\[X\]/.test(b); }).length; if(!x&&bl.length) s+=6;
    if(D.education.length&&D.education[0].degree) s+=10;
    s+=Math.min(8,Math.round(D.skills.length*1.4));
    var b=bp(), rec=b?b.sections.filter(function(x){ return x.rec; }):[], opt=b?b.sections.filter(function(x){ return !x.rec; }):[];
    if(rec.length){ var have=rec.filter(hasSec).length; s+=Math.round(12*have/rec.length); } else s+=12;
    s+=Math.min(9,3*opt.filter(hasSec).length);   /* optional sections the job values (languages, certifications…) count too */
    if(D.linkedin||D.github) s+=4;
    return Math.max(5,Math.min(100,s));
  }
  function hasSec(x){
    if(x.kind==='link') return !!D[x.field];
    if(x.kind==='skills'){ var h={}; D.skills.forEach(function(s){ h[s.toLowerCase()]=1; }); return x.q[0].chips.some(function(c){ return h[c.toLowerCase()]; }); }
    var t=x.title.toLowerCase(); return D.customSections.some(function(c){ return String(c.title||'').toLowerCase()===t; });
  }

  /* ── real designs, true A4 scaled to the box ── */
  function curTpl(){ try{ return (typeof currentTemplate!=='undefined'&&currentTemplate)||'atlas'; }catch(e){ return 'atlas'; } }
  var design=null;
  function pdata(){
    return { firstName:D.firstName||'Your', lastName:D.firstName?D.lastName:'Name', jobTitle:D.jobTitle||'',
      email:D.email, phone:D.phone, location:D.location, linkedin:D.linkedin, github:D.github, summary:D.summary,
      experience:D.experience.map(function(e){ return {title:e.title,co:e.co,start:e.start,end:e.end,bullets:(e.bullets||[]).slice()}; }),
      education:D.education.filter(function(e){ return e.degree; }), skills:D.skills.slice(), awards:D.awards.slice(), customSections:D.customSections.slice() };
  }
  function html(tpl){
    var h=''; try{ var keep=curTpl(); try{ currentTemplate=tpl; }catch(e){} h=String(renderResumeHTML(pdata())); try{ currentTemplate=keep; }catch(e){} }
    catch(e){ h='<div style="padding:40px;font:16px system-ui;color:#78716c">Preview unavailable — your details are saved.</div>'; }
    return h;
  }
  function paper(box,tpl,o){
    o=o||{};
    var w=Math.max(120,box.clientWidth||320), z=w/794;
    box.innerHTML='<div class="r4f-a4" style="zoom:'+z+'"><div class="resume-a4-page">'+html(tpl)+'</div>'+(o.wm===false||(typeof window._r4uPassUntil==='function'&&window._r4uPassUntil()>0)?'':'<div class="r4f-wm"></div>')+'</div>';
    if(o.crop!==false) crop(box,z,o.min);
  }
  /* cut the A4 sheet just below the last line, so short resumes don't show a big empty page */
  function crop(box,z,minFrac){
    var pg=box.querySelector('.resume-a4-page'); if(!pg) return;
    var top=pg.getBoundingClientRect().top, max=0, all=pg.querySelectorAll('*');
    for(var i=0;i<all.length;i++){ var el=all[i]; if(el.children.length&&el.tagName!=='svg') continue;
      if(!(el.textContent||'').trim()&&el.tagName!=='IMG'&&el.tagName!=='svg') continue;
      var r=el.getBoundingClientRect(); if(r.height&&r.bottom-top>max) max=r.bottom-top; }
    if(!max) return;
    var h=Math.max(1123*z*(minFrac==null?0.5:minFrac),max+44*z);
    box.style.height=Math.min(1123*z,h)+'px';
  }
  function findText(root,needle){
    if(!needle) return null; var w=document.createTreeWalker(root,NodeFilter.SHOW_TEXT,null), n, best=null;
    while((n=w.nextNode())){ if(n.nodeValue&&n.nodeValue.indexOf(needle)>=0){ best=n.parentElement; break; } }
    return best;
  }
  function designs(){ var p=prof(), list=(p?p.templates:['atlas','pulse','summit']).slice(0,3); if(design&&list.indexOf(design)<0) list[0]=design; return list; }
  function label(id){ var m=(typeof TPL_META!=='undefined'&&TPL_META[id])||{}; return m.label||id; }

  /* ── UI shell ── */
  var root=null, scr={}, cur='';
  function css(){
    if($('r4fCss')) return;
    var wm=encodeURIComponent("<svg xmlns='http://www.w3.org/2000/svg' width='300' height='150'><g transform='rotate(-24 150 75)' font-family='Arial' fill='#6f6f6f' fill-opacity='0.13'><text x='14' y='70' font-size='16' font-weight='700'>resume4u.help</text><text x='14' y='90' font-size='11'>preview — do not share</text></g></svg>");
    var s=document.createElement('style'); s.id='r4fCss'; s.textContent=''
    +'#r4f{position:fixed;inset:0;z-index:99990;display:none;background:#f6f3ee;color:#1c1917;font-family:"Plus Jakarta Sans",-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;-webkit-font-smoothing:antialiased}'
    +'#r4f.on{display:flex;flex-direction:column}'
    +'#r4f *{box-sizing:border-box;min-width:0}#r4f [hidden]{display:none!important}'
    +'#r4f button{font:inherit;color:inherit;cursor:pointer}'
    +'html.r4f-open #_buildStamp{display:none!important}'
    /* top bar */
    +'#r4f .f-top{display:flex;align-items:center;gap:12px;padding:10px max(14px,env(safe-area-inset-left)) 10px;padding-top:max(10px,env(safe-area-inset-top));background:#fff;border-bottom:1px solid #ece6dc;flex:0 0 auto}'
    +'#r4f .f-logo{width:32px;height:32px;border-radius:9px;background:linear-gradient(135deg,#f59e0b,#ea580c);color:#fff;font-weight:800;font-size:12px;display:grid;place-items:center;flex:0 0 32px}'
    +'#r4f .f-prog{flex:1;display:flex;flex-direction:column;gap:5px;max-width:440px}'
    +'#r4f .f-prog b{font-size:12px;font-weight:800;color:#6f6a64;letter-spacing:.01em}'
    +'#r4f .f-steps{display:flex;gap:5px}#r4f .f-steps i{flex:1;height:5px;border-radius:9px;background:#ece6dc}'
    +'#r4f .f-steps i.on{background:linear-gradient(90deg,#f59e0b,#ea580c)}'
    +'#r4f .f-edit{border:1px solid #e3dccf;background:#fff;border-radius:99px;padding:8px 14px;font-size:13px;font-weight:700;white-space:nowrap;margin-left:auto}'
    +'#r4f .f-x{flex:none;width:38px;height:38px;margin-left:8px;border-radius:50%;border:1px solid #e3dccf;background:#fff;color:#57534e;font-size:15px;font-weight:700;cursor:pointer;display:grid;place-items:center}#r4f .f-x:hover{background:#f5f1eb;color:#1c1917}'
    +'#r4f.f-strong .f-steps{display:none}'
    +'#r4f .f-body{flex:1;min-height:0;overflow-y:auto;-webkit-overflow-scrolling:touch}'
    +'#r4f.pol .f-body{overflow:hidden}'
    +'#r4f .f-scr{max-width:560px;margin:0 auto;padding:18px max(18px,env(safe-area-inset-left)) 24px;min-height:100%;display:flex;flex-direction:column}'
    +'#r4f .f-scr.wide{max-width:1180px}'
    +'#r4f h2{font-size:clamp(25px,6vw,34px);line-height:1.08;letter-spacing:-.02em;margin:4px 0 8px;font-weight:800;text-wrap:balance}'
    +'#r4f .f-sub{color:#6f6a64;margin:0 0 16px;font-size:15px;line-height:1.5}'
    +'#r4f label{display:block;font-size:13px;font-weight:700;color:#6f6a64;margin:12px 0 6px}'
    +'#r4f input,#r4f textarea{width:100%;font:inherit;font-size:16px;color:#1c1917;background:#fff;border:1.5px solid #e3dccf;border-radius:14px;padding:12px 14px;outline:none;min-height:0;box-shadow:none}'
    +'#r4f input:focus,#r4f textarea:focus{border-color:#f59e0b;box-shadow:0 0 0 4px rgba(245,158,11,.2)}'
    +'#r4f .f-chips{display:flex;flex-wrap:wrap;gap:8px;margin-top:10px}'
    +'#r4f .f-chip{border:1.5px solid #e3dccf;background:#fff;border-radius:99px;padding:9px 14px;font-size:14px;font-weight:600;line-height:1.2;transition:background .15s,border-color .15s}'
    +'#r4f .f-chip:hover{border-color:#f5b971}'
    +'#r4f .f-chip.on{border-color:#ea580c;background:#fff6e8;color:#9a3412}'
    +'#r4f .f-chip.pick.on::before{content:"✓ ";color:#ea580c}'
    +'#r4f .f-chip.more{border-style:dashed;color:#6f6a64}'
    +'#r4f .f-badge{margin-top:14px;padding:12px 14px;border-radius:14px;background:#fff6e8;font-size:14px;line-height:1.45;display:flex;gap:10px}'
    +'#r4f .f-badge b{display:block}'
    +'#r4f .f-grow{flex:1;min-height:12px}'
    +'#r4f .f-cta{width:100%;border:0;border-radius:16px;padding:15px;font-size:17px;font-weight:800;color:#3b1700;background:linear-gradient(135deg,#fbbf24,#f59e0b 55%,#ea580c);box-shadow:0 10px 24px -12px #ea580c;margin-top:14px}'
    +'#r4f .f-cta:disabled{opacity:.45;box-shadow:none;cursor:default}'
    +'#r4f .f-ghost{width:100%;border:0;background:transparent;color:#6f6a64;font-weight:700;padding:11px;font-size:14px}'
    +'#r4f .f-up{border:1.5px dashed #e3dccf;border-radius:14px;padding:12px 14px;display:flex;gap:12px;align-items:center;background:#fff;width:100%;text-align:left;margin-top:14px;font-size:14px;line-height:1.4}'
    +'#r4f .f-up i{font-style:normal;font-size:22px}'
    +'#r4f .f-say{position:relative}'
    +'#r4f .f-say textarea{min-height:170px;resize:vertical;padding-bottom:58px;line-height:1.5}'
    +'#r4f .f-mic{position:absolute;right:10px;bottom:10px;width:46px;height:46px;border-radius:50%;border:0;background:linear-gradient(135deg,#f59e0b,#ea580c);color:#fff;font-size:19px}'
    +'#r4f .f-mic.on{animation:r4fPulse 1s infinite}'
    +'@keyframes r4fPulse{50%{box-shadow:0 0 0 12px rgba(234,88,12,.2)}}'
    +'#r4f .f-ideas{font-size:13px;color:#6f6a64;margin:14px 0 2px;font-weight:700}'
    +'#r4f .f-idea{display:block;width:100%;text-align:left;border:1px solid #ece6dc;background:#fff;border-radius:12px;padding:9px 12px;font-size:14px;margin-top:6px;line-height:1.4}'
    +'#r4f .f-idea::before{content:"+ ";color:#ea580c;font-weight:800}'
    +'#r4f .f-err{color:#b91c1c;font-size:14px;margin-top:8px;min-height:1px}'
    /* paper */
    +'#r4f .f-paper{position:relative;border-radius:10px;overflow:hidden;background:#fff;box-shadow:0 18px 40px -22px rgba(60,30,0,.45),0 0 0 1px rgba(0,0,0,.05)}'
    +'#r4f .r4f-a4{position:relative;width:794px;transform-origin:top left}'
    +'#r4f .r4f-a4 .resume-a4-page{width:794px!important;max-width:none!important;min-height:1123px;padding:10mm 16mm;margin:0;background:#fff;pointer-events:none;user-select:none;-webkit-user-select:none;box-shadow:none!important;border-radius:0}'
    +'#r4f .r4f-wm{position:absolute;inset:0;pointer-events:none;background-image:url("data:image/svg+xml,'+wm+'");background-repeat:repeat}'
    +'#r4f .r4f-new{animation:r4fGlow 2.4s ease-out;border-radius:4px}'
    +'@keyframes r4fGlow{0%{background:#fde68a;box-shadow:0 0 0 5px #fde68a}100%{background:transparent;box-shadow:0 0 0 5px transparent}}'
    +'#r4f .r4f-cur{background:#ffe4cc;box-shadow:0 0 0 5px #ffe4cc;border-radius:3px}'
    /* 3a writing */
    +'#r4f .f-write{display:grid;gap:16px;align-items:start}'
    +'#r4f .f-skel{background:#fff;border-radius:12px;padding:26px 24px;box-shadow:0 18px 40px -22px rgba(60,30,0,.45);height:min(46vh,430px);overflow:hidden;position:relative}'
    +'#r4f .f-skel .n{font-size:22px;font-weight:800;letter-spacing:-.01em}'
    +'#r4f .f-skel .j{font-size:13px;font-weight:700;color:#b45309;margin:2px 0 14px}'
    +'#r4f .f-skel i{display:block;height:9px;border-radius:6px;margin:9px 0;background:linear-gradient(90deg,#efe8dd 25%,#faf6f0 50%,#efe8dd 75%);background-size:200% 100%;transform-origin:left;animation:r4fGrow .5s var(--d) both,r4fShim 1.3s linear infinite}'
    +'#r4f .f-skel i.g{margin-top:18px;width:30%;height:11px;background:#f5d9b3;animation:r4fGrow .5s var(--d) both}'
    +'@keyframes r4fGrow{from{transform:scaleX(0)}to{transform:scaleX(1)}}@keyframes r4fShim{to{background-position:-200% 0}}'
    +'#r4f .f-skel::after{content:"";position:absolute;left:0;right:0;bottom:0;height:60px;background:linear-gradient(rgba(255,255,255,0),#fff)}'
    +'#r4f .f-wcard{background:#fff;border-radius:16px;padding:16px 18px;box-shadow:0 1px 0 #ece6dc}'
    +'#r4f .f-wcard small{display:block;color:#6f6a64;font-size:13px;margin-top:10px}'
    +'#r4f .f-reveal{position:absolute;left:0;right:0;bottom:0;background:#fff;transition:height 2.4s cubic-bezier(.4,0,.2,1)}'
    +'#r4f .f-reveal::before{content:"";position:absolute;left:0;right:0;top:-2px;height:3px;background:linear-gradient(90deg,transparent,#f59e0b,#ea580c,transparent);box-shadow:0 0 14px #f59e0b}'
    +'#r4f .f-list{list-style:none;padding:0;margin:0;display:grid;gap:11px;font-size:15px}'
    +'#r4f .f-list li{display:flex;gap:10px;align-items:center;color:#a8a29a;transition:color .3s}'
    +'#r4f .f-list li i{width:22px;height:22px;border-radius:50%;border:2px solid #e3dccf;flex:0 0 22px;display:grid;place-items:center;font-style:normal;font-size:12px;color:#fff}'
    +'#r4f .f-list li.ok{color:#1c1917}#r4f .f-list li.ok i{background:#15803d;border-color:#15803d}'
    +'#r4f .f-list li.go{color:#1c1917;font-weight:700}#r4f .f-list li.go i{border-color:#f59e0b;border-top-color:transparent;animation:r4fSpin .7s linear infinite}'
    +'@keyframes r4fSpin{to{transform:rotate(360deg)}}'
    /* 3b designs */
    +'#r4f .f-rev{display:grid;gap:4px;grid-template-areas:"head" "stage" "act"}'
    +'#r4f .f-rhead{grid-area:head}#r4f .f-stage{grid-area:stage}#r4f .f-act{grid-area:act}'
    +'#r4f .f-des{display:flex;gap:14px;overflow-x:auto;scroll-snap-type:x mandatory;margin:0 -18px;padding:4px 18px 6px;scrollbar-width:none;align-items:flex-start}'
    +'#r4f .f-des::-webkit-scrollbar{display:none}'
    +'#r4f .f-slide{flex:0 0 84%;scroll-snap-align:center}'
    +'#r4f .f-dname{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin:10px 2px 0;font-size:15px;font-weight:800}'
    +'#r4f .f-best{font-size:12px;font-weight:800;color:#9a3412;background:#ffedd5;border-radius:99px;padding:3px 9px}'
    +'#r4f .f-dots{display:flex;gap:6px;justify-content:center;margin:8px 0 0}'
    +'#r4f .f-dots i{width:7px;height:7px;border-radius:9px;background:#e3dccf;transition:width .2s}#r4f .f-dots i.on{width:20px;background:#ea580c}'
    +'#r4f .f-act{position:sticky;bottom:0;z-index:2;padding:16px 0 max(10px,env(safe-area-inset-bottom));background:linear-gradient(rgba(246,243,238,0),#f6f3ee 24%)}'
    +'#r4f .f-thumbs{display:none}'
    +'#r4f .f-score{display:flex;align-items:center;gap:12px;padding:10px 12px;border-radius:16px;background:#e8f7ee}'
    +'#r4f .f-ring{position:relative;width:54px;height:54px;flex:0 0 54px}'
    +'#r4f .f-ring svg{width:100%;height:100%;transform:rotate(-90deg)}#r4f .f-ring circle{fill:none;stroke-width:6}'
    +'#r4f .f-ring .tr{stroke:#cdebd8}#r4f .f-ring .vl{stroke:#15803d;stroke-linecap:round;transition:stroke-dashoffset .8s}'
    +'#r4f .f-ring b{position:absolute;inset:0;display:grid;place-items:center;font-size:18px;font-weight:800}'
    +'#r4f .f-ring.s{width:40px;height:40px;flex:0 0 40px}#r4f .f-ring.s circle{stroke-width:5}#r4f .f-ring.s b{font-size:13px}'
    +'#r4f .f-score p{margin:0;font-size:13.5px;line-height:1.4;color:#14532d}#r4f .f-score p b{display:block;font-size:15px;color:#14532d}'
    +'#r4f .f-act .f-cta{margin-top:10px}#r4f .f-act .f-ghost{padding:8px}'
    /* 3c one by one */
    +'#r4f .f-scr[data-s=polish]{max-width:none;padding:0;height:100%}'
    +'#r4f .f-pol{display:flex;flex-direction:column;height:100%}'
    +'#r4f .f-pleft{flex:1;min-height:0;display:flex;flex-direction:column;padding:8px 12px 0}'
    +'#r4f .f-pbar{display:flex;align-items:center;gap:10px;padding:2px 2px 8px;position:relative}'
    +'#r4f .f-ptx{flex:1;display:flex;flex-direction:column;line-height:1.25}'
    +'#r4f .f-ptx b{font-size:14px}#r4f .f-ptx span{font-size:12.5px;color:#6f6a64}'
    +'#r4f .f-done{border:0;border-radius:99px;padding:9px 16px;font-weight:800;font-size:14px;background:#1c1917;color:#fff}'
    +'#r4f .f-gain{display:inline-block;vertical-align:1px;margin-left:6px;background:#15803d;color:#fff;font-weight:800;border-radius:99px;padding:2px 8px;font-size:11.5px;opacity:0;transform:translateY(4px);transition:.3s;pointer-events:none}'
    +'#r4f .f-gain.on{opacity:1;transform:none}'
    +'#r4f .f-pwin{flex:1;min-height:0;overflow-y:auto;border-radius:12px 12px 0 0;-webkit-overflow-scrolling:touch;padding:2px 2px 16px}'
    +'#r4f .f-card{flex:0 0 auto;max-height:62%;overflow-y:auto;background:#fff;border-radius:22px 22px 0 0;box-shadow:0 -12px 30px -14px rgba(0,0,0,.28);padding:14px 18px max(16px,env(safe-area-inset-bottom));display:none;position:relative;z-index:2}'
    +'#r4f .f-card.on{display:block}'
    +'#r4f #r4fCardIn.sw{animation:r4fSwap .32s ease-out}@keyframes r4fSwap{from{opacity:0;transform:translateY(10px)}to{opacity:1;transform:none}}'
    +'#r4f .f-row{display:flex;justify-content:space-between;align-items:center;gap:8px}'
    +'#r4f .f-k{font-size:12px;font-weight:800;color:#ea580c}'
    +'#r4f .f-skip{border:0;background:transparent;color:#6f6a64;font-weight:700;font-size:14px;padding:4px 2px}'
    +'#r4f .f-cdots{display:flex;gap:3px;margin:6px 0 8px}#r4f .f-cdots i{flex:1;height:4px;border-radius:9px;background:#ece6dc}'
    +'#r4f .f-cdots i.d{background:#15803d}#r4f .f-cdots i.s{background:#cfc8bd}#r4f .f-cdots i.n{background:#ea580c}'
    +'#r4f .f-card h5{font-size:19px;line-height:1.25;margin:0 0 3px;font-weight:800;letter-spacing:-.01em}'
    +'#r4f .f-card p{margin:0 0 4px;color:#6f6a64;font-size:13.5px;line-height:1.45}'
    +'#r4f .f-card .f-chips{margin-top:8px}#r4f .f-card .f-chip{padding:8px 13px;font-size:14px}'
    +'#r4f .f-card input,#r4f .f-card textarea{margin-top:8px;font-size:16px;padding:11px 13px}'
    +'#r4f .f-card .f-cta{margin-top:10px;padding:12px;font-size:16px}'
    +'#r4f .f-quote{font-size:13.5px;background:#faf6f0;border-radius:10px;padding:8px 10px;margin:6px 0 2px;color:#44403c;line-height:1.45}'
    +'#r4f .f-sh{display:flex;gap:12px;align-items:flex-start;margin:4px 0 6px}'
    +'#r4f .f-sico{flex:0 0 40px;height:40px;border-radius:12px;background:#fff6e8;display:grid;place-items:center;font-size:20px}'
    +'#r4f .f-sh h5{margin:0 0 2px}#r4f .f-sh p{margin:0}'
    +'#r4f .f-field{padding:12px 0 2px;border-top:1px solid #f1ece4;margin-top:8px}'
    +'#r4f .f-sh+.f-field{border-top:0;margin-top:0;padding-top:6px}'
    +'#r4f .f-fq{font-size:15px;font-weight:800;line-height:1.3}'
    +'#r4f .f-fp{font-size:13px;color:#6f6a64;margin-top:2px}'
    +'#r4f .f-chip.one.on::before{content:"✓ ";color:#ea580c}'
    +'#r4f .f-card .f-err:empty{display:none}'
    +'#r4f .f-added{display:flex;align-items:center;gap:10px;padding:18px 2px;font-weight:800;font-size:17px;color:#15803d}'
    +'#r4f .f-added i{width:30px;height:30px;border-radius:50%;background:#15803d;color:#fff;display:grid;place-items:center;font-style:normal;font-size:16px}'
    +'#r4f canvas.f-conf{position:fixed;inset:0;pointer-events:none;z-index:5}'
    +'@media(max-width:899px){#r4f .f-scr[data-s=job]>.f-cta,#r4f .f-scr[data-s=tell]>.f-cta{position:sticky;bottom:max(12px,env(safe-area-inset-bottom));z-index:2}}'
    +'@media(min-width:900px){'
    +'#r4f .f-write{grid-template-columns:minmax(0,460px) minmax(0,380px);justify-content:center;align-items:center;gap:36px;margin-top:10px}'
    +'#r4f .f-skel{height:min(62vh,600px)}'
    +'#r4f .f-scr[data-s=write] h2,#r4f .f-scr[data-s=write] .f-sub{text-align:center}'
    +'#r4f .f-rev{grid-template-columns:minmax(0,600px) 360px;grid-template-areas:"stage head" "stage act";grid-template-rows:auto 1fr;justify-content:center;column-gap:44px;align-items:start;padding-top:6px}'
    +'#r4f .f-des{display:block;margin:0;padding:0;overflow:visible}'
    +'#r4f .f-slide{display:none}#r4f .f-slide.on{display:block}#r4f .f-dname,#r4f .f-dots{display:none}'
    +'#r4f .f-act{position:static;background:none;padding:0}'
    +'#r4f .f-thumbs{display:grid;grid-template-columns:repeat(3,1fr);gap:10px;margin:2px 0 14px}'
    +'#r4f .f-th{border:2px solid transparent;background:none;padding:0;text-align:left;border-radius:12px}'
    +'#r4f .f-th .f-paper{border-radius:8px;height:150px}'
    +'#r4f .f-th span{display:block;font-size:12.5px;font-weight:800;margin:6px 2px 0;line-height:1.25}'
    +'#r4f .f-th em{display:block;font-style:normal;font-size:11px;color:#9a3412;font-weight:800}'
    +'#r4f .f-th.on .f-paper{box-shadow:0 0 0 3px #ea580c}'
    +'#r4f .f-pol{display:grid;grid-template-columns:minmax(0,620px) 390px;gap:32px;justify-content:center;padding:14px 24px 0}'
    +'#r4f .f-pleft{padding:0;min-height:0;height:100%}'
    +'#r4f .f-pwin{padding:2px 4px 30px}'
    +'#r4f .f-card{align-self:start;margin-top:56px;max-height:calc(100% - 80px);border-radius:20px;box-shadow:0 18px 40px -20px rgba(0,0,0,.28);padding:20px 22px}'
    +'#r4f .f-card h5{font-size:21px}}'
    +'@media(prefers-reduced-motion:reduce){#r4f *{transition:none!important;animation:none!important}}';
    document.head.appendChild(s);
  }
  function build(){
    if(root) return; css();
    root=document.createElement('div'); root.id='r4f'; root.setAttribute('role','dialog'); root.setAttribute('aria-label','Build your resume');
    root.innerHTML='<div class="f-top"><div class="f-logo">R4u</div><div class="f-prog"><b id="r4fStl">Step 1 of 3 · Your job</b><span class="f-steps" aria-hidden="true"><i></i><i></i><i></i></span></div><button type="button" class="f-edit" id="r4fEdit" data-track="Flow: edit everything">Edit everything</button><button type="button" class="f-x" id="r4fX" aria-label="Close — your answers so far are kept" title="Close">✕</button></div>'
      +'<div class="f-body" id="r4fBody">'
      /* 1 job */
      +'<div class="f-scr" data-s="job"><h2>Let’s make your resume in 60 seconds.</h2><p class="f-sub">Two quick things, then I write it for you.</p>'
      +'<label for="r4fName">Your name</label><input id="r4fName" autocomplete="name" placeholder="e.g. Priya Sharma">'
      +'<label for="r4fJob">The job you want</label><input id="r4fJob" placeholder="e.g. Maths Teacher" autocomplete="organization-title"><div class="f-chips" id="r4fJobs"></div>'
      +'<div class="f-badge" id="r4fBadge" hidden></div><div class="f-err" id="r4fErr1"></div><div class="f-grow"></div>'
      +'<button type="button" class="f-up" id="r4fUp1"><i>📄</i><span><b>Have a resume already?</b><br>Upload it (PDF, Word or a photo) and I’ll make it stronger.</span></button>'
      +'<button type="button" class="f-cta" id="r4fGo1" disabled>Continue</button></div>'
      /* 2 tell */
      +'<div class="f-scr" data-s="tell" hidden><h2 id="r4fTellH">Tell me about your work.</h2><p class="f-sub">In your own words, like you’d tell a friend. Where you work or study, what you do, what you’re proud of. Rough is fine.</p>'
      +'<div class="f-say"><textarea id="r4fSaid" aria-label="Your work in your own words"></textarea><button type="button" class="f-mic" id="r4fMic" aria-label="Speak instead of typing">🎤</button></div>'
      +'<div class="f-ideas">Not sure what to say? Tap to start a sentence:</div><div id="r4fIdeas"></div><div class="f-err" id="r4fErr2"></div><div class="f-grow"></div>'
      +'<button type="button" class="f-cta" id="r4fGo2" disabled>✨ Write my resume</button><button type="button" class="f-ghost" id="r4fUp2">Upload my old resume instead</button></div>'
      /* 3a writing */
      +'<div class="f-scr wide" data-s="write" hidden><h2 id="r4fWH">Writing your resume…</h2><p class="f-sub" id="r4fWS">About 15 seconds. I only use what you told me.</p>'
      +'<div class="f-write"><div id="r4fWBox"></div><div class="f-wcard"><ul class="f-list" id="r4fList"></ul><div class="f-err" id="r4fErr3"></div><div id="r4fRetry"></div></div></div></div>'
      /* 3b designs */
      +'<div class="f-scr wide" data-s="reveal" hidden><div class="f-rev">'
      +'<div class="f-rhead"><h2 id="r4fRH">Here it is.</h2><p class="f-sub" id="r4fRS"></p></div>'
      +'<div class="f-stage"><div class="f-des" id="r4fDes"></div><div class="f-dots" id="r4fDots"></div></div>'
      +'<div class="f-act"><div class="f-thumbs" id="r4fThumbs"></div>'
      +'<div class="f-score"><div class="f-ring"><svg viewBox="0 0 58 58"><circle class="tr" cx="29" cy="29" r="25"/><circle class="vl" id="r4fRv" cx="29" cy="29" r="25" stroke-dasharray="157" stroke-dashoffset="157"/></svg><b id="r4fSc">0</b></div><p><b id="r4fScT">Good start</b><span id="r4fScS"></span></p></div>'
      +'<button type="button" class="f-cta" id="r4fGo3">Make it stronger, section by section</button><button type="button" class="f-ghost" id="r4fFin1">Finish and download as it is</button></div>'
      +'</div></div>'
      /* 3c one by one */
      +'<div class="f-scr" data-s="polish" hidden><div class="f-pol"><div class="f-pleft">'
      +'<div class="f-pbar"><div class="f-ring s"><svg viewBox="0 0 40 40"><circle class="tr" cx="20" cy="20" r="16"/><circle class="vl" id="r4fPr" cx="20" cy="20" r="16" stroke-dasharray="100.5" stroke-dashoffset="100.5"/></svg><b id="r4fPs">0</b></div>'
      +'<div class="f-ptx"><b>Resume score <span class="f-gain" id="r4fGain">+5</span></b><span id="r4fPq"></span></div><button type="button" class="f-done" id="r4fFin2">Finish</button></div>'
      +'<div class="f-pwin" id="r4fPWin"><div class="f-paper" id="r4fPBox"></div></div></div>'
      +'<div class="f-card" id="r4fCard"><div id="r4fCardIn"></div></div></div></div>'
      +'</div>';
    document.body.appendChild(root);
    Array.prototype.forEach.call(root.querySelectorAll('.f-scr'),function(s){ scr[s.getAttribute('data-s')]=s; });
    wire();
  }
  var STEPNO={job:0,tell:1,write:2,reveal:2,polish:2}, entered='';
  var STEPLBL=['Step 1 of 3 · Your job','Step 2 of 3 · Your words','Step 3 of 3 · Your resume'];
  function show(s){
    cur=s; Object.keys(scr).forEach(function(k){ scr[k].hidden=k!==s; });
    var n=STEPNO[s];
    Array.prototype.forEach.call(root.querySelectorAll('.f-steps i'),function(i,k){ i.classList.toggle('on',k<=n); });
    $('r4fStl').textContent=(s==='polish'&&entered==='polish')?'Make it stronger':STEPLBL[n];
    root.classList.toggle('f-strong',s==='polish'&&entered==='polish');
    root.classList.toggle('pol',s==='polish');
    $('r4fCard').classList.remove('on'); try{ $('r4fBody').scrollTop=0; }catch(e){}
    track('screen '+s);
  }

  /* ── step 1: job ── */
  function roleBadge(){
    var p=prof(), b=$('r4fBadge');
    if(!p||!D.jobTitle){ b.hidden=true; return; }
    var bpx=p.bp||{}, recs=(bpx.sections||[]).filter(function(x){ return x.rec; }).map(function(x){ return x.title; }).slice(0,3);
    var firstCard={edu:'Education',skills:'Skills',extras:recs[0]||'your key sections'}[(bpx.cards||[])[0]]||'Experience';
    b.innerHTML='🎯<span><b>'+esc(p.family!=='general'?p.label+' resume':'Tailored to your job')+'</b>'
      +(p.family!=='general'?esc(firstCard)+' goes near the top, the way recruiters for this job read.'+(recs.length?' I’ll ask about '+esc(recs.join(', '))+'.':''):'I’ll pick the sections and wording recruiters expect.')+'</span>';
    b.hidden=false;
  }
  function jobOk(){ $('r4fGo1').disabled=!(String($('r4fName').value).trim().length>=2&&String($('r4fJob').value).trim().length>=2); }
  function setJob(v){
    D.jobTitle=String(v||'').trim(); touch('jobTitle'); $('r4fJob').value=D.jobTitle;
    Array.prototype.forEach.call(root.querySelectorAll('#r4fJobs .f-chip'),function(c){ c.classList.toggle('on',c.textContent===D.jobTitle); });
    roleBadge(); jobOk();
  }
  function setName(v){ var p=String(v||'').replace(/\s+/g,' ').trim().split(' '); D.firstName=p.shift()||''; D.lastName=p.join(' '); touch('firstName','lastName'); }

  /* ── step 2: own words ── */
  var STARTERS={
    teach:['I teach … to Class … at … since …','Before that, I taught … at …','I studied B.Ed at … (year)','My students’ results: …','I’m proud that I …'],
    health:['I work as a … in the … department at … since …','I’m registered with the … Council, Reg. No. …','I studied … at … (year)','I’m trained in BLS / ACLS …','I’m proud that I …'],
    tech:['I build … using … at … since …','A project I’m proud of: …','I made … faster / better by …','I studied … at … (year)','I know … (tools, languages)'],
    data:['I analyse … using … at … since …','I built a dashboard / model that …','I studied … at … (year)','I know … (SQL, Python, Power BI…)','I’m proud that I …'],
    design:['I design … at … since …','My portfolio: …','A project I’m proud of: …','I use … (Figma, Photoshop…)','I studied … at … (year)'],
    sales:['I sell … to … at … since …','I achieved …% of my target / ₹… in sales','I opened … new accounts / clients','I studied … at … (year)','I speak … (languages)'],
    finance:['I handle … at … since …','I’m a CA / CMA / … (year)','I use Tally / SAP / …','I did my articleship at …','I’m proud that I …'],
    general:['I work as … at … since …','Before that, I …','I studied … at … (year)','I’m good at …','I’m proud that I …'],
    fresher:['I’m studying / finished … at … (year), …% / CGPA …','I did an internship at … where I …','My college project: …','I led / took part in …','I’m good at …']
  };
  function starters(){ var p=prof(); if(fresher()&&!/teach|nurse/i.test(D.jobTitle)&&!D.experience.length&&p&&p.level==='fresher') return STARTERS.fresher; return STARTERS[p&&STARTERS[p.family]?p.family:'general']; }
  function tellOk(){ $('r4fGo2').disabled=String($('r4fSaid').value).trim().length<20; }
  var rec=null;
  function mic(){
    var m=$('r4fMic'); if(!SR){ m.hidden=true; return; }
    m.addEventListener('click',function(){
      if(rec){ try{ rec.stop(); }catch(e){} return; }
      try{ rec=new SR(); rec.lang='en-IN'; rec.interimResults=true; rec.continuous=true; }catch(e){ rec=null; return; }
      var ta=$('r4fSaid'), base=ta.value.trim()?ta.value.trim()+' ':''; m.classList.add('on'); track('voice');
      rec.onresult=function(ev){ var t=''; for(var i=0;i<ev.results.length;i++) t+=ev.results[i][0].transcript; ta.value=base+t; tellOk(); };
      rec.onend=rec.onerror=function(){ m.classList.remove('on'); rec=null; };
      try{ rec.start(); }catch(e){ m.classList.remove('on'); rec=null; }
    });
  }

  /* ── step 3a: the AI writes the whole resume ── */
  function prompt(notes){
    return 'Generate a complete, interview-winning resume as JSON from the candidate’s own words below.\n'
      +'Target job: '+D.jobTitle+'\nCandidate name: '+(D.firstName+' '+D.lastName).trim()+'\nThis year: '+YEAR+'\n'
      +(notes?'Their words:\n"""'+notes.slice(0,4000)+'"""\n':'They wrote nothing yet. Write a starter resume for this job: one experience entry titled with the job, company "[Company]", and bullets that use [X] for every specific fact they must fill in.\n')
      +'\nRules:\n- Use ONLY facts from their words. Never invent employers, schools, dates, titles, numbers, tools or awards.\n'
      +'- Where a number would make a point stronger but they did not give one, write [X] in the bullet (e.g. "to [X] students") and add a matching entry to "fills".\n'
      +'- 3-5 bullets per job, each starting with a strong action verb, under 25 words.\n'
      +'- summary: 2-3 sentences, 35-55 words, no "I"'+(fresher()?', written as a career objective':'')+'.\n'
      +'- skills: 6-10 specific skills shown or clearly implied by their words and expected for the job.\n'
      +'- Anything like subjects or classes taught, certifications, languages, licences, projects or internships they mention goes in customSections with a clear title.\n'
      +'- Years only, like "2021" or "Present"; "" when unknown. Order jobs newest first.\n'
      +'- fills: one per [X], with "exp" (job index), "bullet" (bullet index), a short friendly question, and 3-4 realistic answer chips.\n'
      +'Output ONLY this JSON, nothing else:\n{"summary":"","experience":[{"title":"","co":"","start":"","end":"","bullets":[""]}],"education":[{"degree":"","school":"","year":"","gpa":""}],"skills":[""],"customSections":[{"title":"","lines":[""]}],"fills":[{"exp":0,"bullet":0,"q":"","chips":[""]}]}';
  }
  function json(t){ t=String(t||''); var a=t.indexOf('{'), b=t.lastIndexOf('}'); if(a<0||b<a) throw new Error('no json'); return JSON.parse(t.slice(a,b+1)); }
  var fills=[];
  function draft(notes){
    write();   /* so the role (from the job title) goes with the request */
    return fetch('/.netlify/functions/generate',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({prompt:prompt(notes),task:'rewrite'})})
      .then(function(r){ return r.json().catch(function(){ return {}; }).then(function(j){ if(!r.ok||!j||!j.text) throw new Error((j&&j.error)||'ai'); return j.text; }); })
      .then(function(t){
        var o=json(t), s=function(x){ return String(x==null?'':x).trim(); };
        D.summary=s(o.summary);
        D.experience=(o.experience||[]).filter(function(e){ return e&&(e.title||e.co); }).slice(0,6).map(function(e){ return {title:s(e.title),co:s(e.co),start:s(e.start),end:s(e.end),bullets:(e.bullets||[]).map(s).filter(Boolean).slice(0,6)}; });
        D.education=(o.education||[]).filter(function(e){ return e&&(e.degree||e.school); }).slice(0,4).map(function(e){ return {degree:s(e.degree),school:s(e.school),year:s(e.year),gpa:s(e.gpa)}; });
        var seen={}; D.skills=(o.skills||[]).map(s).filter(function(x){ var k=x.toLowerCase(); if(!x||seen[k]) return false; seen[k]=1; return true; }).slice(0,12);
        D.customSections=(o.customSections||[]).filter(function(c){ return c&&c.title&&(c.lines||[]).length; }).slice(0,6).map(function(c){ return {title:s(c.title),content:secHtml((c.lines||[]).map(s).filter(Boolean)),start:'',end:'',projectTitle:'',includeInResume:true}; });
        fills=(o.fills||[]).filter(function(f){ var e=D.experience[f.exp]; return e&&/\[X\]/.test(e.bullets[f.bullet]||''); }).slice(0,5);
        touch('summary','experience','education','skills','customSections'); write();
        try{ window.__r4uChatYears=years(); sessionStorage.setItem('r4uChatYears',String(window.__r4uChatYears)); }catch(e){}
      });
  }
  var timers=[];
  function clearT(){ timers.forEach(clearTimeout); timers=[]; }
  function writing(job){
    show('write'); clearT(); stepEvent(3);
    var up=job.kind==='upload', p=prof();
    $('r4fWH').textContent=up?'Reading your resume…':'Writing your resume…';
    $('r4fErr3').textContent=''; $('r4fRetry').innerHTML='';
    var steps=up?['Reading your file','Finding your jobs, education and skills','Arranging it for '+(p&&p.family!=='general'?p.label:'your job'),'Getting your designs ready']
      :['Reading what you wrote','Arranging it for '+(p&&p.family!=='general'?p.label:'your job'),'Turning your words into strong points','Picking designs that suit the job'];
    var L=$('r4fList'); L.innerHTML=steps.map(function(s){ return '<li><i>✓</i>'+esc(s)+'</li>'; }).join('');
    var lis=L.querySelectorAll('li'), box=$('r4fWBox');
    var W=['g',100,92,'g',100,84,96,70,'g',100,88,'g',62,48,'g',90,76], d=0;
    box.innerHTML='<div class="f-skel"><div class="n">'+esc((D.firstName+' '+D.lastName).trim()||'Your name')+'</div><div class="j">'+esc(D.jobTitle||'')+'</div>'
      +W.map(function(w){ d+=reduced()?0:0.22; return w==='g'?'<i class="g" style="--d:'+d.toFixed(2)+'s"></i>':'<i style="width:'+w+'%;--d:'+d.toFixed(2)+'s"></i>'; }).join('')+'</div>';
    $('r4fWS').textContent=up?'This takes about 20 seconds.':'About 15 seconds. I only use what you told me.';
    var k=0; (function tick(){ if(k>0) lis[k-1].className='ok'; if(k<lis.length-1){ lis[k].className='go'; k++; timers.push(setTimeout(tick,reduced()?0:1700)); } else lis[lis.length-1].className='go'; })();
    var t0=Date.now();
    job.run().then(function(ok){
      if(ok===false) throw new Error('upload');
      var wait=Math.max(0,(reduced()?0:2600)-(Date.now()-t0));
      timers.push(setTimeout(function(){
        Array.prototype.forEach.call(lis,function(l){ l.className='ok'; });
        design=designs()[0];
        box.innerHTML='<div class="f-paper" id="r4fWPaper"></div>'; var pb=$('r4fWPaper'); paper(pb,design);
        var cover=document.createElement('div'); cover.className='f-reveal'; cover.style.height='100%'; pb.appendChild(cover);
        requestAnimationFrame(function(){ requestAnimationFrame(function(){ cover.style.height='0%'; }); });
        track(up?'upload read':'draft written');
        timers.push(setTimeout(reveal,reduced()?300:3000));
      },wait));
    }).catch(function(e){
      clearT(); Array.prototype.forEach.call(lis,function(l){ if(l.className==='go') l.className=''; });
      $('r4fErr3').textContent=up?'I couldn’t read that file'+(e&&e.message&&e.message!=='upload'?' ('+e.message.slice(0,80)+')':'')+'.':'The AI is busy right now — that wasn’t your fault.';
      $('r4fRetry').innerHTML='<button type="button" class="f-cta" id="r4fRetryB">'+(up?'Try another file':'Try again')+'</button><button type="button" class="f-ghost" id="r4fBackB">'+(up?'Tell me in my own words instead':'Go back')+'</button>';
      $('r4fRetryB').onclick=function(){ if(up) pickFile(); else writing(job); };
      $('r4fBackB').onclick=function(){ show(up?'tell':'tell'); tellUI(); };
      track(up?'upload failed':'draft failed');
    });
  }

  /* upload: the builder's own reader fills the form; we watch its status bar */
  var fileIn=null;
  function pickFile(){
    if(!fileIn){ fileIn=document.createElement('input'); fileIn.type='file'; fileIn.id='r4fFile'; fileIn.accept='.pdf,.doc,.docx,.txt,.jpg,.jpeg,.png,.webp,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain,image/*'; fileIn.style.display='none'; document.body.appendChild(fileIn); }
    fileIn.value=''; fileIn.onchange=function(){ var f=fileIn.files&&fileIn.files[0]; if(f) writing({kind:'upload',run:function(){ return upload(f); }}); };
    fileIn.click(); track('upload pick');
  }
  function upload(f){
    var keepName=D.firstName, keepLast=D.lastName, keepJob=D.jobTitle;
    return new Promise(function(res,rej){
      var t0=Date.now(), bar=$('uploadStatusBar');
      try{ if(bar){ bar.style.display='none'; bar.textContent=''; } }catch(e){}
      try{ window._r4uImporting=true; handleResumeFile(f); }catch(e){ return rej(new Error('')); }
      (function watch(){
        var txt=''; try{ var b2=$('uploadStatusBar'); txt=b2&&b2.style.display!=='none'?String(b2.innerText||'').trim():''; }catch(e){}
        if(/^✓/.test(txt)) return res(true);
        if(/^(⚠|✗)/.test(txt)) return rej(new Error(txt.replace(/^[⚠✗\s]+/,'')));
        if(Date.now()-t0>120000) return rej(new Error('It took too long'));
        setTimeout(watch,300);
      })();
    }).then(function(){
      window._r4uImporting=false;
      try{ if(window.r4t) window.r4t('up_ok',(String(f.name).split('.').pop()||'file').toLowerCase().slice(0,5)); }catch(e){}
      D=read(); touched={}; fills=[];
      if(!D.firstName&&keepName){ D.firstName=keepName; D.lastName=keepLast; touch('firstName','lastName'); }
      if(keepJob&&keepJob!==D.jobTitle){ D.jobTitle=keepJob; touch('jobTitle'); }
      write();
      try{ window.__r4uChatYears=years(); }catch(e){}
      return true;
    },function(e){ window._r4uImporting=false; try{ if(window.r4t) window.r4t('up_fail',(String(f.name).split('.').pop()||'file').toLowerCase().slice(0,5)+' · flow'); }catch(_){} throw e; });
  }

  /* ── step 3b: here it is — swipe designs ── */
  function setScore(v){
    var el=$('r4fSc'), ps=$('r4fPs'), from=+el.textContent||0, t0=performance.now();
    $('r4fRv').style.strokeDashoffset=157-157*v/100; $('r4fPr').style.strokeDashoffset=100.5-100.5*v/100;
    (function tick(t){ var k=Math.min(1,(t-t0)/700), n=Math.round(from+(v-from)*k); el.textContent=n; ps.textContent=n; if(k<1) requestAnimationFrame(tick); })(t0);
    $('r4fScT').textContent=v>=90?'Ready to send':v>=70?'Looking good':'Good start';
  }
  function pickDesign(i,list){
    design=list[i];
    Array.prototype.forEach.call(root.querySelectorAll('#r4fDes .f-slide'),function(s,j){ s.classList.toggle('on',j===i); });
    Array.prototype.forEach.call(root.querySelectorAll('#r4fThumbs .f-th'),function(s,j){ s.classList.toggle('on',j===i); });
    Array.prototype.forEach.call($('r4fDots').children,function(d,j){ d.classList.toggle('on',j===i); });
    if(wide()){ var on=root.querySelector('#r4fDes .f-slide.on .f-paper'); if(on) paper(on,design,{min:0.62}); }
  }
  function reveal(){
    show('reveal'); clearT();
    var list=designs(), p=prof(), role=p&&p.family!=='general'?p.label:'';
    $('r4fRH').textContent=first()?'Here it is, '+first()+'.':'Here it is.';
    $('r4fRS').textContent=(role?'Written for '+role+'. ':'')+(wide()?'Pick a design:':'Swipe to compare 3 designs.');
    var best=role?'★ Best for '+role:'★ Recommended';
    $('r4fDes').innerHTML=list.map(function(id,i){ return '<div class="f-slide'+(i?'':' on')+'"><div class="f-paper" data-t="'+esc(id)+'"></div><div class="f-dname">'+esc(label(id))+(i?'':'<span class="f-best">'+esc(best)+'</span>')+'</div></div>'; }).join('');
    $('r4fDots').innerHTML=list.map(function(x,i){ return '<i class="'+(i?'':'on')+'"></i>'; }).join('');
    $('r4fThumbs').innerHTML=list.map(function(id,i){ return '<button type="button" class="f-th'+(i?'':' on')+'" data-i="'+i+'"><div class="f-paper"></div><span>'+esc(label(id))+'</span>'+(i?'':'<em>'+esc(best)+'</em>')+'</button>'; }).join('');
    design=list[0];
    if(wide()){
      paper(root.querySelector('#r4fDes .f-slide.on .f-paper'),design,{min:0.62});
      Array.prototype.forEach.call(root.querySelectorAll('#r4fThumbs .f-th'),function(b,i){ paper(b.querySelector('.f-paper'),list[i],{wm:false,crop:false}); b.onclick=function(){ pickDesign(i,list); track('design '+list[i]); }; });
    } else {
      Array.prototype.forEach.call(root.querySelectorAll('#r4fDes .f-paper'),function(b){ paper(b,b.getAttribute('data-t'),{min:0.55}); });
      var des=$('r4fDes'); des.scrollLeft=0;
      des.onscroll=function(){ var w=des.firstElementChild.offsetWidth+14, i=Math.max(0,Math.min(list.length-1,Math.round(des.scrollLeft/w))); if(design!==list[i]){ pickDesign(i,list); track('design '+design); } };
    }
    var n=pages().length, s=score(); setScore(s);
    $('r4fScS').textContent=n?n+' short section'+(n>1?'s':'')+' will make it stronger.':'It’s complete. You can still edit anything.';
    $('r4fGo3').hidden=!n;
  }

  /* ── step 3c: one question at a time, chosen for the job ── */
  var LANGS=['English','Hindi','Marathi','Tamil','Telugu','Kannada','Bengali','Gujarati','Malayalam','Punjabi'];
  var CITIES=['Bengaluru','Mumbai','Delhi NCR','Pune','Hyderabad','Chennai','Kolkata','Ahmedabad'];
  function cards(){
    var out=[], b=bp(), p=prof(), role=p&&p.family!=='general'?p.label:'this job';
    if(!D.email) out.push({id:'email',kind:'text',q:'Which email should recruiters use?',p:'Needed to send your resume.',ph:'name@example.com',check:function(v){ return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v)?'':'That doesn’t look like an email.'; },f:function(v){ D.email=v; touch('email'); return v; }});
    /* numbers the AI left as [X] */
    var done={}; fills.forEach(function(fl){
      var e=D.experience[fl.exp]; if(!e||!/\[X\]/.test(e.bullets[fl.bullet]||'')) return; done[fl.exp+'_'+fl.bullet]=1;
      out.push({id:'x'+fl.exp+'_'+fl.bullet,kind:'one',type:true,q:fl.q||'What number goes here?',p:'A number makes this line far stronger.',quote:e.bullets[fl.bullet],a:(fl.chips||[]).slice(0,4),ph:'Type the number',hl:'[X]',f:function(v){ var e2=D.experience[fl.exp]; e2.bullets[fl.bullet]=e2.bullets[fl.bullet].replace('[X]',v); touch('experience'); return e2.bullets[fl.bullet]; }});
    });
    D.experience.forEach(function(e,i){ (e.bullets||[]).forEach(function(bl,j){ if(!/\[X\]/.test(bl)||done[i+'_'+j]||out.length>6) return;
      out.push({id:'x'+i+'_'+j,kind:'text',q:'What goes in the [X] here?',p:'A real number makes this line far stronger.',quote:bl,ph:'e.g. 120',hl:'[X]',f:function(v){ e.bullets[j]=e.bullets[j].replace('[X]',v); touch('experience'); return e.bullets[j]; }}); }); });
    if(!D.education.length||!D.education[0].degree) out.push({id:'edu',kind:'text',q:'Your highest qualification?',p:'One line is enough: degree, college, year, marks.',ph:'e.g. B.Com from Delhi University, 2021, 78%',chips:(b&&b.degrees||[]).slice(0,6),f:function(v){ var r=parseEdu(v); D.education.unshift({degree:r.degree||v,school:r.school,year:r.year,gpa:r.gpa}); touch('education'); return r.degree||v; }});
    /* the sections this job needs, important ones first */
    var secs=b?b.sections.filter(function(x){ return !hasSec(x); }):[];
    secs.sort(function(a,c){ return (c.rec?1:0)-(a.rec?1:0); });
    secs.forEach(function(x){ var g=x.kind==='link'?{key:'links',title:'Links',ico:'🔗'}:x.kind==='skills'?{key:'skills',title:'Skills',ico:'💡'}:{key:'s:'+x.title,title:x.title,ico:secIco(x.title,p&&p.family),rec:x.rec};
      out=out.concat(secCards(x,role).map(function(c){ c.grp=g; return c; })); });
    if(!D.phone) out.push({id:'phone',kind:'text',q:'Your phone number?',p:'Recruiters often call before they email.',ph:'+91 98765 43210',check:function(v){ return /\d{8,}/.test(v.replace(/\D/g,''))?'':'Please type a valid number.'; },f:function(v){ D.phone=v; touch('phone'); return v; }});
    if(!D.location) out.push({id:'city',kind:'one',type:true,q:'Which city are you in?',p:'',a:CITIES.slice(0,6),ph:'Or type your city',f:function(v){ D.location=v; touch('location'); return v; }});
    var base=(p&&p.skills||[]).filter(function(s){ return !D.skills.some(function(x){ return x.toLowerCase()===s.toLowerCase(); }); });
    if(D.skills.length<8&&base.length) out.push({id:'skills',kind:'many',q:'Any of these skills too?',p:'Recruiters for '+role+' search for these. Tap all you have.',a:base.slice(0,8),f:function(v){ D.skills=D.skills.concat(v); touch('skills'); return v[0]; }});
    if(!D.linkedin&&!(b&&b.sections.some(function(x){ return x.kind==='link'&&x.field==='linkedin'; }))) out.push({id:'li',kind:'text',q:'Your LinkedIn? (optional)',p:'',ph:'linkedin.com/in/yourname',check:function(v){ return /\w\.\w{2,}/.test(v)?'':'Please paste the link, or tap Skip.'; },f:function(v){ D.linkedin=v.replace(/^https?:\/\//i,''); touch('linkedin'); return D.linkedin; }});
    return out;
  }
  var FICO={teach:'📚',health:'🩺',tech:'🛠️',data:'📊',product:'🧭',design:'🎨',sales:'📈',finance:'📑',hr:'🤝',ops:'🚚',legal:'⚖️',core:'⚙️',govt:'🏛️',service:'🌐'};
  function secIco(t,fam){ t=String(t||'');
    if(/language/i.test(t)) return '🗣️'; if(/certif|eligib|licen|registr|qualif|bar enrol/i.test(t)) return '🏅';
    if(/project|case stud/i.test(t)) return '🛠️'; if(/activit|co-curricular|leadership/i.test(t)) return '🏆'; if(/publication|research/i.test(t)) return '📄';
    if(/personal/i.test(t)) return '🪪'; return FICO[fam]||'⭐'; }
  function secCards(x,role){
    var q0=x.q[0];
    if(x.kind==='link') return [{id:x.id,kind:'text',q:plain(q0.q),p:'',ph:q0.ph,check:function(v){ return /\w\.\w{2,}/.test(v)?'':'Please paste the link, or tap Skip.'; },f:function(v){ D[x.field]=v.replace(/^https?:\/\//i,'').replace(/\/$/,''); touch(x.field); return D[x.field]; }}];
    if(x.kind==='skills') return [{id:x.id,kind:'many',q:plain(q0.q),p:'Tap all that apply.',a:q0.chips,f:function(v){ D.skills=D.skills.concat(v.filter(function(s){ return D.skills.indexOf(s)<0; })); touch('skills'); return v[0]; }}];
    if(x.kind==='text') return [{id:x.id,kind:'text',multi:true,q:plain(q0.q),p:'',ph:q0.ph,f:function(v){ addSec(x.title,v.split(/\n+|;\s*/).map(function(l){ return l.trim(); }).filter(Boolean)); return v.split('\n')[0]; }}];
    if(x.kind==='items') return [{id:x.id,kind:'text',multi:true,q:'Your '+String(x.title||'project').toLowerCase().replace(/ies$/,'y').replace(/s$/,'')+': its name and what it did?',p:'One line is enough.',ph:(q0.ph||'')+(x.q[1]?' — '+String(x.q[1].ph||'').replace(/^e\.g\.\s*/,''):''),f:function(v){ addSec(x.title,[v]); return v; }}];
    /* list: one card per question; answers build one section */
    var lines=[];
    return x.q.map(function(q,i){
      var last=i===x.q.length-1;
      function put(v){ var vals=[].concat(v).filter(Boolean); if(vals.length){ if(q.label) lines.push(q.label+': '+vals.join(', ')); else vals.forEach(function(y){ lines.push(y); }); }
        var c=D.customSections.filter(function(s){ return s.title===x.title; })[0];
        if(lines.length){ if(c) c.content=secHtml(lines); else addSec(x.title,lines.slice()); touch('customSections'); }
        return vals[0]; }
      if(q.text) return {id:x.id+i,kind:'text',q:plain(q.q),p:'',ph:q.ph,f:put,sec:x.title,more:!last};
      return {id:x.id+i,kind:'many',q:plain(q.q),p:i===0&&x.rec?'Recruiters for '+role+' look for this.':'Tap all that apply.',a:q.chips,type:true,f:put,sec:x.title,more:!last};
    });
  }
  function addSec(title,lines){ D.customSections.push({title:title,content:secHtml(lines),start:'',end:'',projectTitle:'',includeInResume:true}); touch('customSections'); }

  var P=[], pi=0, res=[];
  var GRP={num:{title:'Add your numbers',ico:'🔢',hint:'Numbers make recruiters trust a line. Fill in the [X] parts of your experience.'},
    edu:{title:'Education',ico:'🎓',hint:'Your highest qualification first.'},
    skills:{title:'Skills',ico:'💡',hint:'Recruiters search for these. Tap all you have.'},
    contact:{title:'Contact details',ico:'📇',hint:'So recruiters can reach you.'},
    links:{title:'Links',ico:'🔗',hint:'Optional, but recruiters often open these.'}};
  var ORDER=['num','edu','s:','skills','contact','links'];
  function grpOf(c){
    if(c.grp) return c.grp;
    if(/^x\d/.test(c.id)) return {key:'num'};
    if(c.id==='edu') return {key:'edu'};
    if(c.id==='skills') return {key:'skills'};
    if(c.id==='email'||c.id==='phone'||c.id==='city') return {key:'contact'};
    if(c.id==='li') return {key:'links'};
    return {key:'o:'+c.id,title:c.q};
  }
  /* the questions, grouped into sections: numbers, education, the job's own sections, skills, contact, links */
  function pages(){
    var map={}, list=[], p=prof(), role=p&&p.family!=='general'?p.label:'this job';
    cards().forEach(function(c){
      var g=grpOf(c), k=g.key;
      if(!map[k]){ var d=GRP[k]||{}; map[k]={key:k,title:g.title||d.title||'',ico:g.ico||d.ico||'⭐',hint:d.hint||(g.rec?'Recruiters for '+role+' look for this.':'Add it if you have it.'),items:[]}; list.push(map[k]); }
      map[k].items.push(c);
    });
    function rank(g){ for(var i=0;i<ORDER.length;i++){ if(g.key.indexOf(ORDER[i])===0) return i*10+(ORDER[i]==='s:'&&!/^Recruiters/.test(g.hint)?5:0); } return 99; }
    return list.sort(function(a,b){ return rank(a)-rank(b); });
  }
  function polish(){
    show('polish'); stepEvent(7);
    P=pages(); pi=0; res=[];
    $('r4fCard').classList.add('on');
    renderPol([]); askPage();
  }
  function renderPol(glow){
    var box=$('r4fPBox'); paper(box,design||designs()[0],{min:0.4});
    var first=null;
    (glow||[]).filter(Boolean).forEach(function(t){ var el=findText(box,String(t).slice(0,40)); if(el){ el.classList.add('r4f-new'); if(!first) first=el; } });
    if(first) scrollTo(first);
    setScore(score());
  }
  function scrollTo(el){
    var win=$('r4fPWin'); if(!win||!el) return;
    var r=el.getBoundingClientRect(), w=win.getBoundingClientRect();
    var y=win.scrollTop+(r.top-w.top)-(win.clientHeight/2)+r.height/2;
    try{ win.scrollTo({top:Math.max(0,y),behavior:reduced()?'auto':'smooth'}); }catch(e){ win.scrollTop=Math.max(0,y); }
  }
  function markPage(g){
    var box=$('r4fPBox'); Array.prototype.forEach.call(box.querySelectorAll('.r4f-cur'),function(e){ e.classList.remove('r4f-cur'); });
    var el=null;
    g.items.forEach(function(c){ if(c.quote){ var e=findText(box,c.quote.slice(0,30)); if(e){ e.classList.add('r4f-cur'); if(!el) el=e; } } });
    if(!el&&g.key==='contact'&&D.email) el=findText(box,D.email);
    if(!el&&g.key.indexOf('s:')===0) el=findText(box,g.title);
    if(!el&&g.key==='edu') el=findText(box,'Education');
    if(!el&&g.key==='skills') el=findText(box,'Skills');
    if(el){ if(!el.classList.contains('r4f-cur')) el.classList.add('r4f-cur'); scrollTo(el); }
  }
  function chipsHtml(list,cls,attr){
    var a=(list||[]), cut=a.length>7?6:a.length;
    return '<div class="f-chips">'+a.map(function(x,i){ return '<button type="button" class="f-chip'+cls+'" '+attr+'="'+esc(x)+'"'+(i>=cut?' hidden data-x':'')+'>'+esc(x)+'</button>'; }).join('')
      +(a.length>cut?'<button type="button" class="f-chip more" data-more>More…</button>':'')+'</div>';
  }
  function fieldHtml(c,i){
    var quote=c.quote?'<div class="f-quote">'+esc(c.quote).replace(/\[X\]/g,'<b style="color:#c2410c">[X]</b>')+'</div>':'';
    var ctl='';
    if(c.kind==='one') ctl=chipsHtml(c.a,' one','data-v')+(c.type?'<input data-in placeholder="'+esc(c.ph||'Or type your answer')+'">':'');
    if(c.kind==='many') ctl=chipsHtml(c.a,' pick','data-v')+(c.type?'<input data-in placeholder="Others? Type them, separated by commas">':'');
    if(c.kind==='text') ctl=(c.chips&&c.chips.length?chipsHtml(c.chips,'','data-fill'):'')
      +(c.multi?'<textarea data-in rows="2" placeholder="'+esc(c.ph||'')+'" style="min-height:62px"></textarea>':'<input data-in placeholder="'+esc(c.ph||'')+'">');
    return '<div class="f-field" data-i="'+i+'"><div class="f-fq">'+esc(c.q)+'</div>'+(c.p&&c.kind!=='many'?'<div class="f-fp">'+esc(c.p)+'</div>':'')+quote+ctl+'<div class="f-err" data-err></div></div>';
  }
  function askPage(){
    var g=P[pi], box=$('r4fCardIn');
    if(!g){ finishCard(); return; }
    markPage(g);
    $('r4fPq').textContent='Section '+(pi+1)+' of '+P.length;
    var dots=P.map(function(x,j){ return '<i class="'+(j<pi?(res[j]?'d':'s'):j===pi?'n':'')+'"></i>'; }).join('');
    box.innerHTML='<div class="f-row"><span class="f-k">Section '+(pi+1)+' of '+P.length+'</span><button type="button" class="f-skip" id="r4fSkip">Skip section</button></div><div class="f-cdots">'+dots+'</div>'
      +'<div class="f-sh"><span class="f-sico" aria-hidden="true">'+g.ico+'</span><div><h5>'+esc(g.title)+'</h5><p>'+esc(g.hint)+'</p></div></div>'
      +g.items.map(fieldHtml).join('')
      +'<button type="button" class="f-cta" id="r4fCok">'+(pi===P.length-1?'Save':'Save and continue →')+'</button>';
    box.classList.remove('sw'); void box.offsetWidth; box.classList.add('sw'); box.scrollTop=0; $('r4fCard').scrollTop=0;
    Array.prototype.forEach.call(box.querySelectorAll('.f-field'),function(fd){
      var more=fd.querySelector('[data-more]'); if(more) more.onclick=function(){ Array.prototype.forEach.call(fd.querySelectorAll('[data-x]'),function(b){ b.hidden=false; }); more.remove(); };
      Array.prototype.forEach.call(fd.querySelectorAll('.f-chip.pick'),function(b){ b.onclick=function(){ b.classList.toggle('on'); }; });
      Array.prototype.forEach.call(fd.querySelectorAll('.f-chip.one'),function(b){ b.onclick=function(){ var on=!b.classList.contains('on'); Array.prototype.forEach.call(fd.querySelectorAll('.f-chip.one'),function(x){ x.classList.remove('on'); }); b.classList.toggle('on',on); var inp=fd.querySelector('[data-in]'); if(inp&&on) inp.value=''; }; });
      Array.prototype.forEach.call(fd.querySelectorAll('[data-fill]'),function(b){ b.onclick=function(){ var inp=fd.querySelector('[data-in]'); inp.value=b.getAttribute('data-fill')+' from '; inp.focus(); }; });
      var inp=fd.querySelector('[data-in]'); if(inp&&inp.tagName==='INPUT'){ inp.oninput=function(){ if(inp.value.trim()) Array.prototype.forEach.call(fd.querySelectorAll('.f-chip.one'),function(x){ x.classList.remove('on'); }); }; inp.onkeydown=function(e){ if(e.key==='Enter'){ e.preventDefault(); $('r4fCok').click(); } }; }
    });
    $('r4fCok').onclick=function(){ savePage(g); };
    $('r4fSkip').onclick=function(){ res[pi]=false; track('skip section '+g.key); nextPage(0); };
    var f1=box.querySelector('[data-in]'); if(f1&&wide()&&g.items[0].kind==='text') setTimeout(function(){ try{ f1.focus({preventScroll:true}); }catch(e){} },80);
  }
  function savePage(g){
    var box=$('r4fCardIn'), vals=[], bad=false;
    g.items.forEach(function(c,i){
      var fd=box.querySelector('.f-field[data-i="'+i+'"]'), inp=fd.querySelector('[data-in]'), err=fd.querySelector('[data-err]'), v=null; err.textContent='';
      var typed=inp?String(inp.value).trim():'';
      if(c.kind==='many'){ var a=Array.prototype.map.call(fd.querySelectorAll('.f-chip.pick.on'),function(b){ return b.getAttribute('data-v'); }); if(typed) a=a.concat(typed.split(/\s*,\s*/).filter(Boolean)); if(a.length) v=a; }
      else if(c.kind==='one'){ var on=fd.querySelector('.f-chip.one.on'); v=on?on.getAttribute('data-v'):(typed||null); }
      else if(typed&&!/ from $/.test(inp.value)){ var e=c.check?c.check(typed):''; if(e){ err.textContent=e; bad=true; return; } v=typed; }
      vals.push(v);
    });
    if(bad) return;
    var before=score(), glow=[], n=0;
    g.items.forEach(function(c,i){ if(vals[i]==null) return; var r=c.f(vals[i]); n++; if(typeof r==='string') glow.push(r); });
    if(!n){ res[pi]=false; nextPage(0); return; }
    res[pi]=true; write(); track('section '+g.key+' '+n+'/'+g.items.length);
    renderPol(glow.length?glow:[g.title]);
    var d=score()-before; if(d>0){ var gn=$('r4fGain'); gn.textContent='+'+d; gn.classList.add('on'); setTimeout(function(){ gn.classList.remove('on'); },1300); }
    nextPage(n,g);
  }
  function nextPage(n,g){
    pi++; clearT();
    if(n){ var box=$('r4fCardIn'); box.innerHTML='<div class="f-added"><i>✓</i>'+esc(g.title)+' added to your resume</div>'; box.classList.remove('sw'); void box.offsetWidth; box.classList.add('sw'); }
    timers.push(setTimeout(askPage,reduced()?0:(n?900:200)));
  }
  function finishCard(){
    if(finishAfter&&D.email){ finishAfter=false; finish(); return; }
    var n=res.filter(Boolean).length, s=score(), box=$('r4fCardIn'); var Q=P;
    $('r4fPq').textContent='All done';
    box.innerHTML='<div class="f-k">Score '+s+' · '+(s>=90?'ready to send':s>=70?'looking good':'a good start')+'</div><h5 style="margin-top:4px">Your resume is ready 🎉</h5><p>'+(n?'You completed '+n+' section'+(n===1?'':'s')+'. ':'')+'Finish to download it, or open the full editor to change any line.</p>'
      +'<button type="button" class="f-cta" id="r4fFin3">✨ Finish and download</button><button type="button" class="f-ghost" id="r4fEdit2">Edit everything</button>';
    box.classList.remove('sw'); void box.offsetWidth; box.classList.add('sw');
    $('r4fFin3').onclick=finish; $('r4fEdit2').onclick=editAll;
    try{ $('r4fPWin').scrollTo({top:0,behavior:reduced()?'auto':'smooth'}); }catch(e){} confetti(); track('sections done '+n+'/'+Q.length);
  }

  /* ── finish: the normal Generate step makes the final resume in the chosen design ── */
  function finish(){
    if(!D.email){ if(cur!=='polish'){ show('polish'); $('r4fCard').classList.add('on'); renderPol([]); } P=[{key:'contact',title:'Contact details',ico:'📇',hint:'Needed before you can download your resume.',items:[cards()[0]]}]; pi=0; res=[]; finishAfter=true; askPage(); return; }
    write(); var tpl=design; track('finish '+(tpl||''));
    if(hasOutput()){ mergeOutput(false); close(true); try{ goToStep(8); }catch(e){} track('finish merged'); return; }
    close(true); try{ goToStep(8); }catch(e){}
    setTimeout(function(){
      try{ if(tpl&&tpl!==curTpl()&&typeof selectTemplate==='function') selectTemplate(tpl); }catch(e){}
      try{ if(typeof generateResume==='function') generateResume(); }catch(e){}
      keepSummary(D.summary);
    },350);
  }
  /* A resume was already generated (and may have been edited by hand): add the new answers to it
     instead of asking the AI to write it again, which would replace those edits. */
  function hasOutput(){ try{ return !!(lastResumeData&&document.querySelector('#resumeOutput .resume-a4-page')); }catch(e){ return false; } }
  function same(a,b){ return JSON.stringify(a)===JSON.stringify(b); }
  function mergeOutput(quiet){
    var L; try{ L=lastResumeData; }catch(e){ return; } if(!L||!D0) return;
    ['firstName','lastName','jobTitle','email','phone','location','linkedin','github'].forEach(function(k){ if(touched[k]&&D[k]&&D[k]!==D0[k]) L[k]=D[k]; });
    if(touched.skills){ var have={}; L.skills=(L.skills||[]).slice(); L.skills.forEach(function(x){ have[String(x).toLowerCase()]=1; });
      D.skills.forEach(function(x){ var k=String(x).toLowerCase(); if(!have[k]){ have[k]=1; L.skills.push(x); } }); }
    if(touched.customSections){ L.customSections=(L.customSections||[]).slice();
      D.customSections.forEach(function(c){ if(D0.customSections.some(function(o){ return same(o,c); })) return;   /* unchanged */
        var t=String(c.title||'').toLowerCase(), i=-1; L.customSections.forEach(function(x,j){ if(String(x.title||'').toLowerCase()===t) i=j; });
        var cp=JSON.parse(JSON.stringify(c)); if(i>=0) L.customSections[i]=cp; else L.customSections.push(cp); }); }
    if(touched.education){ L.education=(L.education||[]).slice();
      D.education.forEach(function(e){ if(D0.education.some(function(o){ return o.degree===e.degree&&o.school===e.school; })) return;
        if(L.education.some(function(o){ return (o.deg||o.degree)===e.degree&&(o.sch||o.school)===e.school; })) return;   /* already added */
        L.education.unshift({deg:e.degree,sch:e.school,yr:e.year,gpa:e.gpa}); }); }
    if(touched.experience){   /* numbers filled into [X]: change the same line in the resume, if it is still there */
      D0.experience.forEach(function(e0,i){ (e0.bullets||[]).forEach(function(b0,j){ var b1=D.experience[i]&&D.experience[i].bullets[j]; if(!b1||b1===b0||!/\[X\]/.test(b0)) return;
        (L.experience||[]).forEach(function(le){ if(le&&le.bullets) le.bullets=le.bullets.map(function(x){ return x===b0?b1:x; }); }); }); }); }
    var snap=null; try{ snap=typeof _snapResumeStyles==='function'?_snapResumeStyles():null; }catch(e){}
    try{ renderOutput(L); }catch(e){ return; }
    try{ if(typeof _applyResumeStyles==='function') _applyResumeStyles(snap); }catch(e){}
    try{ manuallyEdited=true; }catch(e){}
    try{ if(typeof _triggerPageCount==='function') _triggerPageCount(true); }catch(e){}
    try{ var pg=document.querySelector('#resumeOutput .resume-a4-page'); if(pg){ localStorage.setItem('_lastResumeOutput',pg.outerHTML); localStorage.setItem('_r4uSnapTime',''+Date.now()); } }catch(e){}
    try{ if(typeof window.r4uFormBaseNow==='function') window.r4uFormBaseNow(); }catch(e){}   /* the resume now includes the form's new answers */
    if(!quiet){ try{ if(typeof showToast==='function') showToast('Added to your resume — your own edits are kept.','success'); }catch(e){} }
  }
  /* the summary written here stays (the Generate step would otherwise write a new one) */
  function keepSummary(sum){
    if(!sum) return; var t0=Date.now(), seen=false;
    (function wait(){
      var busy=false; try{ var l=$('r4uGenLoad'); busy=!!(l&&l.classList.contains('on')); }catch(e){}
      var has=!!document.querySelector('#resumeOutput .resume-a4-page'); if(busy) seen=true;
      if(has&&!busy&&(seen||Date.now()-t0>4000)&&(function(){ try{ return !!lastResumeData; }catch(e){ return false; } })()){
        try{ if(typeof window.r4uApplySummary==='function') window.r4uApplySummary(sum); }catch(e){} return; }
      if(Date.now()-t0<120000) setTimeout(wait,500);
    })();
  }
  function editAll(){ write(); close(false); try{ goToStep(1); }catch(e){} track('edit everything'); }

  function confetti(){
    if(reduced()) return; var c=document.createElement('canvas'); c.className='f-conf'; root.appendChild(c);
    var W=c.width=window.innerWidth, H=c.height=window.innerHeight, x=c.getContext('2d'), cols=['#f59e0b','#ea580c','#15803d','#2563eb','#ec4899'], P=[];
    for(var i=0;i<120;i++) P.push({x:W/2+(Math.random()-.5)*W*.3,y:H*.4,vx:(Math.random()-.5)*10,vy:-Math.random()*10-3,z:Math.random()*6+3,c:cols[i%5],a:Math.random()*6});
    var t0=performance.now();
    (function f(t){ var k=(t-t0)/1000; x.clearRect(0,0,W,H); P.forEach(function(p){ p.vy+=.25; p.x+=p.vx; p.y+=p.vy; p.a+=.2; x.save(); x.translate(p.x,p.y); x.rotate(p.a); x.globalAlpha=Math.max(0,1-k/2.4); x.fillStyle=p.c; x.fillRect(-p.z/2,-p.z/4,p.z,p.z/2); x.restore(); }); if(k<2.4) requestAnimationFrame(f); else c.remove(); })(t0);
  }

  /* education in one line: "B.Com from Delhi University, 2021, 78%" */
  function cleanBit(x){
    x=String(x||'').replace(/\(\s*\)/g,' ').replace(/(\s*,\s*)+/g,', ').replace(/\s+/g,' ');
    for(var i=0;i<3;i++) x=x.replace(/^[\s,.;:\-–|]+|[\s,.;:\-–|]+$/g,'').replace(/\b(passed out|passing out|passed|graduated|batch|year of passing|class of|scored|score|with|in|of|year)$/i,'');
    return x.trim();
  }
  function parseEdu(t){
    var s=' '+String(t||'').replace(/\s+/g,' ').trim()+' ', r={degree:'',school:'',year:'',gpa:''};
    var g=s.match(/(\d{1,2}(?:\.\d{1,2})?)\s*%/)||s.match(/\b(?:cgpa|gpa|cpi|sgpa)\s*[:\-]?\s*(\d{1,2}(?:\.\d{1,2})?)/i)||s.match(/\b(\d(?:\.\d{1,2})?)\s*(?:\/\s*10|cgpa|gpa|cpi)\b/i);
    if(g){ r.gpa=/%/.test(g[0])?g[1]+'%':g[1]+' CGPA'; s=s.replace(g[0],' '); }
    var yr=/\b(19[6-9]\d|20[0-4]\d)\b(?:\s*(?:-|–|to)\s*\b(19[6-9]\d|20[0-4]\d)\b)?/g, m, last='';
    while((m=yr.exec(s))) last=m[2]||m[1];
    if(last){ r.year=last; s=s.replace(yr,' '); }
    var sp=s.match(/\s+(?:from|at)\s+|\s*,\s*|\s+[-–|]\s+/i);
    if(sp){ r.degree=cleanBit(s.slice(0,sp.index)); r.school=cleanBit(s.slice(sp.index+sp[0].length)); } else r.degree=cleanBit(s);
    if(r.school&&!/[a-z]/i.test(r.school)) r.school='';
    return r;
  }

  /* ── wiring ── */
  function tellUI(){
    $('r4fTellH').textContent=first()?'Tell me about your work, '+first()+'.':'Tell me about your work.';
    $('r4fIdeas').innerHTML=starters().map(function(t){ return '<button type="button" class="f-idea">'+esc(t)+'</button>'; }).join('');
    Array.prototype.forEach.call(root.querySelectorAll('#r4fIdeas .f-idea'),function(b){ b.onclick=function(){
      var ta=$('r4fSaid'), t=b.textContent, v=ta.value.replace(/\s+$/,'');
      ta.value=(v?v+(/[.!?]$/.test(v)?' ':'. '):'')+t; ta.focus(); var i=ta.value.indexOf('…',ta.value.length-t.length);
      try{ if(i>=0) ta.setSelectionRange(i,i+1); }catch(e){} tellOk(); track('starter'); }; });
    tellOk();
  }
  function wire(){
    $('r4fJobs').innerHTML=POPULAR.map(function(j){ return '<button type="button" class="f-chip">'+esc(j)+'</button>'; }).join('');
    Array.prototype.forEach.call(root.querySelectorAll('#r4fJobs .f-chip'),function(c){ c.onclick=function(){ setJob(c.textContent); track('job chip'); }; });
    $('r4fJob').addEventListener('input',function(){ D.jobTitle=this.value.trim(); touch('jobTitle'); roleBadge(); jobOk(); });
    $('r4fName').addEventListener('input',function(){ setName(this.value); jobOk(); });
    $('r4fGo1').onclick=function(){ setName($('r4fName').value); setJob($('r4fJob').value); write(); stepEvent(2); show('tell'); tellUI(); };
    $('r4fUp1').onclick=function(){ if($('r4fName').value.trim()) setName($('r4fName').value); if($('r4fJob').value.trim()) setJob($('r4fJob').value); pickFile(); };
    $('r4fUp2').onclick=pickFile;
    $('r4fSaid').addEventListener('input',tellOk);
    $('r4fGo2').onclick=function(){ var notes=$('r4fSaid').value.replace(/…/g,'').trim(); try{ if(rec) rec.stop(); }catch(e){} writing({kind:'ai',run:function(){ return draft(notes); }}); };
    $('r4fGo3').onclick=polish;
    $('r4fFin1').onclick=finish; $('r4fFin2').onclick=finish;
    $('r4fEdit').onclick=editAll; $('r4fX').onclick=function(){ track('close'); editAll(); };
    document.addEventListener('keydown',function(e){ if(e.key==='Escape'&&root&&root.classList.contains('on')&&!document.querySelector('#r4gConf.on,#_verSwitchModal')){ e.preventDefault(); track('close (esc)'); editAll(); } });
    mic();
    var rt=0; window.addEventListener('resize',function(){ if(!root.classList.contains('on')) return; clearTimeout(rt); rt=setTimeout(function(){ if(cur==='polish') renderPol([]); else if(cur==='reveal') reveal(); },200); });
  }

  /* ── open / close ── */
  function open(at){
    build(); D=read(); D0=JSON.parse(JSON.stringify(D)); touched={}; clearT(); finishAfter=false;
    root.classList.add('on'); document.documentElement.style.overflow='hidden'; document.documentElement.classList.add('r4f-open');
    ls('r4u_mode','flow'); track('open'+(at?' '+at:''));
    $('r4fName').value=(D.firstName+' '+D.lastName).trim(); $('r4fJob').value=D.jobTitle;
    Array.prototype.forEach.call(root.querySelectorAll('#r4fJobs .f-chip'),function(c){ c.classList.toggle('on',c.textContent===D.jobTitle); });
    roleBadge(); jobOk();
    design=null; entered=at||'';
    if(at==='polish'){ design=curTpl()||designs()[0]; if(pages().length) polish(); else { reveal(); } }
    else show('job');
  }
  function close(keep){
    if(!root) return; clearT();
    root.classList.remove('on'); document.documentElement.style.overflow=''; document.documentElement.classList.remove('r4f-open');
    ls('r4u_mode',keep?'flow':'form');
    try{ if(typeof updatePreview==='function') updatePreview(); }catch(e){}
  }
  window.r4uOpenFlow=open;

  /* ── entry on Step 1 + opens by itself for brand-new users ── */
  function hasResume(){ var d=read(); return !!(d.firstName&&(d.experience.length||d.education.length)); }
  var SHOW_STRONGER=false;
  function entry(){
    var s1=$('step1'); if(!s1) return; css();
    var c=$('r4fEntry'), ret=hasResume();
    if(!c){ c=document.createElement('div'); c.id='r4fEntry'; c.setAttribute('role','button'); c.setAttribute('tabindex','0');
      var t=s1.querySelector('.step-title'); if(t&&t.nextSibling) s1.insertBefore(c,t.nextSibling); else s1.insertBefore(c,s1.firstChild);
      c.addEventListener('click',function(){ open(hasResume()?'polish':''); });
      c.addEventListener('keydown',function(e){ if(e.key==='Enter'||e.key===' '){ e.preventDefault(); open(hasResume()?'polish':''); } }); }
    /* "Make it stronger" (people who already have a resume) is hidden for now: set SHOW_STRONGER to bring it back */
    c.style.display=(ret&&!SHOW_STRONGER)?'none':'';
    var sig=ret?'r':'n'; if(c.getAttribute('data-k')===sig) return; c.setAttribute('data-k',sig);
    c.setAttribute('data-track',ret?'Flow: make it stronger':'Flow: start from step 1');
    c.innerHTML=ret?'<span class="r4fe-ico">✨</span><span class="r4fe-tx"><b>Make it stronger</b><span>Answer a few quick questions picked for your job. Each one improves your resume score.</span></span><span class="r4fe-go">Start →</span>'
      :'<span class="r4fe-ico">✨</span><span class="r4fe-tx"><b>Resume in 60 seconds</b><span>Tell us about your work in your own words. AI writes the whole resume, then you polish it with a few taps.</span></span><span class="r4fe-go">Start →</span>';
  }
  function entryCss(){
    if($('r4fEntryCss')) return; var s=document.createElement('style'); s.id='r4fEntryCss'; s.textContent=''
    +'#r4fEntry{display:flex;align-items:center;gap:14px;margin:0 0 16px;padding:14px 16px;border-radius:16px;cursor:pointer;background:linear-gradient(135deg,#fff7ed,#ffedd5);border:1.5px solid #fdba74;box-shadow:0 8px 22px -14px rgba(234,88,12,.55);transition:transform .15s}'
    +'#r4fEntry:hover{transform:translateY(-1px)}#r4fEntry:focus-visible{outline:2px solid #ea580c;outline-offset:2px}'
    +'#r4fEntry .r4fe-ico{flex:0 0 44px;height:44px;border-radius:12px;background:linear-gradient(135deg,#f59e0b,#ea580c);display:grid;place-items:center;font-size:20px}'
    +'#r4fEntry .r4fe-tx{flex:1;min-width:0;display:flex;flex-direction:column;gap:2px;font-size:.86rem;color:#7c2d12;line-height:1.4}'
    +'#r4fEntry .r4fe-tx b{font-size:1.02rem;color:#431407}'
    +'#r4fEntry .r4fe-go{flex:0 0 auto;font-weight:800;font-size:.85rem;padding:9px 14px;border-radius:99px;background:linear-gradient(135deg,#fbbf24,#f59e0b);color:#431407;white-space:nowrap}'
    +'@media(max-width:480px){#r4fEntry .r4fe-go{display:none}}';
    document.head.appendChild(s);
  }
  var autoTried=false;
  /* New visitors land on Basic info → Upload resume (the form shows it first); the 60-second
     builder is no longer opened for them automatically — it stays one tap away via its card. */
  var AUTO_OPEN=false;
  function maybeAuto(){
    if(autoTried) return; var s1=$('step1'); if(!s1||!s1.classList.contains('active')) return;
    autoTried=true;
    if(!AUTO_OPEN) return;
    if(lg('r4u_mode')) return;
    if(lg('_r4uHadAccount')==='1'||lg('_r4uResumeData')||lg('_preSignInDraft')) return;   /* returning users: their saved resume may still be loading */
    var fn=$('firstName'); if(fn&&fn.value.trim()) return;
    if(window._r4uImporting) return;
    try{ if(new URLSearchParams(location.search).get('import')) return; }catch(e){}
    setTimeout(function(){ var f2=$('firstName'); if(f2&&f2.value.trim()) return; if(s1.classList.contains('active')&&!(root&&root.classList.contains('on'))) open(''); },500);
  }
  function init(){
    entryCss(); entry();
    var s1=$('step1'); if(s1){ try{ new MutationObserver(function(){ maybeAuto(); if(s1.classList.contains('active')) entry(); }).observe(s1,{attributes:true,attributeFilter:['class']}); }catch(e){} }
    var old=$('r4yEntry'); if(old) old.remove();
    maybeAuto();
  }
  if(document.readyState==='loading') document.addEventListener('DOMContentLoaded',init); else init();
})();
