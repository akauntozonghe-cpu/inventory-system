import { expect, it } from "vitest";
import QRCode from "qrcode";
import sharp from "sharp";
import { BinaryBitmap, HybridBinarizer, QRCodeReader, RGBLuminanceSource } from "@zxing/library";
import { MASTER_QR_ENCODING, MASTER_QR_LAYOUT, qrPrintDocument } from "../src/lib/qr-print";
const image="data:image/png;base64,AA==";
const sheets=(html:string)=>[...html.matchAll(/<main class="sheet">([\s\S]*?)<\/main>/g)].map(m=>m[1]);
const countLabels=(html:string)=>(html.match(/class="label"/g)??[]).length;
it("fits four compact rows (12 labels) on A4 portrait and starts the next page at 13", () => {
  const html = qrPrintDocument(Array.from({length:13},(_,i)=>({name:'食品 <A> '+i,image})));
  expect(sheets(html).map(countLabels)).toEqual([12,1]);
  expect(sheets(html)[0].match(/class="label-row" style="height:67mm"/g)).toHaveLength(4);
  const l=MASTER_QR_LAYOUT;
  expect(4*l.labelHeight+3*l.gap).toBeLessThanOrEqual(l.pageHeight);
  expect(3*l.labelWidth+2*l.gap).toBeLessThanOrEqual(210-2*l.margin);
  expect(html).toContain('width:45mm;height:45mm');
  expect(html).toContain('食品 &lt;A&gt;');
});
it("emphasizes the real master name, keeps the parent visible, and removes redundant label instructions",()=>{
  const html=qrPrintDocument([{kind:"小分類",name:"事務用品 ／ 筆記具",parentName:"事務用品",displayName:"筆記具",image},{kind:"保管場所",name:"棚 A-01",image}]);
  expect(html).toContain('<p class="kind">小分類</p>');
  expect(html).toContain('<p class="parent">事務用品</p>');
  expect(html).toMatch(/<h1[^>]*>筆記具<\/h1>/);
  expect(html).toContain('<p class="kind">保管場所</p>');
  expect(html).not.toContain("読むとこの");
  expect(html).toContain(image);
});
it("expands only the affected row for lengthy names without reducing the QR or exceeding A4",()=>{
  const name="長い分類名".repeat(20);
  const html=qrPrintDocument([{kind:"大分類",name, image},...Array.from({length:20},(_,i)=>({kind:"保管場所",name:"棚"+i,image}))]);
  expect(html).toContain(name);
  expect(html).toContain("width:45mm;height:45mm");
  expect(countLabels(html)).toBe(21);
  const rowHeights=(sheet:string)=>[...sheet.matchAll(/class="label-row" style="height:(\d+)mm"/g)].map(m=>Number(m[1]));
  const rows=sheets(html).flatMap(rowHeights);
  expect(rows.filter(h=>h>67)).toHaveLength(1);
  expect(rows.filter(h=>h===67)).toHaveLength(6);
  for(const sheet of sheets(html)){
    const heights=rowHeights(sheet);
    expect(heights.reduce((sum,h)=>sum+h,0)+(heights.length-1)*MASTER_QR_LAYOUT.gap).toBeLessThanOrEqual(MASTER_QR_LAYOUT.pageHeight);
  }
});
it("keeps even long parent and child names in full",()=>{
  const parentName="長い親分類名".repeat(16),displayName="長い小分類名".repeat(16);
  const html=qrPrintDocument([{kind:"小分類",name:parentName+" ／ "+displayName,parentName,displayName,image}]);
  expect(html).toContain(parentName);
  expect(html).toContain(displayName);
  expect(Number(html.match(/class="label-row" style="height:(\d+)mm/)?.[1])).toBeGreaterThan(67);
});

it("decodes the unchanged master QR payload after a simulated 200dpi print-size resize",async()=>{
  const payload=JSON.stringify({type:"INVENTORY_CLASSIFICATION_LABEL",classificationLabelCode:"sample-label",kind:"MINOR",majorCategory:"文房具",minorCategory:"筆記具",parentName:"文房具"});
  const png=await QRCode.toBuffer(payload,MASTER_QR_ENCODING);
  const pixels=Math.round(MASTER_QR_LAYOUT.qrSize/25.4*200);
  const {data,info}=await sharp(png).resize(pixels,pixels,{kernel:"nearest"}).removeAlpha().greyscale().raw().toBuffer({resolveWithObject:true});
  expect(info.channels).toBe(1);
  const decoded=new QRCodeReader().decode(new BinaryBitmap(new HybridBinarizer(new RGBLuminanceSource(Uint8ClampedArray.from(data),info.width,info.height))));
  expect(decoded.getText()).toBe(payload);
  const qrImage="data:image/png;base64,"+png.toString("base64");
  expect(qrPrintDocument([{kind:"小分類",name:"文房具 ／ 筆記具",image:qrImage}])).toContain(qrImage);
});
