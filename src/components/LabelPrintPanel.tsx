"use client";
import ImeInput from "@/components/common/ImeInput";
import { useEffect, useMemo, useState } from "react";
import {useAppAccess} from "@/components/auth/AppAccessProvider";
import {initialPrintWorkspace,MASTER_QR_KINDS,readPrintWorkspace,groupPrintRows,visiblePrintRows,writePrintWorkspace,type PrintWorkspace,type PrintGroupKind} from "@/lib/print-workspace";
import {selectActiveMasters} from "@/lib/active-master-catalog";
import {sortPrintLabels} from "@/lib/print-order";
import dynamic from "next/dynamic";
import type { PrintLabel } from "./LabelPrintDialog";
const LabelPrintDialog = dynamic(() => import("./LabelPrintDialog"), { ssr: false });
export type LabelCatalog = {
    items: Array<{
        id: string;
        name: string;
        janCode: string | null;
        systemBarcode: string | null;
    }>;
    classifications: Array<{
        id: string;
        kind: string;
        name: string;
        parentName: string;
        labelCode?: string;
        retiredAt?: string | null;
        retiredViaParent?: boolean;
    }>;
    locations: Array<{
        id: string;
        name: string;
        retiredAt?: string | null;
    }>;
};
export function classificationPrintLabel(row: LabelCatalog["classifications"][number]): PrintLabel { return { id: row.id, name: (row.kind === "MINOR" ? row.parentName + " ／ " : "") + row.name, parentName:row.parentName, displayName:row.name, kind: row.kind === "MINOR" ? "小分類" : "大分類", payload: JSON.stringify({ type: "INVENTORY_CLASSIFICATION_LABEL", classificationLabelCode: row.labelCode, kind: row.kind, majorCategory: row.kind === "MAJOR" ? row.name : row.parentName, minorCategory: row.kind === "MINOR" ? row.name : undefined, parentName: row.parentName }) }; }
export function locationPrintLabel(row: LabelCatalog["locations"][number]): PrintLabel { return { id: row.id, name: row.name, kind: "保管場所", payload: JSON.stringify({ type: "INVENTORY_LOCATION_LABEL", storageLocationId: row.id, storageLocationName: row.name }) }; }
/** Standard QR labels are sourced exclusively from the same active master set as management. */
export function activePrintCatalog(data:LabelCatalog):LabelCatalog {
    const active=selectActiveMasters(data.classifications,data.locations);
    return {items:data.items,classifications:[...active.majors,...active.minors],locations:active.locations};
}
export default function LabelPrintPanel({ data, onRefresh }: {
    data: LabelCatalog;
    onRefresh: () => void | Promise<void>;
}) {
    const {user}=useAppAccess();
    const owner=user?.id??"";
    const [saved,setSaved]=useState<PrintWorkspace>(()=>initialPrintWorkspace(""));
    const state=saved.owner===owner?saved:initialPrintWorkspace(owner);
    const [printing,setPrinting]=useState<string[]|null>(null);
    useEffect(()=>{setSaved(readPrintWorkspace(owner)??initialPrintWorkspace(owner));setPrinting(null);},[owner]);
    useEffect(()=>{if(owner&&saved.owner===owner)writePrintWorkspace(saved);},[owner,saved]);
    const patch=(change:Partial<PrintWorkspace>)=>setSaved(current=>({...current,...change}));
    const allRows=useMemo<PrintLabel[]>(()=>{
      const active=activePrintCatalog(data);
      return [
        ...sortPrintLabels(active.items.map(row=>({id:row.id,itemId:row.id,name:row.name,barcode:row.janCode||row.systemBarcode})),"BARCODE"),
        ...sortPrintLabels([...active.classifications.map(classificationPrintLabel),...active.locations.map(locationPrintLabel)],"QR"),
      ];
    },[data]);
    const shown=visiblePrintRows(allRows,state);
    const groups=groupPrintRows(allRows,state);
    const selectedSet=new Set(state.selected);
    const checked=shown.filter(row=>selectedSet.has(row.id));
    const janSelected=allRows.filter(row=>!row.payload&&selectedSet.has(row.id)).length;
    const qrSelected=allRows.filter(row=>row.payload&&selectedSet.has(row.id)).length;
    const modeSelected=state.mode==="JAN"?janSelected:qrSelected;
    const hiddenSelected=modeSelected-checked.length;
    const printingRows=printing?shown.filter(row=>printing.includes(row.id)&&selectedSet.has(row.id)):[];
    const updateSelected=(ids:string[],checked:boolean)=>setSaved(current=>({...current,selected:checked?[...new Set([...current.selected,...ids])]:current.selected.filter(id=>!ids.includes(id))}));
    const finish=(printedIds:string[])=>{updateSelected(printedIds,false);setPrinting(null);};
    const resetFilter=()=>patch({search:"",selectedOnly:false,kinds:[...MASTER_QR_KINDS],limit:100});
    return <section id="label-print" className="mt-6 scroll-mt-36 rounded-2xl border bg-white p-4">
      <h2 className="text-2xl font-black">JAN・QRラベルの印刷</h2>
      <div className="my-3 flex flex-wrap gap-2" role="group" aria-label="印刷形式">
        {(["JAN","QR"] as const).map(mode=>{
          const count=mode==="JAN"?janSelected:qrSelected;
          return <button key={mode} type="button" aria-pressed={state.mode===mode} onClick={()=>patch({mode,limit:100,search:"",selectedOnly:false})} className={`rounded-xl border px-4 py-3 font-bold ${state.mode===mode?"bg-blue-700 text-white":"bg-white"}`}>{mode==="JAN"?"商品JAN":"分類・保管場所QR"}{count>0&&<span className="ml-2 text-sm">（選択 {count}件）</span>}</button>;
        })}
      </div>
      {state.mode==="QR"&&<fieldset className="my-3 rounded-xl border bg-slate-50 p-3">
        <legend className="px-1 font-bold">表示する種類</legend>
        <div className="flex flex-wrap gap-3">{MASTER_QR_KINDS.map(kind=>{
          const selectedCount=allRows.filter(row=>row.kind===kind&&selectedSet.has(row.id)).length;
          return <label key={kind} className="flex min-h-11 cursor-pointer items-center gap-2 rounded-lg border bg-white px-3"><ImeInput type="checkbox" className="h-5 w-5" checked={state.kinds.includes(kind)} onChange={event=>patch({kinds:event.target.checked?[...state.kinds,kind]:state.kinds.filter(value=>value!==kind),limit:100})}/><span className="font-bold">{kind}</span>{selectedCount>0&&<span className="rounded bg-slate-100 px-1.5 py-0.5 text-xs">選択 {selectedCount}件</span>}</label>;
        })}</div>
        <div className="mt-2 flex flex-wrap gap-2"><button type="button" className="rounded-lg border bg-white px-3 py-2 text-sm" onClick={()=>patch({kinds:[...MASTER_QR_KINDS],limit:100})}>種類を全表示</button><button type="button" className="rounded-lg border bg-white px-3 py-2 text-sm" onClick={()=>patch({kinds:[],limit:100})}>種類を全非表示</button></div>
      </fieldset>}
      <div className="flex flex-wrap items-center gap-2">
        <ImeInput type="search" aria-label="印刷するラベルを絞り込む" value={state.search} onChange={event=>patch({search:event.target.value,limit:100})} placeholder={state.mode==="JAN"?"商品名・JANで絞り込む":"分類名・保管場所名で絞り込む"} className="min-w-0 flex-1 rounded-xl border p-3"/>
        <button type="button" onClick={resetFilter} className="rounded-xl border bg-white px-3 py-3 text-sm">絞り込み解除</button>
      </div>
      <label className="my-3 flex cursor-pointer items-center gap-2"><ImeInput type="checkbox" className="h-5 w-5" checked={state.selectedOnly} onChange={event=>patch({selectedOnly:event.target.checked,limit:100})}/>選択済みだけ表示</label>
      <p role="status" className="my-2 text-sm font-semibold text-slate-700">表示 {shown.length}件 ／ 表示中の選択 {checked.length}件{hiddenSelected>0&&` ／ 表示外の選択 ${hiddenSelected}件（印刷対象外）`}</p>
      {state.mode==="QR"&&groups.length===0&&<p className="rounded-lg border border-dashed p-5 text-center text-sm text-slate-600">表示する種類を選択してください。</p>}
      <div className={`mt-4 grid gap-4 ${state.mode==="QR"&&groups.length===3?"md:grid-cols-2 xl:grid-cols-3":state.mode==="QR"&&groups.length===2?"md:grid-cols-2":""}`}>
        {groups.map(group=><LabelPrintGroup key={group.kind} group={group} selectedSet={selectedSet} onSelection={updateSelected} onPrint={()=>setPrinting(group.checked.map(row=>row.id))} limit={state.limit} resetKey={state.search+"|"+state.selectedOnly}/>)}
      </div>
      {printingRows.length>0&&<LabelPrintDialog labels={printingRows} canEdit onRefresh={onRefresh} onClose={()=>setPrinting(null)} onComplete={finish}/>}
    </section>;
}

