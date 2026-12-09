const test = require('node:test');
const assert = require('node:assert/strict');
const CRM = require('../crm.js');

test('подбор по нормам: количество от объёма работы, без уже добавленных и пустых норм', () => {
  const norms = [['glue', 0.24], ['primer', 0.1], ['bad', 0], ['', 1]];
  assert.deepEqual(CRM.materialSuggestions(10, norms, []), [{ mid:'glue', k:0.24, q:2.4 }, { mid:'primer', k:0.1, q:1 }]);
  assert.deepEqual(CRM.materialSuggestions(10, norms, ['glue']), [{ mid:'primer', k:0.1, q:1 }]);
  assert.deepEqual(CRM.materialSuggestions(0, norms, []), []);
});

test('количество по норме округляется вверх до сотых без ошибок плавающей точки', () => {
  assert.equal(CRM.materialSuggestions(3.74, [['m', 0.1]])[0].q, 0.38);
  assert.equal(CRM.materialSuggestions(10, [['m', 0.3]])[0].q, 3);
  assert.equal(CRM.roundUp2(0.1 + 0.2), 0.3);
});

test('строка материала: по норме следует за объёмом работы, вручную — нет', () => {
  const lq = { l1:20, l2:0 };
  assert.equal(CRM.materialQty({ mid:'g', lid:'l1', k:0.25 }, lq), 5);
  assert.equal(CRM.materialQty({ mid:'g', lid:'l1', q:7 }, lq), 7);
  assert.equal(CRM.materialQty({ mid:'g', q:3 }, lq), 3);
  assert.equal(CRM.materialQty({ mid:'g', lid:'l2', k:0.25 }, lq), 0);
});

test('материал удалённой работы не попадает в смету', () => {
  assert.equal(CRM.materialQty({ mid:'g', lid:'gone', k:1 }, { l1:5 }), 0);
  assert.equal(CRM.materialQty({ mid:'g', lid:'gone', q:4 }, { l1:5 }), 0);
});

test('итог складывает один материал из разных работ и округляет только в конце', () => {
  const lq = { a:3.74, b:21.06 };
  assert.deepEqual(CRM.materialTotals([
    { mid:'glue', lid:'a', k:0.24 }, { mid:'glue', lid:'b', k:0.24 }, { mid:'paint', q:'2' }, { mid:'x', q:0 }, { mid:'', q:3 }, null
  ], lq), { glue:5.96, paint:2 });
});

test('полная сборка со всеми слоями: правила материалов находят ровно свои места', () => {
  const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
  const root = path.join(__dirname, '..');
  const html = fs.readFileSync(path.join(root, 'app.html'), 'utf8');
  const mods = [...html.matchAll(/<script src="([a-z-]+\.js)\?/g)].map(m => m[1]).filter(f => !['crm.js', 'intake.js', 'polish.js'].includes(f));
  assert.ok(mods.indexOf('materials-pro.js') > mods.indexOf('estimate-pro.js'));
  assert.ok(html.indexOf('materials-pro.js') < html.indexOf('intake.js'));
  const ctx = { window:{ CRM }, console }; vm.createContext(ctx);
  for (const f of mods) vm.runInContext(fs.readFileSync(path.join(root, f), 'utf8'), ctx);
  let source = fs.readFileSync(path.join(root, 'app.js'), 'utf8');
  for (const p of ctx.window.DPRO_PATCHES) {
    const st = source.indexOf(p.start), en = source.indexOf(p.end, st + p.start.length);
    assert.ok(st >= 0 && en > st, p.start);
    source = source.slice(0, st) + p.source.join('\n') + source.slice(en);
  }
  for (const r of ctx.window.DPRO_REPLACEMENTS) {
    const c = source.split(r.find).length - 1;
    assert.ok(c > 0 && (r.count == null || c === r.count), (r.name || '?') + ': ' + c);
    source = source.split(r.find).join(r.replace);
  }
  assert.doesNotThrow(() => new vm.Script(source, { filename:'built-app.js' }));
  assert.ok(!source.includes('(w.mats || []).forEach(function(mr){ var mt = byId(S.cat.mats, mr[0]); if (!mt) return; var x = C.matList'), 'работы не должны добавлять материалы сами');
  assert.ok(source.includes('function matMigrate(o)') && source.includes('matCollect(o, C)'));
});
