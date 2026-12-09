/* KitabPro — Word (.docx) yaradıcı.  model → Buffer.
 * model: { title, subtitle, author, org, year, preface:[para], columns:1|2, fontSize,
 *          cover:{data,w,h}|null, showToc, toc:[{title,from,to,count}],
 *          sections:[{title, questions:[{n, paras:[[run]], imgs:[img], options:[{label, paras, imgs}] }]}],
 *          showKey, key:[{n, a}] }
 *   run: {t, b, i, u, sup, sub};  img: {data:'data:image/png;base64,...', w, h}   (şəkillər artıq PNG-dir)
 */
const {
  Document, Packer, Paragraph, TextRun, ImageRun, AlignmentType, Footer, PageNumber,
  Table, TableRow, TableCell, WidthType, BorderStyle, HeadingLevel
} = require("docx");

const HALF = (pt) => Math.round(pt * 2);

function runsOf(paraRuns, size, extra) {
  return (paraRuns || []).map((r) => new TextRun({
    text: r.t, bold: !!r.b || !!(extra && extra.bold), italics: !!r.i, underline: r.u ? {} : undefined,
    superScript: !!r.sup, subScript: !!r.sub, size: HALF(size), font: "Calibri",
    color: extra && extra.color
  }));
}
function imgRun(img, maxW) {
  const m = /^data:image\/(png|jpe?g|gif|bmp);base64,(.+)$/i.exec(img.data || "");
  if (!m) return null;
  const type = /jpe?g/i.test(m[1]) ? "jpg" : m[1].toLowerCase();
  let w = img.w || 300, h = img.h || 200;
  const k = Math.min(1, maxW / w); w = Math.max(8, Math.round(w * k)); h = Math.max(8, Math.round(h * k));
  return new ImageRun({ type, data: Buffer.from(m[2], "base64"), transformation: { width: w, height: h } });
}
function imgPara(img, maxW, indent) {
  const r = imgRun(img, maxW); if (!r) return null;
  return new Paragraph({ children: [r], spacing: { before: 40, after: 60 }, indent: indent ? { left: indent } : undefined });
}

