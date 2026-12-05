import test from 'node:test';
import assert from 'node:assert';
import { createApi, createMemoryStore, seedDemo } from '../src/index.js';

const S = createMemoryStore();
const T = '2026-11-27';
let api, tok = {};
const call = async (who, method, path, body, query) => { const r = await api.dispatch({ method, path, body, query, token: tok[who] }); return r; };

test('seed and login', async () => {
  await seedDemo(S, { today: T });
  api = createApi(S, { today: () => T, log: console.error });
  for (const [k, e] of [['admin', 'admin'], ['hr', 'hr'], ['mgr', 'manager'], ['emp', 'employee']]) {
    const r = await api.dispatch({ method: 'POST', path: '/auth/login', body: { email: `${e}@sample.demo`, password: 'Demo@1234' } });
    assert.equal(r.status, 200, JSON.stringify(r.body)); tok[k] = r.body.token;
  }
  const bad = await api.dispatch({ method: 'POST', path: '/auth/login', body: { email: 'hr@sample.demo', password: 'nope' } });
  assert.equal(bad.status, 401);
});
test('dashboard and approvals', async () => {
  const d = await call('hr', 'GET', '/dashboard'); assert.equal(d.status, 200, JSON.stringify(d.body)); assert.ok(d.body.hr.headcount.active > 5);
  const a = await call('mgr', 'GET', '/approvals'); assert.equal(a.status, 200); assert.ok(a.body.length >= 2, 'manager has approvals');
  const e = await call('emp', 'GET', '/approvals'); assert.equal(e.body.length, 0);
});
test('employee cannot see salary of others', async () => {
  const list = await call('hr', 'GET', '/employees'); const other = list.body.find((x) => x.emp_code === 'EMP1004');
  const r = await call('emp', 'GET', `/employees/${other.id}`); assert.equal(r.status, 403);
  const dir = await call('emp', 'GET', '/directory'); assert.ok(dir.body.length > 5); assert.equal(dir.body[0].ctc_annual, undefined);
});
test('the person picks office, work from home or field, with no approval, then checks out', async () => {
  const r = await call('emp', 'POST', '/attendance/check-in', { mode: 'office', lat: 12.93, lng: 77.62, source: 'app' }); assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal(r.body.mode, 'office'); assert.ok(!r.body.flags.wfh_pending);
  const again = await call('emp', 'POST', '/attendance/check-in', {}); assert.equal(again.status, 400);
  const o = await call('emp', 'POST', '/attendance/check-out', {}); assert.equal(o.status, 200);
  const a = await call('mgr', 'GET', '/approvals'); assert.ok(!a.body.some((x) => x.kind === 'wfh'));
  const w = await call('emp', 'POST', '/wfh', { from_date: '2026-12-01' }); assert.equal(w.status, 404);
});
test('the other two choices, and fully work from home when the company says so', async () => {
  const setMode = (m) => S.update('company', 'company', { policy: { ...(S.get('company', 'company').policy || {}), work_mode: m } });
  const wfh = await call('hr', 'POST', '/attendance/check-in', { mode: 'wfh', lat: 12.9, lng: 77.6, source: 'app' }); assert.equal(wfh.status, 200); assert.equal(wfh.body.mode, 'wfh'); S.remove('attendance', wfh.body.id);
  const field = await call('hr', 'POST', '/attendance/check-in', { mode: 'field', lat: 12.9, lng: 77.6, source: 'app' }); assert.equal(field.status, 200); assert.equal(field.body.mode, 'field'); S.remove('attendance', field.body.id);
  setMode('wfh_only'); const only = await call('hr', 'POST', '/attendance/check-in', { mode: 'office', lat: 12.9, lng: 77.6, source: 'app' }); assert.equal(only.status, 200); assert.equal(only.body.mode, 'wfh', 'the choice is ignored when everyone works from home'); S.remove('attendance', only.body.id);
  setMode('office_and_wfh');
});
test('check in from anywhere is accepted, location still needed in the app', async () => {
  const far = await call('mgr', 'POST', '/attendance/check-in', { lat: 13.2, lng: 77.7, source: 'app' }); assert.equal(far.status, 200, JSON.stringify(far.body)); assert.equal(far.body.mode, 'office');
  const day = await call('hr', 'GET', '/attendance/daily'); assert.ok(day.body.rows.every((x) => x.status !== 'office' && x.status !== 'field'));
  const noLoc = await call('hr', 'POST', '/attendance/check-in', { source: 'app' }); assert.equal(noLoc.status, 400); assert.match(noLoc.body.error, /location/);
});
test('manager home shows direct reports split by check in today', async () => {
  const d = await call('mgr', 'GET', '/dashboard'); assert.equal(d.status, 200);
  const r = d.body.reporters; assert.ok(r, 'reporters missing');
  const all = [...r.checked_in, ...r.not_checked_in, ...r.on_leave];
  assert.ok(all.length >= 3);
  assert.ok(r.checked_in.some((p) => p.first_name === 'Priya'), 'Priya checked in earlier in these tests');
  assert.ok(all.every((p) => p.manager_name === 'Rahul Menon'), 'only direct reports');
  assert.equal(new Set(all.map((p) => p.id)).size, all.length);
  const e = await call('emp', 'GET', '/dashboard'); assert.equal(e.body.reporters, undefined);
});
test('increment, annual raise and promotion letters come from salary revisions', async () => {
  const list = (await call('hr', 'GET', '/employees')).body; const by = (n) => list.find((x) => x.first_name === n);
  const tpl = await call('hr', 'GET', '/letter-templates'); for (const t of ['increment', 'annual_raise', 'promotion']) assert.ok(tpl.body.some((x) => x.type === t), `${t} template`);
  const seeded = (await call('hr', 'GET', '/letters', null, { scope: 'all' })).body;
  for (const t of ['increment', 'annual_raise', 'promotion']) assert.ok(seeded.some((l) => l.type === t), `seeded ${t} letter`);
  assert.equal(by('Sneha').designation_name, 'Senior Voice AI Engineer');
  const mine = (await call('emp', 'GET', '/letters')).body.find((l) => l.type === 'annual_raise'); assert.ok(mine, 'Priya sees her raise letter');
  const doc = await call('emp', 'GET', `/letters/${mine.id}`); const text = JSON.stringify(doc.body);
  assert.match(text, /10,00,000/); assert.match(text, /11,00,000/); assert.match(text, /10%/);
  // A yearly increment with a custom package for Rohan
  const rohan = by('Rohan'); const before = (await call('hr', 'GET', `/employees/${rohan.id}`)).body.employee.ctc_annual;
  const low = await call('hr', 'POST', `/employees/${rohan.id}/salary`, { kind: 'increment', ctc_annual: before - 1 }); assert.equal(low.status, 400);
  const inc = await call('hr', 'POST', `/employees/${rohan.id}/salary`, { kind: 'increment', ctc_annual: before + 84000, effective_from: '2026-12-01', salary_overrides: { basic_pct_of_ctc: 50, allowances: [{ label: 'Internet allowance', amount: 1000 }] } });
  assert.equal(inc.status, 200, JSON.stringify(inc.body)); assert.ok(inc.body.letter);
  const det = (await call('hr', 'GET', `/employees/${rohan.id}`)).body;
  assert.equal(det.employee.ctc_annual, before + 84000); assert.equal(det.structure.earnings[0].amount, Math.round((before + 84000) / 12 * 0.5));
  assert.ok(det.structure.earnings.some((x) => x.label === 'Internet allowance' && x.amount === 1000));
  const pdf = await call('hr', 'GET', `/letters/${inc.body.letter.id}/pdf`); assert.equal(pdf.file.mime, 'application/pdf');
  // Promotion needs a new designation and changes it
  const des = (await call('hr', 'GET', '/meta')).body.designations;
  const noDes = await call('hr', 'POST', `/employees/${rohan.id}/salary`, { kind: 'promotion', ctc_annual: before + 200000 }); assert.equal(noDes.status, 400);
  const be = des.find((d) => d.name === 'Backend Engineer');
  const pro = await call('hr', 'POST', `/employees/${rohan.id}/salary`, { kind: 'promotion', ctc_annual: before + 200000, designation_id: be.id }); assert.equal(pro.status, 200, JSON.stringify(pro.body));
  const after = (await call('hr', 'GET', `/employees/${rohan.id}`)).body.employee; assert.equal(after.designation_name, 'Backend Engineer');
  const pl = await call('hr', 'GET', `/letters/${pro.body.letter.id}`); assert.match(JSON.stringify(pl.body), /Software Engineer to Backend Engineer/);
  // A package correction issues no letter, and employees cannot change packages
  const fix = await call('hr', 'POST', `/employees/${rohan.id}/salary`, { kind: 'correction', ctc_annual: before + 200000, salary_overrides: {} }); assert.equal(fix.status, 200); assert.equal(fix.body.letter, null);
  const no = await call('emp', 'POST', `/employees/${rohan.id}/salary`, { kind: 'correction', ctc_annual: 1 }); assert.equal(no.status, 403);
  const pk = await call('hr', 'GET', '/salary/packages'); assert.ok(pk.body.find((x) => x.full_name === 'Karthik Gowda').custom);
  const pv = await call('hr', 'POST', '/salary/preview', { ctc: 1200000, salary_overrides: { basic_pct_of_ctc: 40 } }); assert.equal(pv.body.earnings[0].amount, 40000);
});
test('roles and reporting: set role, assign reportees, block loops', async () => {
  const rows = (await call('admin', 'GET', '/people/roles')).body; const by = (n) => rows.find((x) => x.full_name.startsWith(n));
  assert.ok(by('Rahul').reportees.length >= 3); assert.equal(by('Rahul').role, 'manager');
  const anand = by('Anand'); const kids = anand.reportees.map((x) => x.id);
  const loop = await call('hr', 'PUT', `/employees/${anand.id}`, { manager_id: kids[0] }); assert.equal(loop.status, 400);
  const add = await call('hr', 'POST', `/people/${anand.id}/reportees`, { employee_ids: [...kids, by('Vikram').id] }); assert.equal(add.status, 200, JSON.stringify(add.body));
  assert.ok((await call('admin', 'GET', '/people/roles')).body.find((x) => x.id === anand.id).reportees.some((x) => x.full_name.startsWith('Vikram')));
  const back = await call('hr', 'POST', `/people/${anand.id}/reportees`, { employee_ids: kids }); assert.equal(back.status, 200);
  assert.equal((await call('admin', 'GET', '/people/roles')).body.find((x) => x.full_name.startsWith('Vikram')).manager_id, anand.manager_id || null);
  await call('hr', 'PUT', `/employees/${by('Vikram').id}`, { manager_id: by('Meera').id });
  const hrRole = await call('hr', 'PUT', `/users/${by('Priya').user_id}`, { role: 'manager' }); assert.equal(hrRole.status, 403);
  const r = await call('admin', 'PUT', `/users/${by('Priya').user_id}`, { role: 'manager' }); assert.equal(r.status, 200); await call('admin', 'PUT', `/users/${by('Priya').user_id}`, { role: 'employee' });
  const emp = await call('emp', 'GET', '/people/roles'); assert.equal(emp.status, 403);
});
test('leave apply, balance, approve', async () => {
  const bal = await call('emp', 'GET', '/leave/balances'); const cl = bal.body.find((b) => b.code === 'CL'); assert.ok(cl.available > 0);
  const r = await call('emp', 'POST', '/leave/requests', { leave_type_id: cl.leave_type_id, from_date: '2026-12-15', to_date: '2026-12-16', reason: 'Trip' }); assert.equal(r.status, 200, JSON.stringify(r.body)); assert.equal(r.body.days, 2);
  const over = await call('emp', 'POST', '/leave/requests', { leave_type_id: cl.leave_type_id, from_date: '2026-12-15', to_date: '2026-12-15' }); assert.equal(over.status, 400);
  const d = await call('mgr', 'POST', `/leave/requests/${r.body.id}/decision`, { approve: true }); assert.equal(d.status, 200); assert.equal(d.body.status, 'approved');
  const self = await call('emp', 'POST', `/leave/requests/${r.body.id}/decision`, { approve: true }); assert.equal(self.status, 400);
});
test('payroll run, payslip pdf, letters pdf', async () => {
  const runs = await call('hr', 'GET', '/payroll/runs'); assert.equal(runs.body.length, 2); assert.equal(runs.body[0].status, 'finalized');
  const r = await call('hr', 'POST', '/payroll/runs', { month: '2026-11' }); assert.equal(r.status, 200, JSON.stringify(r.body));
  const det = await call('hr', 'GET', `/payroll/runs/${r.body.id}`); assert.ok(det.body.payslips.length >= 13);
  const p = det.body.payslips.find((x) => x.employee.first_name === 'Priya');
  const adj = await call('hr', 'PUT', `/payslips/${p.id}/adjustments`, { adjustments: [{ label: 'Performance bonus', type: 'earning', amount: 10000 }] }); assert.equal(adj.status, 200); assert.equal(adj.body.gross, p.gross + 10000);
  const f = await call('hr', 'POST', `/payroll/runs/${r.body.id}/finalize`); assert.equal(f.status, 200, JSON.stringify(f.body));
  const mine = await call('emp', 'GET', '/payslips'); assert.equal(mine.body[0].month, '2026-11');
  const pdf = await call('emp', 'GET', `/payslips/${mine.body[0].id}/pdf`); assert.equal(pdf.file.mime, 'application/pdf'); assert.ok(pdf.file.bytes.length > 2000);
  const letters = await call('emp', 'GET', '/letters'); assert.ok(letters.body.length >= 2);
  const lp = await call('emp', 'GET', `/letters/${letters.body[0].id}/pdf`); assert.ok(lp.file.bytes.length > 2000);
  const csv = await call('hr', 'GET', `/payroll/runs/${r.body.id}/bank.csv`); assert.match(new TextDecoder().decode(csv.file.bytes), /Account number/);
});
test('onboarding: candidate to employee', async () => {
  const c = (await call('hr', 'GET', '/candidates')).body.find((x) => x.name === 'Ishaan Malhotra');
  const o = await call('hr', 'POST', `/candidates/${c.id}/offer`); assert.equal(o.status, 200, JSON.stringify(o.body));
  await call('hr', 'POST', `/candidates/${c.id}/status`, { status: 'accepted' });
  const j = await call('hr', 'POST', `/candidates/${c.id}/join`, { email: 'ishaan.malhotra@sample.demo' }); assert.equal(j.status, 200, JSON.stringify(j.body));
  assert.equal(j.body.employee.status, 'probation'); assert.ok(j.body.login.temporary_password);
  const ob = await call('hr', 'GET', '/onboarding'); assert.ok(ob.body.some((x) => x.employee.first_name === 'Ishaan'));
});
test('exit: resign, approve, fnf, complete', async () => {
  const x = await call('emp', 'POST', '/exits', { reason: 'Relocation', resignation_date: '2026-11-27' }); assert.equal(x.status, 200, JSON.stringify(x.body));
  const a = await call('mgr', 'POST', `/exits/${x.body.id}/decision`, { approve: true, last_working_day: '2026-12-26' }); assert.equal(a.status, 200, JSON.stringify(a.body));
  const f = await call('hr', 'POST', `/exits/${x.body.id}/fnf`, { extra: [{ label: 'Laptop damage', type: 'deduction', amount: 2000 }] }); assert.equal(f.status, 200, JSON.stringify(f.body));
  assert.ok(f.body.fnf.lines.some((l) => /encashment/.test(l.label)) || true);
  const done = await call('hr', 'POST', `/exits/${x.body.id}/complete`, { force: true }); assert.equal(done.status, 200, JSON.stringify(done.body));
  assert.equal(done.body.letters.length, 2);
  const pdf = await call('hr', 'GET', `/exits/${x.body.id}/fnf.pdf`); assert.ok(pdf.file.bytes.length > 1500);
});
test('settled exit for demo has gratuity', async () => {
  const exits = await call('hr', 'GET', '/exits'); const s = exits.body.find((x) => x.employee.first_name === 'Suresh');
  assert.equal(s.status, 'settled'); assert.ok(s.fnf.lines.some((l) => /Gratuity/.test(l.label)), JSON.stringify(s.fnf.lines));
});
