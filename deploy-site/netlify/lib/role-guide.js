/* role-guide.js — how recruiters for each role family expect a resume to read.
 * The builder sends { role: { family, level, title } } with AI requests (see /r4u-role.js);
 * roleGuidance() turns that into extra system-prompt guidance for resume writing.
 */
const FAMILY = {
  tech: 'Software/IT: lead bullets with what was built and the tech used, then the result — scale (users, requests), speed (latency, load time), reliability (uptime, bugs fixed), or time saved. Name real tools only if given. Recruiters scan for the stack, so keep tool names exact.',
  data: 'Data/analytics: show the question, the data and tools (SQL, Python, Power BI…), and the business decision or metric it changed. Quantify data size, accuracy, time saved or revenue impact.',
  product: 'Product/project: show ownership end to end — problem, decision, cross-team delivery, and the outcome (adoption, revenue, retention, time-to-market). Mention team size and stakeholders where given.',
  design: 'Design/creative: describe the brief, the craft and tools, and the measurable effect (conversion, engagement, reach). Keep language visual but concise; mention a portfolio only if a link was given.',
  sales: 'Sales/marketing: numbers lead — target achievement %, revenue (₹ lakh/crore), new accounts, leads, conversion, CAC/ROI, ranking in team. Use action verbs like closed, grew, launched, won.',
  finance: 'Finance/accounts: precise and conservative tone. Emphasise accuracy, compliance (GST, audit, Ind AS), turnaround (month-end close), cost savings and the scale handled (₹ turnover, number of entities/accounts). Name software like Tally/SAP only if given.',
  hr: 'HR/admin: show hiring volume and time-to-hire, retention, engagement, payroll accuracy, processes set up, and the size of the workforce supported.',
  ops: 'Operations/supply chain: show cost savings, on-time delivery %, inventory accuracy, vendor savings, throughput and team size. Use process words: streamlined, reduced, optimised.',
  health: 'Healthcare/pharma: patient-centred and precise. Show patient volume, care quality, protocols followed, records accuracy and training given. Mention registrations/licences only if given.',
  teach: 'Teaching/academia: show subjects and classes taught, student results (pass rates, scores), curriculum or materials created, mentoring, and research/publications if given.',
  legal: 'Legal/compliance: formal tone. Show matters handled, drafting and review volume, outcomes, and compliance results, without disclosing client names unless given.',
  core: 'Core engineering (mechanical/civil/electrical/manufacturing): show project size (₹ value, area, units), safety record, quality (rejection/defect rates), downtime reduction, standards followed and tools (AutoCAD, SolidWorks…) only if given.',
  govt: 'Government/PSU style: formal, plain and factual. Show responsibilities, files/cases handled, schemes and records managed, and accuracy. Avoid flashy marketing words.',
  service: 'Customer service/retail/hospitality: show volume handled per day, satisfaction/CSAT scores, first-contact resolution, upselling and languages. Keep sentences simple and friendly.',
  general: ''
};
const LEVEL = {
  fresher: 'The candidate is a fresher/student: write a 2-line career objective instead of a long summary; give weight to education, projects, internships, certifications and transferable skills. Never invent work experience.',
  junior: 'Early-career candidate (under 3 years): show learning speed, ownership of tasks and early measurable wins.',
  mid: 'Mid-level candidate: show ownership of outcomes, some leadership or mentoring, and clear measurable impact.',
  experienced: 'Experienced candidate: emphasise scope, leadership, strategy and business impact; 2 pages are acceptable.',
  senior: 'Senior leader: emphasise vision, P&L or budget ownership, team size led, organisation-wide outcomes and stakeholder management; avoid task-level detail.'
};

function clean(s, n) { return String(s == null ? '' : s).replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, n); }

/* Returns '' or a guidance paragraph for the system prompt. */
function roleGuidance(role) {
  if (!role || typeof role !== 'object') return '';
  const fam = FAMILY[role.family] || '';
  const lvl = LEVEL[role.level] || '';
  const title = clean(role.title, 80);
  if (!fam && !lvl && !title) return '';
  return '\n\nROLE TAILORING —' + (title ? ' Target role: "' + title + '".' : '') + (fam ? ' ' + fam : '') + (lvl ? ' ' + lvl : '') +
    ' Use the vocabulary and keywords recruiters and ATS systems for this role look for, but only where they are true for this candidate.';
}

module.exports = { roleGuidance, FAMILY, LEVEL };
