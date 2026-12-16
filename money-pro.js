/* Домилия Про — ДДС (движение денег по всему бизнесу) и доли партнёров.
   Собственник и управляющий директор-партнёр делят чистую прибыль (по умолчанию 60 / 40).
   Выплаты партнёрам — отдельная статья «Выплата партнёру»: это распределение прибыли, а не расход. */
(function(){
  'use strict';
  if (!window.CRM || !window.CRM.ddsReport) throw new Error('CRM должна загрузиться перед money-pro.js');

  var VIEW = `
/* ================= ДДС и доли партнёров ================= */
function ddsShares(){ var co = S.co || (S.co = {}); if (!Array.isArray(co.partners) || !co.partners.length) return [{ key:'owner', name:'Собственник', pct:60 }, { key:'', name:'Управляющий директор', pct:40 }]; return co.partners; }
function ddsName(s){ if (s.key === 'owner') return s.name || 'Собственник'; var c = s.key && byId(S.crew, s.key); return c ? c.name : (s.name || 'Партнёр не выбран'); }
function ddsCanSplit(){ var r = me().role; return r === 'owner' || r === 'admin'; }
function ddsRange(per, u){ var t = today(), d = new Date(t + 'T12:00:00'), y = d.getFullYear(), m = d.getMonth(), iso = function(x){ return x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0') + '-' + String(x.getDate()).padStart(2, '0'); };
  if (per === 'week'){ var mon = new Date(d); mon.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return [iso(mon), t]; }
  if (per === 'half'){ return [iso(new Date(y, m, d.getDate() <= 15 ? 1 : 16)), t]; }
  if (per === 'prev'){ return [iso(new Date(y, m - 1, 1)), iso(new Date(y, m, 0))]; }
  if (per === 'q'){ return [iso(new Date(y, m - 2, 1)), t]; }
  if (per === 'year'){ return [iso(new Date(y, 0, 1)), t]; }
  if (per === 'custom'){ return [u.ddsFrom || iso(new Date(y, m, 1)), u.ddsTo || t]; }
  return [iso(new Date(y, m, 1)), t]; }
function ddsPerLabel(p, step){ var f = function(x){ return fdate(x).replace(/\\.\\d{4}$/, ''); };
  if (step === 'month') return new Date(p.from + 'T12:00:00').toLocaleDateString('ru-RU', { month:'long', year:'numeric' });
  return f(p.from) + ' — ' + f(p.to); }
function ddsPayDlg(s, left){ var f = { sum:Math.max(0, left || 0) || '', d:today(), note:'' };
  var box = dlg('Выплата: ' + ddsName(s), [h('div', { class:'grid2' }, [field('Сумма, ₽', inp(f, 'sum', 'number')), field('Дата', inp(f, 'd', 'date'))]), field('Комментарий', inp(f, 'note')),
    h('small', { class:'muted', text:'Запишется в общие операции статьёй «Выплата партнёру». В ДДС это распределение прибыли, а не расход бизнеса.' }),
    h('div', { class:'row' }, [h('span', { class:'sp' }), btn('check', 'Записать выплату', '', function(){
      if (!CRM.positiveAmount(f.sum)) return toast('Сумма должна быть больше нуля'); if (!CRM.isDateISO(f.d)) return toast('Проверьте дату');
      S.gexp.push({ id:uid(), d:f.d, kind:'out', cat:'Выплата партнёру', sum:+f.sum, who:s.key, note:f.note || ('Доля ' + s.pct + '% · ' + ddsName(s)) });
      logA('ДДС: выплата партнёру ' + ddsName(s) + ' ' + rub(+f.sum)); save(); box.remove(); go('dds'); })])]); }
function ddsSharesDlg(){ var L = ddsShares().map(function(s){ return Object.assign({}, s); }), body = h('div');
  function draw(){ body.innerHTML = '';
    L.forEach(function(s, i){ var who = s.key === 'owner' ? h('b', { text:'Собственник (вы)' }) : (function(){ var x = h('select'); x.appendChild(h('option', { value:'', text:'— выберите сотрудника —' })); S.crew.filter(function(c){ return !c.to; }).forEach(function(c){ x.appendChild(h('option', { value:c.id, text:c.name })); }); x.value = s.key || ''; x.onchange = function(){ s.key = x.value; }; return x; })();
      var pct = h('input', { type:'number', min:'0', max:'100', step:'1', value:s.pct }); pct.oninput = function(){ s.pct = +pct.value || 0; sumT.textContent = 'Итого: ' + L.reduce(function(a, x){ return a + (+x.pct || 0); }, 0) + '%'; };
      body.appendChild(h('div', { class:'grid3 ddsrow' }, [field(i === 0 ? 'Кто' : '', who), field(i === 0 ? 'Доля, %' : '', pct), s.key === 'owner' ? h('span') : h('button', { class:'btn lt xs', type:'button', text:'Убрать', onclick:function(){ L.splice(i, 1); draw(); } })])); });
    body.appendChild(h('div', { class:'row' }, [btn('plus', 'Добавить партнёра', 'lt xs', function(){ L.push({ key:'', name:'Партнёр', pct:0 }); draw(); }), h('span', { class:'sp' }), sumT])); }
  var sumT = h('b', { text:'' });
  var box = dlg('Партнёры и доли в чистой прибыли', [h('small', { class:'muted', text:'Чистая прибыль = все поступления минус все расходы (зарплаты, материалы, субподряд, реклама, аренда, налоги и прочее). Её делят партнёры по долям.' }), body,
    h('div', { class:'row' }, [h('span', { class:'sp' }), btn('check', 'Сохранить', '', function(){
      var tot = L.reduce(function(a, x){ return a + (+x.pct || 0); }, 0);
      if (L.some(function(x){ return x.key !== 'owner' && !x.key && +x.pct > 0; })) return toast('Выберите сотрудника для каждого партнёра с долей');
      if (tot !== 100) return toast('Сумма долей должна быть 100%, сейчас ' + tot + '%');
      S.co.partners = L.map(function(x){ var c = x.key !== 'owner' && byId(S.crew, x.key); return { key:x.key, name:x.key === 'owner' ? 'Собственник' : (c ? c.name : x.name), pct:+x.pct }; });
      logA('ДДС: доли партнёров — ' + S.co.partners.map(function(x){ return x.name + ' ' + x.pct + '%'; }).join(', ')); save(); box.remove(); go('dds'); })])]);
  draw(); sumT.textContent = 'Итого: ' + L.reduce(function(a, x){ return a + (+x.pct || 0); }, 0) + '%'; }
function ddsObligations(at){ var O = { clients:0, clientsL:[], contract:0, crew:0, crewL:[], adv:0, advL:[], sup:0, supL:[], stock:0 };
  S.objs.forEach(function(o){ if (o.status === 'Отказ' || isDraft(o)) return; var C = objCalc(o), dn = (o.stages || []).filter(function(s){ return s.done; }).reduce(function(a, s){ return a + (+s.pct || 0); }, 0) / 100, due = Math.round(C.total * dn - C.inc);
    if (due > 0){ O.clients += due; O.clientsL.push({ o:o, sum:due }); } if (C.total - C.inc > 0) O.contract += Math.round(C.total - C.inc); });
  var M = crewStats('', ''); S.crew.forEach(function(c){ var m = M[c.id], d = Math.round(m.all - m.allPaid); if (d > 0){ O.crew += d; O.crewL.push({ c:c, sum:d }); } else if (d < 0){ O.adv -= d; O.advL.push({ c:c, sum:-d }); } });
  (S.orders || []).forEach(function(r){ if (/^(canceled|rej)$/.test(r.st || '') || r.st === 'draft') return; var d = Math.round(ordSum(r) - ordPaid(r)); if (d > 0 && (r.st === 'ordered' || r.st === 'received' || r.st === 'done')){ O.sup += d; O.supL.push({ r:r, sum:d }); } });
  var bal = stockBal(); (S.cat.mats || []).forEach(function(m){ if (bal[m.id] > 0) O.stock += bal[m.id] * (+m.price || 0); }); O.stock = Math.round(O.stock);
  return O; }
function ddsCrewCard(w, R){ var M = crewStats(R[0], R[1]), T = { e:0, a:0, p:0, d:0 };
  var rows = S.crew.filter(function(c){ var m = M[c.id]; return m.earned || m.adj || m.paid || (m.all - m.allPaid) > 0; }).map(function(c){ var m = M[c.id], d = Math.round(m.all - m.allPaid); T.e += m.earned; T.a += m.adj; T.p += m.paid; T.d += Math.max(0, d);
    return [h('a', { href:'#', text:c.name, onclick:function(e){ e.preventDefault(); go('emp', c.id); } }), payName(c), rub(m.earned), m.adj ? rub(m.adj) : '—', rub(m.paid), h('b', { class:d > 0 ? 'bad' : '', text:rub(d) })]; });
  if (rows.length) rows.push([h('b', { text:'Итого' }), '', h('b', { text:rub(T.e) }), h('b', { text:rub(T.a) }), h('b', { text:rub(T.p) }), h('b', { text:rub(T.d) })]);
  w.appendChild(card(h('div', { class:'row' }, [h('h3', { text:'Зарплаты всем сотрудникам за период' }), h('span', { class:'sp' }), btn('coin', 'Открыть «Зарплаты»', 'lt xs', function(){ go('salary'); })]), [rows.length ? table(['Сотрудник', 'Схема', 'Начислено', 'Премии / штрафы', 'Выплачено', 'Долг всего'], rows, [2, 3, 4, 5]) : empty('За период начислений и выплат нет.'),
    h('small', { class:'muted', text:'Начислено — сдельно за принятые работы, проценты прорабу и менеджеру, оклады, табель, премии и штрафы. Долг — сколько всего осталось выплатить сотруднику за всё время.' })], 'ddscrew')); }
function ddsObCard(w, O, T){ var pos = T.close + O.clients + O.stock + O.adv - O.crew - O.sup;
  function line(t, v, cls, sub){ return h('div', { class:'ddsln ob' }, [h('span', {}, [t, sub ? h('small', { class:'muted', text:' ' + sub }) : null]), h('i'), h('b', { class:cls || '', text:rub(v) }), h('small')]); }
  var kids = [h('small', { class:'muted', text:'Что есть у бизнеса и что он должен на конец периода — чтобы видеть не только кассу, но и реальное положение.' }),
    line('Деньги (касса и счёт по записям)', T.close, T.close >= 0 ? '' : 'bad'),
    line('+ Должны клиенты за сданные этапы', O.clients, 'ok', O.clientsL.length ? O.clientsL.slice(0, 4).map(function(x){ return '№' + x.o.num; }).join(', ') + (O.clientsL.length > 4 ? '…' : '') : ''),
    line('+ Материалы на складе', O.stock, ''),
    O.adv ? line('+ Выдано сотрудникам авансом (ещё не отработали)', O.adv, '', O.advL.slice(0, 3).map(function(x){ return x.c.name; }).join(', ') + (O.advL.length > 3 ? '…' : '')) : null,
    line('− Долг сотрудникам по зарплате', O.crew, O.crew ? 'bad' : '', O.crewL.slice(0, 3).map(function(x){ return x.c.name; }).join(', ') + (O.crewL.length > 3 ? '…' : '')),
    line('− Долг поставщикам', O.sup, O.sup ? 'bad' : '', O.supL.length ? O.supL.length + ' заказ(а)' : ''),
    h('div', { class:'ddsln ob tot' }, [h('b', { text:'Чистое положение' }), h('i'), h('b', { class:pos >= 0 ? 'ok' : 'bad', text:rub(pos) }), h('small')]),
    h('small', { class:'muted', text:'Справочно: остаток по всем договорам, который клиенты ещё заплатят по мере работ, — ' + rub(O.contract) + '.' })];
  w.appendChild(card('Обязательства и итоговое положение', kids, 'ddsob')); }
V.dds = function(w){ title('ДДС — движение денег');
  var u = uiGet(), per = u.ddsPer || 'month', step = u.ddsStep || (per === 'week' || per === 'half' ? 'week' : per === 'month' || per === 'prev' ? 'week' : 'month'), R = ddsRange(per, u);
  var pS = h('select', { 'aria-label':'Период' }, [['week', 'Эта неделя'], ['half', 'Эта половина месяца'], ['month', 'Этот месяц'], ['prev', 'Прошлый месяц'], ['q', 'Последние 3 месяца'], ['year', 'С начала года'], ['custom', 'Свой период']].map(function(x){ return h('option', { value:x[0], text:x[1] }); })); pS.value = per;
  var sS = h('select', { 'aria-label':'Разбивка' }, [['week', 'по неделям'], ['half', 'по половинам месяца'], ['month', 'по месяцам']].map(function(x){ return h('option', { value:x[0], text:x[1] }); })); sS.value = step;
  pS.onchange = function(){ uiSet('ddsPer', pS.value); uiSet('ddsStep', ''); go('dds'); }; sS.onchange = function(){ uiSet('ddsStep', sS.value); go('dds'); };
  var ctl = [pS, sS];
  if (per === 'custom'){ var fI = h('input', { type:'date', value:R[0] }), tI = h('input', { type:'date', value:R[1] }); fI.onchange = function(){ uiSet('ddsFrom', fI.value); go('dds'); }; tI.onchange = function(){ uiSet('ddsTo', tI.value); go('dds'); }; ctl.push(fI, tI); }
  var shares = ddsShares(), L = CRM.cashLedger(S.objs, S.gexp), EA = earnEntries().map(function(e){ return { d:e.d, sum:e.sum }; });
  var r = CRM.ddsReport(L, { from:R[0], to:R[1], step:step, shares:shares.filter(function(s){ return s.key; }), earn:EA, base:(S.co || {}).splitBase === 'cash' ? 'cash' : 'full' }), T = r.total, OB = ddsObligations(R[1]);
  var excel = btn('xls', 'Excel', 'lt xs', function(){ ddsExcel(r, R, step, shares); });
  w.appendChild(card(h('div', { class:'row' }, [h('h3', { text:fdate(R[0]) + ' — ' + fdate(R[1]) }), h('span', { class:'sp' }), excel]), [h('div', { class:'row ops-filter' }, ctl),
    h('small', { class:'muted', text:'Считаются фактические деньги: что пришло и ушло за период — по всем объектам и общим операциям компании. Аванс клиента — уже поступление.' })], 'ddsctl'));
  w.appendChild(h('div', { class:'ddsh', text:'Деньги за период' }));
  w.appendChild(h('div', { class:'grid4 ddskpi' }, [kpi(rub(T.inc), 'поступило', 'g'), kpi(rub(T.out), 'все расходы (выплачено)'), kpi(rub(T.profit), 'прибыль по деньгам', T.profit >= 0 ? 'g' : 'r'), kpi(rub(T.close), 'деньги на конец периода', T.close >= 0 ? '' : 'r')]));
  w.appendChild(h('div', { class:'ddsh', text:'Прибыль после всех вычетов' }));
  w.appendChild(h('div', { class:'grid4 ddskpi' }, [kpi(rub(T.earn), 'начислено зарплат за период'), kpi(rub(T.groupsOut['Зарплаты'] || 0), 'выплачено зарплат за период'), kpi(rub(T.profitFull), 'чистая прибыль (с начисленными зарплатами)', T.profitFull >= 0 ? 'g' : 'r'), kpi(rub(OB.crew), 'долг сотрудникам сейчас', OB.crew > 0 ? 'y' : 'g')]));
  /* партнёры */
  if (ddsCanSplit()){
    var rows = r.split.map(function(x){ var s = shares.filter(function(z){ return z.key === x.key; })[0] || x;
      return [h('div', {}, [h('b', { text:ddsName(s) }), h('div', {}, [btn('wallet', 'Выплатить', 'lt xs', function(){ ddsPayDlg(s, x.owe); })])]), x.pct + '%', rub(x.part), rub(x.paid), h('b', { class:x.left > 0 ? 'ok' : x.left < 0 ? 'bad' : '', text:rub(x.left) }), h('b', { text:rub(x.owe) })]; });
    var noPartner = shares.some(function(s){ return !s.key && +s.pct > 0; });
    w.appendChild(card(h('div', { class:'row' }, [h('h3', { text:'Партнёры: доли в чистой прибыли' }), h('span', { class:'sp' }), me().role === 'owner' ? btn('gear', 'Изменить доли', 'lt xs', ddsSharesDlg) : null]), [
      noPartner ? h('div', { class:'hint y' }, [h('span', { text:'Укажите, кто управляющий директор-партнёр — тогда прибыль разделится ' + shares.map(function(s){ return s.pct + '%'; }).join(' / ') + '. ' }), me().role === 'owner' ? h('a', { href:'#', text:'Выбрать', onclick:function(e){ e.preventDefault(); ddsSharesDlg(); } }) : null]) : null,
      rows.length ? table(['Партнёр', 'Доля', 'Заработано за период', 'Выплачено за период', 'Осталось за период', 'К выплате всего'], rows, [2, 3, 4, 5]) : empty('Доли не заданы.'),
      h('small', { class:'muted', text:(r.base === 'full' ? 'Доли считаются от прибыли после всех вычетов: поступления минус все расходы и все начисленные зарплаты (даже ещё не выплаченные). ' : 'Доли считаются только по деньгам: поступления минус фактически выплаченное. ') + '«К выплате всего» — доля за всё время минус всё, что уже выплачено партнёру.' }),
      me().role === 'owner' ? h('label', { class:'row ddsbase' }, [(function(){ var c = h('input', { type:'checkbox' }); c.checked = r.base === 'full'; c.onchange = function(){ S.co.splitBase = c.checked ? 'full' : 'cash'; logA('ДДС: доли считаются ' + (c.checked ? 'после всех вычетов' : 'по деньгам')); save(); go('dds'); }; return c; })(), h('span', { text:'Делить прибыль после вычета начисленных зарплат (рекомендуется)' })]) : null], 'ddspart'));
  }
  /* по периодам */
  var G = ['Зарплаты', 'Материалы', 'Субподряд'];
  var prow = r.periods.slice().reverse().map(function(p){ var other = p.out - G.reduce(function(a, g){ return a + (p.groupsOut[g] || 0); }, 0);
    return [ddsPerLabel(p, step), h('span', { class:'ok', text:rub(p.inc) }), rub(p.groupsOut['Зарплаты'] || 0), rub(p.earn || 0), rub(p.groupsOut['Материалы'] || 0), rub((p.groupsOut['Субподряд'] || 0) + other), h('span', { class:p.profit >= 0 ? '' : 'bad', text:rub(p.profit) }), h('b', { class:p.profitFull >= 0 ? 'ok' : 'bad', text:rub(p.profitFull) }), rub(p.draw), rub(p.close)]; });
  w.appendChild(card('По ' + ({ week:'неделям', half:'половинам месяца', month:'месяцам' })[step], [prow.length ? table(['Период', 'Поступило', 'Зарплаты выплачено', 'Зарплаты начислено', 'Материалы', 'Прочие расходы', 'Прибыль по деньгам', 'Прибыль после всех вычетов', 'Выплаты партнёрам', 'Деньги на конец'], prow, [1, 2, 3, 4, 5, 6, 7, 8, 9]) : empty('За этот период операций нет. Записывайте оплаты клиентов и расходы в объектах или в разделе «Деньги».')], 'ddsper'));
  ddsCrewCard(w, R);
  ddsObCard(w, OB, T);
  /* статьи */
  function lines(obj, tot, cls){ return Object.keys(obj).sort(function(a, b){ return obj[b] - obj[a]; }).map(function(k){ var v = obj[k], pc = tot ? Math.round(v / tot * 100) : 0; return h('div', { class:'ddsln' }, [h('span', { text:k }), h('i', {}, [h('em', { class:cls, style:'width:' + pc + '%' })]), h('b', { text:rub(v) }), h('small', { class:'muted', text:pc + '%' })]); }); }
  w.appendChild(h('div', { class:'grid2 ddsart' }, [card('Поступления — ' + rub(T.inc), T.inc ? lines(T.groupsIn, T.inc, 'in') : [empty('Нет поступлений.')]), card('Расходы — ' + rub(T.out), T.out ? lines(T.groupsOut, T.out, 'out') : [empty('Нет расходов.')])]));
  if (T.draw && ddsCanSplit()) w.appendChild(card('Выплаты партнёрам — ' + rub(T.draw), Object.keys(T.drawBy).map(function(k){ var s = shares.filter(function(z){ return z.key === k; })[0] || { key:k }; return h('div', { class:'ddsln' }, [h('span', { text:ddsName(s) }), h('i'), h('b', { text:rub(T.drawBy[k]) }), h('small')]); })));
};
function ddsExcel(r, R, step, shares){
  var head = ['Период', 'Поступило', 'Зарплаты выплачено', 'Зарплаты начислено', 'Материалы', 'Субподряд', 'Прочие расходы', 'Все расходы (выплачено)', 'Прибыль по деньгам', 'Прибыль после всех вычетов', 'Выплаты партнёрам', 'Деньги на начало', 'Деньги на конец'];
  var rows = [head].concat(r.periods.map(function(p){ var z = p.groupsOut['Зарплаты'] || 0, m = p.groupsOut['Материалы'] || 0, s = p.groupsOut['Субподряд'] || 0; return [ddsPerLabel(p, step), p.inc, z, p.earn || 0, m, s, p.out - z - m - s, p.out, p.profit, p.profitFull, p.draw, p.open, p.close]; }));
  var T = r.total, z0 = T.groupsOut['Зарплаты'] || 0, m0 = T.groupsOut['Материалы'] || 0, s0 = T.groupsOut['Субподряд'] || 0; rows.push(['Итого', T.inc, z0, T.earn, m0, s0, T.out - z0 - m0 - s0, T.out, T.profit, T.profitFull, T.draw, T.open, T.close]);
  var art = [['Статья', 'Сумма']].concat(Object.keys(T.groupsIn).map(function(k){ return ['Поступление: ' + k, T.groupsIn[k]]; })).concat(Object.keys(T.groupsOut).map(function(k){ return ['Расход: ' + k, T.groupsOut[k]]; }));
  var sheets = [{ name:'ДДС', rows:rows, cols:[26, 14, 16, 16, 14, 14, 16, 18, 16, 20, 18, 16, 16] }, { name:'Статьи', rows:art, cols:[40, 16] }];
  var M = crewStats(R[0], R[1]); sheets.push({ name:'Зарплаты', rows:[['Сотрудник', 'Схема', 'Начислено за период', 'Премии / штрафы', 'Выплачено за период', 'Начислено всего', 'Выплачено всего', 'Долг']].concat(S.crew.map(function(c){ var m = M[c.id]; return [c.name, payName(c), Math.round(m.earned), Math.round(m.adj), Math.round(m.paid), Math.round(m.all), Math.round(m.allPaid), Math.round(m.all - m.allPaid)]; })), cols:[28, 22, 18, 16, 18, 18, 18, 14] });
  var O = ddsObligations(R[1]); sheets.push({ name:'Обязательства', rows:[['Статья', 'Сумма'], ['Деньги на конец периода', T.close], ['Должны клиенты за сданные этапы', O.clients], ['Материалы на складе', O.stock], ['Авансы сотрудникам (не отработано)', O.adv], ['Долг сотрудникам', -O.crew], ['Долг поставщикам', -O.sup], ['Чистое положение', T.close + O.clients + O.stock + O.adv - O.crew - O.sup], [], ['Остаток по договорам (справочно)', O.contract]].concat(O.clientsL.map(function(x){ return ['Клиент должен: №' + x.o.num + ' ' + (x.o.name || ''), x.sum]; })).concat(O.crewL.map(function(x){ return ['Долг сотруднику: ' + x.c.name, -x.sum]; })), cols:[46, 16] });
  if (ddsCanSplit()) sheets.push({ name:'Партнёры', rows:[['Партнёр', 'Доля, %', 'Заработано за период', 'Выплачено за период', 'Осталось за период', 'Заработано всего', 'Выплачено всего', 'К выплате всего']].concat(r.split.map(function(x){ var s = shares.filter(function(z){ return z.key === x.key; })[0] || x; return [ddsName(s), x.pct, x.part, x.paid, x.left, x.totalPart, x.totalPaid, x.owe]; })), cols:[26, 10, 18, 18, 18, 18, 18, 18] });
  saveBook('dds-' + R[0] + '_' + R[1] + '.xlsx', sheets); logA('ДДС: выгружен отчёт ' + R[0] + ' — ' + R[1]); }
(function(){ function add(L){ var i = L.map(function(it){ return it[0]; }).indexOf('money'); if (i > -1 && L.map(function(it){ return it[0]; }).indexOf('dds') < 0) L.splice(i + 1, 0, ['dds', 'chart', 'ДДС и прибыль']); }
  NAV.forEach(function(g){ add(g[1]); }); if (typeof NAV2 !== 'undefined') NAV2.forEach(function(g){ add(g[2]); }); })();
NAVHL.dds = 'dds';
VPERM.dds = 'money';
`;

  window.DPRO_REPLACEMENTS = (window.DPRO_REPLACEMENTS || []).concat([
    {
      name:'ДДС: экран, доли партнёров, пункт меню',
      find:'V.money = function(w){ opsMoneyBase.apply(this, arguments); opsMoneyLedger(w); };',
      replace:'V.money = function(w){ opsMoneyBase.apply(this, arguments); opsMoneyLedger(w); };\n' + VIEW,
      count:1
    },
    {
      name:'ДДС: статья «Выплата партнёру»',
      find:"out:['Материалы', 'Зарплата', 'Субподряд', 'Доставка и вывоз', 'Инструмент', 'Прочее'] };",
      replace:"out:['Материалы', 'Зарплата', 'Субподряд', 'Дизайн-проект', 'Доставка и вывоз', 'Инструмент', 'Реклама', 'Аренда', 'Налоги', 'Офис', 'Прочее', 'Выплата партнёру'] };",
      count:1
    },
    {
      name:'ДДС: «Кому» для выплаты партнёру',
      find:"catS.onchange = function(){ f.cat = catS.value; whoF.style.display = f.cat === 'Зарплата' ? '' : 'none'; };",
      replace:"catS.onchange = function(){ f.cat = catS.value; whoF.style.display = (f.cat === 'Зарплата' || f.cat === 'Выплата партнёру') ? '' : 'none'; };",
      count:1
    },
    {
      name:'ДДС: собственник в списке получателей',
      find:"var whoF = field('Кому', sel(f, 'who', [['', '—']].concat(S.crew.map(function(c){ return [c.id, c.name]; }))));",
      replace:"var whoF = field('Кому', sel(f, 'who', [['', '—'], ['owner', 'Собственник']].concat(S.crew.map(function(c){ return [c.id, c.name]; }))));",
      count:1
    },
    {
      name:'ДДС: получатель сохраняется для выплаты партнёру',
      find:"who:f.cat === 'Зарплата' ? f.who : '' }, f.oid); })]);",
      replace:"who:(f.cat === 'Зарплата' || f.cat === 'Выплата партнёру') ? f.who : '' }, f.oid); })]);",
      count:1
    },
    {
      name:'роль управляющего директора',
      find:"var AROLES = [['owner', 'Владелец'], ['admin', 'Администратор'],",
      replace:"var AROLES = [['owner', 'Владелец'], ['admin', 'Управляющий директор / администратор'],",
      count:1
    }
  ]);
})();
