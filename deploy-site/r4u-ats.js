/* r4u-ats.js — ATS score calculator for the builder.
   One deterministic engine (same resume = same score, every time), modelled on how the
   well-known checkers work (Jobscan / Resume Worded / Enhancv style: ~25 checks in five
   categories). Each check carries its exact points, what is wrong, where to fix it and how,
   so "fix this = +N points" is always true. Then a guided flow walks the person through the
   fixes one by one, opening the right place to edit, with the score updating live.
   The score is free; the full report, the guided fixes and the missing keywords need the Job Hunt Pass.
   Exposes window.R4UATS = { score(d), open(), guide(), hasPass(), needPass(kind, then) }. */
(function(){
  'use strict';
  if(window.R4UATS) return;
  function $(id){ return document.getElementById(id); }
  function esc(s){ return String(s==null?'':s).replace(/[&<>"']/g,function(c){ return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]; }); }
  function track(l){ try{ if(window.r4t) window.r4t('ats',l); }catch(e){} }
  function data(){ if(MODE&&MODE.data) return MODE.data; try{ if(typeof _captureResumeOutputEdits==='function') _captureResumeOutputEdits(); }catch(e){} try{ if(typeof lastResumeData!=='undefined'&&lastResumeData) return lastResumeData; }catch(e){} try{ return collectData(); }catch(e){ return {}; } }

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
  /* ENV: page facts for a resume that is not on screen (the ATS checker page): {pages, twoCol, photo} */
  var ENV=null, MODE=null;
  function pages(){ if(ENV&&ENV.pages) return ENV.pages; try{ var o=$('resumeOutput'); if(o&&typeof _getPages==='function') return _getPages(o)||1; }catch(e){} try{ return document.querySelectorAll('#resumeOutput .resume-a4-page').length||1; }catch(e){ return 1; } }
  function hasPhoto(){ if(ENV) return !!ENV.photo; try{ var im=document.querySelectorAll('#resumeOutput img'); for(var i=0;i<im.length;i++){ var b=im[i].getBoundingClientRect(); if((b.width>=30&&b.height>=30)||/^data:image|photo|avatar/i.test(im[i].getAttribute('src')||'')) return true; } }catch(e){} return false; }
  function twoCol(){ if(ENV) return !!ENV.twoCol; try{ return !!document.querySelector('#resumeOutput .r-2col, #resumeOutput .r-main-col'); }catch(e){ return false; } }
  function yearsExp(exp){ var min=9999,max=0; exp.forEach(function(e){ var a=String(e.start||e.startDate||'').match(/(19|20)\d\d/), b=String(e.end||e.endDate||'').match(/(19|20)\d\d/); if(a) min=Math.min(min,+a[0]); var bb=b?+b[0]:(/present|current|now/i.test(String(e.end||e.endDate||''))?new Date().getFullYear():0); if(bb) max=Math.max(max,bb); }); return min<9999&&max?max-min:0; }
  function dateStyle(s){ s=String(s||'').trim(); if(!s) return ''; if(/^(present|current|now|till date)$/i.test(s)) return 'now'; if(/^[A-Za-z]{3,9}\.?\s+(19|20)\d\d$/.test(s)) return 'MY'; if(/^(0?[1-9]|1[0-2])[\/\-](19|20)\d\d$/.test(s)) return 'NY'; if(/^(19|20)\d\d$/.test(s)) return 'Y'; return 'other'; }

  /* ---------- the engine ---------- */
  function score(d,env){ var prev=ENV; if(env) ENV=env; try{ return score0(d); } finally { ENV=prev; } }
  function score0(d){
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
    var tc=twoCol(), pho=hasPhoto();
    chk('layout','ATS-friendly layout (one column, no photo)',4, (tc?.4:1)*(pho?.6:1), [tc?'Two columns — some ATS read across columns and mix lines':'Single column',pho?'a photo (ATS can’t read images, and many recruiters in India and abroad screen them out)':'no photo'].join(' · '),'template', (tc?'Pick a single-column template (e.g. Atlas, Classic, Minimal) for online applications. ':'')+(pho?'Remove the photo for online applications — keep it only when a job post asks for one.':''));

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
  function band(s){ return s>=90?{t:'Excellent',c:'#15803d'}:s>=80?{t:'Strong',c:'#15803d'}:s>=65?{t:'Good',c:'#0f766e'}:s>=50?{t:'Fair',c:'#b45309'}:{t:'Needs work',c:'#b91c1c'}; }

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
  /* the detailed analysis: gauge + issue count, a tab per category, each check with the exact
     lines that need work and a "Fix this" that opens the right place */
  var TAB=null;
  function report(tab){ needPass('report', function(){ report0(tab); }); }
  function report0(tab){
    var r=score(data()); last=r; css(); css2(); stopAll();
    var issues=r.fixes.length, cats=r.cats.map(function(c){ var p=Math.round(c.pts/c.max*100), fx=c.checks.filter(function(k){ return k.gain>0; }); return {c:c,p:p,fx:fx,gain:fx.reduce(function(a,k){ return a+k.gain; },0)}; });
    if(tab==null){ tab=TAB; } if(tab==null||!cats[tab]){ var bi=0; cats.forEach(function(x,i){ if(x.gain>cats[bi].gain) bi=i; }); tab=bi; } TAB=tab;
    var col=r.band.c, len=Math.PI*90;
    function pc(p){ return p>=85?'#15803d':p>=60?'#0f766e':p>=40?'#b45309':'#b91c1c'; }
    var tn=tone(r.score);
    var h='<div class="rp"><div class="rhd rg" style="--tint:'+tn.tint+';--bd:'+tn.bd+'"><div class="gw">'+gauge(r.score,col).replace('stroke-dashoffset="'+len.toFixed(1)+'"','stroke-dashoffset="'+(len*(1-r.score/100)).toFixed(1)+'"').replace('style="transition:stroke-dashoffset 1.3s cubic-bezier(.2,.8,.2,1)"','')+'<div class="num"><b style="color:'+col+'">'+r.score+'<small>/100</small></b><i>'+esc(r.band.t.toUpperCase())+' · '+(issues?issues+' ISSUE'+(issues>1?'S':''):'NO ISSUES')+'</i></div></div>'
      +'<div class="rhi"><b>'+(issues?issues+' issue'+(issues>1?'s':'')+' found':'No issues found')+'</b><span class="bp" style="background:'+col+'">'+esc(r.band.t)+'</span></div>'+(issues?'<div class="svs">'+sevChips(r)+'</div>':'')+'</div>'
      +'<div class="rt" role="tablist">'+cats.map(function(x,i){ return '<button type="button" role="tab" aria-selected="'+(i===tab)+'" class="'+(i===tab?'on':'')+'" data-t="'+i+'"><span>'+esc(x.c.name.replace(/^Can an ATS read it\?$/,'ATS essentials').replace(/^Impact of your experience$/,'Impact').replace(/^Length and brevity$/,'Length').replace(/^Style and language$/,'Style').replace(/^Sections and skills$/,'Sections'))+'</span><em style="color:'+pc(x.p)+'">'+x.p+'%</em>'+(x.fx.length?'<i>'+x.fx.length+'</i>':'')+'</button>'; }).join('')+'</div>';
    var X=cats[tab];
    h+='<div class="rc"><div class="rh"><b>'+esc(X.c.name)+'</b><span style="color:'+pc(X.p)+'">'+Math.round(X.c.pts)+' / '+X.c.max+'</span></div><div class="bar"><i style="width:'+X.p+'%;background:'+pc(X.p)+'"></i></div>';
    var bad=X.c.checks.filter(function(k){ return k.gain>0; }).sort(function(a,b){ return b.gain-a.gain; }), good=X.c.checks.filter(function(k){ return k.gain<=0; });
    if(!bad.length) h+='<p class="rok">✓ Nothing to fix in this group.</p>';
    bad.forEach(function(k){
      var v=SEV[sev(k)]; h+='<div class="ri '+sev(k)+'"><div class="rih"><span class="dot" style="background:'+v[1]+'">'+(sev(k)==='critical'?'!':sev(k)==='warning'?'▲':'★')+'</span><span><b>'+esc(k.label)+'</b><small><span style="color:'+v[1]+';font-weight:800">'+v[0]+'</span> · '+esc(k.detail)+'</small></span><span class="g2">+'+fmt(k.gain)+'</span></div>'
        +'<p class="tip">'+esc(k.tip)+'</p>'
        +(k.items&&k.items.length?'<ul class="ql">'+k.items.slice(0,3).map(function(x){ return '<li><span>✗</span><q>'+esc(clip(x,140))+'</q></li>'; }).join('')+'</ul>':'')
        +(k.where&&k.where!=='length'?'<button type="button" class="fx1" data-w="'+esc(k.where)+'">Fix this in '+esc(PLACE[k.where]||k.where)+' →</button>':'')+'</div>';
    });
    if(good.length) h+='<div class="rgd">'+good.map(function(k){ return '<div><span>✓</span>'+esc(k.label)+'<small>'+esc(k.detail)+'</small></div>'; }).join('')+'</div>';
    h+='</div><p class="note">'+r.cats.reduce(function(a,c){ return a+c.checks.length; },0)+' rules modelled on what applicant-tracking systems and recruiters check. Same resume, same score. Matching a specific job? Use “Tailor to a job” for a keyword match.</p></div>';
    var m=shell(h,(issues?'<button type="button" class="go">Fix them one by one →</button>':'')+'<button type="button" class="ln">Back to summary</button>',{title:'Detailed analysis',sub:'Score '+r.score+'/100 · by group'});
    Array.prototype.forEach.call(m.querySelectorAll('.rt button'),function(b){ b.onclick=function(){ report(+b.getAttribute('data-t')); var t=$('r4ats').querySelector('.rt .on'); try{ t&&t.scrollIntoView({inline:'center',block:'nearest'}); }catch(e){} }; });
    Array.prototype.forEach.call(m.querySelectorAll('.fx1'),function(b){ b.onclick=function(){ var w=b.getAttribute('data-w'); track('report fix '+w); if(MODE&&MODE.onFix){ MODE.onFix('where',w); return; } close(); openWhere(w); }; });
    var g=m.querySelector('.go'); if(g) g.onclick=function(){ needPass('guide', function(){ if(MODE&&MODE.onFix){ MODE.onFix('guide'); return; } close(); guide0(); }); };
    m.querySelector('.ln').onclick=function(){ try{ sessionStorage.setItem('r4atsSeen',String(r.score)); }catch(e){} reveal(); };
    track('report '+r.score);
    return r;
  }
  function fmt(n){ return (Math.round(n*10)/10).toString().replace(/\.0$/,''); }
  function close(){ try{ stopAll(); }catch(e){} var m=$('r4ats'); if(m&&m.classList.contains('on')){ m.classList.remove('on'); try{ if(window.r4uScrollLock) window.r4uScrollLock(false); }catch(e){} } }

  /* ---------- Job Hunt Pass: the score is free; the full report, the guided fixes and the
     missing keywords come with the pass ---------- */
  function hasPass(){
    try{ if(typeof hasPaid==='function'&&hasPaid()) return true; }catch(e){}                    /* the builder */
    try{ var T=window.R4UTools; if(T&&T.passUntil&&T.passUntil()>0) return true; }catch(e){}    /* the tool pages */
    return false;
  }
  var LOCK={report:['See your full ATS report','Every check, what it found in your resume and exactly what to change.'],
    guide:['Fix your resume one by one','We open each place to edit and your score updates as you fix it.'],
    keywords:['See your missing keywords','The keywords recruiters expect for your target role that your resume doesn’t have yet.']};
  var PEND=null, PT=0;
  function needPass(kind, then){ if(hasPass()){ then(); return; } lockAsk(kind, then); }
  function lockCss(){
    if($('r4atsLockCss')) return; var st=document.createElement('style'); st.id='r4atsLockCss';
    st.textContent='#r4atsLock{position:fixed;inset:0;z-index:100040;background:rgba(28,25,23,.55);display:flex;align-items:flex-end;justify-content:center;opacity:0;transition:opacity .2s}'
      +'#r4atsLock.on{opacity:1}#r4atsLock .lk{width:min(460px,100%);background:#fff;border-radius:22px 22px 0 0;padding:22px 20px calc(18px + env(safe-area-inset-bottom,0px));box-shadow:0 -20px 50px -20px rgba(0,0,0,.4);font-family:inherit;color:#1c1917;transform:translateY(16px);transition:transform .25s cubic-bezier(.2,.8,.2,1)}'
      +'#r4atsLock.on .lk{transform:none}@media(min-width:700px){#r4atsLock{align-items:center}#r4atsLock .lk{border-radius:22px}}'
      +'#r4atsLock .ey{display:inline-flex;align-items:center;gap:6px;padding:4px 11px;border-radius:99px;background:#fff4dc;border:1px solid #fde3b0;color:#9a3412;font-size:.68rem;font-weight:800;letter-spacing:.08em;text-transform:uppercase}'
      +'#r4atsLock h3{margin:12px 0 6px;font-size:1.25rem;line-height:1.2;letter-spacing:-.01em}#r4atsLock p{margin:0;color:#57534e;font-size:.9rem;line-height:1.45}'
      +'#r4atsLock ul{list-style:none;margin:14px 0 0;padding:12px 14px;border-radius:14px;background:#fffaf3;border:1px solid #f3e4d1;display:flex;flex-direction:column;gap:7px}'
      +'#r4atsLock li{display:flex;gap:8px;font-size:.86rem;line-height:1.35;color:#292524}#r4atsLock li b{font-weight:700}#r4atsLock li::before{content:"\\2713";color:#16a34a;font-weight:800;flex:none}'
      +'#r4atsLock .lk-go{display:flex;align-items:center;justify-content:center;width:100%;margin-top:16px;padding:15px 16px;border:0;border-radius:14px;background:linear-gradient(135deg,#fcd34d 0%,#fbbf24 45%,#f59e0b 100%);color:#431407;font:inherit;font-size:1rem;font-weight:800;cursor:pointer;box-shadow:0 14px 26px -16px rgba(234,88,12,.75)}'
      +'#r4atsLock .lk-no{display:block;margin:8px auto 0;padding:8px 12px;border:0;background:none;color:#78716c;font:inherit;font-size:.86rem;font-weight:600;cursor:pointer}'
      +'#r4atsLock .lk-go:focus-visible,#r4atsLock .lk-no:focus-visible{outline:2px solid #b45309;outline-offset:2px}'
      +'@media (prefers-reduced-motion:reduce){#r4atsLock,#r4atsLock .lk{transition:none}}';
    document.head.appendChild(st);
  }
  function price(){ try{ var T=window.R4UTools; if(T&&T.fromPrice) return T.fromPrice(); }catch(e){} try{ return /Calcutta|Kolkata/.test(Intl.DateTimeFormat().resolvedOptions().timeZone||'')?'₹49':'$6.99'; }catch(e){ return '₹49'; } }
  function lockAsk(kind, then){
    lockCss(); var old=$('r4atsLock'); if(old) old.remove();
    var L=LOCK[kind]||LOCK.report, prev=document.activeElement;
    var g=document.createElement('div'); g.id='r4atsLock'; g.setAttribute('role','dialog'); g.setAttribute('aria-modal','true'); g.setAttribute('aria-labelledby','r4atsLockT');
    g.innerHTML='<div class="lk"><span class="ey">🔒 Job Hunt Pass</span><h3 id="r4atsLockT">'+esc(L[0])+'</h3><p>'+esc(L[1])+' Your ATS score stays free.</p>'
      +'<ul><li><span><b>Full ATS report</b> — all 27 checks, with what to change</span></li><li><span><b>Fix them one by one</b> — your score updates live</span></li><li><span><b>Missing keywords</b> for your target role</span></li><li><span>Plus unlimited PDFs, job alerts, mock interviews and cover letters</span></li></ul>'
      +'<button type="button" class="lk-go">Get the Job Hunt Pass · from '+price()+'</button><button type="button" class="lk-no">Not now</button></div>';
    document.body.appendChild(g); requestAnimationFrame(function(){ g.classList.add('on'); try{ g.querySelector('.lk-go').focus(); }catch(e){} });
    function shut(){ g.classList.remove('on'); setTimeout(function(){ if(g.parentNode) g.parentNode.removeChild(g); },200); try{ if(prev&&prev.focus) prev.focus(); }catch(e){} }
    g.addEventListener('click',function(e){ if(e.target===g){ track('pass lock '+kind+' closed'); shut(); } });
    g.addEventListener('keydown',function(e){ if(e.key==='Escape'){ track('pass lock '+kind+' closed'); shut(); } });
    g.querySelector('.lk-no').onclick=function(){ track('pass lock '+kind+' not now'); shut(); };
    g.querySelector('.lk-go').onclick=function(){
      track('pass lock '+kind+' → pass'); shut();
      if(typeof openPayModal==='function'&&$('payModal')){                       /* the builder: buy here, then carry on */
        close(); PEND={then:then,t:Date.now()}; clearInterval(PT);
        PT=setInterval(function(){
          if(!PEND||Date.now()-PEND.t>20*60000){ PEND=null; clearInterval(PT); return; }
          if(hasPass()){ var f=PEND.then; PEND=null; clearInterval(PT); track('pass lock '+kind+' → paid'); setTimeout(function(){ try{ f(); }catch(e){} },1500); }
        },800);
        try{ if(typeof window._r4uChoosePass==='function') window._r4uChoosePass('7d'); openPayModal(null); if(typeof window._r4uChoosePass==='function') window._r4uChoosePass('7d'); }catch(e){}
        return;
      }
      try{ sessionStorage.setItem('r4atsAfterPass','1'); }catch(e){}                 /* a tool page: buy on the builder, come back */
      var T=window.R4UTools; location.href=(T&&T.passUrl)?T.passUrl('ats',location.pathname):'/?pass=ats&back='+encodeURIComponent(location.pathname);
    };
    track('pass lock '+kind);
  }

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
  function guide(){ needPass('guide', guide0); }
  function guide0(){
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

  /* ---------- the experience: scan → "nice to meet you" → score reveal → full report ----------
     Everything shown is read from the person's own resume (names, years, companies, skills,
     their best bullet). No invented comparisons — the score is the same deterministic number. */
  var RM=false; try{ RM=window.matchMedia&&matchMedia('(prefers-reduced-motion: reduce)').matches; }catch(e){}
  var T=[]; function later(f,ms){ var t=setTimeout(f,RM?Math.min(ms,60):ms); T.push(t); return t; } function stopAll(){ T.forEach(clearTimeout); T=[]; }
  function css2(){
    if($('r4atsCss2')) return; var s=document.createElement('style'); s.id='r4atsCss2'; s.textContent=''
    +'#r4ats .ab.xp{padding:0;display:flex;flex-direction:column;min-height:min(640px,calc(var(--r4vvh,100dvh) - 12px))}'
    +'#r4ats .xh{display:flex;align-items:center;gap:10px;padding:14px 16px 4px}#r4ats .xh .lg{font-weight:800;font-size:.8rem;letter-spacing:.08em;text-transform:uppercase;color:#9a3412}#r4ats .xh .ax{margin-left:auto}'
    +'#r4ats .xb{flex:1;padding:6px 20px 18px;display:flex;flex-direction:column}'
    +'#r4ats .xf{position:sticky;bottom:0;padding:12px 16px calc(14px + env(safe-area-inset-bottom,0px));background:linear-gradient(180deg,rgba(255,253,249,0),#fffdf9 26%);display:grid;gap:8px}'
    +'#r4ats .xf .go{margin:0}#r4ats .xf .ln{border:0;background:none;font:700 .86rem system-ui,sans-serif;color:#9a3412;padding:6px;cursor:pointer}'
    +'#r4ats .xs{font-size:.8rem;font-weight:700;color:#a8a29e;border:0;background:none;cursor:pointer;padding:6px}'
    /* scan */
    +'#r4ats .sc{display:flex;flex-direction:column;align-items:center;gap:20px;padding-top:8px}'
    +'#r4ats .pv{position:relative;width:200px;height:283px;border-radius:10px;background:#fff;box-shadow:0 18px 40px -18px rgba(60,40,10,.45),0 0 0 1px #efe7dc;overflow:hidden}'
    +'#r4ats .pv .pi{position:absolute;left:0;top:0;transform-origin:0 0;pointer-events:none}'
    +'#r4ats .pv .ph{position:absolute;inset:14px;display:grid;gap:7px;align-content:start}#r4ats .pv .ph i{display:block;height:6px;border-radius:3px;background:#eee7dd}'
    +'#r4ats .pv .sl{position:absolute;left:0;right:0;height:56px;top:-56px;background:linear-gradient(180deg,rgba(249,115,22,0),rgba(249,115,22,.22));border-bottom:2px solid #f97316;animation:r4atsScan 1.9s ease-in-out infinite}'
    +'@keyframes r4atsScan{0%{top:-56px}100%{top:100%}}'
    +'#r4ats .pg{width:200px;height:6px;border-radius:99px;background:#f1e9de;overflow:hidden;margin-top:-8px}#r4ats .pg i{display:block;height:100%;width:0;border-radius:99px;background:linear-gradient(90deg,#fb923c,#ea580c);transition:width 4.9s linear}'
    +'#r4ats .st{width:100%;max-width:360px;display:grid;gap:10px;margin:0;padding:0;list-style:none}'
    +'#r4ats .st li{display:grid;grid-template-columns:24px 1fr;gap:10px;align-items:start;opacity:0;transform:translateY(6px);transition:opacity .35s,transform .35s}#r4ats .st li.on{opacity:1;transform:none}'
    +'#r4ats .st b{display:block;font-size:.92rem}#r4ats .st small{display:block;font-size:.78rem;color:#78716c;min-height:1.1em}'
    +'#r4ats .st .ic{width:22px;height:22px;border-radius:50%;display:grid;place-items:center;margin-top:1px}'
    +'#r4ats .st .ic.sp{border:2.5px solid #fed7aa;border-top-color:#f97316;animation:r4atsSpin .8s linear infinite}#r4ats .st .ic.ok{background:#16a34a;color:#fff;font-size:.72rem;font-weight:900}'
    +'@keyframes r4atsSpin{to{transform:rotate(360deg)}}'
    /* meet */
    +'#r4ats .mt{padding-top:4px}#r4ats .mt .av{width:64px;height:64px;border-radius:20px;display:grid;place-items:center;font:800 1.5rem system-ui,sans-serif;color:#fff;background:linear-gradient(135deg,#fb923c,#ea580c);box-shadow:0 12px 26px -12px rgba(234,88,12,.8);margin-bottom:14px}'
    +'#r4ats .mt h2{margin:0 0 10px;font-size:1.5rem;line-height:1.2;letter-spacing:-.02em;text-wrap:balance}'
    +'#r4ats .mt p{margin:0 0 12px;font-size:.98rem;line-height:1.55;color:#44403c}#r4ats .mt p b{color:#1c1917}'
    +'#r4ats .tw{opacity:0;transition:opacity .5s}#r4ats .tw.on{opacity:1}'
    /* score */
    +'#r4ats .sr h2{margin:2px 0 6px;font-size:1.38rem;line-height:1.22;letter-spacing:-.02em;text-wrap:balance}#r4ats .sr .lead{margin:0;font-size:.9rem;color:#57534e}'
    +'#r4ats .gw{position:relative;display:grid;place-items:center;margin:14px 0 2px}#r4ats .gw svg{width:220px;height:124px;overflow:visible}'
    +'#r4ats .gw .num{position:absolute;bottom:2px;left:0;right:0;text-align:center}#r4ats .gw .num b{display:block;font:800 2.9rem/1 system-ui,sans-serif;letter-spacing:-.03em;font-variant-numeric:tabular-nums}#r4ats .gw .num i{font-style:normal;font-size:.7rem;font-weight:800;letter-spacing:.08em;color:#78716c}'
    +'#r4ats .iss{text-align:center;margin:4px 0 0;font-size:.86rem;color:#57534e;line-height:2}#r4ats .iss b{color:#1c1917}#r4ats .svs{display:inline-flex;gap:6px;flex-wrap:wrap;justify-content:center}#r4ats .sv{font-weight:800;font-size:.78rem;border-radius:99px;padding:3px 10px;line-height:1.4}'
    +'#r4ats .how{display:block;margin:6px auto 10px;border:0;background:none;color:#9a3412;font:700 .8rem system-ui,sans-serif;text-decoration:underline;text-underline-offset:3px;cursor:pointer}'
    +'#r4ats .cd{border-radius:16px;background:#f7f3ec;padding:14px 14px 6px;margin-top:12px}#r4ats .cd h4{margin:0 0 10px;font-size:.95rem}'
    +'#r4ats .cd ul{margin:0;padding:0;list-style:none;display:grid;gap:10px}#r4ats .cd li{display:grid;grid-template-columns:22px 1fr auto;gap:10px;align-items:start;font-size:.88rem;line-height:1.45;color:#292524;padding-bottom:8px;opacity:0;transform:translateY(6px);transition:opacity .4s,transform .4s}#r4ats .cd li.on{opacity:1;transform:none}'
    +'#r4ats .cd .ck{width:20px;height:20px;border-radius:50%;background:#16a34a;color:#fff;display:grid;place-items:center;font-size:.7rem;font-weight:900;margin-top:1px}'
    +'#r4ats .cd .st2{width:20px;height:20px;border-radius:50%;background:#fde7d4;color:#ea580c;display:grid;place-items:center;font-size:.72rem;margin-top:1px}'
    +'#r4ats .cd q{quotes:"\\201C" "\\201D";color:#57534e;font-style:italic}#r4ats .cd .g2{font-weight:800;font-size:.76rem;color:#15803d;background:#dcfce7;border-radius:99px;padding:2px 8px;white-space:nowrap}'
    +'#r4ats .cats.mini{margin:6px 0 4px;display:none}#r4ats .cats.mini.on{display:grid}'
    +'#r4ats .cf{position:absolute;inset:0;pointer-events:none;overflow:visible}#r4ats .cf i{position:absolute;left:50%;top:60%;width:8px;height:12px;border-radius:2px;opacity:0;animation:r4atsCf 1.4s cubic-bezier(.2,.7,.3,1) forwards}'
    +'@keyframes r4atsCf{0%{opacity:1;transform:translate(-50%,-50%) rotate(0)}100%{opacity:0;transform:translate(calc(-50% + var(--x)),calc(-50% + var(--y))) rotate(var(--r))}}'
    +'#r4ats .gw.sm svg{width:170px;height:96px}#r4ats .gw.sm .num b{font-size:2.1rem}#r4ats .gw .num b small{font-size:.9rem;color:#a8a29e;font-weight:700}'
    +'#r4ats .rt{display:flex;gap:8px;overflow-x:auto;scrollbar-width:none;margin:6px -20px 10px;padding:12px 20px 6px}#r4ats .rt::-webkit-scrollbar{display:none}'
    +'#r4ats .rt button{flex:none;position:relative;display:flex;flex-direction:column;align-items:flex-start;gap:1px;padding:8px 12px;border-radius:12px;border:1.5px solid #efe7dc;background:#fff;font:700 .8rem system-ui,sans-serif;color:#44403c;cursor:pointer}'
    +'#r4ats .rt button em{font-style:normal;font-weight:800;font-size:.92rem}#r4ats .rt button.on{border-color:#f97316;background:#fff7ed;box-shadow:0 6px 14px -10px rgba(234,88,12,.8)}'
    +'#r4ats .rt button i{position:absolute;top:-6px;right:-6px;min-width:18px;height:18px;padding:0 5px;border-radius:99px;background:#dc2626;color:#fff;font:800 .66rem/18px system-ui,sans-serif;font-style:normal;text-align:center}'
    +'#r4ats .rh{display:flex;justify-content:space-between;font-size:.98rem;margin-bottom:6px}#r4ats .rh span{font-weight:800;font-variant-numeric:tabular-nums}#r4ats .rc>.bar{height:8px;border-radius:99px;background:#eceae6;overflow:hidden;margin-bottom:12px}#r4ats .rc>.bar i{display:block;height:100%;border-radius:99px}'
    +'#r4ats .ri{border:1px solid #efe7dc;border-radius:14px;background:#fff;padding:12px;margin-bottom:10px}#r4ats .ri.critical{border-color:#fecaca}#r4ats .ri.warning{border-color:#fde68a}'
    +'#r4ats .rih{display:grid;grid-template-columns:22px 1fr auto;gap:10px;align-items:start}#r4ats .rih b{display:block;font-size:.9rem}#r4ats .rih small{display:block;font-size:.78rem;color:#78716c;margin-top:1px}'
    +'#r4ats .dot{width:20px;height:20px;border-radius:50%;display:grid;place-items:center;font:900 .72rem system-ui,sans-serif;color:#fff;background:#f59e0b;margin-top:1px}#r4ats .ri.fail .dot{background:#dc2626}'
    +'#r4ats .ri .tip{margin:8px 0 0 32px;font-size:.84rem;color:#44403c;line-height:1.45}'
    +'#r4ats .ql{list-style:none;margin:8px 0 0 32px;padding:0;display:grid;gap:6px}#r4ats .ql li{display:grid;grid-template-columns:16px 1fr;gap:6px;background:#fef2f2;border-radius:10px;padding:7px 9px;font-size:.8rem;color:#57534e}#r4ats .ql li span{color:#dc2626;font-weight:900}#r4ats .ql q{font-style:italic}'
    +'#r4ats .fx1{margin:10px 0 0 32px;border:1.5px solid #fdba74;background:#fff;color:#9a3412;border-radius:10px;padding:7px 12px;font:800 .8rem system-ui,sans-serif;cursor:pointer}'
    +'#r4ats .rgd{display:grid;gap:6px;margin-top:4px}#r4ats .rgd div{display:grid;grid-template-columns:22px 1fr;column-gap:10px;font-size:.84rem;font-weight:650;color:#44403c;padding:6px 12px}#r4ats .rgd span{grid-row:1/3;width:20px;height:20px;border-radius:50%;background:#16a34a;color:#fff;display:grid;place-items:center;font-size:.68rem;font-weight:900}#r4ats .rgd small{font-weight:500;color:#78716c;font-size:.76rem}'
    +'#r4ats .rok{color:#15803d;font-weight:700;font-size:.88rem;margin:4px 0 10px}'
    +'#r4ats .sk{display:grid;justify-items:center;gap:8px;margin:18px 0 6px}#r4ats .sk i{display:block;border-radius:99px;background:linear-gradient(90deg,#eee8df 25%,#f8f4ee 50%,#eee8df 75%);background-size:200% 100%;animation:r4atsSh 1.1s linear infinite}'
    +'@keyframes r4atsSh{to{background-position:-200% 0}}'
    +'@media(prefers-reduced-motion:reduce){#r4ats .pv .sl,#r4ats .st .ic.sp{animation:none}#r4ats .cf{display:none}#r4ats .st li,#r4ats .cd li,#r4ats .tw{transition:none}}';
    s.textContent+=s.textContent.split('#r4ats ').join('.r4as ').replace(/\.r4as \.ab[^}]*\}/g,'');
    document.head.appendChild(s);
  }
  function css3(){
    if($('r4atsCss3')) return; var s=document.createElement('style'); s.id='r4atsCss3'; s.textContent=''
    /* frame */
    +'#r4ats .ab.xp{background:#fffdf9}'
    +'#r4ats .xh{padding:14px 16px 10px;gap:10px;border-bottom:1px solid #f3ece2}'
    +'#r4ats .xh .lgi{flex:none;width:32px;height:32px;border-radius:10px;display:grid;place-items:center;background:linear-gradient(135deg,#fb923c,#ea580c);color:#fff;box-shadow:0 6px 14px -8px rgba(234,88,12,.9)}#r4ats .xh .lgi svg{width:18px;height:18px}'
    +'#r4ats .xh .lgt{display:flex;flex-direction:column;min-width:0}#r4ats .xh .lg{font:800 .98rem/1.2 system-ui,-apple-system,"Segoe UI",sans-serif;letter-spacing:-.01em;text-transform:none;color:#1c1917}#r4ats .xh .lgs{font-size:.72rem;font-weight:600;color:#8a7f74}'
    +'#r4ats .xh .ax{width:34px;height:34px;font-size:17px;background:#f5f1ea}'
    +'#r4ats .stp{display:flex;gap:6px;padding:10px 20px 0}#r4ats .stp i{flex:1;height:4px;border-radius:99px;background:#efe7dc;transition:background .3s}#r4ats .stp i.on{background:linear-gradient(90deg,#fb923c,#ea580c)}'
    +'#r4ats .xb{padding:14px 20px 16px}'
    +'#r4ats .xf{background:#fffdf9;border-top:1px solid #f3ece2;padding:12px 16px calc(12px + env(safe-area-inset-bottom,0px));gap:4px}'
    +'#r4ats .xf .ln{font-size:.84rem;padding:6px}'
    +'@media(min-width:640px){#r4ats .xf{grid-template-columns:1fr auto;align-items:center;gap:12px}#r4ats .xf .ln{order:-1;justify-self:start}#r4ats .xf .go{min-width:280px}#r4ats .xf .xs{grid-column:1/-1}}'
    /* scan */
    +'#r4ats .sc{gap:14px;padding-top:0}'
    +'#r4ats .bed{width:100%;display:grid;place-items:center;padding:18px 0 16px;border-radius:18px;background:#f6f0e7 radial-gradient(#e7dccd 1px,transparent 1.2px) 0 0/14px 14px}'
    +'#r4ats .bed .pg{margin-top:12px}'
    +'#r4ats .st{max-width:none;gap:2px;background:#fff;border:1px solid #f0e8dd;border-radius:16px;padding:6px 12px}'
    +'#r4ats .st li{padding:8px 0;border-bottom:1px solid #f6f0e8}#r4ats .st li:last-child{border-bottom:0}'
    +'@media(max-height:740px){#r4ats .pv{width:150px;height:212px}#r4ats .bed{padding:12px 0}#r4ats .bed .pg{width:150px;margin-top:10px}#r4ats .st li{padding:5px 0}#r4ats .st b{font-size:.86rem}#r4ats .st small{font-size:.74rem}}'
    /* meet */
    +'#r4ats .mh{display:flex;align-items:center;gap:14px;margin-bottom:14px}#r4ats .mh .av{flex:none;margin:0;width:54px;height:54px;border-radius:16px;font-size:1.3rem}'
    +'#r4ats .mh h2{margin:0;font-size:1.38rem;line-height:1.15}#r4ats .mh small{display:block;font-size:.8rem;color:#8a7f74;font-weight:600;margin-top:3px}'
    +'#r4ats .chips{display:flex;flex-wrap:wrap;gap:6px;margin:0 0 14px}#r4ats .chip{display:inline-flex;align-items:center;gap:6px;padding:6px 10px;border-radius:10px;background:#fff;border:1px solid #efe7dc;font-size:.8rem;font-weight:700;color:#44403c}#r4ats .chip svg{width:14px;height:14px;color:#ea580c;flex:none}'
    +'#r4ats .qt{position:relative;background:#fff;border:1px solid #efe7dc;border-radius:16px;padding:14px 14px 12px 44px;margin:0 0 12px}#r4ats .qt:before{content:"\\201C";position:absolute;left:12px;top:2px;font:800 2.6rem/1 Georgia,serif;color:#fdba74}'
    +'#r4ats .qt small{display:block;font-size:.7rem;font-weight:800;letter-spacing:.06em;text-transform:uppercase;color:#9a6b4f;margin-bottom:4px}#r4ats .qt p{margin:0;font-size:.92rem;line-height:1.45;color:#292524;font-style:italic}'
    +'#r4ats .gain{display:flex;gap:10px;align-items:center;background:#ecfdf3;border:1px solid #bbf7d0;border-radius:14px;padding:11px 12px;font-size:.86rem;color:#14532d;margin:0 0 12px}#r4ats .gain b{font-weight:800}#r4ats .gain .gi{flex:none;width:28px;height:28px;border-radius:9px;background:#16a34a;color:#fff;display:grid;place-items:center;font-weight:900}'
    +'#r4ats .mt p.nx{font-size:.86rem;color:#78716c;margin:2px 0 0}'
    /* score hero */
    +'#r4ats .hero{position:relative;border-radius:20px;padding:16px 16px 14px;text-align:center;border:1px solid var(--bd);background:linear-gradient(180deg,var(--tint) 0%,#fff 78%)}'
    +'#r4ats .hero .gw{margin:4px 0 0}#r4ats .hero .gw svg{width:200px;height:112px}#r4ats .hero .num{bottom:0}#r4ats .hero .num b{font-size:2.8rem}#r4ats .hero .num b small{font-size:.95rem}'
    +'#r4ats .bp{display:inline-flex;align-items:center;gap:6px;margin-top:8px;padding:4px 12px;border-radius:99px;font-size:.78rem;font-weight:800;color:#fff}'
    +'#r4ats .hero h2{margin:10px 0 4px;font-size:1.12rem;line-height:1.3;letter-spacing:-.01em;text-wrap:balance}#r4ats .hero .lead{margin:0 auto;max-width:34ch;font-size:.84rem;color:#57534e}'
    +'#r4ats .hero .iss{margin-top:10px;line-height:1.5}#r4ats .hero .svs{margin-bottom:6px}'
    +'#r4ats .hero .sk{margin:6px 0 4px}'
    /* sections */
    +'#r4ats .sec{margin-top:14px;background:#fff;border:1px solid #f0e8dd;border-radius:18px;padding:14px 14px 8px}#r4ats .sec h4{display:flex;justify-content:space-between;align-items:baseline;margin:0 0 8px;font-size:.95rem}#r4ats .sec h4 small{font-size:.74rem;font-weight:600;color:#8a7f74}'
    +'#r4ats .bk{display:grid;width:100%;grid-template-columns:1fr auto 14px;gap:4px 10px;align-items:center;border:0;background:none;padding:9px 0;border-bottom:1px solid #f6f0e8;text-align:left;cursor:pointer;font:650 .86rem system-ui,sans-serif;color:#292524}#r4ats .bk:last-child{border-bottom:0}'
    +'#r4ats .bk em{font-style:normal;font-weight:800;font-variant-numeric:tabular-nums;font-size:.84rem}#r4ats .bk svg{width:14px;height:14px;color:#c4b5a3}#r4ats .bk .bar{grid-column:1/3;height:6px;border-radius:99px;background:#efeae3;overflow:hidden}#r4ats .bk .bar i{display:block;height:100%;border-radius:99px}'
    +'#r4ats .bk:hover svg{color:#ea580c}'
    +'#r4ats .sec ul{margin:0;padding:0;list-style:none}#r4ats .sec li{display:grid;grid-template-columns:22px 1fr auto;gap:10px;align-items:start;font-size:.86rem;line-height:1.45;color:#292524;padding:9px 0;border-bottom:1px solid #f6f0e8;opacity:0;transform:translateY(6px);transition:opacity .4s,transform .4s}#r4ats .sec li:last-child{border-bottom:0}#r4ats .sec li.on{opacity:1;transform:none}'
    +'#r4ats .sec .ck{width:20px;height:20px;border-radius:50%;background:#16a34a;color:#fff;display:grid;place-items:center;font-size:.7rem;font-weight:900;margin-top:1px}#r4ats .sec q{quotes:"\\201C" "\\201D";color:#57534e;font-style:italic}'
    +'#r4ats .sec li.fxr{cursor:pointer}#r4ats .sec li.fxr:hover b{color:#c2410c}#r4ats .sec .sic{width:20px;height:20px;border-radius:50%;display:grid;place-items:center;font-size:.66rem;font-weight:900;margin-top:1px;color:#fff}'
    +'#r4ats .sec .g2{font-weight:800;font-size:.76rem;color:#15803d;background:#dcfce7;border-radius:99px;padding:2px 8px;white-space:nowrap}'
    +'#r4ats .sec .nt{font-size:.74rem;color:#8a7f74;margin:6px 0 4px}'
    /* report header */
    +'#r4ats .rhd{display:flex;align-items:center;gap:14px;padding:12px 14px;border-radius:18px;border:1px solid var(--bd);background:linear-gradient(135deg,var(--tint),#fff 80%)}'
    +'#r4ats .rhd .gw{margin:0;flex:none}#r4ats .rhd .gw svg{width:112px;height:64px}#r4ats .rhd .num{bottom:-2px}#r4ats .rhd .num b{font-size:1.55rem}#r4ats .rhd .num b small{font-size:.72rem}#r4ats .rhd .num i{display:none}'
    +'#r4ats .rhd .rhi{min-width:0}#r4ats .rhd .rhi b{display:block;font-size:.98rem}#r4ats .rhd .rhi .bp{margin:4px 0 6px}#r4ats .rhd .svs{justify-content:flex-start}#r4ats .rhd .sv{font-size:.72rem;padding:2px 8px}'
    +'#r4ats .rhd .rgi{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0)}'
    +'#r4ats .xh .lgs{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}'
    +'#r4ats .rhd{flex-wrap:wrap;row-gap:8px}#r4ats .rhd>.svs{flex-basis:100%;display:flex;gap:6px;flex-wrap:wrap}'
    +'@media(max-height:700px){#r4ats .pv{width:124px;height:175px}#r4ats .bed .pg{width:124px}#r4ats .sc{gap:10px}#r4ats .bed{padding:10px 0}#r4ats .xb{padding-top:10px}}'
    +'@media(max-width:380px){#r4ats .mh h2{font-size:1.18rem}#r4ats .mh .av{width:46px;height:46px;font-size:1.1rem;border-radius:14px}#r4ats .chip{font-size:.76rem;padding:5px 9px}#r4ats .hero h2{font-size:1.02rem}}'
    +'#r4ats .bar{display:block;padding:0;border-top:0;font-size:inherit}'
    +'.r4as{margin-top:22px}.r4as .sec li{opacity:1;transform:none}.r4as .bk{cursor:pointer}.r4as .acts{display:grid;gap:8px;margin-top:14px}.r4as .acts .go{display:block;width:100%;border:0;border-radius:14px;padding:14px;font:800 1rem system-ui,sans-serif;color:#fff;background:linear-gradient(180deg,#f97316,#ea580c);box-shadow:0 4px 0 #c2410c;cursor:pointer}.r4as .acts .ln{border:0;background:none;font:700 .9rem system-ui,sans-serif;color:#9a3412;padding:8px;cursor:pointer}.r4as .kw .chips2{display:flex;flex-wrap:wrap;gap:6px}.r4as .kw .chips2 span{padding:5px 10px;border-radius:99px;background:#fff7ed;border:1px solid #fed7aa;color:#9a3412;font-size:.8rem;font-weight:700}'
    +    +'@media(prefers-reduced-motion:reduce){#r4ats .sec li{transition:none}}';
    s.textContent+=s.textContent.split('#r4ats ').join('.r4as ').replace(/\.r4as \.ab[^}]*\}/g,'');
    document.head.appendChild(s);
  }
  function tone(sc){ return sc>=80?{tint:'#ecfdf3',bd:'#c7f0d6'}:sc>=65?{tint:'#effcfa',bd:'#c4ece5'}:sc>=50?{tint:'#fff8eb',bd:'#fde3b0'}:{tint:'#fff1f1',bd:'#fecaca'}; }
  var ICO={doc:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 18a8 8 0 1 1 16 0"/><path d="M12 18l4-5"/></svg>',
    role:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="7" width="18" height="13" rx="2"/><path d="M9 7V5a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v2"/></svg>',
    time:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>',
    co:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 21V7l6-3v17"/><path d="M9 21V9l12 4v8"/><path d="M3 21h18"/></svg>',
    sk:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3l2.6 5.6L20 9.3l-4 4 1 5.7-5-2.8-5 2.8 1-5.7-4-4 5.4-.7z"/></svg>',
    chev:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M9 6l6 6-6 6"/></svg>'};
  function shell(inner,foot,o){
    o=o||{}; css(); css2(); css3(); var m=$('r4ats'); if(!m){ m=document.createElement('div'); m.id='r4ats'; m.setAttribute('role','dialog'); m.setAttribute('aria-modal','true'); m.setAttribute('aria-label','ATS score'); document.body.appendChild(m);
      m.addEventListener('click',function(e){ if(e.target===m) close(); }); }
    var stp=o.stage?'<div class="stp" aria-label="Step '+o.stage+' of 3">'+[1,2,3].map(function(n){ return '<i class="'+(n<=o.stage?'on':'')+'"></i>'; }).join('')+'</div>':'';
    m.innerHTML='<div class="ab xp"><div class="xh"><span class="lgi" aria-hidden="true">'+ICO.doc+'</span><span class="lgt"><span class="lg">'+esc(o.title||'ATS score check')+'</span><span class="lgs">'+esc(o.sub||'27 checks · same resume, same score')+'</span></span><button class="ax" type="button" aria-label="Close">×</button></div>'+stp+'<div class="xb">'+inner+'</div>'+(foot?'<div class="xf">'+foot+'</div>':'')+'</div>';
    if(!m.classList.contains('on')){ m.classList.add('on'); try{ if(window.r4uScrollLock) window.r4uScrollLock(true); }catch(e){} }
    m.querySelector('.ax').onclick=close; var ab=m.querySelector('.ab'); if(ab) ab.scrollTop=0; return m;
  }
  function list(a){ a=a.filter(Boolean); return a.length<2?(a[0]||''):a.slice(0,-1).join(', ')+' and '+a[a.length-1]; }
  function clip(s,n){ s=String(s||'').trim().replace(/\s+/g,' '); return s.length>n?s.slice(0,n-1).replace(/\s+\S*$/,'')+'…':s; }
  /* the facts we read from this resume */
  function facts(d){
    d=d||{}; var exp=(d.experience||[]).filter(function(e){ return e&&(e.title||e.co||e.company); });
    var bullets=[]; exp.forEach(function(e){ (e.bullets||[]).forEach(function(b){ b=String(b||'').trim(); if(b) bullets.push(b); }); });
    var sk=(d.skills||[]).map(function(s){ return String(s||'').trim(); }).filter(Boolean);
    var cos=[]; exp.forEach(function(e){ var c=String(e.co||e.company||'').trim(); if(c&&cos.indexOf(c)<0) cos.push(c); });
    var first=String(d.firstName||'').trim()||String(d.name||d.fullName||'').trim().split(/\s+/)[0]||'';
    var title=String(d.jobTitle||'').trim()||String((exp[0]||{}).title||'').trim();
    var best=bullets.filter(function(b){ return NUM.test(b)&&RESULT.test(b); })[0]||bullets.filter(function(b){ return NUM.test(b); })[0]||'';
    var cont=[]; if(/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(String(d.email||'').trim())) cont.push('email'); if(String(d.phone||'').replace(/\D/g,'').length>=10) cont.push('phone'); if(String(d.location||'').trim()) cont.push('city'); if(String(d.linkedin||'').trim()) cont.push('LinkedIn');
    var edu=(d.education||[]).filter(function(e){ return e&&(e.deg||e.degree||e.sch||e.school); });
    var w=words(String(d.summary||'')+' '+bullets.join(' ')+' '+sk.join(' ')).length;
    return {first:first,title:title,exp:exp,bullets:bullets,skills:sk,cos:cos,yrs:yearsExp(exp),best:best,contact:cont,edu:edu,words:w,pages:pages()};
  }
  var PLACE2={experience:'your experience bullets',summary:'your summary',skills:'your skills',contact:'your contact details',education:'your education',template:'the template',length:'the length'};
  /* "what you got right" — passed checks, each with evidence from the resume */
  function rights(r,f){
    var K=byId(r), out=[];
    function ok(id){ return K[id]&&K[id].status==='pass'; }
    if(f.best&&K.metrics&&K.metrics.pts>0) out.push('You show measurable impact — <q>'+esc(clip(f.best,110))+'</q>');
    if(ok('verbs')){ var vs=[]; f.bullets.forEach(function(b){ var w=(b.replace(/^[^A-Za-z]+/,'').split(/\s+/)[0]||''); if(STRONG.test(w)&&vs.indexOf(w)<0) vs.push(w); }); out.push('Your bullets open with strong action verbs'+(vs.length?' like <b>'+esc(list(vs.slice(0,3)))+'</b>':'')+'.'); }
    if(ok('title')&&f.title) out.push('Your target title <b>'+esc(f.title)+'</b> is at the top, where an ATS matches it against job posts.');
    if(ok('skillproof')&&f.skills.length){ var low=(f.bullets.join(' ')+' '+String((data()||{}).summary||'')).toLowerCase(), u=f.skills.filter(function(s){ return s.length>1&&low.indexOf(s.toLowerCase())>=0; }); if(u.length) out.push('Your skills are backed up in your experience (<b>'+esc(list(u.slice(0,3)))+'</b>) — ATS ranks keywords in context higher.'); }
    if(ok('layout')) out.push('A clean single-column layout that applicant-tracking systems read in the right order.');
    if(f.contact.length>=3&&ok('email')&&ok('phone')) out.push('All the contact details an ATS needs are there: '+esc(list(f.contact))+'.');
    if(ok('skills')) out.push('<b>'+f.skills.length+' skills</b> listed — a good range for keyword matching.');
    if(ok('pronouns')&&ok('buzz')) out.push('Professional language: no “I / my” and no clichés.');
    if(ok('expdates')&&f.exp.length) out.push('Every role has clear dates, so your <b>'+(f.yrs?f.yrs+' years':'experience')+'</b> are counted correctly.');
    return out.slice(0,3);
  }
  /* how serious each fix is: critical = an ATS may misread or drop you; warning = recruiters notice; suggestion = polish */
  var CRIT={email:1,phone:1,title:1,sections:1,layout:1,placeholders:1,bullets:1,expdates:1};
  function sev(k){ return (CRIT[k.id]&&k.gain>=1)||(k.status==='fail'&&k.gain>=3)?'critical':(k.status==='fail'||k.gain>=2)?'warning':'suggestion'; }
  var SEV={critical:['Critical','#b91c1c','#fef2f2'],warning:['Warning','#b45309','#fffbeb'],suggestion:['Suggestion','#1d4ed8','#eff6ff']};
  function sevCount(r){ var c={critical:0,warning:0,suggestion:0}; r.fixes.forEach(function(k){ c[sev(k)]++; }); return c; }
  function sevChips(r){ var c=sevCount(r); return ['critical','warning','suggestion'].filter(function(x){ return c[x]; }).map(function(x){ return '<span class="sv" style="color:'+SEV[x][1]+';background:'+SEV[x][2]+'">'+c[x]+' '+SEV[x][0].toLowerCase()+(c[x]>1?'s':'')+'</span>'; }).join(''); }
  function headline(s){ return s>=90?'Excellent! Your resume is ready for most ATS.':s>=80?'Strong resume — a few touches from the top.':s>=70?'Great start! Your resume has a good foundation.':s>=50?'A solid base — a few fixes will make a big difference.':'Let’s get the basics in place first.'; }

  function intro(){
    stopAll(); var d=data(), f=facts(d), r=score(d); last=r; G0={r:r,f:f};
    var seen=false; try{ seen=!MODE&&sessionStorage.getItem('r4atsSeen')===String(r.score); }catch(e){}
    if(seen){ reveal(); return r; }
    var page=null; try{ if(MODE){ if(MODE.preview){ var tmp=document.createElement('div'); tmp.innerHTML=MODE.preview; page=tmp.querySelector('.resume-a4-page')||tmp.firstElementChild; if(page){ tmp.style.cssText='position:fixed;left:-9999px;top:0;width:794px;visibility:hidden'; document.body.appendChild(tmp); var pw=page.offsetWidth; setTimeout(function(){ tmp.remove(); },50); if(!pw) page.style.width='794px'; } } } else page=document.querySelector('#resumeOutput .resume-a4-page')||document.querySelector('#resumeOutput>div'); }catch(e){}
    var steps=[
      ['Reading your resume', f.pages+' page'+(f.pages>1?'s':'')+' · '+f.words+' words'],
      ['Finding your contact details', f.contact.length?'Found '+list(f.contact):'No contact details found'],
      ['Reading your experience', f.exp.length?f.exp.length+' role'+(f.exp.length>1?'s':'')+' · '+f.bullets.length+' bullet'+(f.bullets.length===1?'':'s')+(f.yrs?' · '+f.yrs+' yrs':''):'No roles found'],
      ['Matching skills and keywords', f.skills.length?f.skills.length+' skills · '+clip(list(f.skills.slice(0,3)),40):'No skills listed'],
      ['Checking '+r.cats.reduce(function(a,c){ return a+c.checks.length; },0)+' ATS rules', r.fixes.length?'Found '+r.fixes.length+' thing'+(r.fixes.length>1?'s':'')+' to improve':'Nothing to fix']
    ];
    var m=shell('<div class="sc"><div class="bed"><div class="pv"><div class="ph"><i style="width:60%;height:10px"></i><i style="width:40%"></i><i></i><i></i><i style="width:80%"></i><i></i><i style="width:70%"></i><i></i><i style="width:50%"></i></div><div class="sl"></div></div><div class="pg"><i></i></div></div><ul class="st">'+steps.map(function(s){ return '<li><span class="ic sp"></span><span><b>'+esc(s[0])+'</b><small></small></span></li>'; }).join('')+'</ul></div>','<button type="button" class="xs">Skip ›</button>',{stage:1,sub:'Reading your resume…'});
    /* a live miniature of their own resume */
    try{ if(page){ var pv=m.querySelector('.pv'), w=page.offsetWidth||794, cl=page.cloneNode(true); Array.prototype.forEach.call(cl.querySelectorAll('[id]'),function(n){ n.removeAttribute('id'); }); cl.removeAttribute('id'); cl.removeAttribute('contenteditable'); Array.prototype.forEach.call(cl.querySelectorAll('[contenteditable]'),function(n){ n.removeAttribute('contenteditable'); });
      var box=document.createElement('div'); box.className='pi'; box.style.width=w+'px'; box.style.transform='scale('+((pv.offsetWidth||200)/w)+')'; box.setAttribute('aria-hidden','true'); box.appendChild(cl); pv.querySelector('.ph').remove(); pv.insertBefore(box,pv.firstChild); } }catch(e){}
    var li=m.querySelectorAll('.st li'), go=function(){ stopAll(); meet(); };
    later(function(){ var pg=m.querySelector('.pg i'); if(pg){ pg.style.transitionDuration=((steps.length*850+700)/1000)+'s'; pg.style.width='100%'; } },30);
    m.querySelector('.xs').onclick=function(){ track('intro skip'); go(); };
    Array.prototype.forEach.call(li,function(el,i){
      later(function(){ el.classList.add('on'); try{ var ab=m.querySelector('.ab'), rb=el.getBoundingClientRect(), fb=m.querySelector('.xf').getBoundingClientRect(); if(rb.bottom>fb.top-8) ab.scrollBy({top:rb.bottom-fb.top+16,behavior:RM?'auto':'smooth'}); }catch(e){} },i*850);
      later(function(){ var ic=el.querySelector('.ic'); ic.className='ic ok'; ic.textContent='✓'; el.querySelector('small').textContent=steps[i][1]; },i*850+700);
    });
    later(go,steps.length*850+700);
    track('intro '+r.score); return r;
  }
  var G0=null;
  function meet(){
    if(!G0) return; stopAll(); var f=G0.f, r=G0.r, st=stops(r)[0];
    var chips=[]; if(f.title) chips.push([ICO.role,f.title]); if(f.yrs) chips.push([ICO.time,f.yrs+'+ years']); if(f.cos.length) chips.push([ICO.co,clip(list(f.cos.slice(0,2)),44)]); if(f.skills.length) chips.push([ICO.sk,f.skills.length+' skills']);
    var init=(f.first||'You').charAt(0).toUpperCase();
    var h='<div class="mt"><div class="mh"><div class="av" aria-hidden="true">'+esc(init)+'</div><div><h2>'+(f.first?'Nice to meet you, '+esc(f.first)+'!':'Here’s what we found')+'</h2><small>Here’s how your resume reads to a recruiter</small></div></div>'
      +(chips.length?'<div class="chips tw">'+chips.map(function(c){ return '<span class="chip">'+c[0]+esc(c[1])+'</span>'; }).join('')+'</div>':'')
      +'<p class="tw" style="font-size:.92rem">Your resume positions you for '+(f.title?'<b>'+esc(f.title)+'</b> roles':'the roles you want')+(f.skills.length?', led by '+esc(list(f.skills.slice(0,3))):'')+'.</p>'
      +(f.best?'<div class="qt tw"><small>Your strongest line</small><p>'+esc(clip(f.best,120))+'</p></div>':'')
      +(st?'<div class="gain tw"><span class="gi">↑</span><span>Biggest gain: <b>'+(PLACE2[st.w]||st.w)+'</b> — up to <b>+'+Math.round(st.gain)+' points</b></span></div>':'')
      +'<p class="nx tw">Next: what’s working, and the fixes that matter most.</p></div>';
    var m=shell(h,'<button type="button" class="go" disabled style="opacity:.5">See my score</button>',{stage:2,sub:'What we found'});
    var tw=m.querySelectorAll('.tw'), b=m.querySelector('.go');
    Array.prototype.forEach.call(tw,function(el,i){ later(function(){ el.classList.add('on'); },200+i*450); });
    later(function(){ b.disabled=false; b.style.opacity=''; },200+tw.length*450);
    b.onclick=function(){ reveal(); };
  }
  function gauge(sc,col){
    /* half-circle gauge, radius 90, centre (110,110) */
    var len=Math.PI*90;
    return '<svg viewBox="0 0 220 124" aria-hidden="true"><defs><linearGradient id="r4atsGg" x1="0" x2="1"><stop offset="0" stop-color="#34d399"/><stop offset="1" stop-color="'+col+'"/></linearGradient></defs>'
      +'<path d="M20 110 A90 90 0 0 1 200 110" fill="none" stroke="#ece6dc" stroke-width="18" stroke-linecap="round"/>'
      +'<path class="gv" d="M20 110 A90 90 0 0 1 200 110" fill="none" stroke="url(#r4atsGg)" stroke-width="18" stroke-linecap="round" stroke-dasharray="'+len.toFixed(1)+'" stroke-dashoffset="'+len.toFixed(1)+'" style="transition:stroke-dashoffset 1.3s cubic-bezier(.2,.8,.2,1)"/></svg>';
  }
  function confetti(host){
    if(RM) return; var c=document.createElement('div'); c.className='cf'; var cols=['#f97316','#16a34a','#facc15','#0ea5e9','#ec4899','#a855f7'];
    for(var i=0;i<26;i++){ var e=document.createElement('i'), a=Math.random()*Math.PI*2, dist=70+Math.random()*90; e.style.background=cols[i%cols.length]; e.style.setProperty('--x',Math.round(Math.cos(a)*dist*1.4)+'px'); e.style.setProperty('--y',Math.round(Math.sin(a)*dist-40)+'px'); e.style.setProperty('--r',Math.round(Math.random()*540-270)+'deg'); e.style.animationDelay=(Math.random()*.15).toFixed(2)+'s'; c.appendChild(e); }
    host.appendChild(c); later(function(){ c.remove(); },1800);
  }
  function catShort(n){ return n.replace(/^Can an ATS read it\?$/,'ATS essentials').replace(/^Impact of your experience$/,'Impact').replace(/^Length and brevity$/,'Length').replace(/^Style and language$/,'Style').replace(/^Sections and skills$/,'Sections'); }
  function pcol(p){ return p>=85?'#16a34a':p>=60?'#0d9488':p>=40?'#d97706':'#dc2626'; }
  function catOf(r,id){ for(var i=0;i<r.cats.length;i++) for(var j=0;j<r.cats[i].checks.length;j++) if(r.cats[i].checks[j].id===id) return i; return 0; }
  function sevIcon(k){ var v=SEV[sev(k)]; return '<span class="sic" style="background:'+v[1]+'">'+(sev(k)==='critical'?'!':sev(k)==='warning'?'▲':'★')+'</span>'; }
  function reveal(){
    stopAll(); var d=data(), f=facts(d), r=score(d); last=r; G0={r:r,f:f}; try{ sessionStorage.setItem('r4atsSeen',String(r.score)); }catch(e){}
    var col=r.band.c, tn=tone(r.score), nChecks=r.cats.reduce(function(a,c){ return a+c.checks.length; },0);
    var target=r.score>=90?100:90, ORD={critical:0,warning:1,suggestion:2}, need=r.fixes.slice().sort(function(a,b){ return ORD[sev(a)]-ORD[sev(b)]||b.gain-a.gain; }).slice(0,4), R=rights(r,f);
    var up=Math.round(r.fixes.reduce(function(a,k){ return a+k.gain; },0));
    var h='<div class="sr"><div class="hero" style="--tint:'+tn.tint+';--bd:'+tn.bd+'">'
      +'<div class="sk" aria-hidden="true"><i style="width:180px;height:90px;border-radius:90px 90px 0 0"></i><i style="width:90px;height:20px"></i></div>'
      +'<div class="gw" style="display:none">'+gauge(r.score,col)+'<div class="num"><b style="color:'+col+'">0<small>/100</small></b></div></div>'
      +'<div class="bp" style="background:'+col+'">ATS score · '+esc(r.band.t)+'</div>'
      +'<h2>'+headline(r.score)+'</h2><p class="lead">'+(r.score>=90?'You’re in the top band — polish the last details below.':'Aim for <b>'+target+'+</b>, the top band on this check.')+'</p>'
      +'<p class="iss" style="display:none">'+(r.fixes.length?'<span class="svs">'+sevChips(r)+'</span><br>Fixing them adds up to <b>+'+up+' points</b>':'<b>No issues found</b>')+'</p></div>'
      +'<div class="sec"><h4>Score breakdown <small>'+nChecks+' checks</small></h4>'+r.cats.map(function(c,i){ var p=c.pts/c.max, cc=pcol(p*100); return '<button type="button" class="bk" data-t="'+i+'"><span>'+esc(catShort(c.name))+'</span><em style="color:'+cc+'">'+Math.round(c.pts)+'<span style="color:#a8a29e;font-weight:600">/'+c.max+'</span></em>'+ICO.chev+'<span class="bar"><i style="width:'+(p*100).toFixed(0)+'%;background:'+cc+'"></i></span></button>'; }).join('')
      +'<p class="nt">Modelled on what applicant-tracking systems and recruiters check. Tap a group for details.</p></div>'
      +(R.length?'<div class="sec"><h4>What you got right</h4><ul>'+R.map(function(t){ return '<li><span class="ck">✓</span><span>'+t+'</span><span></span></li>'; }).join('')+'</ul></div>':'')
      +(need.length?'<div class="sec"><h4>Top fixes to reach '+target+'+ <small>tap for details</small></h4><ul>'+need.map(function(k){ var v=SEV[sev(k)]; return '<li class="fxr" data-t="'+catOf(r,k.id)+'" role="button" tabindex="0">'+sevIcon(k)+'<span><b>'+esc(k.label)+'</b><br><small style="color:#78716c"><span style="color:'+v[1]+';font-weight:800">'+v[0]+'</span> · '+esc(k.detail)+'</small></span><span class="g2">+'+fmt(k.gain)+'</span></li>'; }).join('')+'</ul></div>':'')
      +'</div>';
    var m=shell(h,(r.fixes.length?'<button type="button" class="go">Fix them one by one →</button>':'')+'<button type="button" class="ln">See the detailed analysis</button>',{stage:3,sub:nChecks+' checks · consistent every time'});
    var gv=m.querySelector('.gv'), nb=m.querySelector('.num b'), len=Math.PI*90, gw=m.querySelector('.gw');
    later(function(){ var sk=m.querySelector('.sk'); if(sk) sk.remove(); gw.style.display=''; m.querySelector('.iss').style.display=''; },RM?0:700);
    later(function(){ gv.style.strokeDashoffset=(len*(1-r.score/100)).toFixed(1); var t0=0, dur=RM?1:1300; function step(ts){ if(!t0) t0=ts; var p=Math.min(1,(ts-t0)/dur), e=1-Math.pow(1-p,3); nb.firstChild.nodeValue=String(Math.round(r.score*e)); if(p<1) requestAnimationFrame(step); else if(r.score>=70) confetti(gw); } requestAnimationFrame(step); },RM?0:780);
    Array.prototype.forEach.call(m.querySelectorAll('.sec li'),function(el,i){ later(function(){ el.classList.add('on'); },1900+i*260); });
    Array.prototype.forEach.call(m.querySelectorAll('.bk,.fxr'),function(el){ var go=function(){ stopAll(); report(+el.getAttribute('data-t')); }; el.onclick=go; el.onkeydown=function(e){ if(e.key==='Enter'||e.key===' '){ e.preventDefault(); go(); } }; });
    var g=m.querySelector('.go'); if(g) g.onclick=function(){ needPass('guide', function(){ if(MODE&&MODE.onFix){ MODE.onFix('guide'); return; } close(); guide0(); }); };
    m.querySelector('.ln').onclick=function(){ stopAll(); report(); };
    track('reveal '+r.score); return r;
  }


  /* ---------- plain text → resume fields (uploaded PDF / pasted text on the checker page) ----------
     A careful, deterministic reader: headings split the sections, bullet marks split achievements,
     dates mark each role. Runs in the browser; nothing is sent anywhere. */
  var HEAD=[['summary',/^(professional\s+)?(summary|profile|objective|career objective|about( me)?|professional profile|career summary)$/i],
    ['experience',/^((work|professional|relevant|employment)\s+)?(experience|history|employment)( history)?$|^internships?$|^work experience$/i],
    ['education',/^(education|academic(s| qualifications| background)?|qualifications?|educational qualifications?)$/i],
    ['skills',/^((key|technical|core|professional)\s+)?(skills|competencies|expertise|strengths)( & tools| and tools)?$|^tools( & technologies)?$/i],
    ['projects',/^(academic\s+|key\s+)?projects?$/i],
    ['awards',/^(awards?|achievements?|honou?rs?|awards (and|&) achievements|accomplishments)$/i],
    ['certs',/^(certifications?|courses?|training|licenses?)( (and|&) (certifications?|courses?))?$/i],
    ['other',/^(languages?|hobbies|interests|declaration|personal (details|information)|references|extra[- ]curricular( activities)?|volunteer(ing)?)$/i]];
  var BUL=/^\s*([•●▪◦‣∙·\-–—*>✓✔➢➤►]|\d{1,2}[.)])\s+/;
  var DATE=/((jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\.?[\s,'-]*\d{2,4}|\b\d{1,2}[\/.-]\d{2,4}\b|\b(19|20)\d\d\b)\s*(–|—|-|to)\s*((jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\.?[\s,'-]*\d{2,4}|\b\d{1,2}[\/.-]\d{2,4}\b|\b(19|20)\d\d\b|present|current|now|till date|ongoing)/i;
  var DEG=/\b(b\.?\s?tech|m\.?\s?tech|b\.?e\b|m\.?e\b|b\.?sc|m\.?sc|b\.?com|m\.?com|bba|mba|bca|mca|b\.?a\b|m\.?a\b|ph\.?d|diploma|bachelor|master|pgdm|pgdbm|ca\b|cs\b|12th|10th|hsc|ssc|intermediate|matriculation|class (x|xii))/i;
  var SCH=/\b(university|college|institute|school|academy|iit|nit|iim|vidyalaya|polytechnic)\b/i;
  function headOf(l){ var t=l.replace(/[:\-–—|•]+$/,'').replace(/\s+/g,' ').trim(); if(t.length>48||words(t).length>5) return null; for(var i=0;i<HEAD.length;i++) if(HEAD[i][1].test(t)) return HEAD[i][0]; return null; }
  function fromText(text){
    var L=String(text||'').replace(/\r/g,'').split('\n').map(function(x){ return x.replace(/\s+/g,' ').trim(); }).filter(Boolean);
    var d={firstName:'',lastName:'',jobTitle:'',email:'',phone:'',location:'',linkedin:'',summary:'',experience:[],education:[],skills:[],awards:[]};
    var all=L.join('\n');
    var em=all.match(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/); if(em) d.email=em[0];
    var ph=all.match(/(\+?\d[\d\s-]{8,}\d)/); if(ph&&ph[1].replace(/\D/g,'').length>=10) d.phone=ph[1].trim();
    var li=all.match(/(https?:\/\/)?(www\.)?linkedin\.com\/in\/[A-Za-z0-9_-]+/i); if(li) d.linkedin=li[0]; else if(/\blinkedin\b/i.test(all.split('\n').slice(0,8).join(' '))) d.linkedin='linkedin';
    /* header: everything before the first section heading */
    var first=L.findIndex(function(l){ return !!headOf(l); }); if(first<0) first=Math.min(L.length,6);
    var hdr=L.slice(0,first);
    var nameL=hdr.find(function(l){ return !/@|\d{3}|linkedin|http/i.test(l)&&words(l).length<=5; })||'';
    var nm=words(nameL); d.firstName=nm[0]||''; d.lastName=nm.slice(1).join(' ');
    hdr.forEach(function(l){ if(l===nameL) return;
      l.split(/\s*[|•·●]\s*/).forEach(function(seg){ seg=seg.trim(); if(!seg||/@|linkedin|http|\d{5}/i.test(seg)) return;
        if(!d.location&&/^[A-Z][A-Za-z .]+,\s*[A-Z][A-Za-z .]+$/.test(seg)&&words(seg).length<=5) d.location=seg;
        else if(!d.jobTitle&&words(seg).length<=7&&!/\d/.test(seg)&&!/,/.test(seg)) d.jobTitle=seg; }); });
    /* sections */
    var sec='header', S={}; L.slice(first).forEach(function(l){ var h=headOf(l); if(h){ sec=h; S[sec]=S[sec]||[]; return; } (S[sec]=S[sec]||[]).push(l); });
    d.summary=(S.summary||[]).map(function(l){ return l.replace(BUL,''); }).join(' ').trim();
    /* experience: a non-bullet line with a date (or the line after it) starts a role; bullets belong to it */
    var cur=null, exL=S.experience||[], hasBul=exL.some(function(l){ return BUL.test(l); });
    exL.forEach(function(l){
      var isB=BUL.test(l)||(!hasBul&&words(l).length>=8&&!DATE.test(l));
      if(isB){ if(!cur){ cur={title:'',co:'',start:'',end:'',bullets:[]}; d.experience.push(cur); }
        var b=l.replace(BUL,'').trim(); if(!BUL.test(l)&&cur.bullets.length&&/^[a-z(]/.test(b)) cur.bullets[cur.bullets.length-1]+=' '+b; else cur.bullets.push(b); return; }
      if(cur&&cur.bullets.length&&BUL.test(l)===false&&/^[a-z(,]/.test(l)){ cur.bullets[cur.bullets.length-1]+=' '+l; return; }
      var dm=l.match(DATE);
      if(!cur||cur.bullets.length||(dm&&cur.start)){ cur={title:'',co:'',start:'',end:'',bullets:[]}; d.experience.push(cur); }
      if(dm){ var parts=dm[0].split(/\s*(?:–|—|-|to)\s*/i); if(!cur.start){ cur.start=parts[0]||''; cur.end=parts[parts.length-1]||''; } l=l.replace(dm[0],'').replace(/[|,·•()\s–—-]+$/,'').replace(/^[|,·•()\s–—-]+/,'').trim(); }
      if(!l) return; var bits=l.split(/\s+(?:at|@|\||·|–|—)\s+|,\s+/);
      if(!cur.title){ cur.title=bits[0]; if(bits[1]&&!cur.co) cur.co=bits.slice(1).join(', '); } else if(!cur.co) cur.co=l;
    });
    d.experience=d.experience.filter(function(e){ return e.title||e.co||e.bullets.length; });
    /* education */
    var ed=null; (S.education||[]).forEach(function(l){ l=l.replace(BUL,''); var yr=(l.match(/\b(19|20)\d\d\b(?!.*\b(19|20)\d\d\b)/)||[''])[0];
      if(DEG.test(l)||!ed){ ed={deg:'',sch:'',yr:''}; d.education.push(ed); }
      var bare=l.replace(/\b(19|20)\d\d\b/g,'').replace(/[\s|,·–—-]+/g,'').length===0;
      if(bare){ if(yr) ed.yr=yr; return; }
      if(DEG.test(l)&&!ed.deg) ed.deg=l.replace(/\b(19|20)\d\d\b.*$/,'').replace(/[|,–—-]\s*$/,'').trim(); else if(SCH.test(l)&&!ed.sch) ed.sch=l.replace(/\b(19|20)\d\d\b.*$/,'').trim(); else if(!ed.deg) ed.deg=l; else if(!ed.sch) ed.sch=l.replace(/\b(19|20)\d\d\b.*$/,'').replace(/\s*[·|]\s*(c?gpa|percentage|cgpa)[^·|]*$/i,'').trim();
      if(yr) ed.yr=yr; if(DEG.test(l)&&SCH.test(l)&&!ed.sch) ed.sch=l; });
    /* skills */
    (S.skills||[]).forEach(function(l){ l=l.replace(BUL,'').replace(/^[A-Za-z &/]{2,30}:\s*/,''); l.split(/\s*[,|;•·●]\s*|\s{2,}/).forEach(function(x){ x=x.trim().replace(/\.$/,''); if(x&&words(x).length<=4&&x.length<=40&&d.skills.indexOf(x)<0) d.skills.push(x); }); });
    d.awards=(S.awards||[]).concat(S.certs||[]).map(function(l){ return l.replace(BUL,''); });
    return d;
  }

  /* a clean one-page rendering of the resume fields, for the scan preview off the builder */
  function miniDoc(d){
    var f=facts(d), h='<div class="resume-a4-page" style="width:794px;min-height:1123px;background:#fff;padding:56px 60px;box-sizing:border-box;font:15px/1.5 system-ui,-apple-system,Segoe UI,sans-serif;color:#1f2937">'
      +'<div style="font-size:34px;font-weight:800;color:#111827">'+esc(((d.firstName||'')+' '+(d.lastName||'')).trim()||'Your name')+'</div>'
      +(f.title?'<div style="font-size:18px;font-weight:700;color:#c2410c;margin-top:2px">'+esc(f.title)+'</div>':'')
      +'<div style="font-size:13px;color:#6b7280;margin-top:6px">'+esc([d.email,d.phone,d.location].filter(Boolean).join('  ·  '))+'</div>';
    function sec(t,b){ return b?'<div style="margin-top:22px"><div style="font-size:13px;font-weight:800;letter-spacing:.1em;text-transform:uppercase;color:#111827;border-bottom:2px solid #e5e7eb;padding-bottom:4px;margin-bottom:8px">'+t+'</div>'+b+'</div>':''; }
    h+=sec('Summary',d.summary?'<div>'+esc(clip(d.summary,420))+'</div>':'');
    h+=sec('Experience',f.exp.slice(0,4).map(function(e){ return '<div style="margin-bottom:10px"><div style="font-weight:700">'+esc(e.title||'')+(e.co||e.company?' · <span style="font-weight:600;color:#4b5563">'+esc(e.co||e.company)+'</span>':'')+'<span style="float:right;color:#6b7280;font-size:13px">'+esc([e.start||e.startDate,e.end||e.endDate].filter(Boolean).join(' – '))+'</span></div><ul style="margin:4px 0 0 18px;padding:0">'+(e.bullets||[]).slice(0,5).map(function(b){ return '<li>'+esc(clip(b,150))+'</li>'; }).join('')+'</ul></div>'; }).join(''));
    h+=sec('Education',f.edu.map(function(e){ return '<div><b>'+esc(e.deg||e.degree||'')+'</b> · '+esc(e.sch||e.school||'')+' <span style="color:#6b7280">'+esc(e.yr||e.year||'')+'</span></div>'; }).join(''));
    h+=sec('Skills',f.skills.length?'<div>'+f.skills.slice(0,18).map(function(x){ return '<span style="display:inline-block;margin:0 6px 6px 0;padding:3px 10px;border-radius:99px;background:#f3f4f6;font-size:13px">'+esc(x)+'</span>'; }).join('')+'</div>':'');
    return h+'</div>';
  }
  /* the score card + breakdown + top fixes, drawn on the page itself (same look as the popup) */
  function summaryHTML(r){
    var col=r.band.c, tn=tone(r.score), len=Math.PI*90, up=Math.round(r.fixes.reduce(function(a,k){ return a+k.gain; },0)), ORD={critical:0,warning:1,suggestion:2};
    var need=r.fixes.slice().sort(function(a,b){ return ORD[sev(a)]-ORD[sev(b)]||b.gain-a.gain; }).slice(0,5);
    return '<div class="hero" style="--tint:'+tn.tint+';--bd:'+tn.bd+'"><div class="gw">'+gauge(r.score,col).replace('stroke-dashoffset="'+len.toFixed(1)+'"','stroke-dashoffset="'+(len*(1-r.score/100)).toFixed(1)+'"')+'<div class="num"><b style="color:'+col+'">'+r.score+'<small>/100</small></b></div></div>'
      +'<div class="bp" style="background:'+col+'">ATS score · '+esc(r.band.t)+'</div><h2>'+headline(r.score)+'</h2>'
      +'<p class="iss">'+(r.fixes.length?'<span class="svs">'+sevChips(r)+'</span><br>Fixing them adds up to <b>+'+up+' points</b>':'<b>No issues found</b>')+'</p></div>'
      +'<div class="sec"><h4>Score breakdown <small>'+r.cats.reduce(function(a,c){ return a+c.checks.length; },0)+' checks · tap for details</small></h4>'+r.cats.map(function(c,i){ var p=c.pts/c.max, cc=pcol(p*100); return '<button type="button" class="bk" data-t="'+i+'"><span>'+esc(catShort(c.name))+'</span><em style="color:'+cc+'">'+Math.round(c.pts)+'<span style="color:#a8a29e;font-weight:600">/'+c.max+'</span></em>'+ICO.chev+'<span class="bar"><i style="width:'+(p*100).toFixed(0)+'%;background:'+cc+'"></i></span></button>'; }).join('')+'</div>'
      +(need.length?'<div class="sec"><h4>Fix these first</h4><ul>'+need.map(function(k){ var v=SEV[sev(k)]; return '<li class="fxr" data-t="'+catOf(r,k.id)+'" role="button" tabindex="0">'+sevIcon(k)+'<span><b>'+esc(k.label)+'</b><br><small style="color:#78716c"><span style="color:'+v[1]+';font-weight:800">'+v[0]+'</span> · '+esc(k.detail)+'</small></span><span class="g2">+'+fmt(k.gain)+'</span></li>'; }).join('')+'</ul></div>':'');
  }
  function mountSummary(el,r){
    css(); css2(); css3(); el.innerHTML='<div class="r4as">'+summaryHTML(r)+'<div class="acts">'+(r.fixes.length?'<button type="button" class="go">Fix them in the builder →</button>':'')+'<button type="button" class="ln">See the detailed analysis</button></div></div>';
    Array.prototype.forEach.call(el.querySelectorAll('.bk,.fxr'),function(b){ var go=function(){ report(+b.getAttribute('data-t')); }; b.onclick=go; b.onkeydown=function(e){ if(e.key==='Enter'||e.key===' '){ e.preventDefault(); go(); } }; });
    var g=el.querySelector('.acts .go'); if(g) g.onclick=function(){ needPass('guide', function(){ if(MODE&&MODE.onFix) MODE.onFix('guide'); }); };
    el.querySelector('.acts .ln').onclick=function(){ report(); };
  }
  /* the same screens for a resume that is not in the builder (the free ATS checker page).
     o = {data, env:{pages,twoCol,photo}, preview:html|null, onFix:function(kind, where)} */
  function check(o){ MODE=o||{}; ENV=MODE.env||null; if(!MODE.preview&&MODE.data) MODE.preview=miniDoc(MODE.data); try{ sessionStorage.removeItem('r4atsSeen'); }catch(e){} return intro(); }

  /* arriving from the free ATS checker page: /?ats=1 (guided fixes) or /?ats=1&w=experience (that place) */
  (function(){
    var q=location.search||''; if(!/[?&]ats=1(&|$)/.test(q)) return;
    var w=(q.match(/[?&]w=([a-z]+)/)||[])[1]||'';
    try{ history.replaceState(null,'',location.pathname+location.hash); }catch(e){}
    var t0=Date.now();
    (function wait(){
      var ok=false; try{ ok=typeof currentStep!=='undefined'&&currentStep===8&&typeof lastResumeData!=='undefined'&&lastResumeData&&(lastResumeData.experience||lastResumeData.summary)&&document.querySelector('#resumeOutput .resume-a4-page'); }catch(e){}
      if(!ok){ if(Date.now()-t0<15000) setTimeout(wait,400); return; }
      setTimeout(function(){ track('from checker '+(w||'guide')); if(w&&w!=='length') needPass('guide', function(){ openWhere(w); }); else guide(); },900);
    })();
  })();
  window.R4UATS={hasPass:hasPass, needPass:needPass, score:score, open:function(){ MODE=null; ENV=null; return intro(); }, check:check, fromText:fromText, summary:mountSummary, report:report, reveal:reveal, guide:guide, close:close};
  /* the rest of the site (Refine panel, review, resume tips) reads computeATSScore: give it the same number */
  function siteScore(d){ var r=score(d||data()), items=[]; r.cats.forEach(function(c){ c.checks.forEach(function(k){ items.push({label:k.label,status:k.status}); }); }); return {score:r.score, items:items}; }
  /* on the live site the page's own scripts can load after this file and define their older
     computeATSScore: keep ours (a later assignment is ignored) so there is only ever one number */
  function lock(){ try{ Object.defineProperty(window,'computeATSScore',{configurable:true,get:function(){ return siteScore; },set:function(){}}); }catch(e){ try{ window.computeATSScore=siteScore; }catch(e2){} } }
  /* the built site moves the core script (which declares its own computeATSScore) after this file:
     put ours back once every script has run */
  lock(); document.addEventListener('DOMContentLoaded',lock); window.addEventListener('load',lock); setTimeout(lock,1500);
})();
