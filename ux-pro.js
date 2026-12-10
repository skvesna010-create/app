/* Удобство экранов CRM без изменения логики: карточка заявки, воронка, главная, объекты.
   Работает поверх готовой разметки: переставляет и сворачивает блоки, обработчики не трогает. */
(function(){
  'use strict';
  var patch = {
    start: '/* ================= запуск =================',
    end: 'renderNav();',
    source: `/* ---------- карточка заявки ---------- */
function uxDeal(){ var v = document.getElementById('view'); if (!v) return;
  var mp = v.querySelector('.dealtop .mpath'); if (mp && !mp.closest('.mpath-d')){
    var sel = mp.querySelector('.pathsel'), nx = mp.querySelector('.mst.nx'), done = mp.querySelectorAll('.mst.dn').length, all = mp.querySelectorAll('.mst').length;
    var sum = h('summary', {}, [h('b', { text:'Путь клиента' }), h('span', { class:'mpd-v', text:(sel && sel.selectedOptions[0] ? sel.selectedOptions[0].text : '') }),
      nx ? h('span', { class:'mpd-n', text:'следующий шаг: ' + (nx.querySelector('b, strong, span:not(:first-child)') || nx).textContent.replace(/^\\d+\\s*/, '').replace(/следующий шаг/i, '').trim() }) : null,
      all ? h('small', { class:'mpd-c', text:done + ' из ' + all }) : null]);
    var d = h('details', { class:'mpath-d' }, [sum]); var keep = false; try { keep = localStorage.getItem('dproPathOpen') === '1'; } catch(e){}
    d.open = keep; d.addEventListener('toggle', function(){ try { localStorage.setItem('dproPathOpen', d.open ? '1' : '0'); } catch(e){} });
    mp.parentNode.insertBefore(d, mp); d.appendChild(mp); }
  /* «Нет следующего шага» — одно предупреждение: справа, если колонки рядом; иначе сверху */
  var L = v.querySelector('.dll > .dealtop .hint.r') || v.querySelector('.dll .hint.r'), R = v.querySelector('.dlr .tlp .hint.r'), dll = v.querySelector('.dll'), dlr = v.querySelector('.dlr');
  if (L && R && dll && dlr){ var side = Math.abs(dll.getBoundingClientRect().top - dlr.getBoundingClientRect().top) < 40; L.classList.toggle('ux-dup', side); R.classList.toggle('ux-dup', !side); }
}
var _goUx = go; go = function(v, a){ _goUx(v, a); try { if (v === 'deal') uxDeal(); } catch(e){ console.warn('ux', e); } };
window.addEventListener('resize', function(){ if (view === 'deal') try { uxDeal(); } catch(e){} });
/* ---------- ставки мастерам: % от цены клиенту ---------- */
function uxRatesCard(w){
  var secs = Object.keys(S.cat.works.reduce(function(a, x){ a[x.sec] = 1; return a; }, {})), total = S.cat.works.length, zero = S.cat.works.filter(function(x){ return !(+x.mprice > 0); }).length;
  var f = { pct:'', sec:'', only:true, objs:true };
  var only = h('input', { type:'checkbox', checked:true }), objs = h('input', { type:'checkbox', checked:true }); only.onchange = function(){ f.only = only.checked; }; objs.onchange = function(){ f.objs = objs.checked; };
  w.appendChild(card('Ставки мастерам от цены', [
    h('div', { class:zero ? 'hint y' : 'hint g', text:zero ? 'Без ставки мастеру: ' + zero + ' из ' + total + ' работ. Пока ставки нет, зарплата по смете считается 0 ₽ и прибыль завышена.' : 'Ставки мастерам заданы у всех работ.' }),
    h('div', { class:'grid4' }, [field('Мастеру, % от цены клиенту', inp(f, 'pct', 'number', null, { placeholder:'например 50', min:'1', max:'100' })), field('Раздел', sel(f, 'sec', [['', 'Все разделы']].concat(secs.map(function(x){ return [x, x]; }))))]),
    h('label', { class:'chk' }, [only, 'Только где ставки нет (свои ставки не трогать)']),
    h('label', { class:'chk' }, [objs, 'Подставить и в открытые сметы, где ставка 0']),
    btn('', 'Проставить ставки', '', function(){ var p = +f.pct; if (!(p > 0 && p <= 100)) return toast('Укажите процент от 1 до 100');
      var n = 0, byId0 = {}; S.cat.works.forEach(function(x){ if (f.sec && x.sec !== f.sec) return; if (f.only && +x.mprice > 0) return; x.mprice = Math.round((+x.price || 0) * p / 100); byId0[x.id] = x; n++; });
      var nl = 0; if (f.objs) S.objs.forEach(function(o){ if (o.status === 'Сдан' || o.status === 'Отказ') return; (o.rooms || []).forEach(function(r){ (r.lines || []).forEach(function(l){ var c = byId0[l.wid]; if (c && !(+l.mprice > 0)){ l.mprice = c.mprice; nl++; } }); }); });
      logA('Справочник: ставки мастерам ' + p + '% от цены (' + n + ' работ' + (nl ? ', в сметах строк: ' + nl : '') + ')'); save(); toast('Ставки проставлены: ' + n + ' работ' + (nl ? ', в сметах — ' + nl + ' строк' : '')); go('cat', 'bulk'); })]));
}
/* последний этап добирает копейки округления, чтобы долг не оставался «1 ₽» */
function uxStageSum(o, C, s){ var base = Math.round(C.total * s.pct / 100), st = o.stages || [], all = st.reduce(function(a, x){ return a + (+x.pct || 0); }, 0);
  if (Math.abs(all - 100) > 0.001 || st.some(function(x){ return x !== s && !x.paid; })) return base;
  var paid = (o.pays || []).filter(function(p){ return p.kind === 'in' && /^Этап: /.test(p.note || ''); }).reduce(function(a, p){ return a + (+p.sum || 0); }, 0), rest = Math.round(C.total) - paid;
  return rest > 0 && Math.abs(rest - base) <= st.length ? rest : base; }
/* ---------- выплаты мастерам разносятся по объектам, где они работали ---------- */
function uxAlloc(c){ var L = [];
  S.objs.forEach(function(o){ if (o.status === 'Отказ') return; var b = objCalc(o).byMaster[c.id]; var earned = b ? b.earned : 0; if (!(earned > 0)) return;
    var paid = (o.pays || []).filter(function(p){ return p.kind === 'out' && p.who === c.id; }).reduce(function(a, p){ return a + (+p.sum || 0); }, 0);
    if (earned - paid > 0.5) L.push({ o:o, due:earned - paid }); });
  return L.sort(function(a, b){ return (a.o.num || 0) - (b.o.num || 0); }); }
function uxPaySplit(c, p){ var rest = +p.sum || 0, parts = [];
  uxAlloc(c).forEach(function(x){ var s = Math.min(rest, Math.round(x.due)); if (s > 0){ x.o.pays.push(Object.assign({}, p, { id:uid(), sum:s })); rest -= s; parts.push('№' + x.o.num + ' — ' + rub(s)); } });
  if (rest > 0){ S.gexp.push(Object.assign({}, p, { id:uid(), sum:rest })); parts.push('общие — ' + rub(rest)); }
  toast('Выплата разнесена: ' + parts.join(', ')); }
/* ---------- договор подписан на бумаге ---------- */
function uxSigned(o){ if (!confirm('Отметить, что договор с клиентом подписан?')) return; o.contractSigned = today(); if (!o.contractAt) o.contractAt = today(); logA('№' + o.num + ': договор подписан'); try { uxDealFollow(o, 'Договор'); } catch(e){} save(); go('obj', o.id); }
/* ---------- лента команды: вложения из галереи уходят на сервер, их видят все ---------- */
var _fAddUx = fAddMedia;
fAddMedia = function(list, files, done){ if (!SRV.on()) return _fAddUx(list, files, done);
  var arr = [].slice.call(files || []); if (!arr.length) return done(); var n = 0; function fin(){ if (++n === arr.length) done(); }
  arr.forEach(function(f){ var id = 'f' + uid(), at = new Date().toISOString(), isV = /^video\\//.test(f.type) || /\\.(mp4|mov|m4v|webm|3gp)$/i.test(f.name || '');
    if (isV){ if (f.size > 300 * 1048576){ toast('Видео больше 300 МБ — снимите короче'); return fin(); }
      var mv = { id:id, k:'v', up:1, at:at, by:fMe(), mt:f.type || 'video/mp4' }; list.push(mv); fin();
      mediaUp(id, f, ((f.name || '').split('.').pop() || 'mp4').toLowerCase().slice(0, 5), mv).then(function(ok){ if (ok){ mv.srv = 1; save(); } else toast('Видео не загрузилось — нажмите на него, чтобы повторить'); }); return; }
    Promise.all([shrink(f, 1920, 0.85), shrink(f, 360, 0.7)]).then(function(r){
      return idbPut('ph', { id:id, full:r[0], th:r[1], at:at }).then(function(){ var mp = { id:id, k:'p', up:1, at:at, by:fMe() }; list.push(mp); fin();
        return fetch(r[0]).then(function(x){ return x.blob(); }).then(function(b){ return mediaUp(id, b, 'jpg', mp); }).then(function(ok){ if (ok){ mp.srv = 1; save(); } }); }); },
      function(){ toast('Не удалось открыть «' + (f.name || 'файл') + '». Если это HEIC — выберите в галерее «Самый совместимый» формат или отправьте как JPG'); fin(); }); }); };
/* ---------- смета ↔ заявка: этап воронки двигается сам ---------- */
function uxDealFollow(o, st){ var d = (S.deals || []).filter(function(x){ return x.oid === o.id; })[0]; if (!d) return;
  var P = pipeOf(d).stages.map(function(s){ return s.n; }), ci = P.indexOf(d.stage), ti = P.indexOf(st);
  if (ti < 0 || ci >= ti || d.stage === 'Отказ' || d.stage === 'Договор') return; setStage(d, st, 'по смете №' + o.num); }
var _apprUx = approve; approve = function(o, by, code){ var r = _apprUx.apply(this, arguments); try { uxDealFollow(o, 'Подписание договора'); } catch(e){} return r; };
var _sentUx = sentLink; sentLink = function(o){ var r = _sentUx.apply(this, arguments); try { uxDealFollow(o, 'Смета отправлена'); } catch(e){} return r; };
/* ================= запуск ================= */
`.split('\n')
  };
  window.DPRO_PATCHES = (window.DPRO_PATCHES || []).concat([patch]);
  window.DPRO_REPLACEMENTS = (window.DPRO_REPLACEMENTS || []).concat([
    {
      name:'показ заказчику: в шапке помещения без зарплаты и маржи',
      find:"labEl.textContent = showPay && s ? 'зарплата ' + rub(lb) + ' · маржа ' + Math.round((1 - lb / s) * 100) + '%' :",
      replace:"labEl.textContent = showPay && s && !S.set.cview ? 'зарплата ' + rub(lb) + ' · маржа ' + Math.round((1 - lb / s) * 100) + '%' :",
      count:1
    },
    {
      name:'строка сметы: копировать в помещение, сохранить в справочник',
      find:"h('option', { value:'cat', text:'Цена из справочника' }),",
      replace:"h('option', { value:'cat', text:'Цена из справочника' }), h('option', { value:'copyto', text:'Копировать в помещение…' }), h('option', { value:'moveto', text:'Перенести в помещение…' }), h('option', { value:'tocat', text:ln.wid && workCat(ln.wid) ? 'Обновить цену в справочнике' : 'Сохранить в справочник' }),",
      count:1
    },
    {
      name:'строка сметы: обработка новых действий',
      find:"menu.onchange = function(){ var a = menu.value; menu.value = ''; if (a === 'up' && li > 0){",
      replace:"menu.onchange = function(){ var a = menu.value; menu.value = ''; if (a === 'copyto' || a === 'moveto' || a === 'tocat'){ lnAct(a, o, r, ln, after); return; } if (a === 'up' && li > 0){",
      count:1
    },
    {
      name:'комментарий для заказчика в смете клиенту',
      find:"'<div class=\"note\">' + esc(co.note) + ' Гарантия на работы",
      replace:"(o.cmt ? '<div class=\"note\"><b>Комментарий: </b>' + esc(o.cmt).replace(/\\n/g, '<br>') + '</div>' : '') + '<div class=\"note\">' + esc(co.note) + ' Гарантия на работы",
      count:1
    },
    {
      name:'смета: единицы, тип и действия со строками, показ заказчику, комментарий',
      find:'/* шапка объекта: на телефоне свёрнута в одну строку */',
      replace:`var UNITS = ['м²', 'м.п.', 'м', 'м³', 'шт', 'компл.', 'точка', 'кг', 'т', 'л', 'меш.', 'упак.', 'рейс', 'смена', 'час', 'усл.'];
function unitNorm(u){ u = String(u || '').trim(); var m = { 'м2':'м²', 'кв.м':'м²', 'кв м':'м²', 'м.кв':'м²', 'мп':'м.п.', 'м.п':'м.п.', 'пог.м':'м.п.', 'п.м':'м.п.', 'м3':'м³', 'куб.м':'м³', 'шт.':'шт', 'компл':'компл.', 'к-т':'компл.' }; return m[u.toLowerCase()] || u; }
/* смена единицы: у работ «по размерам помещения» площадь/периметр подходят только к м² и м.п.; иначе количество становится ручным */
function setUnit(ln, r, u){ u = unitNorm(u); if (!u) return; var was = r ? qty(ln, r) : (+ln.qty || 0); ln.unit = u; if (ln.geo && !ln.manual){ var fit = ln.geo === 'perim' ? u === 'м.п.' : u === 'м²'; if (!fit){ ln.manual = true; ln.qty = r2(was); } } }
function unitSel(ln, r, after){ var cur = lnUnit(ln), s = h('select', { class:'usel', title:'Единица измерения' }), L = UNITS.slice(); if (cur && L.indexOf(cur) < 0) L.unshift(cur);
  L.forEach(function(u){ s.appendChild(h('option', { value:u, text:u })); }); s.appendChild(h('option', { value:'__other', text:'Другая…' })); s.value = cur;
  s.onchange = function(){ var v = s.value; if (v === '__other'){ v = prompt('Единица измерения', cur) || ''; if (!v.trim()){ s.value = cur; return; } } setUnit(ln, r, v); save(); if (after) after(); };
  s.onclick = function(e){ e.stopPropagation(); }; return s; }
function roomPick(o, title, skip, done){ var s = h('select'); (o.rooms || []).forEach(function(x, i){ if (x !== skip) s.appendChild(h('option', { value:x.id, text:(i + 1) + '. ' + (x.name || 'Помещение') })); });
  if (!s.options.length) return toast('Других помещений нет — добавьте помещение');
  var box = dlg(title, [field('Помещение', s), h('div', { class:'row' }, [h('span', { class:'sp' }), btn('check', 'Готово', '', function(){ var t = byId(o.rooms, s.value); box.remove(); if (t) done(t); })])]); }
function lnAct(a, o, r, ln, after){
  if (a === 'copyto' || a === 'moveto') return roomPick(o, a === 'copyto' ? 'Копировать «' + ln.name + '» в помещение' : 'Перенести «' + ln.name + '» в помещение', r, function(t){ var c = a === 'copyto' ? clone(ln) : ln; if (a === 'copyto'){ c.id = uid(); c.done = false; delete c.doneAt; if (ln.id && typeof matCopy === 'function') matCopy(o, ln.id, c.id); } else r.lines.splice(r.lines.indexOf(ln), 1); t.lines = t.lines || []; t.lines.push(c); save(); toast((a === 'copyto' ? 'Скопировано в ' : 'Перенесено в ') + (t.name || 'помещение')); if (after) after(); });
  if (a === 'tocat'){ var w = ln.wid && workCat(ln.wid);
    if (w){ if (!confirm('Записать в справочник цену ' + rub(ln.price) + ' за ' + lnUnit(ln) + ' для «' + w.name + '»?')) return; w.price = +ln.price || 0; if (ln.mprice != null) w.mprice = +ln.mprice || 0; if (ln.unit) w.unit = ln.unit; save(); return toast('Цена в справочнике обновлена'); }
    var sec = prompt('Раздел справочника для этой работы', 'Мои работы'); if (sec === null) return;
    var nw = { id:uid(), code:'', sec:sec.trim() || 'Мои работы', sub:'', name:ln.name, unit:lnUnit(ln), price:+ln.price || 0, mprice:+ln.mprice || 0, geo:ln.manual ? '' : (ln.geo || ''), grp:'', rule:'', est:false, mats:[] };
    S.cat.works.push(nw); ln.wid = nw.id; save(); toast('Сохранено в справочник: ' + nw.sec); if (after) after(); } }
/* массовые: тип строки и единица */
var smBulkTy = smBulk; smBulk = function(){ smBulkTy.apply(this, arguments); var bar = $('#smbulk'), o = smO(); if (!bar || !o || bar.querySelector('.bk-ty')) return; var ids = Object.keys(SMSEL).filter(function(id){ return smFindLine(id); }); if (!ids.length) return;
  var ty = h('select', { class:'bk-ty', title:'Тип строки' }, [h('option', { value:'', text:'Тип…' })].concat(Object.keys(TYN).map(function(k){ return h('option', { value:k, text:TYN[k][0] + ' · ' + TYN[k][1] }); })));
  ty.onchange = function(){ var v = ty.value; ty.value = ''; if (!v) return; ids.forEach(function(id){ var f = smFindLine(id); if (!f) return; if (v === 'r') delete f.l.ty; else f.l.ty = v; }); save(); go('obj', o.id); toast('Тип изменён у строк: ' + ids.length); };
  var un = h('select', { class:'bk-un', title:'Единица измерения' }, [h('option', { value:'', text:'Ед. изм…' })].concat(UNITS.map(function(u){ return h('option', { value:u, text:u }); })).concat([h('option', { value:'__other', text:'Другая…' })]));
  un.onchange = function(){ var v = un.value; un.value = ''; if (v === '__other') v = prompt('Единица измерения') || ''; if (!v) return; ids.forEach(function(id){ var f = smFindLine(id); if (f) setUnit(f.l, f.r, v); }); save(); go('obj', o.id); toast('Единица изменена у строк: ' + ids.length); };
  var first = bar.querySelector('select'); bar.insertBefore(un, first || null); bar.insertBefore(ty, un); };
/* режим «Показ заказчику»: прячем себестоимость, зарплаты, наценки и прибыль — можно показывать экран клиенту */
var CVIEW_T = ['Зарплаты по смете', 'Наценки и скидка', 'Себестоимость'], CVIEW_ROWS = ['Мастера по смете', 'Прораб / менеджер', 'Материалы — закупка', 'Прибыль по смете'];
function cviewMark(w){ $$('.card', w).forEach(function(c){ var t = c.querySelector('h3'), tx = (c.innerText || '').slice(0, 400); if ((t && CVIEW_T.some(function(x){ return t.textContent.indexOf(x) === 0; })) || /СЕБЕСТОИМОСТЬ[\\s\\S]*ПРИБЫЛЬ/i.test(tx) && /Себестоимость —/.test(tx)) c.classList.add('ccost'); });
  $$('#view .row, #view tr, #view .kv, #view div', w).forEach(function(el){ if (el.children.length > 4) return; var t = (el.firstElementChild && el.firstElementChild.textContent || '').trim(); if (CVIEW_ROWS.indexOf(t) > -1) el.classList.add('ccost'); });
  $$('.paywarn, .smsum, .sms-r', w).forEach(function(x){ x.classList.add('ccost'); }); $$('small, span, div', w).forEach(function(x){ if (!x.children.length && /^зарплата .* маржа/.test((x.textContent || '').trim())) x.classList.add('ccost'); }); }
function cviewToggle(w, o){ var tools = w.querySelector('.smtools'); if (!tools || tools.querySelector('.cvw')) return; var on = !!S.set.cview, c = h('input', { type:'checkbox' }); c.checked = on;
  c.onchange = function(){ S.set.cview = c.checked ? 1 : 0; save(); document.body.classList.toggle('cview', c.checked); go('obj', o.id); };
  tools.insertBefore(h('label', { class:'cvw', title:'Скрыть себестоимость, зарплаты, наценки и прибыль — можно показывать экран заказчику' }, [c, h('span', { text:'Показ заказчику' })]), tools.firstChild); document.body.classList.toggle('cview', on); }
function cmtCard(w, o){ if (w.querySelector('.cmtc')) return; var anchor = [].filter.call(w.querySelectorAll('.card'), function(c){ var t = c.querySelector('h3'); return t && /^Итог сметы/.test(t.textContent); })[0]; if (!anchor) return;
  var t = h('textarea', { rows:'3', placeholder:'Например: материалы закупает заказчик по нашему списку; срок работ 25 рабочих дней' }); t.value = o.cmt || ''; t.oninput = function(){ o.cmt = t.value; save(); };
  var c = card('Комментарий для заказчика', [t, h('small', { class:'muted', text:'Печатается в смете клиенту.' })], 'cmtc'); var host = anchor.parentNode; host.parentNode.insertBefore(c, host.nextSibling); }
var vObjCv = V.obj; V.obj = function(w, a){ vObjCv(w, a); var tab = String(a || '').split('|')[1] || ''; document.body.classList.toggle('cview', !!S.set.cview && (!tab || tab === 'smeta')); if (tab && tab !== 'smeta') return; var o = byId(S.objs, String(a || '').split('|')[0]); if (!o || !can('smeta')) return; cviewMark(w); cmtCard(w, o); };
var smTidyCv = smTidy; smTidy = function(w){ var r = smTidyCv.apply(this, arguments); try { var v = w || document.getElementById('view'), o = typeof smO === 'function' ? smO() : null; if (v && o && can('smeta')){ cviewToggle(v, o); if (document.body.classList.contains('cview')) cviewMark(v); } } catch(e){} return r; };
var goCv = go; go = function(v, a){ if (v !== 'obj') document.body.classList.remove('cview'); return goCv(v, a); };
/* шапка объекта: на телефоне свёрнута в одну строку */`,
      count:1
    },
    {
      name:'единицы измерения: у каждой строки сметы, даже если не записаны в строке',
      find:"fld('Кол-во, ' + ln.unit, h('span', { class:'qw' }, [q, auto]), 'q')",
      replace:"fld('Кол-во, ' + lnUnit(ln), h('span', { class:'qw' }, [q, unitSel(ln, r, after), auto]), 'q')",
      count:1
    },
    {
      name:'единицы измерения в смете для клиента',
      find:"esc(l.unit)",
      replace:"esc(lnUnit(l))",
      count:1
    },
    {
      name:'единицы измерения в Excel-смете',
      find:"R.push([++n, l.name, l.unit, q,",
      replace:"R.push([++n, l.name, lnUnit(l), q,",
      count:2
    },
    {
      name:'единицы измерения в Excel по разделам',
      find:"SR.push([sec.name, x.r.name, x.l.name, x.l.unit,",
      replace:"SR.push([sec.name, x.r.name, x.l.name, lnUnit(x.l),",
      count:1
    },
    {
      name:'оплата по этапам в смете — из работ этой сметы',
      find:"var st = P.stages ? '<h2>Оплата по этапам</h2>",
      replace:"var st = P.stages ? smetaStagesHtml(o, C) : ''; var stOld = P.stages ? '<h2>Оплата по этапам</h2>",
      count:1
    },
    {
      name:'оплата по этапам в Excel — из работ этой сметы',
      find:"var St = [['Этап', '%', 'Сумма']].concat(o.stages.map(function(s){ return [s.name, s.pct, Math.round(C.total * s.pct / 100)]; }));",
      replace:"stagesFromSmeta(o); var St = [['Этап', 'Что входит (работы из сметы)', '%', 'Сумма']].concat(smetaPlan(o).map(function(s){ return [s.name, s.items.map(function(i){ return i.name; }).join('; '), s.pct, s.sum]; }));",
      count:2
    },
    {
      name:'смета: функции единиц и этапов оплаты',
      find:'/* шапка объекта: на телефоне свёрнута в одну строку */',
      replace:`/* ---------- единица измерения строки: из строки, иначе из справочника, иначе по способу подсчёта ---------- */
function lnUnit(l){ if (!l) return ''; if (l.unit) return l.unit; var w = l.wid && workCat(l.wid); if (w && w.unit) return w.unit; return ({ floor:'м²', ceil:'м²', wall:'м²', perim:'м.п.' })[l.geo] || (l.ty === 'm' ? 'шт' : 'шт'); }
/* ---------- этапы оплаты из работ сметы ---------- */
function smetaPlan(o){ var C = objCalc(o), items = [], mats = +C.mats || 0;
  C.rooms.forEach(function(x){ (x.r.lines || []).forEach(function(l){ var v = qty(l, x.r) * lp(l, o); if (!v) return; if (l.ty === 'm'){ mats += v; return; } var w = l.wid && workCat(l.wid); items.push({ name:l.name, sum:v, code:w ? w.code : '', sec:w ? w.sec : lineSec(l), sub:w ? w.sub : '' }); }); });
  return CRM.stagePlan(items, { total:C.total, mats:mats, matsName:C.matMode === 'checks' ? 'Черновые материалы — по чекам перед черновыми работами' : 'Черновые материалы — закупка перед черновыми работами' }); }
function stagesTemplate(o){ var D0 = (typeof D !== 'undefined' && D && D.stages) ? D.stages.map(function(s){ return s[0]; }).join('|') : ''; var cur = (o.stages || []).map(function(s){ return s.name; }).join('|');
  return !(o.stages || []).length || (cur === D0 && !(o.stages || []).some(function(s){ return s.done || s.paid || s.act; })); }
/* привести этапы объекта к смете: автоматически — только пока стоят шаблонные этапы; force — по кнопке */
function stagesFromSmeta(o, force){ if (!o || (!force && !stagesTemplate(o))) return false; var P = smetaPlan(o); if (!P.length) return false;
  var old = {}; (o.stages || []).forEach(function(s){ old[s.name] = s; });
  o.stages = P.map(function(p){ var x = old[p.name] || {}; return Object.assign({}, x, { id:x.id || uid(), name:p.name, pct:p.pct }); });
  if (o.hist) logD(o, 'Этапы оплаты собраны по смете: ' + o.stages.map(function(s){ return s.name + ' ' + s.pct + '%'; }).join('; ')); save(); return true; }
function smetaStagesHtml(o, C){ stagesFromSmeta(o); var P = smetaPlan(o); if (!P.length) return '';
  return '<h2>Оплата по этапам</h2><table><thead><tr><th>Этап</th><th>Что входит — работы из этой сметы</th><th class="n">%</th><th class="n">Сумма, ₽</th></tr></thead><tbody>' + P.map(function(p, i){
    var L = p.items, txt = p.key === 'mats' ? 'Материалы по списку выше' : L.slice(0, 8).map(function(x){ return esc(x.name); }).join(', ') + (L.length > 8 ? ' и ещё ' + (L.length - 8) + ' ' + (L.length - 8 === 1 ? 'работа' : L.length - 8 < 5 ? 'работы' : 'работ') : '');
    return '<tr><td><b>' + (i + 1) + '. ' + esc(p.name) + '</b></td><td style="font-size:.85rem;color:#3d4447">' + txt + '</td><td class="n">' + String(p.pct).replace('.', ',') + '%</td><td class="n">' + num(p.sum, 0) + '</td></tr>'; }).join('') +
    '<tr><td colspan="3"><b>Итого</b></td><td class="n"><b>' + num(C.total, 0) + '</b></td></tr></tbody></table><div class="nt" style="margin-top:4px">Этапы составлены по работам этой сметы в порядке их выполнения. Оплата — по завершении каждого этапа' + (P.some(function(p){ return p.key === 'mats'; }) ? ', материалы — перед закупкой' : '') + '.</div>'; }
var otfStSm = OTF.stages; OTF.stages = function(w, o){ var r = otfStSm.apply(this, arguments); if (!can('smeta')) return r; var tmpl = stagesTemplate(o), P = smetaPlan(o);
  if (P.length){ var first = w.querySelector('.card'); var box = card(null, [h('div', { class:'row' }, [h('b', { text:tmpl ? 'Этапы сейчас — общий шаблон, не по этой смете' : 'Этапы по смете' }), h('span', { class:'sp' }), btn('', tmpl ? 'Собрать этапы по смете' : 'Пересобрать по смете', tmpl ? '' : 'lt xs', function(){
      if ((o.stages || []).some(function(s){ return s.done || s.paid; }) && !confirm('Часть этапов уже отмечена выполненной или оплаченной. Пересобрать этапы по смете? Отметки сохранятся у этапов с тем же названием.')) return; stagesFromSmeta(o, true); toast('Этапы собраны по смете'); go('obj', o.id + '|stages'); })]),
    h('small', { class:'muted', text:'По смете: ' + P.map(function(p){ return p.name.split(':')[0] + ' — ' + rub(p.sum); }).join(' · ') })], 'smstg'); if (first) first.parentNode.insertBefore(box, first.nextSibling); else w.appendChild(box); }
  return r; };
/* шапка объекта: на телефоне свёрнута в одну строку */`,
      count:1
    },
    {
      name:'приложения договора идут подряд, без пустых половин страниц',
      find:`b.push('<div style="break-before:page"></div>' + qualityHtml(o, true) + '<div style="break-before:page"></div>' +`,
      replace:`b.push('<div class="dbrk" style="break-before:page"></div>' + qualityHtml(o, true) + '<div class="dbrk" style="break-before:page"></div>' +`,
      count:1
    },
    {
      name:'образец договора без данных клиента и без реквизитов, с логотипом',
      find:'/* шапка объекта: на телефоне свёрнута в одну строку */',
      replace:`/* ---------- образец договора («рыба»): наш текст договора и логотип, без данных клиента, сумм, дат и реквизитов ---------- */
/* в образце нет ни названия, ни ОПФ, ни реквизитов, ни контактов, ни имён — только логотип */
/* документы: деловой стандарт — Times New Roman, плотная вёрстка, без лишних разрывов страниц */\nDOC_CSS += '@page{size:A4;margin:12mm 12mm 12mm 15mm}html{font-size:13px}body{line-height:1.4}p{margin:0 0 4px}h2{margin:12px 0 4px}' + '@media print{html{font-size:9.5pt}body{line-height:1.2}p{margin:0 0 .15em;line-height:1.2}h1{font-size:12pt;margin:.2em 0 .1em}h1+.sub,.sub{margin-bottom:.4em}.row2{margin:.2em 0 .5em}h2{font-size:10pt;margin:.6em 0 .2em}table{font-size:8.5pt;margin:.2em 0 .4em}td,th{padding:2px 4px}.hd{margin-bottom:6px;padding-bottom:4px}.hd img.lgi{height:34px}.hd svg{width:32px;height:32px}.sig2{margin-top:10px}.ln2{margin-top:10px}.dbrk{break-before:auto!important;margin-top:1.2em}}' + '@media (max-width:640px){html{font-size:13px}}';\nvar SAMPLE_KEEP = ['logo', 'city', 'guarantee', 'valid', 'kind', 'vat', 'nds', 'vatPct', 'ndsPct', 'tax', 'usn'];
/* документ «только с логотипом»: без названия, ОПФ, реквизитов, контактов и ФИО — для образцов и для партнёров */
function anonDoc(title, file, build, stampText){
  var keepCo = S.co, keepEnts = S.ents, keepDef = S.set.defEnt, keepRub = rub, keepMoney = money, keepNum = num, keepCO = CO, keepIsp = partyIsp, keepZak = partyZak, keepSig = sigBlock, res = null;
  var base = entCo(null), secret = [];
  var IDK = /^(name|full|short|brand|org|phone\\d*|tel|email|mail|site|web|inn|kpp|ogrn|ogrnip|bank|bik|rs|ks|acc|corr|addr|jaddr|paddr|pass|passBy|reg|okpo|okved|max|tg|wa|vk|ig)$|dir|fio|boss|head|sign|ruk|chief|gen/i;
  [keepCo, base].concat(keepEnts || []).forEach(function(x){ Object.keys(x || {}).forEach(function(k){ var v = x[k]; if (IDK.test(k) && typeof v === 'string' && v.trim().length >= 4 && !/^data:/.test(v)) secret.push(v.trim()); }); });
  secret.slice().forEach(function(t){ if (/^[А-ЯЁ][а-яё]+\\s+[А-ЯЁ][а-яё]+(\\s+[А-ЯЁ][а-яё]+)?$/.test(t)) t.split(/\\s+/).forEach(function(w){ if (w.length >= 4) secret.push(w); }); });   /* ФИО — ещё и по словам: «Ирина Александровна Постных» в любом порядке */
  function only(x){ var c = {}; SAMPLE_KEEP.forEach(function(k){ if (x && x[k] != null) c[k] = x[k]; }); c.name = ''; c.full = ''; return c; }
  try {
    S.co = only(Object.assign({}, keepCo, { logo:base.logo || keepCo.logo, kind:base.kind || keepCo.kind })); S.ents = (keepEnts || []).map(only);
    rub = function(n){ return +n ? keepRub(n) : '____________ ₽'; }; money = function(n){ return +n ? keepMoney(n) : '____________ ₽ (________________________________)'; }; num = function(n, d){ return +n ? keepNum(n, d) : '________'; };
    partyIsp = function(){ return blank('', 340) + ', именуемый(ая) в дальнейшем «Подрядчик»'; };
    partyZak = function(){ return blank('', 340) + ', именуемый(ая) в дальнейшем «Заказчик»'; };
    sigBlock = function(){ return '<div class="sig2"><div><b>Подрядчик</b><p>' + blank('', 260) + '</p><div class="ln2">____________________ / ____________________</div></div><div><b>Заказчик</b><p>' + blank('', 260) + '</p><div class="ln2">____________________ / ____________________</div></div></div>'; };
    entCo(null); var body = build(); docSink = function(t, html){ res = html; return html; }; docOpen(title, body, file);
  } finally { S.co = keepCo; S.ents = keepEnts; S.set.defEnt = keepDef; rub = keepRub; money = keepMoney; num = keepNum; CO = keepCO; partyIsp = keepIsp; partyZak = keepZak; sigBlock = keepSig; docSink = null; }
  if (!res){ toast('Не получилось собрать документ'); return null; }
  /* страховка: оставшиеся упоминания названия, ФИО, телефона, почты, сайта и реквизитов — пустой строкой */
  secret.sort(function(a, b){ return b.length - a.length; }).forEach(function(t){ var e = esc(t); [t, e].forEach(function(x){ if (x && res.indexOf(x) > -1) res = res.split(x).join('<span class="bl" style="min-width:160px"></span>'); }); });
  res = res.replace(/<title>[^<]*<\\/title>/, '<title>' + esc(title) + '</title>').replace('<div class="hdc">', '<div class="hdc" style="display:none">').replace(/,\\s*для самозанятого[^)]*\\)/g, ')').replace(/\\s*\\(для самозанятого[^)]*\\)/g, '');
  res = res.replace(/<b>\\s*<\\/b>/g, '<span class="bl" style="min-width:220px"></span>').replace(/<small[^>]*>\\s*(·\\s*)?<\\/small>/g, '');
  if (stampText){ res = res.replace(/(<div class="bar">)/, '$1<span style="background:#fff7ed;color:#9a3412;border-radius:6px;padding:4px 8px;margin-right:8px">Образец</span>');
    res = res.replace(/(<div class="page">[\\s\\S]*?<\\/div><\\/div>)/, '$1<div style="margin:0 0 14px;padding:8px 12px;border:1px dashed #bbb;border-radius:6px;font-size:12px;color:#555">' + stampText + '</div>'); }
  return res; }
function sampleHtml(){ var cl = { id:'__sample', name:'', kind:'fl' };
  S.clients.push(cl);
  try { return anonDoc('Образец договора подряда', 'obrazec-dogovora', function(){ var o = { id:'__sample', num:'', name:'', addr:'', cid:'__sample', status:'Договор', rooms:[], stages:(D && D.stages ? D.stages.map(function(s, i){ return { id:'s' + i, name:s[0], pct:s[1] }; }) : [{ id:'s1', name:'Черновые работы', pct:40 }, { id:'s2', name:'Чистовые работы', pct:40 }, { id:'s3', name:'Сдача объекта', pct:20 }]).map(function(x){ return Object.assign({}, x, { plan:'', done:false, paid:false }); }), pays:[], contract:{ num:'____', date:'' }, start:'', end:'', disc:0, matV:2, matLines:[] }; entCo(o); return contractHtml(o); },
    'ОБРАЗЕЦ для ознакомления. Стороны, адрес, сроки, цена и реквизиты заполняются при заключении договора.'); }
  finally { S.clients.splice(S.clients.indexOf(cl), 1); } }
/* кнопка «Word» в окне любого документа: окно открыто программой, поэтому зовёт её сборщик .docx */
function wordBtnAdd(html, name){ var b = '<button data-n="' + esc(name || 'Документ') + '" onclick="var n=this.dataset.n;if(window.opener&&window.opener.dproWord){this.textContent=\\'Готовлю Word…\\';var me=this;window.opener.dproWord(document.documentElement.outerHTML,n).then(function(){me.textContent=\\'Word\\'},function(e){me.textContent=\\'Word\\';alert(e.message)})}else{alert(\\'Откройте документ из программы Домилия Про, чтобы скачать Word\\')}" style="background:#2B579A;margin-right:8px">Скачать Word</button>';
  return html.replace('<button onclick="window.print()">', b + '<button onclick="window.print()">'); }
function docWin(html, file){ var url = URL.createObjectURL(new Blob([html], { type:'text/html;charset=utf-8' })), wnd = window.open(url, '_blank');
  if (!wnd){ download((file || 'dokument') + '.html', html, 'text/html;charset=utf-8'); toast('Окно заблокировано — документ скачан файлом'); }
  setTimeout(function(){ URL.revokeObjectURL(url); }, 60000); }
var docOpenW = docOpen; docOpen = function(t, b, f){ if (docSink) return docOpenW(t, b, f); var got = null; docSink = function(tt, html){ got = html; return html; }; try { docOpenW(t, b, f); } finally { docSink = null; } if (!got) return; docWin(wordBtnAdd(got, String(t || f || 'Документ').replace(/<[^>]+>/g, '')), f); logA('Документ: ' + t); };
function sampleContract(how){ var res = sampleHtml(); if (!res) return; logA('Документ: образец договора');
  if (how === 'word'){ toast('Готовлю Word…'); return window.dproWord ? window.dproWord(res, 'Образец договора').then(function(){ toast('Образец договора скачан в Word'); }, function(e){ toast(e.message); }) : toast('Модуль Word не загрузился — обновите страницу'); }
  if (how === 'file'){ download('Образец_договора.html', res, 'text/html;charset=utf-8'); toast('Образец скачан — откройте и нажмите «Печать / PDF», чтобы сохранить PDF'); return; }
  docWin(wordBtnAdd(res, 'Образец договора'), 'obrazec-dogovora'); }
function sampleBtns(){ return h('div', { class:'row smpl' }, [btn('file', 'Образец договора', 'lt xs', function(){ sampleContract(); }), btn('down', 'Скачать в Word', 'lt xs', function(){ sampleContract('word'); }), btn('pdf', 'Файлом для печати', 'lt xs', function(){ sampleContract('file'); })]); }
var uxDealSmpl = uxDeal; uxDeal = function(){ uxDealSmpl(); var v = $('#view'); if (!v || v.querySelector('.smplc')) return; var col = v.querySelector('.dlr') || v.querySelector('.dll'); if (!col) return;
  col.insertBefore(card(null, [h('div', { class:'row' }, [h('b', { text:'Клиент просит договор?' }), h('span', { class:'sp' })]), h('small', { class:'muted', text:'Текст нашего договора только с логотипом: без названия, реквизитов, имён, цен и дат — можно сразу отправить почитать.' }), sampleBtns()], 'smplc'), col.firstChild); };
var vCompanySmpl = V.company; V.company = function(w, a){ vCompanySmpl(w, a); if ((a || 'main') !== 'ents') return; w.appendChild(card('Образец договора для клиентов', [h('small', { class:'muted', text:'Текст нашего договора только с логотипом: без названия компании, ООО/ИП, реквизитов, контактов, имён, адреса, сроков и цены. Отправляйте, когда просят «посмотреть договор».' }), sampleBtns()], 'smplc')); };
/* шапка объекта: на телефоне свёрнута в одну строку */`,
      count:1
    },
    {
      name:'фото в чате: при ошибке показываем причину и даём повторить',
      find:"h('img', { class:'tcimg', src:u, alt:'',",
      replace:"h('img', { class:'tcimg', src:u, alt:'', onerror:function(){ tcImgErr(this, x); },",
      count:1
    },
    {
      name:'фото в чате: функция разбора ошибки загрузки',
      find:'function tcMedia(M){',
      replace:`function tcImgErr(img, x){ if (x.pend || img.dataset.err) return; img.dataset.err = '1'; var url = mediaUrl(x.id);
  var note = h('button', { type:'button', class:'tcimgerr', text:'Фото не открылось — нажмите, чтобы повторить' });
  note.onclick = function(e){ e.stopPropagation(); note.textContent = 'Загружаю…'; delete img.dataset.err; img.style.display = ''; img.src = url + '&r=' + Date.now(); note.remove(); };
  img.style.display = 'none'; img.parentNode && img.parentNode.insertBefore(note, img.nextSibling);
  fetch(url, { method:'GET', headers:{ Range:'bytes=0-0' } }).then(function(r){ if (r.ok) return; return r.text().then(function(t){ var m = ''; try { m = JSON.parse(t).error; } catch(e){} note.textContent = 'Фото не открылось: ' + (m || ('ошибка ' + r.status)) + ' — нажмите, чтобы повторить'; }); }).catch(function(){ note.textContent = 'Фото не открылось: нет связи с сервером — нажмите, чтобы повторить'; }); }
function tcMedia(M){`,
      count:1
    },
    { name:'лента: загруженные на сервер вложения показываются как снятые камерой', count:1,
      find:"if (!(media || []).some(function(m){ return m.cam; })) return f.apply(this, arguments);",
      replace:"if (!(media || []).some(function(m){ return m.cam || m.up; })) return f.apply(this, arguments);" },
    { name:'лента: ячейка для загруженных вложений', count:1,
      find:"media.forEach(function(m){ if (!m.cam){ var one = f([m], big);",
      replace:"media.forEach(function(m){ if (!m.cam && !m.up){ var one = f([m], big);" },
    { name:'лента: миниатюра с сервера, если на этом телефоне её нет', count:1,
      find:"idbGet('ph', m.id).then(function(r){ if (r) im.src = big ? (r.full || r.th) : r.th; });",
      replace:"idbGet('ph', m.id).then(function(r){ if (r) im.src = big ? (r.full || r.th) : r.th; else if (m.srv && m.k !== 'v') im.src = mediaUrl(m.id); });" },
    { name:'выплата: по умолчанию разносим по объектам', count:1,
      find:"var f = { d:today(), sum:def ? Math.round(def) : '', note:'', oid:'' }, box = h('div', { class:'dlg' });",
      replace:"var f = { d:today(), sum:def ? Math.round(def) : '', note:'', oid:(kind === 'pay' || kind === 'adv') && uxAlloc(c).length ? '__auto' : '' }, box = h('div', { class:'dlg' });" },
    { name:'выплата: пункт «по объектам»', count:1,
      find:"var objs = [['', kind === 'day' ? '—' : 'Общие (без объекта)']].concat(",
      replace:"var objs = ((kind === 'pay' || kind === 'adv') && uxAlloc(c).length ? [['__auto', 'По объектам, где работал (разнесу сам)']] : []).concat([['', kind === 'day' ? '—' : 'Общие (без объекта)']]).concat(" },
    { name:'выплата: запись по объектам', count:1,
      find:"var o = f.oid ? byId(S.objs, f.oid) : null; if (o) o.pays.push(p); else S.gexp.push(p); }",
      replace:"if (f.oid === '__auto') uxPaySplit(c, p); else { var o = f.oid ? byId(S.objs, f.oid) : null; if (o) o.pays.push(p); else S.gexp.push(p); } }" },
    { name:'договор: подсказка уходит после подписания', count:1,
      find:"if ((o.approved || o.contractAt || o.status === 'Утверждена') && !(o.cdocs || []).some(function(x){ return x.kind === 'contract'; }))",
      replace:"if ((o.approved || o.contractAt || o.status === 'Утверждена') && !o.contractSigned && !(o.cdocs || []).some(function(x){ return x.kind === 'contract'; }))" },
    { name:'договор: отметка «подписан на бумаге»', count:1,
      find:"text:'оформить во вкладке «Документы»', onclick:function(){ go('obj', o.id + '|docs'); } })]), w.firstChild);",
      replace:"text:'оформить во вкладке «Документы»', onclick:function(){ go('obj', o.id + '|docs'); } }), ' · ', h('button', { class:'linkb', style:'display:inline;margin:0', text:'уже подписан', onclick:function(){ uxSigned(o); } })]), w.firstChild);" },
    { name:'оплата этапа: последний этап без хвоста округления', count:1,
      find:"sum:Math.round(C.total * s.pct / 100), note:'Этап: ' + s.name }",
      replace:"sum:uxStageSum(o, C, s), note:'Этап: ' + s.name }" },
    { name:'справочник: ставки мастерам от цены', count:1,
      find:"logA('Справочник: ' + f.what + ' ' + f.pct + '%'); save(); toast('Изменено позиций: ' + n); })]));",
      replace:"logA('Справочник: ' + f.what + ' ' + f.pct + '%'); save(); toast('Изменено позиций: ' + n); })])); uxRatesCard(w);" },
    { name:'главная: понятная подпись прибыли за месяц', count:1,
      find:"kpi(rub(mIn - mOut), 'денежная прибыль за месяц: приход ' + rub(mIn) + ' − расход ' + rub(mOut), mIn - mOut >= 0 ? 'g' : 'r')",
      replace:"kpi(rub(mIn - mOut), 'итог месяца: пришло ' + rub(mIn) + ', ушло ' + rub(mOut), mIn - mOut >= 0 ? 'g' : 'r')" },
    { name:'главная: заявки в продажах', count:1,
      find:"kpi(sales.length + ' · ' + rub(sales.reduce(function(a, d){ return a + (+d.sum || 0); }, 0)), 'сделки в продажах')",
      replace:"(function(){ var ss = sales.reduce(function(a, d){ return a + (+d.sum || 0); }, 0); return kpi(String(sales.length), plural(sales.length, 'заявка', 'заявки', 'заявок') + ' в продажах' + (ss ? ' на ' + rub(ss) : '')); })()" },
    { name:'главная: объекты в работе', count:1,
      find:"kpi(String(prep + work), 'объекты: подготовка ' + prep + ' · работы ' + work + ' · сдача ' + hand)",
      replace:"kpi(String(prep + work), plural(prep + work, 'объект', 'объекта', 'объектов') + ' в работе' + (prep || hand ? ' (готовятся ' + prep + ', на сдаче ' + hand + ')' : ''))" },
    { name:'главная: кабинет клиента', count:1,
      find:"kpi(String(views), 'открыли свой кабинет за неделю')",
      replace:"kpi(String(views), 'клиентов смотрели смету за неделю')" },
    { name:'объекты: долг только по договорам и сданным', count:1,
      find:"    if (kind === 'debt') return active && C.total - C.inc > 0.01;",
      replace:"    if (kind === 'debt') return ['Утверждена', 'В работе', 'Сдан'].indexOf(o.status) > -1 && C.total - C.inc > 0.01;" }
  ]);
})();
