const test = require('node:test');
const assert = require('node:assert/strict');
const CRM = require('../crm.js');
test('вознаграждение партнёра копится по мере оплаты клиента', () => {
  const r = CRM.agentCalc([{ oid:'a', total:1000000, inc:400000, pct:5 }, { oid:'b', total:300000, inc:300000, pct:10 }], [{ oid:'a', sum:15000 }, { oid:'b', sum:30000 }]);
  assert.deepEqual(r.rows.map(x => [x.plan, x.earned, x.paid, x.due]), [[50000, 20000, 15000, 5000], [30000, 30000, 30000, 0]]);
  assert.equal(r.total.earned, 50000); assert.equal(r.total.paid, 45000); assert.equal(r.total.due, 5000);
});
test('переплата клиента сверх договора не увеличивает вознаграждение; выплаты без объекта учитываются', () => {
  const r = CRM.agentCalc([{ oid:'a', total:100000, inc:120000, pct:5 }], [{ sum:1000 }]);
  assert.equal(r.rows[0].earned, 5000); assert.equal(r.total.paid, 1000); assert.equal(r.total.due, 4000);
});
test('агентское вознаграждение в ДДС — отдельная статья расходов', () => {
  assert.equal(CRM.ddsGroup({ kind:'out', cat:'Агентское вознаграждение', oid:'x' }), 'Вознаграждения риелторам и дизайнерам');
});
