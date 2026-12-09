import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import schema from '../lib/domain/schema.json' with {type:'json'};
import {loadWorkbook} from '../lib/domain/workbook.ts';
import {derive} from '../lib/domain/analytics.ts';
import {normalizeMaintenance} from '../lib/domain/maintenance.ts';
import {receivableView,DEFAULT_TERM_DAYS} from '../lib/domain/receivables.ts';
import {signingView} from '../lib/domain/signing.ts';

const all={period:{start:null,end:null},today:'2026-11-15'};

// ---- D-03 待簽回 -------------------------------------------------------------------------------------------------

test('the dashboard reads only 簽署 columns the signing script writes',()=>{
 const ctx=vm.createContext({});vm.runInContext(readFileSync(new URL('../apps-script/quote-signing.gs',import.meta.url),'utf8'),ctx);
 const written=Object.values(vm.runInContext('SIGN_HEADERS',ctx));const statuses=Object.values(vm.runInContext('SIGN_STATUS',ctx));
 const def=schema.collections.signatures;
 assert.equal(def.sheet,vm.runInContext('SIGN_SHEET',ctx));
 for(const h of Object.values(def.columns))assert.ok(written.includes(h),`簽署 ${h}`);
 for(const s of ['已寄送','已檢視','已過期'])assert.ok(statuses.includes(s),s);
 // Contact details stay in the sheet.
 assert.ok(!Object.values(def.columns).some(h=>/Email|姓名|副本/.test(h)));
 assert.ok(schema.sourceCollections.includes('signatures'));
});

test('待簽回 sorts sent links into waiting, due soon, expired (even before the script marks them) and unsent drafts',()=>{
 const cases=[{id:'c1',number:'A1',title:'甲案',clientId:'k'},{id:'c2',number:'A2',title:'乙案',clientId:'k'}];
 const quotes=[{id:'q1',caseId:'c1',title:'報價一',version:'V1',net:1000}];
 const s=(id,status,o={})=>({id,quoteId:'q1',caseId:'c1',status,sentAt:'2026-11-01',dueDate:'2026-11-30',...o});
 const v=signingView([
  s('open','已寄送'),
  s('soon','已檢視',{dueDate:'2026-11-18'}),
  s('today','已寄送',{dueDate:'2026-11-15'}),
  s('late','已寄送',{dueDate:'2026-11-14'}),
  s('marked','已過期',{dueDate:'2026-11-10'}),
  s('draft','草稿已建立',{dueDate:'2026-11-01',sentAt:null}),
  s('done','已簽回'),s('void','已作廢'),s('queued','待寄送'),
  s('other','已寄送',{caseId:'c2'}),
  s('orphan','已寄送',{caseId:'missing'}),
 ],cases.slice(0,1),new Set(cases.map(c=>c.id)),quotes,'2026-11-15');
 const ids=list=>list.map(r=>r.signId).sort();
 assert.deepEqual(ids(v.waiting),['open','orphan','soon','today']);
 assert.deepEqual(ids(v.soon),['soon','today']);
 assert.deepEqual(ids(v.expired),['late','marked']);
 // A draft is not sent: it is never overdue, whatever its date cell says.
 assert.deepEqual(ids(v.draft),['draft']);assert.equal(v.draft[0].due,null);
 const late=v.expired.find(r=>r.signId==='late');assert.equal(late.daysLeft,-1);assert.equal(late.number,'A1');assert.equal(late.net,1000);
 assert.equal(v.waiting.find(r=>r.signId==='orphan').caseFound,false);
 assert.equal(new Set(v.rows.map(r=>r.key)).size,v.rows.length);
});

const meta=(skip=[])=>({status:'success',result:{content:[],structuredContent:{sheets:Object.values(schema.collections).filter(d=>!skip.includes(d.sheet)).map(d=>({properties:{title:d.sheet,gridProperties:{rowCount:4,columnCount:40}}}))}}});
const reader=(rowsFor)=>async(connector,action,args)=>{
 if(action==='get_spreadsheet_metadata')return rowsFor.meta;
 const def=Object.values(schema.collections).find(s=>s.sheet===args.sheet_name),h=Object.values(def.columns);
 const body=rowsFor[args.sheet_name]??[h];
 const [a,b]=args.range.match(/\d+/g).map(Number);
 const slice=args.range.startsWith('A1:B')?body.map(r=>[r[0]??'',r[1]??'']):body.slice(a-1,b);
 return {status:'success',result:{content:[],structuredContent:{values:slice}}};
};

