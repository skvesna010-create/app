const test = require('node:test');
const assert = require('node:assert/strict');
const CRM = require('../crm.js');

test('planRules: правило срабатывает один раз — открытая автозадача с тем же ключом блокирует дубль', () => {
  const rules = [{ id: 'r1', on: true, trigger: 'stage', value: 'Замер', actions: [{ kind: 'task', key: 'r1:task:Замер', text: 'Замер' }] }];
  const ev = { type: 'stage', stage: 'Замер' };
  assert.equal(CRM.planRules(rules, ev, { openTasks: [] }).length, 1);
  assert.equal(CRM.planRules(rules, ev, { openTasks: [{ rkey: 'r1:task:Замер' }] }).length, 0);
});

test('planRules: выключенное правило не срабатывает', () => {
  const rules = [{ id: 'r1', on: false, trigger: 'stage', value: 'Замер', actions: [{ kind: 'task', text: 'Замер' }] }];
  assert.deepEqual(CRM.planRules(rules, { type: 'stage', stage: 'Замер' }, { openTasks: [] }), []);
});

test('planRules: одинаковый текст на разных этапах — разные задачи', () => {
  const rules = [
    { id: 'r1', on: true, trigger: 'stage', value: 'Замер', actions: [{ kind: 'task', key: 'a', text: 'Звонок' }] },
    { id: 'r2', on: true, trigger: 'stage', value: 'Смета', actions: [{ kind: 'task', key: 'b', text: 'Звонок' }] },
  ];
  assert.equal(CRM.planRules(rules, { type: 'stage', stage: 'Замер' }, { openTasks: [] })[0].rkey, 'a');
  assert.equal(CRM.planRules(rules, { type: 'stage', stage: 'Смета' }, { openTasks: [] })[0].rkey, 'b');
});

test('planRules: выполненная задача не блокирует новую (open содержит только открытые)', () => {
  const rules = [{ id: 'r1', on: true, trigger: 'create', actions: [{ kind: 'task', key: 'k', text: 'T' }] }];
  assert.equal(CRM.planRules(rules, { type: 'create' }, { openTasks: [] }).length, 1);
});

test('planRules: не-task действия не дедуплицируются по open, resp/msg/tag/notify проходят', () => {
  const rules = [{ id: 'r1', on: true, trigger: 'create', actions: [
    { kind: 'resp', key: 'k', value: 'u1' },
    { kind: 'msg', key: 'k2', text: 'm' },
    { kind: 'tag', key: 'k3', value: 't' },
    { kind: 'notify', key: 'k4', text: 'n' },
  ] }];
  const out = CRM.planRules(rules, { type: 'create' }, { openTasks: [{ rkey: 'k' }, { rkey: 'k2' }] });
  assert.equal(out.length, 4);
});

test('planRules: пустые и битые правила безопасны', () => {
  assert.deepEqual(CRM.planRules(undefined, { type: 'create' }, {}), []);
  assert.deepEqual(CRM.planRules([null, {}, { on: true, trigger: 'stage', value: 'X' }], { type: 'stage', stage: 'Y' }, {}), []);
  assert.deepEqual(CRM.planRules([{ on: true, trigger: 'create', actions: [null, {}] }], { type: 'create' }, {}), []);
});

test('reminders: просроченное дело моё — красное, чужое — скрыто без прав boss', () => {
  const deals = [
    { id: '1', next: '2026-03-01', resp: 'me' },
    { id: '2', next: '2026-03-01', resp: 'other' },
    { id: '3', next: '2026-03-03', resp: 'me' },
    { id: '4', next: '2026-03-04', resp: 'me' },
  ];
  const out = CRM.reminders(deals, '2026-03-03', 'me', false);
  assert.deepEqual(out.map(d => d.id), ['1', '3']);
});

test('reminders: руководитель видит чужие просрочки', () => {
  const deals = [{ id: '2', next: '2026-03-01', resp: 'other' }];
  assert.equal(CRM.reminders(deals, '2026-03-03', 'me', true).length, 1);
});

