/* Автоматизация CRM: правила этапов, напоминания, защита форм. Данные вымышленные. */
const test = require('node:test');
const assert = require('node:assert');
const CRM = require('../crm.js');

/* ---------- planRules: срабатывание, отключение, дедупликация ---------- */
test('planRules: правило срабатывает один раз — открытая автозадача с тем же ключом блокирует дубль', () => {
  const rules = [{ act: 'task', text: 'Перезвонить', days: 1 }];
  const first = CRM.planRules(rules, { stage: 'Новая', open: {} });
  assert.strictEqual(first.length, 1);
  assert.strictEqual(first[0].act, 'task');
  assert.strictEqual(first[0].text, 'Перезвонить');
  // повторный вход на тот же этап: задача с таким ключом уже открыта
  const again = CRM.planRules(rules, { stage: 'Новая', open: { [first[0].key]: 1 } });
  assert.strictEqual(again.length, 0);
});

test('planRules: выключенное правило не срабатывает', () => {
  const rules = [{ act: 'task', text: 'Перезвонить', days: 1, off: true }];
  assert.strictEqual(CRM.planRules(rules, { stage: 'Новая', open: {} }).length, 0);
});

test('planRules: одинаковый текст на разных этапах — разные задачи', () => {
  const rules = [{ act: 'task', text: 'Связаться', days: 0 }];
  const a = CRM.planRules(rules, { stage: 'Новая', open: {} })[0];
  const b = CRM.planRules(rules, { stage: 'Думает', open: {} })[0];
  assert.notStrictEqual(a.key, b.key);
  // ключ этапа «Новая» не блокирует задачу этапа «Думает»
  const again = CRM.planRules(rules, { stage: 'Думает', open: { [a.key]: 1 } });
  assert.strictEqual(again.length, 1);
});

test('planRules: выполненная задача не блокирует новую (open содержит только открытые)', () => {
  const rules = [{ act: 'task', text: 'Перезвонить', days: 1 }];
  const first = CRM.planRules(rules, { stage: 'Новая', open: {} })[0];
  // задача выполнена — её ключа нет в open, правило снова срабатывает осмысленно
  const again = CRM.planRules(rules, { stage: 'Новая', open: {} });
  assert.strictEqual(again.length, 1);
  assert.strictEqual(again[0].key, first.key);
});

test('planRules: не-task действия не дедуплицируются по open, resp/msg/tag/notify проходят', () => {
  const rules = [
    { act: 'resp', who: 'u1' },
    { act: 'tag', text: 'VIP' },
    { act: 'notify', who: 'u2', text: 'Смотри' },
    { act: 'msg', text: 'Здравствуйте' }
  ];
  const out = CRM.planRules(rules, { stage: 'Замер', open: { 'Замер|resp||0|u1': 1 } });
  assert.deepStrictEqual(out.map(x => x.act), ['resp', 'tag', 'notify', 'msg']);
});

test('planRules: пустые и битые правила безопасны', () => {
  assert.strictEqual(CRM.planRules(null, {}).length, 0);
  assert.strictEqual(CRM.planRules([null, {}], { stage: 'X' }).length, 1); // {} → act undefined, но не падает
});

/* ---------- reminders: напоминания колокольчика ---------- */
const O = { today: '2025-06-10', me: 'me', boss: false, fdate: x => x };

test('reminders: просроченное дело моё — красное, чужое — скрыто без прав boss', () => {
  const T = [
    { due: '2025-06-09', done: false, who: 'me', title: 'Моё просроченное', did: 'd1' },
    { due: '2025-06-09', done: false, who: 'other', title: 'Чужое', did: 'd2' }
  ];
  const out = CRM.reminders(T, [], O);
  assert.strictEqual(out.length, 1);
  assert.strictEqual(out[0].sev, 'r');
  assert.strictEqual(out[0].view, 'deal');
  assert.strictEqual(out[0].arg, 'd1');
});

test('reminders: руководитель видит чужие просрочки', () => {
  const T = [{ due: '2025-06-09', done: false, who: 'other', title: 'Чужое', did: 'd2' }];
  const out = CRM.reminders(T, [], { ...O, boss: true });
  assert.strictEqual(out.length, 1);
});

