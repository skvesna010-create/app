/* Тесты чистой логики CRM (crm.js). Данные полностью вымышленные. */
const test = require('node:test');
const assert = require('node:assert');
const CRM = require('../crm.js');

const TD = '2026-12-10'; // «сегодня» для проверок сроков

/* ---------- нормализация телефона ---------- */
test('digits: разные форматы одного номера приводятся к одному виду', () => {
  assert.strictEqual(CRM.digits('+7 (900) 123-45-67'), '79001234567');
  assert.strictEqual(CRM.digits('8 900 123 45 67'), '79001234567');
  assert.strictEqual(CRM.digits('9001234567'), '9001234567');
  assert.strictEqual(CRM.digits(''), '');
  assert.strictEqual(CRM.digits(null), '');
});

test('phoneKey: +7, 8 и 10-значный номер совпадают; короткий номер ключа не даёт', () => {
  const k = CRM.phoneKey('+7 900 123-45-67');
  assert.strictEqual(k, '9001234567');
  assert.strictEqual(CRM.phoneKey('8(900)1234567'), k);
  assert.strictEqual(CRM.phoneKey('900 123 45 67'), k);
  assert.strictEqual(CRM.phoneKey('123'), '');
});

/* ---------- поиск клиентов ---------- */
const CLIENTS = [
  { id: 'c1', name: 'Иван Сёмин', phone: '+7 900 111-22-33', email: 'ivan@example.test', addr: 'ул. Ленина, 1', inn: '660100000001', pass: '6510 123456', note: '' },
  { id: 'c2', name: 'ООО «Ромашка»', phone: '8 900 222 33 44', email: '', addr: '', org: 'ООО «Ромашка»', inn: '660200000002', ogrn: '1026600000002', note: 'опт' },
  { id: 'c3', name: 'Пётр', phone: '9003334455', email: 'petr@example.test', addr: 'пр. Победы, 5', note: '' },
];

test('поиск: по имени без учёта регистра и ё', () => {
  assert.deepStrictEqual(CRM.searchClients(CLIENTS, 'сёмин').map(c => c.id), ['c1']);
  assert.deepStrictEqual(CRM.searchClients(CLIENTS, 'СЕМИН').map(c => c.id), ['c1']);
});

test('поиск: по телефону в любом формате записи', () => {
  for (const q of ['+7 900 111-22-33', '8 900 111 22 33', '9001112233', '111-22-33'])
    assert.deepStrictEqual(CRM.searchClients(CLIENTS, q).map(c => c.id), ['c1'], q);
});

test('поиск: по почте, ИНН, ОГРН и паспорту', () => {
  assert.deepStrictEqual(CRM.searchClients(CLIENTS, 'petr@example').map(c => c.id), ['c3']);
  assert.deepStrictEqual(CRM.searchClients(CLIENTS, '660200000002').map(c => c.id), ['c2']);
  assert.deepStrictEqual(CRM.searchClients(CLIENTS, '1026600000002').map(c => c.id), ['c2']);
  assert.deepStrictEqual(CRM.searchClients(CLIENTS, '6510 123456').map(c => c.id), ['c1']);
});

test('поиск: короткий цифровой запрос не ищет по телефону, пустой — возвращает всех', () => {
  assert.strictEqual(CRM.searchClients(CLIENTS, '999').length, 0);
  assert.strictEqual(CRM.searchClients(CLIENTS, '').length, 3);
  assert.strictEqual(CRM.searchClients(CLIENTS, '  ').length, 3);
});

/* ---------- дубли: только обнаружение ---------- */
test('дубли: группы по одинаковому телефону в разных форматах, исходный список не меняется', () => {
  const list = [
    { id: 'a', name: 'Анна', phone: '+7 900 555-66-77' },
    { id: 'b', name: 'Анна И.', phone: '8 900 555 66 77' },
    { id: 'c', name: 'Борис', phone: '9000000000' },
    { id: 'd', name: 'Без телефона', phone: '' },
  ];
  const snapshot = JSON.stringify(list);
  const g = CRM.dupGroups(list);
  assert.strictEqual(g.length, 1);
  assert.deepStrictEqual(g[0].map(c => c.id).sort(), ['a', 'b']);
  assert.strictEqual(JSON.stringify(list), snapshot, 'обнаружение дублей не должно ничего удалять или менять');
  assert.strictEqual(list.length, 4);
});