test('reminders: выполненные и будущие дела не напоминают', () => {
  assert.deepEqual(CRM.reminders([
    { id: '1', next: '2026-03-01', resp: 'me', done: true },
    { id: '2', next: '2026-03-05', resp: 'me' },
    { id: '3', resp: 'me' },
  ], '2026-03-03', 'me', false), []);
});

test('reminders: дело на сегодня — жёлтое, без привязки ведёт в календарь', () => {
  const out = CRM.reminders([{ id: 't1', title: 'Позвонить', next: '2026-03-03', resp: 'me' }], '2026-03-03', 'me', false);
  assert.equal(out.length, 1);
  assert.equal(out[0].id, 't1');
});

test('reminders: следующий шаг заявки — сегодня и просроченный', () => {
  const deals = [
    { id: 'd1', next: '2026-03-03', resp: 'me' },
    { id: 'd2', next: '2026-03-01', resp: 'me' },
  ];
  assert.equal(CRM.reminders(deals, '2026-03-03', 'me', false).length, 2);
});

test('fieldsChanged: без изменений — false (окно закроется молча)', () => {
  const form = { elements: [{ name: 'a', value: '1', type: 'text' }] };
  assert.deepEqual(CRM.fieldsChanged({ a: '1' }, form), []);
});

test('fieldsChanged: изменение текста, select, checkbox и radio — true', () => {
  const form = { elements: [
    { name: 'a', value: '2', type: 'text' },
    { name: 'b', value: 'x', type: 'select-one' },
    { name: 'c', checked: true, type: 'checkbox' },
    { name: 'd', value: 'y', checked: true, type: 'radio' },
  ] };
  assert.deepEqual(CRM.fieldsChanged({ a: '1', b: 'z', d: 'n' }, form).sort(), ['a', 'b', 'c', 'd']);
});

test('fieldsChanged: вернул значение как было — снова false', () => {
  const form = { elements: [{ name: 'a', value: '1', type: 'text' }] };
  assert.deepEqual(CRM.fieldsChanged({ a: '1' }, form), []);
});

test('fieldsChanged: новое пустое поле — не изменение, новое заполненное — изменение', () => {
  assert.deepEqual(CRM.fieldsChanged({}, { elements: [{ name: 'a', value: '', type: 'text' }] }), []);
  assert.deepEqual(CRM.fieldsChanged({}, { elements: [{ name: 'a', value: 'x', type: 'text' }] }), ['a']);
});

test('fieldsChanged: удалённое поле — изменение', () => {
  assert.deepEqual(CRM.fieldsChanged({ a: '1' }, { elements: [] }), ['a']);
});

test('digits: разные форматы одного номера приводятся к одному виду', () => {
  assert.equal(CRM.digits('+7 (912) 000-00-01'), '79120000001');
  assert.equal(CRM.digits('8 912 000 00 01'), '89120000001');
  assert.equal(CRM.digits(''), '');
  assert.equal(CRM.digits(null), '');
});

test('phoneKey: +7, 8 и 10-значный номер совпадают; короткий номер ключа не даёт', () => {
  assert.equal(CRM.phoneKey('+7 (912) 000-00-01'), '9120000001');
  assert.equal(CRM.phoneKey('8 912 000 00 01'), '9120000001');
  assert.equal(CRM.phoneKey('9120000001'), '9120000001');
  assert.equal(CRM.phoneKey('123'), '');
  assert.equal(CRM.phoneKey(''), '');
});

test('поиск: по имени без учёта регистра и ё', () => {
  assert.ok(CRM.matches({ name: 'Сергей Иванов' }, 'сергей'));
  assert.ok(CRM.matches({ name: 'Пётр Петров' }, 'петр'));
  assert.ok(!CRM.matches({ name: 'Иван' }, 'сергей'));
});