test('a workbook without the 簽署 sheet still loads, with no signing rows',async()=>{
 const a=await loadWorkbook(reader({meta:meta(['簽署'])}),{spreadsheetId:'native_test_id'});
 assert.equal(a.status,'success');assert.deepEqual(a.data.signatures,[]);
});

test('簽署 is read by header name, keeps only the listed columns and skips rows without a 簽署ID',async()=>{
 const head=['簽署ID','報價ID','案件ID','來源文件ID','收件人姓名','收件人Email','副本','原檔SHA256','簽署狀態','token雜湊','寄送時間','到期日','檢視時間','提醒次數','簽回時間','新加的欄'];
 const row=o=>head.map(h=>o[h]??'');
 const body=[head,row({'簽署ID':'S1','報價ID':'Q1','案件ID':'C1','收件人Email':'buyer@example.com','簽署狀態':' 已寄送 ','寄送時間':46337.6,'到期日':'2026-11-30'}),row({'報價ID':'Q2','簽署狀態':'待寄送'})];
 const a=await loadWorkbook(reader({meta:meta(),'簽署':body}),{spreadsheetId:'native_test_id'});
 assert.equal(a.status,'success');
 assert.deepEqual(a.data.signatures,[{id:'S1',quoteId:'Q1',caseId:'C1',status:'已寄送',sentAt:'2026-11-11',dueDate:'2026-11-30',viewedAt:null,signedAt:null}]);
});

// ---- E-02 成交金額依報價 ---------------------------------------------------------------------------------------------

const signedCase={id:'c',number:'A1',mode:'新案',confirmed:true,signedSourceId:'d1',decisionDate:'2026-06-01',clientId:'k'};
const effectiveQuote=o=>({id:'q',caseId:'c',date:'2026-05-20',effective:true,net:800,groupId:'g',version:'V1',...o});
const run=d=>derive(normalizeMaintenance({clients:[{id:'k',name:'K'}],documents:[{id:'d1'}],settings:[],receipts:[],invoices:[],quotes:[],cases:[signedCase],...d}),all);

test('a signed case without an invoice takes its deal amount from the effective quote, marked as such',()=>{
 const a=run({quotes:[effectiveQuote({}),effectiveQuote({id:'old',version:'V0',effective:false,net:999})]});
 assert.equal(a.cases[0].saleNet,800);assert.equal(a.cases[0].saleNetBasis,'quote');assert.equal(a.metrics.wonNet,800);
});

test('once invoiced the deal amount is the invoice amount again; conflicting effective versions stay unknown',()=>{
 const inv={id:'i',number:'AB1',caseId:'c',status:'有效',date:'2026-06-02',net:1000,tax:50,gross:1050};
 const billed=run({quotes:[effectiveQuote({})],invoices:[inv]});
 assert.equal(billed.cases[0].saleNet,1000);assert.equal(billed.cases[0].saleNetBasis,'invoice');
 const conflict=run({quotes:[effectiveQuote({}),effectiveQuote({id:'q2',version:'V2',net:900})]});
 assert.equal(conflict.cases[0].saleNet,null);assert.equal(conflict.cases[0].saleNetBasis,null);
 const unsigned=run({cases:[{...signedCase,signedSourceId:null}],quotes:[effectiveQuote({})]});
 assert.equal(unsigned.cases[0].saleNet,null);
});

// ---- E-03 預設付款天數 ----------------------------------------------------------------------------------------------

test('an invoice without 收款到期日 is due after the client’s 預設付款天數, else 30 days',()=>{
 const inv=o=>({id:'i',number:'AB1',caseId:'c',date:'2026-09-01',gross:1050,balance:null,paid:null,overdue:false,...o});
 const v=receivableView([inv({clientId:'k60'}),inv({id:'viaCase',caseId:'c60'}),inv({id:'blank',clientId:'k0'}),inv({id:'set',clientId:'k60',dueDate:'2026-10-05'})],'2026-10-15',
  {clients:[{id:'k60',paymentDays:60},{id:'k0',paymentDays:null}],cases:[{id:'c60',clientId:'k60'}]});
 const [client,viaCase,blank,set]=v.rows;
 assert.equal(client.due,'2026-10-31');assert.equal(client.state,'未收');assert.equal(client.termSource,'client');assert.equal(client.termDays,60);
 assert.equal(viaCase.due,'2026-10-31');assert.equal(viaCase.termSource,'client');
 assert.equal(blank.due,'2026-10-01');assert.equal(blank.state,'逾期');assert.equal(blank.termSource,'default');assert.equal(blank.termDays,DEFAULT_TERM_DAYS);
 assert.equal(set.due,'2026-10-05');assert.equal(set.dueAssumed,false);assert.equal(set.termSource,null);
});

