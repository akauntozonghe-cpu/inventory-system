import {expect,it} from "vitest";
import {isCurrentPendingWork} from "../src/lib/pending-work";
const print={href:"/admin/classifications?view=PRINT",view:"PRINT" as const};
const classification={href:"/admin/classifications?view=ITEMS",view:"ITEMS" as const};
it("never displays the print resumption warning while selecting labels on the print screen",()=>{
  expect(isCurrentPendingWork("/admin/classifications","PRINT",print)).toBe(true);
  expect(isCurrentPendingWork("/admin/classifications",null,print)).toBe(true);
  expect(isCurrentPendingWork("/admin/classifications","ITEMS",print)).toBe(false);
  expect(isCurrentPendingWork("/admin/classifications","MASTERS",print)).toBe(false);
  expect(isCurrentPendingWork("/items","PRINT",print)).toBe(false);
});
it("distinguishes the current classification work from other interrupted tasks",()=>{
  expect(isCurrentPendingWork("/admin/classifications","ITEMS",classification)).toBe(true);
  expect(isCurrentPendingWork("/admin/classifications","PRINT",classification)).toBe(false);
});
it("hides stocktake resumption on that session or its review, not another session",()=>{
  const task={href:"/stocktake/session-1/result"};
  expect(isCurrentPendingWork("/stocktake/session-1",null,task)).toBe(true);
  expect(isCurrentPendingWork("/stocktake/session-1/result",null,task)).toBe(true);
  expect(isCurrentPendingWork("/stocktake/session-2",null,task)).toBe(false);
});
