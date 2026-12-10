const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.join(__dirname, '..');
const CRM = require(path.join(root, 'crm.js'));

function loadLayers(files) {
  global.window = { CRM };
  for (const file of files) {
    const full = path.join(root, file);
    delete require.cache[require.resolve(full)];
    require(full);
  }
  return global.window;
}

test('клиент при «только свои» доступен создателю или по видимой связи', () => {
  const own = { id: 'c1', createdBy: 'mgr' };
  const related = { id: 'c2' };
  const foreign = { id: 'c3' };
  assert.equal(CRM.seeClient('own', 'mgr', own, [], []), true);
  assert.equal(CRM.seeClient('own', 'mgr', related, [{ cid: 'c2' }], []), true);
  assert.equal(CRM.seeClient('own', 'mgr', related, [], [{ cid: 'c2' }]), true);
  assert.equal(CRM.seeClient('own', 'mgr', foreign, [{ cid: 'c2' }], [{ cid: 'c1' }]), false);
  assert.equal(CRM.seeClient('own', 'mgr', { id: 'legacy' }, [], []), false);
});

test('руководитель сохраняет полный доступ, отсутствие права запрещает карточку', () => {
  const c = { id: 'foreign' };
  assert.equal(CRM.seeClient('all', 'owner', c, [], []), true);
  assert.equal(CRM.seeClient(true, 'owner', c, [], []), true);
  assert.equal(CRM.seeClient(false, 'mgr', c, [], []), false);
  assert.equal(CRM.seeClient('none', 'mgr', c, [], []), false);
  assert.equal(CRM.seeClient('all', 'owner', null, [], []), false);
});

test('повреждённая и неполная копия без справочников отклоняется', () => {
  for (const value of [null, [], {}, { cat: {} }, { cat: { works: [], mats: {} } }, { cat: { works: {}, mats: [] } }])
    assert.equal(CRM.normalizeBackup(value).ok, false);
});

test('старая валидная копия дополняется новыми коллекциями без мутации источника', () => {
  const old = { v: 1, cat: { works: [{ id: 'w1' }], mats: [{ id: 'm1' }] }, clients: [{ id: 'c1' }], co: { name: 'Домилия' }, set: { markup: 10 } };
  const snapshot = JSON.stringify(old);
  const result = CRM.normalizeBackup(old);
  assert.equal(result.ok, true);
  assert.equal(JSON.stringify(old), snapshot);
  assert.notStrictEqual(result.data, old);
  assert.notStrictEqual(result.data.clients, old.clients);
  assert.equal(result.data.clients[0].id, 'c1');
  for (const key of ['deals', 'objs', 'crew', 'stock', 'gexp', 'log', 'tasks', 'depts', 'mreq', 'suppliers', 'orders', 'ents', 'feed', 'days', 'adj'])
    assert.deepStrictEqual(result.data[key], [], key);
  assert.deepStrictEqual(result.data.set, { markup: 10 });
});

test('повреждённые записи отфильтровываются, неверный тип коллекции отклоняется', () => {
  const input = { cat: { works: [{ id: 'w' }, null, 'bad'], mats: [{ id: 'm' }, 4] }, clients: [{ id: 'c' }, null], deals: [] };
  const result = CRM.normalizeBackup(input);
  assert.equal(result.ok, true);
  assert.equal(result.skipped, 4);
  assert.deepStrictEqual(result.data.cat.works, [{ id: 'w' }]);
  assert.deepStrictEqual(result.data.cat.mats, [{ id: 'm' }]);
  assert.deepStrictEqual(result.data.clients, [{ id: 'c' }]);
  assert.equal(CRM.normalizeBackup({ cat: { works: [], mats: [] }, clients: {} }).ok, false);
  assert.equal(CRM.normalizeBackup({ cat: { works: [], mats: [] }, co: [] }).ok, false);
  assert.equal(CRM.normalizeBackup({ cat: { works: [], mats: [] }, set: 'bad' }).ok, false);
});

test('суммы и календарные даты проверяются до записи операции', () => {
  for (const value of [1, '1', 0.01, '1250.50']) assert.equal(CRM.positiveAmount(value), true);
  for (const value of [0, '', null, -1, '-100', NaN, Infinity, 'Infinity', 'abc']) assert.equal(CRM.positiveAmount(value), false);
  assert.equal(CRM.isDateISO('2026-12-04'), true);
  assert.equal(CRM.isDateISO('2028-02-29'), true);
  assert.equal(CRM.isDateISO('2027-02-29'), false);
  assert.equal(CRM.isDateISO('2026-13-01'), false);
  assert.equal(CRM.isDateISO('04.12.2026'), false);
  assert.equal(CRM.isDateISO(''), false);
});

