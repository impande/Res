/* r4u-chat.js — "Build it by chatting": the resume builds itself on screen while you answer.
   • Live mini resume above the chat (beside it on wide screens) — every answer appears in it, glowing
   • Mostly taps: role-specific achievements to tick, numbers picked from chips; 🎤 voice where supported
   • Strength meter + progress, a little celebration at the end, then Generate
   • Section chips at the top jump to any part; tap one of your answers to change that part
   Writes into the same builder form (only the fields the chat changed), so the form, preview and PDF match.
   An option alongside the 8-step form; the default for brand-new users on phones. Uses window.R4U_ROLE. */
(function(){
  'use strict';
  if(window.__r4uChat2) return; window.__r4uChat2=1;

  var $=function(id){ return document.getElementById(id); };
  function esc(s){ return String(s==null?'':s).replace(/[&<>"]/g,function(c){ return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]; }); }
  function lg(k){ try{ return localStorage.getItem(k); }catch(e){ return null; } }
  function ls(k,v){ try{ localStorage.setItem(k,v); }catch(e){} }
  function track(l){ try{ if(window.r4t) window.r4t('c','Chat: '+l); }catch(e){} }
  function stepEvent(n){ try{ if(window.r4t) window.r4t('step','Step '+n); }catch(e){} }
  var wide=function(){ return window.matchMedia&&window.matchMedia('(min-width:900px)').matches; };
  var phone=function(){ return window.matchMedia&&window.matchMedia('(max-width:768px)').matches; };
  var reduced=function(){ return window.matchMedia&&window.matchMedia('(prefers-reduced-motion: reduce)').matches; };
  var YEAR=new Date().getFullYear();

  /* ── role achievements: tap what's true, pick a number, get a bullet ── */
  var ACH={
    sales:[['Met or beat my sales target','What % of your target did you reach?',['100%','110%','120%','150%+'],'Achieved {n} of the annual sales target'],
      ['Brought in new clients','How many new clients?',['5+','10+','25+','50+'],'Brought in {n} new clients through prospecting and follow-ups'],
      ['Grew revenue','By how much did revenue grow?',['10%','20%','30%','50%+'],'Grew revenue from assigned accounts by {n}'],
      ['Managed key accounts','How many accounts?',['5+','10+','20+','50+'],'Managed {n} key accounts, building long-term relationships'],
      ['Ran campaigns or promotions','How many people did they reach?',['1,000+','10,000+','50,000+','1 lakh+'],'Ran campaigns that reached {n} people'],
      ['Trained new team members','How many people?',['2+','5+','10+'],'Trained {n} new team members on the sales process']],
    tech:[['Built features or apps','How many people use them?',['1,000+','10,000+','1 lakh+','10 lakh+'],'Built and shipped features used by {n} users'],
      ['Made the product faster','How much faster?',['20%','40%','2x','5x'],'Improved performance by {n} through code and query optimisation'],
      ['Automated manual work','Hours saved every week?',['5+','10+','20+','40+'],'Automated manual processes, saving {n} hours a week'],
      ['Fixed bugs and improved quality','How many issues?',['20+','50+','100+','200+'],'Resolved {n} bugs and production issues'],
      ['Worked with cloud / DevOps','Which one?',['AWS','Azure','Google Cloud','Docker / Kubernetes'],'Deployed and maintained services on {n}'],
      ['Mentored juniors or reviewed code','How many people?',['2+','5+','10+'],'Mentored {n} developers and reviewed code for quality']],
    data:[['Built dashboards or reports','Who used them?',['My team','Managers','Leadership','Clients'],'Built dashboards and reports used by {n} for weekly decisions'],
      ['Worked with large data','How big?',['1 lakh+ rows','10 lakh+ rows','1 crore+ rows','Big data'],'Analysed {n} to find trends and opportunities'],
      ['Saved time with automation','Hours saved every week?',['5+','10+','20+'],'Automated reporting in Python/SQL, saving {n} hours a week'],
      ['Built a prediction model','How accurate?',['75%+','85%+','90%+','95%+'],'Built a model that predicts outcomes with {n} accuracy'],
      ['Insights that changed results','Which metric improved, and by how much?',['5%','10%','20%','30%+'],'Shared insights that improved a key metric by {n}']],
    product:[['Launched a product or feature','How many users?',['1,000+','10,000+','1 lakh+','10 lakh+'],'Launched a product feature from idea to release, reaching {n} users'],
      ['Grew a key metric','By how much?',['10%','20%','30%','50%+'],'Grew a key product metric by {n} through data-driven changes'],
      ['Led a cross-functional team','Team size?',['3-5','5-10','10-20','20+'],'Led a cross-functional team of {n} across engineering, design and business'],
      ['Delivered faster','How much faster?',['20%','30%','50%'],'Cut delivery time by {n} by improving sprint planning'],
      ['Did user research','How many users did you talk to?',['10+','25+','50+','100+'],'Ran research with {n} users to shape the roadmap']],
    design:[['Redesigned something that worked better','What improved, and by how much?',['10%','20%','30%','50%+'],'Redesigned key screens, lifting conversion/engagement by {n}'],
      ['Created campaign creatives','How many?',['10+','25+','50+','100+'],'Created {n} campaign creatives for digital and print'],
      ['Built a design system','How many components?',['20+','50+','100+'],'Built a design system of {n} reusable components'],
      ['Ran user tests','How many?',['5+','10+','25+'],'Ran {n} user tests that shaped product decisions'],
      ['Worked with known brands / clients','How many?',['3+','5+','10+','20+'],'Delivered design work for {n} brands and clients']],
    finance:[['Closed books faster','How many days faster?',['2 days','3 days','5 days','a week'],'Closed monthly books {n} faster by streamlining reconciliations'],
      ['Handled GST / tax filings','For what turnover?',['₹1 crore+','₹10 crore+','₹50 crore+','₹100 crore+'],'Managed GST and tax filings for {n} turnover with zero penalties'],
      ['Reconciled accounts','How many a month?',['20+','50+','100+','500+'],'Reconciled {n} accounts a month, clearing old mismatches'],
      ['Saved costs','How much?',['5%','10%','15%','20%+'],'Cut costs by {n} through budgeting and vendor reviews'],
      ['Cleared audits','How many?',['1','2-3','5+'],'Supported {n} audits with zero major findings']],
    hr:[['Hired people','How many per quarter?',['10+','25+','50+','100+'],'Hired {n} people a quarter across roles'],
      ['Cut time-to-hire','By how much?',['10%','20%','30%','50%'],'Cut time-to-hire by {n} by improving sourcing and screening'],
      ['Onboarded new joiners','How many?',['20+','50+','100+'],'Onboarded {n} new joiners with a structured first-week plan'],
      ['Ran payroll','For how many employees?',['50+','100+','500+','1,000+'],'Ran payroll for {n} employees with zero errors'],
      ['Improved engagement / retention','By how much?',['5%','10%','20%'],'Improved employee retention by {n} through engagement programmes']],
    ops:[['Cut costs','By how much?',['5%','10%','20%','30%+'],'Cut operating costs by {n} through process improvements'],
      ['Managed vendors','How many?',['10+','25+','50+','100+'],'Managed {n} vendors, improving rates and delivery'],
      ['Improved on-time delivery','To what %?',['90%','95%','98%','99%+'],'Raised on-time delivery to {n}'],
      ['Kept inventory accurate','Accuracy?',['95%','98%','99%+'],'Maintained {n} inventory accuracy across locations'],
      ['Led a team','Team size?',['5+','10+','25+','50+'],'Led a team of {n}, raising daily output']],
    health:[['Cared for patients','How many a day?',['10+','20+','40+','60+'],'Cared for {n} patients a day with accurate records'],
      ['Reduced waiting time','By how much?',['10%','20%','30%'],'Reduced patient waiting time by {n}'],
      ['Trained staff','How many?',['3+','5+','10+','20+'],'Trained {n} staff on clinical protocols'],
      ['Followed strict protocols','Which?',['Infection control','BLS / ACLS','NABH standards','Medication safety'],'Followed {n} protocols with zero incidents']],
    teach:[['Taught students','How many?',['30+','100+','200+','500+'],'Taught {n} students with engaging, activity-based lessons'],
      ['Improved results','Pass rate reached?',['80%','90%','95%','100%'],'Raised the class pass rate to {n}'],
      ['Created lesson plans / material','How many?',['20+','50+','100+'],'Created {n} lesson plans and learning materials'],
      ['Mentored students for exams or competitions','How many?',['5+','10+','25+'],'Mentored {n} students for exams and competitions']],
    legal:[['Drafted and reviewed contracts','How many a month?',['10+','25+','50+'],'Drafted and reviewed {n} contracts a month'],
      ['Handled cases','How many?',['10+','25+','50+','100+'],'Handled {n} cases end to end'],
      ['Kept the company compliant','Audits with zero findings?',['1','2-3','5+'],'Led compliance work through {n} audits with zero findings'],
      ['Cut turnaround time','By how much?',['20%','30%','50%'],'Cut contract turnaround time by {n}']],
    core:[['Delivered projects','Project value?',['₹10 lakh+','₹1 crore+','₹10 crore+','₹50 crore+'],'Delivered projects worth {n} on time and within budget'],
      ['Reduced downtime','By how much?',['10%','20%','30%','50%'],'Reduced machine downtime by {n} with preventive maintenance'],
      ['Improved quality','Rejection rate cut by?',['10%','20%','30%','50%'],'Cut the rejection rate by {n} through quality checks'],
      ['Supervised workers / site','How many people?',['10+','25+','50+','100+'],'Supervised {n} workers with a strong safety record'],
      ['Worked with design tools','Which?',['AutoCAD','SolidWorks','CATIA','STAAD Pro'],'Prepared drawings and designs in {n}']],
    govt:[['Handled files and records','How many a month?',['50+','100+','500+'],'Handled {n} files a month with no pending cases'],
      ['Served the public','How many people?',['100+','1,000+','10,000+'],'Served {n} citizens with timely, courteous help'],
      ['Worked on a scheme / drive','People covered?',['500+','5,000+','50,000+'],'Coordinated a scheme covering {n} people'],
      ['Trained colleagues','How many?',['5+','10+','25+'],'Trained {n} colleagues on new systems']],
    service:[['Handled customers daily','How many a day?',['20+','50+','100+','200+'],'Handled {n} customer calls/chats a day'],
      ['Kept customers happy','Satisfaction score?',['85%','90%','95%','98%+'],'Maintained a {n} customer satisfaction score'],
      ['Solved issues first time','First-contact resolution?',['70%','80%','90%'],'Resolved {n} of issues on first contact'],
      ['Upsold products','Extra sales a month?',['₹10,000+','₹50,000+','₹1 lakh+'],'Upsold products worth {n} a month'],
      ['Trained new joiners','How many?',['2+','5+','10+'],'Trained {n} new team members']],
    general:[['Improved a process','By how much?',['10%','20%','30%','50%'],'Improved a key process, saving {n} of time'],
      ['Worked with customers / clients','How many?',['10+','50+','100+','500+'],'Worked with {n} customers and clients'],
      ['Led or coordinated a team','Team size?',['3+','5+','10+','25+'],'Coordinated a team of {n} to deliver on time'],
      ['Trained others','How many?',['2+','5+','10+'],'Trained {n} colleagues'],
      ['Won an award or recognition','Which?',['Employee of the month','Best performer','Spot award','Client appreciation'],'Received {n} for outstanding work']]
  };
  var FRESH=[['Internship','intern'],['College project','project'],['Certification / course','cert'],['Competition / award','award'],['Led a club or event','lead'],['Part-time job','part']];
  var LEVELS=[['Fresher / student',0],['Under 1 year',0.5],['1–3 years',2],['3–5 years',4],['5–10 years',7],['10+ years',12]];
  var POPULAR=['Software Engineer','Sales Executive','Data Analyst','Accountant','HR Executive','Teacher','Civil Engineer','Customer Support','Product Manager','Graphic Designer','Nurse','Marketing Executive'];

  /* ── data: read the form, write only what the chat changed ── */
  function read(){
    var d={}; try{ if(typeof window._collectCloudData==='function') d=window._collectCloudData()||{}; }catch(e){}
    return { firstName:d.firstName||'', lastName:d.lastName||'', jobTitle:d.jobTitle||'', email:d.email||'', phone:d.phone||'', location:d.location||'',
      linkedin:d.linkedin||'', github:d.github||'', summary:d.summary||'',
      experience:(d.experience||[]).filter(function(e){ return e&&(e.title||e.co); }).map(function(e){ return {title:e.title||'',co:e.co||'',start:e.start||'',end:e.end||'',bullets:(e.bullets&&e.bullets.length)?e.bullets.slice():(e.desc?String(e.desc).split(/•/).map(function(x){ return x.trim(); }).filter(Boolean):[])}; }),
      education:(d.education||[]).filter(function(e){ return e&&(e.deg||e.sch||e.degree); }).map(function(e){ return {degree:e.deg||e.degree||'',school:e.sch||e.school||'',year:e.yr||e.year||'',gpa:e.gpa||''}; }),
      skills:(d.skills||[]).slice(), awards:(d.awards||[]).slice(), customSections:(d.customSections||[]).slice() };
  }
  var D=null, touched={};
  function touch(){ for(var i=0;i<arguments.length;i++) touched[arguments[i]]=1; }
  function write(){
    try{
      if(typeof populateFormFromParsed!=='function') return;
      var F=read(); for(var k in touched) F[k]=D[k];
      populateFormFromParsed({firstName:F.firstName,lastName:F.lastName,jobTitle:F.jobTitle,email:F.email,phone:F.phone,location:F.location,linkedin:F.linkedin,github:F.github,summary:F.summary,
        experience:F.experience.map(function(e){ return {title:e.title,co:e.co,start:e.start,end:e.end,bullets:e.bullets&&e.bullets.length?e.bullets:undefined}; }),
        education:F.education, skills:F.skills, awards:F.awards, customSections:F.customSections});
      try{ var jt=$('jobTitle'); if(jt) jt.dispatchEvent(new Event('input',{bubbles:true})); }catch(e){}
      try{ if(typeof markNeedsRegen==='function') markNeedsRegen(); }catch(e){}
    }catch(e){ console.warn('[chat] write failed',e); }
  }
  function prof(){ return window.R4U_ROLE?window.R4U_ROLE.profile(D.jobTitle,window.__r4uChatYears):null; }
  function fam(){ var p=prof(); return p&&ACH[p.family]?p.family:'general'; }
  function fresher(){ return window.__r4uChatYears===0; }
  function first(){ return (D.firstName||'').split(' ')[0]; }

  /* ── AI: notes → bullets (role is attached by r4u-role.js) ── */
  function aiBullets(notes,title,co){
    var p='Turn these rough notes into 2-3 strong resume bullet points for a "'+(title||'professional')+'"'+(co?' at '+co:'')+'. Start each with an action verb, under 25 words each, '
      +'and use ONLY facts from the notes — never invent numbers, tools or employers; where a number would clearly help, use a [X] placeholder. '
      +'Output only the lines, each starting with "- ".\n\nNotes:\n"""'+String(notes).slice(0,1500)+'"""';
    return fetch('/.netlify/functions/generate',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({prompt:p,task:'rewrite'})})
      .then(function(r){ return r.json().then(function(j){ if(!r.ok||!j||!j.text) throw new Error('ai'); return j.text; }); })
      .then(function(t){ return String(t).split('\n').map(function(l){ return l.replace(/^[\s•\-*\d.)]+/,'').trim(); }).filter(function(l){ return l.length>3; }).slice(0,3); });
  }

  /* ── strength + progress ── */
  function strength(){
    var s=0, ex=D.experience, num=/\d/;
    if(D.firstName) s+=8; if(D.jobTitle) s+=10; if(D.email) s+=8; if(D.phone) s+=4; if(D.location) s+=3;
    if(ex.length||D.customSections.length||D.awards.length) s+=14;
    var bl=[]; ex.forEach(function(e){ bl=bl.concat(e.bullets||[]); });
    if(bl.length>=2) s+=10; if(bl.filter(function(b){ return num.test(b); }).length>=2) s+=13;
    if(D.education.length&&D.education[0].degree) s+=10;
    if(D.skills.length>=3) s+=6; if(D.skills.length>=6) s+=6;
    if(ex.length>=2||D.customSections.length||D.awards.length) s+=8;
    return Math.min(100,s);
  }
  /* the order of questions follows the job: a teacher is asked about education first, a developer about skills */
  var LBL={you:'You',exp:'Experience',edu:'Education',skills:'Skills',role:'Role details',summary:'Summary',contact:'Contact',finish:'Finish'};
  function bpc(){ var p=prof(); return p&&p.bp?p.bp:null; }
  function secs(){
    var b=bpc(), order=(b&&b.chat)||['you','exp','edu','skills','summary','contact'];
    if(b&&!roleList().length&&roleDone!==b.family) order=order.filter(function(s){ return s!=='role'; });
    return order.concat(['finish']).map(function(k){ return [k,k==='role'&&b?b.tag:(k==='exp'&&fresher()?'Internships & projects':LBL[k])]; });
  }
  function done(sec){
    if(sec==='role'){ var b=bpc(); return !b||roleDone===b.family||!roleList().length; }
    if(sec==='you') return !!(D.firstName&&D.jobTitle&&window.__r4uChatYears!=null);
    if(sec==='exp') return D.experience.length>0||D.customSections.length>0||D.awards.length>0||fresherDone;
    if(sec==='edu') return !!(D.education.length&&D.education[0].degree);
    if(sec==='skills') return D.skills.length>0;
    if(sec==='summary') return !!D.summary||summarySkipped;
    if(sec==='contact') return !!D.email;
    return false;
  }
  var fresherDone=false, summarySkipped=false, roleDone='', roleAdded=0;

  /* ── live mini resume ── */
  /* live preview: the REAL template (same renderer as the PDF), true A4 scaled to fit */
  var previewTpl=null;
  function curTpl(){ try{ return (typeof currentTemplate!=='undefined'&&currentTemplate)||'atlas'; }catch(e){ return 'atlas'; } }
  function pdata(){
    var name=(D.firstName+' '+D.lastName).trim();
    return { firstName:D.firstName||'Your', lastName:D.firstName?D.lastName:'Name', jobTitle:D.jobTitle||'Your job title',
      email:D.email, phone:D.phone, location:D.location, linkedin:D.linkedin, github:D.github,
      summary:D.summary||(name?'✨ Your '+(fresher()?'career objective':'professional summary')+' goes here — pick one in the chat, or the AI writes it when you generate.':''),
      experience:D.experience.filter(function(e){ return e.title||e.co; }).map(function(e){ return {title:e.title,co:e.co,start:e.start,end:e.end,bullets:(e.bullets||[]).slice()}; }),
      education:D.education.filter(function(e){ return e.degree; }), skills:D.skills.slice(), awards:D.awards.slice(), customSections:D.customSections.slice() };
  }
  function renderLive(glow){
    var L=$('r4yLive'); if(!L) return;
    var tpl=previewTpl||curTpl(), html='';
    try{ var keep=curTpl(); try{ currentTemplate=tpl; }catch(e){} html=String(renderResumeHTML(pdata())); try{ currentTemplate=keep; }catch(e){} }
    catch(e){ html='<div style="padding:30px;font:14px system-ui;color:#78716c">Preview unavailable — your answers are still saved.</div>'; }
    var w=Math.max(200,(L.clientWidth||320)-4), z=Math.min(1,w/794);
    L.innerHTML='<div class="y-a4" style="zoom:'+z+'"><div class="resume-a4-page">'+html+'</div><div class="y-wm"></div></div>';
    var name=$('r4yTplName'); if(name){ var m=(typeof TPL_META!=='undefined'&&TPL_META[tpl])||{}; name.textContent=m.label||tpl; }
    (glow||[]).filter(Boolean).slice(-1).forEach(function(txt){ var el=findText(L,String(txt).slice(0,40)); if(el){ el.classList.add('lv-new'); try{ L.scrollTo({top:Math.max(0,el.getBoundingClientRect().top-L.getBoundingClientRect().top+L.scrollTop-40),behavior:reduced()?'auto':'smooth'}); }catch(_){ } } });
    meter();
  }
  function findText(root,needle){
    if(!needle) return null; var w=document.createTreeWalker(root,NodeFilter.SHOW_TEXT,null), n, best=null;
    while((n=w.nextNode())){ if(n.nodeValue&&n.nodeValue.indexOf(needle)>=0){ best=n.parentElement; } }
    return best;
  }
  function tplStrip(){
    var st=$('r4yTpls'); if(!st) return; var p=prof(), list=(p?p.templates:['atlas','pulse','summit','linea']).slice(), c=previewTpl||curTpl();
    if(list.indexOf(c)<0) list.unshift(c);
    st.innerHTML=list.slice(0,5).map(function(id,i){ var m=(typeof TPL_META!=='undefined'&&TPL_META[id])||{}; return '<button type="button" class="y-tpl'+(id===c?' on':'')+'" data-t="'+esc(id)+'">'+(p&&p.templates[0]===id?'★ ':'')+esc(m.label||id)+'</button>'; }).join('');
    Array.prototype.forEach.call(st.querySelectorAll('.y-tpl'),function(b){ b.addEventListener('click',function(){ previewTpl=b.getAttribute('data-t'); track('preview template '+previewTpl); tplStrip(); renderLive([]); }); });
  }
  function meter(){
    var s=strength(), m=$('r4yMeter'), t=$('r4yMeterT'); if(!m) return;
    m.style.width=s+'%'; m.className=s>=75?'hi':s>=45?'mid':'lo';
    t.textContent='Resume strength '+s+'%';
    var left=secs().filter(function(x){ return x[0]!=='finish'&&!done(x[0]); }).length;
    $('r4yLeft').textContent=left?('~'+Math.max(1,Math.round(left*0.7))+' min left'):'Ready!';
    secChips();
  }

  /* ── UI shell ── */
  var root,msgs,dock,ta,errEl,rowEl,micBtn,cur=null,cssDone=false;
  function css(){ if(cssDone) return; cssDone=true; var s=document.createElement('style'); s.textContent=''
    +'#r4yChat{position:fixed;inset:0;z-index:8500;display:none;background:rgba(28,25,23,.5)}#r4yChat.on{display:flex!important;justify-content:center!important;align-items:stretch}'
    +'#r4yChat *{box-sizing:border-box}'
    +'#r4yChat .y-pan{display:flex;flex-direction:column;width:100%;max-width:1060px;height:100%;background:#f6f1ea;overflow:hidden;margin:0 auto;position:relative}'
    +'@media(min-width:769px){#r4yChat.on{align-items:center;padding:20px}#r4yChat .y-pan{height:min(860px,94vh);border-radius:22px;box-shadow:0 30px 80px -20px rgba(0,0,0,.5)}}'
    +'#r4yChat .y-top{background:#fff;padding:10px 12px 8px;padding-top:max(10px,env(safe-area-inset-top));border-bottom:1px solid #ece3d6}'
    +'#r4yChat .y-bar{display:flex;align-items:center;gap:10px}'
    +'#r4yChat .y-av{width:36px;height:36px;border-radius:11px;background:linear-gradient(135deg,#fbbf24,#ea580c);color:#fff;font-weight:900;font-size:.78rem;display:grid;place-items:center;flex:0 0 36px;box-shadow:0 4px 10px -4px rgba(234,88,12,.6)}'
    +'#r4yChat .y-ttl{flex:1;min-width:0;line-height:1.2}#r4yChat .y-ttl b{display:block;font-size:.95rem;color:#1c1917}#r4yChat .y-ttl small{font-size:.72rem;color:#78716c}'
    +'#r4yChat .y-btn{flex:0 0 auto;font:inherit;font-size:.76rem;font-weight:700;border:1px solid #e7e5e4;background:#fff;color:#44403c;border-radius:9px;padding:7px 10px;cursor:pointer;white-space:nowrap}'
    +'#r4yChat .y-prog{display:flex;align-items:center;gap:8px;margin-top:8px;font-size:.72rem;font-weight:700;color:#57534e}'
    +'#r4yChat .y-track{flex:1;height:7px;border-radius:99px;background:#f1ebe3;overflow:hidden}'
    +'#r4yChat .y-track i{display:block;height:100%;width:0;border-radius:99px;transition:width .6s cubic-bezier(.3,1.4,.5,1),background .4s}'
    +'#r4yChat .y-track i.lo{background:#f59e0b}#r4yChat .y-track i.mid{background:linear-gradient(90deg,#f59e0b,#84cc16)}#r4yChat .y-track i.hi{background:linear-gradient(90deg,#22c55e,#16a34a)}'
    +'#r4yChat .y-left{color:#a8a29e;font-weight:600}'
    +'#r4yChat .y-secs{display:flex;gap:6px;overflow-x:auto;margin-top:8px;scrollbar-width:none}#r4yChat .y-secs::-webkit-scrollbar{display:none}'
    +'#r4yChat .y-sec{flex:0 0 auto;font:inherit;font-size:.72rem;font-weight:700;padding:5px 10px;border-radius:999px;border:1px solid #e7e5e4;background:#fafaf9;color:#78716c;cursor:pointer;white-space:nowrap}'
    +'#r4yChat .y-sec.done{background:#ecfdf5;border-color:#a7f3d0;color:#047857}#r4yChat .y-sec.cur{background:#fff7ed;border-color:#fb923c;color:#9a3412}'
    +'#r4yChat .y-body{flex:1;min-height:0;display:flex;flex-direction:column}'
    +'#r4yChat .y-live{position:relative;flex:0 0 auto;height:36vh;max-height:320px;background:linear-gradient(180deg,#efe6da,#e9dfd1);padding:0 12px;overflow:hidden;border-bottom:1px solid #e3d8c9;transition:height .3s;display:flex;flex-direction:column}'
    +'#r4yChat .y-live.min{height:34px}#r4yChat .y-live.min #r4yLive{display:none}'
    +'#r4yChat .y-livehd{flex:0 0 34px;display:flex;align-items:center;justify-content:space-between}'+'#r4yChat .y-livebar{font:inherit;font-size:.68rem;font-weight:800;border:0;border-radius:99px;background:rgba(255,255,255,.85);color:#7c2d12;padding:4px 10px;cursor:pointer}'
    +'#r4yChat .y-livelbl{font-size:.62rem;font-weight:800;letter-spacing:.1em;text-transform:uppercase;color:#8a6a45;display:flex;align-items:center;gap:6px}'+'#r4yChat .y-livelbl:before{content:"";width:7px;height:7px;border-radius:50%;background:#22c55e;box-shadow:0 0 0 3px rgba(34,197,94,.2)}'
    +'#r4yLive{flex:1;min-height:0;overflow-y:auto;overflow-x:hidden;padding:0 0 10px;scrollbar-width:none}#r4yLive::-webkit-scrollbar{display:none}'
    +'#r4yChat .lv-page{background:#fff;border-radius:6px;box-shadow:0 1px 2px rgba(80,55,25,.08),0 14px 30px -14px rgba(80,55,25,.45);padding:16px 16px 18px;font-size:11px;line-height:1.45;color:#292524;min-height:100%;font-family:Georgia,"Times New Roman",serif}'
    +'#r4yChat .lv-name{font-size:19px;font-weight:700;letter-spacing:-.01em;color:#1c1917}'
    +'#r4yChat .lv-title{font-size:12px;color:#b45309;font-weight:600;margin-top:1px}'
    +'#r4yChat .lv-contact{font-size:10px;color:#78716c;margin-top:4px;font-family:system-ui,sans-serif}'
    +'#r4yChat .lv-sec{margin-top:11px}#r4yChat .lv-h{font-size:9.5px;font-weight:700;letter-spacing:.12em;text-transform:uppercase;color:#7c2d12;border-bottom:1px solid #f1e4d4;padding-bottom:2px;margin-bottom:5px;font-family:system-ui,sans-serif}'
    +'#r4yChat .lv-jt{display:flex;gap:4px;flex-wrap:wrap}#r4yChat .lv-jt span{margin-left:auto;color:#a8a29e;font-size:10px}'
    +'#r4yChat .lv-job+.lv-job{margin-top:7px}#r4yChat .lv-page ul{margin:3px 0 0 14px;padding:0}#r4yChat .lv-page li{margin:2px 0}'
    +'#r4yChat .lv-sk{display:flex;flex-wrap:wrap;gap:4px}#r4yChat .lv-sk span{font-family:system-ui,sans-serif;font-size:9.5px;background:#fff7ed;border:1px solid #fed7aa;color:#9a3412;border-radius:99px;padding:1px 7px}'
    +'#r4yChat .lv-ph{color:#c5bcb1;font-style:italic;font-family:system-ui,sans-serif;font-size:10px}'
    +'#r4yChat .lv-txt{color:#44403c}'
    +'#r4yChat .y-livebtns{display:flex;gap:6px}'
    +'#r4yChat .y-hint{display:block;font-size:.82em;color:#78716c;margin-top:5px;line-height:1.4}'
    +'#r4yChat .y-ailbl{flex-basis:100%;font-size:.74rem;font-weight:800;color:#b45309;margin:4px 0 -2px}'
    +'#r4yChat .y-chip.ai{border-style:dashed;border-color:#f59e0b}#r4yChat .y-chip.ai.sel{border-style:solid}'
    +'#r4yChat .y-tpls{display:flex;gap:6px;overflow-x:auto;padding:0 0 8px;scrollbar-width:none;flex:0 0 auto}#r4yChat .y-tpls::-webkit-scrollbar{display:none}'
    +'#r4yChat .y-tpl{flex:0 0 auto;font:inherit;font-size:.72rem;font-weight:700;padding:5px 10px;border-radius:99px;border:1px solid #e3d5c3;background:#fff;color:#57534e;cursor:pointer;white-space:nowrap}'
    +'#r4yChat .y-tpl.on{background:#7c2d12;border-color:#7c2d12;color:#fff}'
    +'#r4yChat .y-a4{position:relative;width:794px;margin:0 auto 4px;transform-origin:top left}'
    +'#r4yChat .y-a4 .resume-a4-page{width:794px!important;max-width:none!important;min-height:1123px;padding:10mm 16mm;margin:0;background:#fff;border-radius:8px;box-shadow:0 2px 6px rgba(80,55,25,.12),0 30px 60px -30px rgba(80,55,25,.5);pointer-events:none;user-select:none;-webkit-user-select:none}'
    +'#r4yChat .y-wm{position:absolute;inset:0;pointer-events:none;background-image:url("data:image/svg+xml,'+encodeURIComponent("<svg xmlns='http://www.w3.org/2000/svg' width='300' height='150'><g transform='rotate(-24 150 75)' font-family='Arial' fill='#6f6f6f' fill-opacity='0.16'><text x='14' y='70' font-size='16' font-weight='700'>resume4u.help</text><text x='14' y='90' font-size='11'>preview — do not share</text></g></svg>")+'");background-repeat:repeat}'
    +'#r4yChat .y-a4 .lv-new{animation:lvGlow 2.4s ease-out;border-radius:4px}'
    +'#r4yChat .y-opt{background:#fff;border:1.5px solid #f1e4d4;border-radius:14px;padding:11px 12px;font-size:.88rem;line-height:1.5;color:#292524;align-self:stretch;animation:yIn .25s ease-out}'
    +'#r4yChat .y-opt button{margin-top:8px;font:inherit;font-size:.8rem;font-weight:800;padding:7px 13px;border-radius:10px;border:0;background:linear-gradient(135deg,#fbbf24,#f59e0b);color:#431407;cursor:pointer}'
    +'#r4yChat .y-opt.picked{border-color:#22c55e;background:#f0fdf4}'
    +'#r4yChat .y-start{display:grid;gap:10px;align-self:stretch;animation:yIn .25s ease-out}'
    +'#r4yChat .y-sc{display:flex;align-items:center;gap:12px;text-align:left;font:inherit;padding:14px;border-radius:16px;border:1.5px solid #f1e4d4;background:#fff;cursor:pointer;color:#1c1917}'
    +'#r4yChat .y-sc:hover{border-color:#fb923c}#r4yChat .y-sc i{font-style:normal;font-size:1.5rem;flex:0 0 44px;height:44px;border-radius:12px;display:grid;place-items:center;background:#fff7ed}'
    +'#r4yChat .y-sc b{display:block;font-size:.95rem}#r4yChat .y-sc small{display:block;font-size:.78rem;color:#78716c;margin-top:2px;line-height:1.35}'
    +'#r4yChat .y-sc.pri{border-color:#fb923c;background:linear-gradient(135deg,#fff7ed,#fffbeb)}'
    +'#r4yChat .y-tgrid{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;align-self:stretch}'
    +'#r4yChat .y-tcard{font:inherit;border:2px solid #ece3d6;border-radius:12px;background:#fff;padding:6px 6px 8px;cursor:pointer;overflow:hidden;text-align:center;color:#44403c;font-size:.74rem;font-weight:700}'
    +'#r4yChat .y-tcard.on{border-color:#ea580c;box-shadow:0 0 0 3px rgba(234,88,12,.15)}'
    +'#r4yChat .y-tthumb{height:118px;overflow:hidden;border-radius:6px;background:#fff;margin-bottom:5px;position:relative}'
    +'#r4yChat .y-tthumb .resume-a4-page{width:794px!important;max-width:none!important;min-height:1123px;padding:10mm 16mm;margin:0;pointer-events:none}'
    +'#r4yChat .lv-new{animation:lvGlow 2.2s ease-out}@keyframes lvGlow{0%{background:#fde68a;box-shadow:0 0 0 4px #fde68a}100%{background:transparent;box-shadow:0 0 0 4px transparent}}'
    +'#r4yChat .y-chat{flex:1;min-height:0;display:flex;flex-direction:column}'
    +'#r4yChat .y-msgs{flex:1;min-height:0;overflow-y:auto;padding:12px 12px 6px;display:flex;flex-direction:column;gap:8px;-webkit-overflow-scrolling:touch}'
    +'#r4yChat .y-m{max-width:88%;padding:9px 12px;border-radius:15px;font-size:.9rem;line-height:1.45;color:#1c1917;word-wrap:break-word;animation:yIn .25s ease-out}'
    +'@keyframes yIn{from{opacity:0;transform:translateY(6px)}to{opacity:1;transform:none}}'
    +'#r4yChat .y-b{align-self:flex-start;background:#fff;border:1px solid #ece3d6;border-top-left-radius:4px}'
    +'#r4yChat .y-u{align-self:flex-end;background:linear-gradient(135deg,#fde4bf,#fcd9a8);border-top-right-radius:4px;cursor:pointer;white-space:pre-wrap}'
    +'#r4yChat .y-u:after{content:" ✎";font-size:.7rem;color:#b45309;opacity:.75}'
    +'#r4yChat .y-b ul{margin:6px 0 2px 18px;padding:0}#r4yChat .y-b li{margin:3px 0}'
    +'#r4yChat .y-typing{display:inline-flex;gap:4px;padding:2px 0}#r4yChat .y-typing i{width:6px;height:6px;border-radius:50%;background:#d6c7b4;animation:yDot 1s infinite}#r4yChat .y-typing i:nth-child(2){animation-delay:.15s}#r4yChat .y-typing i:nth-child(3){animation-delay:.3s}'
    +'@keyframes yDot{0%,80%,100%{opacity:.3;transform:none}40%{opacity:1;transform:translateY(-3px)}}'
    +'#r4yChat .y-dock{background:#fff;border-top:1px solid #ece3d6;padding:8px 10px;padding-bottom:max(8px,env(safe-area-inset-bottom))}'
    +'#r4yChat .y-err{color:#b91c1c;font-size:.76rem;margin:0 0 6px 4px}#r4yChat .y-err:empty{display:none}'
    +'#r4yChat .y-chips{display:flex;flex-wrap:wrap;gap:7px;max-height:190px;overflow-y:auto;padding:2px 0 8px}'
    +'#r4yChat .y-chip{font:inherit;font-size:.84rem;font-weight:600;padding:8px 13px;border-radius:999px;border:1.5px solid #e7e5e4;background:#fff;color:#292524;cursor:pointer;transition:transform .1s,background .15s,border-color .15s}'
    +'#r4yChat .y-chip:active{transform:scale(.96)}#r4yChat .y-chip.sel{background:#fff7ed;border-color:#f97316;color:#9a3412}#r4yChat .y-chip.sel:before{content:"✓ "}'
    +'#r4yChat .y-chip.go{background:linear-gradient(135deg,#fbbf24,#f59e0b);border-color:#f59e0b;color:#431407;font-weight:800}#r4yChat .y-chip.go:before{content:none}'
    +'#r4yChat .y-chip.ghost{border-style:dashed;color:#78716c}'
    +'#r4yChat .y-row{display:flex;gap:8px;align-items:flex-end}'
    +'#r4yChat .y-row textarea{flex:1;min-width:0;font:inherit;font-size:16px;line-height:1.4;padding:10px 12px;border:1.5px solid #e7e5e4;border-radius:14px;resize:none;min-height:44px!important;height:44px;max-height:120px;color:#1c1917;background:#fff;box-shadow:none}'
    +'#r4yChat .y-row textarea:focus{outline:none;border-color:#f59e0b}'
    +'#r4yChat .y-send,#r4yChat .y-mic{flex:0 0 44px;height:44px;border-radius:50%;border:0;cursor:pointer;font-size:1.05rem}'
    +'#r4yChat .y-send{background:linear-gradient(135deg,#fbbf24,#ea580c);color:#fff}'
    +'#r4yChat .y-mic{background:#f5f0e9;color:#7c2d12}#r4yChat .y-mic.on{background:#ef4444;color:#fff;animation:yPulse 1s infinite}'
    +'@keyframes yPulse{0%{box-shadow:0 0 0 0 rgba(239,68,68,.5)}100%{box-shadow:0 0 0 12px rgba(239,68,68,0)}}'
    +'#r4yChat .y-skip{font:inherit;font-size:.78rem;font-weight:700;border:0;background:none;color:#78716c;padding:6px 2px;cursor:pointer}'
    +'#r4yChat .y-final{display:flex;flex-direction:column;gap:8px;align-self:stretch}'
    +'#r4yChat .y-final .pri{font:inherit;font-size:1rem;font-weight:800;padding:14px;border-radius:14px;border:0;background:linear-gradient(135deg,#fbbf24,#f59e0b);color:#431407;cursor:pointer;box-shadow:0 10px 22px -12px rgba(234,88,12,.8)}'
    +'#r4yChat .y-final .sec{font:inherit;font-size:.84rem;font-weight:700;padding:10px;border-radius:12px;border:1px solid #e7e5e4;background:#fff;color:#44403c;cursor:pointer}'
    +'#r4yChat canvas.y-conf{position:absolute;inset:0;pointer-events:none;z-index:5}'
    +'@media(min-width:900px){#r4yChat .y-body{flex-direction:row}#r4yChat .y-live{height:auto;max-height:none;flex:0 0 46%;border-bottom:0;border-right:1px solid #e3d8c9;padding:14px 16px 0}#r4yChat .y-live.min{height:auto}#r4yChat #r4yLiveTg{display:none}#r4yChat .lv-page{font-size:12px;padding:22px}#r4yChat .lv-name{font-size:24px}}'
    /* entry card */
    +'.r4y-entry{position:relative;display:flex;align-items:center;gap:14px;margin:0 0 16px;padding:14px;border-radius:18px;background:linear-gradient(135deg,#fff7ed 0%,#ffedd5 55%,#fef3c7 100%);border:1px solid #fdba74;box-shadow:0 12px 26px -18px rgba(234,88,12,.7);cursor:pointer;overflow:hidden}'
    +'.r4y-mini{flex:0 0 74px;height:96px;background:#fff;border-radius:7px;box-shadow:0 8px 18px -10px rgba(120,53,15,.6);padding:9px 8px;display:flex;flex-direction:column;gap:5px;transform:rotate(-4deg)}'
    +'.r4y-mini i{display:block;height:5px;border-radius:3px;background:#e7e5e4;transform-origin:left;animation:r4yLine 3.2s ease-in-out infinite}'
    +'.r4y-mini i:nth-child(1){width:70%;height:8px;background:#1c1917;animation-delay:0s}.r4y-mini i:nth-child(2){width:45%;background:#f59e0b;animation-delay:.25s}'
    +'.r4y-mini i:nth-child(3){width:90%;animation-delay:.5s}.r4y-mini i:nth-child(4){width:80%;animation-delay:.75s}.r4y-mini i:nth-child(5){width:85%;background:#fde68a;animation-delay:1s}.r4y-mini i:nth-child(6){width:60%;animation-delay:1.25s}.r4y-mini i:nth-child(7){width:75%;animation-delay:1.5s}'
    +'@keyframes r4yLine{0%{transform:scaleX(0)}25%,85%{transform:scaleX(1)}100%{transform:scaleX(1);opacity:.6}}'
    +'@media(prefers-reduced-motion:reduce){.r4y-mini i{animation:none}}'
    +'.r4y-txt{flex:1;min-width:0}.r4y-txt b{display:block;font-size:1.02rem;color:#431407;line-height:1.25;letter-spacing:-.01em}'
    +'.r4y-txt span{display:block;font-size:.8rem;color:#7c2d12;margin-top:4px;line-height:1.4}'
    +'.r4y-tags{display:flex;flex-wrap:wrap;gap:5px;margin-top:7px}.r4y-tags em{font-style:normal;font-size:.66rem;font-weight:800;color:#9a3412;background:rgba(255,255,255,.75);border:1px solid #fed7aa;border-radius:99px;padding:2px 7px}'
    +'.r4y-go{flex:0 0 auto;font:inherit;font-size:.86rem;font-weight:800;padding:11px 15px;border-radius:12px;border:0;background:linear-gradient(135deg,#fbbf24,#f59e0b);color:#431407;cursor:pointer;box-shadow:0 8px 16px -10px rgba(234,88,12,.9)}'
    +'@media(max-width:520px){.r4y-entry{flex-wrap:wrap}.r4y-mini{flex-basis:58px;height:76px}.r4y-go{width:100%}}';
    document.head.appendChild(s); }

  function build(){
    css();
    root=document.createElement('div'); root.id='r4yChat'; root.setAttribute('role','dialog'); root.setAttribute('aria-modal','true'); root.setAttribute('aria-label','Build your resume by chatting');
    root.innerHTML='<div class="y-pan"><div class="y-top"><div class="y-bar"><span class="y-av">R4u</span><span class="y-ttl"><b>Build it by chatting</b><small>Tap answers · watch it build</small></span>'
      +'<button type="button" class="y-btn" id="r4yForm" data-track="Chat: switch to form">📝 Form view</button></div>'
      +'<div class="y-prog"><span id="r4yMeterT">Resume strength 0%</span><span class="y-track"><i id="r4yMeter"></i></span><span class="y-left" id="r4yLeft"></span></div>'
      +'<div class="y-secs" id="r4ySecs"></div></div>'
      +'<div class="y-body"><div class="y-live" id="r4yLiveWrap"><div class="y-livehd"><span class="y-livelbl">Your resume · live</span><span class="y-livebtns"><button type="button" class="y-livebar" id="r4yTplBtn">🎨 <span id="r4yTplName">Design</span></button><button type="button" class="y-livebar" id="r4yLiveTg">Hide</button></span></div><div class="y-tpls" id="r4yTpls" hidden></div><div id="r4yLive"></div></div>'
      +'<div class="y-chat"><div class="y-msgs" id="r4yMsgs" aria-live="polite"></div>'
      +'<div class="y-dock" id="r4yDock"><div class="y-err" id="r4yErr"></div><div class="y-chips" id="r4yChips"></div>'
      +'<div class="y-row" id="r4yRow"><button type="button" class="y-mic" id="r4yMic" aria-label="Speak your answer" hidden>🎤</button><textarea id="r4yText" rows="1" placeholder="Type your answer…"></textarea><button type="button" class="y-send" id="r4ySend" aria-label="Send">➤</button></div>'
      +'<div style="display:flex;justify-content:space-between;align-items:center"><button type="button" class="y-skip" id="r4ySkip">Skip</button><button type="button" class="y-skip" id="r4yBack">↩ Back</button></div></div></div></div></div>';
    document.body.appendChild(root);
    msgs=$('r4yMsgs'); dock=$('r4yChips'); ta=$('r4yText'); errEl=$('r4yErr'); rowEl=$('r4yRow'); micBtn=$('r4yMic');
    $('r4yForm').addEventListener('click',function(){ close(); track('switch to form'); });
    $('r4yTplBtn').addEventListener('click',function(){ var t=$('r4yTpls'); t.hidden=!t.hidden; if(!t.hidden) tplStrip(); });
    $('r4yLiveTg').addEventListener('click',function(){ var w=$('r4yLiveWrap'); w.classList.toggle('min'); this.textContent=w.classList.contains('min')?'Show':'Hide'; });
    $('r4ySend').addEventListener('click',function(){ if(cur&&cur.onText) cur.onText(ta.value); });
    ta.addEventListener('keydown',function(e){ if(e.key==='Enter'&&!e.shiftKey&&cur&&!cur.multiline){ e.preventDefault(); if(cur.onText) cur.onText(ta.value); } });
    ta.addEventListener('input',function(){ ta.style.height='44px'; ta.style.height=Math.min(120,Math.max(44,ta.scrollHeight))+'px'; errEl.textContent=''; });
    $('r4ySkip').addEventListener('click',function(){ if(cur&&cur.onSkip) cur.onSkip(); });
    $('r4yBack').addEventListener('click',function(){ if(cur&&cur.sec) jump(cur.sec==='you'?'you':prevSec(cur.sec)); });
    document.addEventListener('keydown',function(e){ if(e.key==='Escape'&&root.classList.contains('on')) close(); });
    voice();
    window.addEventListener('resize',function(){ if(root.classList.contains('on')) renderLive([]); });
    if(window.visualViewport){ var fit=function(){ if(!root.classList.contains('on')||!phone()) return; var vv=window.visualViewport; root.style.height=vv.height+'px'; root.style.top=vv.offsetTop+'px'; var kb=vv.height<window.innerHeight*0.75; $('r4yLiveWrap').style.display=kb?'none':''; scroll(); };
      window.visualViewport.addEventListener('resize',fit); window.visualViewport.addEventListener('scroll',fit); }
  }
  function prevSec(s){ var L=secs(), i=L.map(function(x){ return x[0]; }).indexOf(s); return L[Math.max(0,i-1)][0]; }
  function secChips(){
    var el=$('r4ySecs'); if(!el) return;
    el.innerHTML=secs().map(function(s){ var c=cur&&cur.sec===s[0]?' cur':done(s[0])?' done':''; return '<button type="button" class="y-sec'+c+'" data-s="'+s[0]+'">'+(c===' done'?'✓ ':'')+s[1]+'</button>'; }).join('');
    Array.prototype.forEach.call(el.querySelectorAll('.y-sec'),function(b){ b.addEventListener('click',function(){ jump(b.getAttribute('data-s')); }); });
    var c=el.querySelector('.cur'); if(c) try{ el.scrollLeft=Math.max(0,c.offsetLeft-(el.clientWidth-c.offsetWidth)/2); }catch(e){}
  }
  function scroll(){ setTimeout(function(){ if(msgs) msgs.scrollTop=msgs.scrollHeight; },40); }
  function bot(html){ var m=document.createElement('div'); m.className='y-m y-b'; m.innerHTML=html; msgs.appendChild(m); scroll(); return m; }
  function typing(){ var m=document.createElement('div'); m.className='y-m y-b'; m.innerHTML='<span class="y-typing"><i></i><i></i><i></i></span>'; msgs.appendChild(m); scroll(); return m; }
  function say(html,ms){ return new Promise(function(res){ var t=typing(); setTimeout(function(){ t.remove(); bot(html); res(); },reduced()?0:(ms||380)); }); }
  function me(text,sec){ var m=document.createElement('div'); m.className='y-m y-u'; m.textContent=text; m.title='Tap to change'; m.addEventListener('click',function(){ track('edit answer'); jump(sec); }); msgs.appendChild(m); scroll(); }

  /* ── ask primitives (Promise-based; a jump cancels the open question) ── */
  var ABORT={abort:1}, pendingReject=null;
  function clearDock(){ dock.innerHTML=''; ta.value=''; errEl.textContent=''; ta.style.height='44px'; }
  function setDock(o){
    cur=o; secChips(); clearDock();
    rowEl.style.display=o.text?'flex':'none';
    $('r4ySkip').style.visibility=o.onSkip?'visible':'hidden';
    ta.placeholder=o.ph||'Type your answer…'; if(o.prefill) ta.value=o.prefill;
    micBtn.hidden=!(o.text&&SR);
    if(o.text&&!phone()) setTimeout(function(){ try{ ta.focus(); }catch(e){} },60);
  }
  function chipBtn(label,cls,fn){ var b=document.createElement('button'); b.type='button'; b.className='y-chip'+(cls?' '+cls:''); b.textContent=label; b.addEventListener('click',fn); dock.appendChild(b); return b; }
  function askText(sec,html,o){
    o=o||{};
    return say(html).then(function(){ return new Promise(function(res,rej){
      pendingReject=rej;
      var keep=o.val&&o.val();
      setDock({sec:sec,text:true,ph:o.ph,multiline:!!o.multi,
        onText:function(v){ v=String(v||'').trim(); var e=o.check?o.check(v):(v?'':'Please type an answer.'); if(e){ errEl.textContent=e; return; } pendingReject=null; me(v,sec); clearDock(); res(v); },
        onSkip:o.skip?function(){ pendingReject=null; me('Skip',sec); clearDock(); res(''); }:null});
      if(keep) chipBtn('Keep: '+keep,'sel',function(){ pendingReject=null; me(keep,sec); clearDock(); res(keep); });
      (o.chips||[]).forEach(function(c){ if(c!==keep) chipBtn(c,'',function(){ pendingReject=null; me(c,sec); clearDock(); res(c); }); });
    }); });
  }
  function askChips(sec,html,chips,o){
    o=o||{};
    return say(html).then(function(){ return new Promise(function(res,rej){
      pendingReject=rej; setDock({sec:sec,text:false,onSkip:o.skip?function(){ pendingReject=null; me('Skip',sec); clearDock(); res(''); }:null});
      chips.forEach(function(c){ var lab=Array.isArray(c)?c[0]:c; chipBtn(lab,(o.cur&&o.cur===lab?'sel':'')+(o.go&&o.go===lab?' go':''),function(){ pendingReject=null; me(lab,sec); clearDock(); res(lab); }); });
    }); });
  }
  function askMulti(sec,html,chips,o){
    o=o||{};
    return say(html).then(function(){ return new Promise(function(res,rej){
      pendingReject=rej; setDock({sec:sec,text:!!o.typeMore,ph:o.ph||'Type more, separated by commas',
        onText:function(){ finish(); }, onSkip:o.skip?function(){ pendingReject=null; me('Skip',sec); clearDock(); res([]); }:null});
      var pre={}; (o.pre||[]).forEach(function(x){ pre[String(x).toLowerCase()]=1; });
      chips.forEach(function(c){ var b=chipBtn(c,pre[c.toLowerCase()]?'sel':'',function(){ b.classList.toggle('sel'); }); });
      var doneBtn=chipBtn(o.doneLabel||'Done →','go',function(){ finish(); });
      function finish(){
        var picked=Array.prototype.filter.call(dock.querySelectorAll('.y-chip.sel'),function(b){ return b!==doneBtn; }).map(function(b){ return b.textContent; });
        var extra=String(ta.value||'').split(/\s*,\s*/).map(function(s){ return s.trim(); }).filter(Boolean);
        var all=picked.concat(extra);
        if(!all.length&&!o.allowNone){ errEl.textContent=o.need||'Tap at least one, or type your own.'; return; }
        pendingReject=null; me(all.length?all.join(', '):(o.noneLabel||'None'),sec); clearDock(); res(all);
      }
    }); });
  }

  /* ── voice input (where the browser supports it) ── */
  var SR=window.SpeechRecognition||window.webkitSpeechRecognition||null, rec=null;
  function voice(){
    if(!SR) return;
    micBtn.addEventListener('click',function(){
      if(rec){ try{ rec.stop(); }catch(e){} return; }
      try{ rec=new SR(); rec.lang='en-IN'; rec.interimResults=true; rec.maxAlternatives=1; }catch(e){ rec=null; return; }
      var base=ta.value?ta.value+' ':''; micBtn.classList.add('on'); track('voice');
      rec.onresult=function(ev){ var t=''; for(var i=0;i<ev.results.length;i++) t+=ev.results[i][0].transcript; ta.value=base+t; ta.dispatchEvent(new Event('input')); };
      rec.onend=rec.onerror=function(){ micBtn.classList.remove('on'); rec=null; };
      try{ rec.start(); }catch(e){ micBtn.classList.remove('on'); rec=null; }
    });
  }

  /* ── confetti ── */
  function confetti(){
    if(reduced()) return; var pan=root.querySelector('.y-pan'), c=document.createElement('canvas'); c.className='y-conf'; pan.appendChild(c);
    var w=c.width=pan.clientWidth, h=c.height=pan.clientHeight, x=c.getContext('2d'), cols=['#f59e0b','#ea580c','#22c55e','#3b82f6','#ec4899','#fde047'], P=[];
    for(var i=0;i<140;i++) P.push({x:w/2+(Math.random()-.5)*w*.3,y:h*.35,vx:(Math.random()-.5)*9,vy:-Math.random()*9-3,r:Math.random()*6+3,c:cols[i%cols.length],a:Math.random()*6});
    var t0=performance.now();
    (function f(t){ var k=(t-t0)/1000; x.clearRect(0,0,w,h); P.forEach(function(p){ p.vy+=.25; p.x+=p.vx; p.y+=p.vy; p.a+=.2; x.save(); x.translate(p.x,p.y); x.rotate(p.a); x.fillStyle=p.c; x.globalAlpha=Math.max(0,1-k/2.6); x.fillRect(-p.r/2,-p.r/4,p.r,p.r/2); x.restore(); });
      if(k<2.6) requestAnimationFrame(f); else c.remove(); })(t0);
  }

  /* ── sections ── */
  function upd(keys){ write(); renderLive(keys); }
  function you(){
    stepEvent(1);
    var greet=D.firstName?'Let’s check your basics.':'Great — let’s go! 🚀';
    return say(greet,300).then(function(){
      return askText('you','What’s your <b>name</b>?',{ph:'e.g. Priya Sharma',val:function(){ return (D.firstName+' '+D.lastName).trim(); },check:function(v){ return v.length>=2?'':'Please type your name.'; }});
    }).then(function(v){ var p=v.replace(/\s+/g,' ').split(' '); D.firstName=p.shift()||''; D.lastName=p.join(' '); touch('firstName','lastName'); upd([D.firstName]);
      return askText('you','Hi '+esc(first())+'! Which <b>job</b> are you going for?',{ph:'Or type any job title',chips:POPULAR,val:function(){ return D.jobTitle; },check:function(v){ return v.length>=2?'':'Please type a job title.'; }});
    }).then(function(v){ D.jobTitle=v; touch('jobTitle'); upd([v]); var p=prof();
      return (p&&p.family!=='general'?say('Nice — I’ll tailor everything for <b>'+esc(p.label)+'</b> 🎯 the template, the wording and the skills recruiters look for.'):Promise.resolve()).then(function(){
        var curL=LEVELS.filter(function(l){ return l[1]===window.__r4uChatYears; })[0];
        return askChips('you','How much <b>work experience</b> do you have?',LEVELS,{cur:curL&&curL[0]}); });
    }).then(function(v){ var m=LEVELS.filter(function(l){ return l[0]===v; })[0]; window.__r4uChatYears=m?m[1]:null; try{ sessionStorage.setItem('r4uChatYears',String(window.__r4uChatYears)); }catch(e){} meter(); });
  }
  function exp(){
    stepEvent(2);
    if(fresher()) return fresherFlow();
    if(D.experience.length) return say('Your experience: '+D.experience.map(function(e){ return '<b>'+esc(e.title||'?')+'</b>'+(e.co?' at '+esc(e.co):''); }).join(', ')+'.').then(function(){
        return askChips('exp','What would you like to do?',['Add achievements to my latest job','Add another job','Redo my latest job','Looks good →'],{go:'Looks good →'}); })
      .then(function(v){ if(v==='Add another job'){ D.experience.push({title:'',co:'',start:'',end:'',bullets:[]}); return job(D.experience.length-1).then(more); }
        if(/^Add achievements/.test(v)) return achieve(0);
        if(v==='Redo my latest job') return job(0).then(more); });
    D.experience.unshift({title:'',co:'',start:'',end:'',bullets:[]}); touch('experience');
    return job(0).then(more);
  }
  function more(){
    return askChips('exp','Add <b>another job</b>?',['Add another job','No, that’s all']).then(function(v){
      if(v!=='Add another job') return; D.experience.push({title:'',co:'',start:'',end:'',bullets:[]}); return say('Okay — tell me about the one before.').then(function(){ return job(D.experience.length-1); }).then(more); });
  }
  function job(i){
    var e=D.experience[i], base=D.jobTitle||'';
    var tChips=[base,'Senior '+base,'Assistant '+base,'Trainee '+base].filter(function(x,k,a){ return x.trim()&&a.indexOf(x)===k; }).slice(0,3);
    touch('experience');
    return askText('exp',i?'What was your <b>job title</b> there?':'Your <b>current or latest job title</b>?',{ph:'e.g. '+(base||'Sales Executive'),chips:tChips,val:function(){ return e.title; }})
    .then(function(v){ e.title=v; upd([v]); return askText('exp','Which <b>company</b>?',{ph:'e.g. Infosys',val:function(){ return e.co; }}); })
    .then(function(v){ e.co=v; upd([v]);
      var ys=[]; for(var y=YEAR;y>YEAR-8;y--) ys.push(String(y)); ys.push('Earlier');
      return askChips('exp','When did you <b>start</b> there?',ys,{cur:(String(e.start).match(/\d{4}/)||[])[0]}); })
    .then(function(v){ e.start=v==='Earlier'?String(YEAR-9):v;
      var ys=['Still working here']; for(var y=YEAR;y>=+e.start&&ys.length<8;y--) ys.push(String(y));
      return askChips('exp','And until?',ys,{cur:/present/i.test(e.end)?'Still working here':e.end}); })
    .then(function(v){ e.end=v==='Still working here'?'Present':v; upd([e.co]); return achieve(i); });
  }
  /* tap the achievements recruiters for this role look for → instant bullets; then optional notes for AI */
  function achieve(i){
    var e=D.experience[i], p=prof(), list=ACH[fam()]||ACH.general; touch('experience');
    return askMulti('exp','What did you achieve'+(e.co?' at <b>'+esc(e.co)+'</b>':'')+'? <b>Tap everything that’s true</b> — these are what recruiters for '+esc((p&&p.family!=='general')?p.label:'this role')+' look for.',list.map(function(a){ return a[0]; }),
        {doneLabel:'Next →',allowNone:true,noneLabel:'None of these'})
    .then(function(picked){
      var chosen=list.filter(function(a){ return picked.indexOf(a[0])>=0; }), got=0;
      return chosen.reduce(function(pr,a){ return pr.then(function(){
        return askChips('exp',a[1],a[2],{skip:true}).then(function(n){
          var b=a[3].replace('{n}',n||'[X]');   /* skipped → a [X] to fill in later, like the builder's other placeholders */
          if(!e.bullets.some(function(x){ return x===b; })){ e.bullets.push(b); got++; upd([b]); }
        }); }); },Promise.resolve()).then(function(){
          if(got){ track('achievements '+got); }
          return askText('exp',(got?'Looking strong 💪 ':'')+'Anything else you did there? Type a few words or 🎤 speak — I’ll write it up. (or Skip)',{ph:'e.g. handled 40 clients, made weekly reports',skip:true,multi:true,check:function(v){ return v.length>=4?'':'A few words is enough.'; }});
        });
    })
    .then(function(notes){
      if(!notes) return;
      var t=typing();
      return aiBullets(notes,e.title,e.co).then(function(lines){ t.remove(); if(!lines.length) throw 0;
        lines.forEach(function(l){ e.bullets.push(l); }); upd(lines);
        return say('Added to your resume ✨<ul>'+lines.map(function(l){ return '<li>'+esc(l)+'</li>'; }).join('')+'</ul>',150);
      }).catch(function(){ t.remove(); e.bullets.push(notes); upd([notes]); return say('I added your words as they are — you can polish them later.'); });
    });
  }
  function fresherFlow(){
    var have={intern:0,part:0}; D.experience.forEach(function(e){ if(/intern/i.test(e.title)) have.intern=1; });
    return askMulti('exp','As a fresher, these make your resume stand out. <b>Which have you done?</b>',FRESH.map(function(f){ return f[0]; }),{doneLabel:'Next →',allowNone:true,noneLabel:'None yet'})
    .then(function(picked){
      var keys=FRESH.filter(function(f){ return picked.indexOf(f[0])>=0; }).map(function(f){ return f[1]; });
      return keys.reduce(function(pr,k){ return pr.then(function(){ return freshItem(k); }); },Promise.resolve());
    }).then(function(){ fresherDone=true; meter(); });
  }
  function freshItem(k){
    var p=prof(), role=(D.jobTitle&&!/fresher|student/i.test(D.jobTitle))?D.jobTitle:'';
    if(k==='intern'||k==='part'){
      var e={title:k==='intern'?(role?role+' Intern':'Intern'):(role?'Part-time '+role:'Part-time'),co:'',start:'',end:'',bullets:[]}; D.experience.push(e); var i=D.experience.length-1; touch('experience');
      return askText('exp',(k==='intern'?'Internship':'Part-time job')+' — at which <b>company</b>?',{ph:'e.g. Tata Motors'}).then(function(v){ e.co=v; upd([]);
        return askChips('exp','How long?',['1 month','2 months','3 months','6 months','1 year']); }).then(function(v){
        e.start=String(YEAR-(v==='1 year'?1:0)); e.end=String(YEAR);
        e.bullets.push((k==='intern'?'Completed a ':'Worked ')+v+(k==='intern'?' internship':' part-time')+(e.co?' at '+e.co:'')); upd([]);
        return askText('exp','What did you work on there? (a few words, or Skip)',{ph:'e.g. made social media posts, analysed survey data',skip:true,multi:true,check:function(v){ return v.length>=4?'':'A few words is enough.'; }}); })
      .then(function(notes){ if(!notes) return; var t=typing(); return aiBullets(notes,e.title,e.co).then(function(lines){ t.remove(); lines.forEach(function(l){ e.bullets.push(l); }); upd(lines.map(function(_,x){ return 'b'+i+'_'+(e.bullets.length-lines.length+x); })); })
        .catch(function(){ t.remove(); e.bullets.push(notes); upd([]); }); });
    }
    if(k==='project'){
      var c={title:'Projects',projectTitle:'',start:'',end:'',content:'',includeInResume:true}; D.customSections.push(c); var ci=D.customSections.length-1; touch('customSections');
      return askText('exp','Project <b>name</b>?',{ph:'e.g. Smart Attendance App'}).then(function(v){ c.projectTitle=v; upd([]);
        return askText('exp','What did it do, and what did you use? (one line)',{ph:'e.g. face-recognition attendance in Python + OpenCV',multi:true,check:function(v){ return v.length>=4?'':'A few words is enough.'; }}); })
      .then(function(v){ var t=typing(); return aiBullets(v,'project: '+c.projectTitle,'').then(function(lines){ t.remove(); c.content=lines.map(function(l){ return '<div>• '+esc(l)+'</div>'; }).join(''); upd([]); })
        .catch(function(){ t.remove(); c.content='<div>• '+esc(v)+'</div>'; upd([]); }); });
    }
    var label={cert:'Certification / course name?',award:'Which competition or award?',lead:'Which club or event did you lead?'}[k];
    var ph={cert:'e.g. Google Data Analytics',award:'e.g. Smart India Hackathon — finalist',lead:'e.g. Coding Club, annual tech fest'}[k];
    return askText('exp',label,{ph:ph}).then(function(v){
      var a={name:k==='lead'?'Led '+v:v,year:String(YEAR),org:'',desc:''};
      if(k==='cert') return askChips('exp','From where?',['Coursera','Google','NPTEL','Udemy','LinkedIn Learning','Other'],{skip:true}).then(function(o){ if(o&&o!=='Other') a.org=o; D.awards.push(a); touch('awards'); upd([]); });
      D.awards.push(a); touch('awards'); upd([]);
    });
  }

  /* ── start: upload a resume, or build from scratch ── */
  var fileIn=null;
  function startChoice(){
    stepEvent(1);
    return say('Hi! 👋 I’ll build your resume with you — and you’ll watch it come alive '+(wide()?'on the left':'above')+'. How do you want to start?',300).then(function(){ return new Promise(function(res,rej){
      pendingReject=rej; setDock({sec:'you',text:false});
      var w=document.createElement('div'); w.className='y-start';
      w.innerHTML='<button type="button" class="y-sc pri" data-k="up"><i>📄</i><span><b>Upload my resume</b><small>PDF, Word or a photo — I’ll fill everything in, then help you make it stronger.</small></span></button>'
        +'<button type="button" class="y-sc" data-k="new"><i>✍️</i><span><b>Start from scratch</b><small>Answer a few quick questions — mostly taps. About 3 minutes.</small></span></button>';
      msgs.appendChild(w); scroll();
      w.querySelector('[data-k="up"]').addEventListener('click',function(){ pickFile(function(f){ w.remove(); pendingReject=null; res({file:f}); }); });
      w.querySelector('[data-k="new"]').addEventListener('click',function(){ w.remove(); pendingReject=null; me('Start from scratch','you'); res({}); });
    }); });
  }
  /* the file picker must open inside the tap itself (iPhone blocks it otherwise) */
  function pickFile(cb){
    if(!fileIn){ fileIn=document.createElement('input'); fileIn.type='file'; fileIn.id='r4yFile'; fileIn.accept='.pdf,.doc,.docx,.txt,.jpg,.jpeg,.png,.webp,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain,image/*'; fileIn.style.display='none'; document.body.appendChild(fileIn); }
    fileIn.value=''; fileIn.onchange=function(){ var f=fileIn.files&&fileIn.files[0]; if(f) cb(f); }; fileIn.click(); track('upload pick');
  }
  function upload(f){
    me('📄 '+f.name,'you');
    var t=typing(); var st=bot('<span style="color:#78716c">Reading your resume… this takes about 20 seconds.</span>');
    return new Promise(function(res){
      var t0=Date.now(), bar=document.getElementById('uploadStatusBar');
      try{ if(bar){ bar.style.display='none'; bar.textContent=''; } }catch(e){}
      try{ window._r4uImporting=true; handleResumeFile(f); }catch(e){ return res(false); }
      (function watch(){
        var txt=''; try{ var b2=document.getElementById('uploadStatusBar'); txt=b2&&b2.style.display!=='none'?String(b2.innerText||'').trim():''; }catch(e){}
        if(/^✓/.test(txt)) return res(true);
        if(/^(⚠|✗)/.test(txt)) return res(txt.replace(/^[⚠✗\s]+/,''));
        if(Date.now()-t0>120000) return res('It took too long.');
        setTimeout(watch,300);
      })();
    }).then(function(ok){
      window._r4uImporting=false; t.remove(); st.remove();
      try{ if(window.r4t) window.r4t(ok===true?'up_ok':'up_fail',(String(f.name).split('.').pop()||'file').toLowerCase().slice(0,5)+(ok===true?'':' · chat')); }catch(e){}
      if(ok!==true){
        return say('Hmm, I couldn’t read that file'+(typeof ok==='string'&&ok?' ('+esc(ok.slice(0,80))+')':'')+'. You can try another file, or we’ll build it together.').then(function(){
          return askChips('you','What would you like to do?',['📄 Try another file','✍️ Start from scratch']); }).then(function(v){
          if(/another/.test(v)) return new Promise(function(r2){ setDock({sec:'you',text:false}); var b=document.createElement('div'); b.className='y-start'; b.innerHTML='<button type="button" class="y-sc pri"><i>📄</i><span><b>Choose a file</b><small>PDF, Word or photo</small></span></button>'; msgs.appendChild(b); scroll(); b.querySelector('button').addEventListener('click',function(){ pickFile(function(f2){ b.remove(); r2(upload(f2)); }); }); });
          return false; });
      }
      D=read(); touched={};
      if(window.R4U_ROLE&&D.experience.length){ var yy=window.R4U_ROLE.yearsOf(D.experience); if(yy!=null) window.__r4uChatYears=yy<1?0.5:yy<3?2:yy<5?4:yy<10?7:12; }
      else if(!D.experience.length) window.__r4uChatYears=0;
      renderLive([D.firstName]);
      var bits=[]; if(D.experience.length) bits.push('<b>'+D.experience.length+' job'+(D.experience.length>1?'s':'')+'</b>');
      if(D.education.length) bits.push('your <b>education</b>'); if(D.skills.length) bits.push('<b>'+D.skills.length+' skills</b>');
      return say('Got it, '+esc(first()||'there')+' ✅ I read '+(bits.length?bits.join(', '):'your details')+'. Have a look at your resume '+(wide()?'on the left':'above')+' — now let’s make it <b>stronger</b>.',300).then(function(){ return true; });
    });
  }
  /* after an upload: confirm the target job, then add numbers to jobs that have none */
  function strengthen(){
    var num=/\d/, weak=D.experience.map(function(e,i){ return i; }).filter(function(i){ var b=D.experience[i].bullets||[]; return b.filter(function(x){ return num.test(x); }).length<2; }).slice(0,2);
    return askText('you','Which <b>job</b> are you applying for now?',{ph:'e.g. Sales Manager',chips:POPULAR.slice(0,6),val:function(){ return D.jobTitle; },check:function(v){ return v.length>=2?'':'Please type a job title.'; }})
      .then(function(v){ D.jobTitle=v; touch('jobTitle'); upd([v]); var p=prof(); return p&&p.family!=='general'?say('I’ll tailor it for <b>'+esc(p.label)+'</b> 🎯'):null; })
      .then(function(){ return weak.reduce(function(pr,i){ return pr.then(function(){ var e=D.experience[i];
        return askChips('exp','Recruiters love numbers. Your points for <b>'+esc(e.title||'this job')+(e.co?'</b> at <b>'+esc(e.co):'')+'</b> have few. Add some achievements?',['Yes, add achievements','Skip']).then(function(v){ if(/^Yes/.test(v)) return achieve(i); }); }); },Promise.resolve()); });
  }
  /* ── summary: the AI writes two, you pick one ── */
  function aiSummaries(){
    var ex=D.experience.slice(0,3).map(function(e){ return '- '+e.title+(e.co?' at '+e.co:'')+': '+(e.bullets||[]).slice(0,3).join('; '); }).join('\n');
    var kind=fresher()?'career objective (2 sentences, 25-40 words, focused on what the candidate offers and wants)':'professional summary (2-3 sentences, 35-55 words)';
    var p='Write TWO different versions of a resume '+kind+' for this candidate. Version 1: confident and results-led. Version 2: warm and skills-led. '
      +'Use ONLY these facts — never invent employers, years or numbers. No first-person pronouns. Output exactly the two versions separated by a line containing only ---, nothing else.\n\n'
      +'Target job: '+D.jobTitle+'\nExperience:\n'+(ex||'(fresher)')+'\nEducation: '+D.education.map(function(e){ return e.degree+(e.school?', '+e.school:''); }).join('; ')+'\nSkills: '+D.skills.slice(0,12).join(', ')
      +(D.awards.length?'\nAwards/certifications: '+D.awards.map(function(a){ return a.name; }).join('; '):'');
    return fetch('/.netlify/functions/generate',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({prompt:p,task:'rewrite'})})
      .then(function(r){ return r.json().then(function(j){ if(!r.ok||!j||!j.text) throw new Error('ai'); return j.text; }); })
      .then(function(t){ return String(t).split(/\n\s*-{3,}\s*\n/).map(function(x){ return x.replace(/^\s*(version \d[:.)]?|\d[.)])\s*/i,'').replace(/^["“]|["”]$/g,'').trim(); }).filter(function(x){ return x.length>20; }).slice(0,2); });
  }
  function summary(){
    var kind=fresher()?'career objective':'summary';
    return say('Now the part recruiters read first — your <b>'+kind+'</b>. Let me write two for you… ✍️',250).then(function(){
      var t=typing();
      return aiSummaries().then(function(opts){ t.remove(); if(!opts.length) throw 0;
        return new Promise(function(res,rej){
          pendingReject=rej; setDock({sec:'summary',text:false,onSkip:function(){ pendingReject=null; summarySkipped=true; me('Skip — write it when I generate','summary'); clearDock(); res(); }});
          var cards=opts.map(function(o,i){ var c=document.createElement('div'); c.className='y-opt'; c.innerHTML='<div>'+esc(o)+'</div><button type="button">Use this</button>'; msgs.appendChild(c);
            c.querySelector('button').addEventListener('click',function(){ cards.forEach(function(x){ var b=x.querySelector('button'); if(b) b.remove(); }); c.classList.add('picked'); pendingReject=null;
              D.summary=o; window.__r4uChatSummary=o; touch('summary'); me('Use option '+(i+1),'summary'); clearDock(); upd([o.slice(0,30)]); track('summary picked'); res(); });
            return c; });
          scroll();
          chipBtn('↻ Write two more','',function(){ cards.forEach(function(x){ x.remove(); }); pendingReject=null; clearDock(); res(summary()); });
        });
      }).catch(function(e){ if(e===ABORT) throw e; t.remove(); summarySkipped=true; return say('I’ll let the AI write it when you generate — no problem.'); });
    });
  }
  /* small wins between sections */
  var CHEER={exp:function(){ var n=0; D.experience.forEach(function(e){ n+=(e.bullets||[]).length; }); return n?'Experience done ✅ '+n+' strong point'+(n>1?'s':'')+' on your resume.':''; },
    edu:function(){ var n=D.education.filter(function(e){ return e.degree; }).length; return n>1?n+' qualifications added 🎓':'Education added 🎓'; }, skills:function(){ return D.skills.length?D.skills.length+' skills added 💡 Recruiters search for these.':''; },
    role:function(){ var p=prof(); return roleAdded?'Your resume now has the sections recruiters for '+esc(p&&p.family!=='general'?p.label:'your job')+' look for ✅':''; }};
  /* ── education: one line is enough — "B.Com from Delhi University, 2021, 78%" ── */
  var SKIP={skip:1};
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
    if(sp){ r.degree=cleanBit(s.slice(0,sp.index)); r.school=cleanBit(s.slice(sp.index+sp[0].length)); }
    else r.degree=cleanBit(s);
    if(r.school&&!/[a-z]/i.test(r.school)) r.school='';
    return r;
  }
  function eduEntry(e,html,o){
    o=o||{};
    var re=!!o.revisit;
    return askText('edu',html,{ph:o.ph||'e.g. B.Com from Delhi University, 2021, 78%',chips:o.chips,skip:o.skip,val:function(){ return e.degree; },check:function(v){ return v.length>=2?'':'Please type your qualification.'; }})
    .then(function(v){
      if(!v) return SKIP;
      if(re&&v===e.degree) return null;
      var r=parseEdu(v); e.degree=r.degree||v; if(r.school) e.school=r.school; if(r.year) e.year=r.year; if(r.gpa) e.gpa=r.gpa;
      if(o.is12&&!/^(12th|class 12|hsc|xii)/i.test(e.degree)){ e.degree='Class 12 ('+e.degree+')'; }
      upd([e.degree]);
      var got=[e.school,e.year,e.gpa].filter(Boolean);
      if(r.school){ re=false; return say('Got it ✓ <b>'+esc(e.degree)+'</b> · '+got.map(esc).join(' · ')); }
    })
    .then(function(x){ if(x===SKIP) return SKIP;
      if(e.school&&!re) return;
      return askText('edu','From which <b>'+(/^(12th|10th|class 1[02])/i.test(e.degree)?'school':'college or university')+'</b>?',{ph:'e.g. Pune University',val:function(){ return e.school; }}).then(function(v){ e.school=v; upd([v]); });
    })
    .then(function(x){ if(x===SKIP) return SKIP;
      if(e.year&&!re) return;
      var ys=[]; for(var y=YEAR+1;y>YEAR-6;y--) ys.push(String(y)); ys.push('Earlier');
      return askChips('edu','Year of passing?',ys,{skip:true,cur:e.year}).then(function(v){ if(v&&v!=='Earlier') e.year=v; upd([]); });
    })
    .then(function(x){ if(x===SKIP) return SKIP;
      if(e.gpa||!fresher()) return;
      return askText('edu','Your <b>% or CGPA</b>? (optional — add it if it’s good)',{ph:'e.g. 78% or 8.2',skip:true}).then(function(v){
        if(!v) return; var n=v.replace(/[^\d.]/g,'');
        e.gpa=/%|cgpa|gpa|\//i.test(v)?v:(+n<=10?n+' CGPA':n+'%'); upd([e.gpa]); });
    });
  }
  function edu(){
    stepEvent(5);
    var b=bpc(), fr=fresher(), degs=((b&&b.degrees)||['B.Tech','B.Com','BBA','B.Sc','BA','MBA','Diploma']).slice(0,8);
    if(fr&&degs.indexOf('12th')<0) degs.push('12th');
    var e0=D.education[0]||(D.education[0]={degree:'',school:'',year:'',gpa:''}), revisit=!!e0.degree; touch('education');
    return eduEntry(e0,'Now <b>education</b> — your highest qualification?'+(revisit?'':'<span class="y-hint">Tip: type it all in one line, like “B.Com from Delhi University, 2021, 78%”.</span>'),{chips:degs,revisit:revisit})
    .then(function(){
      if(revisit) return;
      var e=D.education[0];
      if(b&&b.pairDeg&&b.pairDeg.test(e.degree)&&D.education.length<2)
        return eduMore('And your <b>graduation</b> before the '+esc(e.degree)+'?',['B.A.','B.Sc','B.Com','M.A.','M.Sc'],'e.g. B.Sc Mathematics, Fergusson College, 2016');
      if(fr&&!/^(12th|10th|class 1[02])/i.test(e.degree)&&D.education.length<2)
        return askChips('edu','Add your <b>12th</b> marks too? Recruiters hiring freshers often ask.',['Add 12th','Skip']).then(function(v){
          if(v==='Add 12th') return eduMore('Class 12 — <b>board, school, year and %</b>?',[],'e.g. CBSE, DPS Pune, 2019, 85%',true); });
    });
  }
  function eduMore(html,chips,ph,is12){
    var e={degree:'',school:'',year:'',gpa:''}; D.education.push(e); touch('education');
    return eduEntry(e,html,{chips:chips,ph:ph,skip:true,is12:is12}).then(function(x){
      if(x===SKIP||!e.degree){ var i=D.education.indexOf(e); if(i>=0) D.education.splice(i,1); upd([]); } });
  }

  /* ── skills: role skills + the ones already in their experience (ticked) + AI picks from their own words ── */
  function expText(){
    return (D.experience.map(function(e){ return e.title+' '+(e.bullets||[]).join(' '); }).join(' ')+' '
      +D.customSections.map(function(c){ return (c.projectTitle||'')+' '+String(c.content||'').replace(/<[^>]+>/g,' '); }).join(' ')).toLowerCase();
  }
  function spotSkills(cands){
    var txt=' '+expText()+' ';
    return cands.filter(function(sk){
      var k=String(sk).toLowerCase().replace(/\s*\(.*?\)\s*/g,' ').trim(); if(k.length<2) return false;
      return new RegExp('(^|[^a-z0-9])'+k.replace(/[.*+?^${}()|[\]\\\/]/g,'\\$&')+'($|[^a-z0-9])').test(txt);
    });
  }
  function aiSkills(){
    var ex=D.experience.slice(0,3).filter(function(e){ return (e.bullets||[]).length; }).map(function(e){ return '- '+e.title+(e.co?' at '+e.co:'')+': '+e.bullets.slice(0,4).join('; '); }).join('\n');
    var pr=D.customSections.filter(function(c){ return c.projectTitle; }).slice(0,3).map(function(c){ return '- '+c.projectTitle+': '+String(c.content||'').replace(/<[^>]+>/g,' ').replace(/\s+/g,' ').slice(0,200); }).join('\n');
    if(!ex&&!pr) return Promise.resolve([]);
    var p='List the SKILLS SHOWN IN THIS EXPERIENCE for a "'+(D.jobTitle||'professional')+'" resume: 8 short skill names (tools and hard skills first, 1-3 words each) that the text clearly shows or directly implies. Never invent tools that are not implied. Output only the skills, comma-separated, nothing else.\n\n'
      +(ex?'Experience:\n'+ex+'\n':'')+(pr?'Projects:\n'+pr:'');
    return fetch('/.netlify/functions/generate',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({prompt:p,task:'rewrite'})})
      .then(function(r){ return r.json().then(function(j){ if(!r.ok||!j||!j.text) throw new Error('ai'); return j.text; }); })
      .then(function(t){ t=String(t); if(/^[^,\n]{0,40}:/.test(t)) t=t.replace(/^[^:\n]*:\s*/,'');
        return t.split(/\s*[,\n•;]\s*/).map(function(x){ return x.replace(/^[-*\d.)\s]+/,'').replace(/\.$/,'').trim(); }).filter(function(x){ return x.length>1&&x.length<40; }).slice(0,8); })
      .catch(function(){ return []; });
  }
  function addSkills(list){
    var seen={}; D.skills=D.skills.concat(list||[]).filter(function(x){ var k=String(x).toLowerCase(); if(!x||seen[k]) return false; seen[k]=1; return true; });
    touch('skills'); upd([]);
  }
  function skills(){
    stepEvent(6);
    var p=prof(), base=(p&&p.skills.length?p.skills:['Communication','MS Office','Team Work','Problem Solving','Time Management','Excel','Leadership','English']).slice();
    try{ var sm=typeof SKILL_MAP!=='undefined'&&SKILL_MAP[String(D.jobTitle||'').toLowerCase()]; if(sm) sm.forEach(function(x){ if(base.indexOf(x)<0&&base.length<14) base.push(x); }); }catch(e){}
    var spotted=spotSkills(base).filter(function(x){ return D.skills.indexOf(x)<0; });
    var chips=base.concat(D.skills.filter(function(x){ return base.indexOf(x)<0; }));
    var myRun=runId, aiP=aiSkills();
    var html='Your <b>skills</b> — tap all you have'+(p&&p.family!=='general'?' (picked for '+esc(p.label)+')':'')+'. Type any others below.'
      +(spotted.length?'<span class="y-hint">✨ I ticked <b>'+spotted.map(esc).join(', ')+'</b> — they’re already in your experience.</span>':'');
    var q=askMulti('skills',html,chips,{pre:D.skills.concat(spotted),typeMore:true,need:'Tap at least one skill, or type yours.'});
    /* AI picks arrive a moment later — add them as extra chips while the question is still open */
    aiP.then(function(list){
      var t0=Date.now();
      (function place(){
        if(myRun!==runId) return;
        if(!cur||cur.sec!=='skills'||!dock.querySelector('.y-chip.go')){ if(Date.now()-t0<8000) setTimeout(place,200); return; }
        if(dock.querySelector('.y-ailbl')) return;
        var have={}; Array.prototype.forEach.call(dock.querySelectorAll('.y-chip'),function(b){ have[b.textContent.toLowerCase()]=1; });
        var add=list.filter(function(x){ return !have[x.toLowerCase()]; }); if(!add.length) return;
        var go=dock.querySelector('.y-chip.go'), lab=document.createElement('div'); lab.className='y-ailbl'; lab.textContent='✨ Also from your experience — tap to add:';
        dock.insertBefore(lab,go);
        add.forEach(function(x){ var b=document.createElement('button'); b.type='button'; b.className='y-chip ai'; b.textContent=x; b.addEventListener('click',function(){ b.classList.toggle('sel'); }); dock.insertBefore(b,go); });
        try{ if(dock.scrollHeight>dock.clientHeight+4) dock.scrollTop=Math.max(0,lab.offsetTop-dock.offsetTop-6); }catch(e){}
        track('ai skills shown '+add.length);
      })();
    });
    return q.then(function(all){ D.skills=[]; addSkills(all); });
  }

  /* ── role sections: what this job's resume needs (a teacher's subjects, a nurse's registration, a developer's projects…) ── */
  function roleList(){
    var b=bpc(); if(!b) return [];
    var have={}; (D.customSections||[]).forEach(function(c){ have[String(c.title||'').toLowerCase()]=1; });
    return b.sections.filter(function(x){
      if(fresher()&&(x.id==='proj'||x.id==='act')) return false;          /* the fresher questions already cover these */
      if(x.kind==='link') return !D[x.field];
      if(x.kind==='skills') return !spotIn(x.q[0].chips,D.skills);
      return !have[x.title.toLowerCase()];
    });
  }
  function spotIn(list,have){ var h={}; (have||[]).forEach(function(x){ h[String(x).toLowerCase()]=1; }); return list.some(function(x){ return h[x.toLowerCase()]; }); }
  function role(){
    stepEvent(7);
    var b=bpc(), p=prof(), list=roleList();
    function fin(){ roleDone=b?b.family:''; try{ sessionStorage.setItem('r4uChatRole',roleDone); }catch(e){} meter(); secChips(); }
    if(!b) return Promise.resolve();
    if(!list.length) return say('All the sections a '+esc(p&&p.family!=='general'?p.label:'')+' resume needs are on yours ✅ You can edit them in the form, under <b>Details</b>.').then(fin);
    var who=p&&p.family!=='general'?'<b>'+esc(p.title||p.label)+'</b>':'your';
    return askMulti('role','For a '+who+' resume, recruiters also look for these. <b>Which can you add?</b>',list.map(function(x){ return x.title; }),
        {pre:list.filter(function(x){ return x.rec; }).map(function(x){ return x.title; }),doneLabel:'Next →',allowNone:true,noneLabel:'None of these'})
    .then(function(picked){
      var chosen=list.filter(function(x){ return picked.indexOf(x.title)>=0; });
      return chosen.reduce(function(pr,x){ return pr.then(function(){ return roleSec(x); }); },Promise.resolve());
    }).then(fin);
  }
  function addSec(title,lines,extra){
    var c={title:title,content:lines.map(function(l){ return '<div>• '+esc(l)+'</div>'; }).join(''),start:'',end:'',projectTitle:'',includeInResume:true};
    for(var k in extra||{}) c[k]=extra[k];
    D.customSections.push(c); touch('customSections'); roleAdded++; upd([lines[0]||title]); return c;
  }
  function roleSec(x){
    var q0=x.q[0];
    if(x.kind==='link') return askText('role',q0.q,{ph:q0.ph,skip:true,check:function(v){ return /\w\.\w{2,}/.test(v)?'':'Please paste the link, or tap Skip.'; }})
      .then(function(v){ if(v){ D[x.field]=v.replace(/^https?:\/\//i,'').replace(/\/$/,''); touch(x.field); roleAdded++; upd([D[x.field]]); } });
    if(x.kind==='skills') return askMulti('role',q0.q,q0.chips,{typeMore:true,allowNone:true,noneLabel:'None',doneLabel:'Add →'}).then(function(v){ if(v.length){ addSkills(v); roleAdded++; } });
    if(x.kind==='text') return askText('role',q0.q,{ph:q0.ph,multi:true,skip:true}).then(function(v){
      if(v) addSec(x.title,v.split(/\n+|;\s*/).map(function(l){ return l.trim(); }).filter(Boolean)); });
    if(x.kind==='items') return roleItem(x);
    var lines=[];
    return x.q.reduce(function(pr,q){ return pr.then(function(){
      var a=q.text?askText('role',q.q,{ph:q.ph,skip:true}).then(function(v){ return v?[v]:[]; })
        :askMulti('role',q.q,q.chips,{typeMore:true,skip:true,need:'Tap at least one, or type yours.'});
      return a.then(function(v){ if(!v||!v.length) return; if(q.label) lines.push(q.label+': '+v.join(', ')); else v.forEach(function(y){ lines.push(y); }); });
    }); },Promise.resolve()).then(function(){ if(lines.length) addSec(x.title,lines); });
  }
  function roleItem(x){
    var c=null;
    return askText('role',x.q[0].q,{ph:x.q[0].ph,skip:true}).then(function(v){
      if(!v) return SKIP;
      c={title:x.title,projectTitle:v,start:'',end:'',content:'',includeInResume:true}; D.customSections.push(c); touch('customSections'); roleAdded++; upd([v]);
      return askText('role',x.q[1].q,{ph:x.q[1].ph,multi:true,check:function(v2){ return v2.length>=4?'':'A few words is enough.'; }});
    }).then(function(v){
      if(v===SKIP) return SKIP;
      var t=typing();
      return aiBullets(v,x.title+': '+c.projectTitle,'').then(function(lines){ t.remove(); if(!lines.length) throw 0; c.content=lines.map(function(l){ return '<div>• '+esc(l)+'</div>'; }).join(''); upd([lines[0]]); })
        .catch(function(){ t.remove(); c.content='<div>• '+esc(v)+'</div>'; upd([]); });
    }).then(function(r){
      if(r===SKIP) return;
      return askChips('role','Add another?',['Add another','No, that’s all']).then(function(a){ if(a==='Add another') return roleItem(x); });
    });
  }
  function contact(){
    return askText('contact','Almost done! Which <b>email</b> should recruiters use?',{ph:'name@example.com',val:function(){ return D.email; },check:function(v){ return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v)?'':'That doesn’t look like an email — please check it.'; }})
      .then(function(v){ D.email=v; touch('email'); upd([v]); return askText('contact','Phone number? (optional)',{ph:'+91 98765 43210',skip:true,val:function(){ return D.phone; },check:function(v){ return /\d{8,}/.test(v.replace(/\D/g,''))?'':'Please type a valid number, or tap Skip.'; }}); })
      .then(function(v){ if(v) { D.phone=v; touch('phone'); } upd([]); return askText('contact','Your <b>city</b>?',{ph:'e.g. Pune',skip:true,chips:['Bengaluru','Mumbai','Delhi NCR','Pune','Hyderabad','Chennai','Kolkata'],val:function(){ return D.location; }}); })
      .then(function(v){ if(v){ D.location=v; touch('location'); } upd([]); });
  }
  function thumb(id){
    var h=''; try{ var keep=curTpl(); try{ currentTemplate=id; }catch(e){} h=String(renderResumeHTML(pdata())); try{ currentTemplate=keep; }catch(e){} }catch(e){}
    return '<div class="y-tthumb"><div style="zoom:0.135"><div class="resume-a4-page">'+h+'</div></div></div>';
  }
  function finish(){
    stepEvent(8); cur={sec:'finish'}; secChips(); clearDock(); rowEl.style.display='none'; $('r4ySkip').style.visibility='hidden';
    Array.prototype.forEach.call(msgs.querySelectorAll('.y-final,.y-tgrid'),function(f){ f.remove(); });
    var s=strength(), p=prof(), list=(p?p.templates:['atlas','pulse','summit']).slice(0,3), c=previewTpl||curTpl();
    if(list.indexOf(c)<0) list=[c].concat(list.slice(0,2));
    return say('🎉 <b>Your resume is ready, '+esc(first())+'!</b> Strength <b>'+s+'%</b>. Pick a design'+(p&&p.family!=='general'?' — ★ is the one recruiters for '+esc(p.label)+' like most':'')+', then generate.',500).then(function(){
      confetti();
      var g=document.createElement('div'); g.className='y-tgrid';
      g.innerHTML=list.map(function(id){ var m=(typeof TPL_META!=='undefined'&&TPL_META[id])||{}; return '<button type="button" class="y-tcard'+(id===c?' on':'')+'" data-t="'+esc(id)+'">'+thumb(id)+(p&&p.templates[0]===id?'★ ':'')+esc(m.label||id)+'</button>'; }).join('');
      msgs.appendChild(g);
      Array.prototype.forEach.call(g.querySelectorAll('.y-tcard'),function(b){ b.addEventListener('click',function(){ previewTpl=b.getAttribute('data-t'); Array.prototype.forEach.call(g.querySelectorAll('.y-tcard'),function(x){ x.classList.toggle('on',x===b); }); renderLive([]); track('finish template '+previewTpl); }); });
      var m=document.createElement('div'); m.className='y-final';
      m.innerHTML='<button type="button" class="pri" data-track="Chat: generate">✨ Generate my resume</button><button type="button" class="sec" data-track="Chat: add more in form">Review &amp; edit everything in the form</button>';
      msgs.appendChild(m); scroll();
      m.querySelector('.pri').addEventListener('click',function(){
        write(); var tpl=previewTpl; close(true); try{ goToStep(8); }catch(e){}
        setTimeout(function(){ try{ if(tpl&&tpl!==curTpl()&&typeof selectTemplate==='function') selectTemplate(tpl); }catch(e){} try{ if(typeof generateResume==='function') generateResume(); }catch(e){} keepSummary(); },350);
      });
      m.querySelector('.sec').addEventListener('click',function(){ write(); close(true); try{ goToStep(7); }catch(e){} });
    });
  }
  /* the summary picked in the chat replaces the AI's one once the resume is generated */
  function keepSummary(){
    var sum=window.__r4uChatSummary; if(!sum) return; var t0=Date.now(), seen=false;
    (function wait(){
      var busy=false; try{ var l=document.getElementById('r4uGenLoad'); busy=!!(l&&l.classList.contains('on')); }catch(e){}
      var has=!!document.querySelector('#resumeOutput .resume-a4-page'); if(busy) seen=true;
      if(has&&!busy&&(seen||Date.now()-t0>4000)&&(function(){ try{ return !!lastResumeData; }catch(e){ return false; } })()){
        try{ if(typeof window.r4uApplySummary==='function') window.r4uApplySummary(sum); }catch(e){}
        window.__r4uChatSummary=null; return; }
      if(Date.now()-t0<120000) setTimeout(wait,500);
    })();
  }
  var SECT={you:you,exp:exp,edu:edu,skills:skills,role:role,summary:summary,contact:contact};
  function nextGap(){ var L=secs(); for(var i=0;i<L.length;i++){ var s=L[i][0]; if(s==='finish') return 'finish'; if(!done(s)) return s; } return 'finish'; }

  /* run a section; afterwards go to the first unfinished one (or Finish) */
  var runId=0;
  function run(sec){
    var id=++runId;
    if(sec==='finish') return finish();
    Promise.resolve().then(function(){ return SECT[sec](); }).then(function(){
      if(id!==runId) return; var ch=CHEER[sec]&&CHEER[sec](); return (ch?say(ch,200):Promise.resolve()).then(function(){ if(id===runId) run(nextGap()); });
    }).catch(function(e){ if(e!==ABORT) console.warn('[chat]',e); });
  }
  function jump(sec){
    if(!sec) return; track('jump '+sec);
    if(pendingReject){ var r=pendingReject; pendingReject=null; r(ABORT); }
    if(sec==='exp') fresherDone=false;
    run(sec);
  }

  /* ── open / close ── */
  function open(){
    if(!root) build();
    D=read(); touched={}; fresherDone=false; roleAdded=0;
    try{ roleDone=sessionStorage.getItem('r4uChatRole')||''; }catch(e){ roleDone=''; }
    try{ var y=sessionStorage.getItem('r4uChatYears'); if(y!==null&&y!=='null'&&y!=='') window.__r4uChatYears=+y; }catch(e){}
    if(window.__r4uChatYears==null&&D.experience.length&&window.R4U_ROLE){ var yy=window.R4U_ROLE.yearsOf(D.experience); if(yy!=null) window.__r4uChatYears=yy<1?0.5:yy<3?2:yy<5?4:yy<10?7:12; }
    msgs.innerHTML=''; root.classList.add('on'); document.documentElement.style.overflow='hidden';
    ls('r4u_mode','chat'); track('open'); renderLive([]);
    var g=nextGap();
    if(D.firstName&&g!=='you'){ say('Welcome back, '+esc(first())+'! I kept everything you filled in'+(g==='finish'?' — it’s all there.':'. Let’s continue.')+' Tap any step above to change something.',200).then(function(){ run(g); }); }
    else { var id=++runId; startChoice().then(function(r){ if(id!==runId) return; if(r&&r.file) return upload(r.file).then(function(ok){ if(id!==runId) return; if(ok) return strengthen().then(function(){ if(id===runId) run(nextGap()); }); run('you'); }); run('you'); }).catch(function(e){ if(e!==ABORT) console.warn('[chat]',e); }); }
  }
  function close(keep){
    if(!root) return;
    if(pendingReject){ var r=pendingReject; pendingReject=null; r(ABORT); } runId++;
    root.classList.remove('on'); document.documentElement.style.overflow=''; root.style.height=''; root.style.top='';
    if(!keep) ls('r4u_mode','form');
    try{ if(typeof updatePreview==='function') updatePreview(); }catch(e){}
  }
  window.r4uOpenChat=open;

  /* ── entry: an inviting card on Step 1; chat by default for brand-new users on phones ── */
  function entry(){
    var s1=$('step1'); if(!s1||$('r4yEntry')) return; css();
    var c=document.createElement('div'); c.id='r4yEntry'; c.className='r4y-entry'; c.setAttribute('role','button'); c.setAttribute('tabindex','0'); c.setAttribute('data-track','Chat: start from step 1');
    c.innerHTML='<span class="r4y-mini" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i><i></i><i></i></span>'
      +'<span class="r4y-txt"><b>Skip the form — build it by chatting</b><span>Tap your answers and watch your resume write itself, tailored to your job.</span>'
      +'<span class="r4y-tags"><em>⏱ ~3 min</em><em>👆 Mostly taps</em>'+(SR?'<em>🎤 Speak answers</em>':'')+'<em>🎯 Role-tailored</em></span></span>'
      +'<button type="button" class="r4y-go" tabindex="-1">Start chat →</button>';
    var t=s1.querySelector('.step-title'); if(t&&t.nextSibling) s1.insertBefore(c,t.nextSibling); else s1.insertBefore(c,s1.firstChild);
    c.addEventListener('click',open); c.addEventListener('keydown',function(e){ if(e.key==='Enter'||e.key===' '){ e.preventDefault(); open(); } });
    var old=$('r4cEntry'); if(old) old.remove();
  }
  var autoTried=false;
  function maybeAuto(){
    if(autoTried) return; var s1=$('step1'); if(!s1||!s1.classList.contains('active')) return;
    autoTried=true;
    if(lg('r4u_mode')) return;
    if(lg('_r4uHadAccount')==='1'||lg('_r4uResumeData')||lg('_preSignInDraft')) return;   /* returning users: their saved resume may still be loading */
    var fn=$('firstName'); if(fn&&fn.value.trim()) return;
    if(window._r4uImporting) return;
    try{ if(new URLSearchParams(location.search).get('import')) return; }catch(e){}
    setTimeout(function(){ var f2=$('firstName'); if(f2&&f2.value.trim()) return; if(s1.classList.contains('active')) open(); },500);
  }
  function init(){
    entry();
    var s1=$('step1'); if(s1){ try{ new MutationObserver(maybeAuto).observe(s1,{attributes:true,attributeFilter:['class']}); }catch(e){} }
    maybeAuto();
  }
  if(document.readyState==='loading') document.addEventListener('DOMContentLoaded',init); else init();
})();