// ---- E-04 收款未分配 -----------------------------------------------------------------------------------------------

test('a confirmed receipt not fully allocated to invoices is queued as 收款未分配',()=>{
 const inv={id:'i',number:'AB1',caseId:'c',status:'有效',date:'2026-06-02',net:1000,tax:50,gross:1050};
 const inv2={...inv,id:'i2',number:'AB2'};
 const r=(id,o={})=>({id,date:'2026-07-01',clientId:'k',amount:1050,verified:true,...o});
 const a=run({invoices:[inv,inv2],receipts:[
  r('part',{invoiceId:'i',caseId:'c',allocatedAmount:500}),
  r('none'),
  r('full',{invoiceId:'i2',caseId:'c',allocatedAmount:1050,allocationId:'a-full'}),
  r('unverified',{verified:false}),
 ]});
 const found=a.issues.filter(i=>i.type==='unallocated_receipt');
 assert.equal(found.length,2);
 assert.equal(found[0].caseId,'c');assert.match(found[0].description,/收款 part.*只分配 500.*還有 550 未分配/);
 assert.equal(found[1].caseId,undefined);assert.match(found[1].description,/收款 none.*尚未分配到任何發票/);
});

// ---- Review follow-ups ---------------------------------------------------------------------------------------------

test('待簽回: an open link without a deadline is flagged, not waiting; a draft shows no sent date',()=>{
 const cases=[{id:'c1',number:'A1',title:'甲案',clientId:'k'}];
 const s=(id,status,o={})=>({id,quoteId:'q1',caseId:'c1',status,sentAt:'2026-11-01',dueDate:'2026-11-30',...o});
 const v=signingView([s('nodue','已寄送',{dueDate:null}),s('viewed','已檢視',{dueDate:''}),s('ok','已寄送'),s('draft','草稿已建立')],cases,new Set(['c1']),[],'2026-11-15');
 const ids=list=>list.map(r=>r.signId).sort();
 assert.deepEqual(ids(v.waiting),['ok']);
 assert.deepEqual(ids(v.expired),['nodue','viewed']);
 for(const r of v.expired)assert.equal(r.reason,'沒有期限，連結無法簽');
 assert.equal(v.waiting[0].reason,'');
 assert.equal(v.draft[0].sentAt,null,'寄送時間 of a draft is when the draft was made');
 assert.equal(v.waiting[0].sentAt,'2026-11-01');
});

test('預設付款天數 of 0, negative or not a whole number counts as unset',()=>{
 const inv=o=>({id:'i',number:'AB1',caseId:'c',date:'2026-09-01',gross:1050,balance:null,paid:null,overdue:false,...o});
 const v=receivableView(['k0','kneg','kfrac'].map(k=>inv({id:k,clientId:k})),'2026-10-15',
  {clients:[{id:'k0',paymentDays:0},{id:'kneg',paymentDays:-5},{id:'kfrac',paymentDays:12.5}]});
 for(const r of v.rows){assert.equal(r.termSource,'default',r.id);assert.equal(r.due,'2026-10-01',r.id);}
});

test('deals counted at their quote amount are counted for the overview note',()=>{
 const a=run({quotes:[effectiveQuote({})]});
 assert.equal(a.metrics.quoteBasedWonCount,1);
 assert.equal(a.trends.find(p=>p.month==='2026-06').salesQuoteCount,1);
 const billed=run({quotes:[effectiveQuote({})],invoices:[{id:'i',number:'AB1',caseId:'c',status:'有效',date:'2026-06-02',net:1000,tax:50,gross:1050}]});
 assert.equal(billed.metrics.quoteBasedWonCount,0);
 assert.equal(billed.trends.reduce((t,p)=>t+p.salesQuoteCount,0),0);
});
