"use client";
import ImeInput from "@/components/common/ImeInput";
import { useEffect, useMemo, useState } from "react";
import {useAppAccess} from "@/components/auth/AppAccessProvider";
import {initialPrintWorkspace,MASTER_QR_KINDS,readPrintWorkspace,visiblePrintRows,writePrintWorkspace,type PrintWorkspace} from "@/lib/print-workspace";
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
    const selectedSet=new Set(state.selected);
    const checked=shown.filter(row=>selectedSet.has(row.id));
    const validSelected=allRows.filter(row=>selectedSet.has(row.id));
    const hiddenSelected=validSelected.length-checked.length;
    const printingRows=printing?shown.filter(row=>printing.includes(row.id)&&selectedSet.has(row.id)):[];
    const updateSelected=(ids:string[],checked:boolean)=>setSaved(current=>({...current,selected:checked?[...new Set([...current.selected,...ids])]:current.selected.filter(id=>!ids.includes(id))}));
    const finish=(printedIds:string[])=>{updateSelected(printedIds,false);setPrinting(null);};
    return <section id="label-print" className="mt-6 scroll-mt-36 rounded-2xl border bg-white p-4">
      <h2 className="text-2xl font-black">JAN・QRラベルの印刷</h2>
      <div className="my-3 flex flex-wrap gap-2" role="group" aria-label="印刷形式">
        {(["JAN","QR"] as const).map(mode=><button key={mode} type="button" aria-pressed={state.mode===mode} onClick={()=>patch({mode,limit:100,search:"",selectedOnly:false})} className={`rounded-xl border px-4 py-3 font-bold ${state.mode===mode?"bg-blue-700 text-white":"bg-white"}`}>{mode==="JAN"?"商品JAN":"分類・保管場所QR"}</button>)}
      </div>
      {state.mode==="QR"&&<fieldset className="my-3 rounded-xl border bg-slate-50 p-3">
        <legend className="px-1 font-bold">表示するラベル</legend>
        <div className="flex flex-wrap gap-3">{MASTER_QR_KINDS.map(kind=><label key={kind} className="flex min-h-11 cursor-pointer items-center gap-2 rounded-lg border bg-white px-3"><ImeInput type="checkbox" className="h-5 w-5" checked={state.kinds.includes(kind)} onChange={event=>patch({kinds:event.target.checked?[...state.kinds,kind]:state.kinds.filter(value=>value!==kind),limit:100})}/><span className="font-bold">{kind}</span></label>)}</div>
        <div className="mt-2 flex gap-2"><button type="button" className="rounded-lg border bg-white px-3 py-2 text-sm" onClick={()=>patch({kinds:[...MASTER_QR_KINDS],limit:100})}>種類を全選択</button><button type="button" className="rounded-lg border bg-white px-3 py-2 text-sm" onClick={()=>patch({kinds:[],limit:100})}>種類を全解除</button></div>
      </fieldset>}
      <ImeInput type="search" aria-label="印刷するラベルを絞り込む" value={state.search} onChange={event=>patch({search:event.target.value,limit:100})} placeholder="名前・JANで絞り込む" className="w-full rounded-xl border p-3"/>
      <label className="my-3 flex cursor-pointer items-center gap-2"><ImeInput type="checkbox" className="h-5 w-5" checked={state.selectedOnly} onChange={event=>patch({selectedOnly:event.target.checked,limit:100})}/>選択済みだけ表示</label>
      <p role="status" className="my-2 font-bold">表示 {shown.length}件 ／ 印刷対象 {checked.length}件</p>
      {hiddenSelected>0&&<p className="my-2 text-sm text-amber-800">絞り込み外の選択 {hiddenSelected}件は保持しています。現在の印刷には含まれません。</p>}
      <div className="my-3 flex flex-wrap gap-2">
        <button type="button" disabled={!shown.length} className="rounded-xl border p-3 disabled:opacity-40" onClick={()=>updateSelected(shown.map(row=>row.id),true)}>表示対象を全選択</button>
        <button type="button" className="rounded-xl border p-3" onClick={()=>patch({selected:[],search:"",selectedOnly:false,limit:100})}>全選択・絞り込みをクリア</button>
        <button type="button" disabled={!checked.length} className="rounded-xl bg-blue-700 p-3 font-bold text-white disabled:opacity-40" onClick={()=>setPrinting(checked.map(row=>row.id))}>選択した{checked.length}件を印刷</button>
      </div>
      <div className="max-h-80 space-y-2 overflow-auto">
        {shown.slice(0,state.limit).map(row=><label key={row.id} className="flex cursor-pointer items-center gap-3 rounded-xl border p-3"><ImeInput type="checkbox" className="h-5 w-5 shrink-0" checked={selectedSet.has(row.id)} onChange={event=>updateSelected([row.id],event.target.checked)}/><span className="min-w-0 break-words font-bold">{row.kind&&<span className="mb-1 block text-xs font-semibold text-slate-600">{row.kind}</span>}{row.name}{row.barcode&&<span className="block break-all text-xs font-normal">{row.barcode}</span>}</span></label>)}
        {!shown.length&&<p className="p-4 text-sm text-slate-600">{state.mode==="QR"&&!state.kinds.length?"表示するラベルの種類を選択してください。":"条件に合うラベルはありません。"}</p>}
      </div>
      {shown.length>state.limit&&<button type="button" className="my-3 rounded-xl border p-3" onClick={()=>patch({limit:state.limit+100})}>続きの100件を表示</button>}
      {printingRows.length>0&&<LabelPrintDialog labels={printingRows} canEdit onRefresh={onRefresh} onClose={()=>setPrinting(null)} onComplete={finish}/>}
    </section>;
}