/* ---------- «требуют внимания» по заявкам ---------- */
function deal(o){ return Object.assign({ id: 'd' + Math.random().toString(36).slice(2, 7), cid: 'c', stage: 'На связи', mgr: 'u1', tasks: [] }, o); }
const OPTS = {
  today: TD,
  kindOf: d => d.stage === 'Договор' ? 'won' : d.stage === 'Отказ' ? 'lost' : '',
  firstOf: d => d.stage === 'Новая',
  rotOf: d => d.rot || 0,
  openOf: d => (d.tasks || []).filter(t => !t.done).length,
  daysOf: d => d.days || 0,
  nameOf: () => 'Клиент Тестовый',
};

test('внимание: новая заявка без ответственного', () => {
  const A = CRM.attnDeals([deal({ stage: 'Новая', mgr: '' })], OPTS);
  assert.deepStrictEqual(A.map(x => x.grp), ['nomgr']);
  assert.strictEqual(A[0].sev, 'r');
});

test('внимание: просроченный и сегодняшний следующий шаг', () => {
  const A = CRM.attnDeals([deal({ next: '2026-12-09', todo: 'Перезвонить' }), deal({ next: TD })], OPTS);
  assert.deepStrictEqual(A.map(x => x.grp).sort(), ['late', 'today']);
  assert.strictEqual(A.find(x => x.grp === 'late').sev, 'r');
  assert.ok(A.find(x => x.grp === 'late').text.indexOf('Просрочено: Перезвонить') === 0);
});

test('внимание: нет следующего шага; открытая задача снимает напоминание', () => {
  const noNext = deal({ next: '' });
  const withTask = deal({ next: '', tasks: [{ id: 't1', due: TD, title: 'Позвонить', done: false }] });
  const doneTask = deal({ next: '', tasks: [{ id: 't2', due: TD, title: 'Позвонить', done: true }] });
  const A = CRM.attnDeals([noNext, withTask, doneTask], OPTS);
  assert.strictEqual(A.filter(x => x.grp === 'nonext').length, 2, 'без задачи и с выполненной задачей — напоминаем; с открытой — нет');
});

test('внимание: сделка долго без движения — по норме этапа', () => {
  const A = CRM.attnDeals([deal({ rot: 5, days: 9, next: '2027-01-01' }), deal({ rot: 5, days: 3, next: '2027-01-01' }), deal({ rot: 0, days: 30, next: '2027-01-01' })], OPTS);
  assert.deepStrictEqual(A.map(x => x.grp), ['stalled']);
  assert.ok(A[0].text.indexOf('9 дн.') > -1);
});

test('внимание: договор, отказ и нецелевые не тревожат; первый этап не шлёт напоминаний о шаге', () => {
  const A = CRM.attnDeals([
    deal({ stage: 'Договор', next: '2026-12-01' }),
    deal({ stage: 'Отказ', next: '2026-12-01' }),
    deal({ junk: 'Спам', next: '2026-12-01' }),
    deal({ stage: 'Новая', mgr: 'u1', next: '2026-12-01' }),
  ], OPTS);
  assert.deepStrictEqual(A, []);
});

/* ---------- сводка клиента ---------- */
test('клиент: ответственный — с самой свежей активной заявки, иначе с последней', () => {
  const c = { id: 'c1' };
  const isFinal = d => d.stage === 'Договор' || d.stage === 'Отказ';
  const dOld = deal({ id: 'd1', at: '2026-11-01', mgr: 'u1', stage: 'Отказ' });
  const dAct = deal({ id: 'd2', at: '2026-12-01', mgr: 'u2', stage: 'На связи' });
  const s1 = CRM.clientSummary(c, [dOld, dAct], [], isFinal, TD);
  assert.strictEqual(s1.respId, 'u2');
  assert.strictEqual(s1.activeId, 'd2');
  const s2 = CRM.clientSummary(c, [dOld], [], isFinal, TD);
  assert.strictEqual(s2.respId, 'u1', 'активных нет — ответственный с последней завершённой');
  assert.strictEqual(s2.activeId, '');
});

test('клиент: следующий контакт — ближайший шаг среди активных заявок, просрочки считаются', () => {
  const c = { id: 'c1' };
  const isFinal = d => d.stage === 'Договор' || d.stage === 'Отказ';
  const d1 = deal({ id: 'd1', at: '2026-12-01', next: '2026-12-15', todo: 'Перезвонить', tasks: [{ id: 't1', due: '2026-12-08', title: 'A', done: false }] });
  const d2 = deal({ id: 'd2', at: '2026-12-02', next: '2026-12-12', tasks: [{ id: 't2', due: '2026-12-20', title: 'B', done: false }, { id: 't3', due: '2026-12-01', title: 'C', done: true }] });
  const s = CRM.clientSummary(c, [d1, d2], [{ id: 'g1', did: 'd2', due: '2026-12-09', done: false }, { id: 'g2', did: 'чужая', due: '2026-12-01', done: false }], isFinal, TD);
  assert.strictEqual(s.next.due, '2026-12-12');
  assert.strictEqual(s.next.did, 'd2');
  assert.strictEqual(s.openTasks, 3, 'две задачи заявок + одно глобальное дело по заявке клиента; чужое дело не считается');
  assert.strictEqual(s.lateTasks, 2, 'просрочены задача A и глобальное дело g1');
});

