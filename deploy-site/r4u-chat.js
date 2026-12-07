/* r4u-chat.js — build your resume by chatting: one question at a time.
   An option alongside the 8-step form (chat is the default for new users on phones).
   Every answer is written straight into the same builder form (via populateFormFromParsed),
   so the form, the preview and the PDF always match. Step chips at the top jump back to
   any section; tapping one of your answers lets you change it. Uses window.R4U_ROLE for
   role-aware chips, skills and AI bullet writing. */
(function(){
  'use strict';
  if(window.__r4uChat) return; window.__r4uChat=1;

  function $(id){ return document.getElementById(id); }
  function esc(s){ return String(s==null?'':s).replace(/[&<>"]/g,function(c){ return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]; }); }
  function lg(k){ try{ return localStorage.getItem(k); }catch(e){ return null; } }
  function ls(k,v){ try{ localStorage.setItem(k,v); }catch(e){} }
  function track(l){ try{ if(window.r4t) window.r4t('c','Chat: '+l); }catch(e){} }
  function stepEvent(n){ try{ if(window.r4t) window.r4t('step','Step '+n); }catch(e){} }
  var isPhone=function(){ return window.matchMedia&&window.matchMedia('(max-width:768px)').matches; };

  /* ── data: read the form, write the form ── */
  function read(){
    var d={}; try{ if(typeof window._collectCloudData==='function') d=window._collectCloudData()||{}; }catch(e){}
    return {
      firstName:d.firstName||'', lastName:d.lastName||'', jobTitle:d.jobTitle||'', email:d.email||'', phone:d.phone||'', location:d.location||'',
      linkedin:d.linkedin||'', github:d.github||'', summary:d.summary||'',
      experience:(d.experience||[]).filter(function(e){ return e&&(e.title||e.co); }).map(function(e){ return {title:e.title||'',co:e.co||'',start:e.start||'',end:e.end||'',bullets:(e.bullets&&e.bullets.length)?e.bullets.slice():[],desc:e.desc||''}; }),
      education:(d.education||[]).filter(function(e){ return e&&(e.deg||e.sch||e.degree); }).map(function(e){ return {degree:e.deg||e.degree||'',school:e.sch||e.school||'',year:e.yr||e.year||'',gpa:e.gpa||''}; }),
      skills:(d.skills||[]).slice(), awards:(d.awards||[]).slice(), customSections:(d.customSections||[]).slice()
    };
  }
  var touched={};
  var TOUCH={name:['firstName','lastName'],title:['jobTitle'],email:['email'],phone:['phone'],city:['location'],
    hasExp:[],expTitle:['experience'],expCo:['experience'],expDates:['experience'],expWork:['experience'],expMore:[],
    degree:['education'],school:['education'],eduYear:['education'],skills:['skills']};
  function write(C){
    try{
      if(typeof populateFormFromParsed!=='function') return;
      var D=read(); for(var k in touched) if(touched[k]) D[k]=C[k];   /* only what the chat changed; everything else stays as the form has it */
      populateFormFromParsed({firstName:D.firstName,lastName:D.lastName,jobTitle:D.jobTitle,email:D.email,phone:D.phone,location:D.location,linkedin:D.linkedin,github:D.github,summary:D.summary,
        experience:D.experience.map(function(e){ return {title:e.title,co:e.co,start:e.start,end:e.end,bullets:e.bullets&&e.bullets.length?e.bullets:undefined,desc:e.bullets&&e.bullets.length?'':e.desc}; }),
        education:D.education, skills:D.skills, awards:D.awards, customSections:D.customSections});
      try{ var jt=$('jobTitle'); if(jt) jt.dispatchEvent(new Event('input',{bubbles:true})); }catch(e){}
      try{ if(typeof markNeedsRegen==='function') markNeedsRegen(); }catch(e){}
    }catch(e){ console.warn('[chat] write failed',e); }
  }
  function touch(qid){ (TOUCH[qid]||[]).forEach(function(k){ touched[k]=1; }); }

  /* ── AI: rough notes → 3 resume bullets (role-aware; the role is attached by r4u-role.js) ── */
  function aiBullets(notes,title,co){
    var p='Turn these rough notes into 3 strong resume bullet points for a "'+(title||'professional')+'"'+(co?' at '+co:'')+'. Start each with an action verb, keep each under 25 words, '
      +'and use ONLY facts from the notes — never invent numbers, tools or employers; where a number would clearly help, use a [X] placeholder. '
      +'Output exactly 3 lines, each starting with "- ", nothing else.\n\nNotes:\n"""'+String(notes).slice(0,1500)+'"""';
    return fetch('/.netlify/functions/generate',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({prompt:p,task:'rewrite'})})
      .then(function(r){ return r.json().then(function(j){ if(!r.ok||!j||!j.text) throw new Error('ai'); return j.text; }); })
      .then(function(t){ return String(t).split('\n').map(function(l){ return l.replace(/^[\s•\-*\d.)]+/,'').trim(); }).filter(function(l){ return l.length>3; }).slice(0,4); });
  }

  /* ── the conversation ── */
  var SECTIONS=[{id:'basics',label:'Basics'},{id:'role',label:'Role'},{id:'exp',label:'Experience'},{id:'edu',label:'Education'},{id:'skills',label:'Skills'},{id:'finish',label:'Finish'}];
  var YEARS=[['Fresher',0],['Under 1 year',0.5],['1–3 years',2],['3–5 years',4],['5–10 years',7],['10+ years',12]];
  var POPULAR=['Software Engineer','Data Analyst','Sales Executive','Accountant','HR Executive','Teacher','Civil Engineer','Customer Support','Product Manager','Graphic Designer','Nurse','Fresher / Student'];
  var DEGREES={fresher:['B.Tech','B.Com','BBA','B.Sc','BA','BCA','Diploma','12th'],other:['B.Tech','MBA','B.Com','M.Tech','B.Sc','MCA','BBA','CA']};

  var D=null, Q=null, cur=null, edits=0, expIdx=-1, pending=null;
  function role(){ return window.R4U_ROLE?window.R4U_ROLE.profile(D.jobTitle,window.__r4uChatYears):null; }
  function first(){ return (D.firstName||'').split(' ')[0]; }
  function isFresher(){ return window.__r4uChatYears===0; }

  var QUESTIONS=[
    {id:'name',sec:'basics',ask:function(){ return 'Hi! 👋 I’ll build your resume with you — one quick question at a time. You can jump back to any part using the steps above.<br><br>First, what’s your <b>full name</b>?'; },
      type:'text',ph:'e.g. Priya Sharma',val:function(){ return (D.firstName+' '+D.lastName).trim(); },
      check:function(v){ return v.trim().length>=2?'':'Please type your name.'; },
      save:function(v){ var p=v.trim().replace(/\s+/g,' ').split(' '); D.firstName=p.shift()||''; D.lastName=p.join(' '); }},
    {id:'title',sec:'role',ask:function(){ return 'Nice to meet you, '+esc(first())+'! Which <b>job</b> are you applying for?'; },
      type:'text',ph:'e.g. Sales Executive',chips:function(){ return POPULAR; },val:function(){ return D.jobTitle; },
      check:function(v){ return v.trim().length>=2?'':'Please type the job title you want.'; },
      save:function(v){ D.jobTitle=v.trim().replace(/^fresher \/ student$/i,'Fresher'); },
      after:function(){ var p=role(); return p&&p.family!=='general'?'Great — I’ll tailor your resume for <b>'+esc(p.label)+'</b>: the template, the wording and the skills recruiters look for. 🎯':''; }},
    {id:'years',sec:'role',ask:function(){ return 'How much <b>work experience</b> do you have?'; },
      type:'chips',chips:function(){ return YEARS.map(function(y){ return y[0]; }); },
      val:function(){ var y=window.__r4uChatYears; if(y==null) return ''; var m=YEARS.filter(function(x){ return x[1]===y; })[0]; return m?m[0]:''; },
      save:function(v){ var m=YEARS.filter(function(x){ return x[0]===v; })[0]; window.__r4uChatYears=m?m[1]:null; try{ sessionStorage.setItem('r4uChatYears',String(window.__r4uChatYears)); }catch(e){} }},
    {id:'email',sec:'basics',ask:function(){ return 'What <b>email</b> should recruiters use?'; },type:'email',ph:'name@example.com',val:function(){ return D.email; },
      check:function(v){ return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v.trim())?'':'That doesn’t look like an email — please check it.'; },save:function(v){ D.email=v.trim(); }},
    {id:'phone',sec:'basics',ask:function(){ return 'Your <b>phone number</b>? (optional)'; },type:'tel',ph:'+91 98765 43210',skip:true,val:function(){ return D.phone; },
      check:function(v){ return !v.trim()||/\d{8,}/.test(v.replace(/\D/g,''))?'':'Please type a valid phone number, or tap Skip.'; },save:function(v){ D.phone=v.trim(); }},
    {id:'city',sec:'basics',ask:function(){ return 'Which <b>city</b> are you in?'; },type:'text',ph:'e.g. Pune, India',skip:true,
      chips:function(){ return ['Bengaluru','Mumbai','Delhi NCR','Pune','Hyderabad','Chennai','Kolkata']; },val:function(){ return D.location; },save:function(v){ D.location=v.trim(); }},
    /* experience loop */
    {id:'hasExp',sec:'exp',when:function(){ return isFresher()&&!D.experience.length; },ask:function(){ return 'Have you done any <b>internship or part-time work</b>?'; },
      type:'chips',chips:function(){ return ['Yes','No']; },save:function(v){ pending={hasExp:v==='Yes'}; }},
    {id:'expTitle',sec:'exp',when:function(){ return !(pending&&pending.hasExp===false); },
      ask:function(){ return expIdx>0?'What was your <b>job title</b> there?':isFresher()?'What was your <b>role</b>? (e.g. Marketing Intern)':'What is your <b>current or latest job title</b>?'; },
      type:'text',ph:'e.g. Sales Executive',chips:function(){ return D.jobTitle&&!isFresher()?[D.jobTitle]:[]; },
      val:function(){ var e=D.experience[expIdx]; return e?e.title:''; },
      check:function(v){ return v.trim()?'':'Please type the job title.'; },
      save:function(v){ if(expIdx<0||!D.experience[expIdx]){ D.experience.unshift({title:'',co:'',start:'',end:'',bullets:[]}); expIdx=0; } D.experience[expIdx].title=v.trim(); }},
    {id:'expCo',sec:'exp',when:function(){ return expIdx>=0; },ask:function(){ return 'Which <b>company</b>?'; },type:'text',ph:'e.g. Infosys',
      val:function(){ var e=D.experience[expIdx]; return e?e.co:''; },check:function(v){ return v.trim()?'':'Please type the company name.'; },save:function(v){ D.experience[expIdx].co=v.trim(); }},
    {id:'expDates',sec:'exp',when:function(){ return expIdx>=0; },ask:function(){ return 'When did you work there? Type it like <b>Jan 2022 – Present</b>.'; },type:'text',ph:'Jan 2022 – Present',
      chips:function(){ var y=new Date().getFullYear(); return [(y-1)+' – Present',(y-2)+' – Present',(y-3)+' – '+(y-1)]; },
      val:function(){ var e=D.experience[expIdx]; return e&&(e.start||e.end)?(e.start+' – '+e.end):''; },
      check:function(v){ return /\d{4}/.test(v)?'':'Please include the year, e.g. Jan 2022 – Present.'; },
      save:function(v){ var p=v.split(/\s*(?:–|—|-|to)\s*/i); D.experience[expIdx].start=(p[0]||'').trim(); D.experience[expIdx].end=(p[1]||'Present').trim(); }},
    {id:'expWork',sec:'exp',when:function(){ return expIdx>=0; },
      ask:function(){ return 'In a few words, <b>what did you do there</b>? Rough notes are fine — I’ll turn them into strong bullet points.'; },
      type:'textarea',ph:'e.g. handled 40 clients, made weekly sales reports, trained 2 new joiners',
      val:function(){ var e=D.experience[expIdx]; return e&&e.bullets&&e.bullets.length?e.bullets.join('\n'):''; },
      check:function(v){ return v.trim().length>=8?'':'Tell me a little more — a few words is enough.'; },
      save:function(v){ D.experience[expIdx].bullets=v.split(/\n+/).map(function(s){ return s.replace(/^[\s•\-*]+/,'').trim(); }).filter(Boolean); },
      polish:true},
    {id:'expMore',sec:'exp',when:function(){ return expIdx>=0; },ask:function(){ return 'Got it ✅ Do you want to add <b>another job</b>?'; },type:'chips',
      chips:function(){ return ['Add another job','No, continue']; },save:function(v){ pending={more:v==='Add another job'}; }},
    /* education */
    {id:'degree',sec:'edu',ask:function(){ return 'Now your <b>education</b>. What is your highest qualification?'; },type:'text',ph:'e.g. B.Tech Computer Science',
      chips:function(){ return isFresher()?DEGREES.fresher:DEGREES.other; },val:function(){ var e=D.education[0]; return e?e.degree:''; },
      check:function(v){ return v.trim()?'':'Please type your qualification.'; },
      save:function(v){ if(!D.education[0]) D.education.unshift({degree:'',school:'',year:'',gpa:''}); D.education[0].degree=v.trim(); }},
    {id:'school',sec:'edu',ask:function(){ return 'From which <b>college or school</b>?'; },type:'text',ph:'e.g. Pune University',val:function(){ var e=D.education[0]; return e?e.school:''; },
      check:function(v){ return v.trim()?'':'Please type the college or school name.'; },save:function(v){ D.education[0].school=v.trim(); }},
    {id:'eduYear',sec:'edu',ask:function(){ return 'Year of passing? (or expected year)'; },type:'text',ph:'e.g. 2024',skip:true,
      chips:function(){ var y=new Date().getFullYear(); return [String(y+1),String(y),String(y-1),String(y-2)]; },val:function(){ var e=D.education[0]; return e?e.year:''; },
      check:function(v){ return !v.trim()||/\d{4}/.test(v)?'':'Please type a year like 2024.'; },save:function(v){ D.education[0].year=v.trim(); }},
    /* skills */
    {id:'skills',sec:'skills',ask:function(){ var p=role(); return 'Last part — your <b>skills</b>. Tap the ones you have'+(p&&p.skills.length?' (these are what recruiters for '+esc(p.label)+' look for)':'')+', and type any others.'; },
      type:'multi',ph:'Type more, separated by commas',
      chips:function(){ var p=role(); var base=(p&&p.skills.length?p.skills:['Communication','MS Office','Team Work','Problem Solving','Time Management','Leadership','Excel','English']); return base.concat(D.skills.filter(function(s){ return base.indexOf(s)<0; })); },
      val:function(){ return D.skills.join(', '); },
      check:function(v){ return v.trim()?'':'Pick at least one skill.'; },
      save:function(v){ var seen={}; D.skills=v.split(/\s*,\s*/).map(function(s){ return s.trim(); }).filter(function(s){ var k=s.toLowerCase(); if(!s||seen[k]) return false; seen[k]=1; return true; }); }},
    {id:'finish',sec:'finish',ask:function(){ var p=role(); return 'All set, '+esc(first())+'! 🎉 I’ve filled in your resume'+(p&&p.family!=='general'?' for <b>'+esc(p.label)+'</b>':'')+'. Tap <b>Generate my resume</b> — the AI will write your summary and polish everything. You can still change anything after.'; },
      type:'final'}
  ];
  var ORDER=QUESTIONS.map(function(q){ return q.id; });
  function qById(id){ return QUESTIONS.filter(function(q){ return q.id===id; })[0]; }

  /* ── UI ── */
  function css(){
    var s=document.createElement('style'); s.textContent=''
    +'#r4uChat{position:fixed;inset:0;z-index:8500;display:none;align-items:stretch;justify-content:center;background:rgba(28,25,23,.45)}'
    +'#r4uChat.on{display:flex!important;justify-content:center!important}'
    +'#r4uChat .r4x-pan{position:relative;display:flex;flex-direction:column;width:100%;max-width:620px;height:100%;margin:0 auto;background:#faf7f2;overflow:hidden}'
    +'@media(min-width:769px){#r4uChat{align-items:center;padding:24px}#r4uChat .r4x-pan{height:min(820px,92vh);border-radius:20px;box-shadow:0 30px 80px -20px rgba(0,0,0,.45)}}'
    +'#r4uChat .r4x-top{background:#fff;border-bottom:1px solid #eee6da;padding:10px 12px 8px;padding-top:max(10px,env(safe-area-inset-top))}'
    +'#r4uChat .r4x-bar{display:flex;align-items:center;gap:10px}'
    +'#r4uChat .r4x-av{width:34px;height:34px;border-radius:10px;background:linear-gradient(135deg,#fbbf24,#ea580c);color:#fff;font-weight:900;display:grid;place-items:center;font-size:.8rem;flex:0 0 34px}'
    +'#r4uChat .r4x-ttl{flex:1;min-width:0}#r4uChat .r4x-ttl b{display:block;font-size:.95rem;color:#1c1917}#r4uChat .r4x-ttl span{font-size:.72rem;color:#78716c}'
    +'#r4uChat .r4x-x{flex:0 0 auto;font:inherit;font-size:.78rem;font-weight:700;border:1px solid #e7e5e4;background:#fff;color:#44403c;border-radius:9px;padding:7px 10px;cursor:pointer;white-space:nowrap}'
    +'#r4uChat .r4x-steps{display:flex;gap:6px;overflow-x:auto;margin-top:9px;padding-bottom:2px;scrollbar-width:none}#r4uChat .r4x-steps::-webkit-scrollbar{display:none}'
    +'#r4uChat .r4x-st{flex:0 0 auto;font:inherit;font-size:.72rem;font-weight:700;padding:5px 10px;border-radius:999px;border:1px solid #e7e5e4;background:#fafaf9;color:#78716c;cursor:pointer;white-space:nowrap}'
    +'#r4uChat .r4x-st.done{background:#ecfdf5;border-color:#a7f3d0;color:#047857}#r4uChat .r4x-st.cur{background:#fff7ed;border-color:#fb923c;color:#9a3412}'
    +'#r4uChat .r4x-msgs{flex:1;overflow-y:auto;padding:14px 12px 8px;display:flex;flex-direction:column;gap:8px;-webkit-overflow-scrolling:touch}'
    +'#r4uChat .r4x-m{max-width:86%;padding:9px 12px;border-radius:14px;font-size:.9rem;line-height:1.45;color:#1c1917;word-wrap:break-word}'
    +'#r4uChat .r4x-b{align-self:flex-start;background:#fff;border:1px solid #eee6da;border-top-left-radius:4px}'
    +'#r4uChat .r4x-u{align-self:flex-end;background:#fde7c8;border-top-right-radius:4px;cursor:pointer;white-space:pre-wrap}'
    +'#r4uChat .r4x-u:after{content:" ✎";font-size:.7rem;color:#b45309;opacity:.7}'
    +'#r4uChat .r4x-b ul{margin:6px 0 2px 18px;padding:0}#r4uChat .r4x-b li{margin:3px 0}'
    +'#r4uChat .r4x-acts{display:flex;flex-wrap:wrap;gap:6px;margin-top:8px}'
    +'#r4uChat .r4x-acts button{font:inherit;font-size:.78rem;font-weight:700;padding:7px 11px;border-radius:9px;border:1px solid #fdba74;background:#fff7ed;color:#9a3412;cursor:pointer}'
    +'#r4uChat .r4x-acts button.pri{background:linear-gradient(135deg,#fbbf24,#f59e0b);border-color:#f59e0b;color:#431407}'
    +'#r4uChat .r4x-typing{align-self:flex-start;color:#a8a29e;font-size:.8rem;padding:4px 8px}'
    +'#r4uChat .r4x-in{background:#fff;border-top:1px solid #eee6da;padding:8px 10px;padding-bottom:max(8px,env(safe-area-inset-bottom))}'
    +'#r4uChat .r4x-chips{display:flex;gap:6px;overflow-x:auto;padding:2px 0 8px;scrollbar-width:none}#r4uChat .r4x-chips::-webkit-scrollbar{display:none}'
    +'#r4uChat .r4x-chips.wrap{flex-wrap:wrap;overflow:visible;max-height:150px;overflow-y:auto}'
    +'#r4uChat .r4x-chip{flex:0 0 auto;font:inherit;font-size:.8rem;font-weight:600;padding:7px 11px;border-radius:999px;border:1px solid #e7e5e4;background:#fafaf9;color:#292524;cursor:pointer;white-space:nowrap}'
    +'#r4uChat .r4x-chip.sel{background:#fff7ed;border-color:#fb923c;color:#9a3412}'
    +'#r4uChat .r4x-row{display:flex;gap:8px;align-items:flex-end}'
    +'#r4uChat .r4x-row textarea{flex:1;min-width:0;font:inherit;font-size:16px;line-height:1.4;padding:10px 12px;border:1.5px solid #e7e5e4;border-radius:14px;resize:none;max-height:120px;color:#1c1917;background:#fff}'
    +'#r4uChat .r4x-row textarea:focus{outline:none;border-color:#f59e0b}'
    +'#r4uChat .r4x-send{flex:0 0 44px;height:44px;border-radius:50%;border:0;background:linear-gradient(135deg,#fbbf24,#ea580c);color:#fff;font-size:1.1rem;cursor:pointer}'
    +'#r4uChat .r4x-skip{font:inherit;font-size:.78rem;font-weight:700;border:0;background:none;color:#78716c;padding:6px 4px;cursor:pointer}'
    +'#r4uChat .r4x-err{color:#b91c1c;font-size:.76rem;margin:0 0 6px 4px;min-height:0}'
    +'#r4uChat .r4x-final{display:flex;flex-direction:column;gap:8px}'
    +'#r4uChat .r4x-final .pri{font:inherit;font-size:1rem;font-weight:800;padding:13px;border-radius:14px;border:0;background:linear-gradient(135deg,#fbbf24,#f59e0b);color:#431407;cursor:pointer}'
    +'#r4uChat .r4x-final .sec{font:inherit;font-size:.84rem;font-weight:700;padding:10px;border-radius:12px;border:1px solid #e7e5e4;background:#fff;color:#44403c;cursor:pointer}'
    +'.r4c-entry{display:flex;align-items:center;gap:10px;margin:0 0 14px;padding:11px 13px;border-radius:14px;background:linear-gradient(135deg,#fff7ed,#fffbeb);border:1px solid #fed7aa}'
    +'.r4c-entry .t{flex:1;min-width:0;font-size:.82rem;color:#7c2d12;line-height:1.35}.r4c-entry .t b{display:block;font-size:.9rem;color:#431407}'
    +'.r4c-entry button{font:inherit;font-size:.82rem;font-weight:800;padding:9px 13px;border-radius:11px;border:0;background:linear-gradient(135deg,#fbbf24,#f59e0b);color:#431407;cursor:pointer;white-space:nowrap}';
    document.head.appendChild(s);
  }
  var root, msgs, chipsEl, ta, errEl, stepsEl, skipBtn, sendBtn, rowEl;
  var cssDone=false;
  function build(){
    if(!cssDone){ css(); cssDone=true; }
    root=document.createElement('div'); root.id='r4uChat'; root.setAttribute('role','dialog'); root.setAttribute('aria-modal','true'); root.setAttribute('aria-label','Build your resume by chat');
    root.innerHTML='<div class="r4x-pan"><div class="r4x-top"><div class="r4x-bar"><span class="r4x-av">R4u</span><span class="r4x-ttl"><b>Resume chat</b><span>One question at a time</span></span>'
      +'<button type="button" class="r4x-x" id="r4xForm" data-track="Chat: switch to form">📝 Form view</button></div><div class="r4x-steps" id="r4xSteps"></div></div>'
      +'<div class="r4x-msgs" id="r4xMsgs" aria-live="polite"></div>'
      +'<div class="r4x-in"><div class="r4x-err" id="r4xErr"></div><div class="r4x-chips" id="r4xChips"></div>'
      +'<div class="r4x-row" id="r4xRow"><textarea id="r4xText" rows="1" placeholder="Type your answer…"></textarea><button type="button" class="r4x-send" id="r4xSend" aria-label="Send">➤</button></div>'
      +'<div style="display:flex;justify-content:space-between;align-items:center"><button type="button" class="r4x-skip" id="r4xSkip">Skip</button><button type="button" class="r4x-skip" id="r4xPrev">↩ Previous question</button></div></div></div>';
    document.body.appendChild(root);
    msgs=$('r4xMsgs'); chipsEl=$('r4xChips'); ta=$('r4xText'); errEl=$('r4xErr'); stepsEl=$('r4xSteps'); skipBtn=$('r4xSkip'); sendBtn=$('r4xSend'); rowEl=$('r4xRow');
    $('r4xForm').addEventListener('click',function(){ close(); track('switch to form'); });
    sendBtn.addEventListener('click',function(){ submit(ta.value); });
    ta.addEventListener('keydown',function(e){ if(e.key==='Enter'&&!e.shiftKey&&cur&&cur.type!=='textarea'){ e.preventDefault(); submit(ta.value); } });
    ta.addEventListener('input',function(){ ta.style.height='auto'; ta.style.height=Math.min(120,ta.scrollHeight)+'px'; errEl.textContent=''; });
    skipBtn.addEventListener('click',function(){ if(cur&&cur.skip) submit('',true); });
    $('r4xPrev').addEventListener('click',prev);
    document.addEventListener('keydown',function(e){ if(e.key==='Escape'&&root.classList.contains('on')) close(); });
    /* keep the input above the phone keyboard */
    if(window.visualViewport){ var fit=function(){ if(!root.classList.contains('on')) return; var vv=window.visualViewport; root.style.height=vv.height+'px'; root.style.top=vv.offsetTop+'px'; msgs.scrollTop=msgs.scrollHeight; };
      window.visualViewport.addEventListener('resize',fit); window.visualViewport.addEventListener('scroll',fit); }
  }
  function scroll(){ setTimeout(function(){ msgs.scrollTop=msgs.scrollHeight; },30); }
  function bot(html){ if(!html) return null; var m=document.createElement('div'); m.className='r4x-m r4x-b'; m.innerHTML=html; msgs.appendChild(m); scroll(); return m; }
  function me(text,qid){ var m=document.createElement('div'); m.className='r4x-m r4x-u'; m.textContent=text||'(skipped)'; m.title='Tap to change'; m.setAttribute('data-q',qid); m.setAttribute('data-x',String(expIdx));
    m.addEventListener('click',function(){ var x=+m.getAttribute('data-x'); if(!isNaN(x)) expIdx=x; ask(qById(qid),true); track('edit answer'); }); msgs.appendChild(m); scroll(); }
  function stepsUi(){
    var done={basics:!!(D.firstName&&D.email),role:!!(D.jobTitle&&window.__r4uChatYears!=null),exp:D.experience.length>0||(pending&&pending.hasExp===false),edu:D.education.length>0&&!!D.education[0].degree,skills:D.skills.length>0,finish:false};
    stepsEl.innerHTML=SECTIONS.map(function(s){ return '<button type="button" class="r4x-st'+(cur&&cur.sec===s.id?' cur':done[s.id]?' done':'')+'" data-s="'+s.id+'">'+(done[s.id]&&!(cur&&cur.sec===s.id)?'✓ ':'')+s.label+'</button>'; }).join('');
    Array.prototype.forEach.call(stepsEl.querySelectorAll('.r4x-st'),function(b){ b.addEventListener('click',function(){ jump(b.getAttribute('data-s')); }); });
    var c=stepsEl.querySelector('.cur'); if(c) try{ stepsEl.scrollLeft=Math.max(0,c.offsetLeft-(stepsEl.clientWidth-c.offsetWidth)/2); }catch(e){}
  }
  function jump(sec){
    track('jump '+sec);
    if(sec==='exp'){ expIdx=D.experience.length?0:-1; pending=null; }
    var q=QUESTIONS.filter(function(x){ return x.sec===sec&&(!x.when||x.when()); })[0]||QUESTIONS.filter(function(x){ return x.sec===sec; })[0];
    if(sec==='exp'&&D.experience.length){ bot('Your experience so far: '+D.experience.map(function(e,i){ return '<b>'+esc(e.title||'?')+'</b>'+(e.co?' at '+esc(e.co):''); }).join(', ')+'. Let’s review your latest job — keep any answer by tapping it.'); }
    ask(q,true);
  }

  var revisitMode=false;
  function firstGap(){
    for(var k=0;k<ORDER.length;k++){ var q=qById(ORDER[k]); if(q.type==='final') return null; if(q.when&&!q.when()) continue;
      if(q.id==='hasExp'||q.id==='expMore') continue; if(q.type==='chips'&&q.id!=='years') continue;
      var v=q.val?q.val():''; if(!v&&!q.skip) return q; }
    return null;
  }
  function ask(q,revisit){
    if(!q) return;
    if(revisit) revisitMode=true;
    Array.prototype.forEach.call(msgs.querySelectorAll('.r4x-final'),function(f){ f.remove(); });   /* an older 'Generate' block is out of date */
    cur=q; errEl.textContent=''; stepsUi();
    var secStep={basics:1,role:1,exp:2,edu:5,skills:6,finish:8}[q.sec]; if(secStep) stepEvent(secStep);
    if(q.type==='final'){ finalUi(); return; }
    bot(q.ask());
    var v=q.val?q.val():'';
    chipsEl.innerHTML=''; chipsEl.className='r4x-chips'+(q.type==='multi'?' wrap':'');
    var chips=q.chips?q.chips():[];
    if(q.type==='multi'){
      var sel={}; String(v||'').split(/\s*,\s*/).filter(Boolean).forEach(function(s){ sel[s.toLowerCase()]=1; });
      chips.forEach(function(c){ var b=document.createElement('button'); b.type='button'; b.className='r4x-chip'+(sel[c.toLowerCase()]?' sel':''); b.textContent=c; b.addEventListener('click',function(){ b.classList.toggle('sel'); }); chipsEl.appendChild(b); });
      ta.value=''; ta.placeholder=q.ph||'';
    } else {
      if(v&&revisit) chips=[v].concat(chips.filter(function(c){ return c!==v; }));
      chips.forEach(function(c,i){ var b=document.createElement('button'); b.type='button'; b.className='r4x-chip'+(revisit&&v&&i===0?' sel':''); b.textContent=(revisit&&v&&i===0&&q.type!=='chips'?'Keep: ':'')+c; b.addEventListener('click',function(){ submit(c); }); chipsEl.appendChild(b); });
      ta.value=q.type==='chips'?'':(revisit&&v&&q.type==='textarea'?v:''); ta.placeholder=q.ph||'Type your answer…';
    }
    rowEl.style.display=q.type==='chips'?'none':'flex';
    skipBtn.style.visibility=q.skip?'visible':'hidden';
    ta.style.height='auto';
    if(q.type!=='chips'&&!isPhone()) setTimeout(function(){ try{ ta.focus(); }catch(e){} },80);
  }
  function submit(raw,skipped){
    var q=cur; if(!q||q.type==='final') return;
    var v=String(raw==null?'':raw);
    if(q.type==='multi'){ var picked=Array.prototype.map.call(chipsEl.querySelectorAll('.r4x-chip.sel'),function(b){ return b.textContent; }); v=picked.concat(v.split(/\s*,\s*/).filter(Boolean)).join(', '); }
    if(!skipped&&q.check){ var e=q.check(v); if(e){ errEl.textContent=e; return; } }
    me(skipped?'':(q.type==='multi'?v:v.trim()),q.id);
    q.save(v); touch(q.id); write(D); edits++;
    chipsEl.innerHTML=''; ta.value='';
    if(q.polish&&!skipped){ polish(q); return; }
    var after=q.after?q.after():''; if(after) bot(after);
    next(q);
  }
  function polish(q){
    var e=D.experience[expIdx]; if(!e) return next(q);
    var notes=(e.bullets||[]).join('\n'); var typing=bot('<span class="r4x-typing">✨ Writing strong bullet points…</span>');
    rowEl.style.display='none'; skipBtn.style.visibility='hidden';
    aiBullets(notes,e.title,e.co).then(function(lines){
      if(typing) typing.remove(); if(!lines.length) throw new Error('empty');
      var m=bot('Here’s how that reads on a resume:<ul>'+lines.map(function(l){ return '<li>'+esc(l)+'</li>'; }).join('')+'</ul><div class="r4x-acts"><button type="button" class="pri" data-a="use">✓ Use these</button><button type="button" data-a="again">↻ Try again</button><button type="button" data-a="mine">Keep my words</button></div>');
      m.querySelector('[data-a="use"]').addEventListener('click',function(){ disable(m); e.bullets=lines; touch('expWork'); write(D); me('Use these','expWork'); track('bullets used'); try{ if(window.r4t) window.r4t('ai_apply','chat bullets'); }catch(_){} next(q); });
      m.querySelector('[data-a="again"]').addEventListener('click',function(){ disable(m); polish(q); });
      m.querySelector('[data-a="mine"]').addEventListener('click',function(){ disable(m); me('Keep my words','expWork'); next(q); });
    }).catch(function(){ if(typing) typing.remove(); bot('I couldn’t reach the AI just now, so I kept your words — you can polish them later with “Generate Bullets”.'); next(q); });
  }
  function disable(m){ Array.prototype.forEach.call(m.querySelectorAll('button'),function(b){ b.disabled=true; b.style.opacity='.55'; }); }
  function next(q){
    var i=ORDER.indexOf(q.id), id;
    /* after changing an earlier answer: finish that section, then go back to where they left off */
    if(revisitMode&&q.sec!=='exp'){
      for(var r=i+1;r<ORDER.length;r++){ var rq=qById(ORDER[r]); if(rq.sec!==q.sec) break; if(!rq.when||rq.when()) return ask(rq,true); }
      revisitMode=false; var g=firstGap(); if(g){ bot('Updated ✅ Let’s carry on.'); return ask(g); } bot('Updated ✅'); return ask(qById('finish'));
    }
    if(q.id==='hasExp'){ if(pending&&pending.hasExp===false){ return ask(qById('degree')); } expIdx=-1; }
    if(q.id==='expMore'){ var more=pending&&pending.more; pending=null; if(more){ D.experience.push({title:'',co:'',start:'',end:'',bullets:[]}); expIdx=D.experience.length-1; bot('Okay, tell me about the previous job.'); return ask(qById('expTitle')); }
      if(revisitMode){ revisitMode=false; var g2=firstGap(); return ask(g2||qById('finish')); } return ask(qById('degree')); }
    for(var k=i+1;k<ORDER.length;k++){ var nq=qById(ORDER[k]); if(!nq.when||nq.when()){ id=nq.id; break; } }
    ask(qById(id||'finish'));
  }
  function prev(){
    if(!cur) return; var i=ORDER.indexOf(cur.id);
    for(var k=i-1;k>=0;k--){ var pq=qById(ORDER[k]); if(!pq.when||pq.when()){ track('previous'); return ask(pq,true); } }
  }
  function finalUi(){
    bot(cur.ask()); chipsEl.innerHTML=''; rowEl.style.display='none'; skipBtn.style.visibility='hidden';
    var m=document.createElement('div'); m.className='r4x-final';
    m.innerHTML='<button type="button" class="pri" data-track="Chat: generate">✨ Generate my resume</button><button type="button" class="sec" data-track="Chat: add more in form">Add more (awards, projects) in the form</button>';
    msgs.appendChild(m); scroll();
    m.querySelector('.pri').addEventListener('click',function(){ write(D); close(true); try{ goToStep(8); }catch(e){} setTimeout(function(){ try{ if(typeof generateResume==='function') generateResume(); }catch(e){} },350); });
    m.querySelector('.sec').addEventListener('click',function(){ write(D); close(true); try{ goToStep(3); }catch(e){} });
  }

  /* ── open / close ── */
  function open(){
    if(!root) build();
    D=read(); touched={}; pending=null; expIdx=D.experience.length?0:-1;
    try{ var y=sessionStorage.getItem('r4uChatYears'); if(y!==null&&y!=='null'&&y!=='') window.__r4uChatYears=+y; }catch(e){}
    if(window.__r4uChatYears==null&&D.experience.length&&window.R4U_ROLE){ var yy=window.R4U_ROLE.yearsOf(D.experience); if(yy!=null) window.__r4uChatYears=yy<1?0.5:yy<3?2:yy<5?4:yy<10?7:12; }
    msgs.innerHTML=''; root.classList.add('on'); document.documentElement.style.overflow='hidden';
    ls('r4u_mode','chat'); track('open');
    /* continue where the form left off */
    revisitMode=false; var gap=firstGap();
    if(D.firstName&&gap&&gap.id!=='name'){ bot('Welcome back, '+esc(first())+'! I’ve kept everything you’ve filled in. Let’s continue — tap any step above to change something.'); ask(gap); }
    else if(D.firstName&&!gap){ bot('Welcome back, '+esc(first())+'! Your resume details are all filled in. Tap any step above to change something, or generate now.'); ask(qById('finish')); }
    else ask(qById('name'));
  }
  function close(keep){
    if(!root) return; root.classList.remove('on'); document.documentElement.style.overflow=''; root.style.height=''; root.style.top='';
    if(!keep) ls('r4u_mode','form');
    try{ if(typeof updatePreview==='function') updatePreview(); }catch(e){}
  }
  window.r4uOpenChat=open;

  /* ── entry points: a card on Step 1, and chat by default for new users on phones ── */
  function entry(){
    var s1=$('step1'); if(!s1||$('r4cEntry')) return;
    if(!cssDone){ css(); cssDone=true; }
    var c=document.createElement('div'); c.id='r4cEntry'; c.className='r4c-entry';
    c.innerHTML='<span class="t"><b>💬 Prefer to chat?</b>Answer one question at a time — I’ll fill this form and tailor it to your role.</span><button type="button" data-track="Chat: start from step 1">Start chat</button>';
    var title=s1.querySelector('.step-title'); if(title&&title.nextSibling) s1.insertBefore(c,title.nextSibling); else s1.insertBefore(c,s1.firstChild);
    c.querySelector('button').addEventListener('click',open);
  }
  var autoTried=false;
  function maybeAuto(){
    if(autoTried) return; var s1=$('step1'); if(!s1||!s1.classList.contains('active')) return;
    autoTried=true;
    if(!isPhone()||lg('r4u_mode')) return;
    if(lg('_r4uHadAccount')==='1'||lg('_r4uResumeData')||lg('_preSignInDraft')) return;   /* returning users: their saved resume may still be loading */
    var fn=$('firstName'); if(fn&&fn.value.trim()) return;               /* already has data (restored / uploaded) */
    if(window._r4uImporting) return;
    try{ if(new URLSearchParams(location.search).get('import')) return; }catch(e){}
    setTimeout(function(){ var fn2=$('firstName'); if(fn2&&fn2.value.trim()) return; if(s1.classList.contains('active')) open(); },500);
  }
  function init(){
    entry();
    var s1=$('step1'); if(s1){ try{ new MutationObserver(maybeAuto).observe(s1,{attributes:true,attributeFilter:['class']}); }catch(e){} }
    maybeAuto();
  }
  if(document.readyState==='loading') document.addEventListener('DOMContentLoaded',init); else init();
})();
