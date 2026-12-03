const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
global.window = {};
require(path.join(root, 'crm.js'));
const CRM = window.CRM;

function day(y, m, d) { return new Date(y, m - 1, d, 12, 0, 0); }

test('местная дата и месяц не зависят от UTC-сдвига', () => {
  assert.strictEqual(CRM.dateISO(day(2026, 12, 4)), '2026-12-04');
  assert.strictEqual(CRM.monthISO(day(2027, 1, 2)), '2027-01');
  const edge = new Date(2026, 11, 31, 23, 55);
  assert.strictEqual(CRM.dateISO(edge), '2026-12-31');
  assert.strictEqual(CRM.monthISO(edge), '2026-12');
  assert.strictEqual(CRM.dateISO('not-a-date'), '');
});

test('смена месяца и дней использует локальный календарь', () => {
  assert.strictEqual(CRM.dateISO(CRM.shiftMonth(day(2026, 12, 15), 1)), '2027-01-01');
  assert.strictEqual(CRM.dateISO(CRM.shiftMonth(day(2027, 1, 15), -1)), '2026-12-01');
  assert.strictEqual(CRM.addDays('2028-02-28', 1), '2028-02-29');
});

test('склад считает остатки, среднюю закупку и стоимость', () => {
  const rows = CRM.stockSummary([
    { mat: 'a', kind: 'in', qty: 10, price: 100 },
    { mat: 'a', kind: 'in', qty: 10, price: 200 },
    { mat: 'a', kind: 'out', qty: 4 },
    { mat: 'a', kind: 'out', qty: 2, price: 150 }
  ], [{ id: 'a', name: 'Материал', unit: 'шт', min: 10, price: 100 }]);
  assert.strictEqual(rows.length, 1);
  assert.strictEqual(rows[0].qty, 14);
  assert.strictEqual(rows[0].cost, 150);
  assert.strictEqual(rows[0].value, 2100);
  assert.strictEqual(rows[0].outValue, 900);
  assert.strictEqual(rows[0].low, false);
  assert.strictEqual(rows[0].negative, false);
});

test('нулевая цена приёмки не обнуляет известную себестоимость', () => {
  const [row] = CRM.stockSummary([
    { mat: 'a', kind: 'in', qty: 2, price: 250 },
    { mat: 'a', kind: 'in', qty: 3, price: 0, materialPrice: 250 }
  ], [{ id: 'a', name: 'Грунт', unit: 'кан', min: 7, price: 250 }]);
  assert.strictEqual(row.qty, 5);
  assert.strictEqual(row.cost, 250);
  assert.strictEqual(row.low, true);
});

test('удалённый материал и минус не исчезают из складского контроля', () => {
  const [row] = CRM.stockSummary([{ mat: 'gone', kind: 'out', qty: 3, price: 10 }], []);
  assert.strictEqual(row.qty, -3);
  assert.strictEqual(row.negative, true);
  assert.strictEqual(row.missing, true);
  assert.strictEqual(row.name, 'Удалённый материал');
});

test('единый денежный журнал объединяет объекты и общие операции без мутации', () => {
  const objects = [{ id: 'o1', num: 'ДМ-1', name: 'Объект', pays: [{ id: 'p1', date: '2026-12-03', kind: 'in', sum: 100 }] }];
  const general = [{ id: 'p2', date: '2026-12-04', kind: 'out', sum: 20, note: 'Аренда' }];
  const rows = CRM.cashLedger(objects, general);
  assert.deepStrictEqual(rows.map(p => p.id), ['p2', 'p1']);
  assert.strictEqual(rows[1].onum, 'ДМ-1');
  assert.strictEqual(rows[0].source, 'general');
  assert.strictEqual(objects[0].pays[0].oid, undefined);
});

test('каждое точечное исправление соответствует текущему app.js', () => {
  require(path.join(root, 'operations-pro.js'));
  const app = fs.readFileSync(path.join(root, 'app.js'), 'utf8');
  assert.strictEqual(window.DPRO_PATCHES.length, 1);
  assert.ok(app.includes(window.DPRO_PATCHES[0].find));
  assert.ok(window.DPRO_REPLACEMENTS.length >= 34);
  for (const rule of window.DPRO_REPLACEMENTS) {
    const count = app.split(rule.find).length - 1;
    assert.strictEqual(count, rule.count, rule.name);
  }
  const access = window.DPRO_REPLACEMENTS.find(rule => rule.name === 'рабочий переход к правам роли');
  assert.strictEqual(access.replace, '<a href="#access" data-ops-access>Изменить права роли</a>');
  assert.ok(!access.replace.includes('onclick'));
  assert.ok(window.DPRO_PATCHES[0].source.join('\n').includes("accessLink.onclick = function(e){ e.preventDefault(); go('access'); }"));
});

test('операционный слой подключён до защищённого запуска', () => {
  const html = fs.readFileSync(path.join(root, 'app.html'), 'utf8');
  const ops = html.indexOf('operations-pro.js');
  const intake = html.indexOf('intake.js');
  assert.ok(ops > 0 && intake > ops);
  assert.ok(html.includes('operations-pro.js?v=f7ops001'));
  assert.ok(html.includes('app.js?v=f7ops001'));
});

test('npm-команды запускают весь набор тестов и проверяют все JS-слои', () => {
  const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
  assert.strictEqual(pkg.scripts.test, 'node --test');
  for (const file of ['app.js', 'crm.js', 'objects-pro.js', 'estimate-pro.js', 'operations-pro.js', 'intake.js', 'sw.js', 'polish.js'])
    assert.ok(pkg.scripts.check.includes('node --check ' + file), file);
});
