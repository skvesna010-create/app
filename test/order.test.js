/* Тесты сквозного пути заказа (crm.js: orderSteps, findClientByContacts, attnOrders). Данные вымышленные. */
const test = require('node:test');
const assert = require('node:assert');
const CRM = require('../crm.js');

const TD = '2026-12-10';
const isFirst = d => d.stage === 'Новая';
const stepOf = (OS, k) => OS.steps.find(s => s.k === k);

function fixture(){
  const client = { id: 'c1', name: 'Тест Тестович', phone: '', email: '', addr: 'ул. Примерная, 1' };
  const deal = { id: 'd1', cid: 'c1', stage: 'Новая', mgr: 'u1', tasks: [], hist: [] };
  const obj = { id: 'o1', num: 7, cid: 'c1', name: 'Примерная, 1', addr: 'ул. Примерная, 1', status: 'Черновик', rooms: [], stages: [{ id: 's1', name: 'Черновые', pct: 50, done: false, paid: false }], pays: [] };
  return { client, deal, obj };
}

/* ---------- полный сквозной сценарий: обращение → клиент → заявка → объект → смета → договор → оплата → работы ---------- */
test('сквозной путь: этапы заказа проходятся по мере появления реальных данных', () => {
  const { client, deal, obj } = fixture();

  // обращение есть, у клиента нет телефона — текущий этап «Клиент»
  let OS = CRM.orderSteps(deal, client, null, null, isFirst);
  assert.strictEqual(OS.current, 'client');
  assert.strictEqual(stepOf(OS, 'lead').state, 'done');
  assert.strictEqual(stepOf(OS, 'obj').state, 'todo');

  // контакты заполнены — текущий этап «Заявка» (ещё первый этап воронки)
  client.phone = '+7 900 000-00-01';
  OS = CRM.orderSteps(deal, client, null, null, isFirst);
  assert.strictEqual(OS.current, 'deal');

  // заявка квалифицирована, создан объект — текущий этап «Смета»
  deal.stage = 'На связи';
  deal.oid = 'o1';
  OS = CRM.orderSteps(deal, client, obj, { total: 0, inc: 0 }, isFirst);
  assert.strictEqual(OS.current, 'smeta');
  assert.strictEqual(stepOf(OS, 'obj').state, 'done');

  // смета отправлена клиенту — текущий этап «Договор»
  obj.status = 'Отправлена';
  OS = CRM.orderSteps(deal, client, obj, { total: 120000, inc: 0 }, isFirst);
  assert.strictEqual(OS.current, 'dogovor');

  // договор подписан — текущий этап «Оплата»
  obj.status = 'Утверждена';
  obj.contractAt = '2026-12-09';
  OS = CRM.orderSteps(deal, client, obj, { total: 120000, inc: 0 }, isFirst);
  assert.strictEqual(OS.current, 'oplata');

  // первая оплата пришла — текущий этап «Работы»
  OS = CRM.orderSteps(deal, client, obj, { total: 120000, inc: 40000 }, isFirst);
  assert.strictEqual(OS.current, 'raboty');

  // объект сдан — все этапы завершены
  obj.status = 'Сдан';
  OS = CRM.orderSteps(deal, client, obj, { total: 120000, inc: 120000 }, isFirst);
  assert.strictEqual(OS.current, '');
  assert.ok(OS.steps.every(s => s.state === 'done'));
});

test('переходы этапов ведут в правильные разделы', () => {
  const { client, deal, obj } = fixture();
  deal.oid = 'o1';
  const OS = CRM.orderSteps(deal, client, obj, { total: 1, inc: 0 }, isFirst);
  assert.deepStrictEqual(
    OS.steps.map(s => [s.k, s.view, s.arg]),
    [['lead', 'deal', 'd1'], ['client', 'client', 'c1'], ['deal', 'deal', 'd1'], ['obj', 'obj', 'o1'],
     ['smeta', 'obj', 'o1|smeta'], ['dogovor', 'obj', 'o1|docs'], ['oplata', 'obj', 'o1|money'], ['raboty', 'obj', 'o1|money']]);
});

test('без объекта шаги сметы/договора/оплаты не ведут в несуществующие разделы', () => {
  const { client, deal } = fixture();
  const OS = CRM.orderSteps(deal, client, null, null, isFirst);
  for (const k of ['smeta', 'dogovor', 'oplata', 'raboty']) assert.strictEqual(stepOf(OS, k).arg, '', k);
  assert.strictEqual(stepOf(OS, 'obj').view, 'deal', 'создание объекта начинается из заявки');
});

test('закрытый заказ: отказ и нецелевая помечаются, текущего этапа нет', () => {
  const { client, deal } = fixture();
  deal.stage = 'Отказ';
  let OS = CRM.orderSteps(deal, client, null, null, isFirst);
  assert.strictEqual(OS.lost, 'Отказ');
  assert.strictEqual(OS.current, '');
  deal.stage = 'Новая'; deal.junk = 'Спам';
  OS = CRM.orderSteps(deal, client, null, null, isFirst);
  assert.strictEqual(OS.lost, 'Не целевая');
});