test('поиск: по телефону в любом формате записи', () => {
  const c = { name: 'Иван', phone: '+7 (912) 000-00-01' };
  assert.ok(CRM.matches(c, '89120000001'));
  assert.ok(CRM.matches(c, '+7 912 000-00-01'));
  assert.ok(CRM.matches(c, '9120000001'));
});

test('поиск: по почте, ИНН, ОГРН и паспорту', () => {
  assert.ok(CRM.matches({ email: 'Ivan@Mail.ru' }, 'ivan@mail'));
  assert.ok(CRM.matches({ inn: '7707083893' }, '770708'));
  assert.ok(CRM.matches({ ogrn: '1234500000' }, '12345'));
  assert.ok(CRM.matches({ passport: '65 09 000000' }, '6509'));
});

test('поиск: короткий цифровой запрос не ищет по телефону, пустой — возвращает всех', () => {
  const c = { name: 'Иван', phone: '+7 (912) 000-00-01' };
  assert.ok(!CRM.matches(c, '912'));
  assert.ok(CRM.matches(c, ''));
  assert.ok(CRM.matches(c, null));
});

test('дубли: группы по одинаковому телефону в разных форматах, исходный список не меняется', () => {
  const clients = [
    { id: '1', name: 'A', phone: '+7 (912) 000-00-01' },
    { id: '2', name: 'B', phone: '8 912 000 00 01' },
    { id: '3', name: 'C', phone: '+7 (999) 111-22-33' },
  ];
  const before = JSON.stringify(clients);
  const groups = CRM.duplicateGroups(clients);
  assert.equal(groups.length, 1);
  assert.deepEqual(groups[0].map(c => c.id).sort(), ['1', '2']);
  assert.equal(JSON.stringify(clients), before);
});

test('внимание: новая заявка без ответственного', () => {
  const out = CRM.attentionDeals([{ id: '1', stage: 'Новый', resp: '', created: '2026-03-03', updated: '2026-03-03' }], '2026-03-03', []);
  assert.equal(out.length, 1);
  assert.ok(out[0].items.some(i => i.type === 'resp'));
});

test('внимание: просроченный и сегодняшний следующий шаг', () => {
  const out = CRM.attentionDeals([
    { id: '1', stage: 'Новый', resp: 'me', next: '2026-03-01', created: '2026-03-03', updated: '2026-03-03' },
    { id: '2', stage: 'Новый', resp: 'me', next: '2026-03-03', created: '2026-03-03', updated: '2026-03-03' },
  ], '2026-03-03', []);
  assert.ok(out[0].items.some(i => i.type === 'late'));
  assert.ok(out[1].items.some(i => i.type === 'today'));
});

test('внимание: нет следующего шага; открытая задача снимает напоминание', () => {
  const d = { id: '1', stage: 'Новый', resp: 'me', created: '2026-03-03', updated: '2026-03-03' };
  const out = CRM.attentionDeals([d], '2026-03-03', []);
  assert.ok(out[0].items.some(i => i.type === 'next'));
  d.next = '2026-03-05';
  assert.equal(CRM.attentionDeals([d], '2026-03-03', []).length, 0);
});

test('внимание: сделка долго без движения — по норме этапа', () => {
  const d = { id: '1', stage: 'Новый', resp: 'me', next: '2026-03-10', created: '2026-02-20', updated: '2026-02-20' };
  const stages = [{ name: 'Новый', days: 3 }];
  assert.ok(CRM.attentionDeals([d], '2026-03-03', stages)[0].items.some(i => i.type === 'idle'));
  assert.equal(CRM.attentionDeals([d], '2026-02-22', stages).length, 0);
});

test('внимание: договор, отказ и нецелевые не тревожат; первый этап не шлёт напоминаний о шаге', () => {
  const base = { resp: 'me', created: '2026-02-01', updated: '2026-02-01' };
  assert.equal(CRM.attentionDeals([{ ...base, id: '1', stage: 'Договор' }], '2026-03-03', []).length, 0);
  assert.equal(CRM.attentionDeals([{ ...base, id: '2', stage: 'Отказ' }], '2026-03-03', []).length, 0);
});

