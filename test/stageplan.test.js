const test = require('node:test');
const assert = require('node:assert/strict');
const CRM = require('../crm.js');
const W = (code, sec, sub, name, sum) => ({ code, sec, sub, name, sum });
test('работы раскладываются по порядку ремонта', () => {
  assert.equal(CRM.stagePhase('DEM-006', 'Демонтаж', 'Стены', 'Демонтаж плитки со стен'), 0);
  assert.equal(CRM.stagePhase('ELE-004', 'Электромонтаж', 'Штробы', 'Штробление бетона'), 1);
  assert.equal(CRM.stagePhase('ELE-023', 'Электромонтаж', 'Финиш', 'Установка рамки'), 4);
  assert.equal(CRM.stagePhase('PST-001', 'Штукатурка', 'Гипсовая', 'Штукатурка стен'), 2);
  assert.equal(CRM.stagePhase('FMT-021', 'Плитка', 'Керамогранит — пол', 'Укладка керамогранита'), 3);
  assert.equal(CRM.stagePhase('FLC-001', 'Напольные покрытия', 'Ламинат', 'Укладка ламината'), 4);
  assert.equal(CRM.stagePhase('PLU-010', 'Сантехнические работы', 'Сантехприборы', 'Установка унитаза'), 4);
  assert.equal(CRM.stagePhase('PLU-001', 'Сантехнические работы', 'Трубы', 'Разводка труб'), 1);
  assert.equal(CRM.stagePhase('CLN-001', 'Клининг', 'Сдача', 'Финишная уборка'), 5);
  assert.equal(CRM.stagePhase('', 'Мои работы', '', 'Покраска стен в 2 слоя'), 3);
});
test('этапы из сметы: свои позиции, суммы и проценты сходятся с итогом', () => {
  const items = [W('DEM-006', 'Демонтаж', 'Стены', 'Демонтаж плитки со стен', 10000), W('ELE-004', 'Электромонтаж', 'Штробы', 'Штробление', 20000), W('PST-001', 'Штукатурка', '', 'Штукатурка стен', 30000),
    W('FMT-021', 'Плитка', '', 'Укладка плитки', 25000), W('FMT-012', 'Плитка', '', 'Затирка швов', 5000), W('FLC-001', 'Полы', 'Ламинат', 'Укладка ламината', 10000)];
  const P = CRM.stagePlan(items, { total:108000, mats:20000 });
  assert.deepEqual(P.map(p => p.key), ['p0', 'mats', 'p1', 'p2', 'p3', 'p4']);
  assert.equal(P.reduce((a, p) => a + p.sum, 0), 108000);
  assert.equal(Math.round(P.reduce((a, p) => a + p.pct, 0) * 10) / 10, 100);
  assert.deepEqual(P[4].items.map(i => i.name), ['Укладка плитки', 'Затирка швов']);
  assert.equal(P[0].sum, 9000);   // скидка 10% поделена пропорционально
});
test('без демонтажа материалы идут первым платежом; пустая смета — пустой план', () => {
  const P = CRM.stagePlan([W('PNT-001', 'Малярные', '', 'Покраска', 50000)], { total:60000, mats:10000 });
  assert.deepEqual(P.map(p => p.key), ['mats', 'p3']);
  assert.deepEqual(CRM.stagePlan([], { total:0 }), []);
});
test('маленький этап объединяется с соседним', () => {
  const P = CRM.stagePlan([W('WPF-004', 'Гидроизоляция', '', 'Гидроизоляция пола', 1000), W('FMT-021', 'Плитка', '', 'Укладка плитки', 160000), W('FLC-001', 'Полы', 'Ламинат', 'Ламинат', 39000)], { total:200000 });
  assert.deepEqual(P.map(p => p.name), ['Черновая отделка, плиточные и малярные работы', 'Чистовая отделка и монтаж']);
  assert.equal(P[0].sum, 161000); assert.equal(P.reduce((a, p) => a + p.sum, 0), 200000);
});
