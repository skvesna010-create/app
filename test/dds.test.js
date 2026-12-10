const test = require('node:test');
const assert = require('node:assert/strict');
const CRM = require('../crm.js');
const objs = [{ id:'o1', num:1, name:'Ванная', pays:[
  { id:'a', d:'2026-11-03', kind:'in', cat:'Оплата клиента', sum:300000 },
  { id:'b', d:'2026-11-05', kind:'out', cat:'Материалы', sum:80000 },
  { id:'c', d:'2026-11-20', kind:'out', cat:'Зарплата', who:'m1', sum:60000 },
  { id:'d', d:'2026-12-02', kind:'in', cat:'Доплата', sum:100000 },
  { id:'e', d:'2026-12-03', kind:'out', cat:'Доставка и вывоз', sum:5000 } ] }];
const gexp = [{ id:'g1', d:'2026-11-10', kind:'out', cat:'Реклама', sum:20000 }, { id:'g2', d:'2026-11-28', kind:'out', cat:'Выплата партнёру', who:'owner', sum:50000 },
  { id:'g3', d:'2026-11-29', kind:'out', cat:'Выплата партнёру', who:'p1', sum:30000 }, { id:'g4', d:'2026-10-15', kind:'in', cat:'Прочий приход', sum:1000 }];
const L = CRM.cashLedger(objs, gexp), shares = [{ key:'owner', name:'Собственник', pct:60 }, { key:'p1', name:'Партнёр', pct:40 }];

test('ДДС за ноябрь: приход, расходы по статьям, прибыль, выплаты партнёрам, остатки', () => {
  const r = CRM.ddsReport(L, { from:'2026-11-01', to:'2026-11-30', step:'month', shares });
  assert.equal(r.periods.length, 1);
  const t = r.total;
  assert.equal(t.inc, 300000); assert.equal(t.out, 160000); assert.equal(t.profit, 140000);
  assert.deepEqual(t.groupsOut, { 'Материалы':80000, 'Зарплаты':60000, 'Общие: Реклама':20000 });
  assert.equal(t.draw, 80000); assert.equal(t.open, 1000); assert.equal(t.close, 1000 + 140000 - 80000);
  const [own, par] = r.split;
  assert.equal(own.part, 84000); assert.equal(own.paid, 50000); assert.equal(own.left, 34000);
  assert.equal(par.part, 56000); assert.equal(par.paid, 30000); assert.equal(par.left, 26000);
});
test('разбивка по неделям и половинам месяца', () => {
  const w = CRM.ddsReport(L, { from:'2026-11-01', to:'2026-12-31', step:'week', shares });
  assert.equal(w.periods[0].from, '2026-11-02'); assert.ok(w.periods.every(p => p.close === p.open + p.profit - p.draw));
  const h = CRM.ddsReport(L, { from:'2026-11-01', to:'2026-12-31', step:'half', shares });
  assert.deepEqual(h.periods.map(p => p.from + '…' + p.to), ['2026-11-01…2026-11-15', '2026-11-16…2026-11-30', '2026-12-01…2026-12-15']);
  assert.equal(h.periods[0].profit, 300000 - 80000 - 20000); assert.equal(h.periods[2].profit, 95000);
});
test('долг перед партнёром считается за всё время', () => {
  const r = CRM.ddsReport(L, { from:'2026-12-01', to:'2026-12-31', step:'month', shares });
  assert.equal(r.allProfit, 1000 + 300000 - 160000 + 95000);
  assert.equal(r.split[1].totalPart, Math.round(r.allProfit * 0.4)); assert.equal(r.split[1].owe, Math.round(r.allProfit * 0.4) - 30000);
});
test('доли не обязаны давать 100 — делятся пропорционально', () => {
  const r = CRM.ddsReport(L, { from:'2026-11-01', to:'2026-11-30', shares:[{ key:'owner', pct:3 }, { key:'p1', pct:2 }] });
  assert.equal(r.split[0].part, 84000);
});
test('полная прибыль: вычитаются начисленные зарплаты, а не только выплаченные; доли — от полной', () => {
  const earn = [{ d:'2026-11-20', sum:60000 }, { d:'2026-11-25', sum:25000 }, { d:'2026-12-04', sum:10000 }];
  const r = CRM.ddsReport(L, { from:'2026-11-01', to:'2026-11-30', step:'month', shares, earn });
  assert.equal(r.total.earn, 85000); assert.equal(r.total.profit, 140000); assert.equal(r.total.profitFull, 140000 + 60000 - 85000);
  assert.equal(r.base, 'full'); assert.equal(r.split[0].part, Math.round(115000 * 0.6));
  assert.equal(r.allFull, r.allProfit + 60000 - 95000);
  assert.equal(r.periods[0].profitFull, 115000);
  const c = CRM.ddsReport(L, { from:'2026-11-01', to:'2026-11-30', step:'month', shares, earn, base:'cash' });
  assert.equal(c.split[0].part, 84000);
});
