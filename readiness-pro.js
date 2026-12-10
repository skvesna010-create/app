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
      name:'обёртка заявок с сайта передаёт флаг слияния синхронизации',
      find:"applyRecs = function(L, st){ var fresh = L.filter(function(r){ return r.c === 'deals' && r.d && r.d.api && !byId(S.deals, r.i); }); var n = applyRecs0(L, st);",
      replace:"applyRecs = function(L, st, merge){ var fresh = L.filter(function(r){ return r.c === 'deals' && r.d && r.d.api && !byId(S.deals, r.i); }); var n = applyRecs0(L, st, merge);",
      count:1
    },
    {
      name:'обёртка справочника передаёт флаг слияния синхронизации',
      find:"applyRecs = function(L, st){ var n = applyRecsP(L, st);",
      replace:"applyRecs = function(L, st, merge){ var n = applyRecsP(L, st, merge);",
      count:1
    },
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

  window.DPRO_PATCHES = window.DPRO_PATCHES.concat([{
    name:'синхронизация без потери правок двух устройств',
    start:'function syncNow(){',
    end:'function afterRemote(){',
    source:`/* Синхронизация без потери правок: сначала забираем изменения коллег, сливаем их со своими
   (по полям и по строкам — CRM.merge3, общая база хранится в IndexedDB), потом отправляем своё. */
var SYB = null, SYBdirty = {};
function sybDb(){ return new Promise(function(ok, no){ var r = indexedDB.open('dproSync', 1); r.onupgradeneeded = function(){ r.result.createObjectStore('b'); }; r.onsuccess = function(){ ok(r.result); }; r.onerror = function(){ no(r.error); }; }); }
function sybLoad(){ if (SYB) return Promise.resolve(SYB); SYB = {};
  return sybDb().then(function(db){ return new Promise(function(ok){ var t = db.transaction('b', 'readonly'), st = t.objectStore('b'), rq = st.openCursor();
    rq.onsuccess = function(){ var c = rq.result; if (c){ SYB[c.key] = c.value; c.continue(); } else ok(SYB); }; rq.onerror = function(){ ok(SYB); }; }); }).catch(function(){ return SYB; }); }
function sybSet(k, v){ if (!SYB) return; if (v === undefined) delete SYB[k]; else SYB[k] = JSON.parse(JSON.stringify(v)); SYBdirty[k] = 1; }
function sybFlush(){ var ks = Object.keys(SYBdirty); if (!ks.length) return Promise.resolve(); SYBdirty = {};
  return sybDb().then(function(db){ return new Promise(function(ok){ var t = db.transaction('b', 'readwrite'), st = t.objectStore('b'); ks.forEach(function(k){ if (k in SYB) st.put(SYB[k], k); else st.delete(k); }); t.oncomplete = ok; t.onerror = ok; t.onabort = ok; }); }).catch(function(){}); }
function syncNow(){ if (!SRV.on() || syncBusy || !navigator.onLine) return Promise.resolve(); syncBusy = true; var st = synState(); st.h = st.h || {};
  if (st.hv !== 2){ var R0 = toRecs(); Object.keys(st.h).forEach(function(k){ if (k in R0 && st.h[k] === hs32(JSON.stringify(R0[k]))) st.h[k] = hs32(canon(R0[k])); }); st.hv = 2; synSave(st); }
  var out = [];
  return sybLoad().then(function(){ return SRV.req('GET', '/sync?since=' + (st.rev || 0)); }).then(function(j){
    var ch = applyRecs(j.recs || [], st, true); st.rev = j.rev; synSave(st); if (ch) afterRemote();
    var R = toRecs();
    Object.keys(R).forEach(function(k){ if (/#arr$/.test(k)) return; var hv = hs32(canon(R[k])); if (st.h[k] !== hv){ var p = k.indexOf('|'); out.push({ c:k.slice(0, p), i:k.slice(p + 1), d:R[k], _k:k, _h:hv }); } });
    Object.keys(st.h).forEach(function(k){ if (!(k in R) && !/^_\\|/.test(k)){ var p = k.indexOf('|'); out.push({ c:k.slice(0, p), i:k.slice(p + 1), x:1, _k:k }); } });
    if (!out.length) return;
    return SRV.req('POST', '/sync', { recs:out.map(function(r){ return { c:r.c, i:r.i, d:r.d, x:r.x }; }) }).then(function(j2){ var den = {}; (j2.denied || []).forEach(function(d){ den[d.replace(':', '|')] = 1; });
      out.forEach(function(r){ if (den[r._k]) return; if (r.x){ delete st.h[r._k]; sybSet(r._k); } else { st.h[r._k] = r._h; sybSet(r._k, r.d); } });
      if (j2.denied && j2.denied.length) console.warn('Нет прав на запись', j2.denied);
      /* сервер не принял часть правок (нет прав) и вернул сохранённую версию — показываем её, чтобы не отправлять одно и то же снова */
      if (j2.back && j2.back.length){ j2.back.forEach(function(r){ delete st.h[r.c + '|' + r.i]; }); if (applyRecs(j2.back, st)) afterRemote(); toast('Часть изменений не сохранена: на это нужны права руководителя'); }
      synSave(st); });
  }).then(function(){ syncMark(); return sybFlush(); }).catch(function(e){ syncMark(e.message); }).then(function(){ syncBusy = false; });
}
/* merge=true — обычная синхронизация: если запись менялась и здесь, и у коллеги, правки сливаются */
function applyRecs(L, st, merge){ var n = 0, merged = 0;
  L.forEach(function(r){ var k = r.c + '|' + r.i;
    if (r.c === '_'){ if (r.x || COLLS[r.i] || (Array.isArray(r.d) && !r.d.length && Array.isArray(S[r.i]) && S[r.i].length && S[r.i][0] && S[r.i][0].id)) return; var cur = canon(S[r.i]), nv = canon(r.d), nh = hs32(nv); if (cur === nv || st.h[k] === nh){ st.h[k] = st.h[k] || nh; sybSet(k, r.d); return; }
      if (merge && st.h[k] && hs32(cur) !== st.h[k] && S[r.i] !== undefined){ var mv = CRM.merge3(SYB ? SYB[k] : undefined, S[r.i], r.d); S[r.i] = mv; st.h[k] = nh; sybSet(k, r.d); n++; if (canon(mv) !== nv) merged++; return; }
      S[r.i] = r.d; st.h[k] = nh; sybSet(k, r.d); n++; return; }
    var arr = S[r.c] = Array.isArray(S[r.c]) ? S[r.c] : [], idx = -1; for (var i = 0; i < arr.length; i++) if (arr[i].id === r.i){ idx = i; break; }
    if (r.x){ if (idx > -1){ arr.splice(idx, 1); n++; } delete st.h[k]; sybSet(k); return; }
    if (merge && idx < 0 && st.h[k]) return;   /* удалено здесь и ещё не отправлено — удаление уйдёт следующим шагом */
    var j = canon(r.d), jh = hs32(j); if (idx > -1 && (canon(arr[idx]) === j || st.h[k] === jh)){ if (!st.h[k]) st.h[k] = jh; sybSet(k, r.d); return; }
    var nd = r.d;
    if (merge && idx > -1 && st.h[k] && hs32(canon(arr[idx])) !== st.h[k]){ nd = CRM.merge3(SYB ? SYB[k] : undefined, JSON.parse(JSON.stringify(arr[idx])), r.d); if (canon(nd) !== j) merged++; }
    if (idx > -1){ var o = arr[idx]; Object.keys(o).forEach(function(kk){ delete o[kk]; }); Object.assign(o, nd); } else arr.unshift(nd); st.h[k] = jh; sybSet(k, r.d); n++; });
  if (n) localStorage.setItem(KEY, JSON.stringify(S));
  if (merged){ try { toast(merged === 1 ? 'Объединил ваши правки с правками коллеги' : 'Объединил ваши правки с правками коллег: ' + merged); } catch(e){} }
  return n; }
`.split('\n')
  }]);
})();
