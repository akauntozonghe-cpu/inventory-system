"use client";
import {useCallback,useEffect,useRef,useState} from "react";
import {usePathname} from "next/navigation";
import {AlertTriangle,ChevronRight,RotateCcw} from "lucide-react";
import Link from "@/components/auth/PermissionLink";
import {useAppAccess} from "@/components/auth/AppAccessProvider";
import {fetchFresh} from "@/lib/fetch-fresh";
import {useLiveRefresh} from "@/hooks/useLiveRefresh";
import {readClassificationWorkspace,type ClassificationView} from "@/lib/classification-workspace";
import {readPrintWorkspace,WORKSPACE_CHANGED} from "@/lib/print-workspace";
import {isCurrentPendingWork} from "@/lib/pending-work";

type Stocktake={id:string;title:string;status:string;canOpen:boolean;unrecordedCount:number};
type Pending={href:string;label:string;view?:ClassificationView};
const activeStatuses=["IN_PROGRESS","PAUSED","REVIEW","CONFLICT"];
export default function PendingWorkBanner(){
  const {user,can,canPath}=useAppAccess(),pathname=usePathname();
  const owner=user?.id??"",classificationAllowed=canPath("/admin/classifications"),stocktakeAllowed=can("STOCKTAKE");
  const [local,setLocal]=useState<{owner:string;activeView:ClassificationView|null;items:Pending[]}>({owner:"",activeView:null,items:[]});
  const [stock,setStock]=useState<{owner:string;rows:Stocktake[]}>({owner:"",rows:[]});
  const seq=useRef(0);
  useEffect(()=>{
    const check=()=>{
      const items:Pending[]=[];
      let activeView:ClassificationView|null=null;
      if(owner&&classificationAllowed){
        const workspace=readClassificationWorkspace(owner);
        const print=readPrintWorkspace(owner);
        activeView=workspace?.view??null;
        if(workspace?.selectedIds.length)items.push({href:"/admin/classifications?view=ITEMS",label:`中断中の分類整理：${workspace.selectedIds.length}商品`,view:"ITEMS"});
        if(print?.selected.length)items.push({href:"/admin/classifications?view=PRINT",label:`中断中のラベル印刷：${print.selected.length}件`,view:"PRINT"});
      }
      setLocal({owner,activeView,items});
    };
    check();window.addEventListener(WORKSPACE_CHANGED,check);return()=>window.removeEventListener(WORKSPACE_CHANGED,check);
  },[owner,classificationAllowed,pathname]);
  const refresh=useCallback(async()=>{
    const request=++seq.current;
    if(!owner||!stocktakeAllowed){setStock({owner,rows:[]});return;}
    try{
      const response=await fetchFresh("/api/stocktake/session?all=false");
      if(!response.ok)throw new Error("STOCKTAKE_PENDING_FAILED");
      const data=await response.json();
      if(!Array.isArray(data.sessions))throw new Error("STOCKTAKE_PENDING_INVALID");
      const rows:Stocktake[]=data.sessions.filter((row:Stocktake)=>row.canOpen&&activeStatuses.includes(row.status));
      if(request===seq.current)setStock({owner,rows});
    }catch(error){if(request===seq.current)setStock({owner,rows:[]});throw error;}
  },[owner,stocktakeAllowed]);
  useEffect(()=>{void refresh().catch(()=>{});return()=>{seq.current++;};},[refresh,pathname]);
  useLiveRefresh(refresh,!!owner&&stocktakeAllowed);
  const pending:Pending[]=[...(classificationAllowed&&local.owner===owner?local.items:[]),...(stocktakeAllowed&&stock.owner===owner?stock.rows.map(row=>{
    const review=row.status==="REVIEW"||row.status==="CONFLICT";
    return {href:`/stocktake/${encodeURIComponent(row.id)}${review?"/result":""}`,label:review?`棚卸確認待ち：${row.title}`:`棚卸未完了：${row.title}（未入力 ${row.unrecordedCount}件）`};
  }):[])].filter(item=>!isCurrentPendingWork(pathname,local.owner===owner?local.activeView:null,item));
  if(!owner||!pending.length)return null;
  const resume=(item:Pending)=>{if(pathname==="/admin/classifications"&&item.view)window.dispatchEvent(new CustomEvent("inventory:resume-classification",{detail:item.view}));};
  return <div className="border-t border-amber-200 bg-amber-50 text-amber-950">
    <div className="mx-auto flex max-w-7xl flex-wrap gap-1 px-3 py-1.5 sm:px-5">
      {pending.map(item=><Link key={item.href} href={item.href} onClick={()=>resume(item)} className="flex min-h-9 min-w-0 flex-1 basis-72 items-center gap-2 rounded-md border border-amber-200 bg-white/60 px-3 py-1.5 text-sm font-bold hover:bg-amber-100">
        {item.view?<RotateCcw size={17} className="shrink-0 text-amber-700"/>:<AlertTriangle size={18} className="shrink-0 text-amber-700"/>}
        <span className="min-w-0 flex-1 break-words">{item.label}</span><span className="shrink-0">再開</span><ChevronRight size={17} className="shrink-0"/>
      </Link>)}
    </div>
  </div>;
}