/* ---------- создание и изменение: логика реагирует на изменения данных ---------- */
test('изменение заявки и задач меняет сводку и напоминания', () => {
  const isFinal = d => d.stage === 'Договор' || d.stage === 'Отказ';
  const d = deal({ id: 'd1', at: '2026-12-01', next: '', tasks: [] });
  let s = CRM.clientSummary({ id: 'c1' }, [d], [], isFinal, TD);
  assert.strictEqual(s.next, null);
  assert.strictEqual(s.openTasks, 0);
  d.tasks.push({ id: 't1', due: '2026-12-11', title: 'Отправить смету', done: false }); // добавили задачу
  d.next = '2026-12-11'; d.todo = 'Отправить смету';                                    // появился следующий шаг
  s = CRM.clientSummary({ id: 'c1' }, [d], [], isFinal, TD);
  assert.strictEqual(s.next.due, '2026-12-11');
  assert.strictEqual(s.openTasks, 1);
  d.tasks[0].done = true;                                                               // задачу выполнили
  s = CRM.clientSummary({ id: 'c1' }, [d], [], isFinal, TD);
  assert.strictEqual(s.openTasks, 0);
  d.stage = 'Договор';                                                                  // заявка завершилась
  assert.deepStrictEqual(CRM.attnDeals([d], OPTS), []);
});

/* ---------- лента клиента ---------- */
test('лента клиента: комментарии и события заявок по времени, с ограничением', () => {
  const c = { id: 'c1', hist: [{ at: '2026-12-03T10:00:00Z', t: 'Комментарий о клиенте' }] };
  const deals = [
    { id: 'd1', hist: [{ at: '2026-12-05T10:00:00Z', t: 'Новая → На связи' }, { at: '2026-12-01T10:00:00Z', t: 'Заявка создана' }] },
    { id: 'd2', hist: [{ at: '2026-12-04T10:00:00Z', t: 'Звонок' }] },
  ];
  const F = CRM.clientFeed(c, deals, 3);
  assert.strictEqual(F.length, 3);
  assert.deepStrictEqual(F.map(x => x.t), ['Новая → На связи', 'Звонок', 'Комментарий о клиенте']);
  assert.strictEqual(F[0].src, 'd1');
  assert.strictEqual(F[2].src, '', 'комментарий клиента — без привязки к заявке');
});

/* ---------- права доступа ---------- */
test('права: видимость заявки по уровню crm', () => {
  const d = { id: 'd1', mgr: 'u1', oid: 'o1' };
  assert.strictEqual(CRM.seeDeal('all', 'u2', d, null, false), true, 'руководитель видит всё');
  assert.strictEqual(CRM.seeDeal(true, 'u2', d, null, false), true);
  assert.strictEqual(CRM.seeDeal('own', 'u1', d, null, false), true, 'своя заявка');
  assert.strictEqual(CRM.seeDeal('own', 'u2', d, null, false), false, 'чужая заявка скрыта');
  assert.strictEqual(CRM.seeDeal('own', 'u2', d, { id: 'o1' }, true), true, 'чужая заявка, но объект закреплён за сотрудником');
  assert.strictEqual(CRM.seeDeal(false, 'u1', d, null, false), false, 'без права crm заявки не видны');
  assert.strictEqual(CRM.seeDeal('none', 'u1', d, null, false), false);
});

/* ---------- быстрый приём обращения ---------- */
test('приём обращения: очищает поля и планирует первый контакт на сегодня', () => {
  const r = CRM.intake({ name:'  Анна  ', phone:'8 (900) 123-45-67', what:'  Ремонт квартиры  ' }, TD);
  assert.strictEqual(r.ok, true);
  assert.strictEqual(r.data.name, 'Анна');
  assert.strictEqual(r.data.what, 'Ремонт квартиры');
  assert.strictEqual(r.data.next, TD);
  assert.strictEqual(r.data.todo, 'Перезвонить');
});

