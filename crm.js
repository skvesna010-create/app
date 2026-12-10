/* Домилия Про — чистая логика CRM: телефоны, поиск, дубли, «требуют внимания», сводка клиента, права.
   Без DOM и без состояния: используется app.js в браузере (глобальный CRM) и тестами в Node (module.exports). */
(function(root, factory){ if (typeof module === 'object' && module.exports) module.exports = factory(); else root.CRM = factory(); })(typeof self !== 'undefined' ? self : this, function(){
  'use strict';

  /* ---------- телефон ---------- */
  // только цифры, ведущая 8 → 7 (как принято в России)
  function digits(p){ return String(p || '').replace(/\D/g, '').replace(/^8/, '7'); }
  // канонический ключ для сравнения номеров: последние 10 цифр, если номер похож на полный
  function phoneKey(p){ var d = digits(p); return d.length >= 10 ? d.slice(-10) : ''; }

  /* ---------- поиск клиентов ---------- */
  function normTxt(s){ return String(s || '').toLowerCase().replace(/ё/g, 'е'); }
  // всё, по чему ищем текстом: имя, почта, адреса, реквизиты и номера документов
  function clientHay(c){ return normTxt([c.name, c.email, c.addr, c.addrJ, c.org, c.inn, c.ogrn, c.kpp, c.pass, c.note].join(' ')); }
  // совпадение клиента с запросом: подстрока по текстовым полям ИЛИ по цифрам телефона (от 4 цифр)
  function clientMatch(c, q){
    q = normTxt(q).trim(); if (!q) return true;
    if (clientHay(c).indexOf(q) > -1) return true;
    var dq = digits(q); return dq.length >= 4 && digits(c.phone).indexOf(dq) > -1;
  }
  function searchClients(clients, q){ return (clients || []).filter(function(c){ return clientMatch(c, q); }); }

  /* совпадение произвольной строки с запросом: все слова запроса подстрокой ИЛИ телефон по цифрам
     (с нормализацией 8→7, чтобы «8 900…» находило «+7 900…» и наоборот) */
  function hayMatch(hay, q){
    var t = normTxt(q).trim(); if (!t) return false;
    var hs = normTxt(hay);
    if (t.split(/\s+/).every(function(x){ return hs.indexOf(x) > -1; })) return true;
    var dg = digits(q); return dg.length > 3 && digits(hay).indexOf(dg) > -1;
  }

  /* ---------- дубли (только обнаружение, ничего не объединяет и не удаляет) ---------- */
  function dupGroups(clients){
    var G = {}, order = [];
    (clients || []).forEach(function(c){ var k = phoneKey(c.phone); if (!k) return; if (!G[k]){ G[k] = []; order.push(k); } G[k].push(c); });
    return order.filter(function(k){ return G[k].length > 1; }).map(function(k){ return G[k]; });
  }

  /* ---------- «требуют внимания»: заявки ----------
     deals — заявки; o — колбэки приложения:
       today 'YYYY-MM-DD'; kindOf(d) → ''|'won'|'lost'; firstOf(d) → заявка на первом этапе воронки;
       rotOf(d) → норма дней на этапе (0 — без нормы); openOf(d) → число открытых дел; daysOf(d) → дней на этапе; nameOf(d) → имя клиента.
     Возвращает [{grp, sev:'r'|'y', icon, arg, text}] — grp: nomgr|late|today|nonext|stalled. */
  function attnDeals(deals, o){
    var A = [], td = o.today;
    (deals || []).forEach(function(d){
      if (d.junk) return;
      if (o.kindOf(d)) return; // договор и отказ не тревожат
      var nm = o.nameOf(d) || 'без имени', first = o.firstOf(d);
      if (first && !d.mgr) A.push({ grp:'nomgr', sev:'r', icon:'users', arg:d.id, text:'Новая заявка без ответственного: ' + nm });
      if (!first && !o.openOf(d)){
        if (d.next && d.next <= td) A.push({ grp:d.next < td ? 'late' : 'today', sev:d.next < td ? 'r' : 'y', icon:'funnel', arg:d.id, text:(d.next < td ? 'Просрочено: ' : 'Сегодня: ') + (d.todo || 'связаться') + ' — ' + nm });
        else if (!d.next) A.push({ grp:'nonext', sev:'y', icon:'funnel', arg:d.id, text:'Нет следующего шага по заявке: ' + nm });
      }
      var rot = +o.rotOf(d) || 0, days = o.daysOf(d);
      if (rot > 0 && days > rot) A.push({ grp:'stalled', sev:'y', icon:'alert', arg:d.id, text:'Без движения ' + days + ' дн. (норма ' + rot + '): ' + nm });
    });
    return A;
  }

  /* ---------- сводка по клиенту: ответственный, следующий контакт, открытые дела ----------
     isFinal(d) → заявка завершена (договор/отказ); today — для подсчёта просрочек. */
  function clientSummary(c, deals, tasks, isFinal, today){
    deals = deals || []; tasks = tasks || [];
    var act = deals.filter(function(d){ return !isFinal(d); });
    var byNew = function(a, b){ var x = String(a.at || ''), y = String(b.at || ''); return x < y ? 1 : x > y ? -1 : 0; };
    var pool = (act.length ? act : deals).slice().sort(byNew), respId = '';
    for (var i = 0; i < pool.length; i++){ if (pool[i].mgr){ respId = pool[i].mgr; break; } }
    var ids = {}; deals.forEach(function(d){ ids[d.id] = true; });
    var next = null;
    act.forEach(function(d){ if (d.next && (!next || d.next < next.due)) next = { due:d.next, title:d.todo || 'связаться', did:d.id }; });
    var open = 0, late = 0;
    deals.forEach(function(d){ (d.tasks || []).forEach(function(t){ if (t.done) return; open++; if (today && t.due && t.due < today) late++; }); });
    tasks.forEach(function(t){ if (t.done || !t.did || !ids[t.did]) return; open++; if (today && t.due && t.due < today) late++; });
    return { deals:deals, active:act, activeId:act.length ? act[0].id : '', respId:respId, next:next, openTasks:open, lateTasks:late };
  }

  /* ---------- лента клиента: комментарии клиента + история всех его заявок ---------- */
  function clientFeed(c, deals, cap){
    var L = [];
    ((c && c.hist) || []).forEach(function(x){ L.push({ at:x.at, t:x.t, src:'' }); });
    (deals || []).forEach(function(d){ (d.hist || []).forEach(function(x){ L.push({ at:x.at, t:x.t, src:d.id }); }); });
    L.sort(function(a, b){ return a.at < b.at ? 1 : a.at > b.at ? -1 : 0; });
    return L.slice(0, cap || 30);
  }

  /* ---------- права: видит ли сотрудник заявку ----------
     l — уровень права crm ('all'|true|'own'|false), meId — id сотрудника, d — заявка,
     o — связанный объект (или null), mineO — объект закреплён за сотрудником. */
  function seeDeal(l, meId, d, o, mineO){
    if (l === 'all' || l === true) return true;
    if (l !== 'own') return false;
    return d.mgr === meId || !!(o && mineO);
  }

  /* Клиент доступен владельцу карточки или по уже видимой заявке/объекту.
     Списки и прямые ссылки используют одно правило; legacy-карточки без связей не открываются всем менеджерам. */
  function seeClient(l, meId, c, visibleDeals, visibleObjects){
    if (!c) return false;
    if (l === 'all' || l === true) return true;
    if (l !== 'own') return false;
    if (c.createdBy && c.createdBy === meId) return true;
    return (visibleDeals || []).some(function(d){ return d && d.cid === c.id; }) ||
      (visibleObjects || []).some(function(o){ return o && o.cid === c.id; });
  }

  /* ---------- защита от дублей: существующий клиент по телефону/email (только поиск) ---------- */
  function findClientByContacts(clients, q){
    q = q || {};
    var k = phoneKey(q.phone), em = normTxt(q.email).trim(), out = [];
    (clients || []).forEach(function(c){
      var why = [];
      if (k && phoneKey(c.phone) === k) why.push('phone');
      if (em && normTxt(c.email).trim() === em) why.push('email');
      if (why.length) out.push({ c:c, why:why });
    });
    return out;
  }

  /* ---------- строка этапов заказа: обращение → клиент → заявка → объект → смета → договор → оплата → работы ----------
     d — заявка, c — клиент, ob — связанный объект (или null), calc — {total, inc} (или null),
     isFirst(d) — заявка ещё на первом этапе воронки.
     Возвращает {steps:[{k,label,state,view,arg}], current, lost}; state: done|cur|todo. */
  function orderSteps(d, c, ob, calc, isFirst){
    var lost = d.junk ? 'Не целевая' : (d.stage === 'Отказ' ? 'Отказ' : '');
    var hasObj = !!(ob && d.oid), inc = calc ? +calc.inc || 0 : 0;
    var sent = hasObj && ['Отправлена', 'Утверждена', 'В работе', 'Сдан'].indexOf(ob.status) > -1;
    var dogovor = hasObj && !!(ob.contractAt || ob.approved || ob.status === 'В работе' || ob.status === 'Сдан');
    var done = {
      lead: true,
      client: !!(c && c.phone),
      deal: hasObj || !isFirst(d),
      obj: hasObj,
      smeta: sent,
      dogovor: dogovor,
      oplata: hasObj && inc > 0,
      raboty: hasObj && ob.status === 'Сдан'
    };
    var DEF = [
      ['lead', 'Обращение', 'deal', d.id],
      ['client', 'Клиент', 'client', d.cid],
      ['deal', 'Заявка', 'deal', d.id],
      ['obj', 'Объект', hasObj ? 'obj' : 'deal', hasObj ? ob.id : d.id],
      ['smeta', 'Смета', 'obj', hasObj ? ob.id + '|smeta' : ''],
      ['dogovor', 'Договор', 'obj', hasObj ? ob.id + '|docs' : ''],
      ['oplata', 'Оплата', 'obj', hasObj ? ob.id + '|money' : ''],
      ['raboty', 'Работы', 'obj', hasObj ? ob.id + '|money' : '']
    ];
    var cur = '';
    if (!lost) for (var i = 0; i < DEF.length; i++){ if (!done[DEF[i][0]]){ cur = DEF[i][0]; break; } }
    return { steps:DEF.map(function(s){ return { k:s[0], label:s[1], state:done[s[0]] ? 'done' : s[0] === cur ? 'cur' : 'todo', view:s[2], arg:s[3] }; }), current:cur, lost:lost };
  }

  /* ---------- «требуют внимания»: заказ (смета, договор, оплаты, старт работ) ----------
     o: {today, calcOf(ob)→{inc,total}, dealOf(ob)→заявка|null, daysOf(d)→дней на этапе, rotOf(d)→норма дней (0 — без нормы)}.
     Предупреждает только по существующим данным: без нормы этапа или без утверждения — молчит. */
  function attnOrders(objs, o){
    var A = [];
    (objs || []).forEach(function(ob){
      if (ob.status === 'Сдан' || ob.status === 'Отказ') return;
      var d = o.dealOf(ob), nm = (ob.name || 'Объект') + (ob.num ? ' (№' + ob.num + ')' : '');
      var C = o.calcOf(ob) || {};
      if (ob.status === 'Отправлена' && d){
        var rot = +o.rotOf(d) || 0, days = o.daysOf(d);
        if (rot > 0 && days > rot) A.push({ grp:'order', sev:'y', icon:'pdf', text:'Смета без движения ' + days + ' дн. (норма ' + rot + '): ' + nm, dealId:d.id, objId:ob.id });
      }
      if (ob.approved && !(+C.inc > 0) && String(ob.approved.at || '') < o.today)
        A.push({ grp:'order', sev:'y', icon:'coin', text:'Договор подписан, оплат пока нет: ' + nm, dealId:d && d.id, objId:ob.id });
      if (ob.status === 'Утверждена' && +C.inc > 0)
        A.push({ grp:'order', sev:'y', icon:'hard', text:'Оплата получена, работы не начаты: ' + nm, dealId:d && d.id, objId:ob.id });
    });
    return A;
  }

  /* ---------- автоправила этапов: план действий без побочных эффектов ----------
     Правила с флагом off пропускаются. Автозадачи (task/task2) не дублируются:
     если открытая задача с тем же ключом уже есть (ctx.open), действие пропускается.
     Ключ включает этап, поэтому одинаковый текст на разных этапах — разные задачи. */
  function ruleKey(r){ return [r.act, r.text || '', +r.days || 0, r.who || ''].join('|'); }
  function planRules(rules, ctx){
    ctx = ctx || {}; var open = ctx.open || {}, stage = ctx.stage || '', out = [];
    (rules || []).forEach(function(r){
      if (!r || r.off) return;
      var k = stage + '|' + ruleKey(r);
      if ((r.act === 'task' || r.act === 'task2') && open[k]) return;
      out.push({ act:r.act, text:r.text || '', days:+r.days || 0, who:r.who || '', key:k });
    });
    return out;
  }

  /* ---------- напоминания для колокольчика (вычисляются из живых данных, не хранятся) ----------
     tasks: [{due, done, who, title, did}], deals: [{id, next, todo, mgr, name}].
     o: {today, me, boss, fdate}. Просроченное и сегодняшнее; чужое — только руководителю. */
  function reminders(tasks, deals, o){
    var out = [], fd = o.fdate || function(x){ return x; };
    (tasks || []).forEach(function(t){
      if (!t || t.done || !t.due) return;
      if (!o.boss && t.who !== o.me) return;
      if (t.due < o.today) out.push({ sev:'r', icon:'cal', text:'Просрочено: ' + t.title + ' (' + fd(t.due) + ')', view:t.did ? 'deal' : 'cal', arg:t.did || t.due });
      else if (t.due === o.today) out.push({ sev:'y', icon:'cal', text:'Сегодня: ' + t.title, view:t.did ? 'deal' : 'cal', arg:t.did || t.due });
    });
    (deals || []).forEach(function(d){
      if (!d || !d.next) return;
      if (!o.boss && d.mgr !== o.me) return;
      if (d.next < o.today) out.push({ sev:'r', icon:'phone', text:'Просрочен следующий шаг: ' + (d.todo || 'связаться') + ' — ' + d.name, view:'deal', arg:d.id });
      else if (d.next === o.today) out.push({ sev:'y', icon:'phone', text:'Следующий шаг сегодня: ' + (d.todo || 'связаться') + ' — ' + d.name, view:'deal', arg:d.id });
    });
    return out;
  }

  /* ---------- защита формы от случайного закрытия ----------
     Сравнение снимков полей: before — при открытии (или после сохранения), now — текущее.
     Элементы [тип, значение]; checkbox/radio хранят boolean. Новые пустые поля не считаются изменением. */
  /* Быстрый приём обращения: чистые данные и понятные ошибки без побочных эффектов. */
  function intake(data, today){
    data = data || {}; var clean = {}, errors = [];
    ['name', 'phone', 'email', 'addr', 'src', 'what', 'area', 'next', 'todo', 'measure', 'notes'].forEach(function(k){ clean[k] = String(data[k] == null ? '' : data[k]).trim(); });
    if (!clean.name) errors.push('Укажите имя клиента');
    if (!phoneKey(clean.phone)) errors.push('Укажите полный телефон клиента');
    if (clean.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clean.email)) errors.push('Проверьте адрес электронной почты');
    if (clean.measure && !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(clean.measure)) errors.push('Проверьте дату и время замера');
    clean.next = clean.measure ? clean.measure.slice(0, 10) : clean.next || String(today || '');
    clean.todo = clean.measure && (!clean.todo || clean.todo === 'Перезвонить') ? 'Провести замер' : clean.todo || 'Перезвонить';
    return { ok:!errors.length, errors:errors, data:clean };
  }

  /* Сводка списка объектов и контрольные признаки строк сметы. Только вычисления, данных не меняют. */
  function objectsSummary(items){
    var out = { count:0, total:0, received:0, debt:0, profit:0 };
    (items || []).forEach(function(x){
      if (!x) return;
      var total = +x.total || 0, received = +x.received || 0;
      out.count++;
      out.total += total;
      out.received += received;
      out.debt += Math.max(0, total - received);
      out.profit += +x.profit || 0;
    });
    return out;
  }

  function estimateAudit(rooms){
    var out = { lines:0, done:0, noPrice:[], noWho:[], notDone:[], doneIds:[] };
    (rooms || []).forEach(function(r){ (r.lines || []).forEach(function(l){
      if (!l) return;
      out.lines++;
      if (l.done){ out.done++; out.doneIds.push(l.id); } else out.notDone.push(l.id);
      if (!(+l.price > 0)) out.noPrice.push(l.id);
      if (!l.ty && !l.who) out.noWho.push(l.id);
    }); });
    return out;
  }

  /* Разделы сметы — дополнительная классификация строк. Помещения остаются источником объёмов. */
  function estimateSectionName(line, sections, works){
    line = line || {}; var defs = sections || [], ws = works || [], i;
    if (line.secId) for (i = 0; i < defs.length; i++) if (defs[i] && defs[i].id === line.secId && String(defs[i].name || '').trim()) return String(defs[i].name).trim();
    if (String(line.secName || '').trim()) return String(line.secName).trim();
    if (String(line.secId || '').indexOf('cat:') === 0) return String(line.secId).slice(4) || 'Прочее';
    if (line.secId === 'other') return 'Прочее';
    for (i = 0; i < ws.length; i++) if (ws[i] && ws[i].id === line.wid) return String(ws[i].sec || '').trim() || 'Прочее';
    return 'Прочее';
  }

  function estimateSections(rooms, sections, works){
    var defs = (sections || []).filter(function(s){ return s && s.id && String(s.name || '').trim(); }), out = [], by = {};
    function add(id, name, custom){
      var key = String(id || 'other');
      if (by[key]) return by[key];
      var s = { id:key, name:String(name || 'Прочее').trim() || 'Прочее', custom:!!custom, count:0, done:0, items:[] };
      by[key] = s; out.push(s); return s;
    }
    defs.forEach(function(d){ add(d.id, d.name, true); });
    (rooms || []).forEach(function(r){ (r.lines || []).forEach(function(l){
      if (!l) return;
      var name = estimateSectionName(l, defs, works), id = l.secId || '', custom = null;
      for (var i = 0; i < defs.length; i++) if (defs[i].id === id || (!id && defs[i].name === name)){ custom = defs[i]; break; }
      if (custom) id = custom.id;
      else if (!id) id = l.secName ? 'custom:' + name : name === 'Прочее' && !(works || []).some(function(w){ return w && w.id === l.wid && w.sec === name; }) ? 'other' : 'cat:' + name;
      var s = add(id, name, id !== 'other' && String(id).indexOf('cat:') !== 0);
      s.count++; if (l.done) s.done++;
      s.items.push({ roomId:r.id || '', lineId:l.id || '' });
    }); });
    return out;
  }

  function fieldsChanged(before, now){
    var n = Math.min(before.length, now.length), i;
    for (i = 0; i < n; i++) if (String(before[i][1]) !== String(now[i][1])) return true;
    if (before.length > now.length) return true;
    for (i = before.length; i < now.length; i++){ var v = now[i][1]; if (v !== '' && v !== false && v != null) return true; }
    return false;
  }

  /* Календарные даты принадлежат пользователю, а не UTC. Timestamp по-прежнему хранится в ISO. */
  function asLocalDate(d){
    if (d == null) return new Date();
    if (Object.prototype.toString.call(d) === '[object Date]') return d;
    if (typeof d === 'string'){
      var m = d.match(/^(\d{4})-(\d{2})-(\d{2})/);
      if (m) return new Date(+m[1], +m[2] - 1, +m[3], 12);
    }
    return new Date(d);
  }
  function dateISO(d){
    if (typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d)) return d;
    var x = asLocalDate(d); if (isNaN(x.getTime())) return '';
    return x.getFullYear() + '-' + ('0' + (x.getMonth() + 1)).slice(-2) + '-' + ('0' + x.getDate()).slice(-2);
  }
  function monthISO(d){ return dateISO(d).slice(0, 7); }
  function isDateISO(d){
    var s = String(d || '');
    return /^\d{4}-\d{2}-\d{2}$/.test(s) && dateISO(asLocalDate(s)) === s;
  }
  function positiveAmount(value){ var n = +value; return isFinite(n) && n > 0; }
  function addDays(d, n){ var x = asLocalDate(d); x.setDate(x.getDate() + (+n || 0)); return dateISO(x); }
  function shiftMonth(d, n){
    var x = asLocalDate(d); return monthISO(new Date(x.getFullYear(), x.getMonth() + (+n || 0), 1, 12));
  }

  /* ---------- материалы сметы ----------
     Материалы в смету попадают только явно: вручную или подбором по нормам расхода работы.
     Строка материала: { id, mid (материал справочника), q (количество), lid (строка работы или '') }. */
  function roundUp2(n){ return Math.ceil((+n || 0) * 100 - 1e-9) / 100; }
  function materialSuggestions(workQty, norms, taken){
    var have = {}; (taken || []).forEach(function(m){ have[m] = true; });
    return (norms || []).filter(function(n){ return n && n[0] && +n[1] > 0 && !have[n[0]]; })
      .map(function(n){ return { mid:n[0], k:+n[1], q:roundUp2((+workQty || 0) * +n[1]) }; })
      .filter(function(x){ return x.q > 0; });
  }
  /* количество строки материала: по норме от объёма своей работы (k) или вручную (q);
     материал, привязанный к удалённой работе, не считается */
  function materialQty(m, lineQty){
    if (!m) return 0; var lq = lineQty || {};
    if (m.lid){ if (!Object.prototype.hasOwnProperty.call(lq, m.lid)) return 0; if (m.k != null && m.k !== '') return (+lq[m.lid] || 0) * (+m.k || 0); }
    return +m.q || 0;
  }
  function materialTotals(lines, lineQty){
    var t = {};
    (lines || []).forEach(function(m){ if (!m || !m.mid) return; var q = materialQty(m, lineQty); if (!(q > 0)) return; t[m.mid] = (t[m.mid] || 0) + q; });
    Object.keys(t).forEach(function(k){ t[k] = roundUp2(t[k]); });
    return t;
  }


  /* ---------- поиск работ в справочнике ----------
     Понимает окончания («ламинат» = «ламината»), порядок слов не важен.
     Выше: совпадение в начале слова и в начале названия, частые у компании работы, короткие названия. */
  function stemRu(t){ t = String(t || '').toLowerCase().replace(/ё/g, 'е').replace(/[^a-zа-я0-9]/g, '');
    if (t.length >= 7) return t.slice(0, t.length - 2);
    for (var k = 0; k < 2 && t.length > 3 && /[аеиоуыэюяьй]$/.test(t); k++) t = t.slice(0, -1);
    return t; }
  var PLACES = ['лодж', 'балкон', 'санузл', 'ванн', 'туалет', 'кухн', 'душ', 'фасад', 'лестниц', 'гараж'];
  var VERB_UP = /^(укладка|монтаж|установка|поклейка|устройство|окраска|шпаклевание|штукатурка|грунтование|прокладка|сборка)/, VERB_DOWN = /^(демонтаж|снятие|замена|ремонт|очистка|мойка|слив|разборка|вывоз|локальн)/;
  function rankWorks(query, works, pop, limit, ctx, soft){
    var q = String(query || '').toLowerCase().replace(/ё/g, 'е').trim(); if (!q) return [];
    var stems = q.split(/[\s,.;:()\-\/]+/).filter(Boolean).map(stemRu).filter(Boolean); if (!stems.length) return [];
    pop = pop || {}; var out = [], cx = (q + ' ' + String(ctx || '')).toLowerCase().replace(/ё/g, 'е');
    var away = PLACES.filter(function(p){ return cx.indexOf(p) < 0; });
    (works || []).forEach(function(w){
      var name = String(w.name || '').toLowerCase().replace(/ё/g, 'е'), sec = String(w.sec || '').toLowerCase().replace(/ё/g, 'е'), score = 0;
      if (name === q){ out.push({ w:w, s:-1e6 }); return; }
      for (var i = 0; i < stems.length; i++){
        var st = stems[i], at = name.indexOf(st);
        if (at < 0){ if (sec.indexOf(st) > -1){ score += 40; continue; } if (soft){ score += 15; continue; } return; }
        var wordStart = at === 0 || /[^a-zа-я0-9]/.test(name.charAt(at - 1));
        score += (wordStart ? 0 : 25) + Math.min(at, 60) * 0.3;
      }
      if (name.indexOf(q) === 0) score -= 30;
      if (VERB_UP.test(name)) score -= 8; else if (VERB_DOWN.test(name) && !VERB_DOWN.test(q)) score += 10;
      for (var j = 0; j < away.length; j++) if (name.indexOf(away[j]) > -1){ score += 35; break; }
      score += name.length * 0.08 - Math.min(+pop[w.id] || 0, 30) * 3;
      out.push({ w:w, s:score });
    });
    out.sort(function(a, b){ return a.s - b.s || String(a.w.name).length - String(b.w.name).length; });
    return out.slice(0, limit || 8).map(function(x){ return x.w; });
  }

  /* ---------- объединение правок двух устройств ----------
     base — версия, которую оба видели последней (может быть неизвестна), mine — моя, theirs — с сервера.
     Объекты сливаются по полям, списки с id — по элементам (строки сметы, оплаты, помещения),
     одно и то же поле поменяли оба — остаётся моё (последнее). Без base ничего не удаляется. */
  function same(a, b){ return JSON.stringify(a) === JSON.stringify(b); }
  function isPlain(x){ return x && typeof x === 'object' && !Array.isArray(x); }
  function idList(a){ return Array.isArray(a) && a.length > 0 && a.every(function(x){ return isPlain(x) && x.id != null; }); }
  function merge3(base, mine, theirs){
    var nb = base === undefined;
    if (same(mine, theirs)) return mine;
    if (!nb && same(mine, base)) return theirs;
    if (!nb && same(theirs, base)) return mine;
    if (isPlain(mine) && isPlain(theirs)){
      var out = {}, keys = {}; [mine, theirs, isPlain(base) ? base : {}].forEach(function(o){ Object.keys(o).forEach(function(k){ keys[k] = 1; }); });
      Object.keys(keys).forEach(function(k){
        var b = isPlain(base) ? base[k] : undefined, inM = k in mine, inT = k in theirs;
        if (inM && inT){ var v = merge3(nb ? undefined : b, mine[k], theirs[k]); if (v !== undefined) out[k] = v; return; }
        if (nb){ out[k] = inM ? mine[k] : theirs[k]; return; }
        var inB = isPlain(base) && k in base;
        if (inM && !inT){ if (!inB || !same(mine[k], b)) out[k] = mine[k]; return; }     /* удалили у них: оставляем, если я менял */
        if (inT && !inM){ if (!inB || !same(theirs[k], b)) out[k] = theirs[k]; return; }
      });
      return out;
    }
    if ((idList(mine) || !mine || !mine.length) && (idList(theirs) || !theirs || !theirs.length) && Array.isArray(mine) && Array.isArray(theirs)){
      var B = {}, M = {}, T = {}; (idList(base) ? base : []).forEach(function(x){ B[x.id] = x; }); mine.forEach(function(x){ M[x.id] = x; }); theirs.forEach(function(x){ T[x.id] = x; });
      var res = [], used = {};
      function take(id){ if (used[id]) return; used[id] = 1; var b = B[id], m = M[id], t = T[id];
        if (m && t){ res.push(merge3(nb ? undefined : b, m, t)); return; }
        if (m && !t){ if (nb || !b || !same(m, b)) res.push(m); return; }   /* у них удалено: оставляем, если я менял или это новое */
        if (t && !m){ if (nb || !b || !same(t, b)) res.push(t); return; } }
      mine.forEach(function(x){ take(x.id); });
      theirs.forEach(function(x, i){ if (used[x.id]) return; var before = -1; for (var j = i - 1; j >= 0; j--){ var pid = theirs[j].id; for (var q = 0; q < res.length; q++) if (res[q].id === pid){ before = q; break; } if (before > -1) break; }
        var n = res.length; take(x.id); if (res.length > n){ var it = res.pop(); res.splice(before + 1, 0, it); } });
      return res;
    }
    return mine;
  }

  function stockBalance(movements){
    var out = {};
    (movements || []).forEach(function(m){ out[m.mid] = (out[m.mid] || 0) + (m.kind === 'in' ? 1 : -1) * (+m.qty || 0); });
    return out;
  }

  /* Средняя фактическая цена остатка. Нулевая цена приёмки не обнуляет уже известную себестоимость. */
  function stockSummary(movements, materials){
    var mats = (materials || []).slice(), byMat = {}, state = {}, order = [];
    mats.forEach(function(m){ byMat[m.id] = m; order.push(m.id); });
    (movements || []).forEach(function(m){ if (!byMat[m.mid]){ byMat[m.mid] = { id:m.mid, name:'Материал недоступен', unit:'', price:0, missing:true }; order.push(m.mid); } });
    order.forEach(function(id){ state[id] = { qty:0, cost:0 }; });
    (movements || []).map(function(m, i){ return { m:m, i:i }; }).sort(function(a, b){ return String(a.m.d || '').localeCompare(String(b.m.d || '')) || a.i - b.i; }).forEach(function(x){
      var m = x.m, s = state[m.mid]; if (!s) return;
      var q = +m.qty || 0, mat = byMat[m.mid];
      if (m.kind === 'in'){
        var price = +m.price || s.cost || +mat.price || 0, next = s.qty + q;
        if (q > 0 && next > 0) s.cost = Math.max(0, (s.qty * s.cost + q * price) / next);
        else if (!s.cost) s.cost = price;
        s.qty = next;
      } else s.qty -= q;
    });
    var items = order.map(function(id){
      var m = byMat[id], s = state[id], min = +m.min || 0;
      return { material:m, id:id, balance:s.qty, min:min, cost:s.cost || +m.price || 0, value:s.qty * (s.cost || +m.price || 0), low:min > 0 && s.qty <= min, negative:s.qty < 0 };
    });
    return { items:items, value:items.reduce(function(a, x){ return a + x.value; }, 0), low:items.filter(function(x){ return x.low; }).length,
      negative:items.filter(function(x){ return x.negative; }).length, inStock:items.filter(function(x){ return x.balance > 0; }).length };
  }

  function cashLedger(objects, general){
    var rows = [], seq = 0;
    (objects || []).forEach(function(o){ (o.pays || []).forEach(function(p){ rows.push({ id:p.id || '', d:p.d || '', kind:p.kind || '', cat:p.cat || '', sum:+p.sum || 0, note:p.note || '', who:p.who || '', oid:o.id || '', onum:o.num || '', oname:o.name || '', source:'object', payment:p, object:o, seq:seq++ }); }); });
    (general || []).forEach(function(p){ rows.push({ id:p.id || '', d:p.d || '', kind:p.kind || '', cat:p.cat || '', sum:+p.sum || 0, note:p.note || '', who:p.who || '', oid:'', onum:'', oname:'Общие операции компании', source:'general', payment:p, object:null, seq:seq++ }); });
    return rows.sort(function(a, b){ return String(b.d).localeCompare(String(a.d)) || b.seq - a.seq; });
  }

  /* ---------- ДДС: движение денег по периодам и доли партнёров ----------
     ledger — строки cashLedger; opts: { from, to, step:'week'|'half'|'month', shares:[{ key, name, pct }] }.
     Выплаты партнёрам (статья «Выплата партнёру», who = ключ партнёра) — не расход бизнеса, а распределение прибыли. */
  var DDS_PARTNER = 'Выплата партнёру';
  function ddsGroup(x){
    if (x.kind === 'in') return /^(Оплата клиента|Доплата|Аванс)/.test(x.cat) ? 'Оплаты клиентов' : 'Прочие поступления';
    if (x.cat === DDS_PARTNER) return '';
    if (x.cat === 'Зарплата') return 'Зарплаты';
    if (x.cat === 'Материалы') return 'Материалы';
    if (x.cat === 'Субподряд') return 'Субподряд';
    if (x.cat === 'Агентское вознаграждение') return 'Вознаграждения риелторам и дизайнерам';
    return x.oid ? 'Прочие расходы по объектам' : 'Общие: ' + (x.cat || 'Прочее');
  }
  function isoD(d){ return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
  function ddsPeriodOf(d, step){
    var t = new Date(d + 'T12:00:00'), y = t.getFullYear(), m = t.getMonth();
    if (step === 'week'){ var mon = new Date(t); mon.setDate(t.getDate() - ((t.getDay() + 6) % 7)); var sun = new Date(mon); sun.setDate(mon.getDate() + 6); return { key:isoD(mon), from:isoD(mon), to:isoD(sun) }; }
    if (step === 'half'){ var first = t.getDate() <= 15, last = new Date(y, m + 1, 0).getDate(); return { key:isoD(new Date(y, m, first ? 1 : 16)), from:isoD(new Date(y, m, first ? 1 : 16)), to:isoD(new Date(y, m, first ? 15 : last)) }; }
    return { key:isoD(new Date(y, m, 1)), from:isoD(new Date(y, m, 1)), to:isoD(new Date(y, m + 1, 0)) };
  }
  function ddsReport(ledger, opts){
    opts = opts || {}; var step = opts.step || 'month', from = opts.from || '', to = opts.to || '9999-12-31';
    var shares = (opts.shares || []).filter(function(s){ return s && s.key && +s.pct > 0; });
    var P = {}, open = 0, T = { inc:0, out:0, profit:0, draw:0, groupsIn:{}, groupsOut:{}, drawBy:{} }, allProfit = 0, allDraw = {};
    (ledger || []).forEach(function(x){
      var sum = +x.sum || 0, d = String(x.d || ''); if (!sum || !/^\d{4}-\d{2}-\d{2}$/.test(d)) return;
      var sign = x.kind === 'in' ? 1 : -1, g = ddsGroup(x), draw = !g;
      if (draw) allDraw[x.who || 'owner'] = (allDraw[x.who || 'owner'] || 0) + sum; else allProfit += sign * sum;
      if (d < from){ open += sign * sum; return; }
      if (d > to) return;
      var pr = ddsPeriodOf(d, step), b = P[pr.key] || (P[pr.key] = { key:pr.key, from:pr.from, to:pr.to, inc:0, out:0, draw:0, groupsIn:{}, groupsOut:{}, drawBy:{} });
      [b, T].forEach(function(z){
        if (draw){ z.draw += sum; z.drawBy[x.who || 'owner'] = (z.drawBy[x.who || 'owner'] || 0) + sum; }
        else if (sign > 0){ z.inc += sum; z.groupsIn[g] = (z.groupsIn[g] || 0) + sum; }
        else { z.out += sum; z.groupsOut[g] = (z.groupsOut[g] || 0) + sum; }
      });
    });
    /* начисленные зарплаты (opts.earn: [{ d, sum }]) — полная прибыль считается «после всех вычетов»:
       вместо выплаченных за период зарплат вычитаются начисленные (включая ещё не выплаченные) */
    var hasEarn = Array.isArray(opts.earn), allEarn = 0, allSalPaid = 0; T.earn = 0;
    (ledger || []).forEach(function(x){ if (x.kind !== 'in' && ddsGroup(x) === 'Зарплаты') allSalPaid += +x.sum || 0; });
    if (hasEarn) opts.earn.forEach(function(e){ var v = +e.sum || 0, d = String(e.d || ''); if (!v || !/^\d{4}-\d{2}-\d{2}$/.test(d)) return; allEarn += v; if (d < from || d > to) return;
      var pr = ddsPeriodOf(d, step), b = P[pr.key] || (P[pr.key] = { key:pr.key, from:pr.from, to:pr.to, inc:0, out:0, draw:0, groupsIn:{}, groupsOut:{}, drawBy:{} }); b.earn = (b.earn || 0) + v; T.earn += v; });
    var bal = open, periods = Object.keys(P).sort().map(function(k){ var b = P[k]; b.earn = b.earn || 0; b.profit = b.inc - b.out; b.profitFull = b.profit + (b.groupsOut['Зарплаты'] || 0) - b.earn; b.open = bal; bal += b.profit - b.draw; b.close = bal; return b; });
    T.profit = T.inc - T.out; T.open = open; T.close = bal; T.profitFull = T.profit + (T.groupsOut['Зарплаты'] || 0) - T.earn;
    var allFull = allProfit + allSalPaid - allEarn, full = hasEarn && opts.base !== 'cash', baseP = full ? T.profitFull : T.profit, baseAll = full ? allFull : allProfit;
    var pctSum = shares.reduce(function(a, s){ return a + (+s.pct || 0); }, 0) || 100;
    var split = shares.map(function(s){ var k = (+s.pct || 0) / pctSum, part = Math.round(baseP * k), paid = T.drawBy[s.key] || 0, totalPart = Math.round(baseAll * k), totalPaid = allDraw[s.key] || 0;
      return { key:s.key, name:s.name || '', pct:+s.pct, part:part, paid:paid, left:part - paid, totalPart:totalPart, totalPaid:totalPaid, owe:totalPart - totalPaid }; });
    return { periods:periods, total:T, split:split, allProfit:allProfit, allFull:allFull, allEarn:allEarn, allSalPaid:allSalPaid, base:full ? 'full' : 'cash' };
  }

  /* ---------- партнёры (риелторы, дизайнеры): вознаграждение ----------
     rows: [{ oid, total, inc, pct }], pays: [{ oid, sum }]. Вознаграждение копится по мере оплаты клиента:
     earned = pct × оплачено клиентом; по договору = pct × сумма договора; к выплате = earned − выплачено. */
  function agentCalc(rows, pays){
    var paid = {}; (pays || []).forEach(function(p){ var k = p.oid || ''; paid[k] = (paid[k] || 0) + (+p.sum || 0); });
    var T = { total:0, inc:0, plan:0, earned:0, paid:0, due:0 }, L = (rows || []).map(function(r){
      var pct = Math.max(0, +r.pct || 0) / 100, plan = Math.round((+r.total || 0) * pct), earned = Math.round(Math.min(+r.inc || 0, +r.total || +r.inc || 0) * pct), pd = paid[r.oid] || 0;
      var x = { oid:r.oid, pct:+r.pct || 0, total:Math.round(+r.total || 0), inc:Math.round(+r.inc || 0), plan:plan, earned:earned, paid:pd, due:earned - pd };
      T.total += x.total; T.inc += x.inc; T.plan += plan; T.earned += earned; T.paid += pd; return x; });
    var other = paid[''] || 0; T.paid += other; T.due = T.earned - T.paid; T.unlinked = other;
    return { rows:L, total:T };
  }

  /* ---------- этапы оплаты из самой сметы ----------
     Работы раскладываются по технологическому порядку ремонта (по коду и разделу справочника),
     сумма этапа = его работы из сметы; материалы — отдельным платежом перед черновыми работами;
     скидка делится пропорционально. Сумма этапов всегда равна итогу сметы. */
  var PHASES = ['Подготовка и демонтаж', 'Черновые инженерные работы: электрика, сантехника, вентиляция, отопление', 'Черновая отделка: перегородки, штукатурка, стяжка, гидроизоляция, окна',
    'Плиточные и малярные работы', 'Чистовая отделка и монтаж', 'Уборка и сдача объекта'];
  var PH_CODE = {
    0:'DEM DMG DMX GEN ORG PRT SUR SRY',
    1:'ECG ELM ELP ELX PNL PLM PLP PLR COL CON PVA HEA HTG HTX VEN VNT VNX WTR CUT LOW',
    2:'WAL MSN GKL WCP PLS PST FLB FLX FCP WPF INS SND MET REP SAN WIN WNX WND BAL BLX CCP CEI',
    3:'TIL TLN TLX FMT MOS PAT SHP DRN FIN PNT PNX PWF PCF PFF QLV EWP PEL DEC DCR WPP',
    4:'FLC FFX FLP FLM SKR CRN STR STX CCL CLX CFL DOR DRX ELF LGT FIX APL APP FUR GLS CUR WOD WPN STN STM SMH AUT SEC OFP CMF FIR MTL',
    5:'CLN SRV' };
  var PH_SHORT = ['Подготовка и демонтаж', 'Черновые инженерные работы', 'Черновая отделка', 'Плиточные и малярные работы', 'Чистовая отделка и монтаж', 'Уборка и сдача объекта'];
  var PH_OF = {}; Object.keys(PH_CODE).forEach(function(k){ PH_CODE[k].split(' ').forEach(function(c){ PH_OF[c] = +k; }); });
  function stagePhase(code, sec, sub, name){
    var p = String(code || '').slice(0, 3).toUpperCase(), t = (String(sec || '') + ' ' + String(sub || '') + ' ' + String(name || '')).toLowerCase();
    if (p === 'ELE') return /финиш|рамк|розетк|выключат|светильн|люстр/.test(t) ? 4 : 1;
    if (p === 'PLU') return /сантехприбор|техника|смесител|унитаз|раковин|ванн(?!ой)|мойк/.test(String(sub || '').toLowerCase()) ? 4 : 1;
    if (p === 'PLX') return /штукатур|маяк|откос|геометр/.test(t) ? 2 : 1;
    if (p === 'ACM' || p === 'ACX') return /блок|пуск|сервис/.test(String(sub || '').toLowerCase()) ? 4 : 1;
    if (p in PH_OF) return PH_OF[p];
    if (/демонтаж|вывоз|мусор|защит|укрыт|обмер/.test(t)) return 0;
    if (/уборк|клининг|сдач/.test(t)) return 5;
    if (/электр|кабел|штроб|розетк|сантех|канализ|водоснаб|трубы|вентиляц|отоплен|радиатор|кондиционер/.test(t)) return /финиш|установка (розет|выключ|смесит|унитаз|раковин)/.test(t) ? 4 : 1;
    if (/штукатур|стяжк|перегород|кладк|гкл|гидроизол|утепл|шумоизол|окн|откос/.test(t)) return 2;
    if (/плитк|керамогранит|мозаик|шпакл|покраск|окраск|обои|грунт|малярн/.test(t)) return 3;
    return 4;
  }
  function stagePlan(items, opts){
    opts = opts || {}; var total = Math.round(+opts.total || 0), mats = Math.round(+opts.mats || 0), G = PHASES.map(function(n, i){ return { key:'p' + i, name:n, sum:0, items:{} }; });
    (items || []).forEach(function(x){ var v = +x.sum || 0; if (!v) return; var g = G[stagePhase(x.code, x.sec, x.sub, x.name)]; g.sum += v; g.items[x.name] = (g.items[x.name] || 0) + v; });
    var rows = G.filter(function(g){ return g.sum > 0; }).map(function(g, i){ return { key:g.key, name:g.name, short:PH_SHORT[+g.key.slice(1)], raw:g.sum, items:Object.keys(g.items).sort(function(a, b){ return g.items[b] - g.items[a]; }).map(function(n){ return { name:n, sum:Math.round(g.items[n]) }; }) }; });
    /* слишком маленький этап (меньше minPct от работ) объединяем со следующим, последний — с предыдущим */
    var min = (opts.minPct == null ? 5 : +opts.minPct) / 100, worksSum = rows.reduce(function(a, r){ return a + r.raw; }, 0), merged = true;
    while (merged && rows.length > 1){ merged = false;
      for (var i = 0; i < rows.length; i++){ if (rows[i].raw >= worksSum * min) continue; var j = i < rows.length - 1 ? i + 1 : i - 1, a = rows[Math.min(i, j)], b = rows[Math.max(i, j)];
        var m = { key:a.key + '+' + b.key, short:a.short + ', ' + b.short.charAt(0).toLowerCase() + b.short.slice(1), raw:a.raw + b.raw, items:a.items.concat(b.items).sort(function(x, y){ return y.sum - x.sum; }) }; m.name = m.short;
        rows.splice(Math.min(i, j), 2, m); merged = true; break; } }
    if (mats > 0){ var at = rows.length && rows[0].key === 'p0' ? 1 : 0; rows.splice(at, 0, { key:'mats', name:opts.matsName || 'Черновые материалы — закупка перед черновыми работами', raw:mats, items:[] }); }
    var raw = rows.reduce(function(a, r){ return a + r.raw; }, 0); if (!raw || !total){ return rows.map(function(r){ return Object.assign(r, { sum:Math.round(r.raw), pct:0 }); }); }
    var k = total / raw, acc = 0, accP = 0;
    rows.forEach(function(r, i){ var last = i === rows.length - 1; r.sum = last ? total - acc : Math.round(r.raw * k); acc += r.sum; r.pct = last ? Math.round((100 - accP) * 10) / 10 : Math.round(r.sum / total * 1000) / 10; accP += r.pct; });
    return rows;
  }

  function plainObject(x){ return !!x && Object.prototype.toString.call(x) === '[object Object]' && !Array.isArray(x); }

  /* Проверка резервной копии до замены живого состояния. Отсутствующие новые коллекции дополняются,
     неверный тип обязательной структуры отклоняется, повреждённые элементы массивов не попадают в базу. */
  function normalizeBackup(input){
    if (!plainObject(input) || !plainObject(input.cat) || !Array.isArray(input.cat.works) || !Array.isArray(input.cat.mats))
      return { ok:false, error:'В файле нет корректного справочника работ и материалов' };
    var data;
    try { data = JSON.parse(JSON.stringify(input)); } catch(e){ return { ok:false, error:'Не удалось прочитать структуру копии' }; }
    var collections = ['clients', 'deals', 'objs', 'crew', 'stock', 'gexp', 'log', 'tasks', 'depts', 'mreq', 'suppliers', 'orders', 'ents', 'feed', 'days', 'adj', 'agents'];
    var skipped = 0;
    function records(list){ return list.filter(function(x){ var ok = plainObject(x); if (!ok) skipped++; return ok; }); }
    data.cat.works = records(data.cat.works);
    data.cat.mats = records(data.cat.mats);
    for (var i = 0; i < collections.length; i++){
      var key = collections[i];
      if (data[key] == null) data[key] = [];
      else if (!Array.isArray(data[key])) return { ok:false, error:'Повреждена коллекция данных: ' + key };
      else data[key] = records(data[key]);
    }
    ['co', 'set'].forEach(function(k){ if (data[k] == null) data[k] = {}; });
    var objects = ['co', 'set', 'crm', 'tpl', 'perm', 'org', 'ib', 'packs'];
    for (i = 0; i < objects.length; i++) if (data[objects[i]] != null && !plainObject(data[objects[i]]))
      return { ok:false, error:'Повреждён блок настроек: ' + objects[i] };
    if (data.positions != null && !Array.isArray(data.positions)) return { ok:false, error:'Повреждён список должностей' };
    return { ok:true, data:data, skipped:skipped };
  }

  return { digits:digits, phoneKey:phoneKey, normTxt:normTxt, clientHay:clientHay, clientMatch:clientMatch, searchClients:searchClients, hayMatch:hayMatch,
    dupGroups:dupGroups, attnDeals:attnDeals, clientSummary:clientSummary, clientFeed:clientFeed, seeDeal:seeDeal, seeClient:seeClient,
    findClientByContacts:findClientByContacts, orderSteps:orderSteps, attnOrders:attnOrders,
    ruleKey:ruleKey, planRules:planRules, reminders:reminders, intake:intake, objectsSummary:objectsSummary, estimateAudit:estimateAudit,
    estimateSectionName:estimateSectionName, estimateSections:estimateSections, fieldsChanged:fieldsChanged,
    dateISO:dateISO, monthISO:monthISO, isDateISO:isDateISO, positiveAmount:positiveAmount, addDays:addDays, shiftMonth:shiftMonth,
    stockBalance:stockBalance, stockSummary:stockSummary, cashLedger:cashLedger, normalizeBackup:normalizeBackup, ddsReport:ddsReport, agentCalc:agentCalc, stagePhase:stagePhase, stagePlan:stagePlan, PHASES:PHASES, ddsGroup:ddsGroup, ddsPeriodOf:ddsPeriodOf, DDS_PARTNER:DDS_PARTNER,
    materialSuggestions:materialSuggestions, materialQty:materialQty, materialTotals:materialTotals, roundUp2:roundUp2,
    rankWorks:rankWorks, stemRu:stemRu, merge3:merge3 };
});