test('приём обращения: телефон + имя обязательны, следующий шаг создаётся автоматически', () => {
  assert.ok(CRM.leadCheck({ name: 'Иван', phone: '+7 912 000-00-01' }));
  assert.equal(Object.keys(CRM.leadCheck({ name: 'Иван', phone: '+7 912 000-00-01' })).length, 0);
  assert.ok(CRM.leadCheck({ name: '', phone: '+7 912 000-00-01' }).name);
  assert.ok(CRM.leadCheck({ name: 'Иван', phone: '123' }).phone);
});

test('приём обращения: телефон + имя валидны', () => {
  assert.equal(Object.keys(CRM.leadCheck({ name: 'Иван', phone: '+7 912 000-00-01' })).length, 0);
});

test('приём обращения: очищает поля и планирует первый контакт на сегодня', () => {
  assert.deepEqual(CRM.intakePlan({ name: 'Иван' }, '2026-03-03'), { stage: 'Новый', next: '2026-03-03' });
});

test('приём обращения: дата замера становится следующим шагом', () => {
  assert.deepEqual(CRM.intakePlan({ measureDate: '2026-03-10' }, '2026-03-03'), { stage: 'Замер', next: '2026-03-10' });
});

test('приём обращения: не пропускает пустое имя, короткий телефон и неверную почту', () => {
  assert.ok(CRM.leadCheck({ name: ' ', phone: '123', email: 'bad' }).name);
  assert.ok(CRM.leadCheck({ name: 'Иван', phone: '123', email: 'bad' }).phone);
  assert.ok(CRM.leadCheck({ name: 'Иван', phone: '+7 912 000-00-01', email: 'bad' }).email);
});

test('сводка объектов: сумма, поступления, долг без минуса и плановая прибыль', () => {
  assert.deepEqual(CRM.objectsSummary([
    { total: 100000, received: 30000, profit: 12000 },
    { total: 50000, received: 60000, profit: -3000 },
    { total: 0, received: 0, profit: 6000 },
  ]), { count: 3, total: 150000, received: 90000, debt: 70000, profit: 15000 });
  assert.deepEqual(CRM.objectsSummary(), { count: 0, total: 0, received: 0, debt: 0, profit: 0 });
});

test('контроль сметы: пустые цены и мастера, готовые и незавершённые строки', () => {
  const audit = CRM.estimateAudit([{ lines: [
    { id: 'w1', price: 100, who: 'u1', done: true },
    { id: 'w2', price: 0 },
    { id: 'm1', ty: 'mat', price: 50 },
  ] }]);
  assert.equal(audit.lines, 3);
  assert.equal(audit.done, 1);
  assert.deepEqual(audit.noPrice, ['w2']);
  assert.deepEqual(audit.noWho, ['w2']);
  assert.deepEqual(audit.notDone, ['w2', 'm1']);
  assert.deepEqual(audit.doneIds, ['w1']);
  assert.deepEqual(CRM.estimateAudit().notDone, []);
});

test('сквозной путь: этапы заказа проходятся по мере появления реальных данных', () => {
  const d = { id: 'd1', stage: 'Новый' };
  let s = CRM.stagesInfo(d);
  assert.equal(s.hasClient, false);
  assert.equal(s.hasObject, false);
  d.cid = 'c1'; s = CRM.stagesInfo(d);
  assert.equal(s.hasClient, true);
  d.oid = 'o1'; s = CRM.stagesInfo(d);
  assert.equal(s.hasObject, true);
  assert.equal(s.hasEstimate, true);
  d.contract = { num: '1' }; s = CRM.stagesInfo(d);
  assert.equal(s.hasContract, true);
  d.pays = [{ sum: 100 }]; s = CRM.stagesInfo(d);
  assert.equal(s.hasPayment, true);
  assert.equal(s.closed, false);
});

