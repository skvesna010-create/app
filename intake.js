/* ДОМИЛИЯ · выбор источника заявок и защищённое исправление исходного слоя.
   app.html сохраняет исходный app.js как текст для прозрачной проверки. */
(function(){
  'use strict';
  var node=document.getElementById('app-source');
  if(!node) throw new Error('Не найден источник приложения');
  var settings={};
  try{settings=JSON.parse(localStorage.getItem('dproSRV')||'{}')||{};}catch(e){}
  if(settings.endpoint){
    if(!window.DPRO_SERVER || !window.DPRO_SERVER.start){
      node.textContent="window.renderLanding=function(){document.getElementById('root').innerHTML='<main class=\"auth-wrap\"><section class=\"card auth-card\"><h1>Модуль сервера не загружен</h1><p class=\"muted\">Обновите страницу. При повторении отключите серверный режим в настройках локальной сети.</p></section></main>';};window.renderLanding();";
      window.eval(node.textContent);
      return;
    }
    window.DPRO_SERVER.start(node, settings);
  }else{
    if(!node.src){
      window.eval(node.textContent);
      return;
    }
    fetch(node.src,{cache:'no-store'}).then(function(response){
      if(!response.ok)throw new Error('HTTP '+response.status+' при загрузке app.js');
      return response.text();
    }).then(function(source){
      (window.DPRO_PATCHES||[]).forEach(function(patch){
        if(source.indexOf(patch.find)===-1)throw new Error('Не найден участок исправления: '+patch.name);
        source=source.replace(patch.find,patch.source.join('\n'));
      });
      (window.DPRO_REPLACEMENTS||[]).forEach(function(rule){
        var parts=source.split(rule.find),count=parts.length-1;
        if(count!==rule.count)throw new Error('Не найден участок исправления: '+rule.name+' (найдено '+count+', ожидалось '+rule.count+')');
        source=parts.join(rule.replace);
      });
      window.eval(source);
    }).catch(function(error){
      console.error(error);
      document.getElementById('root').innerHTML='<main class="auth-wrap"><section class="card auth-card"><h1>Не удалось запустить приложение</h1><p class="muted">Обновите страницу. Если ошибка повторяется, проверьте целостность app.js и intake.js.</p></section></main>';
    });
  }
})();

/* ---------- Воронка заявок / сайт ---------- */
(function(){
  var KEY='dproSRV';
  var READ_PATH='/intake';
  var settings=load();
  function load(){try{return JSON.parse(localStorage.getItem(KEY)||'{}')||{};}catch(e){return {};}}
  function save(){localStorage.setItem(KEY,JSON.stringify(settings));}
  function esc(v){return String(v==null?'':v).replace(/[&<>"']/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];});}
  function notify(text){if(window.toast)toast(text);}
  function request(path,options){
    var base=(settings.endpoint||'').replace(/\/+$/,'');
    if(!base)return Promise.reject(new Error('Адрес сервера не настроен'));
    return fetch(base+path,Object.assign({headers:{'Content-Type':'application/json','X-Domilia-Intake':'v1'}},options||{})).then(function(r){
      return r.text().then(function(text){var data={};try{data=text?JSON.parse(text):{};}catch(e){data={raw:text};}
        if(!r.ok)throw new Error(data.error||('HTTP '+r.status));return data;});
    });
  }
  function normalize(raw){
    raw=raw||{};
    return {id:String(raw.id||raw.leadId||''),createdAt:raw.createdAt||raw.date||new Date().toISOString(),name:String(raw.name||'Без имени'),phone:String(raw.phone||''),service:String(raw.service||''),comment:String(raw.comment||''),source:String(raw.source||'Сайт'),page:String(raw.page||''),status:String(raw.status||'new'),externalId:String(raw.externalId||raw.id||raw.leadId||'') };
  }
  function install(){
    if(window.DPRO_INTAKE)return;
    var api={settings:settings,normalize:normalize,request:request};
    window.DPRO_INTAKE=api;
    if(settings.endpoint&&window.DPRO_SERVER){api.request=function(path,options){return window.DPRO_SERVER.request(path,options);};}
    if(settings.endpoint&&window.DPRO_SERVER){
      var boot=document.getElementById('app-source');
      if(boot&&boot.src){fetch(boot.src,{cache:'no-store'}).then(function(r){if(!r.ok)throw new Error('HTTP '+r.status);return r.text();}).then(function(source){window.eval(source);}).catch(function(error){document.getElementById('root').innerHTML='<main class="auth-wrap"><section class="card auth-card"><h1>Не удалось запустить приложение</h1><p class="muted">'+esc(error.message)+'</p></section></main>';});}
    }
    document.addEventListener('click',function(e){
      var link=e.target.closest&&e.target.closest('a[href*="#lead="]');
      if(link){setTimeout(function(){if(location.hash.indexOf('#lead=')===0&&window.renderLanding)window.renderLanding();},0);}
      var sync=e.target.closest&&e.target.closest('[data-intake-sync]');
      if(sync){sync.disabled=true;api.pull().finally(function(){sync.disabled=false;});}
    });
    if(settings.endpoint&&!settings.off){
      setTimeout(function(){api.pull().catch(function(error){console.warn('Синхронизация заявок:',error.message);});},900);
      setInterval(function(){if(!document.hidden)api.pull().catch(function(error){console.warn('Синхронизация заявок:',error.message);});},60000);
    }
  }
  window.DPRO_INTAKE_API=install;
  if(window.CRM)install();else window.addEventListener('DOMContentLoaded',install,{once:true});
})();
