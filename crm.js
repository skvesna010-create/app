/* ============================================================
   ДОМИЛИЯ · CRM — доменная модель и хранилище
   Этот файл загружается ДО app.js. Всё чистый JS, без DOM.
   app.js использует: CRM.store, CRM.calculators, CRM.seedDemo
   ============================================================ */
(function () {
  'use strict';

  /* ---------- Утилиты ---------- */
  let _seq = 0;
  function uid(p) {
    _seq++;
    return (p || 'id') + Date.now().toString(36) + _seq.toString(36) + Math.random().toString(36).slice(2, 7);
  }
  function round2(n) { return Math.round((Number(n) || 0) * 100) / 100; }
  function today() { return new Date().toISOString().slice(0, 10); }
  function addDays(d, n) { const x = new Date(d); x.setDate(x.getDate() + n); return x.toISOString().slice(0, 10); }
  function asLocalDate(value) { const d = value instanceof Date ? new Date(value.getTime()) : new Date(value); return isNaN(d) ? null : d; }
  function dateISO(value) { const d = asLocalDate(value); return d ? d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0') : ''; }
  function monthISO(value) { return dateISO(value).slice(0, 7); }
  function addDays(d, n) { const x = asLocalDate(d); if (!x) return ''; x.setDate(x.getDate() + n); return dateISO(x); }
  function shiftMonth(value, n) { const d = asLocalDate(value); return d ? new Date(d.getFullYear(), d.getMonth() + n, 1) : null; }
  function nnum(value) { const n = Number(value); return isFinite(n) ? n : 0; }

  /* ---------- Справочники ---------- */
  const STAGES = [
    { id: 'new', name: 'Новый', color: '#8a8f85' },
    { id: 'measure', name: 'Замер', color: '#3a6a8a' },
    { id: 'estimate', name: 'Смета', color: '#a8741a' },
    { id: 'contract', name: 'Договор', color: '#a5814f' },
    { id: 'prep', name: 'Подготовка', color: '#5a7d67' },
    { id: 'rough', name: 'Черновые работы', color: '#3d6350' },
    { id: 'clean', name: 'Чистовые работы', color: '#2e493b' },
    { id: 'done', name: 'Сдан', color: '#4c7a3f' },
    { id: 'lost', name: 'Отказ', color: '#b4452f' }
  ];
  const ROLES = {
    owner: 'Собственник', admin: 'Руководитель', manager: 'Менеджер',
    estimator: 'Сметчик', foreman: 'Прораб', worker: 'Мастер', client: 'Заказчик'
  };

  /* ---------- Калькуляторы (чистые функции) ----------
     Каждый: { id, name, cat, unit, fields:[{k,label,def}], calc(v) -> {qty, text, lines[]} */
  const calculators = [
    { id: 'walls', name: 'Стены (площадь)', cat: 'Геометрия', unit: 'м²',
      fields: [{ k: 'p', label: 'Периметр, м', def: 20 }, { k: 'h', label: 'Высота, м', def: 2.7 }, { k: 'open', label: 'Проёмы, м²', def: 4 }],
      calc: v => { const q = Math.max(0, v.p * v.h - v.open); return { qty: round2(q), text: q.toFixed(2) + ' м² стен', lines: ['Периметр × высота − проёмы'] }; } },
    { id: 'floor', name: 'Пол / потолок', cat: 'Геометрия', unit: 'м²',
      fields: [{ k: 'a', label: 'Длина, м', def: 5 }, { k: 'b', label: 'Ширина, м', def: 4 }, { k: 'waste', label: 'Запас, %', def: 7 }],
      calc: v => { const s = v.a * v.b, q = s * (1 + v.waste / 100); return { qty: round2(q), text: s.toFixed(2) + ' м² + запас = ' + q.toFixed(2) + ' м²', lines: ['S = длина × ширина', 'Запас ' + v.waste + '%'] }; } },
    { id: 'tile', name: 'Плитка', cat: 'Материалы', unit: 'м²',
      fields: [{ k: 's', label: 'Площадь, м²', def: 12 }, { k: 'waste', label: 'Запас на подрезку, %', def: 10 }],
      calc: v => { const q = v.s * (1 + v.waste / 100); return { qty: round2(q), text: q.toFixed(2) + ' м² плитки', lines: ['Площадь + ' + v.waste + '% на подрезку'] }; } },
    { id: 'paint', name: 'Краска', cat: 'Материалы', unit: 'л',
      fields: [{ k: 's', label: 'Площадь, м²', def: 40 }, { k: 'layers', label: 'Слоёв', def: 2 }, { k: 'rate', label: 'Расход, л/м²', def: 0.12 }],
      calc: v => { const q = v.s * v.layers * v.rate; return { qty: round2(q), text: q.toFixed(1) + ' л краски', lines: [v.s + ' м² × ' + v.layers + ' слоя × ' + v.rate + ' л'] }; } },
    { id: 'wallpaper', name: 'Обои', cat: 'Материалы', unit: 'рулон',
      fields: [{ k: 'p', label: 'Периметр, м', def: 18 }, { k: 'h', label: 'Высота, м', def: 2.7 }, { k: 'rw', label: 'Ширина рулона, м', def: 1.06 }, { k: 'rl', label: 'Длина рулона, м', def: 10 }, { k: 'rap', label: 'Раппорт, м', def: 0 }],
      calc: v => { const strips = Math.ceil(v.p / v.rw); const perRoll = Math.max(1, Math.floor(v.rl / (v.h + (v.rap || 0)))); const q = Math.ceil(strips / perRoll); return { qty: q, text: q + ' рул. (' + strips + ' полос, по ' + perRoll + ' из рулона)', lines: ['Полосы: периметр / ширина рулона', 'Из рулона: длина / (высота + раппорт)'] }; } },
    { id: 'laminate', name: 'Ламинат / паркет', cat: 'Материалы', unit: 'упак',
      fields: [{ k: 's', label: 'Площадь, м²', def: 18 }, { k: 'pack', label: 'м² в упаковке', def: 2.2 }, { k: 'waste', label: 'Запас, %', def: 7 }],
      calc: v => { const need = v.s * (1 + v.waste / 100); const q = Math.ceil(need / v.pack); return { qty: q, text: q + ' упак. (' + need.toFixed(2) + ' м² с запасом)', lines: ['Площадь + запас, округление до упаковки'] }; } },
    { id: 'screed', name: 'Стяжка', cat: 'Материалы', unit: 'м³',
      fields: [{ k: 's', label: 'Площадь, м²', def: 20 }, { k: 't', label: 'Толщина, мм', def: 50 }],
      calc: v => { const q = v.s * v.t / 1000; return { qty: round2(q), text: q.toFixed(3) + ' м³ (' + (q * 1.8).toFixed(2) + ' т сухой смеси ~)', lines: ['V = площадь × толщина', 'Плотность смеси ~1.8 т/м³'] }; } },
    { id: 'plaster', name: 'Штукатурка', cat: 'Материалы', unit: 'кг',
      fields: [{ k: 's', label: 'Площадь, м²', def: 30 }, { k: 't', label: 'Слой, мм', def: 15 }, { k: 'rate', label: 'Расход, кг/м²/мм', def: 0.9 }],
      calc: v => { const q = v.s * v.t * v.rate; return { qty: round2(q), text: q.toFixed(0) + ' кг (' + Math.ceil(q / 30) + ' мешков по 30 кг)', lines: ['Площадь × слой × расход'] }; } },
    { id: 'putty', name: 'Шпатлёвка', cat: 'Материалы', unit: 'кг',
      fields: [{ k: 's', label: 'Площадь, м²', def: 40 }, { k: 'layers', label: 'Слоёв', def: 2 }, { k: 'rate', label: 'Расход, кг/м²', def: 1.1 }],
      calc: v => { const q = v.s * v.layers * v.rate; return { qty: round2(q), text: q.toFixed(1) + ' кг', lines: ['Площадь × слои × расход'] }; } },
    { id: 'drywall', name: 'Гипсокартон', cat: 'Материалы', unit: 'лист',
      fields: [{ k: 's', label: 'Площадь обшивки, м²', def: 25 }, { k: 'sheet', label: 'Площадь листа, м²', def: 3 }, { k: 'waste', label: 'Запас, %', def: 12 }],
      calc: v => { const q = Math.ceil(v.s * (1 + v.waste / 100) / v.sheet); return { qty: q, text: q + ' листов', lines: ['Площадь + запас / площадь листа'] }; } },
    { id: 'profile', name: 'Профиль для ГКЛ', cat: 'Материалы', unit: 'шт',
      fields: [{ k: 'p', label: 'Периметр, м', def: 20 }, { k: 'h', label: 'Высота, м', def: 2.7 }, { k: 'step', label: 'Шаг стоек, м', def: 0.6 }],
      calc: v => { const studs = Math.ceil(v.p / v.step) + 1; const q = studs + Math.ceil(v.p * 2 / 3); return { qty: q, text: q + ' шт (стойки ' + studs + ' + направляющие)', lines: ['Стойки через ' + v.step + ' м', 'Направляющие пол/потолок'] }; } },
    { id: 'cable', name: 'Кабель', cat: 'Инженерия', unit: 'м',
      fields: [{ k: 'points', label: 'Точек', def: 20 }, { k: 'len', label: 'Средняя длина трассы, м', def: 8 }, { k: 'waste', label: 'Запас, %', def: 15 }],
      calc: v => { const q = v.points * v.len * (1 + v.waste / 100); return { qty: round2(q), text: q.toFixed(0) + ' м кабеля', lines: ['Точки × трасса + запас'] }; } },
    { id: 'pipe', name: 'Трубы', cat: 'Инженерия', unit: 'м',
      fields: [{ k: 'runs', label: 'Линий', def: 6 }, { k: 'len', label: 'Средняя длина, м', def: 5 }, { k: 'waste', label: 'Запас, %', def: 10 }],
      calc: v => { const q = v.runs * v.len * (1 + v.waste / 100); return { qty: round2(q), text: q.toFixed(1) + ' м трубы', lines: ['Линии × длина + запас'] }; } },
    { id: 'heat', name: 'Теплопотери', cat: 'Инженерия', unit: 'Вт',
      fields: [{ k: 's', label: 'Площадь, м²', def: 50 }, { k: 'h', label: 'Высота, м', def: 2.7 }, { k: 'k', label: 'Коэф. утепления', def: 1.2 }],
      calc: v => { const q = v.s * v.h * 40 * v.k; return { qty: Math.round(q), text: Math.round(q) + ' Вт (' + (q / 1000).toFixed(2) + ' кВт)', lines: ['Объём × 40 Вт/м³ × коэф.'] }; } },
    { id: 'labor', name: 'Трудозатраты', cat: 'Работа', unit: 'чел·ч',
      fields: [{ k: 'qty', label: 'Объём, м²', def: 40 }, { k: 'norm', label: 'Норма, ч/м²', def: 0.8 }, { k: 'crew', label: 'Человек', def: 2 }],
      calc: v => { const q = v.qty * v.norm; return { qty: round2(q), text: q.toFixed(1) + ' чел·ч ≈ ' + (q / v.crew / 8).toFixed(1) + ' раб. дней', lines: ['Объём × норма', 'Делим на людей и 8 ч'] }; } },
    { id: 'discount', name: 'Скидка / маржа', cat: 'Финансы', unit: '₽',
      fields: [{ k: 'sum', label: 'Сумма, ₽', def: 100000 }, { k: 'disc', label: 'Скидка, %', def: 5 }, { k: 'cost', label: 'Себестоимость, ₽', def: 70000 }],
      calc: v => { const total = v.sum * (1 - v.disc / 100); const margin = total - v.cost; return { qty: round2(total), text: 'Итого ' + total.toFixed(0) + ' ₽ · маржа ' + margin.toFixed(0) + ' ₽ (' + (total ? (margin / total * 100).toFixed(1) : 0) + '%)', lines: ['Скидка −' + v.disc + '%', 'Маржа = итого − себестоимость'] }; } }
  ];

  /* ---------- Складской и денежный контуры ---------- */
  function stockBalance(movements) {
    const totals = {};
    (movements || []).forEach(m => {
      const id = m.mat; if (!id) return;
      const s = totals[id] || (totals[id] = { inQty: 0, outQty: 0, inValue: 0, outValue: 0, cost: 0, lastPrice: 0 });
      const qty = nnum(m.qty), price = nnum(m.price);
      if (m.kind === 'in') {
        const effectivePrice = m.price || s.cost || nnum(m.materialPrice);
        s.inQty += qty; s.inValue += qty * effectivePrice;
        if (effectivePrice > 0) s.lastPrice = effectivePrice;
        s.cost = s.inQty > 0 ? s.inValue / s.inQty : 0;
      } else if (m.kind === 'out') {
        s.outQty += qty; s.outValue += qty * (price || s.cost);
      }
    });
    return totals;
  }
  function stockSummary(movements, materials) {
    const totals = stockBalance(movements), ids = {};
    (materials || []).forEach(m => { if (m && m.id) ids[m.id] = true; });
    Object.keys(totals).forEach(id => { ids[id] = true; });
    return Object.keys(ids).map(id => {
      const mat = (materials || []).find(m => m.id === id), t = totals[id] || { inQty: 0, outQty: 0, inValue: 0, outValue: 0, cost: 0, lastPrice: 0 };
      const qty = round2(t.inQty - t.outQty), min = nnum(mat && mat.min);
      return { id, mat, name: (mat && mat.name) || 'Удалённый материал', unit: (mat && mat.unit) || 'ед.', min, qty, cost: t.cost, lastPrice: t.lastPrice, value: round2(qty * t.cost), inQty: t.inQty, outQty: t.outQty, inValue: round2(t.inValue), outValue: round2(t.outValue), low: min > 0 && qty <= min, negative: qty < -0.000001, missing: !mat };
    }).sort((a, b) => a.name.localeCompare(b.name, 'ru'));
  }
  function cashLedger(objects, general) {
    const rows = [];
    (objects || []).forEach(o => (o.pays || []).forEach(p => rows.push(Object.assign({}, p, { source: 'object', oid: o.id, onum: o.num, oname: o.name }))));
    (general || []).forEach(p => rows.push(Object.assign({}, p, { source: 'general', oid: '', onum: '', oname: '' })));
    return rows.sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')) || String(b.id || '').localeCompare(String(a.id || '')));
  }

  /* ---------- Хранилище ---------- */
  const DB_KEY = 'dpro1';
  const store = {
    key: DB_KEY,
    load() {
      try {
        const raw = localStorage.getItem(DB_KEY);
        if (!raw) return null;
        const db = JSON.parse(raw);
        if (!db || db.v !== 1) return null;
        return db;
      } catch (e) { return null; }
    },
    save(db) { localStorage.setItem(DB_KEY, JSON.stringify(db)); },
    reset() { localStorage.removeItem(DB_KEY); },
    export(db) { return JSON.stringify(db, null, 2); },
    import(json) {
      const db = JSON.parse(json);
      if (!db || db.v !== 1 || !Array.isArray(db.objects)) throw new Error('Неверный формат резервной копии');
      this.save(db);
      return db;
    },
    blank() {
      return {
        v: 1, company: 'ДОМИЛИЯ', user: null, users: [], clients: [], objects: [],
        works: [], materials: [], tasks: [], stock: [], general: [], salaryRules: [], payslipArch: [],
        chats: [], reviews: [], notifications: [], settings: { landingReviews: [], notifyPush: false, notificationsReadAt: 0 }
      };
    }
  };

  /* ---------- Демо-наполнение (только по явному выбору пользователя) ---------- */
  function seedDemo() {
    const db = store.blank();
    const demoUsers = [
      { id: 'u1', name: 'Александр Власов', role: 'owner', email: 'owner@domilia.ru', phone: '+7 922 000-00-01', color: '#a5814f' },
      { id: 'u2', name: 'Мария Соколова', role: 'manager', email: 'manager@domilia.ru', phone: '+7 922 000-00-02', color: '#3a6a8a' },
      { id: 'u3', name: 'Игорь Прохоров', role: 'foreman', email: 'foreman@domilia.ru', phone: '+7 922 000-00-03', color: '#3d6350' },
      { id: 'u4', name: 'Дмитрий Кузнецов', role: 'worker', email: 'worker@domilia.ru', phone: '+7 922 000-00-04', color: '#a8741a' }
    ];
    db.users = demoUsers;
    const works = [
      ['Демонтаж обоев', 'м²', 90, 'Демонтаж'], ['Демонтаж стяжки', 'м²', 350, 'Демонтаж'],
      ['Грунтовка стен', 'м²', 60, 'Подготовка'], ['Штукатурка по маякам', 'м²', 550, 'Черновые'],
      ['Шпатлёвка под обои', 'м²', 320, 'Черновые'], ['Шлифовка стен', 'м²', 90, 'Черновые'],
      ['Стяжка пола до 50 мм', 'м²', 650, 'Черновые'], ['Гидроизоляция санузла', 'м²', 400, 'Черновые'],
      ['Укладка плитки', 'м²', 1600, 'Чистовые'], ['Укладка ламината', 'м²', 450, 'Чистовые'],
      ['Поклейка обоев', 'м²', 380, 'Чистовые'], ['Покраска стен в 2 слоя', 'м²', 350, 'Чистовые'],
      ['Монтаж ГКЛ на каркасе', 'м²', 750, 'Черновые'], ['Установка двери', 'шт', 5500, 'Чистовые'],
      ['Разводка электрики (точка)', 'шт', 1200, 'Инженерия'], ['Замена труб (линия)', 'шт', 4500, 'Инженерия'],
      ['Установка розетки/выключателя', 'шт', 450, 'Инженерия'], ['Монтаж натяжного потолка', 'м²', 700, 'Чистовые'],
      ['Установка плинтуса', 'м.п.', 250, 'Чистовые'], ['Вывоз мусора', 'рейс', 6000, 'Демонтаж']
    ];
    db.works = works.map(w => ({ id: uid('w'), name: w[0], unit: w[1], price: w[2], cat: w[3] }));
    const mats = [
      ['Грунт глубокого проникновения 10 л', 'кан', 950], ['Штукатурка гипсовая 30 кг', 'меш', 520],
      ['Шпатлёвка финишная 20 кг', 'меш', 980], ['Смесь для стяжки М300 40 кг', 'меш', 420],
      ['Краска интерьерная 9 л', 'бан', 3900], ['Обои флизелиновые 1.06×10', 'рул', 2800],
      ['Плитка керамогранит 600×600', 'м²', 2200], ['Клей плиточный 25 кг', 'меш', 620],
      ['Ламинат 33 класс', 'м²', 1650], ['Подложка 2 мм', 'м²', 120],
      ['ГКЛ 12.5 мм 2500×1200', 'лист', 780], ['Профиль ПН 60×27 3 м', 'шт', 340],
      ['Кабель ВВГнг 3×2.5', 'м', 145], ['Труба ПП 20 мм', 'м', 95],
      ['Розетка с/у белая', 'шт', 380], ['Дверь межкомнатная ПО', 'шт', 14500],
      ['Плинтус МДФ 2.2 м', 'шт', 650], ['Гидроизоляция обмазочная 20 кг', 'вед', 2100]
    ];
    db.materials = mats.map(m => ({ id: uid('m'), name: m[0], unit: m[1], price: m[2] }));
    const clients = [
      { id: 'c1', name: 'Екатерина Морозова', phone: '+7 912 345-67-01', email: 'morozova@mail.ru', src: 'Авито' },
      { id: 'c2', name: 'Сергей и Ольга Лебедевы', phone: '+7 912 345-67-02', email: 'lebedev@mail.ru', src: 'Рекомендация' },
      { id: 'c3', name: 'Антон Гарифоров', phone: '+7 912 345-67-03', email: 'garifov@yandex.ru', src: '2ГИС' },
      { id: 'c4', name: 'Наталья Вешнякова', phone: '+7 912 345-67-04', email: '', src: 'Сайт' }
    ];
    db.clients = clients;
    const t = today();
    const obj = (num, name, client, stage, sum, paid, days) => ({
      id: uid('o'), num, name, clientId: client.id, clientName: client.name, address: name,
      stage, sum, paid, createdAt: addDays(t, -45), deadline: addDays(t, days),
      foremanId: 'u3', managerId: 'u2', comment: '', rooms: [], pays: [], docs: [], reports: [], photos: [], history: []
    });
    const o1 = obj('ДМ-0141', 'ЖК «Академический», 12-304 · 64 м²', clients[0], 'rough', 1180000, 400000, 24);
    const o2 = obj('ДМ-0142', 'ул. Малышева, 51 · 42 м²', clients[1], 'clean', 780000, 700000, 5);
    const o3 = obj('ДМ-0143', 'ЖК «Соболев», 7-88 · 87 м²', clients[2], 'estimate', 1650000, 0, 75);
    const o4 = obj('ДМ-0144', 'ул. Вайнера, 9 · 55 м²', clients[3], 'measure', 0, 0, 90);
    o1.rooms = [{ id: uid('r'), name: 'Кухня-гостиная', a: 7.2, b: 4.1, h: 2.7, lines: [] }];
    const room = o1.rooms[0];
    const addLine = (workName, q) => {
      const w = db.works.find(x => x.name === workName);
      room.lines.push({ id: uid('l'), kind: 'work', refId: w.id, name: w.name, unit: w.unit, price: w.price, qty: q, amount: round2(q * w.price) });
    };
    addLine('Штукатурка по маякам', 74); addLine('Шпатлёвка под обои', 74); addLine('Стяжка пола до 50 мм', 29.5);
    o1.pays = [{ id: uid('p'), date: addDays(t, -20), kind: 'in', sum: 400000, note: 'Аванс по договору' }];
    o2.pays = [{ id: uid('p'), date: addDays(t, -10), kind: 'in', sum: 700000, note: 'Оплата этапов 1–3' }];
    db.objects = [o1, o2, o3, o4];
    db.tasks = [
      { id: uid('t'), title: 'Согласовать плитку для санузла', objId: o1.id, assignee: 'u2', due: addDays(t, 1), done: false, prior: 'high' },
      { id: uid('t'), title: 'Заказать шпатлёвку — 12 мешков', objId: o1.id, assignee: 'u3', due: t, done: false, prior: 'mid' },
      { id: uid('t'), title: 'Отправить смету заказчику', objId: o3.id, assignee: 'u2', due: addDays(t, -1), done: false, prior: 'high' },
      { id: uid('t'), title: 'Фотоотчёт чистовой отделки', objId: o2.id, assignee: 'u3', due: addDays(t, 2), done: false, prior: 'mid' },
      { id: uid('t'), title: 'Выезд на замер', objId: o4.id, assignee: 'u3', due: addDays(t, 3), done: false, prior: 'mid' }
    ];
    db.stock = [
      { id: uid('s'), date: addDays(t, -6), mat: db.materials[0].id, kind: 'in', qty: 4, price: 950, total: 3800, objId: o1.id, note: 'Закупка по объекту' },
      { id: uid('s'), date: addDays(t, -2), mat: db.materials[0].id, kind: 'out', qty: 2, objId: o1.id, note: 'Выдача прорабу' }
    ];
    db.general = [{ id: uid('p'), date: addDays(t, -15), kind: 'out', sum: 60000, cat: 'Аренда офиса', note: 'Аренда за месяц' }];
    db.salaryRules = [{ id: uid('sr'), userId: 'u3', kind: 'percent', base: 5, advance: 30000 }, { id: uid('sr'), userId: 'u4', kind: 'fixed', base: 4500, advance: 20000 }];
    db.chats = [{ id: 'general', name: 'Общий чат', msgs: [
      { id: uid('cm'), userId: 'u2', name: 'Мария Соколова', text: 'Коллеги, доброе утро! По Академическому сегодня привозят штукатурку.', ts: Date.now() - 3600e3 * 5 },
      { id: uid('cm'), userId: 'u3', name: 'Игорь Прохоров', text: 'Принял, встречу машину после 12:00.', ts: Date.now() - 3600e3 * 4 }
    ] }];
    db.reviews = [
      { id: uid('rv'), name: 'Екатерина М.', text: 'Ремонт двушки под ключ за 2,5 месяца. Смета не выросла ни на рубль, прораб присылал фото каждый вечер.', rating: 5, obj: 'ЖК «Академический»' },
      { id: uid('rv'), name: 'Сергей Л.', text: 'Понравилось, что все этапы видны в личном кабинете. Оплачивали поэтапно, без сюрпризов.', rating: 5, obj: 'ул. Малышева' },
      { id: 'demo-rv3', name: 'Антон Г.', text: 'Сделали черновую и электрику за месяц. Бригада аккуратная, мусор вывозили сразу.', rating: 4, obj: 'ЖК «Соболев»' }
    ];
    db.settings.landingReviews = db.reviews.map(r => r.id);
    return db;
  }

  /* ---------- Экспорт ---------- */
  window.CRM = {
    uid, round2, today, addDays, asLocalDate, dateISO, monthISO, shiftMonth, nnum,
    STAGES, ROLES, calculators, store, seedDemo,
    stockBalance, stockSummary, cashLedger,
    version: 'f5fix001'
  };
})();
