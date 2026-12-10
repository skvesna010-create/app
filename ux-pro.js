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
