/* Точный патч единого приёма обращения для изолированного app.js.
   Исходный монолит остаётся нетронутым; изменённые функции применяются до запуска CRM. */
(function(){
  'use strict';
  var patches = (window.DPRO_PATCHES || []).concat([
  {
    "start": "function visitDlg(d, pre, after)",
    "end": "/* календарь:",
    "source": [
      "function addVisit(d, f){ var c = client(d.cid), m = me();",
      "  var t = { id:uid(), type:f.type, note:visitName(f.type) + ' — ' + (c.name || 'клиент') + (f.addr ? ', ' + f.addr : ''), due:f.due, time:f.time, who:f.team[0], team:f.team.slice(), addr:f.addr, cname:c.name || '', cphone:c.phone || '', did:d.id, oid:d.oid || '', done:false, visit:1, at:new Date().toISOString(), by:m.id || 'owner', memo:f.note || '' };",
      "  S.tasks.push(t); if (f.type === 'measure') d.measure = f.due + 'T' + (f.time || '10:00');",
      "  if (f.addr && !c.addr) c.addr = f.addr;",
      "  FEED(); f.team.forEach(function(id){ S.feed.unshift({ id:'vz-' + t.id + '-' + id, t:'task', at:new Date().toISOString(), by:m.id || 'owner', to:[id], oid:d.oid || '', title:'Выезд: ' + visitName(f.type).toLowerCase() + ' ' + fdate(f.due) + ' в ' + (f.time || '—') + ' — ' + (c.name || ''), text:[f.addr ? 'Адрес: ' + f.addr : '', c.phone ? 'Телефон клиента: ' + c.phone : '', f.note ? 'Важно: ' + f.note : '', 'Едут: ' + f.team.map(crewName).join(', ')].filter(Boolean).join('\\n'), media:[], urg:1, cm:[], seen:{}, due:f.due, st:'new', visit:t.id }); });",
      "  logD(d, 'Выезд назначен: ' + visitName(f.type) + ' ' + fdate(f.due) + ' ' + (f.time || '') + ' · ' + f.team.map(crewName).join(', ')); return t; }",
      "function visitDlg(d, pre, after){ var c = client(d.cid), o = d.oid && byId(S.objs, d.oid), m = me();",
      "  var f = Object.assign({ type:'measure', due:dayAdd(1), time:'11:00', addr:c.addr || (o && o.addr) || '', note:'', team:[d.mgr || m.id].filter(Boolean) }, pre || {});",
      "  var team = h('div', { class:'chs' }); function tdraw(){ team.innerHTML = ''; S.crew.filter(function(x){ return !x.to; }).forEach(function(x){ var on = f.team.indexOf(x.id) > -1; team.appendChild(h('button', { type:'button', class:'chip sm' + (on ? ' on' : ''), onclick:function(){ var i = f.team.indexOf(x.id); if (i > -1) f.team.splice(i, 1); else f.team.push(x.id); tdraw(); } }, [x.name + (x.posName || x.role ? ' · ' + (x.posName || x.role) : '')])); }); } tdraw();",
      "  var box = dlg('Выезд к заказчику', [h('div', { class:'chs' }, visitTypes().map(function(v){ var b = h('button', { type:'button', class:'chip sm' + (f.type === v[0] ? ' on' : ''), onclick:function(){ f.type = v[0]; $$('.dlg .chs.vt .chip').forEach(function(y){ y.classList.remove('on'); }); b.classList.add('on'); } }, [v[1]]); return b; })),",
      "    h('div', { class:'grid2' }, [field('Дата', inp(f, 'due', 'date')), field('Время', inp(f, 'time', 'time'))]), field('Адрес', inp(f, 'addr', 'text', null, { placeholder:'Улица, дом, квартира, подъезд, этаж' })),",
      "    field('Кто едет — им придёт уведомление и задача', team), field('Что взять и что важно', area(f, 'note', 'Например: лазерная рулетка, образцы плитки; клиент будет после 18:00')),",
      "    h('div', { class:'row' }, [h('span', { class:'sp' }), btn('', 'Отмена', 'lt', function(){ box.remove(); }), btn('check', 'Назначить выезд', '', function(){",
      "      if (!f.due) return toast('Укажите дату'); if (!f.team.length) return toast('Выберите, кто едет');",
      "      addVisit(d, f); save(); box.remove(); toast('Выезд назначен, участникам отправлены задачи'); after && after(); })])]);",
      "  var tw = $('.dlg .chs'); if (tw) tw.classList.add('vt'); }",
      ""
    ]
  },
  {
    "start": "function createDealFor(c, opts)",
    "end": "/* «Новая заявка»",
    "source": [
      "function createDealFor(c, opts){ opts = opts || {}; var cfg = crmCfg();",
      "  var d = { id:uid(), cid:c.id, stage:'Новая', src:opts.src || 'Вручную', camp:opts.camp || '', sum:opts.sum || '', what:opts.what || '', area:opts.area || '', next:opts.next || today(), todo:opts.todo || 'Перезвонить', notes:opts.notes || '', measure:opts.measure || '', at:today(), ts:Date.now(), mgr:'', maxSt:0, tasks:[] };",
      "  var mg = S.crew.filter(function(x){ return x.role === 'Менеджер' && !x.to; })[0]; d.mgr = mg ? mg.id : '';",
      "  if (cfg.rr.on && cfg.rr.who.length){ d.mgr = cfg.rr.who[(cfg.rr.i || 0) % cfg.rr.who.length]; cfg.rr.i = (cfg.rr.i || 0) + 1; }",
      "  if (opts.pipe){ var p = cfg.pipes.filter(function(x){ return x.id === opts.pipe; })[0]; if (p){ d.pipe = p.id; d.stage = p.stages[0].n; } }",
      "  S.deals.unshift(d); logA('Новая заявка: ' + (c.name || 'клиент')); logD(d, 'Заявка создана'); save(); return d; }",
      ""
    ]
  },
  {
    "start": "function dealStart(opts)",
    "end": "/* ---------- единая карточка заказа:",
    "source": [
      "function dealStart(opts){ opts = opts || {}; var q = h('input', { type:'search', placeholder:'Имя, телефон или почта — проверим, нет ли уже такого клиента' }), list = h('div', { class:'clist' });",
      "  var box = dlg('Новая заявка', [h('p', { class:'muted', text:'Сначала найдите клиента. Если его ещё нет, заполните одно короткое обращение — контакты, задача и замер сохранятся вместе.' }), field('Клиент', q), list,",
      "    h('div', { class:'row' }, [h('span', { class:'sp' }), btn('plus', 'Новое обращение', '', function(){ var s = q.value.trim(), seed = CRM.digits(s).length >= 4 ? { phone:s } : s.indexOf('@') > -1 ? { email:s } : { name:s }; box.remove(); dealIntake(opts, null, seed); })])]);",
      "  function draw(){ list.innerHTML = ''; var s = q.value.trim();",
      "    if (!s){ list.appendChild(empty('Начните вводить имя, телефон или почту — покажем совпадения, чтобы не создать дубль.')); return; }",
      "    var L = CRM.searchClients(S.clients, s).slice(0, 6);",
      "    if (!L.length){ list.appendChild(empty('Совпадений нет — нажмите «Новое обращение» и заполните данные.')); return; }",
      "    L.forEach(function(c){ list.appendChild(h('div', { class:'cli' }, [avatar({ name:c.name || '?' }), h('div', { class:'grow' }, [h('b', { text:c.name || 'Без имени' }), h('small', { class:'muted', text:[c.phone, c.email].filter(Boolean).join(' · ') })]),",
      "      btn('', 'Открыть', 'lt xs', function(){ box.remove(); go('client', c.id); }), btn('plus', 'Заявка', 'xs', function(){ box.remove(); dealIntake(opts, c); })])); }); }",
      "  q.oninput = draw; draw(); setTimeout(function(){ q.focus(); }, 50); }",
      "/* Единый приём обращения: не создаёт пустых карточек и сразу связывает клиента, дело и выезд. */",
      "function dealIntake(opts, c, seed){ opts = opts || {}; seed = seed || {}; var cfg = crmCfg();",
      "  var f = Object.assign({ name:'', phone:'', email:'', addr:'', src:opts.src || cfg.src[0] || 'Вручную', what:'', area:'', next:today(), todo:'Перезвонить', measure:'', notes:'', mgr:'' }, c ? { name:c.name || '', phone:c.phone || '', email:c.email || '', addr:c.addr || '' } : {}, seed);",
      "  function control(k, type, attrs){ var i = h('input', Object.assign({ type:type || 'text' }, attrs || {})); i.value = f[k] || ''; i.oninput = function(){ f[k] = i.value; if (k === 'phone' || k === 'email') drawDups(); }; return i; }",
      "  function choose(k, values){ var s = h('select'); values.forEach(function(v){ s.appendChild(h('option', { value:v[0], text:v[1] })); }); s.value = f[k] || ''; s.onchange = function(){ f[k] = s.value; }; return s; }",
      "  var dups = h('div', { class:'intake-dups' }), err = h('div', { class:'hint r intake-err', style:'display:none' });",
      "  function drawDups(){ dups.innerHTML = ''; if (c) return; CRM.findClientByContacts(S.clients, f).slice(0, 3).forEach(function(x){ dups.appendChild(h('div', { class:'hint y' }, [h('b', { text:'Уже есть такой клиент: ' + (x.c.name || 'Без имени') + '. ' }), 'Совпал ' + (x.why.indexOf('phone') > -1 ? 'телефон' : 'адрес почты') + '. ', h('button', { class:'linkb', type:'button', text:'Использовать существующую карточку', onclick:function(){ var current = Object.assign({}, f); ['name', 'phone', 'email', 'addr'].forEach(function(k){ delete current[k]; }); box.remove(); dealIntake(opts, x.c, current); } })])); }); }",
      "  var box = dlg(c ? 'Новая заявка · ' + (c.name || 'клиент') : 'Новое обращение', [",
      "    h('p', { class:'muted', text:'Обязательны только имя и телефон. Остальное можно дополнить позже — всё введённое сохранится одним действием.' }),",
      "    h('div', { class:'grid2' }, [field('Имя клиента *', control('name', 'text', { placeholder:'Например: Анна Смирнова', autocomplete:'name' })), field('Телефон *', control('phone', 'tel', { placeholder:'+7 900 123-45-67', autocomplete:'tel', inputmode:'tel' }))]),",
      "    h('div', { class:'grid2' }, [field('Почта', control('email', 'email', { placeholder:'name@example.ru', autocomplete:'email' })), field('Источник', choose('src', cfg.src.map(function(x){ return [x, x]; })))]), dups,",
      "    field('Адрес объекта', control('addr', 'text', { placeholder:'Город, улица, дом, квартира', autocomplete:'street-address' })),",
      "    h('div', { class:'grid2' }, [field('Что нужно клиенту', control('what', 'text', { placeholder:'Например: ремонт квартиры под ключ' })), field('Площадь, м²', control('area', 'number', { min:'0', step:'0.1', inputmode:'decimal' }))]),",
      "    h('div', { class:'grid2' }, [field('Первый шаг', control('todo', 'text', { placeholder:'Перезвонить' })), field('Дата первого шага', control('next', 'date'))]),",
      "    h('div', { class:'grid2' }, [field('Дата и время замера', control('measure', 'datetime-local'), 'Если заполнено — создадим настоящий выезд и переведём заявку на этап замера.'), field('Ответственный', choose('mgr', [['', 'Назначить автоматически']].concat(S.crew.filter(function(x){ return !x.to; }).map(function(x){ return [x.id, x.name]; }))))]),",
      "    field('Комментарий к обращению', (function(){ var a = h('textarea', { rows:'3', placeholder:'Пожелания, удобное время звонка, детали объекта' }); a.value = f.notes; a.oninput = function(){ f.notes = a.value; }; return a; })()), err,",
      "    h('div', { class:'row intake-actions' }, [btn('', 'Отмена', 'lt', function(){ dlgTryClose(box); }), h('span', { class:'sp' }), btn('check', c ? 'Создать заявку' : 'Создать клиента и заявку', '', saveIntake)])], true);",
      "  function saveIntake(){ var r = CRM.intake(f, today()); if (!r.ok){ err.textContent = r.errors.join('. '); err.style.display = ''; return; }",
      "    if (!c && CRM.findClientByContacts(S.clients, r.data).length){ err.textContent = 'Клиент с таким телефоном или почтой уже существует. Выберите существующую карточку выше — дубль не создан.'; err.style.display = ''; drawDups(); return; }",
      "    if (r.data.measure && !f.mgr && !me().id && !S.crew.some(function(x){ return !x.to; })){ err.textContent = 'Для замера нужен ответственный сотрудник. Добавьте сотрудника или снимите дату замера.'; err.style.display = ''; return; }",
      "    var cl = c || newClient(r.data.name, r.data.phone); ['name', 'phone', 'email', 'addr'].forEach(function(k){ cl[k] = r.data[k]; }); if (r.data.notes && !c) cl.note = r.data.notes;",
      "    var d = createDealFor(cl, Object.assign({}, opts, r.data)); if (f.mgr) d.mgr = f.mgr;",
      "    if (r.data.measure){ var fallback = S.crew.filter(function(x){ return !x.to; })[0], team = [d.mgr || me().id || (fallback && fallback.id) || ''].filter(Boolean);",
      "      var ms = pipeOf(d).stages.map(function(s){ return s.n; }), target = ms.indexOf('Замер назначен') > -1 ? 'Замер назначен' : ms.indexOf('Замер') > -1 ? 'Замер' : d.stage; d.stage = target;",
      "      addVisit(d, { type:'measure', due:r.data.measure.slice(0, 10), time:r.data.measure.slice(11, 16), addr:r.data.addr, note:r.data.notes, team:team });",
      "    } else dealTask(d, r.data.todo, r.data.next);",
      "    logD(d, 'Обращение принято' + (r.data.src ? ' · источник: ' + r.data.src : '')); save(); box.remove(); toast(r.data.measure ? 'Заявка и замер созданы' : 'Заявка создана, первый шаг запланирован'); go('deal', d.id); }",
      "  drawDups(); setTimeout(function(){ var first = $('input', box); if (first) first.focus(); }, 50); }",
      ""
    ]
  }
]);
  function fail(error){
    console.error(error);
    var view = document.getElementById('view');
    if (view) view.innerHTML = '<div class="card"><h2>Не удалось загрузить CRM</h2><p>Обновите страницу. Если ошибка повторится, проверьте подключение к сети.</p></div>';
  }
  fetch('app.js?v=unit0001', { credentials:'same-origin' }).then(function(response){
    if (!response.ok) throw new Error('app.js: HTTP ' + response.status);
    return response.text();
  }).then(function(source){
    patches.forEach(function(patch){
      var start = source.indexOf(patch.start);
      var end = source.indexOf(patch.end, start + patch.start.length);
      if (start < 0 || end < 0 || source.indexOf(patch.start, start + 1) > -1) throw new Error('Не найден блок патча: ' + patch.start);
      source = source.slice(0, start) + patch.source.join('\n') + source.slice(end);
    });
    (window.DPRO_REPLACEMENTS || []).forEach(function(rule){
      var parts = source.split(rule.find), count = parts.length - 1;
      if (!count || (rule.count != null && count !== rule.count)) throw new Error('Не найдено точное заменяемое правило: ' + (rule.name || 'без имени'));
      source = parts.join(rule.replace);
    });
    window.eval(source + '\n//# sourceURL=app.js');
  }).catch(fail);
})();
