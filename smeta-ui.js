/* Смета: удобство работы.
   - над сметой одна строка инструментов, редкие действия — в меню «Ещё»;
   - на телефоне работы свёрнуты в строку «название · кол-во · сумма», подробности по нажатию;
   - предупреждение, если у работ не указана зарплата мастеров (иначе прибыль завышена). */
(function(){
  'use strict';
  var patch = {
    start: '/* ================= запуск =================',
    end: 'renderNav();',
    source: `/* ---------- смета: удобство ---------- */
function smPayWarn(o, box){ if (!box) return; var C = objCalc(o), n = C.noPay || 0; box.innerHTML = ''; box.hidden = !(n && C.total);
  if (box.hidden) return;
  var noWho = 0, noRate = 0, fromCat = 0;
  (o.rooms || []).forEach(function(r){ (r.lines || []).forEach(function(ln){ if (ln.ty) return; var q = qty(ln, r); if (!(q > 0) || !(+ln.price > 0) || lineLabor(ln, q, o) > 0) return;
    if (!ln.who) noWho++; else noRate++; var c = workCat(ln.wid); if (c && +c.mprice > 0 && !(+ln.mprice > 0)) fromCat++; }); });
  var why = [noWho ? 'не выбран мастер — ' + noWho : '', noRate ? 'мастер выбран, но ставка 0 — ' + noRate : ''].filter(Boolean).join('; ');
  box.appendChild(h('div', { class:'pw-t' }, [h('b', { text:'У ' + n + ' ' + plural(n, 'работы', 'работ', 'работ') + ' зарплата мастера 0 ₽' }), h('span', { text:' (' + why + '). Себестоимость занижена, поэтому прибыль в смете и в списке объектов завышена.' })]));
  box.appendChild(h('div', { class:'row' }, [
    fromCat ? btn('', 'Подставить ставки из справочника (' + fromCat + ')', 'lt xs', function(){ var k = 0; (o.rooms || []).forEach(function(r){ (r.lines || []).forEach(function(ln){ var c = workCat(ln.wid); if (!ln.ty && c && +c.mprice > 0 && !(+ln.mprice > 0)){ ln.mprice = c.mprice; k++; } }); }); logA('№' + o.num + ': ставки мастеров из справочника'); save(); toast('Ставки подставлены: ' + k); go('obj', o.id); }) : null,
    noWho ? btn('', 'Расставить мастеров', 'lt xs', function(){ if (!S.crew.length) return toast('Сначала добавьте сотрудников'); var k = autoAssign(o); save(); toast(k ? 'Назначено работ: ' + k : 'Нет подходящих мастеров — назначьте вручную'); go('obj', o.id); }) : null,
    !fromCat && noRate ? btn('', 'Задать ставки мастерам', 'lt xs', function(){ go('cat', 'bulk'); }) : null].filter(Boolean))); }
/* одна строка инструментов над сметой */
function smTidy(w){ w = w || document.getElementById('view'); if (!w) return;
  var fs = w.querySelector('.smfind'), eb = w.querySelector('.estbar'), sb = w.querySelector('.smbar');
  if (!fs || fs.dataset.tidy) return; fs.dataset.tidy = '1';
  var bar = h('div', { class:'smtools' }), menu = h('div', { class:'smmenu', hidden:true }), more = h('button', { class:'btn lt xs smmore', type:'button', 'aria-expanded':'false', text:'Ещё ▾' });
  var wrap = h('div', { class:'smmore-w' }, [more, menu]);
  function close(){ menu.hidden = true; more.setAttribute('aria-expanded', 'false'); }
  more.onclick = function(e){ e.stopPropagation(); menu.hidden = !menu.hidden; more.setAttribute('aria-expanded', String(!menu.hidden)); };
  menu.addEventListener('click', function(e){ var b = e.target.closest('button'); if (b && !b.closest('.seg')) setTimeout(close, 0); });
  document.addEventListener('click', function(e){ if (!wrap.contains(e.target)) close(); });
  var mode = eb && eb.querySelector('.estmode'), search = fs.querySelector('input[type=search]'), filt = fs.querySelector('select'), cnt = fs.querySelector('.smfind-count'), clr = fs.querySelector('.btn');
  var view = sb && sb.querySelector('.smv');
  if (mode) bar.appendChild(mode);
  var sw = h('div', { class:'smt-s' }); if (search) sw.appendChild(search); if (cnt) sw.appendChild(cnt); bar.appendChild(sw);
  if (filt) bar.appendChild(filt);
  if (view) bar.appendChild(view);
  bar.appendChild(wrap);
  function grp(title, kids){ kids = kids.filter(Boolean); if (!kids.length) return; menu.appendChild(h('div', { class:'smm-g' }, [h('small', { text:title })].concat(kids))); }
  var ebB = eb ? [].slice.call(eb.querySelectorAll(':scope > .btn')) : [];
  grp('Работы', ebB);
  if (sb){ var pay = sb.querySelector('label.chk'), who = sb.querySelector('select.wsel'), rest = [].slice.call(sb.querySelectorAll(':scope > .btn'));
    grp('Вид', [pay].concat(rest.filter(function(b){ return /Свернуть|Развернуть|разделам/.test(b.textContent); })));
    grp('Для всей сметы', [who].concat(rest.filter(function(b){ return !/Свернуть|Развернуть|разделам/.test(b.textContent); }))); }
  if (clr){ clr.classList.add('smclr'); bar.insertBefore(clr, wrap); }
  fs.parentNode.insertBefore(bar, fs);
  var pw = w.querySelector('.paywarn'), st = w.querySelector('.smtot, .smsum'); if (pw && st && st.nextSibling !== pw) st.after(pw);
  fs.classList.add('sm-old'); if (eb) eb.classList.add('sm-old'); if (sb) sb.classList.add('sm-old');
  var sync = function(){ bar.classList.toggle('active', fs.classList.contains('active')); }; new MutationObserver(sync).observe(fs, { attributes:true, attributeFilter:['class'] }); sync();
  /* на телефоне шапку объекта не раскрываем — сразу видна смета */
  var oh = w.querySelector('details.ohead'); if (oh && window.innerWidth < 760 && !oh.dataset.kept){ oh.open = false; oh.dataset.kept = '1'; }
  smCompact(w);
}
/* телефон: работа — одна строка, подробности по нажатию */
var SMOPEN = {};
function smLineSum(ln){ var q = ln.querySelector('.lf.q input'), u = ln.querySelector('.lf.q > span'), s = ln.querySelector('.lsum'); var unit = u ? u.textContent.replace(/^Кол-во,?\\s*/, '') : '';
  return (q && q.value !== '' ? num(+q.value) + (unit ? ' ' + unit : '') + ' · ' : '') + (s ? s.textContent : ''); }
function smCompact(w){ w = w || document.getElementById('view'); if (!w) return;
  $$('.lns:not(.tbl) .ln:not(.mrow)', w).forEach(function(ln){ var top = ln.querySelector('.ln-top'); if (!top) return;
    var x = ln.querySelector(':scope > .ln-top > .lnx');
    if (!x){ x = h('button', { type:'button', class:'lnx', 'aria-label':'Подробнее о работе' }, [h('span', { class:'lnx-s' }), h('i', { text:'▾' })]);
      x.onclick = function(){ var id = ln.dataset.lid || ''; var on = !ln.classList.contains('open'); ln.classList.toggle('open', on); SMOPEN[id] = on; };
      top.appendChild(x); if (SMOPEN[ln.dataset.lid || '']) ln.classList.add('open'); }
    var t = smLineSum(ln); if (x.firstChild.textContent !== t) x.firstChild.textContent = t; }); }
(function(){ var t; new MutationObserver(function(){ clearTimeout(t); t = setTimeout(function(){ if (view === 'obj'){ smTidy(); smCompact(); } }, 60); }).observe(document.getElementById('view'), { childList:true, subtree:true, characterData:true });
  document.addEventListener('input', function(e){ if (e.target.closest && e.target.closest('.lns:not(.tbl) .ln')) setTimeout(smCompact, 0); }, true); })();
var _goSm = go; go = function(v, a){ _goSm(v, a); if (v === 'obj') smTidy(); };
/* ================= запуск ================= */
`.split('\n')
  };
  window.DPRO_PATCHES = (window.DPRO_PATCHES || []).concat([patch]);
  window.DPRO_REPLACEMENTS = (window.DPRO_REPLACEMENTS || []).concat([
    { name:'поиск работ: умная сортировка (окончания, помещение, частые работы)', count:1,
      find:"function smFind(q, ex){",
      replace:"function smFind(q, ex, ctx){ var R0 = smFind0(q, ex), qq = smNorm(q).trim(); if (!qq || !R0.length) return R0; if (R0[0].code && smNorm(R0[0].code) === qq) return R0; return CRM.rankWorks(q, R0, S.set.wUse || {}, 50, ctx, true); }\nfunction smFind0(q, ex){" },
    { name:'поиск работ: больше кандидатов для сортировки', count:1,
      find:"return out.sort(function(a, b){ return b[0] - a[0]; }).slice(0, 50).map(function(x){ return x[1]; }); }",
      replace:"return out.sort(function(a, b){ return b[0] - a[0]; }).slice(0, 600).map(function(x){ return x[1]; }); }" },
    { name:'поиск работ: учитываем помещение', count:1,
      find:"res = smFind(q, has);",
      replace:"res = smFind(q, has, r && r.name);" },
    { name:'смета: считаем работы без зарплаты', count:1,
      find:"      if (ln.id) C.lq[ln.id] = (C.lq[ln.id] || 0) + q; });",
      replace:"      if (ln.id) C.lq[ln.id] = (C.lq[ln.id] || 0) + q; if (!ln.ty && q > 0 && (+ln.price || 0) > 0 && !(m > 0)) C.noPay = (C.noPay || 0) + 1; });" },
    { name:'смета: предупреждение о зарплатах под итогом', count:1,
      find:"updTot(); main.appendChild(smTot);",
      replace:"var payWarn = h('div', { class:'paywarn', hidden:true }); updTot(); main.appendChild(smTot); main.appendChild(payWarn); smPayWarn(o, payWarn);" },
    { name:'смета: предупреждение обновляется вместе с итогом', count:1,
      find:"  var rt = function(){ refreshTot(); drawTeam(); updTot(); };",
      replace:"  var rt = function(){ refreshTot(); drawTeam(); updTot(); smPayWarn(o, payWarn); };" },
    { name:'объекты: прибыль без зарплат помечена', count:2,
      find:"cost ? h('td', { class:'n' + (C.planProfit < 0 ? ' r' : ''), text:rub(C.planProfit) }) : null])); });",
      replace:"cost ? h('td', { class:'n' + (C.planProfit < 0 ? ' r' : ''), title:C.noPay ? 'У ' + C.noPay + ' работ не указана зарплата мастера — прибыль завышена' : '' }, [rub(C.planProfit), C.noPay ? h('small', { class:'nopay', text:'без зарплат: ' + C.noPay }) : null]) : null])); });" },
    { name:'объекты: итог прибыли с оговоркой', count:1,
      find:"    if (can('cost')) kpis.appendChild(kpi('Прибыль (план)', rub(sum.profit), sum.profit < 0 ? 'bad' : 'green'));",
      replace:"    if (can('cost')){ var npo = L.filter(function(x){ return x.C.noPay; }).length; kpis.appendChild(kpi(npo ? 'Прибыль (план) · неточная' : 'Прибыль (план)', rub(sum.profit), sum.profit < 0 ? 'bad' : npo ? 'warn' : 'green')); }" }
  ]);
})();
