import {money,parseDate,text,type Row} from './analytics.ts';

/** Statuses written by the quote-signing Apps Script (apps-script/quote-signing.gs). */
export const SIGN_OPEN=['已寄送','已檢視'];
export const SIGN_EXPIRED='已過期';
/** The Gmail draft exists but has not been sent: no link is live and there is no deadline yet. */
export const SIGN_DRAFT='草稿已建立';
/** A link due within this many days (today included) is flagged 即將到期. */
export const SIGN_SOON_DAYS=3;

export type SignBucket='waiting'|'expired'|'draft';
export type SignRow={key:string;signId:string;caseId:string;caseFound:boolean;number:string;title:string;clientId:string;quoteId:string;quoteTitle:string;version:string;net:number|null;
 status:string;sentAt:string|null;viewedAt:string|null;due:string|null;daysLeft:number|null;soon:boolean;bucket:SignBucket;
 /** Why the row needs attention beyond its status, e.g. an open link without a deadline. */
 reason:string};
/** An open link needs a readable 到期日: the signing page refuses it otherwise, so it cannot be signed. */
export const SIGN_NO_DUE_REASON='沒有期限，連結無法簽';
const daysBetween=(from:string,to:string)=>Math.round((Date.parse(to+'T00:00:00Z')-Date.parse(from+'T00:00:00Z'))/86400000);

/**
 * Quotes sent for signing and not signed back yet, from the 簽署 sheet.
 * waiting = 已寄送／已檢視 with the deadline not passed; expired = 已過期, or still open but past its 到期日 (the script
 * may not have run yet), or open without a readable 到期日 (the page will not sign it; reason says so);
 * draft = 草稿已建立 (not sent, so never overdue; its 寄送時間 is the draft's creation time, so sentAt is left blank). Other statuses (已簽回, 已作廢 …) are left out.
 * Rows of cases outside `cases` are dropped; a row whose case ID matches no case at all is kept so it is not lost.
 */
export function signingView(signatures:Row[],cases:Row[],allCaseIds:Set<string>,quotes:Row[],today:string){
 const byCase=new Map(cases.map(c=>[text(c.id),c]));const quoteById=new Map(quotes.map(q=>[text(q.id),q]));
 const rows:SignRow[]=[];
 for(const s of signatures){
  const status=text(s.status).trim(),caseId=text(s.caseId).trim();
  const open=SIGN_OPEN.includes(status);
  if(!open&&status!==SIGN_EXPIRED&&status!==SIGN_DRAFT)continue;
  const c=byCase.get(caseId);if(!c&&allCaseIds.has(caseId))continue;
  const q=quoteById.get(text(s.quoteId).trim());
  const due=status===SIGN_DRAFT?null:parseDate(s.dueDate);
  const daysLeft=due?daysBetween(today,due):null;
  const noDue=open&&!due;
  const bucket:SignBucket=status===SIGN_DRAFT?'draft':status===SIGN_EXPIRED||noDue||(daysLeft!==null&&daysLeft<0)?'expired':'waiting';
  rows.push({key:`${text(s.id)}#${rows.length}`,signId:text(s.id),caseId,caseFound:!!c,number:text(c?.number),title:text(c?.title),clientId:text(c?.clientId),quoteId:text(s.quoteId),quoteTitle:text(q?.title),version:text(q?.version),
   net:q?money(q.net):null,status,sentAt:status===SIGN_DRAFT?null:parseDate(s.sentAt),viewedAt:parseDate(s.viewedAt),due,daysLeft,
   soon:bucket==='waiting'&&daysLeft!==null&&daysLeft<=SIGN_SOON_DAYS,bucket,reason:noDue?SIGN_NO_DUE_REASON:''});
 }
 rows.sort((x,y)=>(x.due??'9999').localeCompare(y.due??'9999')||(x.sentAt??'').localeCompare(y.sentAt??''));
 const waiting=rows.filter(r=>r.bucket==='waiting');
 return {rows,waiting,soon:waiting.filter(r=>r.soon),expired:rows.filter(r=>r.bucket==='expired'),draft:rows.filter(r=>r.bucket==='draft')};
}
