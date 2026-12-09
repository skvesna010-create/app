/* Домилия Про — целостность данных, прямые права доступа и защита операций. */
(function(){
  'use strict';
  if (!window.CRM) throw new Error('CRM должна загрузиться перед readiness-pro.js');

  window.DPRO_PATCHES = (window.DPRO_PATCHES || []).concat([{
    name:'приёмка через проверенную временную форму',
    start:'function receiveDlg(r){',
    end:'function supPayDlg(',
    source:`function receiveDlg(r){
  r.photos = r.photos || [];
  var fi = h('input', { type:'file', accept:'image/*' });
  var values = r.items.map(function(x){ return { value:x.recv == null ? x.q : x.recv }; });
  var rows = r.items.map(function(x, i){ return h('div', { class:'grid2' }, [h('span', { text:x.name + ' (' + num(x.q) + ' ' + x.unit + ')' }), inp(values[i], 'value', 'number', null, { min:'0', step:'any' })]); });
  var box = dlg('Приёмка на объекте', [h('small', { class:'muted', text:'Проверьте, сколько фактически привезли. Если меньше — укажите, разница будет видна в материалах объекта.' })].concat(rows).concat([fieldD('Фото накладной', fi), h('div', { class:'row' }, [h('span', { class:'sp' }), btn('check', 'Принято', '', function(){
    if (values.some(function(x){ return !isFinite(+x.value) || +x.value < 0; })) return toast('Принятое количество не может быть отрицательным или нечисловым');
    var f = fi.files[0], done = function(){
      r.st = 'received'; r.recvAt = today();
      r.items.forEach(function(x, i){
        x.recv = +values[i].value || 0;
        if (x.mid && x.recv > 0){
          S.stock.push({ id:uid(), mid:x.mid, kind:'in', qty:+x.recv, d:today(), note:'Заказ №' + r.num });
          if (r.oid) S.stock.push({ id:uid(), mid:x.mid, kind:'out', qty:x.recv, oid:r.oid, d:today(), note:'Заказ №' + r.num + ' — на объект' });
        }
      });
      logA('Заказ №' + r.num + ' принят на объекте'); save(); box.remove(); go('order', r.id);
    };
    if (!f) return done();
    toast('Подготавливаю фото…');
    Promise.all([shrink(f, 1800, 0.8), shrink(f, 300, 0.7)]).then(function(x){ var pid = uid(); r.photos.push({ id:pid, k:'Накладная', at:today() }); return idbPut('ph', { id:pid, full:x[0], th:x[1] }); }).then(done);
  })])]));
}
`.split('\n')
  }]);

  window.DPRO_REPLACEMENTS = (window.DPRO_REPLACEMENTS || []).concat([
    {
      name:'безопасная нормализация состояния при запуске',
      find:'if (!S || !S.cat) S = fresh();',
      replace:`var readinessState = S && CRM.normalizeBackup(S);
if (!readinessState || !readinessState.ok) S = fresh(); else S = readinessState.data;`,
      count:1
    },
    {
      name:'синхронное сохранение последнего ввода',
      find:`function save(){ clearTimeout(saveT); saveT = setTimeout(function(){ try { localStorage.setItem(KEY, JSON.stringify(S)); var sv = $('#saved'); if (sv) sv.textContent = 'Сохранено · ' + new Date().toLocaleTimeString('ru-RU', { hour:'2-digit', minute:'2-digit' }); } catch(e){ toast('Мало места в браузере: удалите фото или сделайте копию и очистите старые объекты'); } }, 250);  if (typeof cabAuto === "function") cabAuto(); }`,
      replace:`function flushSave(){
  clearTimeout(saveT); saveT = null;
  try {
    localStorage.setItem(KEY, JSON.stringify(S));
    var sv = $('#saved'); if (sv) sv.textContent = 'Сохранено · ' + new Date().toLocaleTimeString('ru-RU', { hour:'2-digit', minute:'2-digit' });
    return true;
  } catch(e){ toast('Мало места в браузере: удалите фото или сделайте копию и очистите старые объекты'); return false; }
}
function save(){ clearTimeout(saveT); saveT = setTimeout(flushSave, 250); if (typeof cabAuto === "function") cabAuto(); }
/* дописываем только несохранённое: иначе закрытие старой вкладки затёрло бы свежие правки из другой */
window.addEventListener('pagehide', function(){ if (saveT) flushSave(); });
document.addEventListener('visibilitychange', function(){ if (document.visibilityState === 'hidden' && saveT) flushSave(); });`,
      count:1
    },
    {
      name:'проверенная и атомарная загрузка резервной копии',
      find:`fi.onchange = function(){ var r = new FileReader(); r.onload = function(){ try { var d = JSON.parse(r.result); if (!d.cat) throw 0; if (confirm('Заменить все данные данными из файла?')){ S = d; save(); go('home'); toast('Данные загружены'); } } catch(e){ toast('Это не файл копии Домилия Про'); } }; r.readAsText(fi.files[0]); };`,
      replace:`fi.onchange = function(){
  var file = fi.files && fi.files[0]; if (!file) return;
  fi.value = '';
  var r = new FileReader();
  r.onload = function(){
    var checked;
    try { checked = CRM.normalizeBackup(JSON.parse(r.result)); }
    catch(e){ toast('Это не файл копии Домилия Про'); return; }
    if (!checked.ok){ toast(checked.error || 'Это не файл копии Домилия Про'); return; }
    if (!confirm('Заменить все данные проверенными данными из файла?')) return;
    var hadPending = saveT !== null;
    clearTimeout(saveT); saveT = null;
    try {
      /* setItem атомарен: при ошибке старая запись и живой S остаются без изменений. */
      localStorage.setItem(KEY, JSON.stringify(checked.data));
    } catch(e){
      if (hadPending) saveT = setTimeout(flushSave, 0);
      toast('Не удалось сохранить копию. Текущие данные не изменены; освободите место и повторите');
      return;
    }
    S = checked.data;
    if (typeof cabAuto === 'function') cabAuto();
    go('home');
    toast('Данные загружены' + (checked.skipped ? '; пропущено повреждённых записей: ' + checked.skipped : ''));
  };
  r.onerror = function(){ toast('Не удалось прочитать файл копии'); };
  r.readAsText(file);
};`,
      count:1
    },
    {
      name:'создатель нового отдельного клиента',
      find:`function newClient(name, phone){ var c = { id:uid(), name:name || 'Новый клиент', phone:phone || '', email:'', addr:'', note:'', at:today(), kind:'fl' }; S.clients.unshift(c); return c; }`,
      replace:`function newClient(name, phone){ var c = { id:uid(), name:name || 'Новый клиент', phone:phone || '', email:'', addr:'', note:'', at:today(), kind:'fl', createdBy:me().id || '' }; S.clients.unshift(c); return c; }`,
      count:1
    },
    {
      name:'единое правило видимости клиента',
      find:`function seeDeal(d){ var l = lvl('crm'), m = me(), o = d.oid && byId(S.objs, d.oid); return CRM.seeDeal(l, m.id, d, o || null, o ? mine(o) : false); }`,
      replace:`function seeDeal(d){ var l = lvl('crm'), m = me(), o = d.oid && byId(S.objs, d.oid); return CRM.seeDeal(l, m.id, d, o || null, o ? mine(o) : false); }
function seeClient(c){ var m = me(); return CRM.seeClient(lvl('crm'), m.id, c, S.deals.filter(seeDeal), S.objs.filter(seeObj)); }`,
      count:1
    },
    {
      name:'запрет прямых ссылок на чужие заявки и клиентов',
      find:`if (v === 'obj'){ var o = byId(S.objs, String(a || '').split('|')[0]); if (o && !seeObj(o)){ toast('Этот объект закреплён за другим сотрудником'); v = 'objs'; a = null; } }`,
      replace:`if (v === 'obj'){ var o = byId(S.objs, String(a || '').split('|')[0]); if (o && !seeObj(o)){ toast('Этот объект закреплён за другим сотрудником'); v = 'objs'; a = null; } }
  if (v === 'order' && a && byId(S.orders, String(a)) && !byId(S.deals, String(a))) v = 'supplierOrder';
  if (v === 'deal'){ var deniedDeal = byId(S.deals, String(a || '')); if (deniedDeal && !seeDeal(deniedDeal)){ toast('Эта заявка закреплена за другим сотрудником'); v = 'crm'; a = null; } }
  if (v === 'client'){ var deniedClient = byId(S.clients, String(a || '')); if (deniedClient && !seeClient(deniedClient)){ toast('Этот клиент закреплён за другим сотрудником'); v = 'clients'; a = null; } }`,
      count:1
    },
    {
      name:'список клиентов использует правило прямых ссылок',
      find:`if (lvl('crm') === 'own') S.clients = keepC.filter(function(c){ return S.deals.some(function(d){ return d.cid === c.id; }) || S.objs.some(function(o){ return o.cid === c.id; }); });`,
      replace:`if (lvl('crm') === 'own') S.clients = keepC.filter(seeClient);`,
      count:1
    },
    {
      name:'положительная сумма и дата финансовой операции',
      find:`function(){ if (!+f.sum) return toast('Впишите сумму'); onAdd(`,
      replace:`function(){ if (!CRM.positiveAmount(f.sum)) return toast('Сумма должна быть больше нуля'); if (!CRM.isDateISO(f.d)) return toast('Проверьте дату операции'); onAdd(`,
      count:1
    },
    {
      name:'положительная сумма и дата оплаты поставщику',
      find:`function(){ if (!+f.sum) return toast('Сумма?');
    r.pays.push(`,
      replace:`function(){ if (!CRM.positiveAmount(f.sum)) return toast('Сумма должна быть больше нуля'); if (!CRM.isDateISO(f.d)) return toast('Проверьте дату оплаты');
    r.pays.push(`,
      count:1
    },
    {
      name:'быстрая выдача не уводит склад в минус',
      find:`function(){ S.stock.push({ id:uid(), d:today(), mid:x.m.id, qty:need - got, kind:'out', oid:o.id, note:'по смете' });`,
      replace:`function(){ var q = need - got, have = +stockBal()[x.m.id] || 0; if (!isFinite(q) || q <= 0) return toast('Проверьте количество материала'); if (q - have > 0.0000001) return toast('Недостаточно материала «' + x.m.name + '»: доступно ' + num(have) + ' ' + (x.m.unit || '')); S.stock.push({ id:uid(), d:today(), mid:x.m.id, qty:q, kind:'out', oid:o.id, note:'по смете' });`,
      count:1
    },
    {
      name:'отдельный маршрут карточки заказа поставщику',
      find:'V.order = function(w, id){ var r = byId(S.orders, id);',
      replace:'V.supplierOrder = function(w, id){ var r = byId(S.orders, id);',
      count:1
    },
    {
      name:'все переходы закупок ведут в карточку поставщика',
      find:"go('order', r.id)",
      replace:"go('supplierOrder', r.id)",
      count:10
    },
    {
      name:'заявка закупки ведёт в карточку поставщика',
      find:"go('order', x.id)",
      replace:"go('supplierOrder', x.id)",
      count:1
    },
    {
      name:'разные права для CRM-заказа и заказа поставщику',
      find:"VPERM.order = 'stock'; VPERM.sched = 'objs';",
      replace:"VPERM.supplierOrder = 'stock'; VPERM.order = 'crm'; VPERM.sched = 'objs';",
      count:1
    },
    {
      name:'подсветка меню для двух видов заказов',
      find:'var goUI = go;',
      replace:"NAVHL.supplierOrder = 'buy'; NAVHL.order = 'crm';\nvar goUI = go;",
      count:1
    }
  ]);
})();
