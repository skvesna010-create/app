/* Материалы сметы Pro: материалы попадают в смету только явно — вручную или подбором по нормам работ.
   Старые сметы переносятся один раз: их материалы по нормам становятся обычными строками, итоги не меняются. */
(function(){
  'use strict';
  if (!window.CRM || !window.CRM.materialQty) throw new Error('CRM должна загрузиться перед materials-pro.js');
  var patch = {
    start: '/* ================= запуск =================',
    end: 'renderNav();',
    source: `/* ---------- материалы сметы: только явно добавленные ---------- */
function matLinesOf(o){ if (!Array.isArray(o.matLines)) o.matLines = []; return o.matLines; }
function matMk(o){ return 1 + (o.mm === '' || o.mm == null ? (+S.set.markup || 0) : +o.mm) / 100; }
function matFromNorms(o){ var out = [];
  (o.rooms || []).forEach(function(r){ (r.lines || []).forEach(function(ln){ var w = workCat(ln.wid); if (!w) return;
    (w.mats || []).forEach(function(mr){ if (!mr || !byId(S.cat.mats, mr[0]) || !(+mr[1] > 0)) return; if (!ln.id) ln.id = uid(); out.push({ id:uid(), mid:mr[0], lid:ln.id, k:+mr[1] }); }); }); });
  return out; }
/* один раз для смет, созданных до отдельных материалов: что раньше считалось само, остаётся в смете строками */
function matMigrate(o){ if (!o || o.matV >= 2) return; o.matLines = (Array.isArray(o.matLines) ? o.matLines : []).concat(matFromNorms(o)); o.matV = 2; }
function matCollect(o, C){ matLinesOf(o).forEach(function(m){ var mt = byId(S.cat.mats, m.mid); if (!mt) return; var q = CRM.materialQty(m, C.lq); if (!(q > 0)) return;
  var x = C.matList[mt.id] || (C.matList[mt.id] = { m:mt, q:0 }); x.q += q; }); }
function matWorks(o){ var W = {}; (o.rooms || []).forEach(function(r){ (r.lines || []).forEach(function(ln){ if (ln.id) W[ln.id] = { r:r, ln:ln }; }); }); return W; }
function matQOf(o, m, W){ var x = m.lid ? (W || matWorks(o))[m.lid] : null; if (m.lid && !x) return 0; return m.lid && m.k != null && m.k !== '' ? CRM.roundUp2(qty(x.ln, x.r) * m.k) : (+m.q || 0); }
function matDrop(o, lid){ o.matLines = matLinesOf(o).filter(function(m){ return m.lid !== lid; }); }
function matCopy(o, fromLid, toLid){ matLinesOf(o).filter(function(m){ return m.lid === fromLid; }).forEach(function(m){ var c = clone(m); c.id = uid(); c.lid = toLid; o.matLines.push(c); }); }
function matClean(o){ var W = matWorks(o), n = matLinesOf(o).length; o.matLines = o.matLines.filter(function(m){ return (!m.lid || W[m.lid]) && byId(S.cat.mats, m.mid); }); return n !== o.matLines.length; }
function matQtyInput(o, m, W, onch){ var auto = m.lid && m.k != null && m.k !== '';
  var i = h('input', { type:'number', step:'0.01', min:'0', class:'qi' + (auto ? ' auto' : ''), inputmode:'decimal', title:auto ? 'По норме: ' + num(m.k, 4) + ' на единицу работы. Впишите своё — станет вручную' : 'Количество вручную' });
  i.value = matQOf(o, m, W); i.onchange = function(){ delete m.k; m.q = Math.max(0, +i.value || 0); i.classList.remove('auto'); save(); onch && onch(); }; return i; }
/* строки материалов под работой в смете */
function matRowsFor(o, r, ln, row, list, showPay, after){
  var mk = matMk(o);
  matLinesOf(o).filter(function(m){ return m.lid && m.lid === ln.id; }).forEach(function(m){ var mt = byId(S.cat.mats, m.mid); if (!mt) return;
    var qi = matQtyInput(o, m, null, function(){ mu(); row._upd && row._upd(); }), ms = h('span', { class:'lf s' });
    function mu(){ var q = matQOf(o, m); if (document.activeElement !== qi) qi.value = q; ms.textContent = rub(q * mt.price * mk); }
    var del = h('button', { class:'mx', title:'Убрать материал из сметы', text:'×', onclick:function(){ o.matLines.splice(o.matLines.indexOf(m), 1); save(); after(); } });
    var mrow = h('div', { class:'ln mrow' }, [h('div', { class:'ln-top' }, [h('span', { class:'tyb m', title:'Материал к этой работе', text:'М' }), h('span', { class:'lno' }), h('div', { class:'ln-nm mnm', text:mt.name })]),
      h('div', { class:'ln-f' }, [h('span', { class:'lf q mq' }, [qi, h('small', { text:mt.unit })]), h('span', { class:'lf p', text:rub(mt.price * mk) }), ms, h('span', { class:'lf w' }, [del]), showPay ? h('span', { class:'lf z' }) : null, h('span', { class:'lf d' })])]);
    var u0 = row._upd; row._upd = function(){ u0 && u0(); mu(); }; mu(); list.appendChild(mrow); }); }
/* подбор материалов: нормы расхода из справочника + любой материал справочника */
function matPick(o, items, after, title){
  items = (items || []).filter(function(it){ return it && it.ln && !it.ln.ty; }); items.forEach(function(it){ if (!it.ln.id) it.ln.id = uid(); });
  var mk = matMk(o), picks = [], body = h('div', { class:'mpick' }), any = 0;
  var manyRooms = items.some(function(it){ return it.r !== items[0].r; });
  items.forEach(function(it){ var w = workCat(it.ln.wid), q = qty(it.ln, it.r), have = matLinesOf(o).filter(function(m){ return m.lid === it.ln.id; }).map(function(m){ return m.mid; });
    var sg = CRM.materialSuggestions(q, w && w.mats, have).filter(function(s){ return byId(S.cat.mats, s.mid); }); if (!sg.length) return; any++;
    var grp = h('div', { class:'mpg' }, [h('div', { class:'mph' }, [h('b', { text:it.ln.name }), h('small', { text:(manyRooms && it.r.name ? it.r.name + ' · ' : '') + num(q) + ' ' + (it.ln.unit || '') })])]);
    sg.forEach(function(s){ var mt = byId(S.cat.mats, s.mid), p = { it:it, s:s, on:false }, cb = h('input', { type:'checkbox' }); cb.onchange = function(){ p.on = cb.checked; }; picks.push(p);
      grp.appendChild(h('label', { class:'mpi' }, [cb, h('span', { class:'mpn', text:mt.name }), h('span', { class:'mpq', text:num(s.q) + ' ' + mt.unit }), h('span', { class:'mps', text:rub(s.q * mt.price * mk) })])); });
    body.appendChild(grp); });
  if (!any) body.appendChild(h('p', { class:'muted sm', text:items.length ? 'У этих работ нет норм расхода в справочнике — выберите материал ниже.' : 'Нет работ для подбора — выберите материал ниже.' }));
  var all = S.cat.mats.slice().sort(function(a, b){ return String(a.name).localeCompare(String(b.name), 'ru'); });
  var f = { q:'', mid:'', n:1 }, flt = h('input', { type:'search', placeholder:'Найти материал в справочнике…' }), sl = h('select', { 'aria-label':'Материал' }), qn = h('input', { type:'number', step:'0.01', min:'0', value:'1', inputmode:'decimal' }), un = h('small', { class:'muted' });
  function fill(){ var t = f.q.toLowerCase(); sl.innerHTML = ''; sl.appendChild(h('option', { value:'', text:'— не добавлять —' }));
    all.filter(function(m){ return !t || String(m.name).toLowerCase().indexOf(t) > -1; }).slice(0, 300).forEach(function(m){ sl.appendChild(h('option', { value:m.id, text:m.name + ' · ' + rub(m.price) + '/' + m.unit })); });
    sl.value = f.mid && byId(all, f.mid) ? f.mid : ''; if (t && !sl.value && sl.options.length === 2) sl.value = sl.options[1].value; f.mid = sl.value; unit(); }
  function unit(){ var m = byId(S.cat.mats, f.mid); un.textContent = m ? m.unit : ''; }
  flt.oninput = function(){ f.q = flt.value; fill(); }; sl.onchange = function(){ f.mid = sl.value; unit(); }; fill();
  var one = items.length === 1;
  var box = dlg(title || (one ? 'Материалы к работе' : 'Подобрать материалы'), [body,
    h('div', { class:'mpo' }, [h('b', { text:'Другой материал из справочника' + (one ? ' к этой работе' : '') }), flt, h('div', { class:'mpr' }, [sl, h('span', { class:'mpqq' }, [qn, un])])]),
    h('div', { class:'row' }, [h('span', { class:'sp' }), btn('check', 'Добавить в смету', '', function(){ var n = 0;
      picks.forEach(function(p){ if (!p.on) return; matLinesOf(o).push({ id:uid(), mid:p.s.mid, lid:p.it.ln.id, k:p.s.k }); n++; });
      if (f.mid && +qn.value > 0){ matLinesOf(o).push({ id:uid(), mid:f.mid, lid:one ? items[0].ln.id : '', q:+qn.value }); n++; }
      if (!n) return toast('Отметьте материалы или выберите из справочника');
      box.remove(); save(); toast('Добавлено материалов: ' + n); after && after(); })])], true);
  box._snap = dlgSnap(box); return box; }
/* вкладка «Материалы»: редактор строк материалов */
function matEditCard(w, o){
  if (matClean(o)) save();
  var W = matWorks(o), mk = matMk(o), L = matLinesOf(o), re = function(){ go('obj', o.id + '|mats'); };
  var allWorks = []; (o.rooms || []).forEach(function(r){ (r.lines || []).forEach(function(ln){ if (!ln.ty) allWorks.push({ r:r, ln:ln }); }); });
  var rows = L.map(function(m){ var mt = byId(S.cat.mats, m.mid); if (!mt) return null; var x = m.lid ? W[m.lid] : null, q = matQOf(o, m, W);
    return [h('b', { text:mt.name }), x ? h('small', { class:'muted', text:(x.r.name ? x.r.name + ' · ' : '') + x.ln.name }) : h('small', { class:'muted', text:'на весь объект' }), matQtyInput(o, m, W, re), mt.unit, rub(mt.price * mk), rub(q * mt.price * mk),
      h('button', { class:'btn red xs', text:'×', title:'Убрать из сметы', onclick:function(){ o.matLines.splice(o.matLines.indexOf(m), 1); save(); re(); } })]; }).filter(Boolean);
  var note = matMode(o) === 'client' ? 'Материалы покупает заказчик — список остаётся для закупки, в сумму сметы не входит.' : matMode(o) === 'checks' ? 'Материалы по чекам: в смете показываются как ориентир.' : 'Цены — с наценкой на материалы ' + ((mk - 1) * 100).toFixed(0) + '%.';
  w.appendChild(card('Материалы сметы', [h('div', { class:'hint', text:'Сами материалы в смету не добавляются. Подберите их по нормам расхода работ или добавьте из справочника. «М» с серым количеством — по норме, следует за объёмом работы. ' + note }),
    rows.length ? h('div', { class:'tw' }, [table(['Материал', 'К работе', 'Кол-во', 'Ед', 'Цена', 'Сумма', ''], rows, [2, 4, 5], 'mtab')]) : empty('Материалов в смете пока нет.'),
    h('div', { class:'row' }, [btn('layers', 'Подобрать по работам', '', function(){ matPick(o, allWorks, re, 'Подобрать материалы по работам'); }), btn('plus', 'Добавить из справочника', 'lt', function(){ matPick(o, [], re, 'Материал из справочника'); })])]));
}
/* ================= запуск ================= */
`.split('\n')
  };
  window.DPRO_PATCHES = (window.DPRO_PATCHES || []).concat([patch]);
  window.DPRO_REPLACEMENTS = (window.DPRO_REPLACEMENTS || []).concat([
    { name:'материалы: под работой только добавленные материалы', count:1,
      find:"      if (isTbl() && !o.noMats){ var cw = workCat(ln.wid), mmk = 1 + (o.mm === '' || o.mm == null ? (+S.set.markup || 0) : +o.mm) / 100;\n        (cw && cw.mats || []).forEach(function(mr){ var mt = byId(S.cat.mats, mr[0]); if (!mt) return; var mq = h('span', { class:'lf q' }), mpz = h('span', { class:'lf p', text:rub(mt.price * mmk) }), ms = h('span', { class:'lf s' });\n          function mu(){ var qq = qty(ln, r) * mr[1]; mq.textContent = r2(qq) + ' ' + mt.unit; ms.textContent = rub(qq * mt.price * mmk); }\n          var mrow = h('div', { class:'ln mrow' }, [h('div', { class:'ln-top' }, [h('span', { class:'tyb m', title:'Материал (по норме расхода из справочника)', text:'М' }), h('span', { class:'lno' }), h('div', { class:'ln-nm mnm', text:mt.name })]), h('div', { class:'ln-f' }, [mq, mpz, ms, h('span', { class:'lf w' }), showPay ? h('span', { class:'lf z' }) : null, h('span', { class:'lf d' })])]);\n          var u0 = row._upd; row._upd = function(){ u0(); mu(); }; mu(); list.appendChild(mrow); }); }",
      replace:"      if (!o.noMats) matRowsFor(o, r, ln, row, list, showPay, after);" },
    { name:'материалы: перенос старых смет и учёт объёмов работ', count:1,
      find:"function objCalc(o){\n  var C = { works:0, worksBase:0,",
      replace:"function objCalc(o){ matMigrate(o);\n  var C = { lq:{}, works:0, worksBase:0," },
    { name:'материалы: работы больше не добавляют материалы сами', count:1,
      find:"      var w = workCat(ln.wid); if (w) (w.mats || []).forEach(function(mr){ var mt = byId(S.cat.mats, mr[0]); if (!mt) return; var x = C.matList[mt.id] || (C.matList[mt.id] = { m:mt, q:0 }); x.q += q * mr[1]; }); });",
      replace:"      if (ln.id) C.lq[ln.id] = (C.lq[ln.id] || 0) + q; });" },
    { name:'материалы: список из строк материалов', count:1,
      find:"  C.worksBase = C.works / k; C.wm = C.works - C.worksBase;",
      replace:"  matCollect(o, C); C.worksBase = C.works / k; C.wm = C.works - C.worksBase;" },
    { name:'материалы: новые сметы без автоматических материалов', count:2,
      find:"rooms:[], stages:",
      replace:"rooms:[], matV:2, matLines:[], stages:" },
    { name:'материалы: пункт меню строки', count:1,
      find:"h('option', { value:'dup', text:'Дублировать' }), h('option', { value:'note', text:'Комментарий для клиента' }),",
      replace:"h('option', { value:'dup', text:'Дублировать' }), ln.ty ? null : h('option', { value:'mats', text:'Материалы к работе…' }), h('option', { value:'note', text:'Комментарий для клиента' })," },
    { name:'материалы: подбор, копия и удаление вместе с работой', count:1,
      find:"else if (a === 'dup'){ var c = clone(ln); c.id = uid(); c.done = false; r.lines.splice(li + 1, 0, c); }",
      replace:"else if (a === 'mats'){ matPick(o, [{ r:r, ln:ln }], after); return; } else if (a === 'dup'){ var c = clone(ln); c.id = uid(); c.done = false; r.lines.splice(li + 1, 0, c); if (ln.id) matCopy(o, ln.id, c.id); }" },
    { name:'материалы: удаляются вместе с работой', count:1,
      find:"else if (a === 'del'){ if (!confirm('Удалить «' + ln.name + '»?')) return; r.lines.splice(li, 1); }",
      replace:"else if (a === 'del'){ if (!confirm('Удалить «' + ln.name + '»?')) return; r.lines.splice(li, 1); if (ln.id) matDrop(o, ln.id); }" },
    { name:'материалы: кнопка подбора в помещении', count:1,
      find:"btn('box', 'Материал', 'lt', function(){ addSvc(r, 'm', after); }),",
      replace:"btn('box', 'Материал', 'lt', function(){ addSvc(r, 'm', after); }), btn('box', 'Подобрать материалы', 'lt', function(){ matPick(o, r.lines.map(function(l){ return { r:r, ln:l }; }), after, 'Материалы — ' + (r.name || 'помещение')); }),"},
    { name:'материалы: редактор на вкладке', count:1,
      find:"  w.appendChild(card('Материалы по смете', [h('div', { class:'hint', text:'Количество считается из объёмов работ и норм расхода в справочнике. «Выдано» — списано со склада на этот объект.' }),",
      replace:"  matEditCard(w, o); w.appendChild(card('Итого по материалам и склад', [h('div', { class:'hint', text:'Сводка по материалам сметы. «Выдано» — списано со склада на этот объект.' }),"},
    { name:'материалы: пустая сводка', count:1,
      find:"empty('Добавьте работы в смету — материалы посчитаются сами.')",
      replace:"empty('Добавьте материалы выше — здесь появится сводка для закупки и выдачи со склада.')" },
    { name:'материалы: отмена и повтор', count:1,
      find:"function snapO(o){ return JSON.stringify({ rooms:o.rooms,",
      replace:"function snapO(o){ return JSON.stringify({ matLines:o.matLines || [], extraMats:o.extraMats || [], rooms:o.rooms," },
    { name:'материалы: в версиях сметы', count:1,
      find:"rooms:clone(o.rooms), smSections:clone(o.smSections || []) }; }",
      replace:"rooms:clone(o.rooms), smSections:clone(o.smSections || []), matLines:clone(matLinesOf(o)) }; }" },
    { name:'материалы: возврат версии', count:1,
      find:"o.rooms = clone(v.rooms); o.smSections = clone(v.smSections || []); estEnsure(o);",
      replace:"o.rooms = clone(v.rooms); o.smSections = clone(v.smSections || []); o.matLines = v.matLines ? clone(v.matLines) : matFromNorms(o); estEnsure(o);" }
  ]);
})();
