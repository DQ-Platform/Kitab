/* KitabPro — kitab düzəni (A4, 1/2 sütun). PDF, ekran önizləməsi və Word modeli buradan yaranır. */
(function () {
  "use strict";

  var DEF = {
    columns: 2, fontSize: 10, accent: "#0b3d91", showToc: true, showKey: true, showExplain: false,
    optLayout: "auto", newPagePerSection: false, footerText: "", keyCols: 6, lineGap: 1.35
  };
  function settings(b) { return Object.assign({}, DEF, (b && b.settings) || {}); }

  function esc(s) { return String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;"); }
  function safeImg(src) { src = String(src || ""); return /^data:image\/(png|jpe?g|gif|webp|bmp);base64,/i.test(src) || /^https?:\/\//i.test(src) ? src : ""; }

  /* mətn və ya HTML → təmiz HTML (icazə verilən teqlər) */
  var ALLOW = { P: 1, BR: 1, B: 1, STRONG: 1, I: 1, EM: 1, U: 1, SUB: 1, SUP: 1, UL: 1, OL: 1, LI: 1, IMG: 1, TABLE: 1, THEAD: 1, TBODY: 1, TR: 1, TD: 1, TH: 1 };
  function clean(src) {
    if (src == null) return "";
    var h = String(src).replace(/&nbsp;|\u00a0/gi, " ");
    if (!h.trim()) return "";
    if (!/<\/?[a-z][^>]*>/i.test(h)) {
      return h.replace(/\r/g, "").trim().split(/\n{2,}/).map(function (b) { return "<p>" + esc(b.trim()).replace(/\n/g, "<br>") + "</p>"; }).join("");
    }
    var doc = new DOMParser().parseFromString("<body>" + h + "</body>", "text/html");
    doc.querySelectorAll("script,style,iframe,object,embed,link,meta").forEach(function (n) { n.remove(); });
    (function walk(n) {
      Array.prototype.slice.call(n.children).forEach(function (c) {
        walk(c);
        var tag = c.tagName;
        if (tag === "DIV" || /^H[1-6]$/.test(tag)) { var p = doc.createElement("p"); p.innerHTML = c.innerHTML; c.replaceWith(p); return; }
        if (!ALLOW[tag]) { c.replaceWith.apply(c, Array.prototype.slice.call(c.childNodes)); return; }
        Array.prototype.slice.call(c.attributes).forEach(function (a) {
          var nm = a.name.toLowerCase();
          if (tag === "IMG" && nm === "src") { if (!safeImg(a.value)) c.remove(); return; }
          if ((tag === "TD" || tag === "TH") && (nm === "colspan" || nm === "rowspan")) return;
          c.removeAttribute(a.name);
        });
      });
    })(doc.body);
    doc.body.querySelectorAll("p").forEach(function (p) { if (!p.textContent.trim() && !p.querySelector("img,table")) p.remove(); });
    var out = "";
    doc.body.childNodes.forEach(function (n) {
      if (n.nodeType === 3) { if (n.nodeValue.trim()) out += "<p>" + esc(n.nodeValue.trim()) + "</p>"; }
      else if (n.nodeType === 1) out += /^(P|UL|OL|TABLE)$/.test(n.tagName) ? n.outerHTML : "<p>" + n.outerHTML + "</p>";
    });
    return out;
  }
  function plain(html) {
    var d = document.createElement("div"); d.innerHTML = clean(html);
    return (d.textContent || "").replace(/\s+/g, " ").trim();
  }

  /* kitabın düz siyahısı: bölmələr + nömrələr */
  function layout(book, bank) {
    var by = {}; (bank || []).forEach(function (q) { by[q.id] = q; });
    var n = 0, flat = [], secs = (book.sections || []).map(function (s) {
      var qs = (s.qids || []).map(function (id) { return by[id]; }).filter(Boolean).map(function (q) { n++; var it = { q: q, n: n }; flat.push(it); return it; });
      return { id: s.id, title: s.title || "Mövzu", items: qs };
    }).filter(function (s) { return s.items.length; });
    return { secs: secs, flat: flat, total: n };
  }
  function correctOf(q) {
    var c = String(q.correct == null ? "" : q.correct).trim();
    return c || "";
  }

  /* ---------- CSS ---------- */
  function css(S, mode) {
    var a = S.accent, fs = +S.fontSize || 10;
    return "*{box-sizing:border-box}html,body{margin:0;padding:0}" +
      "body{font-family:'Segoe UI','Calibri',Arial,sans-serif;font-size:" + fs + "pt;line-height:" + S.lineGap + ";color:#111}" +
      "img{max-width:100%;height:auto}" +
      ".cols{column-count:" + (+S.columns === 1 ? 1 : 2) + ";column-gap:9mm;column-rule:0.5pt solid #c9ced8;orphans:3;widows:3}" +
      ".sec{column-span:all;margin:0 0 3mm;padding:2mm 3mm;color:#fff;background:" + a + ";border-radius:2mm;font-size:" + (fs + 3) + "pt;font-weight:700;break-after:avoid;-webkit-print-color-adjust:exact;print-color-adjust:exact}" +
      ".secwrap{margin-bottom:5mm}" + (S.newPagePerSection ? ".secwrap{break-before:page}.secwrap:first-child{break-before:auto}" : "") +
      ".q{break-inside:avoid;margin:0 0 3.2mm}" +
      ".qt{display:flex;gap:1.6mm}.qn{flex:none;font-weight:700;color:" + a + "}.qx{flex:1;min-width:0}.qx p{margin:0 0 .8mm}" +
      ".qi{display:block;margin:1mm 0;max-height:70mm}" +
      ".opts{margin:.8mm 0 0 5.5mm}.o{display:flex;gap:1.4mm}.o b{flex:none;font-weight:700}.o .ot{flex:1;min-width:0}.o .ot p{margin:0}" +
      ".opts.inl{display:flex;flex-wrap:wrap;gap:0 5mm}.opts.inl .o{flex:none}" +
      ".opts.grid{display:grid;grid-template-columns:1fr 1fr;gap:0 4mm}" +
      "table{border-collapse:collapse;margin:1mm 0}td,th{border:0.5pt solid #777;padding:.6mm 1.6mm}" +
      ".pg-title{font-size:" + (fs + 10) + "pt;color:" + a + ";margin:0 0 6mm;font-weight:800;border-bottom:1.2mm solid " + a + ";padding-bottom:2mm}" +
      ".pref p{margin:0 0 3mm;font-size:" + (fs + 1) + "pt;text-align:justify}" +
      ".toc{margin-top:8mm}.toc .r{display:flex;align-items:baseline;gap:2mm;padding:1.6mm 0;border-bottom:0.4pt dotted #999}.toc .r b{flex:1;font-size:" + (fs + 2) + "pt}.toc .r span{color:#555;font-size:" + (fs + 0.5) + "pt}" +
      ".key{display:grid;grid-template-columns:repeat(" + (+S.keyCols || 6) + ",1fr);gap:1.4mm 3mm}.key div{border:0.5pt solid #cfd5e2;border-radius:1.4mm;padding:1mm 2mm;text-align:center;font-size:" + fs + "pt}.key b{color:" + a + "}" +
      ".expl{margin:0 0 3mm;break-inside:avoid;font-size:" + (fs - 0.5) + "pt}.expl b{color:" + a + "}" +
      ".cover{width:210mm;height:297mm;position:relative;overflow:hidden;background:#fff;page-break-after:always;break-after:page}" +
      ".cover img.bg{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;max-width:none}" +
      ".cover .fb{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;color:#fff;padding:25mm;background:linear-gradient(160deg," + a + ",#071a3d);-webkit-print-color-adjust:exact;print-color-adjust:exact}" +
      ".cover .fb h1{font-size:34pt;margin:0 0 8mm;line-height:1.15}.cover .fb h2{font-size:17pt;font-weight:400;margin:0 0 20mm;opacity:.9}.cover .fb p{font-size:14pt;margin:0 0 3mm;opacity:.95}" +
      (mode === "screen"
        ? "body{background:#3a4152;padding:12px}.sheet{background:#fff;width:210mm;max-width:100%;margin:0 auto 14px;padding:14mm 12mm;box-shadow:0 4px 20px rgba(0,0,0,.4)}.sheet.cv{padding:0}"
        : "");
  }
  function pageCss(margin) { return "@page{size:A4;margin:" + margin + "}"; }

  /* ---------- hissələr ---------- */
  function optsClass(S, q) {
    if (S.optLayout === "col") return "";
    if (S.optLayout === "grid") return " grid";
    var short = (q.options || []).every(function (o) { return !o.img && plain(o.text).length <= 16; });
    return short && (q.options || []).length <= 5 ? " inl" : "";
  }
  function qHtml(q, n, S) {
    var h = '<div class="q"><div class="qt"><span class="qn">' + n + '.</span><div class="qx">' + clean(q.text) + "</div></div>";
    if (safeImg(q.textImg)) h += '<img class="qi" src="' + esc(safeImg(q.textImg)) + '" alt="">';
    var op = q.type === "open";
    if ((q.options || []).length) {
      h += '<div class="opts' + optsClass(S, q) + '">';
      q.options.forEach(function (o, i) {
        var lab = op ? String(i + 1) : (o.label || "ABCDEF"[i]);
        h += '<div class="o"><b>' + esc(lab) + ')</b><div class="ot">' + clean(o.text) + (safeImg(o.img) ? '<img src="' + esc(safeImg(o.img)) + '" alt="" style="max-height:30mm">' : "") + "</div></div>";
      });
      h += "</div>";
    }
    return h + "</div>";
  }
  function coverHtml(img, b, S, back) {
    if (safeImg(img)) return '<div class="cover"><img class="bg" src="' + esc(safeImg(img)) + '" alt=""></div>';
    if (back) return '<div class="cover"><div class="fb"><p style="font-size:16pt">' + esc(b.org || b.title || "") + "</p><p>" + esc(b.author || "") + "</p></div></div>";
    return '<div class="cover"><div class="fb"><h1>' + esc(b.title || "Test kitabı") + "</h1>" + (b.subtitle ? "<h2>" + esc(b.subtitle) + "</h2>" : "") +
      (b.author ? "<p>" + esc(b.author) + "</p>" : "") + (b.org ? "<p>" + esc(b.org) + "</p>" : "") + (b.year ? "<p>" + esc(b.year) + "</p>" : "") + "</div></div>";
  }
  function frontMatter(b, L, S) {
    var h = "";
    var pre = clean(b.preface || "");
    if (pre) h += '<div style="break-after:page"><div class="pg-title">Ön söz</div><div class="pref">' + pre + "</div></div>";
    if (S.showToc && L.secs.length) {
      h += '<div style="break-after:page"><div class="pg-title">Mündəricat</div><div class="toc">';
      L.secs.forEach(function (s) {
        h += '<div class="r"><b>' + esc(s.title) + "</b><span>№ " + s.items[0].n + "–" + s.items[s.items.length - 1].n + " · " + s.items.length + " sual</span></div>";
      });
      h += "</div></div>";
    }
    return h;
  }
  function contentHtml(L, S) {
    return L.secs.map(function (s) {
      return '<div class="secwrap"><div class="cols"><div class="sec">' + esc(s.title) + "</div>" + s.items.map(function (it) { return qHtml(it.q, it.n, S); }).join("") + "</div></div>";
    }).join("");
  }
  function backMatter(L, S) {
    var h = "";
    if (S.showKey && L.flat.length) {
      h += '<div style="break-before:page"><div class="pg-title">Cavab açarı</div><div class="key">' +
        L.flat.map(function (it) { return "<div>" + it.n + " – <b>" + esc(correctOf(it.q) || "—") + "</b></div>"; }).join("") + "</div></div>";
    }
    if (S.showExplain) {
      var ex = L.flat.filter(function (it) { return plain(it.q.explanation || ""); });
      if (ex.length) {
        h += '<div style="break-before:page"><div class="pg-title">İzahlı cavablar</div><div class="cols">' +
          ex.map(function (it) { return '<div class="expl"><b>' + it.n + ". " + esc(correctOf(it.q) || "") + "</b> — " + clean(it.q.explanation).replace(/^<p>|<\/p>$/g, "") + "</div>"; }).join("") + "</div></div>";
      }
    }
    return h;
  }

  /* PDF üçün 3 sənəd: ön qabıq / mətn (altbilgi ilə) / arxa qabıq */
  function pdfParts(book, bank) {
    var S = settings(book), L = layout(book, bank), C = css(S, "print"), parts = [];
    function doc(body, margin) { return '<!doctype html><html lang="az"><head><meta charset="utf-8"><style>' + C + pageCss(margin) + "</style></head><body>" + body + "</body></html>"; }
    if (safeImg(book.coverFront) || book.coverAuto !== false) parts.push({ html: doc(coverHtml(book.coverFront, book, S, false), "0") });
    var footer = '<div style="font-size:8px;width:100%;padding:0 12mm;color:#667;display:flex;justify-content:space-between"><span>' + esc(S.footerText || book.title || "") + '</span><span class="pageNumber"></span></div>';
    parts.push({ html: doc(frontMatter(book, L, S) + contentHtml(L, S) + backMatter(L, S), "14mm 12mm 16mm"), footer: footer });
    if (safeImg(book.coverBack)) parts.push({ html: doc(coverHtml(book.coverBack, book, S, true), "0") });
    return { parts: parts, total: L.total };
  }
  /* ekran önizləməsi (sürətli, səhifələnməsiz) */
  function screenHtml(book, bank) {
    var S = settings(book), L = layout(book, bank);
    var body = "";
    if (safeImg(book.coverFront) || book.coverAuto !== false) body += '<div class="sheet cv">' + coverHtml(book.coverFront, book, S, false).replace('class="cover"', 'class="cover" style="page-break-after:auto"') + "</div>";
    var fm = frontMatter(book, L, S);
    body += '<div class="sheet">' + fm + contentHtml(L, S) + backMatter(L, S) + "</div>";
    if (safeImg(book.coverBack)) body += '<div class="sheet cv">' + coverHtml(book.coverBack, book, S, true) + "</div>";
    return '<!doctype html><html lang="az"><head><meta charset="utf-8"><style>' + css(S, "screen") + "</style></head><body>" + body + "</body></html>";
  }

  /* ---------- Word modeli ---------- */
  function paras(html) {
    var doc = new DOMParser().parseFromString("<body>" + clean(html) + "</body>", "text/html");
    var out = [], cur = [], imgs = [];
    function push() { if (cur.length) out.push(cur); cur = []; }
    function walk(n, st) {
      n.childNodes.forEach(function (c) {
        if (c.nodeType === 3) { var t = c.nodeValue.replace(/\s+/g, " "); if (t) cur.push({ t: t, b: st.b, i: st.i, u: st.u, sup: st.sup, sub: st.sub }); return; }
        if (c.nodeType !== 1) return;
        var tg = c.tagName;
        if (tg === "IMG") { imgs.push(c.getAttribute("src")); return; }
        if (tg === "BR") { push(); return; }
        var s2 = Object.assign({}, st);
        if (tg === "B" || tg === "STRONG") s2.b = 1; if (tg === "I" || tg === "EM") s2.i = 1; if (tg === "U") s2.u = 1; if (tg === "SUP") s2.sup = 1; if (tg === "SUB") s2.sub = 1;
        var block = /^(P|LI|TR|UL|OL|TABLE|TBODY|THEAD)$/.test(tg);
        if (block) push();
        walk(c, s2);
        if (block) push();
        if (tg === "TD" || tg === "TH") cur.push({ t: "  ", b: 0 });
      });
    }
    walk(doc.body, {}); push();
    return { paras: out, imgs: imgs };
  }
  function toPng(src, maxW) {
    return new Promise(function (ok) {
      var im = new Image();
      im.onload = function () {
        var w = im.naturalWidth, h = im.naturalHeight, k = Math.min(1, (maxW || 1000) / w);
        var c = document.createElement("canvas"); c.width = Math.max(1, Math.round(w * k)); c.height = Math.max(1, Math.round(h * k));
        var g = c.getContext("2d"); g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height); g.drawImage(im, 0, 0, c.width, c.height);
        ok({ data: c.toDataURL("image/png"), w: c.width, h: c.height });
      };
      im.onerror = function () { ok(null); };
      im.src = src;
    });
  }
  function toImgs(list) {
    return Promise.all((list || []).filter(safeImg).map(function (s) { return toPng(s, 900); })).then(function (a) { return a.filter(Boolean); });
  }
  function docModel(book, bank) {
    var S = settings(book), L = layout(book, bank), jobs = [];
    var model = {
      title: book.title, subtitle: book.subtitle, author: book.author, org: book.org, year: book.year,
      columns: +S.columns === 1 ? 1 : 2, fontSize: +S.fontSize || 10, showToc: !!S.showToc, showKey: !!S.showKey, cover: null,
      preface: paras(book.preface || "").paras,
      toc: L.secs.map(function (s) { return { title: s.title, from: s.items[0].n, to: s.items[s.items.length - 1].n, count: s.items.length }; }),
      sections: [], key: L.flat.map(function (it) { return { n: it.n, a: correctOf(it.q) }; })
    };
    if (safeImg(book.coverFront)) jobs.push(toPng(book.coverFront, 1100).then(function (r) { model.cover = r; }));
    L.secs.forEach(function (s) {
      var ms = { title: s.title, questions: [] }; model.sections.push(ms);
      s.items.forEach(function (it) {
        var q = it.q, p = paras(q.text), mq = { n: it.n, paras: p.paras, imgs: [], options: [] };
        ms.questions.push(mq);
        jobs.push(toImgs(p.imgs.concat(safeImg(q.textImg) ? [q.textImg] : [])).then(function (r) { mq.imgs = r; }));
        (q.options || []).forEach(function (o, i) {
          var po = paras(o.text), mo = { label: q.type === "open" ? String(i + 1) : (o.label || "ABCDEF"[i]), paras: po.paras, imgs: [] };
          mq.options.push(mo);
          jobs.push(toImgs(po.imgs.concat(safeImg(o.img) ? [o.img] : [])).then(function (r) { mo.imgs = r; }));
        });
      });
    });
    return Promise.all(jobs).then(function () { return model; });
  }

  window.Book = { DEF: DEF, settings: settings, esc: esc, clean: clean, plain: plain, safeImg: safeImg, layout: layout, pdfParts: pdfParts, screenHtml: screenHtml, docModel: docModel, correctOf: correctOf };
})();
