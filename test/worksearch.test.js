const test = require('node:test');
const assert = require('node:assert/strict');
const CRM = require('../crm.js');
const W = [
  { id:'a', name:'Монтаж ламината на стену лоджии', sec:'Лоджия' },
  { id:'b', name:'Укладка ламината', sec:'Полы' },
  { id:'c', name:'Укладка ламината с подложкой', sec:'Полы' },
  { id:'d', name:'Шпаклевание стен, 1 слой', sec:'Стены' },
  { id:'e', name:'Окраска стен, 1 слой', sec:'Стены' },
  { id:'f', name:'Установка розетки', sec:'Электрика' },
  { id:'g', name:'Демонтаж розеток', sec:'Демонтаж' }
];
const names = r => r.map(w => w.id);

test('окончания не мешают: «ламинат» находит укладку ламината выше лоджии', () => {
  assert.equal(CRM.rankWorks('ламинат', W)[0].id, 'b');
  assert.ok(names(CRM.rankWorks('ламинат', W)).includes('a'));
});
test('порядок слов не важен, все слова обязательны', () => {
  assert.deepEqual(names(CRM.rankWorks('стен шпаклевка', W)), ['d']);
  assert.deepEqual(names(CRM.rankWorks('розетки установка', W)), ['f']);
});
test('частые у компании работы поднимаются выше', () => {
  assert.equal(CRM.rankWorks('ламинат', W, { c:10 })[0].id, 'c');
});
test('точное название — первым, пустой запрос — пусто, ё = е', () => {
  assert.equal(CRM.rankWorks('окраска стен, 1 слой', W)[0].id, 'e');
  assert.deepEqual(CRM.rankWorks('  ', W), []);
  assert.equal(CRM.rankWorks('демонтаж розёток', W)[0].id, 'g');
});
test('слово из раздела тоже ищет: «электрика розетка»', () => {
  assert.equal(CRM.rankWorks('электрика розетка', W)[0].id, 'f');
});

test('работы для другого помещения уходят ниже: лоджия — только в лоджии', () => {
  const L = [{ id:'l', name:'Укладка ламината на лоджии' }, { id:'p', name:'Укладка ламината по прямой' }];
  assert.equal(CRM.rankWorks('ламинат', L, {}, 8, 'Комната')[0].id, 'p');
  assert.equal(CRM.rankWorks('ламинат', L, {}, 8, 'Лоджия')[0].id, 'l');
  assert.equal(CRM.rankWorks('ламинат лоджия', L, {}, 8, 'Комната')[0].id, 'l');
});
