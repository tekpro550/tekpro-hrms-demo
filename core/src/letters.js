// Letter templates, placeholder rendering and the document model shared by HTML previews and PDFs.
import { inr, fmtDate, amountInWords, monthLabel } from './util.js';
import { salaryStructure } from './payroll.js';

export const LETTER_TYPES = {
  offer: 'Offer letter', appointment: 'Appointment letter', confirmation: 'Probation confirmation letter',
  experience: 'Experience letter', relieving: 'Relieving letter', salary_certificate: 'Salary certificate',
  increment: 'Yearly increment letter', annual_raise: 'Annual raise letter', promotion: 'Promotion letter',
};

// Letter types that come from a salary revision. Each maps to the kind of revision it records.
export const REVISION_LETTERS = { increment: 'increment', annual_raise: 'annual_raise', promotion: 'promotion' };

export const DEFAULT_TEMPLATES = [
  { type: 'offer', name: 'Offer letter', title: 'Offer of Employment', body:
`Dear {{first_name}},

We are delighted to offer you the position of {{designation}} in our {{department}} team at {{company.name}}. We were impressed by your skills and we look forward to building great things together.

Your annual cost to company (CTC) will be {{ctc}} ({{ctc_words}}). The break up of your compensation is given in the annexure below.

Your expected date of joining is {{date_of_joining}}. This is a work from home role, and your base location for company records will be {{location}}. You will be on probation for {{probation_months}} months from your date of joining.

This offer is subject to verification of your documents and background. Please confirm your acceptance by signing and returning a copy of this letter within 7 days.

[[salary_table]]

We look forward to welcoming you to the team.` },
  { type: 'appointment', name: 'Appointment letter', title: 'Letter of Appointment', body:
`Dear {{first_name}},

With reference to your acceptance of our offer, we are pleased to appoint you as {{designation}} in the {{department}} team of {{company.name}} with effect from {{date_of_joining}}, on the following terms.

1. Compensation: Your annual CTC will be {{ctc}} as detailed in the annexure. Salary is paid monthly after statutory deductions.

2. Probation: You will be on probation for {{probation_months}} months. On successful completion, your employment will be confirmed in writing.

3. Working hours: Normal working hours are {{shift}}, Monday to Friday. You may work from home as per the company's work from home policy.

4. Notice period: Either party may end this employment by giving {{notice_days}} days notice in writing, or salary in lieu of notice.

5. Confidentiality: You will keep all company and client information confidential during and after your employment.

6. Conduct: You will follow the company's policies, including the code of conduct and the POSH policy, as updated from time to time.

[[salary_table]]

Please sign a copy of this letter as a token of your acceptance.` },
  { type: 'confirmation', name: 'Probation confirmation', title: 'Confirmation of Employment', body:
`Dear {{first_name}},

We are pleased to inform you that you have successfully completed your probation period. Your employment as {{designation}} is confirmed with effect from {{confirmation_date}}.

All other terms and conditions of your appointment remain unchanged.

Thank you for your contribution so far. We look forward to your continued growth with {{company.name}}.` },
  { type: 'experience', name: 'Experience letter', title: 'Experience Certificate', to: 'To whom it may concern', body:
`This is to certify that {{full_name}} (Employee code {{emp_code}}) was employed with {{company.name}} from {{date_of_joining}} to {{last_working_day}}.

At the time of leaving, {{first_name}} held the position of {{designation}} in the {{department}} team.

During this period we found {{first_name}} sincere, hardworking and a valued member of the team. We wish {{first_name}} every success in the future.` },
  { type: 'relieving', name: 'Relieving letter', title: 'Relieving Letter', body:
`Dear {{first_name}},

This is with reference to your resignation dated {{resignation_date}}. We accept your resignation and you are relieved from the services of {{company.name}} at the close of working hours on {{last_working_day}}.

Your full and final settlement has been processed as per company policy. We confirm that you have no outstanding dues towards the company.

We thank you for your contribution and wish you the very best in your future endeavours.` },
  { type: 'salary_certificate', name: 'Salary certificate', title: 'Salary Certificate', to: 'To whom it may concern', body:
`This is to certify that {{full_name}} (Employee code {{emp_code}}) is employed with {{company.name}} as {{designation}} since {{date_of_joining}}.

The current annual CTC is {{ctc}} and the gross monthly salary is {{gross_monthly}}.

[[salary_table]]

This certificate is issued at the request of the employee for the purpose of {{purpose}}.` },
  { type: 'increment', name: 'Yearly increment letter', title: 'Yearly Increment Letter', body:
`Dear {{first_name}},

Thank you for your contribution to {{company.name}} over the past year. Based on your performance review, we are pleased to inform you that your annual CTC has been revised from {{previous_ctc}} to {{new_ctc}} with effect from {{effective_from}}.

This is an increase of {{increase_amount}} a year, or {{increase_pct}} on your previous CTC. Your revised compensation break up is given in the annexure below.

All other terms and conditions of your employment remain unchanged. We look forward to another great year together.

[[salary_table]]` },
  { type: 'annual_raise', name: 'Annual raise letter', title: 'Annual Salary Revision', body:
`Dear {{first_name}},

As part of our annual salary review, we are happy to share that your annual CTC will be {{new_ctc}} ({{ctc_words}}) with effect from {{effective_from}}, up from {{previous_ctc}}.

This raise of {{increase_amount}} ({{increase_pct}}) reflects the value you bring to the {{department}} team as {{designation}}. The revised break up is given in the annexure below.

All other terms of your appointment remain the same. Thank you for being part of {{company.name}}.

[[salary_table]]` },
  { type: 'promotion', name: 'Promotion letter', title: 'Letter of Promotion', body:
`Dear {{first_name}},

Congratulations! In recognition of your performance and commitment, we are delighted to promote you from {{previous_designation}} to {{new_designation}} with effect from {{effective_from}}.

With this promotion, your annual CTC is revised from {{previous_ctc}} to {{new_ctc}}, an increase of {{increase_amount}} ({{increase_pct}}). The revised compensation break up is given in the annexure below.

We are confident you will excel in your new role. All other terms and conditions of your employment remain unchanged.

[[salary_table]]` },
];

