/* Неразрывный пробел перед знаком рубля во всех экранах, включая динамические карточки. */
(function(){
  'use strict';
  function fix(root){
    if (!root || !document.createTreeWalker) return;
    var walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT), node, changed = [];
    while ((node = walker.nextNode())) if (node.nodeValue && node.nodeValue.indexOf(' ₽') !== -1) changed.push(node);
    changed.forEach(function(n){ n.nodeValue = n.nodeValue.replace(/ +(?=₽)/g, '\u00A0'); });
  }
  function start(){
    fix(document.body);
    var observer = new MutationObserver(function(records){
      records.forEach(function(r){ Array.prototype.forEach.call(r.addedNodes, function(n){
        if (n.nodeType === 3) fix(n.parentNode); else if (n.nodeType === 1) fix(n);
      }); });
    });
    observer.observe(document.body, { childList:true, subtree:true });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start, { once:true }); else start();
})();
