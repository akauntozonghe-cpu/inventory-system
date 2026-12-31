import {expect,it} from "vitest";
import {initialPrintWorkspace,parsePrintWorkspace,visiblePrintRows,groupPrintRows} from "../src/lib/print-workspace";
const rows=[
 {id:"j",name:"文房具",barcode:"4901234567894"},
 {id:"m",name:"文房具",kind:"大分類",payload:"major"},
 {id:"s",name:"文房具 ／ 筆記具",kind:"小分類",payload:"minor"},
 {id:"l",name:"収納棚",kind:"保管場所",payload:"location"},
];
it("independently applies each kind checkbox, search and selected-only filter",()=>{
  const base={...initialPrintWorkspace("user"),mode:"QR" as const};
  expect(visiblePrintRows(rows,base).map(row=>row.id)).toEqual(["m","s","l"]);
  expect(visiblePrintRows(rows,{...base,kinds:["大分類","保管場所"]}).map(row=>row.id)).toEqual(["m","l"]);
  expect(visiblePrintRows(rows,{...base,kinds:[]})).toEqual([]);
  expect(visiblePrintRows(rows,{...base,search:"文房具",selected:["s","l"],selectedOnly:true}).map(row=>row.id)).toEqual(["s"]);
  expect(visiblePrintRows(rows,{...base,mode:"JAN"}).map(row=>row.id)).toEqual(["j"]);
});
it("restores selections only for the same signed-in account and handles invalid storage",()=>{
  const state={...initialPrintWorkspace("user"),mode:"QR",kinds:["小分類"],selected:["s","s","l"],selectedOnly:true,search:"筆記具"};
  expect(parsePrintWorkspace(JSON.stringify(state),"user")).toMatchObject({...state,selected:["s","l"]});
  expect(parsePrintWorkspace(JSON.stringify(state),"other")).toBeNull();
  expect(parsePrintWorkspace("invalid","user")).toBeNull();
});

it("keeps major, minor and location selections and print targets in independent groups",()=>{
  const state={...initialPrintWorkspace("user"),mode:"QR" as const,selected:["m","s","l","j"]};
  const groups=groupPrintRows(rows,state);
  expect(groups.map(group=>group.kind)).toEqual(["大分類","小分類","保管場所"]);
  expect(groups.map(group=>group.checked.map(row=>row.id))).toEqual([["m"],["s"],["l"]]);
  expect(groupPrintRows(rows,{...state,kinds:["保管場所"]}).map(group=>group.checked.map(row=>row.id))).toEqual([["l"]]);
  expect(groupPrintRows(rows,{...state,mode:"JAN"}).map(group=>group.checked.map(row=>row.id))).toEqual([["j"]]);
});
it("preserves filtered-out choices while excluding them from each print batch",()=>{
  const state={...initialPrintWorkspace("user"),mode:"QR" as const,search:"文房具",selected:["m","s","l"]};
  const groups=groupPrintRows(rows,state);
  expect(groups[2]).toMatchObject({kind:"保管場所",rows:[],checked:[],selectedIds:["l"],hiddenSelected:1});
  expect(groupPrintRows(rows,{...state,kinds:[]})).toEqual([]);
});