test('reminders: выполненные и будущие дела не напоминают', () => {
  const T = [
    { due: '2025-06-09', done: true, who: 'me', title: 'Сделано' },
    { due: '2025-06-15', done: false, who: 'me', title: 'Будущее' },
    { due: '', done: false, who: 'me', title: 'Без даты' }
  ];
  assert.strictEqual(CRM.reminders(T, [], O).length, 0);
});

test('reminders: дело на сегодня — жёлтое, без привязки ведёт в календарь', () => {
  const T = [{ due: '2025-06-10', done: false, who: 'me', title: 'Сегодняшнее', did: '' }];
  const out = CRM.reminders(T, [], O);
  assert.strictEqual(out.length, 1);
  assert.strictEqual(out[0].sev, 'y');
  assert.strictEqual(out[0].view, 'cal');
});

test('reminders: следующий шаг заявки — сегодня и просроченный', () => {
  const D = [
    { id: 'd1', next: '2025-06-10', todo: 'Перезвонить', mgr: 'me', name: 'Клиент А' },
    { id: 'd2', next: '2025-06-08', todo: 'Отправить смету', mgr: 'me', name: 'Клиент Б' },
    { id: 'd3', next: '2025-06-20', todo: 'Позже', mgr: 'me', name: 'Клиент В' },
    { id: 'd4', next: '2025-06-09', todo: 'Чужой шаг', mgr: 'other', name: 'Клиент Г' }
  ];
  const out = CRM.reminders([], D, O);
  assert.strictEqual(out.length, 2);
  assert.ok(out.every(x => x.view === 'deal'));
  assert.ok(out.some(x => x.sev === 'r' && x.arg === 'd2'));
  assert.ok(out.some(x => x.sev === 'y' && x.arg === 'd1'));
});

/* ---------- fieldsChanged: защита формы от случайного закрытия ---------- */
test('fieldsChanged: без изменений — false (окно закроется молча)', () => {
  const snap = [['text', 'Иван'], ['textarea', 'заметка'], ['select-one', 'a'], ['checkbox', false], ['radio', true]];
  assert.strictEqual(CRM.fieldsChanged(snap, snap.map(x => x.slice())), false);
});

test('fieldsChanged: изменение текста, select, checkbox и radio — true', () => {
  const base = [['text', ''], ['select-one', 'a'], ['checkbox', false], ['radio', false]];
  assert.strictEqual(CRM.fieldsChanged(base, [['text', 'x'], ['select-one', 'a'], ['checkbox', false], ['radio', false]]), true);
  assert.strictEqual(CRM.fieldsChanged(base, [['text', ''], ['select-one', 'b'], ['checkbox', false], ['radio', false]]), true);
  assert.strictEqual(CRM.fieldsChanged(base, [['text', ''], ['select-one', 'a'], ['checkbox', true], ['radio', false]]), true);
  assert.strictEqual(CRM.fieldsChanged(base, [['text', ''], ['select-one', 'a'], ['checkbox', false], ['radio', true]]), true);
});

test('fieldsChanged: вернул значение как было — снова false', () => {
  const snap = [['text', 'привет']];
  const edited = [['text', 'привет!']];
  const reverted = [['text', 'привет']];
  assert.strictEqual(CRM.fieldsChanged(snap, edited), true);
  assert.strictEqual(CRM.fieldsChanged(snap, reverted), false);
});

test('fieldsChanged: новое пустое поле — не изменение, новое заполненное — изменение', () => {
  const snap = [['text', 'a']];
  assert.strictEqual(CRM.fieldsChanged(snap, [['text', 'a'], ['text', '']]), false);
  assert.strictEqual(CRM.fieldsChanged(snap, [['text', 'a'], ['checkbox', false]]), false);
  assert.strictEqual(CRM.fieldsChanged(snap, [['text', 'a'], ['text', 'x']]), true);
  assert.strictEqual(CRM.fieldsChanged(snap, [['text', 'a'], ['checkbox', true]]), true);
});

test('fieldsChanged: удалённое поле — изменение', () => {
  assert.strictEqual(CRM.fieldsChanged([['text', 'a'], ['text', 'b']], [['text', 'a']]), true);
});