type Group={kind:PrintGroupKind;rows:PrintLabel[];checked:PrintLabel[];selectedIds:string[];hiddenSelected:number};
const groupStyles:Record<PrintGroupKind,string>={
  "商品JAN":"border-blue-200 bg-blue-50 text-blue-950",
  "大分類":"border-indigo-200 bg-indigo-50 text-indigo-950",
  "小分類":"border-cyan-200 bg-cyan-50 text-cyan-950",
  "保管場所":"border-emerald-200 bg-emerald-50 text-emerald-950",
};
function LabelPrintGroup({group,selectedSet,onSelection,onPrint,limit,resetKey}:{
  group:Group;selectedSet:Set<string>;onSelection:(ids:string[],checked:boolean)=>void;onPrint:()=>void;limit:number;resetKey:string;
}){
  const [shownLimit,setShownLimit]=useState(limit);
  useEffect(()=>setShownLimit(limit),[limit,resetKey]);
  const title=group.kind==="商品JAN"?"商品JAN":group.kind+"QR";
  const selectedCount=group.checked.length;
  return <section aria-label={title} className="min-w-0 overflow-hidden rounded-xl border border-slate-300 bg-white">
    <div className={`border-b p-3 ${groupStyles[group.kind]}`}>
      <div className="flex flex-wrap items-center justify-between gap-1"><h3 className="text-lg font-black">{title}</h3><span className="text-sm font-bold">{group.rows.length}件 ／ 選択 {selectedCount}件</span></div>
      {group.hiddenSelected>0&&<p className="mt-1 text-xs font-medium">表示外の選択 {group.hiddenSelected}件</p>}
    </div>
    <div className="flex flex-wrap items-center gap-2 border-b p-3">
      <button type="button" disabled={!group.rows.length||selectedCount===group.rows.length} className="rounded-lg border px-3 py-2 text-sm font-bold disabled:opacity-40" onClick={()=>onSelection(group.rows.map(row=>row.id),true)}>検索結果を全選択</button>
      <button type="button" disabled={!group.selectedIds.length} className="rounded-lg border px-3 py-2 text-sm font-bold disabled:opacity-40" onClick={()=>onSelection(group.selectedIds,false)}>この種類の選択解除</button>
    </div>
    <div className="max-h-[400px] min-h-24 divide-y overflow-y-auto">
      {group.rows.slice(0,shownLimit).map(row=><label key={row.id} className={`flex min-h-14 cursor-pointer items-center gap-3 px-3 py-2 ${selectedSet.has(row.id)?"bg-slate-100":"hover:bg-slate-50"}`}><ImeInput type="checkbox" className="h-5 w-5 shrink-0" checked={selectedSet.has(row.id)} onChange={event=>onSelection([row.id],event.target.checked)}/><span className="min-w-0 break-words font-bold">{row.kind==="小分類"&&row.parentName&&<span className="block text-xs font-semibold text-slate-600">{row.parentName}</span>}{row.displayName??row.name}{row.barcode&&<span className="block break-all text-xs font-normal">{row.barcode}</span>}</span></label>)}
      {!group.rows.length&&<p className="p-4 text-sm text-slate-600">条件に合うラベルはありません。</p>}
      {group.rows.length>shownLimit&&<button type="button" className="m-3 rounded-lg border p-2 text-sm" onClick={()=>setShownLimit(current=>current+100)}>続きの100件を表示</button>}
    </div>
    <div className="border-t p-3"><button type="button" disabled={!selectedCount} className="w-full rounded-lg bg-blue-700 px-3 py-3 font-bold text-white disabled:opacity-40" onClick={onPrint}>{title}を印刷（{selectedCount}件）</button></div>
  </section>;
}
