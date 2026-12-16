/* Смета Pro: произвольные разделы, понятное добавление работ и массовые действия. */
(function(){
  'use strict';
  var patch = {
    start: '/* ================= запуск =================',
    end: 'renderNav();',
    source: String.raw`
/* ================= СМЕТА PRO: разделы и добавление работ ================= */
function estDefs(o){ return o.smSections || []; }
function estDef(o, id){ var L = estDefs(o); for (var i = 0; i < L.length; i++) if (L[i].id === id) return L[i]; return null; }
function estCatSec(ln){ var w = ln && workCat(ln.wid); return w && String(w.sec || '').trim() || ''; }
function estId(ln, o){
  var d = ln.secId && estDef(o, ln.secId), i, L;
  if (d) return d.id;
  if (ln.secId) return ln.secId;
  if (String(ln.secName || '').trim()){
    L = estDefs(o); for (i = 0; i < L.length; i++) if (smNorm(L[i].name).trim() === smNorm(ln.secName).trim()) return L[i].id;
    return 'custom:' + String(ln.secName).trim();
  }
  var sec = estCatSec(ln); return sec ? 'cat:' + sec : 'other';
}
function estName(ln, o){
  var d = ln.secId && estDef(o, ln.secId); if (d) return d.name;
  if (String(ln.secName || '').trim()) return String(ln.secName).trim();
  if (String(ln.secId || '').indexOf('cat:') === 0) return ln.secId.slice(4) || 'Прочее';
  return estCatSec(ln) || 'Прочее';
}
function estEnsure(o){
  if (!o) return 0;
  var ch = 0, defs = Array.isArray(o.smSections) ? o.smSections : [];
  if (!Array.isArray(o.smSections)){ o.smSections = defs; ch++; }
  defs = defs.filter(function(d){ return d && d.id && String(d.name || '').trim(); });
  if (defs.length !== o.smSections.length){ o.smSections = defs; ch++; }
  (o.rooms || []).forEach(function(r){ (r.lines || []).forEach(function(ln){
    var id = ln.secId || '', name = String(ln.secName || '').trim(), d = id && estDef(o, id), i;
    if (id && id !== 'other' && id.indexOf('cat:') !== 0 && !d){
      d = { id:id, name:name || 'Прочее' }; o.smSections.push(d); ch++;
    }
    if (!id && name){
      for (i = 0; i < o.smSections.length; i++) if (smNorm(o.smSections[i].name).trim() === smNorm(name).trim()){ d = o.smSections[i]; break; }
      if (!d){ d = { id:'custom:' + name, name:name }; o.smSections.push(d); ch++; }
      ln.secId = d.id; ch++;
    }
    if (d && ln.secName !== d.name){ ln.secName = d.name; ch++; }
    if (id.indexOf('cat:') === 0 && ln.secName !== id.slice(4)){ ln.secName = id.slice(4) || 'Прочее'; ch++; }
    if (id === 'other' && ln.secName !== 'Прочее'){ ln.secName = 'Прочее'; ch++; }
  }); });
  if (o.bySec){ o.bySec = false; ch++; }
  return ch;
}
function estSections(o){ return CRM.estimateSections(o.rooms || [], estDefs(o), S.cat.works || []); }
function estSection(o, id){ var L = estSections(o); for (var i = 0; i < L.length; i++) if (L[i].id === id) return L[i]; return null; }
function estItems(o, sec){
  var by = {}; (o.rooms || []).forEach(function(r){ (r.lines || []).forEach(function(ln){ by[ln.id] = { r:r, l:ln }; }); });
  return (sec ? sec.items : []).map(function(x){ return by[x.lineId]; }).filter(Boolean);
}
function estStats(o, sec){
  var out = { sum:0, labor:0, rooms:0, done:sec ? sec.done : 0, count:sec ? sec.count : 0 }, rooms = {};
  estItems(o, sec).forEach(function(x){ var q = qty(x.l, x.r); out.sum += q * lp(x.l, o); out.labor += lineLabor(x.l, q, o); rooms[x.r.id] = 1; });
  out.rooms = Object.keys(rooms).length; return out;
}
function estView(o){ var u = uiGet(), all = u.estViews || {}; return all[o.id] || {}; }
function estSetView(o, key, value){ var u = uiGet(), all = u.estViews || {}, v = all[o.id] || {}; v[key] = value; all[o.id] = v; u.estViews = all; localStorage.setItem('dproUI', JSON.stringify(u)); }
function estMode(o){ return estView(o).mode === 'sections' ? 'sections' : 'rooms'; }
function estTarget(o){ var v = estView(o); return estMode(o) === 'sections' && v.sec ? v.sec : '__auto'; }
function estRefresh(){ if (SM.o) smRe(); else save(); }
function estAssign(ln, id, o){
  if (!id || id === '__auto'){ delete ln.secId; delete ln.secName; return true; }
  if (id === 'other'){ ln.secId = 'other'; ln.secName = 'Прочее'; return true; }
  if (id.indexOf('cat:') === 0){ ln.secId = id; ln.secName = id.slice(4) || 'Прочее'; return true; }
  var d = estDef(o, id); if (!d) return false; ln.secId = d.id; ln.secName = d.name; return true;
}
function estNameExists(o, name, except){
  var q = smNorm(name).trim(), found = false;
  estSections(o).forEach(function(s){ if (s.id !== except && smNorm(s.name).trim() === q) found = true; });
  (S.cat.works || []).forEach(function(w){ if (smNorm(w.sec).trim() === q && except !== 'cat:' + w.sec) found = true; });
  return found;
}
function estCreate(o, name){
  name = String(name || '').trim().replace(/\s+/g, ' ');
  if (!name){ toast('Впишите название раздела'); return null; }
  if (estNameExists(o, name)){ toast('Такой раздел уже есть — выберите его в списке'); return null; }
  var d = { id:'sec-' + uid(), name:name }; o.smSections.push(d); return d;
}
function estSecSelect(o, opts){
  opts = opts || {}; var s = h('select', { class:opts.cls || '' });
  if (opts.placeholder) s.appendChild(h('option', { value:'', text:opts.placeholder }));
  if (opts.auto) s.appendChild(h('option', { value:'__auto', text:opts.compact ? 'Авто по справочнику' : 'Автоматически — у каждой работы свой раздел' }));
  estDefs(o).forEach(function(d){ s.appendChild(h('option', { value:d.id, text:d.name })); });
  var cats = []; (S.cat.works || []).forEach(function(w){ var n = String(w.sec || '').trim(); if (n && cats.indexOf(n) < 0) cats.push(n); });
  cats.forEach(function(n){ s.appendChild(h('option', { value:'cat:' + n, text:opts.compact ? n : 'Справочник · ' + n })); });
  if (opts.other || opts.value === 'other') s.appendChild(h('option', { value:'other', text:'Прочее' }));
  if (opts.addNew) s.appendChild(h('option', { value:'__new', text:'+ Новый раздел…' }));
  s.value = opts.value || (opts.placeholder ? '' : opts.auto ? '__auto' : ''); return s;
}
function estAddWork(o, r, w, target){
  var ln = lineFrom(w); if (!estAssign(ln, target || '__auto', o)) return null;
  r.lines.push(ln); S.set.wUse = S.set.wUse || {}; S.set.wUse[w.id] = (S.set.wUse[w.id] || 0) + 1; return ln;
}
function estNewSectionDlg(o, onDone, initial){
  var f = { name:initial || '' }, name = inp(f, 'name', 'text', null, { placeholder:'Например: Демонтаж или Малярные работы' });
  var add = btn('plus', 'Создать раздел', '', function(){ var d = estCreate(o, name.value); if (!d) return; save(); box.remove(); if (onDone) onDone(d); else { estSetView(o, 'sec', d.id); estRefresh(); toast('Раздел «' + d.name + '» создан'); } });
  var box = dlg('Новый раздел сметы', [field('Название', name), h('small', { class:'muted', text:'В раздел можно будет добавить работы из любых помещений.' }), h('div', { class:'row' }, [h('span', { class:'sp' }), add])]);
  name.addEventListener('keydown', function(e){ if (e.key === 'Enter'){ e.preventDefault(); add.click(); } }); setTimeout(function(){ name.focus(); }, 40);
}

/* Название раздела доступно PDF, автоназначению мастеров и старым инструментам. */
var estLineSecBase = lineSec;
lineSec = function(ln){
  if (String(ln.secName || '').trim()) return String(ln.secName).trim();
  if (String(ln.secId || '').indexOf('cat:') === 0) return ln.secId.slice(4) || 'Прочее';
  if (ln.secId === 'other') return 'Прочее';
  return estLineSecBase(ln);
};
var estSnapBase = snapO;
snapO = function(o){ var x = JSON.parse(estSnapBase(o)); x.smSections = o.smSections || []; return JSON.stringify(x); };
var estSmetaBase = OTF.smeta;
OTF.smeta = function(w, o, totBox, refreshTot){ var changed = estEnsure(o); if (changed) saveU(); return estSmetaBase.apply(this, arguments); };

/* Быстрый поиск в помещении добавляет работу сразу в выбранный раздел. */
var estWorkSearchBase = workSearch;
workSearch = function(onPick, r){
  var o = smO();
  if (!o || !r || (o.rooms || []).indexOf(r) < 0) return estWorkSearchBase(onPick, r);
  return estWorkSearchBase(function(w, custom){
    if (!w) return estCustomWorkDlg(o, r, custom || '');
    if (!estAddWork(o, r, w, estTarget(o))) return;
    save(); estRefresh(); toast('Добавлено: ' + w.name + ' → ' + r.name);
    setTimeout(function(){ var room = document.getElementById('room-' + r.id), input = room && $('.wsrch', room); if (input) input.focus(); }, 50);
  }, r);
};
var estPackApplyBase = packApply;
packApply = function(r, k){
  var before = {}; (r.lines || []).forEach(function(ln){ before[ln.id] = 1; });
  var n = estPackApplyBase(r, k), o = smO(), target = o && estTarget(o);
  if (o && target !== '__auto') (r.lines || []).forEach(function(ln){ if (!before[ln.id]) estAssign(ln, target, o); });
  return n;
};
var estPackPickerBase = packPicker;
packPicker = function(r, after, o){ if (smO() && o === smO()) return estPackPickerBase(r, function(){ save(); estRefresh(); }, o); return estPackPickerBase(r, after, o); };
var estAddPackBase = addPack;
addPack = function(r, k){ var out = estAddPackBase(r, k); if (smO()) setTimeout(estRefresh, 0); return out; };
var estAddSvcBase = addSvc;
addSvc = function(r, ty, after){
  var o = smO(); if (!o || (o.rooms || []).indexOf(r) < 0) return estAddSvcBase(r, ty, after);
  var before = {}; (r.lines || []).forEach(function(ln){ before[ln.id] = 1; });
  return estAddSvcBase(r, ty, function(){ var target = estTarget(o); (r.lines || []).forEach(function(ln){ if (!before[ln.id] && target !== '__auto') estAssign(ln, target, o); }); save(); estRefresh(); });
};

/* Массовое назначение раздела работает и с переносом, и с копированием между комнатами. */
var estBulkBase = smBulk;
smBulk = function(){
  estBulkBase.apply(this, arguments); var bar = $('#smbulk'), o = smO(); if (!bar || !o) return;
  var ids = Object.keys(SMSEL).filter(function(id){ return smFindLine(id); }); if (!ids.length) return;
  var sec = estSecSelect(o, { placeholder:'Назначить раздел…', auto:true, addNew:true, other:true, cls:'est-bulk-sec' });
  sec.onchange = function(){
    var target = sec.value; sec.value = ''; if (!target) return;
    if (target === '__new') return estNewSectionDlg(o, function(d){ ids.forEach(function(id){ var f = smFindLine(id); if (f) estAssign(f.l, d.id, o); }); save(); estRefresh(); toast('Раздел назначен: ' + d.name); });
    ids.forEach(function(id){ var f = smFindLine(id); if (f) estAssign(f.l, target, o); }); save(); estRefresh(); toast('Раздел назначен для строк: ' + ids.length);
  };
  var move = $('select', bar); bar.insertBefore(sec, move || null);
};

/* Справочник: сначала видно назначение, затем выбранные работы одним действием попадают в смету. */
var estCatPickerBase = catPicker;
catPicker = function(r, after, onAdd){
  var o = smO(); if (onAdd || !o || (o.rooms || []).indexOf(r) < 0) return estCatPickerBase(r, after, onAdd);
  return estWorkPicker(o, r);
};
function estWorkPicker(o, r){
  var secs = []; (S.cat.works || []).forEach(function(w){ if (w.sec && secs.indexOf(w.sec) < 0) secs.push(w.sec); });
  var cur = { sec:secs[0] || '', q:'' }, picked = {}, order = [], roomId = r.id, target = estTarget(o);
  var room = h('select', { 'aria-label':'Помещение назначения' }, (o.rooms || []).map(function(x, i){ return h('option', { value:x.id, text:(i + 1) + '. ' + x.name }); })); room.value = roomId;
  var section = estSecSelect(o, { auto:true, addNew:true, other:true, value:target, cls:'est-pick-section' });
  var newName = h('input', { type:'text', placeholder:'Название нового раздела', class:'est-pick-new' }); newName.style.display = target === '__new' ? '' : 'none';
  var qi = h('input', { type:'search', placeholder:'Название, код или раздел: например, «плитка пол 60»…', 'aria-label':'Поиск по справочнику работ' });
  var tabs = h('div', { class:'cps est-pick-tabs' }), listBox = h('div', { class:'cpl est-pick-list' }), tray = h('div', { class:'est-pick-tray' });
  var cnt = h('b', { text:'0' }), dest = h('span', { class:'est-pick-dest' });
  function targetRoom(){ return byId(o.rooms, room.value) || r; }
  function targetText(){
    var t = section.value === '__auto' ? 'авто по справочнику' : section.value === '__new' ? 'новый раздел' : estName({ secId:section.value }, o);
    return targetRoom().name + ' → ' + t;
  }
  function updDest(){ dest.textContent = targetText(); newName.style.display = section.value === '__new' ? '' : 'none'; }
  function drawTabs(){
    tabs.innerHTML = ''; secs.forEach(function(sc){ var n = (S.cat.works || []).filter(function(w){ return w.sec === sc && picked[w.id]; }).length;
      tabs.appendChild(h('button', { class:sc === cur.sec && !cur.q ? 'on' : '', onclick:function(){ cur.sec = sc; cur.q = ''; qi.value = ''; drawTabs(); drawList(); } }, [sc, n ? h('span', { class:'badge g', text:n }) : null])); });
  }
  function drawList(){
    listBox.innerHTML = ''; var L = cur.q ? smFind(cur.q) : (S.cat.works || []).filter(function(w){ return w.sec === cur.sec; }), rr = targetRoom();
    if (!L.length) listBox.appendChild(empty('Ничего не найдено. Можно добавить свою работу с текущим названием.'));
    L.forEach(function(w){
      var has = (rr.lines || []).filter(function(ln){ return ln.wid === w.id; }).length, c = h('input', { type:'checkbox', 'aria-label':'Выбрать ' + w.name }); c.checked = !!picked[w.id];
      c.onchange = function(){ if (c.checked && !picked[w.id]){ picked[w.id] = 1; order.push(w.id); } else if (!c.checked){ delete picked[w.id]; order = order.filter(function(id){ return id !== w.id; }); } upd(); drawTabs(); drawTray(); };
      listBox.appendChild(h('label', { class:'cpi est-pick-item' + (has ? ' has' : '') }, [c,
        h('span', { class:'cpn' }, [h('b', { text:w.name }), h('small', { text:[cur.q ? w.sec : '', w.code || '', w.geo ? 'объём из размеров помещения' : 'количество вручную'].filter(Boolean).join(' · ') }), has ? h('small', { class:'est-repeat', text:'Уже в этом помещении: ' + has + '. Можно добавить ещё одну строку.' }) : null]),
        h('span', { class:'cpp' }, [h('b', { text:w.est ? 'по смете' : rub(w.price) }), h('small', { text:'за ' + w.unit })])]));
    });
  }
  function drawTray(){
    tray.innerHTML = '';
    if (!order.length){ tray.appendChild(h('span', { class:'muted', text:'Выбранные работы появятся здесь — их можно проверить до добавления.' })); return; }
    order.forEach(function(id){ var w = workCat(id); if (!w) return; tray.appendChild(h('span', { class:'est-picked' }, [w.name, h('button', { type:'button', title:'Убрать из выбранных', text:'×', onclick:function(){ delete picked[id]; order = order.filter(function(x){ return x !== id; }); upd(); drawTabs(); drawList(); drawTray(); } })])); });
  }
  function upd(){ var n = order.length; cnt.textContent = n; addB.disabled = !n; addB.lastChild.textContent = n ? 'Добавить: ' + n : 'Добавить выбранные'; updDest(); }
  room.onchange = function(){ roomId = room.value; drawList(); updDest(); };
  section.onchange = updDest; qi.oninput = function(){ cur.q = qi.value.trim(); drawTabs(); drawList(); };
  var own = btn('plus', 'Своя работа', 'lt xs', function(){ var rr = targetRoom(), q = qi.value.trim(), t = section.value; box.remove(); estCustomWorkDlg(o, rr, q, t); });
  var addB = btn('plus', 'Добавить выбранные', '', function(){
    var rr = targetRoom(), t = section.value;
    if (t === '__new'){ var d = estCreate(o, newName.value); if (!d) return; t = d.id; }
    var added = []; order.forEach(function(id){ var w = workCat(id), ln = w && estAddWork(o, rr, w, t); if (ln) added.push(ln); });
    if (!added.length) return toast('Выберите хотя бы одну работу');
    box.remove(); save(); estRefresh(); toast('Добавлено работ: ' + added.length + ' · ' + rr.name + (t === '__auto' ? ' · разделы по справочнику' : ' · ' + estName(added[0], o)));
  });
  var box = dlg('Добавить работы в смету', [
    h('div', { class:'est-pick-target' }, [field('Помещение', room), field('Раздел', section), newName]),
    h('div', { class:'est-pick-search' }, [qi, own]),
    h('div', { class:'cpw est-pick-workspace' }, [tabs, listBox]),
    h('div', { class:'est-pick-selected' }, [h('small', { text:'Выбрано для добавления' }), tray]),
    h('div', { class:'row est-pick-footer' }, [h('span', { class:'muted', text:'Выбрано: ' }), cnt, h('span', { class:'sp' }), dest, addB])
  ], true); box.classList.add('estpicker');
  drawTabs(); drawList(); drawTray(); upd(); setTimeout(function(){ qi.focus(); }, 50);
}

/* Своя работа — одна форма вместо последовательных prompt(). */
function estCustomWorkDlg(o, r, initial, initialSec){
  var f = { name:initial || '', unit:'шт', qty:1, price:'', mprice:'', note:'' }, roomId = r.id, target = initialSec || estTarget(o);
  var name = inp(f, 'name', 'text', null, { placeholder:'Название работы' });
  var room = h('select', {}, (o.rooms || []).map(function(x, i){ return h('option', { value:x.id, text:(i + 1) + '. ' + x.name }); })); room.value = roomId;
  var section = estSecSelect(o, { auto:true, addNew:true, other:true, value:target });
  var newName = h('input', { type:'text', placeholder:'Название нового раздела', class:'est-pick-new' }); newName.style.display = target === '__new' ? '' : 'none';
  section.onchange = function(){ newName.style.display = section.value === '__new' ? '' : 'none'; }; room.onchange = function(){ roomId = room.value; };
  var note = h('textarea', { rows:'2', placeholder:'Например, особые условия или пояснение для клиента' }); note.oninput = function(){ f.note = note.value; };
  var add = btn('plus', 'Добавить в смету', '', function(){
    var rr = byId(o.rooms, roomId), t = section.value, nm = String(f.name || '').trim(); if (!nm) return toast('Впишите название работы'); if (!rr) return toast('Выберите помещение');
    if (t === '__new'){ var d = estCreate(o, newName.value); if (!d) return; t = d.id; }
    var ln = { id:uid(), wid:'', name:nm, unit:f.unit || 'шт', price:+f.price || 0, mprice:+f.mprice || Math.round((+f.price || 0) * (+S.set.mpPct || 0) / 100), geo:'', qty:+f.qty || 0, manual:true, who:'', done:false, note:String(f.note || '').trim() };
    estAssign(ln, t, o); rr.lines.push(ln); box.remove(); save(); estRefresh(); toast('Своя работа добавлена: ' + rr.name + ' → ' + estName(ln, o));
  });
  var box = dlg('Своя работа', [field('Название', name),
    h('div', { class:'grid2' }, [field('Помещение', room), field('Раздел', section)]), newName,
    h('div', { class:'grid2' }, [field('Единица', inp(f, 'unit')), field('Количество', inp(f, 'qty', 'number', null, { step:'0.01', min:'0' }))]),
    h('div', { class:'grid2' }, [field('Цена клиенту за ед., ₽', inp(f, 'price', 'number', null, { min:'0' })), field('Ставка мастера за ед., ₽', inp(f, 'mprice', 'number', null, { min:'0' }))]),
    field('Комментарий', note), h('div', { class:'row' }, [h('span', { class:'sp' }), add])], true);
  name.addEventListener('keydown', function(e){ if (e.key === 'Enter'){ e.preventDefault(); add.click(); } }); setTimeout(function(){ name.focus(); name.select(); }, 40);
}

/* Создание, переименование и безопасное удаление разделов. */
function estRename(o, id, value){
  var sec = estSection(o, id), name = String(value || '').trim().replace(/\s+/g, ' '); if (!sec) return null;
  if (!name){ toast('Название раздела не может быть пустым'); return null; }
  if (smNorm(name).trim() === smNorm(sec.name).trim()) return id;
  if (estNameExists(o, name, id)){ toast('Раздел с таким названием уже есть'); return null; }
  var d = estDef(o, id);
  if (d){ d.name = name; estItems(o, sec).forEach(function(x){ x.l.secName = name; }); return id; }
  d = { id:'sec-' + uid(), name:name }; o.smSections.push(d); estItems(o, sec).forEach(function(x){ estAssign(x.l, d.id, o); }); return d.id;
}
function estDeleteSectionDlg(o, id, onDone){
  var sec = estSection(o, id); if (!sec) return;
  var target = estSecSelect(o, { auto:true, other:true, value:'__auto' }); $$('option', target).forEach(function(op){ if (op.value === id) op.remove(); });
  var box = dlg(sec.custom ? 'Удалить раздел' : 'Перенести работы раздела', [
    h('div', { class:'hint y', text:sec.count ? 'В разделе «' + sec.name + '» ' + sec.count + ' ' + plural(sec.count, 'строка', 'строки', 'строк') + '. Выберите, куда их перенести.' : 'Пустой раздел «' + sec.name + '» можно удалить без переноса.' }),
    sec.count ? field('Куда перенести работы', target) : null,
    h('div', { class:'row' }, [h('span', { class:'sp' }), btn('', 'Отмена', 'lt', function(){ box.remove(); }), btn('check', sec.count ? 'Перенести и удалить' : 'Удалить', 'red', function(){
      if (!confirm((sec.custom ? 'Удалить раздел «' + sec.name + '»?' : 'Убрать раздел «' + sec.name + '» из сметы?') + (sec.count ? ' Работы будут сохранены.' : ''))) return;
      estItems(o, sec).forEach(function(x){ estAssign(x.l, target.value, o); });
      var d = estDef(o, id); if (d) o.smSections.splice(o.smSections.indexOf(d), 1);
      box.remove(); save(); if (estView(o).sec === id) estSetView(o, 'sec', target.value === '__auto' ? '' : target.value); estRefresh(); if (onDone) onDone(); toast('Раздел удалён, работы сохранены');
    })])]);
}
function estSectionsDlg(o){
  var list = h('div', { class:'est-manage-list' }), name = h('input', { type:'text', placeholder:'Название нового раздела' });
  function added(d){ if (!d) return; save(); estSetView(o, 'sec', d.id); estRefresh(); draw(); toast('Раздел «' + d.name + '» создан'); }
  var create = btn('plus', 'Создать', '', function(){ var d = estCreate(o, name.value); if (d){ name.value = ''; added(d); } });
  name.addEventListener('keydown', function(e){ if (e.key === 'Enter'){ e.preventDefault(); create.click(); } });
  var templates = h('div', { class:'est-sec-templates' });
  function drawTemplates(){
    templates.innerHTML = ''; ['Демонтаж', 'Черновые работы', 'Малярные работы', 'Сдача объекта'].forEach(function(n){ if (estNameExists(o, n)) return; templates.appendChild(h('button', { class:'chip sm', text:'+ ' + n, onclick:function(){ added(estCreate(o, n)); } })); });
  }
  function draw(){
    list.innerHTML = ''; var L = estSections(o);
    if (!L.length) list.appendChild(empty('Создайте первый раздел или добавьте работы из справочника.'));
    L.forEach(function(sec){
      var input = h('input', { type:'text', value:sec.name, 'aria-label':'Название раздела' }), stats = estStats(o, sec);
      var saveName = btn('check', sec.custom ? 'Сохранить' : 'Переименовать', 'lt xs', function(){ var nid = estRename(o, sec.id, input.value); if (!nid) return; if (estView(o).sec === sec.id) estSetView(o, 'sec', nid); save(); estRefresh(); draw(); toast('Название раздела сохранено'); });
      list.appendChild(h('div', { class:'est-manage-row' }, [
        h('div', { class:'est-manage-name' }, [h('small', { text:sec.custom ? 'Свой раздел' : 'Из справочника' }), input]),
        h('div', { class:'est-manage-meta' }, [h('b', { text:rub(stats.sum) }), h('small', { text:sec.count + ' работ · ' + stats.rooms + ' пом.' })]),
        h('div', { class:'est-manage-actions' }, [saveName, btn('', sec.custom ? 'Удалить' : 'Перенести', 'lt xs', function(){ estDeleteSectionDlg(o, sec.id, draw); })])]));
    });
    drawTemplates(); box._snap = dlgSnap(box);
  }
  var box = dlg('Разделы сметы', [h('div', { class:'hint', text:'Свои разделы объединяют работы из разных помещений. Переименование раздела справочника превращает его в свой; строки и расчёты сохраняются.' }),
    h('div', { class:'est-sec-create' }, [name, create]), templates, list], true); box.classList.add('estmanager'); draw();
}

/* Строки: раздел виден и меняется прямо в смете; на телефоне доступно массовое выделение. */
function estEnhanceLines(w, o){
  var sectionsMode = estMode(o) === 'sections';
  $$('.ln[data-lid]', w).forEach(function(row){
    var f = smFindLine(row.getAttribute('data-lid')); if (!f) return;
    var ln = f.l, nm = $('.ln-nm', row); if (!nm) return;
    row.setAttribute('data-est-sec', estId(ln, o));
    var current = ln.secId ? estId(ln, o) : '__auto';
    var sec = estSecSelect(o, { auto:true, addNew:true, other:current === 'other', value:current, compact:true, cls:'est-line-sec' });
    if (sec.value !== current){ sec.appendChild(h('option', { value:current, text:estName(ln, o) })); sec.value = current; }
    sec.setAttribute('aria-label', 'Раздел работы ' + (ln.name || ''));
    sec.onchange = function(){
      var target = sec.value; sec.value = current;
      if (target === '__new') return estNewSectionDlg(o, function(d){ estAssign(ln, d.id, o); save(); estRefresh(); toast('Работа перенесена в «' + d.name + '»'); });
      estAssign(ln, target, o); save(); estRefresh(); toast('Раздел строки: ' + estName(ln, o));
    };
    nm.appendChild(h('div', { class:'est-line-meta' }, [sectionsMode ? h('span', { class:'est-room-tag', text:f.r.name }) : null, sec]));
    if (!$('.lsel', row)){
      var cb = h('input', { type:'checkbox', class:'lsel est-lsel', title:'Выбрать строку для массовых действий', checked:!!SMSEL[ln.id] });
      var top = $('.ln-top', row); if (top) top.insertBefore(cb, top.firstChild);
    }
  });
}
function estPatchRoomButtons(w, o){
  (o.rooms || []).forEach(function(r){ var room = document.getElementById('room-' + r.id); if (!room) return;
    $$('.addz button', room).forEach(function(b){ if (b.textContent.trim() !== 'Своя работа') return; b.classList.add('est-own'); b.onclick = function(e){ e.preventDefault(); estCustomWorkDlg(o, r, '', estTarget(o)); }; });
  });
  $$('.smbar button', w).forEach(function(b){ var t = b.textContent.trim(); if (t === 'По разделам' || t === 'Без разделов') b.style.display = 'none'; });
}

/* Версии и Ctrl+Z хранят определения разделов вместе со строками. */
function estVersionSnap(o, name){ return { name:name, at:new Date().toISOString(), total:Math.round(objCalc(o).total), rooms:clone(o.rooms), smSections:clone(o.smSections || []) }; }
function estSaveVersionDlg(o){
  var input = h('input', { type:'text', value:'Вариант ' + ((o.vers || []).length + 1) });
  var box = dlg('Сохранить версию сметы', [field('Название версии', input), h('small', { class:'muted', text:'Сохранятся работы, помещения и все пользовательские разделы.' }), h('div', { class:'row' }, [h('span', { class:'sp' }), btn('copy', 'Сохранить', '', function(){
    var name = input.value.trim(); if (!name) return toast('Впишите название версии'); o.vers = o.vers || []; o.vers.push(estVersionSnap(o, name)); o.vers = o.vers.slice(-15); box.remove(); save(); estRefresh(); toast('Версия сметы сохранена');
  })])]); setTimeout(function(){ input.focus(); input.select(); }, 40);
}
function estRestoreVersion(o, v){
  if (!confirm('Вернуть смету к версии «' + v.name + '»? Текущее состояние сохраню отдельной версией.')) return;
  o.vers = o.vers || []; o.vers.push(estVersionSnap(o, 'Перед возвратом')); o.rooms = clone(v.rooms); o.smSections = clone(v.smSections || []); estEnsure(o); save(); estRefresh(); toast('Версия восстановлена вместе с разделами');
}
function estPatchVersions(w, o){
  $$('.sm-side .card', w).forEach(function(c){ var hd = $('h3', c); if (!hd || hd.textContent.trim() !== 'Версии сметы') return;
    $$('button', c).forEach(function(b){ if (b.textContent.trim() === 'Сохранить версию') b.onclick = function(){ estSaveVersionDlg(o); }; });
    var reversed = (o.vers || []).slice().reverse(); $$('.tm', c).forEach(function(tm, i){ var v = reversed[i]; if (!v) return; $$('button', tm).forEach(function(b){ if (b.textContent.trim() === 'Вернуть') b.onclick = function(){ estRestoreVersion(o, v); }; }); });
  });
}

/* Переключатель режимов, вкладки разделов и общий фильтр со строками и мастерами. */
function estBuildUI(w, o){
  var mode = estMode(o), L = estSections(o), view = estView(o), selected = view.sec;
  if (mode === 'sections' && (!selected || !estSection(o, selected))){ selected = L.length ? L[0].id : ''; estSetView(o, 'sec', selected); }
  var layout = $('.sm-lay', w), searchBox = $('.smfind', w); if (!layout) return;
  var bar = h('div', { class:'estbar' }), tabs = h('div', { class:'estsections' }), summary = h('div', { class:'estsummary' });
  var seg = h('div', { class:'seg estmode' }, [
    h('button', { class:mode === 'rooms' ? 'on' : '', text:'По помещениям', onclick:function(){ estSetView(o, 'mode', 'rooms'); estRefresh(); } }),
    h('button', { class:mode === 'sections' ? 'on' : '', text:'По разделам', onclick:function(){ estSetView(o, 'mode', 'sections'); estRefresh(); } })]);
  var add = btn('plus', 'Добавить работы', 'lt xs', function(){ if (!o.rooms.length) return toast('Сначала добавьте помещение'); estWorkPicker(o, o.rooms[0]); });
  bar.appendChild(seg); bar.appendChild(h('span', { class:'sp' })); bar.appendChild(btn('layers', 'Управление разделами', 'lt xs', function(){ estSectionsDlg(o); })); bar.appendChild(add);
  if (searchBox) searchBox.parentNode.insertBefore(bar, searchBox); else layout.parentNode.insertBefore(bar, layout);
  layout.parentNode.insertBefore(tabs, layout); layout.parentNode.insertBefore(summary, layout); layout.classList.add('est-ready');
  var nav = $('.smnav', w); if (nav) nav.classList.toggle('est-nav-sections', mode === 'sections');
  if (mode !== 'sections'){ tabs.style.display = 'none'; summary.style.display = 'none'; }
  else {
    L.forEach(function(sec){ var st = estStats(o, sec); tabs.appendChild(h('button', { class:sec.id === selected ? 'on' : '', 'data-est-tab':sec.id, onclick:function(){ estSetView(o, 'sec', sec.id); estRefresh(); } }, [h('span', { text:sec.name }), h('small', { text:sec.count + ' · ' + rub(st.sum) })])); });
    tabs.appendChild(h('button', { class:'est-add-sec', title:'Новый раздел', text:'+ Раздел', onclick:function(){ estNewSectionDlg(o, function(d){ estSetView(o, 'mode', 'sections'); estSetView(o, 'sec', d.id); estRefresh(); }); } }));
    var sec = estSection(o, selected);
    if (!sec){ summary.appendChild(empty('Создайте раздел и добавьте в него работы из любых помещений.')); summary.appendChild(btn('plus', 'Новый раздел', 'lt xs', function(){ estNewSectionDlg(o); })); }
    else {
      var st = estStats(o, sec), pct = st.count ? Math.round(st.done / st.count * 100) : 0;
      summary.appendChild(h('div', { class:'estsum-name' }, [h('small', { text:sec.custom ? 'Свой раздел · все помещения' : 'Раздел справочника · все помещения' }), h('b', { text:sec.name })]));
      summary.appendChild(h('div', { class:'estsum-stat' }, [h('small', { text:'Строки' }), h('b', { text:st.count + ' · ' + pct + '% готово' })]));
      summary.appendChild(h('div', { class:'estsum-stat' }, [h('small', { text:'Помещения' }), h('b', { text:String(st.rooms) })]));
      if (S.set.showPay && st.labor) summary.appendChild(h('div', { class:'estsum-stat' }, [h('small', { text:'Зарплата' }), h('b', { text:rub(st.labor) })]));
      summary.appendChild(h('div', { class:'estsum-money' }, [h('small', { text:'Сумма раздела' }), h('b', { text:rub(st.sum) })]));
      summary.appendChild(btn('plus', 'Добавить в раздел', 'lt xs', function(){ estWorkPicker(o, o.rooms[0]); }));
    }
  }
  var search = searchBox && $('input[type="search"]', searchBox), filter = searchBox && $('select', searchBox), count = searchBox && $('.smfind-count', searchBox), clear = searchBox && $('.btn', searchBox), noResults = $('.sm-no-results', w);
  function apply(){
    var query = search ? search.value.trim() : '', kind = filter ? filter.value : 'all', audit = CRM.estimateAudit(o.rooms), wanted = {}, activeSearch = !!query || kind !== 'all', activeSec = estMode(o) === 'sections' ? estView(o).sec : '', shown = 0;
    if (kind !== 'all') (audit[kind] || []).forEach(function(id){ wanted[id] = true; });
    (o.rooms || []).forEach(function(r){
      var roomEl = document.getElementById('room-' + r.id), roomHit = query && CRM.hayMatch(r.name || '', query), roomShown = 0;
      (r.lines || []).forEach(function(ln){
        var row = roomEl && roomEl.querySelector('.ln[data-lid="' + ln.id + '"]'), hay = [r.name, ln.name, ln.note, ln.unit, lineSec(ln), crewName(ln.who)].join(' ');
        var visible = (!activeSec || estId(ln, o) === activeSec) && (!query || roomHit || CRM.hayMatch(hay, query)) && (kind === 'all' || wanted[ln.id]);
        if (row) row.style.display = visible ? '' : 'none'; if (visible) roomShown++;
      });
      if (roomEl){
        roomEl.style.display = !activeSearch && !activeSec || roomShown ? '' : 'none';
        $$('.mrow', roomEl).forEach(function(x){ x.style.display = activeSearch || activeSec ? 'none' : ''; });
        if (activeSearch && roomShown){
          if (!roomEl.hasAttribute('data-sm-fold')) roomEl.setAttribute('data-sm-fold', roomEl.classList.contains('rfold') ? '1' : '0');
          roomEl.classList.remove('rfold'); var body = $('.rbody', roomEl); if (body) body.style.display = '';
        } else if (!activeSearch && roomEl.hasAttribute('data-sm-fold')){
          var folded = roomEl.getAttribute('data-sm-fold') === '1'; roomEl.classList.toggle('rfold', folded); var rb = $('.rbody', roomEl); if (rb) rb.style.display = folded ? 'none' : ''; roomEl.removeAttribute('data-sm-fold');
        }
      }
      shown += roomShown;
    });
    if (count) count.textContent = activeSearch || activeSec ? 'Показано: ' + shown + ' из ' + audit.lines : audit.lines + ' работ';
    if (noResults){ var emptySec = activeSec && !activeSearch && !shown; noResults.textContent = emptySec ? 'В этом разделе пока нет работ. Нажмите «Добавить в раздел» или назначьте раздел существующим строкам.' : 'Ничего не найдено. Измените запрос, раздел или сбросьте фильтр.'; noResults.style.display = (activeSearch || activeSec) && !shown ? '' : 'none'; }
    if (searchBox) searchBox.classList.toggle('active', activeSearch || !!activeSec);
  }
  if (search){ var oldInput = search.oninput; search.oninput = function(){ if (oldInput) oldInput.apply(this, arguments); apply(); }; }
  if (filter){ var oldMode = filter.onchange; filter.onchange = function(){ if (oldMode) oldMode.apply(this, arguments); apply(); }; }
  if (clear){ var oldClear = clear.onclick; clear.onclick = function(){ if (oldClear) oldClear.apply(this, arguments); apply(); }; }
  apply(); w._estApply = apply;
  var dock = $('.smquick'); if (dock && !$('.est-quick-add', dock)){
    var b = btn('plus', 'Работа', 'est-quick-add', function(){ if (o.rooms.length) estWorkPicker(o, o.rooms[0]); }); var pdf = $$('button', dock).filter(function(x){ return x.textContent.trim() === 'PDF'; })[0]; dock.insertBefore(b, pdf || null); dock.classList.add('est-quick');
  }
}
var estObjViewBase = V.obj;
V.obj = function(w, a){
  estObjViewBase.apply(this, arguments); var o = byId(S.objs, String(a || '').split('|')[0]), tab = String(a || '').split('|')[1] || 'smeta'; if (!o || tab !== 'smeta') return;
  estEnhanceLines(w, o); estPatchRoomButtons(w, o); estPatchVersions(w, o); estBuildUI(w, o);
};

/* PDF использует те же пользовательские названия через lineSec(). */
var estPdfDialogBase = pdfDialog;
pdfDialog = function(o){ var out = estPdfDialogBase(o), ds = $$('.dlg'), box = ds[ds.length - 1]; if (box){ var op = $('option[value="secs"]', box); if (op) op.textContent = 'По разделам (все помещения вместе)'; } return out; };

/* Excel: помещения сохранены, добавлен лист по разделам; задания мастерам содержат раздел. */
xlsClient = function(o){
  estEnsure(o); var C = objCalc(o), c = client(o.cid), R = [[S.co.full + ' · ' + S.co.phone], ['Смета №' + o.num + ' — ' + (o.addr || o.name)], ['Заказчик: ' + c.name, '', '', 'Дата: ' + fdate(today())], [], ['№', 'Наименование', 'Ед', 'Кол-во', 'Цена', 'Сумма']], n = 0;
  C.rooms.forEach(function(x){ R.push([x.r.name + ' (' + num(geo(x.r).floor) + ' м²)', '', '', '', '', Math.round(x.sum)]); x.r.lines.forEach(function(l){ var q = r2(qty(l, x.r)); R.push([++n, l.name, l.unit, q, Math.round(lp(l, o)), Math.round(q * lp(l, o))]); }); });
  R.push([]); R.push(['', 'Работы', '', '', '', Math.round(C.works)]); if (C.mats) R.push(['', 'Материалы', '', '', '', Math.round(C.mats)]); if (C.disc) R.push(['', discText(o), '', '', '', -Math.round(C.disc)]); R.push(['', 'ИТОГО', '', '', '', Math.round(C.total)]);
  var SR = [['Смета №' + o.num + ' — по разделам'], [], ['Раздел', 'Помещение', 'Наименование', 'Ед', 'Кол-во', 'Цена', 'Сумма']];
  estSections(o).forEach(function(sec){ if (!sec.count) return; var st = estStats(o, sec); SR.push([sec.name, '', '', '', '', '', Math.round(st.sum)]); estItems(o, sec).forEach(function(x){ var q = r2(qty(x.l, x.r)); SR.push([sec.name, x.r.name, x.l.name, x.l.unit, q, Math.round(lp(x.l, o)), Math.round(q * lp(x.l, o))]); }); });
  var St = [['Этап', '%', 'Сумма']].concat(o.stages.map(function(s){ return [s.name, s.pct, Math.round(C.total * s.pct / 100)]; }));
  saveBook(fn(o, 'klient'), [{ name:'Смета', rows:R, cols:[6, 52, 7, 10, 10, 14] }, { name:'По разделам', rows:SR, cols:[24, 22, 46, 7, 10, 10, 14] }, { name:'Оплата по этапам', rows:St, cols:[50, 8, 14] }]); logA('№' + o.num + ': смета Excel с разделами');
};
xlsMasters = function(o){
  estEnsure(o); var sheets = [], by = {}; o.rooms.forEach(function(r){ r.lines.forEach(function(l){ if (l.ty) return; (by[l.who || ''] = by[l.who || ''] || []).push([r, l]); }); });
  var all = [['Задание по объекту №' + o.num + ' — ' + (o.addr || o.name)], ['Прораб: ' + (crewName(o.prorab) || '—')], [], ['Раздел', 'Помещение', 'Работа', 'Ед', 'Кол-во', 'Ставка', 'Сумма', 'Мастер', 'Готово']], tot = 0;
  estSections(o).forEach(function(sec){ var items = estItems(o, sec).filter(function(x){ return !x.l.ty; }); if (!items.length) return; all.push([sec.name]); items.forEach(function(x){ var q = r2(qty(x.l, x.r)), s = Math.round(lineLabor(x.l, q, o)); tot += s; all.push([sec.name, x.r.name, x.l.name, x.l.unit, q, q ? Math.round(s / q) : 0, s, crewName(x.l.who), x.l.done ? 'да' : '']); }); });
  all.push([]); all.push(['', '', 'ИТОГО к оплате мастерам', '', '', '', tot]); sheets.push({ name:'Все работы', rows:all, cols:[24, 22, 46, 6, 9, 9, 11, 18, 8] });
  Object.keys(by).forEach(function(k){ if (!k) return; var rows = [['Мастер: ' + crewName(k) + ' · объект №' + o.num], [], ['Раздел', 'Помещение', 'Работа', 'Ед', 'Кол-во', 'Ставка', 'Сумма']], t = 0; by[k].forEach(function(x){ var q = r2(qty(x[1], x[0])), s = Math.round(lineLabor(x[1], q, o)); t += s; rows.push([lineSec(x[1]), x[0].name, x[1].name, x[1].unit, q, q ? Math.round(s / q) : 0, s]); }); rows.push([]); rows.push(['', '', 'Итого', '', '', '', t]); sheets.push({ name:crewName(k), rows:rows, cols:[24, 20, 46, 6, 9, 9, 11] }); });
  saveBook(fn(o, 'mastera'), sheets); logA('№' + o.num + ': задание мастерам Excel с разделами');
};
/* ================= запуск ================= */
`.split('\n')
  };
  window.DPRO_PATCHES = (window.DPRO_PATCHES || []).concat([patch]);
})();
