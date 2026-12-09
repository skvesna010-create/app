const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const CRM = require(path.join(root, 'crm.js'));
global.window = { CRM };

function day(y, m, d) { return new Date(y, m - 1, d, 12, 0, 0); }

test('местная дата и месяц не зависят от UTC-сдвига', () => {
  assert.strictEqual(CRM.dateISO(day(2026, 12, 4)), '2026-12-04');
  assert.strictEqual(CRM.monthISO(day(2027, 1, 2)), '2027-01');
  const edge = new Date(2026, 11, 31, 23, 55);
  assert.strictEqual(CRM.dateISO(edge), '2026-12-31');
  assert.strictEqual(CRM.monthISO(edge), '2026-12');
  assert.strictEqual(CRM.dateISO('2026-12-04'), '2026-12-04');
  assert.strictEqual(CRM.dateISO('not-a-date'), '');
});

test('смена месяца и дней использует локальный календарь', () => {
  assert.strictEqual(CRM.shiftMonth(day(2026, 12, 15), 1), '2027-01');
  assert.strictEqual(CRM.shiftMonth(day(2027, 1, 15), -1), '2026-12');
  assert.strictEqual(CRM.addDays('2028-02-28', 1), '2028-02-29');
  assert.strictEqual(CRM.addDays(day(2026, 12, 31), 1), '2027-01-01');
});

test('склад считает остатки, среднюю закупку и стоимость', () => {
  const summary = CRM.stockSummary([
    { mid: 'a', d: '2026-12-01', kind: 'in', qty: 10, price: 100 },
    { mid: 'a', d: '2026-12-02', kind: 'in', qty: 10, price: 200 },
    { mid: 'a', d: '2026-12-03', kind: 'out', qty: 4 },
    { mid: 'a', d: '2026-12-04', kind: 'out', qty: 2, price: 150 }
  ], [{ id: 'a', name: 'Материал', unit: 'шт', min: 10, price: 100 }]);
  assert.strictEqual(summary.items.length, 1);
  assert.strictEqual(summary.items[0].balance, 14);
  assert.strictEqual(summary.items[0].cost, 150);
  assert.strictEqual(summary.items[0].value, 2100);
  assert.strictEqual(summary.items[0].low, false);
  assert.strictEqual(summary.items[0].negative, false);
  assert.strictEqual(summary.inStock, 1);
  assert.deepStrictEqual(CRM.stockBalance([
    { mid: 'a', kind: 'in', qty: 10 }, { mid: 'a', kind: 'out', qty: 4 }
  ]), { a: 6 });
});

test('нулевая цена приёмки не обнуляет известную себестоимость', () => {
  const summary = CRM.stockSummary([
    { mid: 'a', d: '2026-12-01', kind: 'in', qty: 2, price: 250 },
    { mid: 'a', d: '2026-12-02', kind: 'in', qty: 3, price: 0 }
  ], [{ id: 'a', name: 'Грунт', unit: 'кан', min: 7, price: 250 }]);
  const row = summary.items[0];
  assert.strictEqual(row.balance, 5);
  assert.strictEqual(row.cost, 250);
  assert.strictEqual(row.value, 1250);
  assert.strictEqual(row.low, true);
});

test('удалённый материал и минус не исчезают из складского контроля', () => {
  const summary = CRM.stockSummary([{ mid: 'gone', d: '2026-12-04', kind: 'out', qty: 3, price: 10 }], []);
  const row = summary.items[0];
  assert.strictEqual(row.balance, -3);
  assert.strictEqual(row.negative, true);
  assert.strictEqual(row.material.missing, true);
  assert.strictEqual(row.material.name, 'Материал недоступен');
  assert.strictEqual(summary.negative, 1);
});

test('единый денежный журнал объединяет объекты и общие операции без мутации', () => {
  const objects = [{ id: 'o1', num: 'ДМ-1', name: 'Объект', pays: [{ id: 'p1', d: '2026-12-03', kind: 'in', sum: 100 }] }];
  const general = [{ id: 'p2', d: '2026-12-04', kind: 'out', sum: 20, note: 'Аренда' }];
  const rows = CRM.cashLedger(objects, general);
  assert.deepStrictEqual(rows.map(p => p.id), ['p2', 'p1']);
  assert.strictEqual(rows[1].onum, 'ДМ-1');
  assert.strictEqual(rows[0].source, 'general');
  assert.strictEqual(rows[0].oname, 'Общие операции компании');
  assert.strictEqual(objects[0].pays[0].oid, undefined);
  assert.strictEqual(general[0].oid, undefined);
});

test('каждое точечное исправление соответствует текущему app.js', () => {
  require(path.join(root, 'operations-pro.js'));
  const app = fs.readFileSync(path.join(root, 'app.js'), 'utf8');
  assert.strictEqual(window.DPRO_PATCHES.length, 1);
  const patch = window.DPRO_PATCHES[0];
  assert.strictEqual(app.split(patch.start).length - 1, 1);
  const start = app.indexOf(patch.start);
  const end = app.indexOf(patch.end, start + patch.start.length);
  assert.ok(start >= 0 && end > start);
  assert.ok(patch.source.join('\n').includes('V.stock = function(w)'));
  assert.strictEqual(window.DPRO_REPLACEMENTS.length, 4);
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
  assert.match(html, /operations-pro\.js\?v=[a-z0-9]+/);
  assert.match(html, /intake\.js\?v=[a-z0-9]+/);
  assert.match(fs.readFileSync(path.join(root, 'intake.js'), 'utf8'), /app\.js\?v=[a-z0-9]+/);
});

test('собранный после операционных патчей JavaScript остаётся синтаксически валидным', () => {
  const vm = require('node:vm');
  require(path.join(root, 'operations-pro.js'));
  let source = fs.readFileSync(path.join(root, 'app.js'), 'utf8');
  for (const patch of window.DPRO_PATCHES) {
    const start = source.indexOf(patch.start);
    const end = source.indexOf(patch.end, start + patch.start.length);
    assert.ok(start >= 0 && end > start);
    source = source.slice(0, start) + patch.source.join('\n') + source.slice(end);
  }
  for (const rule of window.DPRO_REPLACEMENTS) source = source.split(rule.find).join(rule.replace);
  assert.doesNotThrow(() => new vm.Script(source, { filename: 'patched-app.js' }));
  assert.ok(source.includes('function opsMoneyLedger(w)'));
  assert.ok(source.includes("go('access')"));
});

test('операционные фильтры и сводки имеют мобильную раскладку и видимый фокус', () => {
  const css = fs.readFileSync(path.join(root, 'polish.css'), 'utf8');
  for (const selector of ['.ops-filter', '.ops-stock-available', '.ops-stock-kpis', '.ops-ledger', '.ops-ledger-summary'])
    assert.ok(css.includes(selector), selector);
  assert.ok(css.includes(':focus-visible'));
  assert.ok(css.includes('@media (max-width:760px)'));
  assert.ok(css.includes('grid-template-columns:repeat(2,minmax(0,1fr))'));
});

test('npm-команды запускают весь набор тестов и проверяют все JS-слои', () => {
  const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
  assert.strictEqual(pkg.scripts.test, 'node --test');
  for (const file of ['app.js', 'crm.js', 'objects-pro.js', 'estimate-pro.js', 'operations-pro.js', 'readiness-pro.js', 'intake.js', 'sw.js', 'polish.js'])
    assert.ok(pkg.scripts.check.includes('node --check ' + file), file);
});