function buildDocx(model) {
  const fs = +model.fontSize || 10;
  const two = +model.columns === 2;
  const maxImgW = two ? 250 : 520;              /* piksel (≈ sütun eni) */
  const pageProps = (extra) => ({
    page: { size: { width: 11906, height: 16838 }, margin: { top: 850, bottom: 850, left: 850, right: 850 } },
    ...(extra || {})
  });
  const sections = [];

  /* 1) üz qabığı */
  const cov = [];
  if (model.cover) {
    const p = imgPara(model.cover, 560); if (p) { p.root && 0; cov.push(p); }
  }
  if (!model.cover || model.title) {
    cov.push(new Paragraph({ spacing: { before: model.cover ? 200 : 3200 }, alignment: AlignmentType.CENTER,
      children: [new TextRun({ text: model.title || "Test kitabı", bold: true, size: 64, font: "Calibri", color: "0B3D91" })] }));
    if (model.subtitle) cov.push(new Paragraph({ alignment: AlignmentType.CENTER, spacing: { before: 200 },
      children: [new TextRun({ text: model.subtitle, size: 32, font: "Calibri", color: "444444" })] }));
    if (model.author) cov.push(new Paragraph({ alignment: AlignmentType.CENTER, spacing: { before: 900 },
      children: [new TextRun({ text: model.author, size: 28, font: "Calibri" })] }));
    if (model.org) cov.push(new Paragraph({ alignment: AlignmentType.CENTER, spacing: { before: 100 },
      children: [new TextRun({ text: model.org, size: 24, font: "Calibri", color: "666666" })] }));
    if (model.year) cov.push(new Paragraph({ alignment: AlignmentType.CENTER, spacing: { before: 100 },
      children: [new TextRun({ text: String(model.year), size: 24, font: "Calibri", color: "666666" })] }));
  }
  sections.push({ properties: pageProps(), children: cov });

  /* 2) ön söz + mündəricat */
  const front = [];
  if (model.preface && model.preface.length) {
    front.push(new Paragraph({ heading: HeadingLevel.HEADING_1, spacing: { after: 200 }, children: [new TextRun({ text: "Ön söz", bold: true, size: 40, font: "Calibri", color: "0B3D91" })] }));
    model.preface.forEach((pr) => front.push(new Paragraph({ spacing: { after: 120 }, children: runsOf(pr, fs + 1) })));
  }
  if (model.showToc && model.toc && model.toc.length) {
    front.push(new Paragraph({ heading: HeadingLevel.HEADING_1, spacing: { before: 300, after: 200 }, children: [new TextRun({ text: "Mündəricat", bold: true, size: 40, font: "Calibri", color: "0B3D91" })] }));
    model.toc.forEach((t) => front.push(new Paragraph({ spacing: { after: 80 }, children: [
      new TextRun({ text: t.title, size: HALF(fs + 2), font: "Calibri", bold: true }),
      new TextRun({ text: "   —  № " + t.from + "–" + t.to + "  (" + t.count + " sual)", size: HALF(fs + 1), font: "Calibri", color: "666666" })
    ] })));
  }
  if (front.length) sections.push({ properties: pageProps(), children: front });

  /* 3) mətn — 1 və ya 2 sütun */
  const body = [];
  (model.sections || []).forEach((s) => {
    body.push(new Paragraph({ heading: HeadingLevel.HEADING_2, keepNext: true, spacing: { before: 240, after: 120 },
      border: { bottom: { style: BorderStyle.SINGLE, size: 6, color: "0B3D91", space: 2 } },
      children: [new TextRun({ text: s.title, bold: true, size: HALF(fs + 3), font: "Calibri", color: "0B3D91" })] }));
    s.questions.forEach((q) => {
      const first = (q.paras && q.paras[0]) || [];
      body.push(new Paragraph({ keepNext: true, spacing: { before: 100, after: 40 }, children: [
        new TextRun({ text: q.n + ". ", bold: true, size: HALF(fs), font: "Calibri" }), ...runsOf(first, fs)
      ] }));
      (q.paras || []).slice(1).forEach((pr) => body.push(new Paragraph({ keepNext: true, spacing: { after: 40 }, children: runsOf(pr, fs) })));
      (q.imgs || []).forEach((im) => { const p = imgPara(im, maxImgW); if (p) body.push(p); });
      (q.options || []).forEach((o) => {
        const fr = (o.paras && o.paras[0]) || [];
        body.push(new Paragraph({ indent: { left: 280 }, spacing: { after: 20 }, children: [
          new TextRun({ text: o.label + ") ", bold: true, size: HALF(fs), font: "Calibri" }), ...runsOf(fr, fs)
        ] }));
        (o.paras || []).slice(1).forEach((pr) => body.push(new Paragraph({ indent: { left: 280 }, children: runsOf(pr, fs) })));
        (o.imgs || []).forEach((im) => { const p = imgPara(im, maxImgW - 20, 280); if (p) body.push(p); });
      });
    });
  });
  if (body.length) {
    sections.push({
      properties: pageProps(two ? { column: { count: 2, space: 454, separator: true } } : {}),
      footers: { default: new Footer({ children: [new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ children: [PageNumber.CURRENT], size: 18, font: "Calibri", color: "666666" })] })] }) },
      children: body
    });
  }

  /* 4) cavab açarı */
  if (model.showKey && model.key && model.key.length) {
    const cols = 6, rows = [];
    const none = { style: BorderStyle.SINGLE, size: 4, color: "CCCCCC" };
    const borders = { top: none, bottom: none, left: none, right: none };
    for (let i = 0; i < model.key.length; i += cols) {
      const cells = [];
      for (let j = 0; j < cols; j++) {
        const k = model.key[i + j];
        cells.push(new TableCell({ borders, width: { size: 100 / cols, type: WidthType.PERCENTAGE },
          children: [new Paragraph({ alignment: AlignmentType.CENTER, children: k ? [
            new TextRun({ text: k.n + " – ", size: HALF(fs), font: "Calibri", color: "666666" }),
            new TextRun({ text: String(k.a || "—"), bold: true, size: HALF(fs), font: "Calibri" })
          ] : [] })] }));
      }
      rows.push(new TableRow({ children: cells }));
    }
    sections.push({ properties: pageProps(), children: [
      new Paragraph({ heading: HeadingLevel.HEADING_1, spacing: { after: 200 }, children: [new TextRun({ text: "Cavab açarı", bold: true, size: 40, font: "Calibri", color: "0B3D91" })] }),
      new Table({ width: { size: 100, type: WidthType.PERCENTAGE }, rows })
    ] });
  }

  const doc = new Document({
    creator: model.author || "KitabPro", title: model.title || "Test kitabı",
    styles: { default: { document: { run: { font: "Calibri", size: HALF(fs) } } } },
    sections
  });
  return Packer.toBuffer(doc);
}
module.exports = { buildDocx };
