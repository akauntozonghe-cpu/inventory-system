import JsBarcode from "jsbarcode";
import {sortPrintLabels} from "./print-order";

export type LabelProfile = "STANDARD" | "COMPACT";
export type LabelScale = 0.8 | 1;
export const escapeLabelText = (value: string) => value.replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[char]!));

/** GS1 Japan: X=0.33mm, JAN-13 37.29×25.93mm, JAN-8 26.73×21.31mm at 100%. */
export function barcodeLabel(value: string, scale: LabelScale = 0.8, profile: LabelProfile = "STANDARD") {
  if (scale !== 0.8 && scale !== 1) throw new Error("印刷倍率は80%または100%を選択してください。");
  const ean = /^\d{13}$/.test(value) ? "EAN13" : /^\d{8}$/.test(value) ? "EAN8" : null;
  if (!ean && !/^SYS-[A-Z0-9-]+$/.test(value)) throw new Error(`コード「${value || "入力なし"}」は${value.length}文字です。商品に印字された8桁または13桁の数字を確認してください。桁を勝手に追加・省略せず、JANがない商品はシステムJANを発行してください。`);
  const encoded: { encodings?: Array<{ data: string }> } = {};
  try { JsBarcode(encoded, value, { format: ean ?? "CODE128", displayValue: false, flat: true }); }
  catch { throw new Error(`コード「${value}」の検査数字が正しくありません。商品情報を修正してください。`); }
  const bits = encoded.encodings?.map((entry) => entry.data).join("");
  if (!bits) throw new Error("バーコードを生成できませんでした。");
  const x = 0.33 * scale;
  const left = ean === "EAN13" ? 11 : ean === "EAN8" ? 7 : 10;
  const right = ean ? 7 : 10;
  const modules = left + bits.length + right;
  // GS1 Japan truncation guidance: JAN-13 bars >=9mm at 80%, >=11mm at 100%.
  // This compact profile is deliberately separate from the JIS standard dimensions.
  const compact = profile === "COMPACT" && ean === "EAN13";
  const barHeight = compact ? (scale === 0.8 ? 9 : 11) / x : (ean === "EAN8" ? 18.23 : 22.85) / 0.33;
  const height = compact ? barHeight * x + 3.08 * scale : (ean === "EAN8" ? 21.31 : 25.93) * scale;
  const width = modules * x;
  const baseline = height / x - 2;
  const middle = ean === "EAN13" ? 45 : 31;
  const bars = [...bits].map((bit, index) => {
    const guard = ean && (index < 3 || (index >= middle && index < middle + 5) || index >= bits.length - 3);
    return bit === "1" ? `<rect x="${left + index}" y="0" width="1" height="${barHeight + (guard ? 5 : 0)}"/>` : "";
  }).join("");
  const digit = (text: string, position: number) => `<text x="${position}" y="${baseline}" text-anchor="middle">${text}</text>`;
  const humanReadable = ean === "EAN13"
    ? digit(value[0], left - 5) + [...value.slice(1, 7)].map((n, i) => digit(n, left + 6.5 + i * 7)).join("") + [...value.slice(7)].map((n, i) => digit(n, left + 53.5 + i * 7)).join("")
    : ean === "EAN8"
      ? [...value.slice(0, 4)].map((n, i) => digit(n, left + 6.5 + i * 7)).join("") + [...value.slice(4)].map((n, i) => digit(n, left + 39.5 + i * 7)).join("")
      : digit(value, modules / 2);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width.toFixed(3)}mm" height="${height.toFixed(3)}mm" viewBox="0 0 ${modules} ${height / x}" role="img" aria-label="${value}"><rect width="100%" height="100%" fill="white"/><g fill="black" shape-rendering="crispEdges">${bars}</g><g fill="black" font-family="Arial, sans-serif" font-size="8.3">${humanReadable}</g></svg>`;
  return { svg, bits, width, height, quietLeft: left * x, quietRight: right * x, moduleWidth: x, labelWidth: Math.ceil(width + 2), labelHeight: Math.ceil(height + 5) };
}

