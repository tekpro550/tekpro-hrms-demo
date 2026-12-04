import test from 'node:test';
import assert from 'node:assert';
import { salaryStructure, computePayslip, incomeTax, payrollSettings } from '../src/payroll.js';

const s = payrollSettings({});
test('structure adds up to CTC', () => {
  const st = salaryStructure(1200000, s);
  const sum = st.earnings.reduce((t, e) => t + e.amount, 0);
  assert.equal(sum, st.gross);
  assert.equal(st.gross + st.employer.pf + st.employer.esi, st.ctc_monthly);
  assert.equal(st.earnings[0].amount, 50000);
  assert.equal(st.employer.pf, 1800);
});
test('low salary gets ESI', () => {
  const st = salaryStructure(240000, s);
  assert.ok(st.employer.esi > 0);
  assert.ok(st.gross <= 21000);
});
test('new regime rebate up to 12 lakh taxable', () => {
  assert.equal(incomeTax(1200000, 'new', s), 0);
  assert.equal(incomeTax(1600000, 'new', s), Math.round((20000 + 40000 + 60000) * 1.04));
});
test('payslip proration and deductions', () => {
  const p = computePayslip({ employee: { ctc_annual: 1200000 }, month: '2026-11', daysInMonth: 30, paidDays: 15, lopDays: 15 }, s);
  assert.equal(p.earnings[0].amount, 25000);
  assert.equal(p.deductions.find((d) => d.code === 'PF').amount, 1800);
  assert.equal(p.deductions.find((d) => d.code === 'PT').amount, 200);
  assert.equal(p.net_pay, p.gross - p.total_deductions);
});
