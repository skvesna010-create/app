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
