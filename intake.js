/* Изолированные улучшения CRM: исправления применяются к загруженному app.js до запуска. */
(function(){
  'use strict';
  var patches = (window.DPRO_PATCHES || []).concat([
    {
      start:'function dealPanel(id)',
      end:'var w = h(\'div\',{class:\'wrap\'});',
      source:[
        'function dealPanel(id){',
        "var d=deal(id);if(!d)return;go('deal',{id:id});var c=client(d.cid)||{},ob=d.oid?obj(d.oid):null;",
        "var cp=(c.phone||d.phone)?'<a class=\"lk\" href=\"tel:'+esc(d.phone||c.phone)+'\">'+esc(c.phone||d.phone)+'</a>':'';",
        "var ci=(c.email||d.email)?'<a class=\"lk\" href=\"mailto:'+esc(d.email||c.email)+'\">'+esc(c.email||d.email)+'</a>':'';",
        "var w=h('div',{class:'wrap'});",
        "var cpath=h('div',{class:'dpath'});",
        "function pstep(n,t,v,enabled,click){var b=h('button',{class:'dstep'+(v===n?' cur':'')+(enabled?'':' off'),html:'<small>0'+n+'</small><span><b>'+esc(t)+'</b><small>'+esc(v)+'</small></span>'});if(enabled&&click)b.onclick=click;else b.disabled=true;return b;}",
        "var st=d.stage||'Новый',ci=CRM.stagesInfo(d);",
        "cpath.appendChild(pstep(1,'Обращение',ci.stageText(['Новый','Презентация','Замер']),ci.idx>=0,function(){dealForm(id);}));",
        "cpath.appendChild(pstep(2,'Клиент',c.name||'Не привязан',ci.hasClient,function(){if(d.cid)go('client',{id:d.cid});}));",
        "cpath.appendChild(pstep(3,'Объект',ob?((ob.num?'№'+ob.num+' · ':'')+(ob.addr||ob.name||'')):'Не создан',ci.hasObject,function(){if(ob)go('obj',{id:ob.id});}));",
        "cpath.appendChild(pstep(4,'Смета',ob?'Открыть смету':'Сначала объект',ci.hasEstimate,function(){if(ob)go('obj',{id:ob.id,tab:'Смета'});}));",
        "cpath.appendChild(pstep(5,'Договор',d.contract?'Заполнен':'Нет данных',ci.hasContract,function(){contractDialog(d);}));",
        "cpath.appendChild(pstep(6,'Оплата',d.pays&&d.pays.length?rub(d.pays.reduce(function(s,p){return s+(+p.sum||0);},0)):'Нет оплат',ci.hasPayment,function(){payDialog(d);}));",
        "cpath.appendChild(pstep(7,'Работы',ob?(ob.status||'Объект создан'):'Нет объекта',ci.hasWork,function(){if(ob)go('obj',{id:ob.id,tab:'Ход работ'});}));",
        "cpath.appendChild(pstep(8,'Закрытие',ci.closed?'Завершён':'Ещё не закрыт',false));",
        "w.appendChild(cpath);"
      ]
    },
    {
      start:'function dealForm(id)',
      end:'w.appendChild(h(\'div\',{class:\'card\'},[h(\'div\',{class:\'card-h\',text:d?\'Карточка сделки\':\'Новая сделка\'}),f]));',
      source:[
        'function dealForm(id){',
        "var d=id?deal(id):null,c=d?client(d.cid):null;",
        "var f=h('form',{class:'form'}),fd={};",
        "function fld(name,label,val,type){var inp=h('input',{name:name,type:type||'text',value:val||''});fd[name]=inp;return h('div',{class:'fld'},[h('label',{text:label}),inp]);}",
        "var clientBox=h('div',{class:'hint'},[h('b',{text:c?'Клиент: '+c.name:'Клиент будет найден по телефону или создан'}),h('div',{text:c?((c.phone||'')+(c.email?' · '+c.email:'')):'Сначала проверим дубли, затем сохраним контакты и сделку.'})]);",
        "f.appendChild(clientBox);",
        "var g=h('div',{class:'grid2'});",
        "g.appendChild(fld('name','Имя / компания',d?d.name:(c?c.name:'')));",
        "g.appendChild(fld('phone','Телефон',d?d.phone:(c?c.phone:''),'tel'));",
        "g.appendChild(fld('phone2','Доп. телефон',c?c.phone2:'','tel'));",
        "g.appendChild(fld('email','Почта',d?d.email:(c?c.email:''),'email'));",
        "f.appendChild(g);",
        "var g2=h('div',{class:'grid2'});",
        "g2.appendChild(fld('addr','Адрес объекта',d?d.addr:''));",
        "var resp=h('select',{name:'resp'});resp.appendChild(h('option',{value:'',text:'— ответственный —'}));",
        "users().forEach(function(u){resp.appendChild(h('option',{value:u.name,text:u.name,selected:d&&d.resp===u.name}));});fd.resp=resp;",
        "g2.appendChild(h('div',{class:'fld'},[h('label',{text:'Ответственный'}),resp]));f.appendChild(g2);",
        "f.appendChild(fld('note','Комментарий',d?d.note:''));",
        "var md=fld('measureDate','Дата замера',d?d.measureDate:'','date');f.appendChild(md);",
        "var notice=h('div',{class:'hint',text:'После сохранения клиент, сделка и первый контакт будут связаны. Дата замера автоматически станет следующим шагом.'});f.appendChild(notice);",
        "f.appendChild(h('button',{class:'btn pr',type:'submit',text:d?'Сохранить карточку':'Создать обращение'}));",
        "f.onsubmit=function(ev){ev.preventDefault();",
        "var data={};Object.keys(fd).forEach(function(k){data[k]=fd[k].value.trim();});data.id=id||'';data.cid=d?d.cid:'';",
        "var errors=CRM.leadCheck(data);Object.keys(fd).forEach(function(k){fd[k].classList.toggle('err',!!errors[k]);fd[k].title=errors[k]||'';});",
        "if(Object.keys(errors).length){notice.className='hint warn';notice.textContent=Object.keys(errors).map(function(k){return errors[k];}).join(' · ');return;}",
        "var existing=CRM.findClient(clients(),data);if(!data.cid&&existing)data.cid=existing.id;",
        "if(data.cid&&client(data.cid)){data.name=client(data.cid).name||data.name;data.phone=client(data.cid).phone||data.phone;}else{data.name=fd.name.value.trim();data.phone=fd.phone.value.trim();}",
        "var saved=saveDeal(data);if(!saved){notice.className='hint warn';notice.textContent='Не удалось сохранить обращение.';return;}",
        "closeModal();toast(existing?'Обращение связано с существующим клиентом':'Обращение, клиент и сделка сохранены');go('deal',{id:saved.id});",
        "};",
        "w.appendChild(h('div',{class:'card'},[h('div',{class:'card-h',text:d?'Карточка сделки':'Новая сделка'}),f]));"
      ]
    },
    {
      start:'function saveDeal(d)',
      end:'function payDialog(id)',
      source:[
        'function saveDeal(d){',
        "var data=Object.assign({},d),old=data.id?deal(data.id):null,c=data.cid?client(data.cid):null;",
        "var errors=CRM.leadCheck(data);if(Object.keys(errors).length)return null;",
        "if(!c)c=CRM.findClient(clients(),data);",
        "if(c){var changes=CRM.clientChanges(c,data);if(Object.keys(changes).length)saveClient(Object.assign({},c,changes));data.cid=c.id;}else{var cid=saveClient({name:data.name,phone:data.phone,phone2:data.phone2||'',email:data.email||'',note:data.note||'',inn:data.inn||'',addr:data.addr||''});data.cid=cid;c=client(cid);}",
        "if(c){data.name=c.name;data.phone=c.phone;data.email=c.email||data.email;}",
        "if(!data.addr)data.addr=c&&c.addr||'';",
        "var plan=CRM.intakePlan(data);if(!old){data.stage=data.stage||plan.stage;data.next=data.next||plan.next;}",
        "if(!data.id){var max=deals().reduce(function(m,x){return Math.max(m,+String(x.num||'').replace(/\\D/g,'')||0);},0);data.num=String(max+1);}",
        "var saved=old?update('deals',data):add('deals',data);if(!saved)return null;",
        "if(!old&&c)add('hist',{cid:c.id,ts:now(),text:'Создано обращение · сделка №'+saved.num+'. Следующий шаг: '+fmt(saved.next)});",
        "return saved;",
        '}',
        '',
        'function payDialog(id)'
      ]
    }
  ]);
  function apply(source){
    patches.forEach(function(p){
      var start=source.indexOf(p.start);
      if(start<0)throw new Error('Patch start not found: '+p.start);
      var end=source.indexOf(p.end,start);
      if(end<0)throw new Error('Patch end not found: '+p.end);
      source=source.slice(0,start)+p.source.join('\n')+'\n'+source.slice(end);
    });
    return source;
  }
  function fallback(err){
    console.error(err);
    document.body.innerHTML='<main style="max-width:720px;margin:15vh auto;padding:24px;font:16px system-ui"><h1>Не удалось запустить CRM</h1><p>Обновите страницу. Если ошибка повторится, отправьте разработчику текст ниже.</p><pre style="white-space:pre-wrap">'+String(err).replace(/[<>&]/g,'')+'</pre></main>';
  }
  fetch('app.js?v=f5o4p8r2', {credentials:'same-origin'})
    .then(function(r){if(!r.ok)throw new Error('app.js: HTTP '+r.status);return r.text();})
    .then(function(source){window.eval(apply(source));})
    .catch(fallback);
})();
