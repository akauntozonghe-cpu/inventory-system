import { escapeLabelText } from "./barcode-label";
import {sortPrintLabels} from "./print-order";

export type MasterQrLabel={name:string;image:string;kind?:string;parentName?:string;displayName?:string};

/** Keep complete master identity separate from the QR payload and ordering. */
export function masterQrCaption(label:Pick<MasterQrLabel,"name"|"kind"|"parentName"|"displayName">){
  const kind=label.kind??"大分類";
  const separator=label.name.indexOf(" ／ ");
  const parent=kind==="小分類"?(label.parentName??(separator>=0?label.name.slice(0,separator):"")):"";
  const name=label.displayName??(kind==="小分類"&&separator>=0?label.name.slice(separator+3):label.name);
  return {kind,parent,name};
}
function fontSize(name:string){
  const length=Array.from(name).length;
  return length<=10?16:length<=20?13:length<=40?11:9;
}
function labelMarkup(label:MasterQrLabel){
  const {kind,parent,name}=masterQrCaption(label);
  return `<article class="label"><p class="kind">${escapeLabelText(kind)}</p><div class="identity">${parent?`<p class="parent">${escapeLabelText(parent)}</p>`:""}<h1 style="font-size:${fontSize(name)}pt">${escapeLabelText(name)}</h1></div><img src="${escapeLabelText(label.image)}" alt="${escapeLabelText(kind)}QR" /></article>`;
}
export function qrPrintDocument(labels: MasterQrLabel[]) {
  if (!labels.length) throw new Error("印刷するQRラベルを選択してください。");
  const ordered=sortPrintLabels(labels,"QR");
  // Keep the 50 mm symbol unchanged. Longer master names get more room,
  // not smaller QR codes or clipped text. 3 rows still fit A4 with 8 mm margins.
  const longNames=labels.some(label=>{
    const {parent,name}=masterQrCaption(label);
    return Array.from(name).length>20 || (parent.length>0&&(Array.from(name).length>10||Array.from(parent).length>16));
  });
  const height=longNames?90:70;
  const pages: string[] = [];
  for (let offset = 0; offset < ordered.length; offset += 9) {
    pages.push(`<main class="sheet">${ordered.slice(offset, offset + 9).map(labelMarkup).join("")}</main>`);
  }
  return `<!doctype html><html lang="ja"><head><meta charset="utf-8"><title>分類・保管場所QRラベル</title><style>
  @page{size:A4 portrait;margin:8mm}*{box-sizing:border-box}body{margin:0;color:#000;background:#fff;font-family:Arial,"Noto Sans JP",sans-serif}
  .sheet{display:grid;grid-template-columns:repeat(3,60mm);grid-auto-rows:${height}mm;gap:4mm;width:188mm;break-after:page}.sheet:last-child{break-after:auto}
  .label{width:60mm;height:${height}mm;padding:1mm;border:.15mm dashed #999;text-align:center;break-inside:avoid;display:flex;flex-direction:column;align-items:center}
  .kind{margin:0;width:100%;padding:.35mm 0;border:.35mm solid #111;font-size:9pt;font-weight:bold;line-height:3.5mm}
  .identity{flex:1;min-height:0;width:100%;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:.3mm;overflow-wrap:anywhere}
  .parent{margin:0;font-size:9pt;line-height:1.1;font-weight:600}h1{margin:0;line-height:1.15;font-weight:900;overflow-wrap:anywhere}
  img{display:block;width:50mm;height:50mm;flex:none;margin:0 auto;image-rendering:pixelated}
  .instructions{padding:12px;font-size:14px}.instructions button{padding:10px;margin:8px}
  @media screen{body{background:#e2e8f0}.sheet{background:white;margin:8mm auto;min-height:281mm;padding-top:1mm;box-shadow:0 1px 8px #999}}
  @media print{.instructions{display:none}body{print-color-adjust:exact;-webkit-print-color-adjust:exact}}
  </style></head><body><div class="instructions">箱・棚用ラベル60×${height}mm・QR部分50mm角。印刷倍率は100%／実際のサイズにしてください。<button onclick="window.print()">印刷する</button></div>${pages.join("")}</body></html>`;
}