test('каждое readiness-исправление точно соответствует неизменному app.js', () => {
  const window = loadLayers(['readiness-pro.js']);
  const app = fs.readFileSync(path.join(root, 'app.js'), 'utf8');
  assert.equal(window.DPRO_REPLACEMENTS.length, 17);
  assert.equal(window.DPRO_PATCHES.length, 2);
  const receipt = window.DPRO_PATCHES[0];
  const sync = window.DPRO_PATCHES[1];
  assert.equal(app.split(sync.start).length - 1, 1);
  assert.equal(app.split(sync.end).length - 1, 1);
  assert.ok(sync.source.join('\n').includes('CRM.merge3'));
  assert.equal(app.split(receipt.start).length - 1, 1);
  assert.ok(receipt.source.join('\n').includes('var values = r.items.map'));
  assert.ok(receipt.source.join('\n').includes('+x.value < 0'));
  for (const rule of window.DPRO_REPLACEMENTS) {
    const count = app.split(rule.find).length - 1;
    assert.equal(count, rule.count, rule.name);
  }
  const names = window.DPRO_REPLACEMENTS.map(r => r.name);
  for (const expected of ['запрет прямых ссылок на чужие заявки и клиентов', 'проверенная и атомарная загрузка резервной копии', 'быстрая выдача не уводит склад в минус', 'отдельный маршрут карточки заказа поставщику', 'разные права для CRM-заказа и заказа поставщику'])
    assert.ok(names.includes(expected), expected);
});

test('собранный со всеми Pro-слоями JavaScript остаётся синтаксически валидным', () => {
  const window = loadLayers(['objects-pro.js', 'estimate-pro.js', 'operations-pro.js', 'readiness-pro.js']);
  let source = fs.readFileSync(path.join(root, 'app.js'), 'utf8');
  for (const patch of window.DPRO_PATCHES) {
    const start = source.indexOf(patch.start);
    const end = source.indexOf(patch.end, start + patch.start.length);
    assert.ok(start >= 0 && end > start, patch.start);
    source = source.slice(0, start) + patch.source.join('\n') + source.slice(end);
  }
  for (const rule of window.DPRO_REPLACEMENTS) {
    const count = source.split(rule.find).length - 1;
    assert.equal(count, rule.count, rule.name);
    source = source.split(rule.find).join(rule.replace);
  }
  assert.doesNotThrow(() => new vm.Script(source, { filename: 'readiness-patched-app.js' }));
  assert.ok(source.includes("if (v === 'deal')"));
  assert.ok(source.includes("if (v === 'client')"));
  assert.ok(source.includes('function flushSave()'));
  assert.ok(source.includes('CRM.normalizeBackup(JSON.parse(r.result))'));
  assert.ok(source.includes('CRM.positiveAmount(f.sum)'));
  assert.ok(source.includes('q - have > 0.0000001'));
  assert.ok(source.includes('var values = r.items.map'));
  assert.ok(source.includes("price:+x.price || 0"));
  assert.ok(source.includes('V.supplierOrder = function(w, id)'));
  assert.ok(source.includes("VPERM.supplierOrder = 'stock'; VPERM.order = 'crm';"));
  assert.ok(source.includes("go('supplierOrder', r.id)"));
});

test('readiness-слой подключён после операций и до защищённого запуска', () => {
  const html = fs.readFileSync(path.join(root, 'app.html'), 'utf8');
  const ops = html.indexOf('operations-pro.js?v=');
  const ready = html.indexOf('readiness-pro.js?v=');
  const intake = html.indexOf('intake.js?v=');
  assert.ok(ops > 0 && ready > ops && intake > ready);
  const loader = fs.readFileSync(path.join(root, 'intake.js'), 'utf8');
  assert.match(loader, /fetch\('app\.js\?v=[a-zA-Z0-9]+'/);
  const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
  assert.ok(pkg.scripts.check.includes('node --check readiness-pro.js'));
});

test('атомарный импорт записывает проверенные данные до смены живого состояния', () => {
  const window = loadLayers(['readiness-pro.js']);
  const rule = window.DPRO_REPLACEMENTS.find(r => r.name === 'проверенная и атомарная загрузка резервной копии');
  const write = rule.replace.indexOf('localStorage.setItem(KEY, JSON.stringify(checked.data))');
  const assign = rule.replace.indexOf('S = checked.data;');
  assert.ok(write > 0 && assign > write);
  assert.ok(rule.replace.includes("fi.value = '';"));
  assert.ok(rule.replace.includes('r.onerror'));
  assert.ok(!rule.replace.includes('S = d'));
});

test('отложенное сохранение сбрасывается при pagehide и скрытии страницы', () => {
  const window = loadLayers(['readiness-pro.js']);
  const rule = window.DPRO_REPLACEMENTS.find(r => r.name === 'синхронное сохранение последнего ввода');
  assert.ok(rule.replace.includes("window.addEventListener('pagehide', function(){ if (saveT) flushSave(); })"));
  assert.ok(rule.replace.includes("document.visibilityState === 'hidden' && saveT"), 'без несохранённых правок вкладка ничего не перезаписывает');
  assert.ok(rule.replace.includes("document.addEventListener('visibilitychange'"));
  assert.ok(rule.replace.includes('saveT = setTimeout(flushSave, 250)'));
});
