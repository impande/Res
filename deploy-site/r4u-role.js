/* r4u-role.js — role intelligence for the resume builder.
   Works out a "role profile" from the job title (+ years of experience) and uses it to:
     • show "Tailoring for: <role> · <level>" under the Job Title field
     • mark the best templates for the role in the template grid (recommend only — never switches)
     • a "Tailored for your role" card on the Generate step (templates, section order, sections to add, length)
     • bullet ideas on Experience, role skills on Skills
     • tell the AI the role, so bullets/summary are written the way recruiters for that role expect
   Exposes window.R4U_ROLE (also used by the chat builder). */
(function(){
  'use strict';
  if(window.R4U_ROLE) return;

  /* ── role families ── order matters: first match wins ── */
  var FAM=[
    {id:'data', label:'Data & Analytics', re:/\b(data|analytics?|bi developer|power ?bi|tableau|machine learning|ml engineer|ai engineer|deep learning|nlp|statistic|scientist|mis executive)\b/i,
      tpl:['pulse','atlas','linea','monoline-teal'],
      skills:['SQL','Python','Excel','Power BI','Tableau','Statistics','Pandas','Data Visualisation','A/B Testing','Machine Learning'],
      bullets:['Built a [tool] dashboard tracking [metric] for [team], cutting weekly reporting time by [X]%','Analysed [X]M rows of [data] to find [insight], which raised [metric] by [X]%','Automated [report/pipeline] in Python, saving [X] hours a month','Built a [model type] model that predicts [outcome] with [X]% accuracy'],
      add:['Projects','Certifications']},
    {id:'tech', label:'Software & IT', re:/\b(software|developer|programmer|full ?stack|front ?end|back ?end|devops|sre|cloud|qa|tester|testing|automation engineer|android|ios|mobile|web|java|python|react|node|\.net|php|salesforce|sap|it support|system admin|sysadmin|network|cyber|security engineer|database|dba|tech lead|engineering manager|(vp|head|director|chief) (of )?engineering|cto|architect.*(software|solution|cloud)|(software|solution|cloud).*architect)\b/i,
      tpl:['atlas','linea','carbon','tech','monoline-blue'],
      skills:['JavaScript','Python','Java','React','Node.js','SQL','Git','REST APIs','AWS','Docker'],
      bullets:['Built [feature/service] in [tech] used by [X] users, improving [metric] by [X]%','Cut [page load / API response] time from [X]s to [Y]s by [what you changed]','Automated [process] with [tool], saving the team [X] hours a week','Fixed [X] production issues and raised test coverage from [X]% to [Y]%'],
      add:['Projects','Certifications','GitHub link']},
    {id:'product', label:'Product & Projects', re:/\b(product (manager|owner|lead|analyst)|project (manager|coordinator|lead)|program(me)? manager|scrum|business analyst|pmo|delivery manager|apm)\b/i,
      tpl:['pulse','atlas','summit','meridian-navy'],
      skills:['Product Strategy','Roadmapping','Agile / Scrum','Stakeholder Management','JIRA','User Research','Requirements Gathering','SQL','A/B Testing','OKRs'],
      bullets:['Led [product/feature] from idea to launch with [X] engineers, reaching [X] users in [X] months','Grew [metric] by [X]% by [what you changed], based on [data / user research]','Ran sprint planning for [X] teams and cut delivery time by [X]%','Defined OKRs and a roadmap for [area], aligning [X] stakeholders'],
      add:['Certifications']},
    {id:'design', label:'Design & Creative', re:/\b(design(er)?|ux|ui|graphic|visual|motion|animator|video|editor|photograph|illustrat|artist|creative|interior|fashion|architect(ure)?)\b/i,
      tpl:['vista','folio','cascade-violet','chronicle-rose','creative'],
      skills:['Figma','Adobe Photoshop','Illustrator','UI Design','UX Research','Prototyping','Typography','Design Systems','Canva','After Effects'],
      bullets:['Redesigned [product/page], lifting [conversion / engagement] by [X]%','Created [X] campaign creatives for [brand] seen by [X]K people','Built a design system of [X] components used across [X] products','Ran [X] user tests that shaped the [feature] redesign'],
      add:['Portfolio link','Projects']},
    {id:'sales', label:'Sales & Marketing', re:/\b(sales|marketing|business development|bde|bdm|\bbd\b|seo|sem|content|copywriter|social media|brand|growth|digital|performance market|account (manager|executive)|relationship manager|key account|pre.?sales|telesales|channel)\b/i,
      tpl:['summit','cascade-coral','vertex-orange','pulse'],
      skills:['Lead Generation','Negotiation','CRM (Salesforce / Zoho)','Client Relationship','B2B Sales','Digital Marketing','SEO','Google Ads','Market Research','Presentation'],
      bullets:['Achieved [X]% of a ₹[X] lakh annual target, ranking #[X] of [X] in the team','Opened [X] new accounts in [region], adding ₹[X] lakh in revenue','Grew [channel] leads by [X]% at [X]% lower cost per lead','Ran a [campaign] that reached [X]K people and brought [X] sign-ups'],
      add:['Certifications']},
    {id:'finance', label:'Finance & Accounts', re:/\b(account(ant|s|ing)?|finance|financial|\bca\b|chartered|cfa|cma|audit(or)?|tax|gst|bank(ing|er)?|credit|loan|investment|equity|treasury|actuar|bookkeep|payroll|accounts payable|accounts receivable)\b/i,
      tpl:['classic','regent','executive-navy','oxford-navy','ledger-navy'],
      skills:['Tally','GST','Financial Reporting','Excel (Advanced)','Reconciliation','Budgeting','Taxation','Audit','SAP FICO','Accounts Payable'],
      bullets:['Closed monthly books for [X] entities [X] days faster by [what you changed]','Managed GST filing for ₹[X] crore turnover with zero penalties','Reconciled [X] accounts a month, clearing ₹[X] lakh of old mismatches','Built a budget model in Excel that cut costs by [X]%'],
      add:['Certifications']},
    {id:'hr', label:'HR & Admin', re:/\b(hr|human resources?|recruit(er|ment)?|talent|people (ops|operations|partner)|admin(istrator|istration)?|office (manager|assistant|administrator)|executive assistant|secretary|receptionist|front office)\b/i,
      tpl:['summit','atlas','aria-sky','meridian-teal'],
      skills:['Recruitment','Onboarding','HRMS','Payroll','Employee Engagement','Labour Law','MS Office','Vendor Management','Communication','Interviewing'],
      bullets:['Hired [X] people a quarter for [roles], cutting time-to-hire from [X] to [Y] days','Ran onboarding for [X] new joiners and raised 90-day retention to [X]%','Managed payroll for [X] employees with zero errors','Organised [X] engagement events, lifting survey scores by [X] points'],
      add:['Certifications']},
    {id:'ops', label:'Operations & Supply Chain', re:/\b(operations?|supply chain|logistics?|procure(ment)?|purchas(e|ing)|warehouse|inventory|store keeper|merchandis(er|ing)|dispatch|fleet|vendor)\b/i,
      tpl:['atlas','ledger-green','meridian-slate','summit'],
      skills:['Supply Chain','Inventory Management','Vendor Management','SAP MM','Logistics','Excel','Process Improvement','Procurement','Forecasting','Team Handling'],
      bullets:['Cut inventory costs by [X]% by [what you changed] across [X] warehouses','Managed [X] vendors and saved ₹[X] lakh a year in procurement','Improved on-time delivery from [X]% to [Y]% for [X] orders a month','Led a team of [X] and raised daily output by [X]%'],
      add:['Certifications']},
    {id:'health', label:'Healthcare & Pharma', re:/\b(doctor|physician|mbbs|nurse|nursing|pharma(cist|ceutical)?|medical|clinic(al)?|hospital|lab technician|physio(therapist)?|dentist|health|patient|radiolog|medical representative)\b/i,
      tpl:['aria-mint','fresh','summit','oxford-forest'],
      skills:['Patient Care','Clinical Procedures','Medical Records','BLS / ACLS','Pharmacology','Infection Control','EMR Systems','Counselling','Team Work','Compassion'],
      bullets:['Cared for [X] patients a day in the [department] ward','Cut patient waiting time by [X]% by [what you changed]','Maintained accurate records for [X] patients with zero audit issues','Trained [X] junior staff on [procedure / protocol]'],
      add:['Certifications','Licences / registration']},
    {id:'teach', label:'Teaching & Academia', re:/\b(teacher|teaching|lecturer|professor|tutor|faculty|academic|research(er)?|principal|trainer|educat(or|ion)|counsellor|phd)\b/i,
      tpl:['academic','oxford-ink','classic','aria-sky'],
      skills:['Lesson Planning','Classroom Management','Curriculum Design','Student Assessment','Smart Class / EdTech','Communication','Mentoring','Subject Expertise','Parent Communication','Research'],
      bullets:['Taught [subject] to [X] students of class [X], with [X]% scoring above [X]%','Designed [X] lesson plans / a [course] used by [X] teachers','Raised the class pass rate from [X]% to [Y]%','Mentored [X] students for [competition / exam], [X] of whom qualified'],
      add:['Certifications','Publications']},
    {id:'legal', label:'Legal & Compliance', re:/\b(lawyer|legal|advocate|counsel|paralegal|compliance|law|company secretary|\bcs\b)\b/i,
      tpl:['regent','oxford-wine','executive-burgundy','classic'],
      skills:['Legal Research','Drafting','Contract Review','Litigation','Compliance','Corporate Law','Negotiation','Due Diligence','Case Management','Regulatory Filings'],
      bullets:['Drafted and reviewed [X] contracts a month for [type of client]','Handled [X] cases before [court / forum], with [X] decided in favour','Set up a compliance process that cleared [regulation] audits with zero findings','Cut contract turnaround time from [X] to [Y] days'],
      add:['Certifications','Bar registration']},
    {id:'core', label:'Core Engineering', re:/\b(mechanical|civil|electrical|electronics|production|manufactur|quality|site engineer|maintenance|plant|automobile|automotive|chemical|instrumentation|cad|autocad|design engineer|structural|hvac|mep|engineer)\b/i,
      tpl:['atlas','carbon','ledger-indigo','monoline-graphite'],
      skills:['AutoCAD','SolidWorks','Project Planning','Quality Control','Six Sigma','Safety (HSE)','Site Supervision','MS Project','Root Cause Analysis','Team Handling'],
      bullets:['Supervised [X] workers on a ₹[X] crore [project] delivered [X] weeks early','Cut machine downtime by [X]% through a preventive maintenance plan','Reduced rejection rate from [X]% to [Y]% with [quality method]','Designed [part / system] in [software] that saved ₹[X] lakh a year'],
      add:['Projects','Certifications']},
    {id:'govt', label:'Government & PSU', re:/\b(government|govt|psu|ias|ips|upsc|ssc|railway|clerk|constable|defen[cs]e|army|navy|air force|bank po|public sector)\b/i,
      tpl:['classic','simple','oxford-charcoal','executive-black'],
      skills:['Office Administration','File Management','Noting & Drafting','MS Office','Hindi & English Typing','Public Dealing','Record Keeping','Rules & Procedures','Communication','Team Work'],
      bullets:['Handled [X] files a month with zero pending cases','Managed records for [X] people / units under [scheme]','Coordinated [event / drive] covering [X] people','Trained [X] colleagues on [system / process]'],
      add:['Certifications']},
    {id:'service', label:'Customer Service & Retail', re:/\b(customer|support|bpo|call cent(er|re)|telecaller|retail|cashier|store|hotel|hospitality|chef|cook|waiter|steward|front desk|driver|delivery|security guard|beautician|salon)\b/i,
      tpl:['fresh','summit','aria-coral','simple'],
      skills:['Customer Service','Communication','Problem Solving','CRM','English & Hindi','Upselling','Complaint Handling','Billing / POS','Team Work','Time Management'],
      bullets:['Handled [X] customer calls / chats a day with a [X]% satisfaction score','Resolved [X]% of complaints on first contact','Upsold [product] to [X] customers, adding ₹[X] a month','Trained [X] new team members on [process]'],
      add:['Certifications','Languages']}
  ];
  var FRESHER_TPL=['atlas','linea','fresh','carbon'], SENIOR_TPL=['regent','executive-navy','meridian-navy','folio'];
  var FRESHER_RE=/\b(fresher|student|intern(ship)?|trainee|graduate|entry.?level|apprentice)\b/i;
  var SENIOR_RE=/\b(head|director|vp|vice president|chief|cxo|ceo|cto|cfo|coo|general manager|\bgm\b|principal|partner)\b/i;
  var LEAD_RE=/\b(senior|sr\.?|lead|manager|architect)\b/i;

  function family(title){
    var t=String(title||'');
    for(var i=0;i<FAM.length;i++) if(FAM[i].re.test(t)) return FAM[i];
    return null;
  }
  /* years from experience entries: earliest start → latest end (Present = today) */
  function yearsOf(exps){
    var now=new Date().getFullYear()+new Date().getMonth()/12, min=Infinity, max=-Infinity;
    (exps||[]).forEach(function(e){
      var s=String(e.start||e.startDate||''), en=String(e.end||e.endDate||'');
      var ys=(s.match(/(19|20)\d{2}/)||[])[0]; if(!ys) return;
      var ye=/present|current|now|till|date/i.test(en)||!en?now:+((en.match(/(19|20)\d{2}/)||[])[0]||now);
      min=Math.min(min,+ys); max=Math.max(max,ye);
    });
    return isFinite(min)&&isFinite(max)&&max>=min?Math.round((max-min)*10)/10:null;
  }
  function level(title,years){
    var t=String(title||'');
    if(FRESHER_RE.test(t)) return 'fresher';
    if(SENIOR_RE.test(t)||(years!=null&&years>=12)) return 'senior';
    if(years!=null){ if(years<1) return 'fresher'; if(years<3) return 'junior'; if(years<8) return LEAD_RE.test(t)?'mid':'mid'; return 'experienced'; }
    if(LEAD_RE.test(t)) return 'mid';
    return null;
  }
  var LEVEL_LABEL={fresher:'Fresher',junior:'Early career',mid:'Mid-level',experienced:'Experienced',senior:'Senior leader'};

  function profile(title,years,ov){
    var f=family(title), lv=level(title,years);
    /* the user's own choice wins over the guess */
    if(ov){ if(ov.family){ f=ov.family==='general'?null:(FAM.filter(function(x){ return x.id===ov.family; })[0]||f); } if(ov.level&&ov.level!=='auto') lv=ov.level; }
    if(!f&&!lv&&!ov) return null;
    var tpl=(f?f.tpl:['atlas','pulse','summit','linea']).slice();
    if(lv==='fresher') tpl=FRESHER_TPL.concat(tpl);
    if(lv==='senior') tpl=SENIOR_TPL.concat(tpl);
    tpl=tpl.filter(function(x,i){ return tpl.indexOf(x)===i && (typeof TPL_META==='undefined'||TPL_META[x]); }).slice(0,4);
    var order=lv==='fresher'?['summary','education','projects','skills','experience','awards']
            :(f&&(f.id==='tech'||f.id==='data'||f.id==='core'))?['summary','skills','experience','projects','education','awards']
            :(f&&f.id==='teach')?['summary','education','experience','awards','skills']
            :['summary','experience','skills','education','awards'];
    return {
      family:f?f.id:'general', label:f?f.label:'General', level:lv, levelLabel:lv?LEVEL_LABEL[lv]:'',
      title:String(title||'').trim(), years:years, templates:tpl, order:order,
      skills:f?f.skills.slice():[], bullets:f?f.bullets.slice():[], add:f?f.add.slice():[],
      pages:(lv==='senior'||lv==='experienced')?'2 pages are fine':'Keep it to 1 page',
      summaryKind:lv==='fresher'?'career objective':'professional summary',
      bp:blueprint(f?f.id:'general',lv,title), custom:!!ov
    };
  }

  /* ── role blueprints: the sections each kind of job needs, in the order recruiters read them,
       plus what the chat asks for each. Section kinds:
         list  – one or more tap questions (q) → a custom section of "Label: a, b" lines
         text  – one typed answer → a custom section line
         items – named entries (projects, case studies) → AI writes the bullets
         skills– taps that go straight into Skills
         link  – a URL into the GitHub or LinkedIn/Portfolio field ── */
  var LANGS=['English','Hindi','Marathi','Tamil','Telugu','Kannada','Bengali','Gujarati','Malayalam','Punjabi','Urdu'];
  var S={
    lang:{id:'lang',title:'Languages',kind:'list',q:[{q:'Which <b>languages</b> can you work in?',chips:LANGS}]},
    proj:{id:'proj',title:'Projects',kind:'items',q:[{q:'Project <b>name</b>?',ph:'e.g. Smart Attendance App'},{q:'What did it do, and what did you use? (one line)',ph:'e.g. face-recognition attendance in Python + OpenCV'}]},
    gh:{id:'gh',title:'GitHub link',kind:'link',field:'github',q:[{q:'Your <b>GitHub</b> link? Recruiters for tech roles open it.',ph:'github.com/yourname'}]},
    act:{id:'act',title:'Activities & Leadership',kind:'list',q:[{q:'Anything you <b>led or took part in</b>?',chips:['Class representative','Club / society lead','College fest organiser','NSS / NCC','Sports team','Volunteering','Hackathon','Debate / Quiz']}]}
  };
  function certs(chips){ return {id:'cert',title:'Certifications',kind:'list',q:[{q:'Any <b>certifications</b>? Tap any you have, or type others.',chips:chips}]}; }
  var BP={
    teach:{tag:'Teaching details',degrees:['B.Ed','M.Ed','D.El.Ed','B.A.','B.Sc','M.A.','M.Sc','Ph.D.'],pairDeg:/^(b\.?\s?ed|m\.?\s?ed|d\.?\s?el\.?\s?ed)/i,
      chat:['you','edu','exp','role','skills','summary','contact'],cards:['edu','extras','skills','awards','ka'],
      sec:[{id:'subj',title:'Subjects & Classes',kind:'list',rec:1,q:[{label:'Subjects',q:'Which <b>subjects</b> do you teach?',chips:['Mathematics','Science','English','Hindi','Social Science','Computer Science','Physics','Chemistry','Biology','Commerce','EVS','Sanskrit']},
          {label:'Classes',q:'Which <b>classes</b>?',chips:['Pre-primary','Primary (1–5)','Middle (6–8)','Secondary (9–10)','Senior Secondary (11–12)','Undergraduate']},
          {label:'Boards',q:'Which <b>boards</b>?',chips:['CBSE','ICSE','State Board','IB','Cambridge (IGCSE)'],skip:1}]},
        {id:'elig',title:'Teaching Eligibility',kind:'list',rec:1,q:[{q:'Which <b>teaching exams</b> have you cleared?',chips:['CTET','State TET','UGC NET','SET / SLET','JRF']}]},
        {id:'cocur',title:'Co-curricular Activities',kind:'list',q:[{q:'Activities you <b>led or organised</b> at school?',chips:['Class teacher','House in-charge','Annual Day','Science exhibition','Sports Day','Olympiad coaching','Debate / Quiz','Educational trips']}]},
        {id:'pub',title:'Publications & Research',kind:'text',q:[{q:'Any <b>papers or research</b>? One per line.',ph:'e.g. “Activity-based learning in Class 6 maths”, IJERT 2023'}],when:/lecturer|professor|faculty|research|phd/i},
        S.lang]},
    health:{tag:'Clinical details',degrees:['GNM','B.Sc Nursing','Post Basic B.Sc Nursing','M.Sc Nursing','ANM','MBBS','B.Pharm','D.Pharm','BPT','DMLT'],
      chat:['you','edu','exp','role','skills','summary','contact'],cards:['edu','extras','skills','awards','ka'],
      sec:[{id:'reg',title:'Registration & Licence',kind:'text',rec:1,q:[{q:'Your <b>council registration</b>? Hospitals check this first.',ph:'e.g. Maharashtra Nursing Council, Reg. No. 12345'}]},
        {id:'dept',title:'Clinical Exposure',kind:'list',rec:1,q:[{label:'Departments',q:'Which <b>departments</b> have you worked in?',chips:['ICU','Emergency','Operation Theatre','General Ward','Paediatrics','Gynaecology','Cardiology','Oncology','Dialysis','OPD']}]},
        certs(['BLS','ACLS','PALS','NABH training','Infection control','IV cannulation']),S.lang]},
    tech:{tag:'Projects & links',degrees:['B.Tech / B.E.','MCA','BCA','B.Sc Computer Science','M.Tech','M.Sc IT','Diploma'],
      chat:['you','exp','skills','role','edu','summary','contact'],cards:['skills','extras','edu','awards','ka'],
      sec:[S.proj,S.gh,certs(['AWS Cloud Practitioner','AWS Solutions Architect','Azure Fundamentals (AZ-900)','Google Cloud Associate','Oracle Java (OCP)','Kubernetes (CKA)','Scrum Master (PSM I)'])],rec:['proj','gh']},
    data:{tag:'Projects & certifications',degrees:['B.Tech / B.E.','B.Sc Statistics','B.Sc Mathematics','M.Sc Data Science','MBA (Analytics)','BCA','B.Com'],
      chat:['you','exp','skills','role','edu','summary','contact'],cards:['skills','extras','edu','awards','ka'],
      sec:[S.proj,certs(['Google Data Analytics','Power BI (PL-300)','Tableau Desktop Specialist','IBM Data Science','AWS Machine Learning','Azure Data Fundamentals']),S.gh],rec:['proj','cert']},
    product:{tag:'Certifications',degrees:['B.Tech / B.E.','MBA','PGDM','BBA','B.Com'],
      chat:['you','exp','skills','edu','role','summary','contact'],cards:['skills','edu','extras','awards','ka'],
      sec:[certs(['Certified ScrumMaster (CSM)','CSPO','PSPO','PMP','PRINCE2','Pragmatic Institute']),S.lang],rec:['cert']},
    design:{tag:'Portfolio & case studies',degrees:['B.Des','M.Des','BFA','Diploma in Design','B.Arch','BMM'],
      chat:['you','exp','role','skills','edu','summary','contact'],cards:['extras','skills','edu','awards','ka'],
      sec:[{id:'port',title:'Portfolio link',kind:'link',field:'linkedin',rec:1,q:[{q:'Your <b>portfolio</b> link? (Behance, Dribbble or your site) — design recruiters open this first.',ph:'behance.net/yourname'}]},
        {id:'case',title:'Case Studies',kind:'items',rec:1,q:[{q:'A <b>project or case study</b> you’re proud of — its name?',ph:'e.g. Swiggy-style food app redesign'},{q:'What was the problem and what did you design? (one line)',ph:'e.g. cut checkout from 5 steps to 2; tested with 8 users'}]},
        certs(['Google UX Design','Adobe Certified Professional','Interaction Design Foundation','NID / NIFT course'])]},
    sales:{tag:'Languages & certifications',degrees:['BBA','MBA (Marketing)','PGDM','B.Com','BA','BMS'],
      chat:['you','exp','skills','role','edu','summary','contact'],cards:['skills','extras','edu','awards','ka'],
      sec:[S.lang,certs(['Google Ads','HubSpot Inbound','Meta Blueprint','Salesforce Admin','Google Digital Marketing'])],rec:['lang']},
    finance:{tag:'Qualifications & software',degrees:['B.Com','M.Com','BBA','MBA (Finance)','B.Com (Hons)','CA','CMA'],
      chat:['you','exp','role','skills','edu','summary','contact'],cards:['extras','skills','edu','awards','ka'],
      sec:[{id:'qual',title:'Professional Qualifications',kind:'list',rec:1,q:[{q:'Any <b>professional qualifications</b>?',chips:['CA (ICAI)','CA Inter','CA Foundation','CMA','CFA Level I','CFA Level II','ACCA','CS','CPA']}]},
        {id:'soft',title:'Accounting software',kind:'skills',rec:1,q:[{q:'Which <b>software</b> do you use?',chips:['Tally Prime','SAP FICO','QuickBooks','Zoho Books','Oracle Financials','Excel (Advanced)','Busy']}]},
        {id:'artc',title:'Articleship',kind:'text',q:[{q:'Your <b>articleship</b> — firm and years?',ph:'e.g. S.R. Batliboi & Co., 2019–2022 — statutory audit, GST'}],when:/\bca\b|chartered|audit/i}]},
    hr:{tag:'Certifications & languages',degrees:['MBA (HR)','PGDM (HR)','BBA','MSW','MA Psychology','BA','B.Com'],
      chat:['you','exp','skills','edu','role','summary','contact'],cards:['skills','edu','extras','awards','ka'],
      sec:[certs(['SHRM-CP','HRCI (PHR)','POSH certification','XLRI HRM','Payroll (Keka / greytHR)']),S.lang]},
    ops:{tag:'Certifications',degrees:['B.Tech / B.E.','MBA (Operations)','B.Com','BBA','Diploma'],
      chat:['you','exp','skills','edu','role','summary','contact'],cards:['skills','edu','extras','awards','ka'],
      sec:[certs(['Six Sigma Green Belt','Lean','APICS CSCP','PMP','SAP MM']),S.lang]},
    legal:{tag:'Bar & practice areas',degrees:['LLB','BA LLB','BBA LLB','LLM','CS'],
      chat:['you','edu','exp','role','skills','summary','contact'],cards:['edu','extras','skills','awards','ka'],
      sec:[{id:'bar',title:'Bar Enrolment',kind:'text',rec:1,q:[{q:'Your <b>Bar Council enrolment</b>?',ph:'e.g. Bar Council of Delhi, D/1234/2021'}]},
        {id:'prac',title:'Practice Areas',kind:'list',rec:1,q:[{q:'Your <b>practice areas</b>?',chips:['Corporate','Civil Litigation','Criminal','Intellectual Property','Taxation','Family','Labour & Employment','Real Estate','Arbitration','Banking']}]},
        {id:'moot',title:'Moot Courts & Internships',kind:'text',q:[{q:'<b>Moot courts or law-firm internships</b>? One per line.',ph:'e.g. NLSIU Moot 2023 — semi-finalist'}],fresher:1},S.lang]},
    core:{tag:'Projects & certifications',degrees:['B.Tech / B.E.','Diploma','M.Tech','ITI','B.Sc'],
      chat:['you','exp','skills','role','edu','summary','contact'],cards:['skills','extras','edu','awards','ka'],
      sec:[S.proj,certs(['AutoCAD','SolidWorks','Six Sigma Green Belt','NEBOSH / Safety','PMP','STAAD Pro','PLC / SCADA'])],rec:['proj','cert']},
    govt:{tag:'Personal details & languages',degrees:['BA','B.Com','B.Sc','MA','12th','10th','ITI','Diploma'],
      chat:['you','edu','exp','skills','role','summary','contact'],cards:['edu','skills','extras','awards','ka'],
      sec:[S.lang,{id:'comp',title:'Computer skills',kind:'skills',rec:1,q:[{q:'<b>Computer skills</b>? Government forms often ask.',chips:['CCC','O Level','MS Office','Hindi Typing','English Typing','Tally']}]},
        {id:'pers',title:'Personal Details',kind:'list',q:[{label:'Date of Birth',q:'Your <b>date of birth</b>? (Government resumes usually include it)',text:1,ph:'e.g. 14 March 1998'},{label:'Nationality',q:'<b>Nationality</b>?',chips:['Indian']}]}],rec:['lang','comp']},
    service:{tag:'Languages & certifications',degrees:['12th','BA','B.Com','BBA','BHM (Hotel Management)','Diploma','10th'],
      chat:['you','exp','skills','role','edu','summary','contact'],cards:['skills','extras','edu','awards','ka'],
      sec:[S.lang,certs(['FSSAI Food Safety','Hotel Management diploma','Customer service course','Driving licence'])],rec:['lang']},
    general:{tag:'Extra sections',degrees:['B.Tech','B.Com','BBA','B.Sc','BA','MBA','Diploma','12th'],
      chat:['you','exp','edu','skills','role','summary','contact'],cards:['edu','skills','extras','awards','ka'],
      sec:[certs(['Google certificate','Coursera','NPTEL','Udemy','LinkedIn Learning']),S.lang,S.proj]}
  };
  /* a fresher's resume leads with education and projects, whatever the field */
  function blueprint(fid,lv,title){
    var b=BP[fid]||BP.general, fr=lv==='fresher', t=String(title||'');
    var sec=b.sec.filter(function(s){ return (!s.when||s.when.test(t))&&(!s.fresher||fr); });
    if(fr){ if(!sec.some(function(s){ return s.id==='proj'||s.id==='case'; })&&fid!=='teach'&&fid!=='health'&&fid!=='legal') sec.push(S.proj); sec.push(S.act); }
    var rec={}; (b.rec||[]).forEach(function(k){ rec[k]=1; }); sec.forEach(function(s){ if(s.rec) rec[s.id]=1; });
    if(fr){ rec.act=1; if(sec.some(function(s){ return s.id==='proj'; })) rec.proj=1; }
    var chat=fr?['you','edu','exp','skills','role','summary','contact']:b.chat.slice();
    var cards=fr?['edu','extras','skills','awards','ka']:b.cards.slice();
    return { family:fid, tag:b.tag, degrees:b.degrees.slice(), pairDeg:b.pairDeg||null, chat:chat, cards:cards,
      sections:sec.map(function(s){ return {id:s.id,title:s.title,kind:s.kind,field:s.field||'',rec:!!rec[s.id],q:s.q}; }) };
  }

  /* current profile from the form */
  function formTitle(){ var e=document.getElementById('jobTitle'); return e?e.value:''; }
  function formExps(){
    try{ if(typeof window._collectCloudData==='function'){ var d=window._collectCloudData(); return (d&&d.experience)||[]; } }catch(e){}
    return [];
  }
  var cached=null, cachedKey='';
  /* a role the user picked by hand, kept for the job title it was picked for */
  var OVK='r4u_roleOv';
  function normT(t){ return String(t||'').trim().toLowerCase().replace(/\s+/g,' '); }
  function getOv(){ try{ var o=JSON.parse(localStorage.getItem(OVK)||'null'); return o&&o.t===normT(formTitle())?o:null; }catch(e){ return null; } }
  function setOv(fam,lv){ try{ if(!fam&&!lv) localStorage.removeItem(OVK); else localStorage.setItem(OVK,JSON.stringify({t:normT(formTitle()),family:fam||'',level:lv||'auto'})); }catch(e){} cachedKey=''; }
  function current(){
    var t=formTitle(), ex=formExps(), y=yearsOf(ex), ov=getOv();
    if(!ex.length&&window.__r4uChatYears!=null) y=window.__r4uChatYears;
    var key=t+'|'+y+'|'+(ov?ov.family+'/'+ov.level:''); if(key===cachedKey) return cached;
    cachedKey=key; cached=profile(t,y,ov); return cached;
  }

  window.R4U_ROLE={ families:FAM, family:family, profile:profile, blueprint:blueprint, current:current, yearsOf:yearsOf, levelLabels:LEVEL_LABEL, setRole:function(f,l){ setOv(f,l); soon(); } };

  /* ── 1) AI requests carry the role (server writes in that role's style) ── */
  (function(){
    var of=window.fetch; if(typeof of!=='function'||of.__r4uRole) return;
    var w=function(input,init){
      try{
        var url=typeof input==='string'?input:(input&&input.url)||'';
        if(/\/\.netlify\/functions\/(generate|generate-background)(\?|$)/.test(url)&&init&&typeof init.body==='string'&&init.body.charAt(0)==='{'&&init.body.length<6e6){
          var b=JSON.parse(init.body);
          if(!b.action&&!b.role){ var p=current(); if(p){ b.role={family:p.family,level:p.level||'',title:p.title.slice(0,80)}; init=Object.assign({},init,{body:JSON.stringify(b)}); } }
        }
      }catch(e){}
      return of.call(this,input,init);
    };
    w.__r4uRole=1; try{ for(var k in of) w[k]=of[k]; }catch(e){}
    window.fetch=w;
  })();

  /* ── helpers ── */
  function $(id){ return document.getElementById(id); }
  function esc(s){ return String(s==null?'':s).replace(/[&<>"]/g,function(c){ return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]; }); }
  function css(t){ var s=document.createElement('style'); s.textContent=t; document.head.appendChild(s); }
  css(''
    +'.r4r-line{display:none;margin:6px 2px 0;font-size:.76rem;color:#6b5a45;align-items:center;gap:6px;flex-wrap:wrap}'
    +'.r4r-line.on{display:flex}.r4r-line b{color:#7c2d12;font-weight:800}'
    +'.r4r-chg{font:inherit;font-size:.72rem;font-weight:800;color:#c2410c;background:none;border:0;padding:2px 4px;cursor:pointer;text-decoration:underline;text-underline-offset:2px}'
    +'.r4r-chg:hover{color:#9a3412}.r4r-note{color:#a8a29e}'
    +'#r4rPick{margin:8px 0 2px;padding:12px;border:1px solid #fed7aa;border-radius:14px;background:#fffaf3;display:grid;grid-template-columns:1fr 1fr;gap:10px}'
    +'#r4rPick[hidden]{display:none}'
    +'#r4rPick .r4r-pt{grid-column:1/-1;font-size:.8rem;font-weight:700;color:#7c2d12}'
    +'#r4rPick label{display:flex;flex-direction:column;gap:4px;font-size:.72rem;font-weight:700;color:#57534e;min-width:0}'
    +'#r4rPick select{font:inherit;font-size:16px;padding:8px 10px;border:1.5px solid #e7e0d4;border-radius:10px;background:#fff;color:#1c1917;width:100%;min-width:0}'
    +'#r4rPick .r4r-pb{grid-column:1/-1;display:flex;gap:8px;flex-wrap:wrap;align-items:center}'
    +'#r4rPick .r4r-pb button{font:inherit;font-size:.8rem;font-weight:800;padding:8px 14px;border-radius:10px;cursor:pointer;border:1.5px solid #e7e0d4;background:#fff;color:#44403c}'
    +'#r4rPick .r4r-save{background:linear-gradient(135deg,#fb923c,#ea580c)!important;border-color:transparent!important;color:#fff!important}'
    +'#r4rPick .r4r-auto{border:0!important;background:none!important;color:#9a3412!important;text-decoration:underline;padding:8px 4px!important}'
    +'@media(max-width:480px){#r4rPick{grid-template-columns:1fr}}'
    +'.r4r-pill{display:inline-block;padding:2px 8px;border-radius:999px;background:#fff7ed;border:1px solid #fed7aa;color:#9a3412;font-weight:700;font-size:.7rem}'
    +'.tpl-card .r4r-best{position:absolute;top:6px;left:6px;z-index:3;background:linear-gradient(135deg,#f59e0b,#ea580c);color:#fff;font-size:.6rem;font-weight:800;letter-spacing:.02em;padding:3px 7px;border-radius:999px;box-shadow:0 2px 6px rgba(234,88,12,.35);pointer-events:none}'
    +'.tpl-card.r4r-rec{border-color:rgba(234,88,12,.55)}'
    +'.r4r-gridnote{grid-column:1/-1;font-size:.78rem;color:#7c2d12;background:#fff7ed;border:1px solid #fed7aa;border-radius:10px;padding:8px 11px}'
    +'#r4rCoach{margin:0 0 12px;background:#fff;border:1px solid #e7e5e4;border-radius:12px;padding:12px 14px;display:none}'
    +'#r4rCoach.on{display:block}'
    +'#r4rCoach .r4rc-h{display:flex;align-items:baseline;gap:8px;flex-wrap:wrap}'
    +'#r4rCoach .r4rc-t{font-size:.68rem;font-weight:800;letter-spacing:.09em;text-transform:uppercase;color:#57534e}'
    +'#r4rCoach .r4rc-role{font-size:.84rem;font-weight:800;color:#1c1917}'
    +'#r4rCoach .r4rc-row{display:flex;gap:8px;align-items:flex-start;margin-top:9px;font-size:.8rem;color:#44403c;line-height:1.45}'
    +'#r4rCoach .r4rc-row>i{font-style:normal;flex:0 0 18px;text-align:center}'
    +'#r4rCoach .r4rc-chips{display:flex;flex-wrap:wrap;gap:6px;margin-top:5px}'
    +'#r4rCoach .r4rc-chip{font:inherit;font-size:.74rem;font-weight:700;padding:5px 10px;border-radius:8px;border:1px solid #e7e5e4;background:#fafaf9;color:#292524;cursor:pointer}'
    +'#r4rCoach .r4rc-chip.cur{border-color:#ea580c;background:#fff7ed;color:#9a3412}'
    +'#r4rCoach .r4rc-go{font:inherit;font-size:.74rem;font-weight:800;padding:5px 10px;border-radius:8px;border:1px solid rgba(217,119,6,.4);background:#fffbeb;color:#92400e;cursor:pointer;margin-top:5px}'
    +'.r4r-ideas{margin:0 0 12px;background:#fffbf5;border:1px dashed #fdba74;border-radius:12px;padding:10px 12px;display:none}'
    +'.r4r-ideas.on{display:block}.r4r-ideas .ri-h{font-size:.78rem;font-weight:800;color:#9a3412;margin-bottom:6px}'
    +'.r4r-ideas button{display:block;width:100%;text-align:left;font:inherit;font-size:.78rem;line-height:1.4;color:#44403c;background:#fff;border:1px solid #f1e4d4;border-radius:8px;padding:7px 9px;margin-top:5px;cursor:pointer}'
    +'.r4r-ideas button:hover{border-color:#fdba74}.r4r-ideas .ri-n{font-size:.7rem;color:#a8a29e;margin-top:6px}'
  );

  /* ── 2) "Tailoring for" line under Job Title ── */
  function roleLine(){
    var jt=$('jobTitle'); if(!jt) return;
    var ln=$('r4rLine');
    if(!ln){ ln=document.createElement('div'); ln.id='r4rLine'; ln.className='r4r-line'; var host=jt.closest('.form-group')||jt.parentNode; host.appendChild(ln); }
    var p=current();
    if(!p||!jt.value.trim()){ ln.classList.remove('on'); return; }
    var h='🎯 Tailoring for: <b>'+esc(p.label)+'</b>'+(p.levelLabel?' <span class="r4r-pill">'+esc(p.levelLabel)+'</span>':'')
      +' <button type="button" class="r4r-chg" aria-haspopup="true">'+(p.custom?'Edit':'Change')+'</button>'
      +' <span class="r4r-note">— '+(p.custom?'set by you · ':'')+'templates, tips and AI writing follow this role</span>';
    if(ln.getAttribute('data-h')!==h){ ln.setAttribute('data-h',h); ln.innerHTML=h; }
    if(!ln.__r4r){ ln.__r4r=1; ln.addEventListener('click',function(e){ if(e.target.closest&&e.target.closest('.r4r-chg')) openPick(ln); }); }
    ln.classList.add('on');
  }

  /* ── 2b) let the user correct the role (field + level) ── */
  function openPick(anchor){
    var pk=$('r4rPick');
    if(!pk){ pk=document.createElement('div'); pk.id='r4rPick'; pk.setAttribute('role','group'); pk.setAttribute('aria-label','Choose your field and level'); }
    if(pk.previousElementSibling===anchor&&!pk.hidden){ pk.hidden=true; return; }
    var p=current()||{}, ov=getOv()||{};
    var fo=FAM.map(function(f){ return '<option value="'+f.id+'"'+(p.family===f.id?' selected':'')+'>'+esc(f.label)+'</option>'; }).join('')+'<option value="general"'+(p.family==='general'?' selected':'')+'>Other / general</option>';
    var lv=ov.level&&ov.level!=='auto'?ov.level:'auto';
    var lo='<option value="auto"'+(lv==='auto'?' selected':'')+'>Automatic'+(p.levelLabel&&lv==='auto'?' — '+esc(p.levelLabel):' (from my experience)')+'</option>'
      +Object.keys(LEVEL_LABEL).map(function(k){ return '<option value="'+k+'"'+(lv===k?' selected':'')+'>'+esc(LEVEL_LABEL[k])+'</option>'; }).join('');
    pk.innerHTML='<div class="r4r-pt">Is this right? Pick what fits you best.</div>'
      +'<label><span>Field</span><select data-k="f">'+fo+'</select></label>'
      +'<label><span>Level</span><select data-k="l">'+lo+'</select></label>'
      +'<div class="r4r-pb"><button type="button" class="r4r-save">Save</button><button type="button" class="r4r-cx">Cancel</button>'
      +(getOv()?'<button type="button" class="r4r-auto">Go back to automatic</button>':'')+'</div>';
    anchor.parentNode.insertBefore(pk,anchor.nextSibling); pk.hidden=false;
    pk.querySelector('.r4r-save').onclick=function(){ setOv(pk.querySelector('[data-k="f"]').value,pk.querySelector('[data-k="l"]').value); pk.hidden=true; soon(); try{ window.showToast&&showToast('Role updated — templates, tips and AI writing now follow it','success'); }catch(e){} };
    pk.querySelector('.r4r-cx').onclick=function(){ pk.hidden=true; };
    var au=pk.querySelector('.r4r-auto'); if(au) au.onclick=function(){ setOv('',''); pk.hidden=true; soon(); };
    try{ pk.querySelector('select').focus(); }catch(e){}
  }

  /* ── 3) template grid: mark and pin the best ones for the role (never switches the template) ── */
  function cardId(card){
    var id=card.getAttribute('data-tpl')||card.getAttribute('data-id')||'';
    if(!id){ var oc=card.getAttribute('onclick')||''; var m=/selectTemplate\(['"]([^'"]+)['"]/.exec(oc); if(m) id=m[1]; }
    if(!id){ var inner=card.querySelector('[data-tpl]'); if(inner) id=inner.getAttribute('data-tpl'); }
    return id;
  }
  var decorating=false;
  function decorateGrid(){
    var g=$('tplGrid'); if(!g||decorating) return;
    var p=current(); decorating=true;
    try{
      var cards=Array.prototype.slice.call(g.querySelectorAll('.tpl-card'));
      cards.forEach(function(c){ c.classList.remove('r4r-rec'); var bb=c.querySelector('.r4r-best'); if(bb) bb.remove(); });
      var note=g.querySelector('.r4r-gridnote'); if(note) note.remove();
      if(!p) return;
      var recs=[];
      p.templates.forEach(function(id,i){ var c=cards.filter(function(x){ return cardId(x)===id; })[0]; if(c){ recs.push(c); c.classList.add('r4r-rec'); var bd=document.createElement('span'); bd.className='r4r-best'; bd.textContent=i===0?'★ Best for your role':'Good for your role'; c.appendChild(bd); } });
      if(recs.length){
        var first=g.firstElementChild;
        recs.slice().reverse().forEach(function(c){ g.insertBefore(c,g.firstElementChild); });
        var n=document.createElement('div'); n.className='r4r-gridnote';
        n.innerHTML='★ Recommended for <b>'+esc(p.label)+(p.levelLabel?' · '+esc(p.levelLabel):'')+'</b> — your choice stays yours.';
        g.insertBefore(n,g.firstElementChild);
      }
    }catch(e){} finally{ setTimeout(function(){ decorating=false; },0); }
  }

  /* ── 4) "Tailored for your role" card on the Generate step ── */
  var SEC_RE={summary:/summary|objective|profile|about/i,experience:/experience|employment|work history/i,education:/education|academic|qualification/i,
    skills:/skill/i,projects:/project/i,awards:/award|certific|achievement|honou?r/i};
  var SEC_NAME={summary:'Summary',experience:'Experience',education:'Education',skills:'Skills',projects:'Projects',awards:'Awards & certifications'};
  function pageSecs(){ var pg=document.querySelector('#resumeOutput .resume-a4-page'); return pg?Array.prototype.slice.call(pg.querySelectorAll('.r-sec')):[]; }
  function secKey(s){ var t=s.querySelector('.r-sec-t'); var k=(t?t.textContent:'').trim(); for(var n in SEC_RE) if(SEC_RE[n].test(k)) return n; return ''; }
  function currentOrder(){ return pageSecs().map(secKey).filter(Boolean); }
  function wantedOrder(p){ var have=currentOrder(); return p.order.filter(function(k){ return have.indexOf(k)>=0; }); }
  function orderMatches(p){ var have=currentOrder().filter(function(k){ return p.order.indexOf(k)>=0; }), want=wantedOrder(p); return have.join()===want.join(); }
  function applyOrder(p){
    var secs=pageSecs(); if(!secs.length) return false;
    var pg=document.querySelector('#resumeOutput .resume-a4-page'); if(pg.querySelector('.r-aside')) return false; /* two-column: leave the layout alone */
    var want=wantedOrder(p), byKey={};
    secs.forEach(function(s){ var k=secKey(s); if(k&&!byKey[k]) byKey[k]=s; });
    var parent=byKey[want[0]]&&byKey[want[0]].parentNode; if(!parent) return false;
    var firstEl=secs[0], anchor=firstEl.previousSibling;
    var frag=document.createDocumentFragment();
    want.forEach(function(k){ var el=byKey[k]; if(!el) return; var mv=[el], sib=el.nextElementSibling; while(sib&&sib.classList&&sib.classList.contains('r-div')){ var nx=sib.nextElementSibling; mv.push(sib); sib=nx; } mv.forEach(function(n){ frag.appendChild(n); }); });
    if(anchor&&anchor.parentNode===parent) parent.insertBefore(frag,anchor.nextSibling); else parent.insertBefore(frag,parent.firstChild);
    try{ if(typeof window._r4uCaptureSecOrder==='function'){ var so=window._r4uCaptureSecOrder(); if(so){ try{ lastResumeData.sectionOrder=so; }catch(e){} try{ localStorage.setItem('_r4uSecOrder',JSON.stringify(so)); }catch(e){} } } }catch(e){}
    try{ window.manuallyEdited=true; }catch(e){}
    return true;
  }
  function coach(){
    var out=$('resumeOutput'); if(!out) return;
    var c=$('r4rCoach');
    if(!c){ c=document.createElement('div'); c.id='r4rCoach'; var sum=$('sumCard'); if(sum&&sum.parentNode) sum.parentNode.insertBefore(c,sum); else { var wrap=out.parentElement; wrap.parentNode.insertBefore(c,wrap); } }
    var p=current(), has=!!out.querySelector('.resume-a4-page');
    if(!p||!has){ c.classList.remove('on'); return; }
    var curTpl=(typeof currentTemplate!=='undefined'&&currentTemplate)||window.currentTemplate||'';
    var tplChips=p.templates.map(function(id){ var m=(typeof TPL_META!=='undefined'&&TPL_META[id])||{}; return '<button type="button" class="r4rc-chip'+(id===curTpl?' cur':'')+'" data-tpl="'+esc(id)+'">'+(id===curTpl?'✓ ':'')+esc(m.label||id)+'</button>'; }).join('');
    var have=currentOrder(), missing=p.add.filter(function(a){ return /project/i.test(a)?have.indexOf('projects')<0:/certific/i.test(a)?have.indexOf('awards')<0:true; }).slice(0,3);
    var ordOk=orderMatches(p), canOrder=!out.querySelector('.r-aside');
    c.innerHTML='<div class="r4rc-h"><span class="r4rc-t">Tailored for your role</span><span class="r4rc-role">'+esc(p.label)+(p.levelLabel?' · '+esc(p.levelLabel):'')+'</span><button type="button" class="r4r-chg" data-coach="1">Change</button></div>'
      +'<div class="r4rc-row"><i>🎨</i><div>Templates recruiters like for this role:<div class="r4rc-chips">'+tplChips+'</div></div></div>'
      +(canOrder&&!ordOk?'<div class="r4rc-row"><i>↕️</i><div>Best section order: '+wantedOrder(p).map(function(k){ return SEC_NAME[k]; }).join(' → ')+'<br><button type="button" class="r4rc-go" id="r4rOrderBtn">Use this order</button></div></div>':'')
      +(missing.length?'<div class="r4rc-row"><i>➕</i><div>Recruiters for this role also look for: <b>'+missing.map(esc).join(', ')+'</b><br><button type="button" class="r4rc-go" id="r4rAddBtn">Add in Extras</button></div></div>':'')
      +'<div class="r4rc-row"><i>📄</i><div>'+esc(p.pages)+(p.level==='fresher'?' — lead with education and projects; a 2-line career objective works best.':'.')+'</div></div>';
    c.classList.add('on');
    Array.prototype.forEach.call(c.querySelectorAll('.r4rc-chip'),function(b){ b.addEventListener('click',function(){ var id=b.getAttribute('data-tpl'); try{ if(typeof selectTemplate==='function') selectTemplate(id); }catch(e){} try{ if(window.r4t) window.r4t('c','Role template: '+id); }catch(e){} setTimeout(coach,600); }); });
    var ob=$('r4rOrderBtn'); if(ob) ob.addEventListener('click',function(){ if(applyOrder(p)){ if(typeof window.showToast==='function') window.showToast('Sections reordered for '+p.label,'success'); try{ if(window.r4t) window.r4t('c','Role order applied'); }catch(e){} } coach(); });
    var ab=$('r4rAddBtn'); if(ab) ab.addEventListener('click',function(){ try{ goToStep(7); }catch(e){} });
    var cb=c.querySelector('.r4r-chg'); if(cb) cb.addEventListener('click',function(){ openPick(c.querySelector('.r4rc-h')); });
  }

  /* ── 5) bullet ideas on Experience ── */
  var lastDesc=null;
  document.addEventListener('focusin',function(e){ var t=e.target; if(t&&t.id&&/^exp-desc-\d+$/.test(t.id)) lastDesc=t; },true);
  function ideas(){
    var st=$('step2'); if(!st) return;
    var box=$('r4rIdeas');
    if(!box){ box=document.createElement('div'); box.id='r4rIdeas'; box.className='r4r-ideas'; var ent=$('experienceEntries'); if(ent) ent.parentNode.insertBefore(box,ent); else return; }
    var p=current();
    if(!p||!p.bullets.length){ box.classList.remove('on'); return; }
    if(box.getAttribute('data-f')===p.family+p.level&&box.classList.contains('on')) return;
    box.setAttribute('data-f',p.family+p.level);
    box.innerHTML='<div class="ri-h">💡 Strong bullet ideas for '+esc(p.label)+' — tap one to add it, then fill the [brackets]</div>'
      +p.bullets.map(function(b){ return '<button type="button">'+esc(b)+'</button>'; }).join('')
      +'<div class="ri-n">Numbers make bullets stand out: %, ₹, people, time saved.</div>';
    box.classList.add('on');
    Array.prototype.forEach.call(box.querySelectorAll('button'),function(btn){ btn.addEventListener('click',function(){
      var el=(lastDesc&&document.body.contains(lastDesc))?lastDesc:null;
      if(!el){ var all=document.querySelectorAll('#experienceEntries [id^="exp-desc-"]'); el=all[all.length-1]||null; }
      if(!el){ try{ addExperience(true); }catch(e){} var a2=document.querySelectorAll('#experienceEntries [id^="exp-desc-"]'); el=a2[a2.length-1]; }
      if(!el) return;
      var line=document.createElement('div'); line.textContent='• '+btn.textContent; el.appendChild(line);
      try{ el.dispatchEvent(new Event('input',{bubbles:true})); }catch(e){}
      try{ if(typeof markNeedsRegen==='function') markNeedsRegen(); }catch(e){}
      btn.style.opacity='.5'; el.focus();
      try{ if(window.r4t) window.r4t('c','Bullet idea used'); }catch(e){}
    }); });
  }

  /* ── 6) role skills for the Skills step suggestions ── */
  function skillMap(){
    try{
      if(typeof SKILL_MAP==='undefined') return;
      FAM.forEach(function(f){
        var keys={data:['data analyst','data scientist','business intelligence'],tech:['it support','qa engineer','system administrator'],product:['project manager','product owner','scrum master'],
          design:['graphic designer','ui designer','video editor'],sales:['sales executive','marketing executive','business development','digital marketing'],
          finance:['accountant','chartered accountant','finance executive','auditor'],hr:['hr executive','recruiter','office administrator'],
          ops:['operations executive','supply chain','procurement'],health:['nurse','pharmacist','medical representative'],teach:['teacher','lecturer','trainer'],
          legal:['lawyer','legal associate','compliance'],core:['mechanical engineer','civil engineer','electrical engineer','site engineer'],
          govt:['government','clerk'],service:['customer support','customer service','telecaller','retail']}[f.id]||[];
        keys.forEach(function(k){ if(!SKILL_MAP[k]) SKILL_MAP[k]=f.skills.slice(); });
      });
    }catch(e){}
  }

  /* ── wiring ── */
  var t=0; function soon(){ clearTimeout(t); t=setTimeout(function(){ roleLine(); decorateGrid(); coach(); ideas(); },250); }
  function init(){
    skillMap();
    var jt=$('jobTitle'); if(jt){ jt.addEventListener('input',soon); jt.addEventListener('change',soon); }
    /* the title can also be filled in by code (resume upload, saved data): follow it */
    var lastT=null; setInterval(function(){ var e=$('jobTitle'); var v=e?e.value:''; if(v!==lastT){ lastT=v; soon(); } },1200);
    document.addEventListener('input',function(e){ if(e.target&&e.target.id&&/^exp-(start|end)-/.test(e.target.id)) soon(); },true);
    var g=$('tplGrid'); if(g){ try{ new MutationObserver(function(){ if(!decorating) soon(); }).observe(g,{childList:true}); }catch(e){} }
    var o=$('resumeOutput'); if(o){ try{ new MutationObserver(soon).observe(o,{childList:true}); }catch(e){} }
    Array.prototype.forEach.call(document.querySelectorAll('.step-content'),function(s){ try{ new MutationObserver(soon).observe(s,{attributes:true,attributeFilter:['class']}); }catch(e){} });
    if(typeof window.selectTemplate==='function'&&!window.selectTemplate.__r4r){ var st=window.selectTemplate; window.selectTemplate=function(){ var r=st.apply(this,arguments); soon(); return r; }; window.selectTemplate.__r4r=1; }
    soon(); setTimeout(soon,1500);
  }
  if(document.readyState==='loading') document.addEventListener('DOMContentLoaded',init); else init();
})();