export function letterVars({ company, employee = {}, extra = {}, payrollSettings, policy }) {
  const e = employee;
  const st = e.ctc_annual ? salaryStructure(e.ctc_annual, payrollSettings, e.salary_overrides || {}) : null;
  return {
    company, full_name: `${e.first_name || ''} ${e.last_name || ''}`.trim(), first_name: e.first_name || '', last_name: e.last_name || '',
    emp_code: e.emp_code || '', designation: e.designation_name || '', department: e.department_name || '', location: e.location_name || company.city || '',
    date_of_joining: fmtDate(e.date_of_joining), confirmation_date: fmtDate(e.confirmation_date), probation_end: fmtDate(e.probation_end),
    last_working_day: fmtDate(extra.last_working_day || e.exit_date), resignation_date: fmtDate(extra.resignation_date),
    ctc: inr(e.ctc_annual), ctc_words: amountInWords(e.ctc_annual), gross_monthly: st ? inr(st.gross) : '',
    notice_days: e.notice_days || policy.notice_days, probation_months: policy.probation_months, shift: `${policy.shift_start} to ${policy.shift_end}`,
    purpose: extra.purpose || 'official records',
    previous_ctc: inr(extra.previous_ctc), new_ctc: inr(extra.new_ctc || e.ctc_annual), effective_from: fmtDate(extra.effective_from),
    increase_amount: extra.previous_ctc ? inr((extra.new_ctc || e.ctc_annual) - extra.previous_ctc) : '',
    increase_pct: extra.previous_ctc ? `${Math.round((((extra.new_ctc || e.ctc_annual) - extra.previous_ctc) / extra.previous_ctc) * 1000) / 10}%` : '',
    previous_designation: extra.previous_designation || e.designation_name || '', new_designation: extra.new_designation || e.designation_name || '', today: fmtDate(new Date().toISOString().slice(0, 10)), address: e.address || '',
    _structure: st,
  };
}

function lookup(vars, key) { return key.split('.').reduce((o, k) => (o == null ? undefined : o[k]), vars); }
export function fillPlaceholders(text, vars) { return text.replace(/\{\{\s*([\w.]+)\s*\}\}/g, (_, k) => { const v = lookup(vars, k); return v == null || v === '' ? '' : String(v); }); }

export function salaryTable(st) {
  const rows = st.earnings.map((x) => [x.label, inr(x.amount), inr(x.amount * 12)]);
  rows.push(['Gross salary', inr(st.gross), inr(st.gross * 12)]);
  if (st.employer.pf) rows.push(["Employer's PF contribution", inr(st.employer.pf), inr(st.employer.pf * 12)]);
  if (st.employer.esi) rows.push(["Employer's ESI contribution", inr(st.employer.esi), inr(st.employer.esi * 12)]);
  if (st.employer.gratuity) rows.push(['Gratuity provision', inr(st.employer.gratuity), inr(st.employer.gratuity * 12)]);
  rows.push(['Cost to company', inr(st.ctc_monthly), inr(st.ctc_monthly * 12)]);
  return { type: 'table', title: 'Annexure: Compensation break up', head: ['Component', 'Monthly', 'Annual'], rows, align: ['l', 'r', 'r'], boldLast: true };
}