/* ---------- автоподстановка и связи после перезагрузки ---------- */
test('связи не исчезают после перезагрузки: шаги одинаковы до и после сериализации', () => {
  const { client, deal, obj } = fixture();
  client.phone = '8 900 000-00-01';
  deal.oid = 'o1'; deal.stage = 'Смета отправлена'; obj.status = 'Отправлена';
  const before = CRM.orderSteps(deal, client, obj, { total: 5000, inc: 0 }, isFirst);
  const r = JSON.parse(JSON.stringify({ client, deal, obj }));
  const after = CRM.orderSteps(r.deal, r.client, r.obj, { total: 5000, inc: 0 }, isFirst);
  assert.deepStrictEqual(after, before);
});

/* ---------- старые записи без новых полей ---------- */
test('старые записи без oid, contract, pays, hist открываются без ошибок', () => {
  const oldClient = { id: 'c9', name: 'Старый Клиент' };
  const oldDeal = { id: 'd9', cid: 'c9', stage: 'Новая' };
  const OS = CRM.orderSteps(oldDeal, oldClient, null, null, isFirst);
  assert.strictEqual(OS.current, 'client', 'без телефона этап «Клиент» не пройден — контакт нужен для работы');
  const OS2 = CRM.orderSteps(oldDeal, { id: 'c9', name: 'Старый Клиент', phone: '8 900 000-00-09' }, null, null, isFirst);
  assert.strictEqual(OS2.current, 'deal', 'контакт есть — текущая заявка');
  assert.strictEqual(stepOf(OS2, 'client').state, 'done');
  const feed = CRM.clientFeed(oldClient, [oldDeal], 10);
  assert.deepStrictEqual(feed, []);
});

/* ---------- защита от дублей ---------- */
test('дубли: поиск существующего клиента по телефону в любом формате и по почте', () => {
  const clients = [
    { id: 'c1', name: 'Анна', phone: '+7 900 111-22-33', email: 'anna@example.test' },
    { id: 'c2', name: 'Борис', phone: '8 900 222 33 44', email: '' },
  ];
  let m = CRM.findClientByContacts(clients, { phone: '8 (900) 111-22-33' });
  assert.strictEqual(m.length, 1);
  assert.strictEqual(m[0].c.id, 'c1');
  assert.deepStrictEqual(m[0].why, ['phone']);
  m = CRM.findClientByContacts(clients, { email: 'ANNA@example.test' });
  assert.strictEqual(m.length, 1);
  assert.deepStrictEqual(m[0].why, ['email']);
  m = CRM.findClientByContacts(clients, { phone: '9001112233', email: 'anna@example.test' });
  assert.deepStrictEqual(m[0].why.sort(), ['email', 'phone']);
  assert.strictEqual(CRM.findClientByContacts(clients, { phone: '9000000000' }).length, 0);
  assert.strictEqual(CRM.findClientByContacts(clients, {}).length, 0, 'пустой запрос никого не находит');
  assert.strictEqual(clients.length, 2, 'поиск дублей ничего не удаляет');
});

/* ---------- «требуют внимания»: заказ ---------- */
test('внимание заказов: смета без движения — только при заданной норме этапа', () => {
  const obj = { id: 'o1', num: 1, name: 'Объект', status: 'Отправлена' };
  const deal = { id: 'd1', oid: 'o1' };
  const base = { today: TD, calcOf: () => ({ inc: 0, total: 100 }), dealOf: () => deal, daysOf: () => 10, rotOf: () => 0 };
  assert.deepStrictEqual(CRM.attnOrders([obj], base), [], 'без нормы этапа — молчим, ложных предупреждений нет');
  const A = CRM.attnOrders([obj], Object.assign({}, base, { rotOf: () => 5 }));
  assert.strictEqual(A.length, 1);
  assert.strictEqual(A[0].dealId, 'd1');
  assert.ok(A[0].text.indexOf('Смета без движения 10 дн.') === 0);
});

test('внимание заказов: договор без оплаты и оплата без начала работ', () => {
  const base = { today: TD, dealOf: () => null, daysOf: () => 0, rotOf: () => 0 };
  const approved = { id: 'o1', num: 1, name: 'А', status: 'Утверждена', approved: { at: '2026-12-09' } };
  let A = CRM.attnOrders([approved], Object.assign({}, base, { calcOf: () => ({ inc: 0 }) }));
  assert.deepStrictEqual(A.map(x => x.text.slice(0, 8)), ['Договор ', 'Оплата п'].slice(0, 1), 'только «договор без оплаты»');
  assert.ok(A[0].text.indexOf('оплат пока нет') > -1);
  A = CRM.attnOrders([approved], Object.assign({}, base, { calcOf: () => ({ inc: 50000 }) }));
  assert.strictEqual(A.length, 1, 'оплата есть — осталось только «работы не начаты»');
  assert.ok(A[0].text.indexOf('работы не начаты') > -1);
  // в день утверждения не тревожим
  const todayApproved = { id: 'o2', num: 2, name: 'Б', status: 'Утверждена', approved: { at: TD } };
  A = CRM.attnOrders([todayApproved], Object.assign({}, base, { calcOf: () => ({ inc: 0 }) }));
  assert.deepStrictEqual(A, []);
  // сданные и отказные объекты молчат
  A = CRM.attnOrders([{ id: 'o3', status: 'Сдан', approved: { at: '2026-12-01' } }, { id: 'o4', status: 'Отказ', approved: { at: '2026-12-01' } }], Object.assign({}, base, { calcOf: () => ({ inc: 0 }) }));
  assert.deepStrictEqual(A, []);
});
