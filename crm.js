/* Чистая логика CRM. Этот файл можно проверять в Node без браузера. */
(function (root) {
  'use strict';

  function norm(v) { return String(v == null ? '' : v).toLowerCase().replace(/ё/g, 'е').trim(); }
  function digits(v) { return String(v == null ? '' : v).replace(/\D/g, ''); }
  function phoneKey(v) {
    var d = digits(v);
    if (d.length === 11 && (d[0] === '7' || d[0] === '8')) d = d.slice(1);
    return d.length === 10 ? d : '';
  }
  function contactText(c) {
    return [c && c.name, c && c.phone, c && c.phone2, c && c.email, c && c.inn, c && c.ogrn, c && c.passport].filter(Boolean).join(' ');
  }
  function hayMatch(text, q) {
    var words = norm(q).split(/\s+/).filter(Boolean), raw = String(text == null ? '' : text), n = norm(raw);
    var phones = {};
    raw.split(/[^\d+()\-\s]+/).forEach(function(part) {
      var key = phoneKey(part); if (key) phones[key] = true;
    });
    var wholePhone = phoneKey(raw); if (wholePhone) phones[wholePhone] = true;
    return !!words.length && words.every(function(w) {
      if (n.indexOf(w) >= 0) return true;
      var key = phoneKey(w);
      return !!(key && phones[key]);
    });
  }
  function matches(client, q) { return !norm(q) || hayMatch(contactText(client), q); }

  function duplicateGroups(clients) {
    var map = {}, out = [];
    (clients || []).forEach(function(c) {
      [c.phone, c.phone2].forEach(function(p) {
        var key = phoneKey(p); if (!key) return;
        (map[key] || (map[key] = [])).push(c);
      });
    });
    var seen = {};
    Object.keys(map).forEach(function(key) {
      var group = map[key].filter(function(c, i, a) {
        if (seen[c.id]) return false;
        return a.findIndex(function(x) { return x.id === c.id; }) === i;
      });
      if (group.length > 1) { group.forEach(function(c) { seen[c.id] = true; }); out.push(group); }
    });
    return out;
  }

  function reminders(deals, date, me, boss) {
    var today = date || new Date().toISOString().slice(0, 10);
    return (deals || []).filter(function(d) {
      if (!d.next || d.done || (!boss && d.resp && d.resp !== me)) return false;
      return d.next <= today;
    }).sort(function(a, b) { return a.next < b.next ? -1 : 1; });
  }

  function attentionDeals(deals, today, stages) {
    var out = [];
    (deals || []).forEach(function(d) {
      var items = [], normDays = 3;
      (stages || []).forEach(function(s) { if (s.name === d.stage && +s.days > 0) normDays = +s.days; });
      var inactive = Math.floor((new Date(today) - new Date(d.updated || d.created || today)) / 86400000);
      if (!d.resp) items.push({type:'resp', text:'Не назначен ответственный'});
      if (!d.next && d.stage !== 'Договор' && d.stage !== 'Отказ') items.push({type:'next', text:'Нет следующего шага'});
      if (d.next && d.next <= today) items.push({type:d.next < today ? 'late' : 'today', text:d.next < today ? 'Следующий шаг просрочен' : 'Следующий шаг — сегодня'});
      if (inactive > normDays && d.stage !== 'Договор' && d.stage !== 'Отказ') items.push({type:'idle', text:'Без движения ' + inactive + ' дн.'});
      if (items.length) out.push({deal:d, items:items});
    });
    return out;
  }

  function fieldsChanged(before, form) {
    var after = {};
    Array.prototype.forEach.call(form.elements || [], function(el) {
      if (!el.name || el.disabled) return;
      if ((el.type === 'checkbox' || el.type === 'radio') && !el.checked) return;
      if (el.type === 'checkbox') after[el.name] = true;
      else if (after[el.name] !== undefined) after[el.name] += ',' + el.value;
      else after[el.name] = el.value;
    });
    var keys = {}, changed = [];
    Object.keys(before || {}).forEach(function(k) { keys[k] = true; });
    Object.keys(after).forEach(function(k) { keys[k] = true; });
    Object.keys(keys).forEach(function(k) {
      if (String(before[k] == null ? '' : before[k]) !== String(after[k] == null ? '' : after[k])) changed.push(k);
    });
    return changed;
  }

  function planRules(rules, event, ctx) {
    var out = [], open = {};
    (ctx.openTasks || []).forEach(function(t) { if (t.rkey) open[t.rkey] = true; });
    (rules || []).forEach(function(r) {
      if (!r || !r.on) return;
      var ok = r.trigger === event.type;
      if (ok && event.type === 'stage') ok = !r.value || r.value === event.stage;
      if (ok && event.type === 'field') ok = r.value === event.field && (r.value2 === undefined || r.value2 === '' || String(r.value2) === String(event.value));
      if (ok && event.type === 'pay') ok = !r.value || +event.sum >= +r.value;
      if (!ok) return;
      (r.actions || []).forEach(function(a) {
        if (!a || !a.kind) return;
        var key = a.key || (r.id + ':' + a.kind + ':' + (a.text || ''));
        if (a.kind === 'task' && open[key]) return;
        var action = Object.assign({}, a, {rkey:key});
        if (a.kind === 'task') open[key] = true;
        out.push(action);
      });
    });
    return out;
  }

  function leadCheck(d) {
    var errors = {};
    if (!String(d.name || '').trim()) errors.name = 'Укажите имя или компанию';
    var phone = digits(d.phone);
    if (phone.length < 10) errors.phone = 'Нужен телефон: не меньше 10 цифр';
    if (d.email && !/^\S+@\S+\.\S+$/.test(d.email)) errors.email = 'Проверьте адрес почты';
    return errors;
  }

  function intakePlan(d, date) {
    var today = date || new Date().toISOString().slice(0, 10);
    return { stage:d.measureDate ? 'Замер' : 'Новый', next:d.measureDate || today };
  }

  function findClient(clients, d) {
    var phone = phoneKey(d.phone), email = norm(d.email);
    return (clients || []).find(function(c) {
      return (phone && (phoneKey(c.phone) === phone || phoneKey(c.phone2) === phone)) || (email && norm(c.email) === email);
    }) || null;
  }

  function clientChanges(client, d) {
    var out = {};
    ['name', 'phone', 'phone2', 'email', 'note', 'inn', 'addr'].forEach(function(k) {
      if (String(d[k] || '').trim() && String(client[k] || '') !== String(d[k] || '')) out[k] = d[k];
    });
    return out;
  }

  function attentionOrders(deals, objects, clients, today, stages) {
    var out = [];
    (deals || []).forEach(function(d) {
      if (d.done || d.stage === 'Отказ' || d.stage === 'Нецелевой') return;
      var o = (objects || []).find(function(x) { return x.id === d.oid; });
      var c = (clients || []).find(function(x) { return x.id === d.cid; }) || {};
      var C = o && window.objCalc ? window.objCalc(o) : {total:0, inc:0};
      var items = [], normDays = 3;
      (stages || []).forEach(function(s) { if (s.name === d.stage && +s.days > 0) normDays = +s.days; });
      var idle = Math.floor((new Date(today) - new Date(d.updated || d.created || today)) / 86400000);
      if (d.stage === 'Смета' && idle > normDays) items.push({type:'idle', text:'Смета без движения ' + idle + ' дн.'});
      if (d.stage === 'Договор' && !(d.pays || []).length && idle > normDays) items.push({type:'pay', text:'Договор без первой оплаты'});
      if (d.stage === 'Договор' && (d.pays || []).length && o && !o.start) items.push({type:'work', text:'Оплата есть, работы не начаты'});
      if (items.length) out.push({deal:d, object:o, client:c, calc:C, items:items});
    });
    return out;
  }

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
      if (l.done){ out.done++; out.doneIds.push(l.id); }
      else out.notDone.push(l.id);
      if (!(+l.price > 0)) out.noPrice.push(l.id);
      if (!l.ty && !l.who) out.noWho.push(l.id);
    }); });
    return out;
  }

  var CRM = { norm:norm, digits:digits, phoneKey:phoneKey, hayMatch:hayMatch, matches:matches, duplicateGroups:duplicateGroups, reminders:reminders, attentionDeals:attentionDeals, fieldsChanged:fieldsChanged, planRules:planRules, leadCheck:leadCheck, intakePlan:intakePlan, findClient:findClient, clientChanges:clientChanges, attentionOrders:attentionOrders, objectsSummary:objectsSummary, estimateAudit:estimateAudit };
  if (typeof module !== 'undefined' && module.exports) module.exports = CRM;
  else root.CRM = CRM;
})(typeof window !== 'undefined' ? window : globalThis);
