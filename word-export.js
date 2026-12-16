/* Домилия Про — документы в Word (.docx) для печати и правки.
   Берёт готовый HTML документа программы (договор, акт, образец…) и собирает из него настоящий .docx:
   Times New Roman 10 пт, A4, таблицы, пустые строки для заполнения, логотип в шапке.
   Библиотека docx (MIT) грузится только при первом скачивании. */
(function(){
  'use strict';
  var LIB = 'docx.iife.js?v=9.8.1', lib = null;
  function loadLib(){ return lib || (lib = new Promise(function(ok, no){ if (window.docx) return ok(window.docx); var s = document.createElement('script'); s.src = LIB; s.onload = function(){ window.docx ? ok(window.docx) : no(new Error('Библиотека Word не загрузилась')); }; s.onerror = function(){ lib = null; no(new Error('Не загрузилась библиотека Word. Проверьте интернет.')); }; document.head.appendChild(s); })); }

  var PT = function(p){ return Math.round(p * 2); };          /* размер шрифта в полупунктах */
  var MM = function(mm){ return Math.round(mm * 56.6929); };   /* мм → twips */
  var FONT = 'Times New Roman', BASE = 10, PAGE_W = MM(210 - 15 - 12);

  function dataUrlBytes(u){ var b = atob(u.split(',')[1]), a = new Uint8Array(b.length); for (var i = 0; i < b.length; i++) a[i] = b.charCodeAt(i); return a; }
  function imgToPng(src, h){ return new Promise(function(ok){ var im = new Image(); im.onload = function(){ var k = h / (im.naturalHeight || h), c = document.createElement('canvas'); c.width = Math.max(1, Math.round((im.naturalWidth || h) * k * 3)); c.height = Math.round(h * 3); var x = c.getContext('2d'); x.drawImage(im, 0, 0, c.width, c.height); ok({ data:dataUrlBytes(c.toDataURL('image/png')), w:Math.round(c.width / 3), h:h }); }; im.onerror = function(){ ok(null); }; im.src = src; }); }
  function logoOf(doc){ var img = doc.querySelector('.hd img, header img'), svg = doc.querySelector('.hd svg, header svg');
    if (img && img.getAttribute('src')) return imgToPng(img.getAttribute('src'), 34);
    if (svg){ var vb = (svg.getAttribute('viewBox') || '0 0 100 100').split(/[\s,]+/).map(Number), c = svg.cloneNode(true); c.setAttribute('width', vb[2] || 100); c.setAttribute('height', vb[3] || 100); var s = c.outerHTML; if (!/xmlns=/.test(s)) s = s.replace('<svg', '<svg xmlns="http://www.w3.org/2000/svg"'); return imgToPng('data:image/svg+xml;charset=utf-8,' + encodeURIComponent(s), 34); }
    return Promise.resolve(null); }

  function build(D, doc, logo){
    var out = [];
    function blankLen(el){ var m = /min-width:\s*(\d+)/.exec(el.getAttribute('style') || ''); return Math.max(6, Math.round((m ? +m[1] : 160) / 7)); }
    function runs(node, st){ var R = []; st = st || {};
      node.childNodes.forEach(function(n){
        if (n.nodeType === 3){ var t = n.nodeValue.replace(/\s+/g, ' '); if (t) R.push(new D.TextRun({ text:t, bold:st.b, italics:st.i, allCaps:!!st.caps, font:st.f || FONT, size:st.sz || PT(BASE) })); return; }
        if (n.nodeType !== 1) return; var tg = n.tagName.toLowerCase();
        if (tg === 'br'){ R.push(new D.TextRun({ break:1 })); return; }
        if (n.classList && n.classList.contains('bl')){ R.push(new D.TextRun({ text:new Array(blankLen(n) + 1).join('_'), font:st.f || FONT, size:st.sz || PT(BASE) })); return; }
        if (tg === 'script' || tg === 'style') return;
        R = R.concat(runs(n, Object.assign({}, st, { b:st.b || tg === 'b' || tg === 'strong' || tg === 'th', i:st.i || tg === 'i' || tg === 'em' })));
      });
      return R; }
    function para(el, o){ o = o || {}; var r = runs(el, o.st); if (!r.length && !o.keepEmpty) return null;
      return new D.Paragraph({ children:r, alignment:o.al || D.AlignmentType.JUSTIFIED, spacing:{ before:o.before || 0, after:o.after == null ? 40 : o.after, line:240 }, keepNext:!!o.keepNext, pageBreakBefore:!!o.pb, indent:o.indent }); }
    function cellParas(el, st, al){ var P = [], inl = [];
      function flush(){ if (!inl.length) return; var tmp = doc.createElement('span'); inl.forEach(function(x){ tmp.appendChild(x.cloneNode(true)); }); var p = para(tmp, { st:st, al:al || D.AlignmentType.LEFT, after:0 }); if (p) P.push(p); inl = []; }
      el.childNodes.forEach(function(n){ if (n.nodeType === 1 && /^(p|div|h1|h2|h3|ul|ol|table)$/i.test(n.tagName)){ flush(); block(n, P, st, al); } else inl.push(n); }); flush();
      if (!P.length) P.push(new D.Paragraph({ children:[] })); return P; }
    function table(el){ var rows = [].slice.call(el.querySelectorAll(':scope > tr, :scope > tbody > tr, :scope > thead > tr')); if (!rows.length) return null;
      var n = Math.max.apply(null, rows.map(function(r){ return [].reduce.call(r.children, function(a, c){ return a + (+c.getAttribute('colspan') || 1); }, 0); }));
      var first = rows[0].children, wts = [], tot = 0; for (var i = 0; i < n; i++){ var c = first[i], t = c ? (c.textContent || '').trim() : '', w = /^№$|^#$/.test(t) ? 0.5 : t.length > 14 ? 3 : t.length > 6 ? 1.5 : 1.2; wts.push(w); tot += w; }
      if (n >= 3 && rows.length > 1){ var ml = 0, mi = 0; for (var j = 0; j < n; j++){ var L = rows.slice(1).reduce(function(a, r){ var c = r.children[j]; return Math.max(a, c ? c.textContent.length : 0); }, 0); if (L > ml){ ml = L; mi = j; } } tot += 3; wts[mi] += 3; }
      var cw = wts.map(function(w){ return Math.round(PAGE_W * w / tot); }); cw[cw.length - 1] += PAGE_W - cw.reduce(function(a, b){ return a + b; }, 0);
      var bd = { style:D.BorderStyle.SINGLE, size:4, color:'999999' }, B = { top:bd, bottom:bd, left:bd, right:bd };
      return new D.Table({ width:{ size:PAGE_W, type:D.WidthType.DXA }, columnWidths:cw, rows:rows.map(function(r){ var k = 0;
        return new D.TableRow({ cantSplit:true, children:[].map.call(r.children, function(c){ var sp = +c.getAttribute('colspan') || 1, w = cw.slice(k, k + sp).reduce(function(a, b){ return a + b; }, 0); k += sp; var th = c.tagName === 'TH', al = c.classList.contains('n') ? D.AlignmentType.RIGHT : c.classList.contains('c') ? D.AlignmentType.CENTER : D.AlignmentType.LEFT;
          return new D.TableCell({ width:{ size:w, type:D.WidthType.DXA }, columnSpan:sp > 1 ? sp : undefined, borders:B, margins:{ top:30, bottom:30, left:70, right:70 }, shading:th ? { type:D.ShadingType.CLEAR, color:'auto', fill:'EEF0EF' } : undefined, children:cellParas(c, { f:'Arial', sz:PT(8.5), b:th }, al) }); }) }); }) }); }
    function sig(el){ var cols = [].filter.call(el.children, function(c){ return c.nodeType === 1; }); if (!cols.length) return null; var w = Math.floor(PAGE_W / cols.length), nb = { style:D.BorderStyle.NONE, size:0, color:'FFFFFF' };
      return new D.Table({ width:{ size:w * cols.length, type:D.WidthType.DXA }, columnWidths:cols.map(function(){ return w; }), borders:{ top:nb, bottom:nb, left:nb, right:nb, insideHorizontal:nb, insideVertical:nb },
        rows:[new D.TableRow({ cantSplit:true, children:cols.map(function(c){ return new D.TableCell({ width:{ size:w, type:D.WidthType.DXA }, borders:{ top:nb, bottom:nb, left:nb, right:nb }, margins:{ right:200 }, children:cellParas(c, {}, D.AlignmentType.LEFT) }); }) })] }); }
    function block(el, OUT, st, al){
      if (el.nodeType === 3){ if (el.nodeValue.trim()){ var s = doc.createElement('span'); s.textContent = el.nodeValue; var p0 = para(s, { st:st, al:al }); if (p0) OUT.push(p0); } return; }
      if (el.nodeType !== 1) return; var tg = el.tagName.toLowerCase(), cls = el.classList, sty = el.getAttribute('style') || '';
      if (tg === 'script' || tg === 'style' || tg === 'header' || cls.contains('bar')) return;   /* шапка документа уже в колонтитуле Word */
      if (/break-before:\s*page/.test(sty) && !el.textContent.trim()){ OUT.push(new D.Paragraph({ children:[], spacing:{ before:120, after:0 } })); return; }
      if (tg === 'h1'){ OUT.push(new D.Paragraph({ children:runs(el, { b:true, sz:PT(12), caps:true }), alignment:D.AlignmentType.CENTER, spacing:{ before:60, after:20 }, keepNext:true })); return; }
      if (tg === 'h2' || tg === 'h3'){ OUT.push(new D.Paragraph({ children:runs(el, { b:true, sz:PT(BASE), caps:tg === 'h2' }), alignment:D.AlignmentType.CENTER, spacing:{ before:140, after:40 }, keepNext:true })); return; }
      if (tg === 'table'){ var t = table(el); if (t){ OUT.push(t); OUT.push(new D.Paragraph({ children:[], spacing:{ after:40 } })); } return; }
      if (cls.contains('sig2')){ var g = sig(el); if (g){ OUT.push(new D.Paragraph({ children:[], spacing:{ before:120, after:0 } })); OUT.push(g); } return; }
      if (cls.contains('row2')){ var parts = [].filter.call(el.children, function(c){ return c.nodeType === 1; }); OUT.push(new D.Paragraph({ tabStops:[{ type:D.TabStopType.RIGHT, position:PAGE_W }], children:runs(parts[0] || el).concat(parts[1] ? [new D.TextRun({ children:[new D.Tab()] })].concat(runs(parts[1])) : []), spacing:{ before:40, after:100 } })); return; }
      if (tg === 'ul' || tg === 'ol'){ [].forEach.call(el.children, function(li, i){ var r = runs(li, st); if (r.length) OUT.push(new D.Paragraph({ children:[new D.TextRun({ text:(tg === 'ol' ? (i + 1) + '. ' : '– '), font:FONT, size:PT(BASE) })].concat(r), alignment:D.AlignmentType.JUSTIFIED, indent:{ left:MM(5), hanging:MM(4) }, spacing:{ after:20 } })); }); return; }
      var hasBlock = [].some.call(el.children, function(c){ return /^(p|div|h1|h2|h3|table|ul|ol|section)$/i.test(c.tagName); });
      if (tg === 'p' || !hasBlock){ var center = cls.contains('c') || cls.contains('sub') || /text-align:\s*center/.test(sty), right = /text-align:\s*right/.test(sty);
        var box = /border:\s*1px dashed/.test(sty), p = para(el, { st:Object.assign({}, st, box ? { sz:PT(8.5) } : {}), al:center ? D.AlignmentType.CENTER : right ? D.AlignmentType.RIGHT : al, after:center ? 80 : 40 });
        if (p){ if (box) p = new D.Paragraph({ children:runs(el, { sz:PT(8.5) }), border:{ top:{ style:D.BorderStyle.DASHED, size:4, color:'BBBBBB', space:3 }, bottom:{ style:D.BorderStyle.DASHED, size:4, color:'BBBBBB', space:3 }, left:{ style:D.BorderStyle.DASHED, size:4, color:'BBBBBB', space:4 }, right:{ style:D.BorderStyle.DASHED, size:4, color:'BBBBBB', space:4 } }, spacing:{ after:120 } }); OUT.push(p); }
        return; }
      el.childNodes.forEach(function(c){ block(c, OUT, st, al); });
    }
    var body = doc.getElementById('docb') || doc.querySelector('.page') || doc.body;
    /* пометка «ОБРАЗЕЦ», если она стоит над документом */
    var pg = doc.querySelector('.page'); if (pg) [].forEach.call(pg.children, function(c){ if (c !== body && !c.classList.contains('hd') && c.textContent.trim()) block(c, out); });
    body.childNodes.forEach(function(c){ block(c, out); });
    return out;
  }

  /* один документ программы → секция Word со своей шапкой (логотип, контакты) */
  function section(D, html){ var doc = new DOMParser().parseFromString(html, 'text/html');
    return logoOf(doc).then(function(logo){
        var hdKids = [];
        if (logo) hdKids.push(new D.Paragraph({ children:[new D.ImageRun({ type:'png', data:logo.data, transformation:{ width:logo.w, height:logo.h } })], border:{ bottom:{ style:D.BorderStyle.SINGLE, size:12, color:'00B47E', space:4 } }, spacing:{ after:60, line:240, lineRule:D.LineRuleType ? D.LineRuleType.AUTO : undefined } }));
        var contacts = doc.querySelector('.hdc, header .ph'); if (contacts && contacts.textContent.trim()){ var t = [].map.call(contacts.children, function(c){ return c.textContent.trim(); }).filter(Boolean).join(' · '); if (t) hdKids.push(new D.Paragraph({ children:[new D.TextRun({ text:t, font:'Arial', size:PT(8), color:'5E666A' })], alignment:D.AlignmentType.RIGHT })); }
        var children = build(D, doc, logo);
        return { properties:{ page:{ size:{ width:MM(210), height:MM(297) }, margin:{ top:MM(24), bottom:MM(14), left:MM(15), right:MM(12), header:MM(8), footer:MM(6) } } },
          headers:hdKids.length ? { default:new D.Header({ children:hdKids }) } : undefined,
          footers:{ default:new D.Footer({ children:[new D.Paragraph({ alignment:D.AlignmentType.RIGHT, children:[new D.TextRun({ children:['Стр. ', D.PageNumber.CURRENT, ' из ', D.PageNumber.TOTAL_PAGES], font:FONT, size:PT(8), color:'777777' })] })] }) },
            children:children }; }); }
  function save(D, secs, name){ var d = new D.Document({ creator:'Домилия Про', title:name || 'Документ', styles:{ default:{ document:{ run:{ font:FONT, size:PT(BASE) }, paragraph:{ spacing:{ line:240 } } } } }, sections:secs });
    return D.Packer.toBlob(d).then(function(blob){ var a = document.createElement('a'), fn = String(name || 'Документ').replace(/[\\/:*?"<>|]+/g, ' ').trim().slice(0, 120).replace(/[.\s]+$/, '') + '.docx'; a.href = URL.createObjectURL(blob); a.download = fn; document.body.appendChild(a); a.click(); a.remove(); setTimeout(function(){ URL.revokeObjectURL(a.href); }, 60000); return fn; });
    }
  /* html — полный документ программы; name — имя файла без расширения */
  window.dproWord = function(html, name){ return loadLib().then(function(D){ return section(D, html).then(function(sc){ return save(D, [sc], name); }); }); };
  /* несколько документов (пакет на подписание) — одним файлом, каждый с новой страницы и со своей шапкой */
  window.dproWordPack = function(list, name){ return loadLib().then(function(D){ return list.reduce(function(pr, html){ return pr.then(function(acc){ return section(D, html).then(function(sc){ acc.push(sc); return acc; }); }); }, Promise.resolve([])).then(function(secs){ return save(D, secs, name); }); }); };
})();