export function renderLetterDoc({ template, company, employee, extra = {}, payrollSettings, policy, refNo, date, recipient }) {
  const vars = letterVars({ company, employee, extra, payrollSettings, policy });
  const blocks = [];
  for (const para of template.body.split(/\n\s*\n/)) {
    const t = para.trim(); if (!t) continue;
    if (t === '[[salary_table]]') { if (vars._structure) blocks.push(salaryTable(vars._structure)); continue; }
    blocks.push({ type: 'p', text: fillPlaceholders(t, vars) });
  }
  const to = template.to ? [template.to] : (recipient || [vars.full_name, employee.emp_code ? `Employee code: ${employee.emp_code}` : null, employee.address].filter(Boolean));
  return { kind: 'letter', title: fillPlaceholders(template.title || template.name, vars), ref: refNo, date: fmtDate(date), to, blocks,
    sign: { name: company.signatory_name, title: company.signatory_title, company: company.name }, company: letterhead(company) };
}

export function letterhead(c) {
  return { name: c.name, line: [c.address, c.city, c.state, c.pincode].filter(Boolean).join(', '), contact: [c.phone, c.email, c.website].filter(Boolean).join('  |  '), ids: [c.gstin && `GSTIN ${c.gstin}`, c.pan && `PAN ${c.pan}`].filter(Boolean).join('  |  ') };
}

export function payslipDoc({ slip, employee, company }) {
  const e = employee, bank = e.bank || {};
  const maskAcc = (a) => (a ? 'XXXX' + String(a).slice(-4) : '');
  const n = Math.max(slip.earnings.length, slip.deductions.length);
  const rows = [];
  for (let i = 0; i < n; i++) { const a = slip.earnings[i], d = slip.deductions[i]; rows.push([a ? a.label : '', a ? inr(a.amount) : '', d ? d.label : '', d ? inr(d.amount) : '']); }
  rows.push(['Gross earnings', inr(slip.gross), 'Total deductions', inr(slip.total_deductions)]);
  return {
    kind: 'payslip', title: `Payslip for ${monthLabel(slip.month)}`, company: letterhead(company),
    blocks: [
      { type: 'kv', cols: 2, rows: [['Employee', `${e.first_name} ${e.last_name}`], ['Employee code', e.emp_code], ['Designation', e.designation_name || ''], ['Department', e.department_name || ''], ['Date of joining', fmtDate(e.date_of_joining)], ['PAN', e.pan || ''], ['UAN', e.uan || ''], ['Bank account', [bank.bank_name, maskAcc(bank.account_no)].filter(Boolean).join(' ')], ['Days in month', String(slip.days_in_month)], ['Paid days', String(slip.paid_days)], ['Loss of pay days', String(slip.lop_days)], ['Tax regime', slip.tax?.regime === 'old' ? 'Old' : 'New']] },
      { type: 'table', head: ['Earnings', 'Amount', 'Deductions', 'Amount'], rows, align: ['l', 'r', 'l', 'r'], boldLast: true },
      { type: 'net', label: 'Net pay', value: inr(slip.net_pay), words: amountInWords(slip.net_pay) },
      { type: 'small', text: `Employer contributions this month: PF ${inr(slip.employer?.pf)}${slip.employer?.esi ? `, ESI ${inr(slip.employer.esi)}` : ''}. Projected annual tax ${inr(slip.tax?.annual_tax)} for FY ${slip.tax?.fy || ''}.` },
      { type: 'small', text: 'This is a computer generated payslip and does not need a signature.' },
    ],
  };
}

export function fnfDoc({ exit, employee, company }) {
  const f = exit.fnf;
  return {
    kind: 'fnf', title: 'Full and Final Settlement Statement', company: letterhead(company), date: fmtDate(f.computed_on),
    blocks: [
      { type: 'kv', cols: 2, rows: [['Employee', `${employee.first_name} ${employee.last_name}`], ['Employee code', employee.emp_code], ['Designation', employee.designation_name || ''], ['Date of joining', fmtDate(employee.date_of_joining)], ['Resignation date', fmtDate(exit.resignation_date)], ['Last working day', fmtDate(exit.last_working_day)], ['Service', `${f.service_years} years`], ['Exit reason', exit.reason || '']] },
      { type: 'table', head: ['Item', 'Earnings', 'Deductions'], rows: [...f.lines.map((l) => [l.label, l.type === 'earning' ? inr(l.amount) : '', l.type === 'deduction' ? inr(l.amount) : '']), ['Total', inr(f.total_earnings), inr(f.total_deductions)]], align: ['l', 'r', 'r'], boldLast: true },
      { type: 'net', label: 'Net payable', value: inr(f.net_payable), words: amountInWords(f.net_payable) },
      { type: 'small', text: f.note },
    ],
    sign: { name: company.signatory_name, title: company.signatory_title, company: company.name },
  };
}
