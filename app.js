/* KitabPro — interfeys */
(function () {
  "use strict";
  var B = window.Book, esc = B.esc, api = window.api;
  var S = { bank: [], books: [], view: "books", bookId: null, tab: "content", sel: {}, q: "", subj: "", limit: 150, prev: "quick" };
  var $ = function (id) { return document.getElementById(id); };
  function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }
  function now() { return new Date().toISOString(); }
  function book() { return S.books.filter(function (b) { return b.id === S.bookId; })[0]; }
  function fmtDate(t) { try { return new Date(t).toLocaleDateString("az") + " " + new Date(t).toLocaleTimeString("az", { hour: "2-digit", minute: "2-digit" }); } catch (e) { return ""; } }

  /* ---------- yaddaş ---------- */
  var timers = {};
  function save(name) {
    clearTimeout(timers[name]);
    timers[name] = setTimeout(function () { api.save(name, S[name]).catch(function () { toast("Yadda saxlanmadı!", 1); }); }, 350);
  }
  function touch(b) { b.updated = now(); save("books"); }

  /* ---------- kiçik köməkçilər ---------- */
  function toast(t, bad) {
    var d = $("toast"); d.textContent = t; d.className = "show" + (bad ? " bad" : "");
    clearTimeout(d.__t); d.__t = setTimeout(function () { d.className = ""; }, bad ? 6000 : 2800);
  }
  function modal(o) {
    var ov = document.createElement("div"); ov.className = "ov";
    ov.innerHTML = '<div class="md' + (o.wide ? " wide" : "") + '"><div class="mh"><h3>' + esc(o.title) + '</h3><button class="x" data-m="close">✕</button></div><div class="mb">' + o.body + '</div><div class="mf"></div></div>';
    var f = ov.querySelector(".mf");
    (o.buttons || []).forEach(function (bt) {
      var b = document.createElement("button"); b.className = "btn " + (bt.cls || ""); b.textContent = bt.t; b.onclick = function () { var r = bt.fn ? bt.fn(ov) : null; if (r !== false) ov.remove(); }; f.appendChild(b);
    });
    ov.addEventListener("click", function (e) { if (e.target === ov || (e.target.dataset && e.target.dataset.m === "close")) ov.remove(); });
    document.body.appendChild(ov);
    if (o.init) o.init(ov);
    return ov;
  }
  function confirmBox(msg, ok) { modal({ title: "Təsdiq", body: "<p>" + esc(msg) + "</p>", buttons: [{ t: "Ləğv et", cls: "ghost" }, { t: "Bəli", cls: "danger", fn: function () { ok(); } }] }); }
  function promptBox(title, val, ok) {
    modal({ title: title, body: '<input id="pb" class="in" value="' + esc(val || "") + '">', buttons: [{ t: "Ləğv et", cls: "ghost" }, { t: "OK", cls: "pri", fn: function (ov) { var v = ov.querySelector("#pb").value.trim(); if (!v) return false; ok(v); } }],
      init: function (ov) { var i = ov.querySelector("#pb"); i.focus(); i.select(); i.onkeydown = function (e) { if (e.key === "Enter") ov.querySelector(".btn.pri").click(); }; } });
  }

  /* ---------- sual modeli ---------- */
  function sig(q) { return B.plain(q.text).toLowerCase().slice(0, 160) + "|" + (q.options || []).map(function (o) { return B.plain(o.text).toLowerCase().slice(0, 30); }).join("¦"); }
  function normQ(x) {
    if (!x || typeof x !== "object") return null;
    var raw = x.options || x.variants || x.variantlar || [];
    if (!Array.isArray(raw)) return null;
    var open = x.type === "open";
    var opts = raw.map(function (o, i) {
      var t = "", im = "";
      if (typeof o === "string") t = o.replace(/^\s*[A-F][\)\.]\s*/, "");
      else if (o && typeof o === "object") { t = o.text == null ? (o.t == null ? "" : o.t) : o.text; im = B.safeImg(o.img || o.image); }
      return { label: open ? String(i + 1) : "ABCDEF"[i], text: String(t), img: im };
    });
    var text = String(x.text || x.question || x.sual || "").trim(), ti = B.safeImg(x.textImg || x.image_url);
    if (!(text || ti)) return null;
    var c = x.correct;
    if (typeof c === "number" && !open) c = "ABCDEF"[c];
    c = String(c == null ? "" : c).trim();
    if (!open) c = c.toUpperCase().charAt(0);
    return { id: uid() + Math.random().toString(36).slice(2, 4), subject: String(x.subject || "").trim().slice(0, 80), text: text, textImg: ti, options: opts, correct: c, explanation: String(x.explanation || x.expl || ""), type: open ? "open" : "choice", src: x.src || "" };
  }
  function addToBank(list) {
    var have = {}; S.bank.forEach(function (q) { have[sig(q)] = 1; });
    var add = 0, dup = 0;
    list.forEach(function (q) { var k = sig(q); if (have[k]) { dup++; return; } have[k] = 1; S.bank.push(q); add++; });
    save("bank"); return { add: add, dup: dup };
  }

  /* ---------- mətndən sual ayırma ---------- */
  function norm(t) { return String(t || "").replace(/\r/g, "").replace(/[\u00a0\u2007\u202f]/g, " ").replace(/[\u200b-\u200d\ufeff]/g, "").replace(/[ \t]+/g, " ").replace(/ *\n */g, "\n").replace(/\n{3,}/g, "\n\n").trim(); }
  function findOpts(text) {
    var L = ["A", "B", "C", "D", "E", "F"];
    for (var fl = 0; fl < 2; fl++) {
      var re = new RegExp("(^|\\n|\\s)\\(?([A-F])\\s?[.)\\]}]\\s*", fl ? "gi" : "g"), all = [], m;
      while ((m = re.exec(text))) all.push({ label: m[2].toUpperCase(), mark: m.index + (m[1] ? m[1].length : 0), start: m.index + m[0].length });
      if (all.length < 2) continue;
      var fa = all.filter(function (x) { return x.label === "A"; })[0], sp = fa ? fa.mark : all[0].mark, found = [];
      L.forEach(function (ch) { var x = all.filter(function (y) { return y.label === ch && y.mark >= sp; })[0]; if (x) found.push(x); });
      found.sort(function (a, b) { return a.mark - b.mark; });
      if (found.length >= 2) return found;
    }
    return [];
  }
  function parseText(raw) {
    var t = norm(raw), starts = [], re = /(?:^|\n)\s*(\d{1,3})\s*[.)]\s+(?=\S)/g, m;
    while ((m = re.exec(t))) starts.push({ at: m.index, end: re.lastIndex });
    var blocks = [];
    if (starts.length >= 1) starts.forEach(function (s, i) { blocks.push(t.slice(s.end, i + 1 < starts.length ? starts[i + 1].at : t.length)); });
    else blocks.push(t);
    var out = [];
    blocks.forEach(function (b) {
      b = b.trim(); if (!b) return;
      var f = findOpts(b); if (f.length < 2) return;
      var q = b.slice(0, f[0].mark).trim(), opts = [], corr = "";
      f.forEach(function (o, i) { opts.push(b.slice(o.start, i + 1 < f.length ? f[i + 1].mark : b.length).replace(/\s*\n\s*/g, " ").trim()); });
      var last = opts[opts.length - 1], mm = /(?:cavab|answer|düzgün cavab)\s*[:\-–]\s*\(?([A-F])\)?\s*$/i.exec(last);
      if (mm) { corr = mm[1].toUpperCase(); opts[opts.length - 1] = last.slice(0, mm.index).trim(); }
      out.push(normQ({ text: q, options: opts, correct: corr }));
    });
    return out.filter(Boolean);
  }

  /* ---------- Firebase sualı → bank ---------- */
  function fromFb(d) {
    var opts = (d.options || []).map(function (o) { return typeof o === "string" ? { text: o } : { text: o && o.text || "", img: o && o.image || "" }; });
    var c = d.correct, open = false;
    if (typeof c === "string" && !/^\d+$/.test(c.trim())) open = true;
    return normQ({ text: d.question, textImg: d.image_url, options: opts, correct: open ? c : (+c || 0), subject: d.subject, type: open ? "open" : "choice", explanation: d.explanation, src: "fb:" + (d.exam_id || "") + "/" + (d.category || "") + "/" + (d.q_number || "") });
  }

  /* ---------- görünüşlər ---------- */
  function renderNav() {
    var items = [["books", "📚", "Kitablarım"], ["bank", "🗂", "Sual bankı (" + S.bank.length + ")"], ["settings", "⚙", "Ayarlar & ehtiyat"]];
    $("nav").innerHTML = items.map(function (i) { return '<a href="#" data-act="view" data-v="' + i[0] + '" class="' + ((S.view === i[0] || (i[0] === "books" && S.view === "book")) ? "on" : "") + '"><span>' + i[1] + "</span>" + esc(i[2]) + "</a>"; }).join("");
  }
  function render() {
    renderNav();
    var m = $("main");
    if (S.view === "books") m.innerHTML = viewBooks();
    else if (S.view === "bank") m.innerHTML = viewBank();
    else if (S.view === "book") m.innerHTML = viewBook();
    else m.innerHTML = viewSettings();
    if (S.view === "book" && S.tab === "preview") runPreview();
  }

  function viewBooks() {
    var h = '<div class="head"><div><h1>Kitablarım</h1><p>Test kitabı və sınaq vərəqlərinizi buradan yaradın, redaktə edin və PDF / Word kimi çıxarın.</p></div><button class="btn pri" data-act="newbook">＋ Yeni kitab</button></div>';
    if (!S.books.length) return h + '<div class="empty"><div class="big">📖</div><b>Hələ kitab yoxdur</b><span>Əvvəlcə «Sual bankı»na suallar idxal edin, sonra yeni kitab yaradıb sualları seçin.</span></div>';
    h += '<div class="cards">';
    S.books.slice().sort(function (a, b) { return String(b.updated).localeCompare(String(a.updated)); }).forEach(function (b) {
      var L = B.layout(b, S.bank);
      h += '<div class="card"><div class="cv" style="' + (B.safeImg(b.coverFront) ? "background-image:url(" + esc(b.coverFront) + ")" : "") + '">' + (B.safeImg(b.coverFront) ? "" : "<b>" + esc(b.title) + "</b>") + '</div><div class="ci"><b>' + esc(b.title) + "</b><small>" + L.secs.length + " mövzu · " + L.total + " sual<br>" + fmtDate(b.updated) + '</small></div>' +
        '<div class="ca"><button class="btn pri sm" data-act="openbook" data-id="' + b.id + '">Aç</button><button class="btn sm" data-act="dupbook" data-id="' + b.id + '">Kopya</button><button class="btn danger sm" data-act="delbook" data-id="' + b.id + '">Sil</button></div></div>';
    });
    return h + "</div>";
  }

  function subjects() { var s = {}; S.bank.forEach(function (q) { if (q.subject) s[q.subject] = (s[q.subject] || 0) + 1; }); return s; }
  function bankFiltered() {
    var q = S.q.trim().toLowerCase();
    return S.bank.filter(function (x) {
      if (S.subj && (x.subject || "") !== (S.subj === "__none" ? "" : S.subj)) return false;
      if (!q) return true;
      return (B.plain(x.text) + " " + (x.subject || "")).toLowerCase().indexOf(q) > -1;
    });
  }
  function viewBank() {
    var subs = subjects(), list = bankFiltered(), nsel = Object.keys(S.sel).length;
    var h = '<div class="head"><div><h1>Sual bankı</h1><p>Limitsiz sual saxlayın. Mövzuya görə süzün, seçib kitaba əlavə edin.</p></div><div class="row">' +
      '<button class="btn" data-act="impjson">📥 JSON idxal (Pro Add)</button><button class="btn" data-act="impfb">🔥 Firebase-dən</button><button class="btn" data-act="imptext">📋 Mətndən</button><button class="btn pri" data-act="newq">＋ Yeni sual</button></div></div>';
    h += '<div class="bar"><input class="in grow" id="bq" placeholder="Mətn və ya mövzu axtar…" value="' + esc(S.q) + '"><select class="in" id="bs"><option value="">Bütün mövzular</option>' +
      Object.keys(subs).sort().map(function (k) { return '<option value="' + esc(k) + '"' + (S.subj === k ? " selected" : "") + ">" + esc(k) + " (" + subs[k] + ")</option>"; }).join("") + '<option value="__none"' + (S.subj === "__none" ? " selected" : "") + ">Mövzusuz</option></select>" +
      '<button class="btn sm" data-act="selall">Görünənləri seç</button><button class="btn sm" data-act="selnone">Seçimi sil</button></div>';
    h += '<div class="info">' + list.length + " sual tapıldı" + (nsel ? " · <b>" + nsel + " seçildi</b>" : "") + "</div>";
    if (!list.length) return h + '<div class="empty"><div class="big">🗂</div><b>Sual tapılmadı</b><span>«JSON idxal», «Firebase-dən» və ya «Mətndən» ilə sual əlavə edin.</span></div>';
    h += '<div class="list">';
    list.slice(0, S.limit).forEach(function (q) {
      h += '<div class="row-q' + (S.sel[q.id] ? " sel" : "") + '"><input type="checkbox" data-act="sel" data-id="' + q.id + '"' + (S.sel[q.id] ? " checked" : "") + '><div class="qb"><div class="qm">' + (q.subject ? '<span class="tag">' + esc(q.subject) + "</span>" : "") + '<span class="ans">Cavab: ' + esc(B.correctOf(q) || "—") + "</span></div><div class=\"qp\">" + esc(B.plain(q.text).slice(0, 190) || "(şəkilli sual)") + '</div></div><div class="qa"><button class="btn sm" data-act="editq" data-id="' + q.id + '">Redaktə</button><button class="btn sm danger" data-act="delq" data-id="' + q.id + '">Sil</button></div></div>';
    });
    if (list.length > S.limit) h += '<div class="more"><button class="btn" data-act="more">Daha çox göstər (' + (list.length - S.limit) + ")</button></div>";
    h += "</div>";
    if (nsel) h += '<div class="selbar"><b>' + nsel + " sual seçildi</b><button class=\"btn pri\" data-act=\"addtobook\">Kitaba əlavə et</button><button class=\"btn danger\" data-act=\"delsel\">Seçilənləri sil</button></div>";
    return h;
  }

  function viewBook() {
    var b = book(); if (!b) { S.view = "books"; return viewBooks(); }
    var L = B.layout(b, S.bank);
    var tabs = [["content", "Məzmun"], ["design", "Dizayn & qabıq"], ["preview", "Önizləmə"]];
    var h = '<div class="head"><div class="hl"><button class="btn sm" data-act="view" data-v="books">← Kitablar</button><input class="in title" data-bf="title" value="' + esc(b.title) + '"></div><div class="row"><span class="info">' + L.secs.length + " mövzu · " + L.total + ' sual</span><button class="btn" data-act="exdocx">📝 Word (.docx)</button><button class="btn pri" data-act="expdf">📄 PDF yarat</button></div></div>';
    h += '<div class="tabs">' + tabs.map(function (t) { return '<a href="#" data-act="tab" data-t="' + t[0] + '" class="' + (S.tab === t[0] ? "on" : "") + '">' + t[1] + "</a>"; }).join("") + "</div>";
    if (S.tab === "content") h += tabContent(b);
    else if (S.tab === "design") h += tabDesign(b);
    else h += tabPreview();
    return h;
  }
  function tabContent(b) {
    var by = {}; S.bank.forEach(function (q) { by[q.id] = q; });
    var n = 0, h = '<div class="bar"><button class="btn pri" data-act="addsec">＋ Yeni mövzu</button><span class="info">Sualları «Sual bankı»ndan seçib kitaba əlavə edin və ya burada mövzuya sual seçin.</span></div>';
    if (!(b.sections || []).length) return h + '<div class="empty"><div class="big">🧩</div><b>Kitab boşdur</b><span>«＋ Yeni mövzu» yaradın, sonra «Banka-dan sual seç» düyməsini basın.</span></div>';
    b.sections.forEach(function (s, si) {
      h += '<div class="sec"><div class="sh"><input class="in" data-act="sectitle" data-si="' + si + '" value="' + esc(s.title) + '"><span class="info">' + s.qids.length + ' sual</span>' +
        '<button class="btn sm" data-act="pick" data-si="' + si + '">＋ Banka-dan sual seç</button><button class="btn sm" data-act="secup" data-si="' + si + '">↑</button><button class="btn sm" data-act="secdn" data-si="' + si + '">↓</button><button class="btn sm danger" data-act="delsec" data-si="' + si + '">Mövzunu sil</button></div>';
      s.qids.forEach(function (id, qi) {
        var q = by[id]; if (!q) { h += '<div class="qrow miss"><span class="qn">!</span><div class="qp">Sual bankdan silinib</div><button class="btn sm danger" data-act="rmq" data-si="' + si + '" data-qi="' + qi + '">Çıxar</button></div>'; return; }
        n++;
        h += '<div class="qrow"><span class="qn">' + n + '</span><div class="qp">' + esc(B.plain(q.text).slice(0, 150) || "(şəkilli sual)") + '</div><span class="ans">' + esc(B.correctOf(q) || "—") + '</span>' +
          '<select class="in sm" data-act="moveq" data-si="' + si + '" data-qi="' + qi + '"><option value="">Köçür…</option>' + b.sections.map(function (t, ti) { return ti === si ? "" : '<option value="' + ti + '">' + esc(t.title) + "</option>"; }).join("") + "</select>" +
          '<button class="btn sm" data-act="qup" data-si="' + si + '" data-qi="' + qi + '">↑</button><button class="btn sm" data-act="qdn" data-si="' + si + '" data-qi="' + qi + '">↓</button><button class="btn sm danger" data-act="rmq" data-si="' + si + '" data-qi="' + qi + '">✕</button></div>';
      });
      h += "</div>";
    });
    return h;
  }
  function fld(label, key, val, type, ph) { return '<label class="f"><span>' + label + '</span><input class="in" data-bf="' + key + '" value="' + esc(val || "") + '"' + (ph ? ' placeholder="' + esc(ph) + '"' : "") + "></label>"; }
  function imgBox(b, key, label) {
    return '<div class="ib"><b>' + label + '</b><div class="thumb">' + (B.safeImg(b[key]) ? '<img src="' + esc(b[key]) + '" alt="">' : "<span>Şəkil yoxdur</span>") + '</div><div class="row"><button class="btn sm" data-act="pickimg" data-k="' + key + '">Şəkil seç</button>' + (b[key] ? '<button class="btn sm danger" data-act="rmimg" data-k="' + key + '">Sil</button>' : "") + "</div></div>";
  }
  function tabDesign(b) {
    var s = B.settings(b);
    function chk(k, l) { return '<label class="chk"><input type="checkbox" data-sf="' + k + '"' + (s[k] ? " checked" : "") + "> " + l + "</label>"; }
    return '<div class="design"><div class="col">' +
      fld("Alt başlıq", "subtitle", b.subtitle, 0, "məs: Dövlət Qulluğu · Məntiq") + fld("Müəllif / Müəllim", "author", b.author) + fld("Təşkilat / Mərkəz", "org", b.org) + fld("İl", "year", b.year, 0, "2026") +
      '<label class="f"><span>Ön söz (boş qalsa göstərilmir)</span><textarea class="in" rows="7" data-bf="preface">' + esc(b.preface || "") + "</textarea></label></div>" +
      '<div class="col">' + imgBox(b, "coverFront", "Ön üz qabığı (A4 şəkli)") + imgBox(b, "coverBack", "Arxa üz qabığı (istəyə görə)") +
      '<label class="chk"><input type="checkbox" data-bf="coverAuto"' + (b.coverAuto !== false ? " checked" : "") + "> Şəkil yoxdursa avtomatik üz qabığı düzəlt</label></div>" +
      '<div class="col"><h4>Səhifə düzəni</h4>' +
      '<label class="f"><span>Sütun sayı</span><select class="in" data-sf="columns"><option value="2"' + (+s.columns === 2 ? " selected" : "") + '>2 sütun</option><option value="1"' + (+s.columns === 1 ? " selected" : "") + ">1 sütun</option></select></label>" +
      '<label class="f"><span>Şrift ölçüsü (pt)</span><input class="in" type="number" min="7" max="16" step="0.5" data-sf="fontSize" value="' + esc(s.fontSize) + '"></label>' +
      '<label class="f"><span>Variantların düzülüşü</span><select class="in" data-sf="optLayout"><option value="auto"' + (s.optLayout === "auto" ? " selected" : "") + '>Avtomatik (qısalar yan-yana)</option><option value="col"' + (s.optLayout === "col" ? " selected" : "") + '>Hər zaman alt-alta</option><option value="grid"' + (s.optLayout === "grid" ? " selected" : "") + ">2 sütunlu şəbəkə</option></select></label>" +
      '<label class="f"><span>Əsas rəng</span><input class="in" type="color" data-sf="accent" value="' + esc(s.accent) + '"></label>' +
      '<label class="f"><span>Səhifə altlığı mətni (boş = kitab adı)</span><input class="in" data-sf="footerText" value="' + esc(s.footerText) + '"></label>' +
      chk("showToc", "Mündəricat göstər") + chk("showKey", "Cavab açarı göstər (kitabın sonunda)") + chk("showExplain", "İzahlı cavablar göstər") + chk("newPagePerSection", "Hər mövzu yeni səhifədən başlasın") + "</div></div>";
  }
  function tabPreview() {
    return '<div class="bar"><button class="btn' + (S.prev === "quick" ? " pri" : "") + '" data-act="prev" data-p="quick">Sürətli önizləmə</button><button class="btn' + (S.prev === "pdf" ? " pri" : "") + '" data-act="prev" data-p="pdf">Səhifələrlə (PDF)</button><span class="info" id="pinfo"></span></div><iframe id="pv" class="pv"></iframe>';
  }
  function runPreview() {
    var b = book(), fr = $("pv"); if (!b || !fr) return;
    if (S.prev === "quick") { fr.removeAttribute("src"); fr.srcdoc = B.screenHtml(b, S.bank); $("pinfo").textContent = "Sürətli görünüş — səhifə kəsimləri yalnız PDF-də dəqiq görünür."; return; }
    $("pinfo").textContent = "PDF hazırlanır…";
    var pp = B.pdfParts(b, S.bank);
    api.previewPdf({ parts: pp.parts }).then(function (r) {
      if (r.error) { $("pinfo").textContent = "Xəta: " + r.error; return; }
      fr.removeAttribute("srcdoc"); fr.src = r.url + "#toolbar=1&view=FitH&t=" + Date.now(); $("pinfo").textContent = "Dəqiq səhifələnmiş görünüş.";
    });
  }

  function viewSettings() {
    return '<div class="head"><div><h1>Ayarlar & ehtiyat nüsxə</h1><p>Məlumatlar bu kompüterdə saxlanır. Vaxtaşırı ehtiyat nüsxə götürün.</p></div></div>' +
      '<div class="panel"><p>Məlumat qovluğu: <code id="dd">…</code></p><div class="row"><button class="btn" data-act="opendir">Qovluğu aç</button><button class="btn pri" data-act="backup">Tam ehtiyat nüsxə (JSON)</button><button class="btn" data-act="restore">Ehtiyat nüsxədən bərpa et</button><button class="btn" data-act="expbank">Yalnız sual bankını ixrac et</button></div>' +
      '<p class="info" style="margin-top:14px">Bank: ' + S.bank.length + " sual · Kitab: " + S.books.length + "</p></div>";
  }

  /* ---------- sual redaktoru ---------- */
  function editQ(id) {
    var q = id ? S.bank.filter(function (x) { return x.id === id; })[0] : null;
    q = q ? JSON.parse(JSON.stringify(q)) : { id: uid(), subject: "", text: "", textImg: "", options: [0, 1, 2, 3, 4].map(function (i) { return { label: "ABCDE"[i], text: "", img: "" }; }), correct: "", explanation: "", type: "choice" };
    var subs = Object.keys(subjects());
    function optsHtml() {
      return q.options.map(function (o, i) {
        return '<div class="orow"><b>' + (q.type === "open" ? i + 1 : "ABCDEF"[i]) + ')</b><textarea class="in" rows="1" data-oi="' + i + '">' + esc(o.text) + '</textarea><button class="btn sm" data-oimg="' + i + '">' + (o.img ? "🖼 ✓" : "🖼") + "</button></div>";
      }).join("");
    }
    var ov = modal({
      title: id ? "Sualı redaktə et" : "Yeni sual", wide: true,
      body: '<div class="g2"><label class="f"><span>Mövzu</span><input class="in" id="eq-subj" list="eq-sl" value="' + esc(q.subject) + '"><datalist id="eq-sl">' + subs.map(function (s) { return '<option value="' + esc(s) + '">'; }).join("") + '</datalist></label>' +
        '<label class="f"><span>Tip</span><select class="in" id="eq-type"><option value="choice">Test (A–E)</option><option value="open">Açıq (rəqəmli variantlar)</option></select></label></div>' +
        '<label class="f"><span>Sual mətni</span><textarea class="in" id="eq-text" rows="5">' + esc(q.text) + '</textarea></label><div class="row"><button class="btn sm" id="eq-img">🖼 Sual şəkli</button><span id="eq-imgs" class="info">' + (q.textImg ? "şəkil əlavə olunub" : "") + '</span>' + (q.textImg ? '<button class="btn sm danger" id="eq-imgx">Şəkli sil</button>' : "") + '</div>' +
        '<div class="f"><span>Variantlar</span><div id="eq-opts">' + optsHtml() + '</div><div class="row"><button class="btn sm" id="eq-addo">＋ Variant</button><button class="btn sm" id="eq-delo">− Variant</button></div></div>' +
        '<div class="g2"><label class="f"><span>Düzgün cavab (A, B… və ya açıq tipdə mətn)</span><input class="in" id="eq-corr" value="' + esc(q.correct) + '"></label></div>' +
        '<label class="f"><span>İzah (istəyə görə)</span><textarea class="in" id="eq-exp" rows="2">' + esc(q.explanation) + "</textarea></label>",
      buttons: [{ t: "Ləğv et", cls: "ghost" }, { t: "Yadda saxla", cls: "pri", fn: function (o) {
        q.subject = o.querySelector("#eq-subj").value.trim(); q.type = o.querySelector("#eq-type").value; q.text = o.querySelector("#eq-text").value; q.explanation = o.querySelector("#eq-exp").value;
        o.querySelectorAll("[data-oi]").forEach(function (t) { q.options[+t.dataset.oi].text = t.value; });
        q.options.forEach(function (op, i) { op.label = q.type === "open" ? String(i + 1) : "ABCDEF"[i]; });
        var c = o.querySelector("#eq-corr").value.trim(); q.correct = q.type === "open" ? c : c.toUpperCase().charAt(0);
        if (!B.plain(q.text) && !q.textImg) { toast("Sual mətni boşdur", 1); return false; }
        if (q.type !== "open" && q.correct && "ABCDEF".indexOf(q.correct) >= q.options.length) { toast("Düzgün cavab variantlar arasında deyil", 1); return false; }
        var idx = -1; S.bank.forEach(function (x, i) { if (x.id === q.id) idx = i; });
        if (idx > -1) S.bank[idx] = q; else S.bank.unshift(q);
        save("bank"); render();
      } }],
      init: function (o) {
        o.querySelector("#eq-type").value = q.type || "choice";
        function redraw() { o.querySelectorAll("[data-oi]").forEach(function (t) { q.options[+t.dataset.oi].text = t.value; }); o.querySelector("#eq-opts").innerHTML = optsHtml(); }
        o.querySelector("#eq-type").onchange = function () { q.type = this.value; redraw(); };
        o.querySelector("#eq-addo").onclick = function () { if (q.options.length < 6) { q.options.push({ label: "ABCDEF"[q.options.length], text: "", img: "" }); redraw(); } };
        o.querySelector("#eq-delo").onclick = function () { if (q.options.length > 2) { q.options.pop(); redraw(); } };
        o.querySelector("#eq-img").onclick = function () { api.openImage().then(function (d) { if (d) { q.textImg = d; o.querySelector("#eq-imgs").textContent = "şəkil əlavə olunub"; } }); };
        var ix = o.querySelector("#eq-imgx"); if (ix) ix.onclick = function () { q.textImg = ""; o.querySelector("#eq-imgs").textContent = "şəkil silindi"; };
        o.querySelector("#eq-opts").onclick = function (e) {
          var bt = e.target.closest("[data-oimg]"); if (!bt) return; var i = +bt.dataset.oimg;
          if (q.options[i].img) { q.options[i].img = ""; bt.textContent = "🖼"; return; }
          api.openImage().then(function (d) { if (d) { q.options[i].img = d; bt.textContent = "🖼 ✓"; } });
        };
      }
    });
    return ov;
  }

  /* ---------- idxal pəncərələri ---------- */
  function impJson() {
    api.openJson().then(function (r) {
      if (!r) return; if (r.error) return toast(r.error, 1);
      var arr = Array.isArray(r.data) ? r.data : (r.data.questions || r.data.suallar || r.data.bank || []);
      var list = arr.map(normQ).filter(Boolean);
      if (!list.length) return toast("Etibarlı sual tapılmadı", 1);
      var res = addToBank(list); render();
      toast(res.add + " sual idxal edildi" + (res.dup ? " · " + res.dup + " təkrar keçildi" : ""));
    });
  }
  function impFb() {
    var rows = [];
    modal({
      title: "Firebase-dən sual idxalı (DQ Platform)", wide: true,
      body: '<p class="info">Sınaq nömrəsini yazın — həmin sınağın bütün kateqoriyalarının (BA/BB/AC) sualları gətirilir.</p><div class="row"><input class="in" id="fb-ex" type="number" min="1" placeholder="Sınaq №" style="width:130px"><select class="in" id="fb-cat"><option value="">Bütün kateqoriyalar</option><option>BA</option><option>BB</option><option>AC</option></select><button class="btn pri" id="fb-go">Gətir</button></div><div id="fb-res" class="info" style="margin-top:10px"></div>',
      buttons: [{ t: "Bağla", cls: "ghost" }, { t: "Banka əlavə et", cls: "pri", fn: function () {
        if (!rows.length) { toast("Əvvəlcə «Gətir» basın", 1); return false; }
        var list = rows.map(fromFb).filter(Boolean), res = addToBank(list); render();
        toast(res.add + " sual banka əlavə olundu" + (res.dup ? " · " + res.dup + " təkrar keçildi" : ""));
      } }],
      init: function (o) {
        o.querySelector("#fb-go").onclick = function () {
          var ex = o.querySelector("#fb-ex").value.trim(), cat = o.querySelector("#fb-cat").value; if (!ex) return toast("Sınaq nömrəsi yazın", 1);
          var out = o.querySelector("#fb-res"); out.textContent = "Yüklənir…";
          api.fbQuestions({ exam: ex }).then(function (r) {
            if (r.error) { out.textContent = "Xəta: " + r.error; return; }
            rows = r.rows.filter(function (x) { return !cat || String(x.category || "").toUpperCase() === cat; }).sort(function (a, b) { return (+a.q_number || 0) - (+b.q_number || 0); });
            var by = {}; rows.forEach(function (x) { var k = (x.category || "?") + " · " + (x.subject || "mövzusuz"); by[k] = (by[k] || 0) + 1; });
            out.innerHTML = "<b>" + rows.length + " sual tapıldı</b><br>" + Object.keys(by).map(function (k) { return esc(k) + ": " + by[k]; }).join("<br>");
          });
        };
      }
    });
  }
  function impText() {
    modal({
      title: "Mətndən sual əlavə et", wide: true,
      body: '<p class="info">Word / WhatsApp-dan kopyaladığınız suallar. Nömrələnmiş çoxlu sual da olar: <code>1. Sual…  A) …  B) …  Cavab: B</code></p><label class="f"><span>Mövzu (hamısına tətbiq olunur)</span><input class="in" id="it-subj"></label><textarea class="in" id="it-raw" rows="12" placeholder="Mətni bura yapışdırın"></textarea><div id="it-res" class="info"></div>',
      buttons: [{ t: "Ləğv et", cls: "ghost" }, { t: "Banka əlavə et", cls: "pri", fn: function (o) {
        var list = parseText(o.querySelector("#it-raw").value), sj = o.querySelector("#it-subj").value.trim();
        if (!list.length) { toast("Sual tapılmadı: variantlar A) B) C) D) formatında olmalıdır", 1); return false; }
        list.forEach(function (q) { q.subject = sj; });
        var res = addToBank(list); render(); toast(res.add + " sual əlavə olundu" + (res.dup ? " · " + res.dup + " təkrar keçildi" : ""));
      } }],
      init: function (o) { o.querySelector("#it-raw").oninput = function () { var n = parseText(this.value).length; o.querySelector("#it-res").textContent = n ? n + " sual tanındı" : ""; }; }
    });
  }

  /* ---------- kitaba əlavə et ---------- */
  function addIds(b, ids, secIndex) {
    var by = {}; S.bank.forEach(function (q) { by[q.id] = q; });
    var have = {}; b.sections.forEach(function (s) { s.qids.forEach(function (i) { have[i] = 1; }); });
    var add = 0;
    ids.forEach(function (id) {
      if (have[id] || !by[id]) return;
      var si = secIndex;
      if (si === undefined || si === null) {
        var t = by[id].subject || "Ümumi"; si = -1;
        b.sections.forEach(function (s, i) { if (si < 0 && s.title === t) si = i; });
        if (si < 0) { b.sections.push({ id: uid(), title: t, qids: [] }); si = b.sections.length - 1; }
      }
      b.sections[si].qids.push(id); have[id] = 1; add++;
    });
    touch(b); return add;
  }
  function addToBookDialog() {
    var ids = Object.keys(S.sel); if (!ids.length) return;
    modal({
      title: "Kitaba əlavə et", body: '<p class="info">' + ids.length + ' sual seçilib. Suallar mövzularına görə bölmələrə düzüləcək (olmayan bölmə avtomatik yaranır).</p><label class="f"><span>Kitab</span><select class="in" id="ab-b">' + S.books.map(function (b) { return '<option value="' + b.id + '">' + esc(b.title) + "</option>"; }).join("") + '<option value="__new">＋ Yeni kitab yarat…</option></select></label><label class="f" id="ab-nw" style="display:none"><span>Yeni kitabın adı</span><input class="in" id="ab-name" value="Yeni test kitabı"></label>',
      buttons: [{ t: "Ləğv et", cls: "ghost" }, { t: "Əlavə et", cls: "pri", fn: function (o) {
        var v = o.querySelector("#ab-b").value, b;
        if (v === "__new") { b = newBook(o.querySelector("#ab-name").value.trim() || "Yeni test kitabı"); }
        else b = S.books.filter(function (x) { return x.id === v; })[0];
        if (!b) return;
        var n = addIds(b, ids, null); S.sel = {}; toast(n + " sual «" + b.title + "» kitabına əlavə olundu"); render();
      } }],
      init: function (o) { var s = o.querySelector("#ab-b"), nw = o.querySelector("#ab-nw"); function ch() { nw.style.display = s.value === "__new" ? "" : "none"; } s.onchange = ch; if (!S.books.length) { s.value = "__new"; } ch(); }
    });
  }
  function pickDialog(si) {
    var b = book(), have = {}; b.sections.forEach(function (s) { s.qids.forEach(function (i) { have[i] = 1; }); });
    var avail = S.bank.filter(function (q) { return !have[q.id]; }), chosen = {};
    var subs = {}; avail.forEach(function (q) { if (q.subject) subs[q.subject] = 1; });
    modal({
      title: "Banka-dan sual seç → " + b.sections[si].title, wide: true,
      body: '<div class="row"><input class="in grow" id="pk-q" placeholder="Axtar…"><select class="in" id="pk-s"><option value="">Bütün mövzular</option>' + Object.keys(subs).sort().map(function (k) { return '<option value="' + esc(k) + '">' + esc(k) + "</option>"; }).join("") + '</select><button class="btn sm" id="pk-all">Görünənləri seç</button></div><div class="info" id="pk-n"></div><div class="list pk" id="pk-l"></div>',
      buttons: [{ t: "Ləğv et", cls: "ghost" }, { t: "Seçilənləri əlavə et", cls: "pri", fn: function () { var ids = Object.keys(chosen); if (!ids.length) return false; var n = addIds(b, ids, si); toast(n + " sual əlavə olundu"); render(); } }],
      init: function (o) {
        function cur() { var q = o.querySelector("#pk-q").value.trim().toLowerCase(), s = o.querySelector("#pk-s").value; return avail.filter(function (x) { return (!s || x.subject === s) && (!q || (B.plain(x.text) + " " + (x.subject || "")).toLowerCase().indexOf(q) > -1); }); }
        function draw() {
          var l = cur(); o.querySelector("#pk-n").textContent = l.length + " sual · " + Object.keys(chosen).length + " seçildi";
          o.querySelector("#pk-l").innerHTML = l.slice(0, 200).map(function (q) { return '<label class="row-q' + (chosen[q.id] ? " sel" : "") + '"><input type="checkbox" data-id="' + q.id + '"' + (chosen[q.id] ? " checked" : "") + '><div class="qb"><div class="qm">' + (q.subject ? '<span class="tag">' + esc(q.subject) + "</span>" : "") + '</div><div class="qp">' + esc(B.plain(q.text).slice(0, 160) || "(şəkilli sual)") + "</div></div></label>"; }).join("");
        }
        o.querySelector("#pk-q").oninput = draw; o.querySelector("#pk-s").onchange = draw;
        o.querySelector("#pk-all").onclick = function () { cur().forEach(function (q) { chosen[q.id] = 1; }); draw(); };
        o.querySelector("#pk-l").onchange = function (e) { var id = e.target.dataset.id; if (!id) return; if (e.target.checked) chosen[id] = 1; else delete chosen[id]; draw(); };
        draw();
      }
    });
  }
  function newBook(title) {
    var b = { id: uid(), title: title, subtitle: "", author: "", org: "", year: String(new Date().getFullYear()), preface: "", coverFront: "", coverBack: "", coverAuto: true, settings: {}, sections: [], created: now(), updated: now() };
    S.books.push(b); save("books"); return b;
  }

  /* ---------- ixrac ---------- */
  function exportPdf() {
    var b = book(), pp = B.pdfParts(b, S.bank);
    if (!pp.total) return toast("Kitabda sual yoxdur", 1);
    toast("PDF hazırlanır… (böyük kitablar bir neçə dəqiqə çəkə bilər)");
    api.exportPdf({ parts: pp.parts, name: (b.title || "kitab").replace(/[\\/:*?"<>|]+/g, " ").trim() }).then(function (r) {
      if (r.canceled) return; if (r.error) return toast("PDF xətası: " + r.error, 1); toast("PDF yadda saxlanıldı");
    });
  }
  function exportDocx() {
    var b = book(); if (!B.layout(b, S.bank).total) return toast("Kitabda sual yoxdur", 1);
    toast("Word faylı hazırlanır…");
    B.docModel(b, S.bank).then(function (m) { return api.exportDocx({ model: m, name: (b.title || "kitab").replace(/[\\/:*?"<>|]+/g, " ").trim() }); }).then(function (r) {
      if (r.canceled) return; if (r.error) return toast("Word xətası: " + r.error, 1); toast("Word faylı yadda saxlanıldı");
    });
  }

  /* ---------- hadisələr ---------- */
  document.addEventListener("click", function (e) {
    var t = e.target.closest("[data-act]"); if (!t) return;
    var a = t.dataset.act, b = book(), si = +t.dataset.si, qi = +t.dataset.qi;
    if (t.tagName === "A") e.preventDefault();
    if (a === "view") { S.view = t.dataset.v; render(); if (S.view === "settings") api.dataDir().then(function (d) { var x = $("dd"); if (x) x.textContent = d; }); }
    else if (a === "newbook") promptBox("Yeni kitabın adı", "Yeni test kitabı", function (v) { var nb = newBook(v); S.bookId = nb.id; S.view = "book"; S.tab = "content"; render(); });
    else if (a === "openbook") { S.bookId = t.dataset.id; S.view = "book"; S.tab = "content"; render(); }
    else if (a === "dupbook") { var o = S.books.filter(function (x) { return x.id === t.dataset.id; })[0], c = JSON.parse(JSON.stringify(o)); c.id = uid(); c.title += " (kopya)"; c.created = c.updated = now(); c.sections.forEach(function (s) { s.id = uid(); }); S.books.push(c); save("books"); render(); toast("Kopya yaradıldı"); }
    else if (a === "delbook") confirmBox("Bu kitab silinsin? (Suallar bankda qalır)", function () { S.books = S.books.filter(function (x) { return x.id !== t.dataset.id; }); save("books"); render(); });
    else if (a === "tab") { S.tab = t.dataset.t; render(); }
    else if (a === "prev") { S.prev = t.dataset.p; render(); }
    else if (a === "addsec") promptBox("Mövzunun adı", "", function (v) { b.sections.push({ id: uid(), title: v, qids: [] }); touch(b); render(); });
    else if (a === "delsec") confirmBox("Mövzu və onun sual siyahısı kitabdan çıxarılsın? (Suallar bankda qalır)", function () { b.sections.splice(si, 1); touch(b); render(); });
    else if (a === "secup" && si > 0) { var x = b.sections.splice(si, 1)[0]; b.sections.splice(si - 1, 0, x); touch(b); render(); }
    else if (a === "secdn" && si < b.sections.length - 1) { var y = b.sections.splice(si, 1)[0]; b.sections.splice(si + 1, 0, y); touch(b); render(); }
    else if (a === "pick") pickDialog(si);
    else if (a === "rmq") { b.sections[si].qids.splice(qi, 1); touch(b); render(); }
    else if (a === "qup" && qi > 0) { var q1 = b.sections[si].qids; q1.splice(qi - 1, 0, q1.splice(qi, 1)[0]); touch(b); render(); }
    else if (a === "qdn" && qi < b.sections[si].qids.length - 1) { var q2 = b.sections[si].qids; q2.splice(qi + 1, 0, q2.splice(qi, 1)[0]); touch(b); render(); }
    else if (a === "pickimg") api.openImage().then(function (d) { if (d) { b[t.dataset.k] = d; touch(b); render(); } });
    else if (a === "rmimg") { b[t.dataset.k] = ""; touch(b); render(); }
    else if (a === "expdf") exportPdf();
    else if (a === "exdocx") exportDocx();
    else if (a === "newq") editQ(null);
    else if (a === "editq") editQ(t.dataset.id);
    else if (a === "delq") confirmBox("Bu sual bankdan silinsin? Kitablardan da çıxarılacaq.", function () { S.bank = S.bank.filter(function (x) { return x.id !== t.dataset.id; }); delete S.sel[t.dataset.id]; save("bank"); render(); });
    else if (a === "sel") { if (t.checked) S.sel[t.dataset.id] = 1; else delete S.sel[t.dataset.id]; render(); }
    else if (a === "selall") { bankFiltered().forEach(function (q) { S.sel[q.id] = 1; }); render(); }
    else if (a === "selnone") { S.sel = {}; render(); }
    else if (a === "more") { S.limit += 200; render(); }
    else if (a === "delsel") { var n = Object.keys(S.sel).length; confirmBox(n + " sual bankdan silinsin?", function () { S.bank = S.bank.filter(function (x) { return !S.sel[x.id]; }); S.sel = {}; save("bank"); render(); }); }
    else if (a === "addtobook") addToBookDialog();
    else if (a === "impjson") impJson();
    else if (a === "impfb") impFb();
    else if (a === "imptext") impText();
    else if (a === "opendir") api.openDataDir();
    else if (a === "expbank") api.saveJson({ name: "kitabpro-sual-bankı", data: S.bank });
    else if (a === "backup") api.saveJson({ name: "kitabpro-ehtiyat-" + new Date().toISOString().slice(0, 10), data: { app: "kitabpro", bank: S.bank, books: S.books } });
    else if (a === "restore") api.openJson().then(function (r) {
      if (!r) return; if (r.error) return toast(r.error, 1);
      var d = r.data; if (!d || !Array.isArray(d.bank) || !Array.isArray(d.books)) return toast("Bu, KitabPro ehtiyat faylı deyil", 1);
      confirmBox("Mövcud bank və kitablar bu fayldakılarla əvəz olunsun?", function () { S.bank = d.bank; S.books = d.books; save("bank"); save("books"); render(); toast("Bərpa olundu"); });
    });
  });
  document.addEventListener("change", function (e) {
    var t = e.target, b = book();
    if (t.id === "bs") { S.subj = t.value; S.limit = 150; render(); return; }
    if (t.dataset.act === "moveq" && t.value !== "") {
      var si = +t.dataset.si, qi = +t.dataset.qi, id = b.sections[si].qids.splice(qi, 1)[0]; b.sections[+t.value].qids.push(id); touch(b); render(); return;
    }
    if (t.dataset.sf && b) { var k = t.dataset.sf; b.settings = b.settings || {}; b.settings[k] = t.type === "checkbox" ? t.checked : (t.type === "number" ? +t.value : (k === "columns" ? +t.value : t.value)); touch(b); }
    if (t.dataset.bf === "coverAuto" && b) { b.coverAuto = t.checked; touch(b); }
  });
  document.addEventListener("input", function (e) {
    var t = e.target, b = book();
    if (t.id === "bq") { S.q = t.value; S.limit = 150; var pos = t.selectionStart; render(); var n = $("bq"); if (n) { n.focus(); n.setSelectionRange(pos, pos); } return; }
    if (t.dataset.bf && t.dataset.bf !== "coverAuto" && b) { b[t.dataset.bf] = t.value; touch(b); }
    if (t.dataset.act === "sectitle" && b) { b.sections[+t.dataset.si].title = t.value; touch(b); }
  });

  /* ---------- başlanğıc ---------- */
  Promise.all([api.load("bank"), api.load("books")]).then(function (r) {
    S.bank = Array.isArray(r[0]) ? r[0] : []; S.books = Array.isArray(r[1]) ? r[1] : [];
    render();
  });
  window.__KP = { S: S, render: render, parseText: parseText, normQ: normQ };
})();