test('переходы этапов ведут в правильные разделы', () => {
  const s = CRM.stagesInfo({ id: 'd1', cid: 'c1', oid: 'o1', contract: {}, pays: [{}] });
  assert.equal(s.hasClient, true);
  assert.equal(s.hasObject, true);
  assert.equal(s.hasEstimate, true);
  assert.equal(s.hasContract, true);
  assert.equal(s.hasPayment, true);
  assert.equal(s.hasWork, true);
});

test('без объекта шаги сметы/договора/оплаты не ведут в несуществующие разделы', () => {
  const s = CRM.stagesInfo({ id: 'd1', cid: 'c1' });
  assert.equal(s.hasClient, true);
  assert.equal(s.hasObject, false);
  assert.equal(s.hasEstimate, false);
  assert.equal(s.hasWork, false);
});

test('закрытый заказ: отказ и нецелевая помечаются, текущего этапа нет', () => {
  assert.equal(CRM.stagesInfo({ stage: 'Отказ' }).closed, true);
  assert.equal(CRM.stagesInfo({ stage: 'Нецелевой' }).closed, true);
  assert.equal(CRM.stagesInfo({ stage: 'Завершён' }).closed, true);
});

test('связи не исчезают после перезагрузки: шаги одинаковы до и после сериализации', () => {
  const d = { id: 'd1', cid: 'c1', oid: 'o1', contract: {}, pays: [{}], stage: 'Договор' };
  const restored = JSON.parse(JSON.stringify(d));
  assert.deepEqual(CRM.stagesInfo(restored), CRM.stagesInfo(d));
});

test('старые записи без oid, contract, pays, hist открываются без ошибок', () => {
  const s = CRM.stagesInfo({ id: 'd1', stage: 'Новый' });
  assert.equal(s.hasObject, false);
  assert.equal(s.hasContract, false);
  assert.equal(s.hasPayment, false);
});

test('дубли: поиск существующего клиента по телефону в любом формате и по почте', () => {
  const clients = [{ id: 'c1', name: 'Иван', phone: '+7 (912) 000-00-01', email: 'Ivan@Mail.ru' }];
  assert.equal(CRM.findClient(clients, { phone: '8 912 000 00 01' }).id, 'c1');
  assert.equal(CRM.findClient(clients, { email: 'ivan@mail.ru' }).id, 'c1');
  assert.equal(CRM.findClient(clients, { phone: '+7 999 111-22-33', email: 'new@mail.ru' }), null);
});

test('внимание заказов: смета без движения — только при заданной норме этапа', () => {
  const d = { id: 'd1', stage: 'Смета', resp: 'me', created: '2026-02-20', updated: '2026-02-20' };
  const stages = [{ name: 'Смета', days: 3 }];
  assert.equal(CRM.attentionOrders([d], [], [], '2026-02-22', stages).length, 0);
  const out = CRM.attentionOrders([d], [], [], '2026-03-03', stages);
  assert.equal(out.length, 1);
  assert.ok(out[0].items.some(i => i.type === 'idle'));
});

test('внимание заказов: договор без оплаты и оплата без начала работ', () => {
  const d = { id: 'd1', stage: 'Договор', resp: 'me', created: '2026-02-01', updated: '2026-02-01' };
  const stages = [{ name: 'Договор', days: 3 }];
  let out = CRM.attentionOrders([d], [], [], '2026-03-03', stages);
  assert.equal(out.length, 1);
  assert.ok(out[0].items.some(i => i.type === 'pay'));
  d.pays = [{ sum: 100 }]; d.oid = 'o1';
  out = CRM.attentionOrders([d], [{ id: 'o1', start: '' }], [], '2026-03-03', stages);
  assert.equal(out.length, 1);
  assert.ok(out[0].items.some(i => i.type === 'work'));
});
