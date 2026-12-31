import type {ClassificationView} from "./classification-workspace";
type WorkTarget={href:string;view?:ClassificationView};
/** A saved selection is resumable work, not a warning while its own screen is open. */
export function isCurrentPendingWork(pathname:string,activeView:ClassificationView|null,target:WorkTarget){
  if(target.view){
    // During initial restoration the active tab may not be known yet.
    return pathname==="/admin/classifications"&&(!activeView||activeView===target.view);
  }
  const stocktake=target.href.match(/^\/stocktake\/([^/]+)(?:\/result)?$/);
  if(stocktake)return pathname===`/stocktake/${stocktake[1]}`||pathname===`/stocktake/${stocktake[1]}/result`;
  return pathname===target.href.split("?")[0];
}
