/* Домилия Про — надёжность дат, складской контур и финансовый журнал. */
(function(){
  'use strict';
  if (!window.CRM) throw new Error('CRM должна загрузиться перед operations-pro.js');
  if (!Date.prototype.dproDate) Object.defineProperty(Date.prototype, 'dproDate', { configurable:true, value:function(){ return window.CRM.dateISO(this); } });
  if (!Date.prototype.dproMonth) Object.defineProperty(Date.prototype, 'dproMonth', { configurable:true, value:function(){ return window.CRM.monthISO(this); } });

  var patch = {
    start:'/* ================= запуск =================',
    end:'renderNav();',
    source:`
/* Операционный контур: единый расчёт склада, предупреждения и журнал денег. */
stockBal = function(){ return CRM.stockBalance(S.stock || []); };

function opsStockExport(summary){
  var balances = [['Материал', 'Ед.', 'Остаток', 'Минимум', 'Средняя закупка', 'Стоимость', 'Статус']];
  summary.items.forEach(function(x){ balances.push([x.material.name, x.material.unit || '', x.balance, x.min || '', Math.round(x.cost), Math.round(x.value), x.negative ? 'Минус' : x.low ? 'Нужна закупка' : 'Норма']); });
  var moves = [['Дата', 'Материал', 'Операция', 'Количество', 'Цена закупки', 'Объект', 'Комментарий']];
  (S.stock || []).slice().reverse().forEach(function(m){ var mt = byId(S.cat.mats, m.mid), o = byId(S.objs, m.oid); moves.push([m.d || '', mt ? mt.name : 'Материал недоступен', m.kind === 'in' ? 'Приход' : 'Выдача', +m.qty || 0, +m.price || 0, o ? '№' + o.num + ' ' + o.name : '', m.note || '']); });
  saveBook('sklad-' + today() + '.xlsx', [{ name:'Остатки', rows:balances, cols:[42, 8, 12, 12, 18, 16, 18] }, { name:'Движение', rows:moves, cols:[13, 42, 14, 12, 16, 30, 40] }]);
  logA('Склад: выгружены остатки и движение');
}

V.stock = function(w){
  title('Склад');
  var mats = S.cat.mats = S.cat.mats || [], moves = S.stock = S.stock || [];
  if (!mats.length){
    w.appendChild(card(null, [empty('Сначала добавьте материалы в справочнике.'), btn('book', 'Открыть справочник материалов', '', function(){ go('cat', 'mats'); })]));
    return;
  }
  var summary = CRM.stockSummary(moves, mats), bal = CRM.stockBalance(moves);
  $('#barR').appendChild(btn('xls', 'Склад Excel', 'lt', function(){ opsStockExport(CRM.stockSummary(S.stock, S.cat.mats)); }));
  w.appendChild(h('div', { class:'grid4 ops-stock-kpis' }, [
    kpi(rub(summary.value), 'стоимость остатков по закупкам', 'g'),
    kpi(String(summary.inStock), 'материалов в наличии'),
    kpi(String(summary.low), 'на минимуме или ниже', summary.low ? 'y' : 'g'),
    kpi(String(summary.negative), 'отрицательных остатков', summary.negative ? 'r' : 'g')
  ]));

  var f = { mid:mats[0].id, qty:'', kind:'in', oid:'', price:'', d:today(), note:'' };
  var available = h('div', { class:'hint b ops-stock-available', role:'status' });
  var qtyInput = inp(f, 'qty', 'number', function(){ syncForm(); }, { min:'0.001', step:'any', inputmode:'decimal', placeholder:'0' });
  var priceInput = inp(f, 'price', 'number', null, { min:'0', step:'0.01', inputmode:'decimal', placeholder:'за единицу' });
  var kindSelect = sel(f, 'kind', [['in', 'Приход на склад'], ['out', 'Выдача на объект']], function(){ syncForm(); });
  var matSelect = sel(f, 'mid', mats.map(function(m){ return [m.id, m.name + (m.unit ? ', ' + m.unit : '')]; }), function(){ syncForm(); });
  var objSelect = sel(f, 'oid', [['', '— без объекта —']].concat(S.objs.filter(function(o){ return o.status !== 'Отказ'; }).map(function(o){ return [o.id, '№' + o.num + ' ' + o.name]; })));
  function syncForm(){
    var mt = byId(mats, f.mid), have = +bal[f.mid] || 0, q = +f.qty || 0, unit = mt && mt.unit ? ' ' + mt.unit : '';
    priceInput.disabled = f.kind !== 'in';
    available.className = 'hint ops-stock-available ' + (f.kind === 'out' && q > have ? 'r' : 'b');
    if (f.kind === 'out') available.textContent = 'Доступно сейчас: ' + num(have) + unit + (q ? ' · после выдачи: ' + num(have - q) + unit : '') + (q > have ? '. Недостаточно материала — операция не будет записана.' : '');
    else available.textContent = 'Сейчас на складе: ' + num(have) + unit + (q ? ' · после прихода: ' + num(have + q) + unit : '');
  }
  w.appendChild(card('Приход / выдача', [
    h('div', { class:'grid4' }, [field('Материал', matSelect), field('Операция', kindSelect), field('Количество', qtyInput), field('Объект', objSelect, 'Для выдачи обязателен; у прихода свяжет возможный расход с объектом')]),
    h('div', { class:'grid3' }, [field('Цена закупки за единицу, ₽', priceInput, 'Участвует в средней себестоимости остатка'), field('Дата', inp(f, 'd', 'date')), field('Комментарий', inp(f, 'note'))]), available,
    btn('plus', 'Записать операцию', '', function(){
      var mt = byId(mats, f.mid), q = +f.qty, have = +bal[f.mid] || 0;
      if (!mt) return toast('Выберите материал');
      if (!isFinite(q) || q <= 0) return toast('Количество должно быть больше нуля');
      if (!f.d) return toast('Укажите дату операции');
      if (f.kind === 'out' && !f.oid) return toast('Выберите объект для выдачи');
      if (f.kind === 'out' && q - have > 0.0000001) return toast('Нельзя выдать ' + num(q) + ' ' + (mt.unit || '') + ': доступно только ' + num(have) + ' ' + (mt.unit || ''));
      var rec = { id:uid(), d:f.d, mid:f.mid, qty:q, kind:f.kind, oid:f.oid || '', price:f.kind === 'in' ? +f.price || 0 : 0, note:f.note || '' };
      S.stock.push(rec);
      if (f.kind === 'in' && +f.price > 0 && confirm('Записать расход на закупку ' + rub(f.price * q) + '?')){
        var p = { id:uid(), d:f.d, kind:'out', cat:'Материалы', sum:Math.round(f.price * q), note:'Закупка: ' + mt.name, stockId:rec.id };
        var target = f.oid && byId(S.objs, f.oid); if (target) target.pays.push(p); else S.gexp.push(p);
      }
      logA('Склад: ' + (f.kind === 'in' ? 'приход ' : 'выдача ') + num(q) + ' ' + (mt.unit || '') + ' — ' + mt.name);
      save(); toast('Операция записана'); go('stock');
    })
  ]));
  syncForm();

  var bf = { q:'', scope:'active' }, balanceBox = h('div');
  var bq = h('input', { type:'search', placeholder:'Найти материал…', 'aria-label':'Поиск материала на складе' });
  var bs = h('select', { 'aria-label':'Фильтр остатков' }, [
    h('option', { value:'active', text:'Остатки и минимумы' }), h('option', { value:'all', text:'Все материалы' }), h('option', { value:'low', text:'Требуют закупки' })
  ]);
  function drawBalances(){
    summary = CRM.stockSummary(S.stock, mats);
    var query = bf.q.trim();
    var items = summary.items.filter(function(x){
      if (bf.scope === 'all') return !query || CRM.hayMatch(x.material.name, query);
      if (bf.scope === 'low' && !x.low && !x.negative) return false;
      if (bf.scope === 'active' && !x.balance && !x.min) return false;
      return !query || CRM.hayMatch(x.material.name, query);
    });
    var rows = items.map(function(x){
      var minInput = inp(x.material, 'min', 'number', null, { min:'0', step:'any', style:'width:100px', 'aria-label':'Минимальный запас: ' + x.material.name });
      return [h('div', {}, [h('b', { text:x.material.name }), x.material.missing ? h('small', { class:'d bad', text:'удалён из справочника' }) : null]), num(x.balance) + ' ' + (x.material.unit || ''), minInput, rub(x.cost), h('b', { text:rub(x.value) }), h('span', { class:'pill ' + (x.negative ? 'r' : x.low ? 'y' : 'g'), text:x.negative ? 'минус' : x.low ? 'заказать' : 'норма' })];
    });
    balanceBox.innerHTML = '';
    balanceBox.appendChild(rows.length ? table(['Материал', 'Остаток', 'Минимум', 'Средняя закупка', 'Стоимость', 'Статус'], rows, [3, 4]) : empty(bf.scope === 'active' && !query ? 'Остатков пока нет. Выберите «Все материалы», чтобы заранее задать минимальные запасы.' : 'По этим условиям материалов нет.'));
  }
  bq.oninput = function(){ bf.q = bq.value; drawBalances(); };
  bs.onchange = function(){ bf.scope = bs.value; drawBalances(); };
  w.appendChild(card('Остатки и минимальные запасы', [h('div', { class:'row ops-filter' }, [bq, bs]), h('small', { class:'muted', text:'Средняя закупка считается по приходам с ценой. Минимум сохраняется прямо в строке; при его достижении материал попадёт в «Требуют внимания».' }), balanceBox]));
  drawBalances();

  var mf = { q:'', mid:'', kind:'' }, movementBox = h('div');
  var mq = h('input', { type:'search', placeholder:'Материал, объект или комментарий…', 'aria-label':'Поиск по движению склада' });
  var mm = h('select', { 'aria-label':'Материал в движении' }, [h('option', { value:'', text:'Все материалы' })].concat(mats.map(function(m){ return h('option', { value:m.id, text:m.name }); })));
  var mk = h('select', { 'aria-label':'Тип движения' }, [h('option', { value:'', text:'Приход и выдача' }), h('option', { value:'in', text:'Только приход' }), h('option', { value:'out', text:'Только выдача' })]);
  function drawMovements(){
    var list = S.stock.slice().reverse().filter(function(m){
      if (mf.mid && m.mid !== mf.mid) return false;
      if (mf.kind && m.kind !== mf.kind) return false;
      var mt = byId(mats, m.mid), o = byId(S.objs, m.oid);
      return !mf.q.trim() || CRM.hayMatch([mt && mt.name, o && o.num, o && o.name, m.note].join(' '), mf.q);
    });
    var rows = list.slice(0, 300).map(function(m){
      var mt = byId(mats, m.mid), o = byId(S.objs, m.oid);
      var remove = h('button', { class:'x', text:'×', title:'Удалить операцию', 'aria-label':'Удалить операцию ' + (mt ? mt.name : ''), onclick:function(){
        var next = S.stock.filter(function(x){ return x !== m; }), after = CRM.stockBalance(next)[m.mid] || 0;
        if (after < -0.0000001) return toast('Нельзя удалить операцию: последующие выдачи приведут склад к отрицательному остатку');
        if (!confirm('Удалить операцию склада? Финансовые записи, если они были созданы отдельно, останутся без изменений.')) return;
        S.stock.splice(S.stock.indexOf(m), 1); logA('Склад: удалена операция — ' + (mt ? mt.name : m.mid)); save(); go('stock');
      } });
      return [fdate(m.d), mt ? mt.name : 'Материал недоступен', m.kind === 'in' ? 'приход' : 'выдача', h('span', { class:m.kind === 'in' ? 'ok' : 'bad', text:(m.kind === 'in' ? '+' : '−') + num(m.qty) + ' ' + (mt && mt.unit || '') }), o ? h('a', { href:'#', text:'№' + o.num, onclick:function(e){ e.preventDefault(); go('obj', o.id + '|mats'); } }) : '—', m.note || '', remove];
    });
    movementBox.innerHTML = '';
    movementBox.appendChild(rows.length ? table(['Дата', 'Материал', 'Операция', 'Количество', 'Объект', 'Комментарий', ''], rows, []) : empty('Операций по этим условиям нет.'));
    if (list.length > 300) movementBox.appendChild(h('small', { class:'muted', text:'Показаны последние 300 из ' + list.length + '. Полный список доступен в Excel.' }));
  }
  mq.oninput = function(){ mf.q = mq.value; drawMovements(); };
  mm.onchange = function(){ mf.mid = mm.value; drawMovements(); };
  mk.onchange = function(){ mf.kind = mk.value; drawMovements(); };
  w.appendChild(card('Движение', [h('div', { class:'row ops-filter' }, [mq, mm, mk]), movementBox]));
  drawMovements();
};

function opsMoneyLedger(w){
  var u = uiGet(), f = { q:u.moneyLedgerQ || '', kind:u.moneyLedgerKind || '', per:u.moneyLedgerPer || 'all' }, listBox = h('div');
  var q = h('input', { type:'search', value:f.q, placeholder:'Статья, комментарий, объект или сотрудник…', 'aria-label':'Поиск по журналу операций' });
  var kind = h('select', { 'aria-label':'Тип финансовой операции' }, [h('option', { value:'', text:'Приход и расход' }), h('option', { value:'in', text:'Только приход' }), h('option', { value:'out', text:'Только расход' })]);
  var per = h('select', { 'aria-label':'Период финансовых операций' }, [h('option', { value:'all', text:'За всё время' }), h('option', { value:'month', text:'Этот месяц' }), h('option', { value:'30', text:'Последние 30 дней' }), h('option', { value:'90', text:'Последние 90 дней' })]);
  kind.value = f.kind; per.value = f.per;
  function persist(){ uiSet('moneyLedgerQ', f.q); uiSet('moneyLedgerKind', f.kind); uiSet('moneyLedgerPer', f.per); }
  function filtered(){
    var from = f.per === 'month' ? today().slice(0, 7) + '-01' : /^\d+$/.test(f.per) ? CRM.addDays(today(), 1 - +f.per) : '';
    return CRM.cashLedger(S.objs, S.gexp).filter(function(x){
      if (from && x.d < from) return false;
      if (f.kind && x.kind !== f.kind) return false;
      return !f.q.trim() || CRM.hayMatch([x.cat, x.note, x.onum, x.oname, crewName(x.who)].join(' '), f.q);
    });
  }
  function exportRows(L){
    var rows = [['Дата', 'Тип', 'Статья', 'Объект', 'Сотрудник', 'Комментарий', 'Приход', 'Расход']];
    L.slice().reverse().forEach(function(x){ rows.push([x.d, x.kind === 'in' ? 'Приход' : 'Расход', x.cat, x.oid ? '№' + x.onum + ' ' + x.oname : 'Общие операции компании', crewName(x.who) || '', x.note, x.kind === 'in' ? x.sum : '', x.kind === 'out' ? x.sum : '']); });
    saveBook('operacii-' + today() + '.xlsx', [{ name:'Журнал операций', rows:rows, cols:[13, 12, 22, 36, 24, 42, 15, 15] }]);
    logA('Финансы: выгружен журнал операций');
  }
  function draw(){
    var L = filtered(), inc = L.reduce(function(a, x){ return a + (x.kind === 'in' ? x.sum : 0); }, 0), out = L.reduce(function(a, x){ return a + (x.kind === 'out' ? x.sum : 0); }, 0);
    var rows = L.slice(0, 300).map(function(x){
      var obj = x.oid ? h('a', { href:'#', text:'№' + x.onum + ' ' + x.oname, onclick:function(e){ e.preventDefault(); go('obj', x.oid + '|money'); } }) : h('span', { class:'muted', text:'Общие операции компании' });
      return [fdate(x.d), obj, x.cat + (x.who ? ' · ' + crewName(x.who) : ''), x.note || '—', h('b', { class:x.kind === 'in' ? 'ok' : 'bad', text:(x.kind === 'in' ? '+' : '−') + rub(x.sum) })];
    });
    listBox.innerHTML = '';
    listBox.appendChild(h('div', { class:'ops-ledger-summary', role:'status' }, [
      h('span', {}, ['Найдено: ', h('b', { text:String(L.length) })]),
      h('span', { class:'ok', text:'Приход ' + rub(inc) }),
      h('span', { class:'bad', text:'Расход ' + rub(out) }),
      h('span', {}, ['Итог: ', h('b', { text:rub(inc - out) })])
    ]));
    listBox.appendChild(rows.length ? table(['Дата', 'Объект', 'Статья', 'Комментарий', 'Сумма'], rows, [4]) : empty('Операций по этим условиям нет.'));
    if (L.length > 300) listBox.appendChild(h('small', { class:'muted', text:'Показаны последние 300 из ' + L.length + '. В Excel выгружается вся текущая выборка.' }));
  }
  q.oninput = function(){ f.q = q.value; persist(); draw(); };
  kind.onchange = function(){ f.kind = kind.value; persist(); draw(); };
  per.onchange = function(){ f.per = per.value; persist(); draw(); };
  var reset = btn('', 'Сбросить', 'lt xs', function(){ f.q = ''; f.kind = ''; f.per = 'all'; q.value = ''; kind.value = ''; per.value = 'all'; persist(); draw(); });
  var excel = btn('xls', 'Выгрузить выборку', 'lt xs', function(){ exportRows(filtered()); });
  w.appendChild(card(h('div', { class:'row' }, [h('h3', { text:'Журнал всех операций' }), h('span', { class:'sp' }), excel]), [
    h('small', { class:'muted', text:'Приходы и расходы по всем объектам и общие операции компании. Здесь удобно сверить кассу без открытия каждой сметы.' }),
    h('div', { class:'row ops-filter' }, [q, kind, per, reset]), listBox
  ], 'ops-ledger'));
  draw();
}
var opsMoneyBase = V.money;
V.money = function(w){ opsMoneyBase.apply(this, arguments); opsMoneyLedger(w); };

var opsPersonBase = V.person;
V.person = function(w){
  opsPersonBase.apply(this, arguments);
  var accessLink = w.querySelector('[data-ops-access]');
  if (accessLink) accessLink.onclick = function(e){ e.preventDefault(); go('access'); };
};

var opsAttnBase = attnItems;
attnItems = function(){
  var A = opsAttnBase();
  if (can('stock')) CRM.stockSummary(S.stock || [], S.cat.mats || []).items.forEach(function(x){
    if (!x.low || x.negative) return;
    A.push({ sev:x.balance <= 0 ? 'r' : 'y', icon:'box', text:(x.balance <= 0 ? 'Закончился материал: ' : 'Минимальный остаток: ') + x.material.name + ' — доступно ' + num(x.balance) + ' ' + (x.material.unit || '') + ' при минимуме ' + num(x.min) + ' ' + (x.material.unit || ''), view:'stock', arg:null, grp:'stock' });
  });
  return A;
};

/* ================= запуск ================= */
`.split('\n')
  };
  window.DPRO_PATCHES = (window.DPRO_PATCHES || []).concat([patch]);
  window.DPRO_REPLACEMENTS = (window.DPRO_REPLACEMENTS || []).concat([
    { name:'местные календарные даты', find:'.toISOString().slice(0, 10)', replace:'.dproDate()', count:30 },
    { name:'местные календарные месяцы', find:'.toISOString().slice(0, 7)', replace:'.dproMonth()', count:3 },
    { name:'рабочий переход к правам роли', find:'<a href="#" onclick="return false">Изменить права роли</a>', replace:'<a href="#access" data-ops-access>Изменить права роли</a>', count:1 },
    { name:'себестоимость приёмки поставщика', find:"S.stock.push({ id:uid(), mid:x.mid, kind:'in', qty:+x.recv, d:today(), note:'Заказ №' + r.num });", replace:"S.stock.push({ id:uid(), mid:x.mid, kind:'in', qty:+x.recv, d:today(), price:+x.price || 0, note:'Заказ №' + r.num });", count:1 }
  ]);
})();
