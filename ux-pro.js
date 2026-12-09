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
/* ================= запуск ================= */
`.split('\n')
  };
  window.DPRO_PATCHES = (window.DPRO_PATCHES || []).concat([patch]);
  window.DPRO_REPLACEMENTS = (window.DPRO_REPLACEMENTS || []).concat([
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