test('приём обращения: дата замера становится следующим шагом', () => {
  const r = CRM.intake({ name:'Иван', phone:'+7 900 111-22-33', measure:'2026-12-12T11:30', next:TD, todo:'Перезвонить' }, TD);
  assert.strictEqual(r.ok, true);
  assert.strictEqual(r.data.next, '2026-12-12');
  assert.strictEqual(r.data.todo, 'Провести замер');
});

test('приём обращения: не пропускает пустое имя, короткий телефон и неверную почту', () => {
  const r = CRM.intake({ name:'', phone:'123', email:'broken@', measure:'не дата' }, TD);
  assert.strictEqual(r.ok, false);
  assert.strictEqual(r.errors.length, 4);
});

test('сводка объектов: сумма, поступления, долг без минуса и плановая прибыль', () => {
  const sum = CRM.objectsSummary([
    { total:100000, received:30000, profit:20000 },
    { total:50000, received:60000, profit:-5000 },
    { total:0, received:0, profit:0 }
  ]);
  assert.deepEqual(sum, { count:3, total:150000, received:90000, debt:70000, profit:15000 });
  assert.deepEqual(CRM.objectsSummary(), { count:0, total:0, received:0, debt:0, profit:0 });
});

test('контроль сметы: пустые цены и мастера, готовые и незавершённые строки', () => {
  const audit = CRM.estimateAudit([{ id:'r1', lines:[
    { id:'w1', name:'Работа', price:1000, who:'master', done:true },
    { id:'w2', name:'Работа без цены', price:0, who:'', done:false },
    { id:'m1', name:'Материал', ty:'m', price:500, who:'', done:false }
  ] }]);
  assert.equal(audit.lines, 3);
  assert.equal(audit.done, 1);
  assert.deepEqual(audit.noPrice, ['w2']);
  assert.deepEqual(audit.noWho, ['w2']);
  assert.deepEqual(audit.notDone, ['w2', 'm1']);
  assert.deepEqual(audit.doneIds, ['w1']);
});


test('разделы сметы: старые строки группируются по справочнику без изменения данных', () => {
  const rooms = [
    { id:'r1', lines:[{ id:'l1', wid:'w1', done:true }] },
    { id:'r2', lines:[{ id:'l2', wid:'w2', done:false }, { id:'l3', wid:'', done:false }] }
  ];
  const works = [{ id:'w1', sec:'Демонтаж' }, { id:'w2', sec:'Электрика' }];
  const sections = CRM.estimateSections(rooms, [], works);
  assert.deepEqual(sections.map(s => [s.id, s.name, s.count, s.done]), [
    ['cat:Демонтаж', 'Демонтаж', 1, 1],
    ['cat:Электрика', 'Электрика', 1, 0],
    ['other', 'Прочее', 1, 0]
  ]);
  assert.deepStrictEqual(sections[0].items, [{ roomId:'r1', lineId:'l1' }]);
  assert.equal(rooms[0].lines[0].secId, undefined);
});

test('разделы сметы: пустой пользовательский раздел сохраняется, строки из комнат объединяются', () => {
  const defs = [{ id:'stage-demo', name:'Демонтаж квартиры' }, { id:'empty', name:'Сдача объекта' }];
  const rooms = [
    { id:'r1', lines:[{ id:'l1', secId:'stage-demo', secName:'Старое имя', done:true }] },
    { id:'r2', lines:[{ id:'l2', secId:'stage-demo', secName:'Демонтаж квартиры', done:false }] }
  ];
  const sections = CRM.estimateSections(rooms, defs, []);
  assert.equal(sections.length, 2);
  assert.equal(sections[0].name, 'Демонтаж квартиры');
  assert.equal(sections[0].custom, true);
  assert.equal(sections[0].count, 2);
  assert.equal(sections[0].done, 1);
  assert.deepEqual(sections[0].items.map(x => x.roomId), ['r1', 'r2']);
  assert.equal(sections[1].count, 0);
});

test('разделы сметы: строка из старой версии с secName восстанавливается как пользовательская', () => {
  const sections = CRM.estimateSections([{ id:'r1', lines:[{ id:'l1', secName:'Малярные работы' }] }], [], []);
  assert.deepEqual(sections.map(s => [s.id, s.name, s.custom]), [['custom:Малярные работы', 'Малярные работы', true]]);
  assert.equal(CRM.estimateSectionName({ secId:'cat:Плитка' }, [], []), 'Плитка');
  assert.equal(CRM.estimateSectionName({ secId:'unknown', secName:'Свой раздел' }, [], []), 'Свой раздел');
});
