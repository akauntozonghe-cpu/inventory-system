export const PRINT_WORKSPACE_KEY="inventory:print-workspace:v1";
export const WORKSPACE_CHANGED="inventory:workspace-changed";
export const MASTER_QR_KINDS=["大分類","小分類","保管場所"] as const;
export type MasterQrKind=typeof MASTER_QR_KINDS[number];
export type PrintWorkspace={owner:string;mode:"JAN"|"QR";kinds:MasterQrKind[];search:string;selected:string[];selectedOnly:boolean;limit:number};
export function initialPrintWorkspace(owner:string):PrintWorkspace{
  return {owner,mode:"JAN",kinds:[...MASTER_QR_KINDS],search:"",selected:[],selectedOnly:false,limit:100};
}
export function parsePrintWorkspace(raw:string|null,owner:string):PrintWorkspace|null{
  if(!owner||!raw||raw.length>2000000)return null;
  try{
    const row=JSON.parse(raw);
    if(row?.owner!==owner)return null;
    const kinds=Array.isArray(row.kinds)?MASTER_QR_KINDS.filter(kind=>row.kinds.includes(kind)):[...MASTER_QR_KINDS];
    const selected:string[]=Array.isArray(row.selected)?[...new Set<string>(row.selected.filter((id:unknown):id is string=>typeof id==="string"&&id.length>0&&id.length<120))]:[];
    return {owner,mode:row.mode==="QR"?"QR":"JAN",kinds,search:typeof row.search==="string"?row.search.slice(0,500):"",selected,selectedOnly:row.selectedOnly===true,limit:Number.isInteger(row.limit)?Math.max(100,Math.min(100000,row.limit)):100};
  }catch{return null;}
}
export function visiblePrintRows<T extends {id:string;name:string;kind?:string;barcode?:string|null;payload?:string}>(rows:readonly T[],state:PrintWorkspace):T[]{
  const query=state.search.normalize("NFKC").trim().toLocaleLowerCase("ja");
  const selected=new Set(state.selected);
  return rows.filter(row=>(state.mode==="JAN"?!row.payload:!!row.payload&&state.kinds.some(kind=>kind===row.kind))
    &&(!state.selectedOnly||selected.has(row.id))
    &&(!query||(row.name+" "+(row.barcode??"")).normalize("NFKC").toLocaleLowerCase("ja").includes(query)));
}
export function readPrintWorkspace(owner:string){
  try{return parsePrintWorkspace(sessionStorage.getItem(PRINT_WORKSPACE_KEY),owner);}catch{return null;}
}
export function writePrintWorkspace(state:PrintWorkspace){
  try{sessionStorage.setItem(PRINT_WORKSPACE_KEY,JSON.stringify(state));window.dispatchEvent(new Event(WORKSPACE_CHANGED));}catch{/* storage unavailable */}
}

export type PrintGroupKind="商品JAN"|MasterQrKind;
/** Always keep the three QR master types in separate, stable work queues.
 * An enabled type remains visible even when its current filter has no matches. */
export function groupPrintRows<T extends {id:string;name:string;kind?:string;barcode?:string|null;payload?:string}>(rows:readonly T[],state:PrintWorkspace){
  const shown=visiblePrintRows(rows,state);
  const selected=new Set(state.selected);
  const kinds:PrintGroupKind[]=state.mode==="JAN"?["商品JAN"]:MASTER_QR_KINDS.filter(kind=>state.kinds.includes(kind));
  return kinds.map(kind=>{
    const belongs=(row:T)=>kind==="商品JAN"?!row.payload:!!row.payload&&row.kind===kind;
    const groupRows=shown.filter(belongs);
    const checked=groupRows.filter(row=>selected.has(row.id));
    const allSelected=rows.filter(row=>belongs(row)&&selected.has(row.id));
    return {kind,rows:groupRows,checked,selectedIds:allSelected.map(row=>row.id),hiddenSelected:allSelected.length-checked.length};
  });
}
