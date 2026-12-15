/* r4u-ats.js — ATS score calculator for the builder.
   One deterministic engine (same resume = same score, every time), modelled on how the
   well-known checkers work (Jobscan / Resume Worded / Enhancv style: ~25 checks in five
   categories). Each check carries its exact points, what is wrong, where to fix it and how,
   so "fix this = +N points" is always true. Then a guided flow walks the person through the
   fixes one by one, opening the right place to edit, with the score updating live.
   Exposes window.R4UATS = { score(d), open(), guide() }. */
(function(){
  'use strict';
  if(window.R4UATS) return;
  function $(id){ return document.getElementById(id); }
  function esc(s){ return String(s==null?'':s).replace(/[&<>"']/g,function(c){ return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]; }); }
  function track(l){ try{ if(window.r4t) window.r4t('ats',l); }catch(e){} }
  function data(){ try{ if(typeof _captureResumeOutputEdits==='function') _captureResumeOutputEdits(); }catch(e){} try{ if(typeof lastResumeData!=='undefined'&&lastResumeData) return lastResumeData; }catch(e){} try{ return collectData(); }catch(e){ return {}; } }

  /* ---------- language lists ---------- */
  var STRONG=/^(led|built|launched|delivered|designed|developed|created|drove|grew|increased|reduced|cut|saved|improved|optimi[sz]ed|automated|streamlined|managed|owned|spearheaded|established|implemented|negotiated|closed|won|generated|scaled|expanded|accelerated|achieved|exceeded|boosted|raised|resolved|trained|mentored|coached|analy[sz]ed|architected|engineered|migrated|redesigned|restructured|transformed|orchestrated|coordinated|executed|initiated|pioneered|introduced|secured|shipped|produced|planned|organi[sz]ed|supervised|directed|headed|oversaw|consolidated|modernised|modernized|integrated|deployed|tested|audited|forecast(?:ed)?|budgeted|sourced|recruited|onboarded|partnered|collaborated|presented|published|wrote|authored|researched|identified|evaluated|prioriti[sz]ed|ran|handled|served|sold|converted|retained|acquired|revamped|simplified|standardi[sz]ed|resolved|translated|enabled|facilitated|championed|maintained|monitored|processed|prepared|compiled|conducted|assisted|supported)\b/i;
  var DUTY=/\b(responsible for|duties (included|include)|tasked with|worked on|helped (with|to)|involved in|in charge of|assisted (in|with)|participated in)\b/i;
  var RESULT=/\b(increas|reduc|cut|sav|grew|grow|improv|boost|rais|achiev|exceed|lower|decreas|accelerat|doubl|tripl|generat|convert|retain|won|win|top|first|award|record|faster|fewer|higher|more)\w*/i;
  var NUM=/(\d|₹|\$|%|\b(one|two|three|four|five|six|seven|eight|nine|ten|dozen|hundred|thousand|lakh|crore|million)\b)/i;
  var PRON=/\b(i|me|my|mine|myself|we|us|our)\b/i;
  var BUZZ=/\b(hard[- ]?working|team player|go[- ]?getter|detail[- ]?oriented|results?[- ]?driven|self[- ]?starter|think outside the box|synergy|dynamic|passionate|motivated|proven track record|go above and beyond|works? well under pressure|excellent communication skills|best of breed|value add|out of the box|seasoned professional)\b/gi;
  var PASSIVE=/\b(was|were|been|being|is|are)\s+(\w+ed|built|made|done|given|taken|led|run|held|set|kept|sent|won)\b/i;
  var PLACEHOLDER=/\[[^\[\]\n<>]{1,60}\]|\blorem ipsum\b|\bxx+\b/i;
  var STOP={the:1,and:1,for:1,with:1,to:1,of:1,in:1,a:1,an:1,on:1,at:1,by:1,from:1,as:1,is:1,are:1,was:1,were:1,that:1,this:1,our:1,their:1,into:1,across:1,over:1,per:1,new:1,all:1,team:1,teams:1};

  function words(s){ return String(s||'').trim().split(/\s+/).filter(Boolean); }
  function pages(){ try{ var o=$('resumeOutput'); if(o&&typeof _getPages==='function') return _getPages(o)||1; }catch(e){} try{ return document.querySelectorAll('#resumeOutput .resume-a4-page').length||1; }catch(e){ return 1; } }
  function twoCol(){ try{ return !!document.querySelector('#resumeOutput .r-2col, #resumeOutput .r-main-col'); }catch(e){ return false; } }
  function yearsExp(exp){ var min=9999,max=0; exp.forEach(function(e){ var a=String(e.start||e.startDate||'').match(/(19|20)\d\d/), b=String(e.end||e.endDate||'').match(/(19|20)\d\d/); if(a) min=Math.min(min,+a[0]); var bb=b?+b[0]:(/present|current|now/i.test(String(e.end||e.endDate||''))?new Date().getFullYear():0); if(bb) max=Math.max(max,bb); }); return min<9999&&max?max-min:0; }
  function dateStyle(s){ s=String(s||'').trim(); if(!s) return ''; if(/^(present|current|now|till date)$/i.test(s)) return 'now'; if(/^[A-Za-z]{3,9}\.?\s+(19|20)\d\d$/.test(s)) return 'MY'; if(/^(0?[1-9]|1[0-2])[\/\-](19|20)\d\d$/.test(s)) return 'NY'; if(/^(19|20)\d\d$/.test(s)) return 'Y'; return 'other'; }

  /* ---------- the engine ---------- */
  function score(d){
    d=d||{}; var C=[], cur=null;
    function cat(id,name,max){ cur={id:id,name:name,max:max,pts:0,checks:[]}; C.push(cur); }
    /* f = fraction earned (0..1); where = place to fix; tip = how; items = examples to fix */
    function chk(id,label,max,f,detail,where,tip,items){
      f=Math.max(0,Math.min(1,f||0)); var pts=Math.round(max*f);
      cur.checks.push({id:id,label:label,max:max,pts:pts,gain:max-pts,status:pts>=max?'pass':f>=0.5?'warn':'fail',detail:detail,where:where,tip:tip,items:items||[]});
      cur.pts+=pts;
    }
    var exp=(d.experience||[]).filter(function(e){ return e&&(e.title||e.co||e.company); });
    var bullets=[], bRole=[]; exp.forEach(function(e,ri){ (e.bullets||[]).forEach(function(b){ b=String(b||'').trim(); if(b){ bullets.push(b); bRole.push(ri); } }); });
    var nb=bullets.length, sum=String(d.summary||'').trim(), sk=(d.skills||[]).map(function(s){ return String(s||'').trim(); }).filter(Boolean);
    var edu=(d.education||[]).filter(function(e){ return e&&(e.deg||e.degree||e.sch||e.school); });
    var corpus=(sum+' '+bullets.join(' '));

    /* 1 · Can an ATS read it? (20) */
    cat('parse','Can an ATS read it?',20);
    var email=String(d.email||'').trim(), okE=/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email), proE=okE&&!/(cool|sexy|baby|king|queen|love|hot|cute|rockstar|\d{5,})/i.test(email.split('@')[0]);
    chk('email','Professional email address',4, okE?(proE?1:.6):0, okE?(proE?'Found: '+email:'Use a simple name-based address'):'No valid email', 'contact', okE?'Use a plain firstname.lastname style address recruiters trust.':'Add an email address — ATS uses it to create your candidate profile.');
    var ph=String(d.phone||'').replace(/[^\d+]/g,''); var okP=ph.replace(/^\+?91/,'').replace(/\D/g,'').length>=10;
    chk('phone','Phone number (10 digits)',2, okP?1:(ph?.5:0), okP?'Found':'Missing or incomplete', 'contact','Add a 10-digit mobile number, e.g. +91 98765 43210.');
    chk('loc','City / location',2, String(d.location||'').trim()?1:0, String(d.location||'').trim()?'Found':'Missing','contact','Add your city (e.g. Pune, Maharashtra) — recruiters filter candidates by location.');
    var li=String(d.linkedin||'').trim();
    chk('linkedin','LinkedIn profile URL',2, /linkedin\.com\/in\//i.test(li)?1:(li?.5:0), li?(/linkedin\.com\/in\//i.test(li)?'Found':'Use the full linkedin.com/in/… link'):'Missing','contact','Add your LinkedIn URL (linkedin.com/in/your-name) — most recruiters check it.');
    var title=String(d.jobTitle||'').trim();
    chk('title','Target job title at the top',3, title?1:0, title?'“'+title+'”':'Missing','contact','Add the job title you are applying for — ATS matches it against the job post.');
    var secs=(exp.length?1:0)+(edu.length?1:0)+(sk.length?1:0);
    chk('sections','Standard sections (Experience, Education, Skills)',3, secs/3, secs+' of 3 present', !exp.length?'experience':(!edu.length?'education':'skills'),'ATS looks for these standard headings. Add the missing section.');
    var tc=twoCol();
    chk('layout','Single-column layout',4, tc?.4:1, tc?'This design uses two columns — some ATS read across columns and mix lines':'Single column — parses cleanly','template','Pick a single-column template (e.g. Atlas, Classic, Minimal) for online applications.');

    /* 2 · Impact (35) */
    cat('impact','Impact of your experience',35);
    if(!nb){
      chk('bullets','Achievement bullets',35,0,'No bullet points under your roles','experience','Add 3–5 achievement bullets to each role: what you did and the result.');
    } else {
      var q=bullets.filter(function(b){ return NUM.test(b); }), qf=q.length/nb;
      chk('metrics','Numbers in your bullets',10, Math.min(1,qf/0.6), q.length+' of '+nb+' bullets have a number','experience','Add numbers: how many, how much, how fast, %. E.g. “Cut report time by 40%”.', bullets.filter(function(b){ return !NUM.test(b); }).slice(0,4));
      var s=bullets.filter(function(b){ return STRONG.test(b.replace(/^[^A-Za-z]+/,'')); });
      chk('verbs','Strong action verbs',7, Math.min(1,(s.length/nb)/0.85), s.length+' of '+nb+' bullets start with a strong verb','experience','Start every bullet with a past-tense action verb: Led, Built, Reduced, Launched…', bullets.filter(function(b){ return !STRONG.test(b.replace(/^[^A-Za-z]+/,'')); }).slice(0,4));
      var du=bullets.filter(function(b){ return DUTY.test(b); });
      chk('duties','Achievements, not duties',5, 1-du.length/nb, du.length?du.length+' bullet'+(du.length>1?'s read':' reads')+' like a job duty':'No duty-style bullets','experience','Replace “Responsible for…” with what you achieved: “Managed 12 accounts, growing revenue 20%”.', du.slice(0,4));
      var r=bullets.filter(function(b){ return RESULT.test(b); });
      chk('results','Results and outcomes',4, Math.min(1,(r.length/nb)/0.4), r.length+' of '+nb+' bullets show a result','experience','Show the outcome: increased, reduced, saved, grew, improved, won…');
      var starts={}, rep=[]; bullets.forEach(function(b){ var w=(b.replace(/^[^A-Za-z]+/,'').split(/\s+/)[0]||'').toLowerCase(); if(w){ starts[w]=(starts[w]||0)+1; } }); for(var k in starts) if(starts[k]>2) rep.push(k);
      var cnt={}; words(corpus.toLowerCase().replace(/[^a-z\s]/g,' ')).forEach(function(w){ if(w.length>3&&!STOP[w]) cnt[w]=(cnt[w]||0)+1; }); for(var k2 in cnt) if(cnt[k2]>4&&rep.indexOf(k2)<0) rep.push(k2);
      chk('repeat','No repeated words',4, rep.length?Math.max(0,1-rep.length*.34):1, rep.length?'Overused: '+rep.slice(0,4).join(', '):'Varied wording','experience','Vary your verbs and words — repetition reads as weak. Try a synonym for: '+rep.slice(0,4).join(', ')+'.');
      var roles=exp.slice(0,3), good=roles.filter(function(e){ var n=(e.bullets||[]).filter(function(b){ return String(b||'').trim(); }).length; return n>=3&&n<=6; }).length;
      chk('perrole','3–6 bullets for each recent role',5, roles.length?good/roles.length:0, good+' of '+roles.length+' recent roles have 3–6 bullets','experience','Give each of your last three roles 3–6 bullets — fewer looks thin, more gets skimmed.');
    }

    /* 3 · Brevity (15) */
    cat('brevity','Length and brevity',15);
    var pg=pages(), yrs=yearsExp(exp), okPg=pg<=1||(pg===2&&yrs>=8);
    chk('pages','Resume length',5, okPg?1:(pg===2?.5:0), pg+' page'+(pg>1?'s':'')+(yrs?' · '+yrs+' yrs experience':''),'length', pg>1?'Trim to one page (two only with 8+ years): cut old roles to 1–2 bullets, shorten long bullets.':'Good length.');
    if(nb){ var okL=bullets.filter(function(b){ var n=words(b).length; return n>=8&&n<=30; }); chk('blen','Bullet length (8–30 words)',4, okL.length/nb, okL.length+' of '+nb+' bullets are a good length','experience','Keep each bullet to one or two lines: 8–30 words.', bullets.filter(function(b){ var n=words(b).length; return n<8||n>30; }).slice(0,4)); }
    else chk('blen','Bullet length (8–30 words)',4,0,'No bullets yet','experience','Add bullets of 8–30 words each.');
    var sw=words(sum).length;
    chk('slen','Summary length (30–80 words)',3, sw>=30&&sw<=80?1:(sw>=15&&sw<=110?.5:0), sw?sw+' words':'No summary','summary', sw<30?'Write 2–3 lines (30–80 words): who you are, years of experience, top skills and one big result.':'Shorten your summary to 30–80 words.');
    var tw=words(corpus+' '+sk.join(' ')).length;
    chk('words','Total words (300–900)',3, tw>=300&&tw<=900?1:(tw>=180&&tw<=1100?.5:0), tw+' words','experience', tw<300?'Add more detail to your experience — under 300 words looks thin to recruiters.':'Cut to under 900 words — recruiters skim.');

    /* 4 · Style (15) */
    cat('style','Style and language',15);
    var pr=[sum].concat(bullets).filter(function(t){ return PRON.test(t); });
    chk('pronouns','No “I / me / my”',3, pr.length?Math.max(0,1-pr.length*.34):1, pr.length?pr.length+' line'+(pr.length>1?'s use':' uses')+' I / my / we':'None found', pr.length&&PRON.test(sum)?'summary':'experience','Resumes skip “I” and “my”: write “Led a team of 5”, not “I led my team of 5”.', pr.slice(0,4));
    var bz=(corpus.match(BUZZ)||[]).map(function(x){ return x.toLowerCase(); }); bz=bz.filter(function(x,i){ return bz.indexOf(x)===i; });
    chk('buzz','No clichés or buzzwords',3, bz.length?Math.max(0,1-bz.length*.34):1, bz.length?'Found: '+bz.slice(0,4).join(', '):'None found', BUZZ.test(sum)?'summary':'experience','Replace clichés like “'+(bz[0]||'hard-working')+'” with proof: a result or a number.');
    BUZZ.lastIndex=0;
    var pv=bullets.filter(function(b){ return PASSIVE.test(b); });
    chk('passive','Active voice',3, nb?1-pv.length/nb:1, pv.length?pv.length+' bullet'+(pv.length>1?'s are':' is')+' passive':'All active','experience','Write “Built the dashboard”, not “The dashboard was built”.', pv.slice(0,4));
    var ds={}; exp.forEach(function(e){ [e.start||e.startDate,e.end||e.endDate].forEach(function(x){ var st=dateStyle(x); if(st&&st!=='now') ds[st]=1; }); }); var nds=Object.keys(ds).length;
    chk('dates','Consistent date format',2, nds<=1?1:.4, nds<=1?'Consistent':'Mixed formats ('+Object.keys(ds).join(', ').replace('MY','Mon YYYY').replace('NY','MM/YYYY').replace(/\bY\b/,'YYYY')+')','experience','Use one format everywhere, e.g. “Jan 2022 – Present”.');
    var ph2=[title,sum].concat(bullets).concat(sk).filter(function(t){ return PLACEHOLDER.test(t); });
    chk('placeholders','No [X] placeholders left',4, ph2.length?0:1, ph2.length?ph2.length+' placeholder'+(ph2.length>1?'s':'')+' like [X] left in':'None', PLACEHOLDER.test(sum)?'summary':'experience','Replace every [X] or [Company] with your real detail — they print in the PDF.', ph2.slice(0,4));

    /* 5 · Sections and skills (15) */
    cat('sections','Sections and skills',15);
    chk('summary','Professional summary',3, sw?1:0, sw?'Present':'Missing','summary','Add a 2–3 line professional summary at the top.');
    var dated=exp.filter(function(e){ return String(e.start||e.startDate||'').trim()&&String(e.end||e.endDate||'').trim(); }).length;
    chk('expdates','Dates for every role',3, exp.length?dated/exp.length:0, exp.length?dated+' of '+exp.length+' roles have start and end dates':'No roles','experience','Add a start and end date (or “Present”) to each role — ATS calculates your years of experience from them.');
    var fe=edu.filter(function(e){ return (e.deg||e.degree)&&(e.sch||e.school)&&(e.yr||e.year); }).length;
    chk('edu','Education details',3, edu.length?(fe/edu.length):0, edu.length?fe+' of '+edu.length+' entries have degree, institute and year':'Missing','education','Add degree, college/university and year for each entry.');
    chk('skills','8–15 skills listed',4, sk.length>=8&&sk.length<=20?1:(sk.length>=5?.6:(sk.length?.25:0)), sk.length+' skill'+(sk.length===1?'':'s'),'skills', sk.length<8?'Add the tools and skills from the job posts you want (8–15): ATS matches these keywords.':'Trim to your 15–20 most relevant skills.');
    var low=corpus.toLowerCase(), used=sk.filter(function(s){ return s.length>1&&low.indexOf(s.toLowerCase())>=0; });
    chk('skillproof','Skills backed up in experience',2, sk.length?Math.min(1,(used.length/sk.length)/0.4):0, used.length+' of '+sk.length+' skills appear in your summary or bullets','experience','Mention your key skills inside your bullets (e.g. “Built a Power BI dashboard…”) — ATS ranks keywords in context higher.');

    var total=0; C.forEach(function(c){ total+=c.pts; });
    total=Math.max(0,Math.min(100,Math.round(total)));
    var fixes=[]; C.forEach(function(c){ c.checks.forEach(function(k){ if(k.gain>=1) fixes.push(Object.assign({cat:c.name},k)); }); });
    fixes.sort(function(a,b){ return b.gain-a.gain; });
    return {score:total, band:band(total), cats:C, fixes:fixes};
  }
  function band(s){ return s>=85?{t:'Excellent',c:'#15803d'}:s>=70?{t:'Good',c:'#0f766e'}:s>=50?{t:'Fair',c:'#b45309'}:{t:'Needs work',c:'#b91c1c'}; }

  /* ---------- styles ---------- */
  function css(){
    if($('r4atsCss')) return; var s=document.createElement('style'); s.id='r4atsCss'; s.textContent=''
    +'#r4ats{position:fixed;inset:0;z-index:100020;background:rgba(28,25,23,.5);display:none;align-items:flex-end;justify-content:center;height:var(--r4vvh,100dvh)}'
    +'#r4ats.on{display:flex}#r4ats *{box-sizing:border-box}'
    +'#r4ats .ab{width:min(560px,100%);max-height:calc(var(--r4vvh,100dvh) - 12px);overflow-y:auto;overscroll-behavior:contain;background:#fffdf9;border-radius:20px 20px 0 0;padding:18px 16px calc(16px + env(safe-area-inset-bottom,0px));font:15px/1.45 system-ui,-apple-system,"Segoe UI",sans-serif;color:#1c1917;box-shadow:0 -20px 50px -20px rgba(0,0,0,.4)}'
    +'@media(min-width:640px){#r4ats{align-items:center}#r4ats .ab{border-radius:20px;max-height:calc(var(--r4vvh,100dvh) - 48px)}}'
    +'#r4ats .ah{display:flex;gap:14px;align-items:center}#r4ats .ax{margin-left:auto;align-self:flex-start;border:0;background:#f5f5f4;border-radius:50%;width:36px;height:36px;font-size:18px;cursor:pointer;color:#57534e}'
    +'#r4ats .ring{flex:none;width:92px;height:92px;border-radius:50%;display:grid;place-items:center}#r4ats .ring>div{width:74px;height:74px;border-radius:50%;background:#fffdf9;display:grid;place-items:center;text-align:center}'
    +'#r4ats .ring b{display:block;font-size:1.75rem;font-weight:800;line-height:1}#r4ats .ring i{font-style:normal;font-size:.66rem;color:#78716c;font-weight:700;letter-spacing:.04em}'
    +'#r4ats .at h3{margin:0 0 2px;font-size:1.12rem}#r4ats .at p{margin:0;font-size:.8rem;color:#57534e}'
    +'#r4ats .cats{display:grid;gap:9px;margin:16px 0 6px}#r4ats .cr{display:grid;grid-template-columns:1fr auto;gap:3px 10px;font-size:.84rem;font-weight:650}'
    +'#r4ats .cr span{color:#57534e;font-weight:700;font-variant-numeric:tabular-nums}#r4ats .bar{grid-column:1/-1;height:8px;border-radius:99px;background:#eceae6;overflow:hidden}#r4ats .bar i{display:block;height:100%;border-radius:99px}'
    +'#r4ats .sh{margin:16px 0 8px;font-size:.78rem;font-weight:800;letter-spacing:.06em;text-transform:uppercase;color:#9a3412;display:flex;justify-content:space-between}'
    +'#r4ats .fx{display:grid;gap:8px}#r4ats details{border:1px solid #efe7dc;border-radius:12px;background:#fff}#r4ats summary{list-style:none;cursor:pointer;display:grid;grid-template-columns:22px 1fr auto;gap:8px;align-items:center;padding:10px 12px}'
    +'#r4ats summary::-webkit-details-marker{display:none}#r4ats summary b{font-size:.88rem}#r4ats summary small{grid-column:2;display:block;font-size:.76rem;color:#78716c;margin-top:1px}'
    +'#r4ats .g{grid-row:1/3;grid-column:3;font-weight:800;font-size:.8rem;color:#15803d;background:#dcfce7;border-radius:99px;padding:3px 9px;white-space:nowrap}'
    +'#r4ats .d{padding:0 12px 12px 42px;font-size:.82rem;color:#44403c}#r4ats .d ul{margin:6px 0 0;padding-left:16px;color:#78716c}#r4ats .d li{margin:2px 0}'
    +'#r4ats .go{display:block;width:100%;margin-top:14px;border:0;border-radius:14px;padding:14px;font:800 1rem system-ui,sans-serif;color:#fff;background:linear-gradient(180deg,#f97316,#ea580c);box-shadow:0 4px 0 #c2410c;cursor:pointer}'
    +'#r4ats .pass{margin-top:12px;font-size:.8rem;color:#57534e}#r4ats .pass summary{grid-template-columns:22px 1fr}#r4ats .note{margin-top:10px;font-size:.74rem;color:#78716c;text-align:center}'
    /* the guided coach */
    +'#r4atsC{position:fixed;left:50%;top:calc(env(safe-area-inset-top,0px) + 8px);transform:translateX(-50%);z-index:100030;width:min(520px,calc(100vw - 16px));background:#1c1917;color:#fafaf9;border-radius:16px;padding:12px 12px 10px 14px;box-shadow:0 18px 40px -14px rgba(0,0,0,.55);font:14px/1.4 system-ui,-apple-system,"Segoe UI",sans-serif;display:none}'
    +'#r4atsC{max-height:calc(var(--r4vvh,100dvh) * .42);overflow-y:auto;overscroll-behavior:contain}#r4atsC.on{display:block}#r4atsC .ct{display:flex;align-items:center;gap:8px}#r4atsC .cs{font-size:.72rem;font-weight:800;letter-spacing:.06em;text-transform:uppercase;color:#fdba74}'
    +'#r4atsC .cl{margin-left:auto;font-weight:800;font-size:.82rem;background:#292524;border-radius:99px;padding:3px 10px;font-variant-numeric:tabular-nums}#r4atsC .cl em{font-style:normal;color:#86efac}'
    +'#r4atsC h4{margin:4px 0 2px;font-size:.98rem}#r4atsC p{margin:0;font-size:.82rem;color:#d6d3d1}#r4atsC ul{margin:6px 0 0;padding-left:16px;font-size:.78rem;color:#a8a29e;max-height:4.6em;overflow:auto}'
    +'#r4atsC .cb{display:flex;gap:8px;margin-top:10px}#r4atsC button{font:800 .82rem system-ui,sans-serif;border-radius:10px;padding:8px 12px;cursor:pointer;border:0}'
    +'#r4atsC .n{background:#f97316;color:#fff;margin-left:auto}#r4atsC .k{background:#292524;color:#e7e5e4}#r4atsC .ok{color:#86efac;font-weight:800;font-size:.84rem;align-self:center}';
    document.head.appendChild(s);
  }

  /* ---------- the report ---------- */
  var last=null;
  function ring(sc,col){ return '<div class="ring" style="background:conic-gradient('+col+' '+(sc*3.6)+'deg,#eceae6 0)"><div><span><b style="color:'+col+'">'+sc+'</b><i>ATS SCORE</i></span></div></div>'; }
  function report(){
    var r=score(data()); last=r; css();
    var m=$('r4ats'); if(!m){ m=document.createElement('div'); m.id='r4ats'; m.setAttribute('role','dialog'); m.setAttribute('aria-modal','true'); m.setAttribute('aria-label','ATS score'); document.body.appendChild(m);
      m.addEventListener('click',function(e){ if(e.target===m) close(); }); }
    var up=r.fixes.reduce(function(a,f){ return a+f.gain; },0), upto=Math.min(100,Math.round(r.score+up));
    var h='<div class="ab"><div class="ah">'+ring(r.score,r.band.c)+'<div class="at"><h3>'+r.band.t+' · '+r.score+'/100</h3><p>Checked against '+r.cats.reduce(function(a,c){ return a+c.checks.length; },0)+' rules that applicant-tracking systems and recruiters use. Same resume, same score — and every fix below shows exactly what it adds.</p></div><button class="ax" type="button" aria-label="Close">×</button></div>';
    h+='<div class="cats">'+r.cats.map(function(c){ var p=c.pts/c.max, col=p>=.85?'#16a34a':p>=.6?'#0d9488':p>=.4?'#d97706':'#dc2626'; return '<div class="cr">'+esc(c.name)+'<span>'+Math.round(c.pts)+' / '+c.max+'</span><div class="bar"><i style="width:'+(p*100).toFixed(0)+'%;background:'+col+'"></i></div></div>'; }).join('')+'</div>';
    if(r.fixes.length){
      h+='<div class="sh"><span>Fix these → reach '+upto+'</span><span>'+r.fixes.length+' fix'+(r.fixes.length>1?'es':'')+'</span></div><div class="fx">';
      r.fixes.forEach(function(f){ h+='<details><summary><span>'+(f.status==='fail'?'⭕':'🟡')+'</span><span><b>'+esc(f.label)+'</b><small>'+esc(f.detail)+'</small></span><span class="g">+'+fmt(f.gain)+'</span></summary><div class="d">'+esc(f.tip)+(f.items.length?'<ul>'+f.items.map(function(x){ return '<li>'+esc(x.length>110?x.slice(0,108)+'…':x)+'</li>'; }).join('')+'</ul>':'')+'</div></details>'; });
      h+='</div><button type="button" class="go">Fix them one by one →</button>';
    } else h+='<div class="sh"><span>Nothing left to fix 🎉</span></div>';
    var passed=[]; r.cats.forEach(function(c){ c.checks.forEach(function(k){ if(k.status==='pass') passed.push(k); }); });
    h+='<details class="pass"><summary><span>✅</span><span><b>'+passed.length+' checks passed</b></span></summary><div class="d"><ul>'+passed.map(function(k){ return '<li>'+esc(k.label)+'</li>'; }).join('')+'</ul></div></details>';
    h+='<div class="note">Matching a specific job? Paste its description in “Tailor to a job” for a keyword match.</div></div>';
    m.innerHTML=h; m.classList.add('on'); try{ if(window.r4uScrollLock) window.r4uScrollLock(true); }catch(e){}
    m.querySelector('.ax').onclick=close; var g=m.querySelector('.go'); if(g) g.onclick=function(){ close(); guide(); };
    track('report '+r.score);
    return r;
  }
  function fmt(n){ return (Math.round(n*10)/10).toString().replace(/\.0$/,''); }
  function close(){ var m=$('r4ats'); if(m&&m.classList.contains('on')){ m.classList.remove('on'); try{ if(window.r4uScrollLock) window.r4uScrollLock(false); }catch(e){} } }

  /* ---------- guided fixes: place by place ---------- */
  var PLACE={experience:'Experience',summary:'Summary',skills:'Skills',contact:'Name & contact',education:'Education',template:'Template',length:'Length'};
  var G=null;
  function openWhere(w){
    try{ if(typeof currentStep!=='undefined'&&currentStep!==8&&typeof goToStep==='function') goToStep(8); }catch(e){}
    if(/^(contact|summary|experience|education|skills)$/.test(w)&&window.r4uEditOpen){ setTimeout(function(){ window.r4uEditOpen(w); },250); return; }
    if(w==='template'){ try{ var t=document.querySelector('#tplSection button, #tplSection [onclick]'); if(t) t.click(); }catch(e){} }
  }
  /* stops in order of how many points they can add */
  function stops(r){ var m={}, L=[]; r.fixes.forEach(function(f){ var w=f.where||'experience'; if(!m[w]){ m[w]={w:w,gain:0,ids:[]}; L.push(m[w]); } m[w].gain+=f.gain; m[w].ids.push(f.id); }); L.sort(function(a,b){ return b.gain-a.gain; }); return L; }
  function guide(){
    var r=score(data()); if(!r.fixes.length){ report(); return; } css();
    G={start:r.score, plan:stops(r), i:0};
    var c=$('r4atsC'); if(!c){ c=document.createElement('div'); c.id='r4atsC'; c.setAttribute('role','status'); document.body.appendChild(c); }
    show(true); clearInterval(G.t); G.t=setInterval(function(){ show(false); },700); track('guide start '+r.score);
  }
  function byId(r){ var o={}; r.cats.forEach(function(c){ c.checks.forEach(function(k){ o[k.id]=k; }); }); return o; }
  function show(open){
    if(!G) return; var c=$('r4atsC'); var r=score(data()), K=byId(r), st=G.plan[G.i];
    if(!st){ finish(r); return; }
    var items=st.ids.map(function(id){ return K[id]; }).filter(Boolean), left=items.filter(function(k){ return k.gain>0; });
    var nx=left[0], doneN=items.length-left.length;
    var html='<div class="ct"><span class="cs">Step '+(G.i+1)+' of '+G.plan.length+' · '+esc(PLACE[st.w]||st.w)+'</span><span class="cl">Score <em>'+r.score+'</em>'+(r.score>G.start?' · +'+(r.score-G.start):'')+'</span></div>'
      +(nx?'<h4>'+esc(nx.label)+' <span style="color:#86efac">+'+nx.gain+'</span></h4><p>'+esc(nx.tip)+'</p>'+(nx.items&&nx.items.length?'<ul>'+nx.items.slice(0,2).map(function(x){ return '<li>'+esc(x.length>80?x.slice(0,78)+'…':x)+'</li>'; }).join('')+'</ul>':''):'<h4 style="color:#86efac">✓ All fixed here</h4>')
      +(items.length>1?'<button type="button" class="k" data-all style="margin-top:8px;padding:5px 10px;font-size:.76rem">'+doneN+' of '+items.length+' done here · '+(G.all?'Hide list':'See all')+'</button>':'')
      +(G.all&&items.length>1?'<ul style="list-style:none;padding:0;max-height:none">'+items.map(function(k){ var done=k.gain<=0; return '<li style="color:'+(done?'#86efac':'#e7e5e4')+'">'+(done?'✓ ':'• ')+esc(k.label)+(done?'':' <b style="color:#86efac">+'+k.gain+'</b>')+'</li>'; }).join('')+'</ul>':'')
      +'<div class="cb"><button type="button" class="k" data-x>End</button>'+(left.length?'<button type="button" class="k" data-s>Skip</button>':'')+'<button type="button" class="n" data-n>'+(G.i<G.plan.length-1?'Next: '+esc(PLACE[G.plan[G.i+1].w]||'')+' →':'Finish')+'</button></div>';
    if(c.getAttribute('data-h')!==html){ c.setAttribute('data-h',html); c.innerHTML=html;
      c.querySelector('[data-x]').onclick=function(){ finish(score(data())); };
      var sk=c.querySelector('[data-s]'); if(sk) sk.onclick=next;
      var al=c.querySelector('[data-all]'); if(al) al.onclick=function(){ G.all=!G.all; c.removeAttribute('data-h'); show(false); };
      c.querySelector('[data-n]').onclick=next; }
    c.classList.add('on');
    if(open) openWhere(st.w);
    if(!left.length&&!G.auto){ G.auto=setTimeout(function(){ G&&(G.auto=0); if(G) next(); },1600); try{ if(typeof showToast==='function') showToast('✓ '+(PLACE[st.w]||'Section')+' fixed','success'); }catch(e){} }
  }
  function next(){ if(!G) return; clearTimeout(G.auto); G.auto=0; G.i++; show(true); }
  function finish(r){
    if(!G) return; clearInterval(G.t); clearTimeout(G.auto); var c=$('r4atsC'); var gained=r.score-G.start; G=null;
    if(c){ c.classList.remove('on'); c.removeAttribute('data-h'); }
    try{ if(typeof showToast==='function') showToast('ATS score '+r.score+(gained>0?' (+'+gained+')':''),'success'); }catch(e){}
    track('guide end '+r.score);
  }

  window.R4UATS={score:score, open:report, guide:guide, close:close};
  /* the rest of the site (Refine panel, review, resume tips) reads computeATSScore: give it the same number */
  function siteScore(d){ var r=score(d||data()), items=[]; r.cats.forEach(function(c){ c.checks.forEach(function(k){ items.push({label:k.label,status:k.status}); }); }); return {score:r.score, items:items}; }
  /* on the live site the page's own scripts can load after this file and define their older
     computeATSScore: keep ours (a later assignment is ignored) so there is only ever one number */
  function lock(){ try{ Object.defineProperty(window,'computeATSScore',{configurable:true,get:function(){ return siteScore; },set:function(){}}); }catch(e){ try{ window.computeATSScore=siteScore; }catch(e2){} } }
  /* the built site moves the core script (which declares its own computeATSScore) after this file:
     put ours back once every script has run */
  lock(); document.addEventListener('DOMContentLoaded',lock); window.addEventListener('load',lock); setTimeout(lock,1500);
})();
