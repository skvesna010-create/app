/* Домилия Про — партнёры: риелторы и дизайнеры вне штата.
   У каждого — свой кабинет по личной ссылке (partner.html): его клиенты и объекты, ход работ и фото,
   вознаграждение 3–10% (заработано / выплачено / к выплате), агентский договор и образец договора с клиентом.
   Кабинет зашифрован так же, как кабинет клиента: сервер видит только шифротекст. */
(function(){
  'use strict';
  if (!window.CRM || !window.CRM.agentCalc) throw new Error('CRM должна загрузиться перед agents-pro.js');

  var VIEW = `
/* ================= ПАРТНЁРЫ: риелторы и дизайнеры ================= */
var AGK = [['realtor', 'Риелтор'], ['designer', 'Дизайнер'], ['other', 'Другой партнёр']];
var AG_PITCH = 'Весь объект ведётся в приложении: смета, график, этапы, фото и отчёты — клиент видит всё в своём кабинете\\nЦена фиксируется в договоре по подробной смете, гарантия на работы\\nВы видите своих клиентов, ход ремонта и своё вознаграждение онлайн в этом кабинете\\nВознаграждение начисляется с каждой оплаты клиента и выплачивается без задержек';
function agents(){ return S.agents || (S.agents = []); }
function agentById(id){ return id ? byId(agents(), id) : null; }
function agKind(a){ return (AGK.filter(function(k){ return k[0] === a.kind; })[0] || AGK[2])[1]; }
function agPitch(){ return String((S.set && S.set.agentPitch) || AG_PITCH).split('\\n').map(function(x){ return x.trim(); }).filter(Boolean); }
function objAgent(o){ if (!o) return ''; if (o.agent) return o.agent; var d = S.deals.filter(function(x){ return x.oid === o.id && x.agent; })[0]; return d ? d.agent : ''; }
function agPct(o, a){ return o && o.agentPct != null && o.agentPct !== '' ? +o.agentPct : +(a && a.pct) || 0; }
function agObjs(a){ return S.objs.filter(function(o){ return objAgent(o) === a.id && o.status !== 'Отказ'; }); }
function agLeads(a){ return S.deals.filter(function(d){ return d.agent === a.id && !(d.oid && byId(S.objs, d.oid)); }); }
function agPays(a){ var L = []; S.objs.forEach(function(o){ (o.pays || []).forEach(function(p){ if (p.agent === a.id) L.push({ d:p.d, sum:+p.sum || 0, oid:o.id, num:o.num, note:p.note || '' }); }); }); (S.gexp || []).forEach(function(p){ if (p.agent === a.id) L.push({ d:p.d, sum:+p.sum || 0, oid:'', num:'', note:p.note || '' }); }); return L.sort(function(x, y){ return String(y.d).localeCompare(String(x.d)); }); }
function agCalc(a){ var O = agObjs(a); return { objs:O, leads:agLeads(a), pays:agPays(a), r:CRM.agentCalc(O.filter(function(o){ return !isDraft(o); }).map(function(o){ var C = objCalc(o); return { oid:o.id, total:C.total, inc:C.inc, pct:agPct(o, a) }; }), agPays(a)) }; }
function agStage(d){ var st = d.stage; return typeof st === 'number' ? (STAGES[st] || '') : String(st || ''); }
function agentNew(){ var a = { id:uid(), name:'', kind:'realtor', phone:'', email:'', pct:5, note:'', at:today() }; agents().push(a); save(); go('agent', a.id); }
/* ---------- агентский договор ---------- */
function agentDealHtml(a, sample){
  var name = sample || !a.name ? blank('', 320) : '<b>' + esc(a.name) + '</b>';
  var isp = blank('', 320) + ', именуемый(ая) в дальнейшем «Компания»';   /* компания — только пустая строка: без названия, ООО/ИП и ФИО */
  var P = function(n, t){ return '<p>' + n + '. ' + t + '</p>'; }, H = function(n, t){ return '<h2>' + n + '. ' + t + '</h2>'; };
  return '<h1>Агентский договор' + (sample ? ' № ____' : (a.dealNum ? ' № ' + esc(a.dealNum) : '')) + '</h1><div class="sub">о рекомендации клиентов на ремонтно-отделочные работы</div>' + cityDate(sample ? '' : (a.dealAt || '')) +
    '<p>' + isp + ', с одной стороны, и ' + name + ', именуемый(ая) в дальнейшем «Партнёр», с другой стороны, заключили настоящий договор о нижеследующем.</p>' +
    H(1, 'Предмет договора') + P('1.1', 'Партнёр рекомендует Компании клиентов, заинтересованных в ремонтно-отделочных работах (далее — Клиенты), а Компания выплачивает Партнёру вознаграждение за каждого Клиента, заключившего с Компанией договор подряда.') + P('1.2', 'Партнёр действует от своего имени, не заключает договоры и не принимает денежные средства от имени Компании.') +
    H(2, 'Передача и закрепление клиента') + P('2.1', 'Партнёр передаёт Клиента менеджеру Компании по телефону, в мессенджере или через кабинет партнёра, сообщая имя и контакт Клиента, полученные с его согласия.') + P('2.2', 'Клиент закрепляется за Партнёром с даты передачи, если ранее он не обращался в Компанию сам или от другого партнёра. Закрепление действует 6 (шесть) месяцев. О закреплении Компания сообщает Партнёру; Клиент появляется в кабинете партнёра.') +
    H(3, 'Вознаграждение') + P('3.1', 'Вознаграждение Партнёра составляет <b>от 3% до 10%</b> от суммы, фактически оплаченной Клиентом по договору подряда с Компанией, включая дополнительные соглашения. Конкретный размер вознаграждения по каждому Клиенту зависит от объёма и сложности работ, согласуется Сторонами до заключения договора подряда с Клиентом и отображается в кабинете партнёра.') + P('3.2', 'Вознаграждение начисляется по мере поступления оплат от Клиента и выплачивается в течение 10 (десяти) рабочих дней после каждой оплаты.') +
    P('3.3', 'Если Клиент расторгает договор подряда и Компания возвращает ему деньги, вознаграждение уменьшается соразмерно возвращённой сумме.') + P('3.4', 'Выплата производится на основании закрывающих документов Партнёра в соответствии с его налоговым статусом. Налоги, обязанность по уплате которых возложена на Компанию законом, удерживаются Компанией.') +
    H(4, 'Кабинет партнёра') + P('4.1', 'Компания предоставляет Партнёру кабинет по персональной ссылке, в котором отображаются переданные Клиенты, этапы и фото работ на их объектах, начисленное и выплаченное вознаграждение. Ссылка является конфиденциальной, Партнёр не передаёт её третьим лицам.') + P('4.2', 'Данные кабинета носят информационный характер; при расхождении применяются данные бухгалтерского учёта Компании.') +
    H(5, 'Конфиденциальность') + P('5.1', 'Стороны не раскрывают третьим лицам персональные данные Клиентов, условия договоров и сведения из кабинета партнёра, за исключением случаев, предусмотренных законом.') +
    H(6, 'Срок действия') + P('6.1', 'Договор вступает в силу с даты подписания и действует бессрочно. Любая Сторона вправе расторгнуть его, уведомив другую Сторону за 14 (четырнадцать) дней.') + P('6.2', 'Вознаграждение за Клиентов, закреплённых до расторжения, выплачивается в полном объёме по мере их оплат.') +
    H(7, 'Реквизиты и подписи Сторон') + '<div class="sig2"><div><b>Компания</b><p>' + blank('', 260) + '</p><div class="ln2">____________________ / ____________________</div></div><div><b>Партнёр</b><p>' + (sample || !a.name ? blank('', 260) : esc(a.name)) + '</p><div class="ln2">____________________ / ____________________</div></div></div>'; }
function agentDealDoc(a, sample){ return anonDoc(sample ? 'Агентский договор — образец' : 'Агентский договор', 'agentskij-dogovor', function(){ return agentDealHtml(a, sample); }); }
function agentDealOpen(a, sample){ var html = agentDealDoc(a, sample); if (html) docWin(wordBtnAdd(html, sample ? 'Агентский договор — образец' : 'Агентский договор'), 'agentskij-dogovor'); }
/* ---------- кабинет партнёра ---------- */
function agUrl(a){ return location.origin + location.pathname.replace(/[^\\/]*$/, '') + 'partner.html#p.' + a.cab.id + '.' + a.cab.key; }
function agData(a){ var K = agCalc(a), by = {}; K.r.rows.forEach(function(x){ by[x.oid] = x; }); var mg = a.mgr && byId(S.crew, a.mgr);
  return { v:1, upd:new Date().toISOString(), co:{ p:S.co.phone || '', s:S.co.site || '', lg:S.co.logo || '', ch:typeof companyCh === 'function' ? companyCh() : [] }, mg:mg ? { n:mg.name, p:mg.phone || '' } : null,
    a:{ n:a.name, k:agKind(a), pct:+a.pct || 0 }, pitch:agPitch(), g:String(S.co.guarantee || ''),
    objs:K.objs.map(function(o){ var x = by[o.id] || { total:0, inc:0, earned:0, paid:0, due:0, pct:agPct(o, a) }, st = o.stages || [], dn = st.filter(function(s){ return s.done; }).reduce(function(s, z){ return s + (+z.pct || 0); }, 0);
      return { id:o.id, num:o.num, n:o.name || '', ad:o.addr || '', cl:String(client(o.cid).name || '').split(/\\s+/)[0] || '', st:o.status, s:o.start || '', e:o.end || '', prog:Math.min(100, Math.round(dn)), stg:st.map(function(s){ return [s.name, s.done ? 1 : 0]; }), pct:x.pct, tot:x.total, inc:x.inc, earned:x.earned, paid:x.paid, due:x.due,
        ph:(o.photos || []).filter(function(p){ return p.pub !== false; }).slice(-12).map(function(p){ return [p.id, p.at || '', p.stage || '']; }) }; }),
    leads:K.leads.map(function(d){ return { n:String((client(d.cid) || {}).name || d.name || '').split(/\\s+/)[0] || 'Клиент', st:agStage(d), at:d.at || d.created || '' }; }),
    pays:K.pays.map(function(p){ return [p.d, p.sum, p.num]; }), tot:K.r.total,
    docs:[['agent', 'Агентский договор'], ['sample', 'Образец договора с клиентом']] }; }
function agSig(a){ var d = agData(a); delete d.upd; d.dv = 3; return JSON.stringify(d); }   /* dv — версия документов: при изменении текстов кабинеты переопубликуются сами */
function agPut(a, rel, text){ return encT(a.cab.key, text, true).then(function(t){ return REMOTE.put('c/' + a.cab.id + (rel ? '/' + rel : '') + '.txt', t, 'кабинет партнёра'); }); }
function agPublish(a, quiet){
  if (!REMOTE.ready()) return Promise.reject(new Error('Кабинеты не подключены — Компания → «Сервер и кабинеты»'));
  if (!a.cab) a.cab = { id:b64u(rnd(9)), key:b64u(rnd(16)), ph:{} }; a.cab.ph = a.cab.ph || {};
  var d = agData(a), sig = agSig(a), docs = [['d/agent', function(){ return agentDealDoc(a, false); }],
    ['d/sample', function(){ return typeof sampleHtml === 'function' ? sampleHtml() : null; }]];
  var chain = agPut(a, '', JSON.stringify(d));
  docs.forEach(function(x){ chain = chain.then(function(){ var html = x[1](); if (html) return agPut(a, x[0], html); }); });
  d.objs.forEach(function(o){ o.ph.forEach(function(p){ if (a.cab.ph[p[0]]) return; chain = chain.then(function(){ return idbGet('ph', p[0]).then(function(r){ if (!r) return; var src = r.th || r.full; return (r.th ? Promise.resolve(src) : shrink(src, 360, 0.72)).then(function(th){ return agPut(a, 'p/' + p[0], th); }).then(function(){ a.cab.ph[p[0]] = 1; }); }).catch(function(e){ console.warn('фото партнёру', e); }); }); }); });
  return chain.then(function(){ a.cab.sig = sig; a.cab.at = new Date().toISOString(); save(); if (!quiet) toast('Кабинет партнёра обновлён'); return agUrl(a); }); }
var agT = null, agBusy = false;
function agAuto(){ clearTimeout(agT); agT = setTimeout(function(){ if (agBusy || !REMOTE.ready() || !navigator.onLine) return; var L = agents().filter(function(a){ return a.cab && a.cab.sig && a.cab.sig !== agSig(a); }); if (!L.length) return; agBusy = true;
  L.reduce(function(p, a){ return p.then(function(){ return agPublish(a, true).catch(function(e){ console.warn('кабинет партнёра', e); }); }); }, Promise.resolve()).then(function(){ agBusy = false; }); }, 4000); }
var saveAg = save; save = function(){ var r = saveAg.apply(this, arguments); try { if (S.agents && S.agents.length) agAuto(); } catch(e){} return r; };
function agInvite(a){ var u = agUrl(a); return 'Здравствуйте' + (a.name ? ', ' + a.name.split(/\\s+/)[0] : '') + '! Это ваш кабинет партнёра ' + (S.co.name || '') + ': ваши клиенты, ход ремонта с фото и ваше вознаграждение (от 3 до 10% — по объёму и сложности работ) — всё онлайн. Там же агентский договор и образец договора с клиентом.\\n' + u; }
/* ---------- экраны ---------- */
V.agents = function(w){ title('Партнёры: риелторы и дизайнеры');
  w.appendChild(card(h('div', { class:'row' }, [h('h3', { text:'Партнёры вне штата' }), h('span', { class:'sp' }), btn('plus', 'Добавить партнёра', '', agentNew)]), [h('small', { class:'muted', text:'Риелторы и дизайнеры, которые приводят клиентов. У каждого — свой кабинет по ссылке: клиенты, ход ремонта с фото, вознаграждение, агентский договор и образец договора с клиентом. Привяжите партнёра к заявке или объекту — всё посчитается само.' }),
    h('div', { class:'row' }, [btn('file', 'Агентский договор — образец', 'lt xs', function(){ agentDealOpen({}, true); }), btn('file', 'Образец договора с клиентом', 'lt xs', function(){ sampleContract(); }), btn('gear', 'Текст «почему с нами удобно»', 'lt xs', agPitchDlg)])]));
  var T = { e:0, p:0, d:0 };
  var rows = agents().map(function(a){ var K = agCalc(a), t = K.r.total; T.e += t.earned; T.p += t.paid; T.d += t.due;
    return [h('a', { href:'#', text:a.name || 'Без имени', onclick:function(e){ e.preventDefault(); go('agent', a.id); } }), agKind(a), (+a.pct || 0) + '%', String(K.objs.length + K.leads.length), String(K.objs.filter(function(o){ return o.status === 'В работе'; }).length), rub(t.earned), rub(t.paid), h('b', { class:t.due > 0 ? 'bad' : '', text:rub(t.due) }), a.cab ? h('span', { class:'pill g', text:'кабинет' }) : h('span', { class:'muted', text:'—' })]; });
  if (rows.length) rows.push([h('b', { text:'Итого' }), '', '', '', '', h('b', { text:rub(T.e) }), h('b', { text:rub(T.p) }), h('b', { text:rub(T.d) }), '']);
  w.appendChild(card('Список', [rows.length ? table(['Партнёр', 'Кто', '%', 'Клиентов', 'В работе', 'Заработано', 'Выплачено', 'К выплате', ''], rows, [2, 3, 4, 5, 6, 7]) : empty('Партнёров пока нет. Добавьте первого — и отправьте ему ссылку на кабинет с условиями и договором.')], 'agl')); };
function agPitchDlg(){ var t = h('textarea', { rows:'6' }); t.value = agPitch().join('\\n');
  var box = dlg('Почему с нами удобно работать', [h('small', { class:'muted', text:'Показывается в каждом кабинете партнёра. Одна строка — один пункт.' }), t, h('div', { class:'row' }, [h('span', { class:'sp' }), btn('check', 'Сохранить', '', function(){ S.set.agentPitch = t.value; save(); box.remove(); toast('Сохранено'); })])]); }
V.agent = function(w, id){ var a = agentById(id); if (!a){ go('agents'); return; } title(a.name || 'Новый партнёр'); $('#barR').appendChild(btn('', '← Партнёры', 'lt', function(){ go('agents'); }));
  var K = agCalc(a), t = K.r.total;
  var pS = h('select'); [3, 4, 5, 6, 7, 8, 9, 10].forEach(function(n){ pS.appendChild(h('option', { value:n, text:n + '%' })); }); pS.value = String(+a.pct || 5); pS.onchange = function(){ a.pct = +pS.value; save(); go('agent', a.id); };
  var mS = h('select'); mS.appendChild(h('option', { value:'', text:'— не назначен —' })); S.crew.filter(function(c){ return !c.to; }).forEach(function(c){ mS.appendChild(h('option', { value:c.id, text:c.name })); }); mS.value = a.mgr || ''; mS.onchange = function(){ a.mgr = mS.value; save(); };
  w.appendChild(card('Партнёр', [h('div', { class:'grid3' }, [field('Имя', inp(a, 'name')), field('Кто', sel(a, 'kind', AGK)), field('Вознаграждение', pS)]),
    h('div', { class:'grid3' }, [field('Телефон', inp(a, 'phone')), field('Почта или мессенджер', inp(a, 'email')), field('ИНН (для выплат)', inp(a, 'inn'))]),
    h('div', { class:'grid3' }, [field('Ведёт менеджер', mS), field('Агентский договор №', inp(a, 'dealNum')), field('Дата договора', inp(a, 'dealAt', 'date'))]), field('Заметка', inp(a, 'note'))]));
  w.appendChild(h('div', { class:'grid4' }, [kpi(String(K.objs.length + K.leads.length), 'клиентов привёл'), kpi(rub(t.earned), 'заработано', 'g'), kpi(rub(t.paid), 'выплачено'), kpi(rub(t.due), 'к выплате', t.due > 0 ? 'y' : 'g')]));
  /* кабинет */
  var cabKids = [h('small', { class:'muted', text:'Личная ссылка партнёра: его клиенты и объекты, этапы и фото, вознаграждение, агентский договор и образец договора с клиентом, «почему с нами удобно». Отправьте её ещё до начала сотрудничества — как презентацию.' })];
  if (a.cab){ var u = agUrl(a); cabKids.push(h('div', { class:'row' }, [h('input', { type:'text', value:u, readonly:true, style:'flex:1;min-width:0' }), btn('copy', 'Скопировать', 'lt xs', function(){ copy(u, 'ссылка на кабинет'); }), btn('link', 'Открыть', 'lt xs', function(){ window.open(u, '_blank'); })]));
    cabKids.push(h('div', { class:'row' }, [btn('send', 'Текст приглашения', 'lt xs', function(){ copy(agInvite(a), 'приглашение'); }), btn('', 'Обновить кабинет', 'lt xs', function(){ var b = this; b.disabled = true; agPublish(a).then(function(){ go('agent', a.id); }, function(e){ b.disabled = false; toast(e.message); }); }), h('span', { class:'sp' }), h('small', { class:'muted', text:a.cab.at ? 'обновлён ' + fdate(a.cab.at.slice(0, 10)) : '' })]));
    cabKids.push(h('a', { href:'#', class:'muted', text:'Закрыть доступ по старой ссылке', onclick:function(e){ e.preventDefault(); if (!confirm('Старая ссылка перестанет работать, партнёру нужно будет отправить новую. Продолжить?')) return; var old = a.cab; delete a.cab; save(); REMOTE.del && REMOTE.del('c/' + old.id + '.txt'); go('agent', a.id); } })); }
  else cabKids.push(btn('link', 'Создать кабинет партнёра', '', function(){ var b = this; b.disabled = true; agPublish(a).then(function(){ go('agent', a.id); }, function(e){ b.disabled = false; toast(e.message); }); }));
  w.appendChild(card('Кабинет партнёра', cabKids, 'agcab'));
  /* объекты и заявки */
  var by = {}; K.r.rows.forEach(function(x){ by[x.oid] = x; });
  var orows = K.objs.map(function(o){ var x = by[o.id] || { total:0, inc:0, earned:0, paid:0, due:0, pct:agPct(o, a) };
    return [h('a', { href:'#', text:'№' + o.num + ' ' + (o.name || ''), onclick:function(e){ e.preventDefault(); go('obj', o.id); } }), o.status, (x.pct || agPct(o, a)) + '%', rub(x.total), rub(x.inc), rub(x.earned), rub(x.paid), h('b', { class:x.due > 0 ? 'bad' : '', text:rub(x.due) }), x.due > 0 ? btn('coin', 'Выплатить', 'xs', function(){ agPayDlg(a, o, x.due); }) : ''] });
  w.appendChild(card('Объекты клиентов партнёра', [orows.length ? table(['Объект', 'Статус', '%', 'Договор', 'Оплатил клиент', 'Заработано', 'Выплачено', 'К выплате', ''], orows, [3, 4, 5, 6, 7]) : empty('Пока нет объектов. Выберите партнёра в заявке или в карточке объекта.'),
    h('small', { class:'muted', text:'Вознаграждение копится с каждой оплаты клиента: процент × оплачено. Выплата записывается расходом объекта (статья «Агентское вознаграждение») и попадает в ДДС.' })], 'agobj'));
  if (K.leads.length) w.appendChild(card('Заявки в работе', [table(['Клиент', 'Этап', ''], K.leads.map(function(d){ return [h('a', { href:'#', text:(client(d.cid) || {}).name || d.name || 'Клиент', onclick:function(e){ e.preventDefault(); go('deal', d.id); } }), agStage(d), '']; }))]));
  if (K.pays.length) w.appendChild(card('Выплаты', [table(['Дата', 'Объект', 'Сумма', 'Комментарий'], K.pays.map(function(p){ return [fdate(p.d), p.num ? '№' + p.num : '—', rub(p.sum), p.note]; }), [2])]));
  w.appendChild(card('Документы партнёра', [h('div', { class:'row' }, [btn('file', 'Агентский договор', 'lt xs', function(){ agentDealOpen(a, false); }), btn('file', 'Агентский договор — образец', 'lt xs', function(){ agentDealOpen(a, true); }), btn('file', 'Образец договора с клиентом', 'lt xs', function(){ sampleContract(); })]), h('small', { class:'muted', text:'В окне документа — «Печать / PDF» и «Скачать Word».' })]));
  w.appendChild(h('div', { class:'row' }, [h('span', { class:'sp' }), btn('', 'Удалить партнёра', 'lt xs', function(){ if (!confirm('Удалить партнёра «' + (a.name || '') + '»? Объекты и выплаты останутся.')) return; S.objs.forEach(function(o){ if (o.agent === a.id) delete o.agent; }); S.deals.forEach(function(d){ if (d.agent === a.id) delete d.agent; }); agents().splice(agents().indexOf(a), 1); save(); go('agents'); })])); };
function agPayDlg(a, o, due){ var f = { sum:due || '', d:today(), note:'' };
  var box = dlg('Выплата партнёру: ' + (a.name || ''), [h('div', { class:'grid2' }, [field('Сумма, ₽', inp(f, 'sum', 'number')), field('Дата', inp(f, 'd', 'date'))]), field('Комментарий', inp(f, 'note')), h('small', { class:'muted', text:'Запишется расходом объекта №' + o.num + ' (статья «Агентское вознаграждение») и попадёт в ДДС.' }),
    h('div', { class:'row' }, [h('span', { class:'sp' }), btn('check', 'Записать выплату', '', function(){ if (!CRM.positiveAmount(f.sum)) return toast('Сумма должна быть больше нуля'); if (!CRM.isDateISO(f.d)) return toast('Проверьте дату');
      o.pays = o.pays || []; o.pays.push({ id:uid(), d:f.d, kind:'out', cat:'Агентское вознаграждение', sum:+f.sum, agent:a.id, note:f.note || ('Вознаграждение ' + (a.name || 'партнёру') + ' ' + agPct(o, a) + '%') }); logA('№' + o.num + ': выплата партнёру ' + (a.name || '') + ' ' + rub(+f.sum)); save(); box.remove(); go('agent', a.id); })])]); }
/* выбор партнёра в заявке и объекте */
function agPicker(x, after){ var s = h('select', { class:'agsel' }); s.appendChild(h('option', { value:'', text:'— без партнёра —' })); agents().forEach(function(a){ s.appendChild(h('option', { value:a.id, text:(a.name || 'Без имени') + ' · ' + agKind(a) + ' ' + (+a.pct || 0) + '%' })); }); s.appendChild(h('option', { value:'__new', text:'+ Новый партнёр…' }));
  s.value = x.agent || ''; s.onchange = function(){ if (s.value === '__new'){ var n = prompt('Имя партнёра (риелтор или дизайнер)'); if (!n){ s.value = x.agent || ''; return; } var a = { id:uid(), name:n.trim(), kind:'realtor', pct:5, at:today() }; agents().push(a); x.agent = a.id; } else if (s.value) x.agent = s.value; else delete x.agent; logA('Партнёр: ' + ((agentById(x.agent) || {}).name || 'снят')); save(); if (after) after(); }; return s; }
var uxDealAg = uxDeal; uxDeal = function(){ uxDealAg(); var v = $('#view'); if (!v || v.querySelector('.agpick') || !(can('money') || lvl('crm') === 'all')) return; var d = byId(S.deals, String(arg || '')); if (!d) return; var col = v.querySelector('.dlr') || v.querySelector('.dll'); if (!col) return;
  col.insertBefore(card(null, [h('div', { class:'row' }, [h('b', { text:'Привёл партнёр' }), h('span', { class:'sp' }), d.agent ? h('a', { href:'#', text:'кабинет партнёра →', onclick:function(e){ e.preventDefault(); go('agent', d.agent); } }) : null]), agPicker(d, function(){ var o = d.oid && byId(S.objs, d.oid); if (o && !o.agent && d.agent) o.agent = d.agent; go('deal', d.id); })], 'agpick'), col.firstChild); };
var vObjAg = V.obj; V.obj = function(w, a){ vObjAg(w, a); var o = byId(S.objs, String(a || '').split('|')[0]); if (!o || !(can('money') || lvl('crm') === 'all')) return; var tab = String(a || '').split('|')[1] || ''; if (tab && tab !== 'smeta' && tab !== 'client') return; var head = w.querySelector('.ohead') || w.querySelector('.card'); if (!head || w.querySelector('.agpick')) return; var inner = h('div', { class:'card agcard' }); head.parentNode.insertBefore(inner, head.nextSibling);
  var ag = agentById(objAgent(o)), x = { agent:objAgent(o) };
  inner.appendChild(h('div', { class:'row agpick' }, [h('small', { class:'muted', text:'Партнёр (риелтор/дизайнер):' }), agPicker(x, function(){ if (x.agent) o.agent = x.agent; else { delete o.agent; S.deals.forEach(function(d){ if (d.oid === o.id) delete d.agent; }); } go('obj', a); }), ag ? (function(){ var pi = h('input', { type:'number', min:'0', max:'20', step:'0.5', value:o.agentPct != null && o.agentPct !== '' ? o.agentPct : '', placeholder:(+ag.pct || 0) + '%', style:'width:70px', title:'Свой процент для этого объекта' }); pi.onchange = function(){ o.agentPct = pi.value === '' ? '' : +pi.value; save(); }; return pi; })() : null, ag ? h('a', { href:'#', text:'кабинет →', onclick:function(e){ e.preventDefault(); go('agent', ag.id); } }) : null])); };
(function(){ function add(L){ var ids = L.map(function(it){ return it[0]; }); if (ids.indexOf('agents') > -1) return; var i = ids.indexOf('clients'); L.splice(i > -1 ? i + 1 : L.length, 0, ['agents', 'team', 'Партнёры']); }
  if (typeof NAV2 !== 'undefined') NAV2.forEach(function(g){ if (g[2].some(function(it){ return it[0] === 'crm'; })) add(g[2]); }); NAV.forEach(function(g){ if (g[1].some(function(it){ return it[0] === 'crm'; })) add(g[1]); }); })();
setTimeout(function(){ try { if (S.agents && S.agents.length) agAuto(); } catch(e){} }, 6000);
VPERM.agents = 'money'; VPERM.agent = 'money'; NAVHL.agent = 'agents';

/* ================= ОТЗЫВЫ: попросить отзыв после сдачи объекта ================= */
var REV_GIS = 'https://2gis.ru/ekaterinburg/firm/70000001118789671/tab/reviews';
var REV_TXT = '{hello} Спасибо, что доверили нам ремонт. Если всё понравилось, оставьте, пожалуйста, короткий отзыв — это займёт минуту и очень нам поможет:\\n{links}\\nБудем благодарны и за рекомендации друзьям и знакомым. {company}';
function revLinks(){ var L = []; if (S.co.ymaps) L.push('Яндекс Карты: ' + S.co.ymaps); L.push('2ГИС: ' + (S.co.gis || REV_GIS)); return L.join('\\n'); }
function revText(o){ var nm = firstName(client(o.cid).name || ''); if (/клиент/i.test(nm)) nm = '';
  return (S.set.revTxt || REV_TXT).split('{hello}').join(nm ? nm + ', здравствуйте!' : 'Здравствуйте!').split('{links}').join(revLinks()).split('{company}').join('Ваша команда «' + (S.co.name || 'Домилия') + '»'); }
function revDlg(o, back){ var c = client(o.cid), ta = h('textarea', { rows:'9', style:'width:100%' }); ta.value = revText(o);
  var box = dlg('Попросить отзыв', [
    h('p', { class:'muted', text:'Клиент: ' + (c.name || '—') + (c.phone ? ' · ' + c.phone : '') + '. Текст можно поправить перед отправкой.' }), ta,
    !S.co.ymaps ? h('p', { class:'muted sm', text:'Ссылка на Яндекс Карты не указана — добавьте её в «Компания → Настройки», поле «Ссылка на отзывы в Яндекс Картах».' }) : null,
    h('div', { class:'row' }, [h('button', { class:'btn', text:'Отправить в ' + chName(chOf(c)), onclick:function(){ sendMsg(c, ta.value); o.revAt = today(); logC(c, 'Попросили отзыв на картах'); save(); box.remove(); if (back) back(); } }),
      h('button', { class:'btn lt', text:'Скопировать', onclick:function(){ copy(ta.value, 'текст'); } })])]); }
var vObjRev = V.obj; V.obj = function(w, a){ vObjRev(w, a); var o = byId(S.objs, String(a || '').split('|')[0]); if (!o || o.status !== 'Сдан' || !(can('money') || lvl('crm') === 'all')) return; var tab = String(a || '').split('|')[1] || ''; if (tab && tab !== 'smeta' && tab !== 'client') return; if (w.querySelector('.revcard')) return;
  var head = w.querySelector('.agcard') || w.querySelector('.ohead') || w.querySelector('.card'); if (!head) return;
  var dt = o.revAt ? o.revAt.split('-').reverse().join('.') : '';
  var cardEl = h('div', { class:'card revcard' }, [h('div', { class:'row' }, [h('div', { class:'revt' }, [h('b', { text:o.revAt ? 'Отзыв попросили ' + dt : 'Объект сдан — попросите отзыв' }), h('small', { class:'muted', text:o.revAt ? 'Если клиент ещё не оставил — напомните через пару дней' : 'Отзывы на Яндекс Картах и в 2ГИС поднимают компанию в поиске' })]), h('span', { class:'sp' }),
    h('button', { class:'btn xs', text:o.revAt ? 'Напомнить' : 'Попросить отзыв', onclick:function(){ revDlg(o, function(){ go('obj', a); }); } })])]);
  head.parentNode.insertBefore(cardEl, head.nextSibling); };
`;

  window.DPRO_REPLACEMENTS = (window.DPRO_REPLACEMENTS || []).concat([
    {
      name:'отзывы: в кабинете клиента по умолчанию ссылка на 2ГИС',
      find:"rv:{ ym:S.co.ymaps || '', gis:S.co.gis || '' }",
      replace:"rv:{ ym:S.co.ymaps || '', gis:S.co.gis || 'https://2gis.ru/ekaterinburg/firm/70000001118789671/tab/reviews' }",
      count:1
    },
    {
      name:'партнёры: риелторы и дизайнеры, их кабинеты и вознаграждение',
      find:"VPERM.dds = 'money';",
      replace:"VPERM.dds = 'money';\n" + VIEW,
      count:1
    },
    {
      name:'статья расходов «Агентское вознаграждение»',
      find:"'Прочее', 'Выплата партнёру'] };",
      replace:"'Прочее', 'Выплата партнёру', 'Агентское вознаграждение'] };",
      count:1
    }
  ]);
})();