export function barcodePrintDocument(items: Array<{ name: string; barcode: string }>, layout: "A4" | "LABEL" = "A4", scale: LabelScale = 0.8, includeName = true, profile: LabelProfile = "STANDARD") {
  if (!items.length) throw new Error("印刷する商品を選択してください。");
  const ordered=sortPrintLabels(items,"BARCODE");
  const labels = ordered.map((item) => {try{return { ...barcodeLabel(item.barcode, scale, profile), name: item.name, code: item.barcode };}catch(error){throw new Error(`商品「${item.name}」：${error instanceof Error?error.message:"ラベルを作成できません。"}`);}});
  // The optional identification slip is not part of the product sticker.
  // Keep the encoded symbol at its original physical dimensions.
  const guideHeight=includeName?15:0;
  const stickerHeight=(label:typeof labels[number])=>Math.ceil(label.height+2);
  const labelHeight=(label:typeof labels[number])=>stickerHeight(label)+guideHeight;
  const pageWidth = layout === "A4" ? 194 : Math.max(...labels.map(label=>label.labelWidth));
  const pageHeight = layout === "A4" ? 281 : Math.max(...labels.map(labelHeight));
  const pages: string[][] = [[]];
  const render=(label:typeof labels[number],height:number)=>`<article class="label" style="width:${label.labelWidth}mm;height:${height}mm">${includeName ? `<div class="guide" aria-label="切り離す確認用部分"><strong class="guide-name">${escapeLabelText(label.name)}</strong><span class="guide-jan">${/^\d{8}$|^\d{13}$/.test(label.code)?"JAN":"システムコード"}：${escapeLabelText(label.code)}</span></div>` : ""}<div class="sticker" aria-label="商品へ貼るバーコード">${label.svg}</div></article>`;
  // Pack in natural reading order, using the tallest symbol in EACH row.
  // Previously a single tall barcode could make all rows unnecessarily tall.
  let row:typeof labels=[],rowWidth=0,rowHeight=0,pageUsed=0;
  const flushRow=()=>{
    if(!row.length)return;
    if(pageUsed+rowHeight>pageHeight){pages.push([]);pageUsed=0;}
    pages[pages.length-1].push(`<div class="label-row">${row.map(label=>render(label,rowHeight)).join("")}</div>`);
    pageUsed+=rowHeight;
    row=[];rowWidth=0;rowHeight=0;
  };
  for(const label of labels){
    if(label.labelWidth>pageWidth)throw new Error("このコードは用紙の幅を超えています。コードを確認してください。");
    if(layout==="LABEL"){
      if(pages[pages.length-1].length)pages.push([]);
      pages[pages.length-1].push(render(label,pageHeight));
      continue;
    }
    if(rowWidth+label.labelWidth>pageWidth)flushRow();
    row.push(label);
    rowWidth+=label.labelWidth;
    rowHeight=Math.max(rowHeight,labelHeight(label));
  }
  flushRow();
  return `<!doctype html><html lang="ja"><head><meta charset="utf-8"><title>商品バーコードラベル</title><style>
  @page { size:${layout === "A4" ? "A4 portrait" : `${pageWidth}mm ${pageHeight}mm`}; margin:${layout === "A4" ? "8mm" : "0"}; }
  *{box-sizing:border-box}body{margin:0;background:white;color:black;font-family:Arial,sans-serif}
  .sheet{display:flex;flex-direction:column;align-content:flex-start;gap:0;width:${pageWidth}mm;break-after:page}.sheet:last-child{break-after:auto}
  .label-row{display:flex;flex:none;break-inside:avoid}.label{flex:none;padding:1mm;break-inside:avoid;outline:0.1mm dashed #aaa;overflow:hidden}
  .guide{height:13mm;margin:0 0 2mm;padding:0 0 .5mm;border-bottom:.25mm dashed #444;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:.4mm;text-align:center;overflow:hidden}
  .guide-name{display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:3;max-height:9mm;font-size:7pt;line-height:3mm;overflow:hidden;overflow-wrap:anywhere}
  .guide-jan{font-family:monospace;font-size:6pt;line-height:2.5mm;white-space:nowrap}
  .sticker{display:flex;align-items:flex-start;justify-content:center;min-height:1mm}
  svg{display:block;margin:0 auto;max-width:none;flex:none}
  .instructions{padding:12px;font-size:14px;background:#f1f5f9;position:sticky;top:0}.sheet{margin:8mm auto;background:white}@media screen{body{background:#ddd}.sheet{min-height:${pageHeight}mm;box-shadow:0 1px 8px #999}}.instructions button{margin:8px;padding:8px}
  @media print{.instructions{display:none}.sheet{margin:0;box-shadow:none}body{print-color-adjust:exact;-webkit-print-color-adjust:exact}}
  </style></head><body><div class="instructions"><strong>${items.length}枚 ／ ${pages.length}ページ</strong><br>印刷倍率は「100%／実際のサイズ」、ヘッダーとフッター（日付・URL）はオフにしてください。「用紙に合わせる」で縮小しないでください。まず1枚を印刷して読み取りを確認してください。<button onclick="window.print()">印刷する</button></div>${pages.map((page) => `<main class="sheet">${page.join("")}</main>`).join("")}</body></html>`;
}
