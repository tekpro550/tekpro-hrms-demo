// Salary structure, statutory deductions, income tax projection and full and final settlement.
import { DEFAULT_PAYROLL } from './defaults.js';
import { rupee, round2, fyOf, addMonths, monthsBetween, diffDays } from './util.js';

export function payrollSettings(company) { return deepMerge(DEFAULT_PAYROLL, (company && company.payroll) || {}); }
function deepMerge(a, b) {
  if (Array.isArray(a) || Array.isArray(b) || typeof a !== 'object' || typeof b !== 'object' || !a || !b) return b === undefined ? a : b;
  const out = { ...a }; for (const k of Object.keys(b)) out[k] = deepMerge(a[k], b[k]); return out;
}

// Monthly fixed structure for a CTC. Returns full month amounts before proration.
export function salaryStructure(ctcAnnual, s, overrides = {}) {
  const ctcM = (Number(ctcAnnual) || 0) / 12;
  const basicPct = overrides.basic_pct_of_ctc ?? s.basic_pct_of_ctc;
  const hraPct = overrides.hra_pct_of_basic ?? s.hra_pct_of_basic;
  const basic = rupee(ctcM * basicPct / 100);
  let hra = rupee(basic * hraPct / 100);
  const pfWage = s.pf.restrict_to_ceiling ? Math.min(basic, s.pf.wage_ceiling) : basic;
  const employerPf = s.pf.enabled && s.ctc_includes_employer_pf ? rupee(pfWage * s.pf.employer_rate / 100) : 0;
  const gratuity = s.ctc_includes_gratuity ? rupee(basic * 4.81 / 100) : 0;
  let pool = ctcM - employerPf - gratuity;
  let employerEsi = 0, gross = rupee(pool);
  if (s.esi.enabled) {
    const g = pool / (1 + s.esi.employer_rate / 100);
    if (g <= s.esi.wage_ceiling) { gross = rupee(g); employerEsi = rupee(pool - g); }
  }
  let special = gross - basic - hra;
  if (special < 0) { hra = Math.max(0, hra + special); special = gross - basic - hra; if (special < 0) special = 0; }
  const fixed = Array.isArray(overrides.allowances) ? overrides.allowances : [];
  const earnings = [{ code: 'BASIC', label: 'Basic', amount: basic }, { code: 'HRA', label: 'House rent allowance', amount: hra }];
  let rest = special;
  for (const a of fixed) { const amt = Math.min(rupee(a.amount), rest); if (amt > 0) { earnings.push({ code: a.code || a.label.toUpperCase().replace(/\W+/g, '_'), label: a.label, amount: amt }); rest -= amt; } }
  earnings.push({ code: 'SPECIAL', label: 'Special allowance', amount: rupee(rest) });
  return { ctc_monthly: rupee(ctcM), gross, earnings, employer: { pf: employerPf, esi: employerEsi, gratuity }, esi_eligible: employerEsi > 0 || (s.esi.enabled && gross <= s.esi.wage_ceiling) };
}

export function professionalTax(grossForMonth, month, s) {
  if (!s.pt.enabled) return 0;
  let amt = 0;
  for (const slab of [...s.pt.slabs].sort((a, b) => a.min - b.min)) if (grossForMonth >= slab.min) amt = slab.amount;
  if (amt > 0 && month.endsWith('-02') && s.pt.february_amount) amt = s.pt.february_amount;
  return amt;
}

export function incomeTax(taxableIncome, regime, s) {
  const r = s.tds[regime] || s.tds.new;
  let tax = 0, prev = 0;
  for (const [upto, rate] of r.slabs) {
    const top = upto == null ? Infinity : upto;
    if (taxableIncome > prev) tax += (Math.min(taxableIncome, top) - prev) * rate / 100;
    prev = top; if (taxableIncome <= top) break;
  }
  if (taxableIncome <= r.rebate_limit) tax = Math.max(0, tax - r.rebate_max);
  return rupee(tax * (1 + s.tds.cess_pct / 100));
}

