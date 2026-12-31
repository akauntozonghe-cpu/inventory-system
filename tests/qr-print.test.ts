import { expect, it } from "vitest";
import { qrPrintDocument } from "../src/lib/qr-print";
it("prints nine box labels per A4 page without shrinking the QR", () => {
  const html = qrPrintDocument(Array.from({length:10},()=>({name:'食品 <A>',image:'data:image/png;base64,AA=='})));
  expect(html.match(/class="sheet"/g)).toHaveLength(2);
  expect(html.match(/class="label"/g)).toHaveLength(10);
  expect(html).toContain('width:60mm;height:70mm');
  expect(html).toContain('width:50mm;height:50mm');
  expect(html).toContain('食品 &lt;A&gt;');
});

it("emphasizes the real master name, keeps the parent visible, and removes redundant label instructions",()=>{
  const image="data:image/png;base64,AA==";
  const html=qrPrintDocument([{kind:"小分類",name:"事務用品 ／ 筆記具",parentName:"事務用品",displayName:"筆記具",image},{kind:"保管場所",name:"棚 A-01",image}]);
  expect(html).toContain('<p class="kind">小分類</p>');
  expect(html).toContain('<p class="parent">事務用品</p>');
  expect(html).toMatch(/<h1[^>]*>筆記具<\/h1>/);
  expect(html).toContain('<p class="kind">保管場所</p>');
  expect(html).not.toContain("読むとこの");
  expect(html).toContain(image);
});
it("uses taller labels for lengthy names without reducing the symbol",()=>{
  const html=qrPrintDocument([{kind:"大分類",name:"長い分類名".repeat(8),image:"data:image/png;base64,AA=="}]);
  expect(html).toContain("width:60mm;height:90mm");
  expect(html).toContain("width:50mm;height:50mm");
  expect(html).toContain("長い分類名".repeat(8));
});
