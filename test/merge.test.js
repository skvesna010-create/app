const test = require('node:test');
const assert = require('node:assert/strict');
const { merge3 } = require('../crm.js');
const obj = (lines, extra) => Object.assign({ id:'o1', num:1, status:'В работе', rooms:[{ id:'r1', name:'Ванная', lines }] }, extra || {});
const L = (id, price, q) => ({ id, name:'Работа ' + id, price, q });

test('два устройства правят разные строки одной сметы — сохраняются обе правки', () => {
  const base = obj([L('a', 100, 1), L('b', 200, 1)]);
  const mine = obj([L('a', 150, 1), L('b', 200, 1)]);
  const theirs = obj([L('a', 100, 1), L('b', 200, 5)]);
  assert.deepEqual(merge3(base, mine, theirs).rooms[0].lines, [L('a', 150, 1), L('b', 200, 5)]);
});
test('оба добавили по строке — обе на месте, порядок разумный', () => {
  const base = obj([L('a', 100, 1)]);
  const mine = obj([L('a', 100, 1), L('m', 1, 1)]);
  const theirs = obj([L('a', 100, 1), L('t', 2, 1)]);
  assert.deepEqual(merge3(base, mine, theirs).rooms[0].lines.map(x => x.id), ['a', 't', 'm']);
});
test('коллега удалил строку, я менял другую — строка остаётся удалённой', () => {
  const base = obj([L('a', 100, 1), L('b', 200, 1)]);
  const mine = obj([L('a', 120, 1), L('b', 200, 1)]);
  const theirs = obj([L('a', 100, 1)]);
  assert.deepEqual(merge3(base, mine, theirs).rooms[0].lines, [L('a', 120, 1)]);
});
test('коллега удалил строку, а я её изменил — моя правка не теряется', () => {
  const base = obj([L('a', 100, 1), L('b', 200, 1)]);
  const mine = obj([L('a', 100, 1), L('b', 250, 1)]);
  const theirs = obj([L('a', 100, 1)]);
  assert.deepEqual(merge3(base, mine, theirs).rooms[0].lines.map(x => x.id), ['a', 'b']);
});
test('одно и то же поле поменяли оба — остаётся моё; разные поля — оба', () => {
  const base = obj([L('a', 100, 1)], { status:'Утверждена', mm:10 });
  const mine = obj([L('a', 100, 1)], { status:'В работе', mm:10 });
  const theirs = obj([L('a', 100, 1)], { status:'Сдан', mm:15 });
  const r = merge3(base, mine, theirs); assert.equal(r.status, 'В работе'); assert.equal(r.mm, 15);
});
test('оплаты с двух устройств складываются', () => {
  const base = obj([], { pays:[{ id:'p1', sum:1000 }] });
  const mine = obj([], { pays:[{ id:'p1', sum:1000 }, { id:'p2', sum:500 }] });
  const theirs = obj([], { pays:[{ id:'p1', sum:1000 }, { id:'p3', sum:700 }] });
  assert.deepEqual(merge3(base, mine, theirs).pays.map(p => p.id).sort(), ['p1', 'p2', 'p3']);
});
test('общей версии нет — ничего не удаляется, новое с обеих сторон сохраняется', () => {
  const mine = obj([L('a', 150, 1), L('m', 1, 1)]);
  const theirs = obj([L('a', 100, 1), L('t', 2, 1)], { note:'от коллеги' });
  const r = merge3(undefined, mine, theirs);
  assert.deepEqual(r.rooms[0].lines.map(x => x.id).sort(), ['a', 'm', 't']);
  assert.equal(r.rooms[0].lines.find(x => x.id === 'a').price, 150); assert.equal(r.note, 'от коллеги');
});
test('ничего не менял я — берётся версия коллеги целиком', () => {
  const base = obj([L('a', 100, 1)]); const theirs = obj([L('a', 300, 2)], { x:1 });
  assert.deepEqual(merge3(base, JSON.parse(JSON.stringify(base)), theirs), theirs);
});
