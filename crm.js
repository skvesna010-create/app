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

  return { digits:digits, phoneKey:phoneKey, normTxt:normTxt, clientHay:clientHay, clientMatch:clientMatch, searchClients:searchClients,
    dupGroups:dupGroups, attnDeals:attnDeals, clientSummary:clientSummary, clientFeed:clientFeed, seeDeal:seeDeal };
});