// Computes one month's payslip. ctx: { employee, month, daysInMonth, paidDays, lopDays, adjustments, ytd: { gross, tds, pf, months } }
export function computePayslip(ctx, s) {
  const { employee, month, daysInMonth, paidDays, adjustments = [] } = ctx;
  const st = salaryStructure(employee.ctc_annual, s, employee.salary_overrides || {});
  const divisor = s.lop_divisor === 30 ? 30 : daysInMonth;
  const factor = Math.max(0, Math.min(1, paidDays / divisor));
  const earnings = st.earnings.map((e) => ({ ...e, full: e.amount, amount: rupee(e.amount * factor) }));
  for (const a of adjustments.filter((x) => x.type === 'earning' && Number(x.amount) > 0)) earnings.push({ code: 'ADJ', label: a.label, amount: rupee(a.amount), taxable: a.taxable !== false });
  const basic = earnings.find((e) => e.code === 'BASIC').amount;
  const gross = earnings.reduce((t, e) => t + e.amount, 0);
  const deductions = [];
  const pfWage = s.pf.restrict_to_ceiling ? Math.min(basic, s.pf.wage_ceiling) : basic;
  const pfEmp = s.pf.enabled && employee.pf_opt_out !== true ? rupee(pfWage * s.pf.employee_rate / 100) : 0;
  if (pfEmp) deductions.push({ code: 'PF', label: 'Provident fund', amount: pfEmp });
  const esiApplies = s.esi.enabled && st.gross <= s.esi.wage_ceiling;
  const esiEmp = esiApplies ? Math.ceil(gross * s.esi.employee_rate / 100) : 0;
  if (esiEmp) deductions.push({ code: 'ESI', label: 'ESI', amount: esiEmp });
  const pt = professionalTax(gross, month, s);
  if (pt) deductions.push({ code: 'PT', label: 'Professional tax', amount: pt });
  // Income tax: project the year, subtract tax already deducted, spread over the months left (this one included).
  const regime = employee.tax_regime || s.tds.default_regime;
  const fy = fyOf(month);
  const monthsLeftAfter = monthsBetween(month, fy.end);
  const ytd = ctx.ytd || { gross: 0, tds: 0, pf: 0 };
  const projectedGross = ytd.gross + gross + st.gross * monthsLeftAfter;
  const r = s.tds[regime] || s.tds.new;
  let chapterVia = 0;
  if (regime === 'old') {
    const d = employee.tax_declarations || {};
    const pfYear = ytd.pf + pfEmp + rupee(Math.min(st.earnings[0].amount, s.pf.wage_ceiling) * s.pf.employee_rate / 100) * monthsLeftAfter;
    chapterVia = Math.min(r.chapter_via_cap, (Number(d.sec80c) || 0) + pfYear) + (Number(d.sec80d) || 0) + (Number(d.hra_exemption) || 0) + (Number(d.other) || 0);
  }
  const ptYear = pt * (monthsLeftAfter + 1) + (ytd.pt || 0);
  const taxable = Math.max(0, projectedGross - r.standard_deduction - chapterVia - (regime === 'old' ? ptYear : 0));
  const annualTax = s.tds.enabled ? incomeTax(taxable, regime, s) : 0;
  const tds = Math.max(0, rupee((annualTax - ytd.tds) / (monthsLeftAfter + 1)));
  if (tds) deductions.push({ code: 'TDS', label: 'Income tax (TDS)', amount: tds });
  for (const a of adjustments.filter((x) => x.type === 'deduction' && Number(x.amount) > 0)) deductions.push({ code: 'ADJ', label: a.label, amount: rupee(a.amount) });
  const totalDed = deductions.reduce((t, d) => t + d.amount, 0);
  const employerPf = s.pf.enabled ? rupee(pfWage * s.pf.employer_rate / 100) : 0;
  const employerEsi = esiApplies ? Math.ceil(gross * s.esi.employer_rate / 100) : 0;
  return {
    month, days_in_month: daysInMonth, paid_days: round2(paidDays), lop_days: round2(ctx.lopDays || 0),
    earnings, deductions, employer: { pf: employerPf, esi: employerEsi }, adjustments,
    gross, total_deductions: totalDed, net_pay: gross - totalDed, ctc_monthly: st.ctc_monthly,
    tax: { regime, fy: fy.label, projected_gross: rupee(projectedGross), taxable: rupee(taxable), annual_tax: annualTax, ytd_tds: ytd.tds, months_left: monthsLeftAfter + 1 },
  };
}

// Full and final settlement. input: { employee, lastWorkingDay, exit, leaveBalances [{code,name,available,encashable}], lastMonthPaidDays, daysInLastMonth, extra: [{label,type,amount}] }
export function computeFnf(input, s) {
  const { employee, exit } = input;
  const st = salaryStructure(employee.ctc_annual, s, employee.salary_overrides || {});
  const basic = st.earnings[0].amount;
  const lines = [];
  const salary = rupee(st.gross * (input.lastMonthPaidDays / (s.lop_divisor === 30 ? 30 : input.daysInLastMonth)));
  if (salary > 0) lines.push({ label: `Salary for ${input.lastMonthPaidDays} days of the last month`, type: 'earning', amount: salary });
  for (const b of input.leaveBalances.filter((x) => x.encashable && x.available > 0)) {
    lines.push({ label: `${b.name} encashment (${b.available} days)`, type: 'earning', amount: rupee(basic / s.leave_encash_divisor * b.available) });
  }
  const serviceDays = diffDays(employee.date_of_joining, input.lastWorkingDay) + 1;
  const years = serviceDays / 365.25;
  const whole = Math.floor(years), remMonths = (years - whole) * 12;
  const gratYears = remMonths >= 6 ? whole + 1 : whole;
  if (years >= s.gratuity.min_years - 0.33) { // 4 years 240 days is treated as 5 by courts; your accountant should confirm
    const g = Math.min(s.gratuity.cap, rupee(basic * s.gratuity.days_per_year / s.gratuity.divisor * gratYears));
    lines.push({ label: `Gratuity (${gratYears} years)`, type: 'earning', amount: g });
  }
  if (exit && !exit.notice_waived) {
    const required = exit.notice_days || 0;
    const served = exit.resignation_date ? diffDays(exit.resignation_date, input.lastWorkingDay) : required;
    const short = Math.max(0, required - served);
    if (short > 0) lines.push({ label: `Notice period shortfall (${short} days)`, type: 'deduction', amount: rupee(st.gross / 30 * short) });
  }
  for (const x of input.extra || []) if (Number(x.amount) > 0) lines.push({ label: x.label, type: x.type, amount: rupee(x.amount) });
  const earn = lines.filter((l) => l.type === 'earning').reduce((t, l) => t + l.amount, 0);
  const ded = lines.filter((l) => l.type === 'deduction').reduce((t, l) => t + l.amount, 0);
  return { lines, total_earnings: earn, total_deductions: ded, net_payable: earn - ded, service_years: round2(years), computed_on: new Date().toISOString().slice(0, 10), note: 'TDS on the settlement is not included. Confirm with your accountant.' };
}

export { addMonths };
