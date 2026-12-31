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
// All measurements are physical print dimensions, not screen CSS pixels.
export const MASTER_QR_LAYOUT={columns:3, labelWidth:60, labelHeight:67, qrSize:45, gap:3, pageHeight:281, margin:8} as const;
export const MASTER_QR_ENCODING={width:600,margin:4,errorCorrectionLevel:"M"} as const;
const ptToMm=25.4/72;
function fontSize(name:string){
  const length=Array.from(name).length;
  return length<=10?15:length<=20?12:11;
}
function textHeight(text:string,size:number,lineHeight:number){
  // Budget less than the usable 57.7mm width so Japanese/full-width text
  // and line breaks have space to wrap without covering the QR.
  const charsPerLine=Math.max(1,Math.floor(52/(size*ptToMm)));
  return text.split(/\r\n|\r|\n/).reduce((lines,line)=>lines+Math.max(1,Math.ceil(Array.from(line).length/charsPerLine)),0)*size*ptToMm*lineHeight;
}
function labelHeight(label:MasterQrLabel){
  const {parent,name}=masterQrCaption(label);
  const identity=textHeight(name,fontSize(name),1.12)+(parent?textHeight(parent,9,1.1)+.4:0);
  // 2.3mm border/padding + 4.9mm type header + a 1mm safety allowance.
  return Math.max(MASTER_QR_LAYOUT.labelHeight,Math.ceil(MASTER_QR_LAYOUT.qrSize+8.2+identity));
}
function labelMarkup(label:MasterQrLabel){
  const {kind,parent,name}=masterQrCaption(label);
  return `<article class="label"><p class="kind">${escapeLabelText(kind)}</p><div class="identity">${parent?`<p class="parent">${escapeLabelText(parent)}</p>`:""}<h1 style="font-size:${fontSize(name)}pt">${escapeLabelText(name)}</h1></div><img src="${escapeLabelText(label.image)}" alt="${escapeLabelText(kind)}QR" width="600" height="600" /></article>`;
}
export function qrPrintDocument(labels: MasterQrLabel[]) {
  if (!labels.length) throw new Error("印刷するQRラベルを選択してください。");
  const ordered=sortPrintLabels(labels,"QR");
  const {columns,labelWidth,labelHeight:compactHeight,qrSize,gap,pageHeight,margin}=MASTER_QR_LAYOUT;
  const sheetWidth=columns*labelWidth+(columns-1)*gap;
  // 4 x 67mm + 3 x 3mm = 277mm within the 281mm printable height.
  // Only rows containing unusually long names grow; subsequent rows/pages
  // remain compact. QR dimensions and encoded payload are never changed.
  const pages: string[][] = [[]];
  let pageUsed=0;
  for(let offset=0;offset<ordered.length;offset+=columns){
    const row=ordered.slice(offset,offset+columns);
    const height=Math.max(...row.map(labelHeight));
    if(height>pageHeight)throw new Error("分類・保管場所名が長すぎて用紙に収まりません。名称を確認してください。");
    if(pageUsed&&pageUsed+gap+height>pageHeight){pages.push([]);pageUsed=0;}
    pages[pages.length-1].push(`<div class="label-row" style="height:${height}mm">${row.map(labelMarkup).join("")}</div>`);
    pageUsed+=(pageUsed?gap:0)+height;
  }
  return `<!doctype html><html lang="ja"><head><meta charset="utf-8"><title>分類・保管場所QRラベル</title><style>
  @page{size:A4 portrait;margin:${margin}mm}*{box-sizing:border-box}html,body{margin:0;padding:0;color:#000;background:#fff;font-family:Arial,"Noto Sans JP",sans-serif}
  .sheet{display:flex;flex-direction:column;align-items:center;gap:${gap}mm;width:${sheetWidth}mm;margin:0 auto;break-after:page}.sheet:last-child{break-after:auto}
  .label-row{display:grid;grid-template-columns:repeat(${columns},${labelWidth}mm);gap:${gap}mm;width:${sheetWidth}mm;flex:none;break-inside:avoid}
  .label{width:${labelWidth}mm;height:100%;padding:1mm;border:.15mm dashed #999;text-align:center;break-inside:avoid;display:flex;flex-direction:column;align-items:center}
  .kind{margin:0;width:100%;padding:.35mm 0;border:.35mm solid #111;font-size:9pt;font-weight:bold;line-height:3.5mm;flex:none}
  .identity{flex:1;min-height:0;width:100%;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:.4mm}
  .parent{margin:0;font-size:9pt;line-height:1.1;font-weight:600}h1{margin:0;line-height:1.12;font-weight:900}
  .parent,h1{width:100%;white-space:pre-wrap;word-break:break-all;overflow-wrap:anywhere}
  img{display:block;width:${qrSize}mm;height:${qrSize}mm;flex:none;margin:0 auto;image-rendering:pixelated;background:#fff}
  .instructions{padding:12px;font-size:14px}.instructions button{padding:10px;margin:8px}
  @media screen{body{background:#e2e8f0}.sheet{background:white;width:210mm;min-height:297mm;padding:${margin}mm;margin:8mm auto;box-shadow:0 1px 8px #999}}
  @media print{.instructions{display:none}body{print-color-adjust:exact;-webkit-print-color-adjust:exact}}
  </style></head><body><div class="instructions"><strong>${labels.length}枚 ／ ${pages.length}ページ</strong>　A4縦・最大12枚（3列×4段）／ラベル${labelWidth}×${compactHeight}mm・QR部分${qrSize}mm角（長い名称の行は高さを調整）。<br>印刷倍率100%／実際のサイズ、ヘッダー・フッターはオフにしてください。<button onclick="window.print()">印刷する</button></div>${pages.map(page=>`<main class="sheet">${page.join("")}</main>`).join("")}</body></html>`;
}
