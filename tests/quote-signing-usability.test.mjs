// Usability fixes of the signing flow (inspection items D-02, D-04, D-05, D-06, F-01, F-02, F-03, F-04, F-07).
// All data is fictional.
import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import schema from '../lib/domain/schema.json' with {type:'json'};
import {fakeAppsScript} from './helpers/fake-apps-script.mjs';

const quoteHeaders=Object.values(schema.collections.quotes.columns);
const docHeaders=Object.values(schema.collections.documents.columns);
const caseHeaders=Object.values(schema.collections.cases.columns);
const sha=(s)=>createHash('sha256').update(s).digest('hex');
const rowOf=(headers,o)=>{const r=headers.map(()=>'');for(const[h,v]of Object.entries(o)){const i=headers.indexOf(h);assert.ok(i>=0,'no column '+h);r[i]=v;}return r;};

/** One case, one quote per version (group g1), a PDF each. settings: extra 設定 columns/rows. */
function world({versions=['V1'],settings=null}={}){
 const probe=fakeAppsScript();
 const signHeaders=Object.values(probe.ctx.SIGN_HEADERS);
 const rt=fakeAppsScript({sheets:{
  '簽署':[signHeaders],'簽署事件':[[...probe.ctx.SIGN_EVENT_HEADERS]],'報價版本':[quoteHeaders],'文件':[docHeaders],
  '案件商機':[caseHeaders,rowOf(caseHeaders,{'案件ID':'case_A701','商機狀態':'已報價待確認'})],
  '設定':settings||[['設定項目','設定值','說明'],['sign_webapp_url','https://script.google.com/macros/s/X/exec','']],
 }});
 rt.signHeaders=signHeaders;
 versions.forEach((v,i)=>{
  const n=i+1;
  const f=rt.newFile(`A701 示範品牌-報價單${v}.pdf`,Buffer.from('%PDF-1.4 quote '+v),rt.folder);
  rt.book['文件'].appendRow(rowOf(docHeaders,{'文件ID':'doc_q'+n,'文件類型':'報價單','原始檔名':f.name,'文件連結':f.getUrl()}));
  rt.book['報價版本'].appendRow(rowOf(quoteHeaders,{'報價ID':'quo_'+n,'案件ID':'case_A701','報價名稱':'A701 示範品牌活動','版本':v,'報價組ID':'g1','含稅金額':1000,'有效成交版本':'否','來源文件ID':'doc_q'+n}));
 });
 return rt;
}
const queue=(rt,n,extra={})=>rt.book['簽署'].appendRow(rowOf(rt.signHeaders,{'簽署ID':'sig_'+n,'報價ID':'quo_'+n,'案件ID':'case_A701','來源文件ID':'doc_q'+n,
 '收件人Email':'buyer@example.com','簽署狀態':'待寄送',...extra}));
const tokenOf=(d)=>/[?&]t=([0-9a-f]{64})/.exec(d.body)[1];
const rowIndex=(rt,id)=>rt.book['簽署'].data.findIndex((x,i)=>i>0&&x[0]===id);
const signRow=(rt,id)=>{const d=rt.book['簽署'].data;return Object.fromEntries(d[0].map((h,i)=>[h,d[rowIndex(rt,id)][i]]));};
const setCell=(rt,id,header,value)=>{rt.book['簽署'].data[rowIndex(rt,id)][rt.signHeaders.indexOf(header)]=value;};
const page=(rt,token)=>rt.ctx.doGet({parameter:{t:token}}).html;
const selectSign=(rt,id)=>rt.select('簽署',rowIndex(rt,id)+1);
const today=()=>{const d=new Date();return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;};
const events=(rt,id,type)=>rt.book['簽署事件'].data.filter(r=>r[1]===id&&r[2]===type);

// ---------- D-02: a draft is not a sent e-mail ----------

test('D-02: a new draft is 草稿已建立; its link cannot be signed until the e-mail goes out',()=>{
 const rt=world();
 queue(rt,1);
 rt.ctx.createSignDrafts();
 assert.equal(signRow(rt,'sig_1')['簽署狀態'],'草稿已建立');
 const token=tokenOf(rt.log.drafts[0]);
 const html=page(rt,token);
 assert.ok(!html.includes('<canvas'),'no signature form');
 assert.match(html,/還沒有正式寄出/);
 assert.equal(signRow(rt,'sig_1')['簽署狀態'],'草稿已建立','opening the link of an unsent draft changes nothing');
 assert.throws(()=>rt.ctx.requestSignCode(token),/無法簽回/);
 assert.throws(()=>rt.ctx.downloadQuotePdf(token),/無法下載/);
 assert.equal(rt.log.sent.length,0);
 assert.equal(rt.ctx.pageStateFor('草稿已建立','2099-01-01','2026-12-01'),'notSent');
 assert.match(rt.ctx.signBlockReason('草稿已建立'),/標記已寄出/);
 assert.ok(rt.ctx.ISSUED_STATUSES.includes('草稿已建立'),'a draft link counts as issued for the version rules');
 assert.ok(rt.ctx.VOIDABLE_STATUSES.includes('草稿已建立'));
 assert.equal(rt.ctx.SIGN_STATUS.drafted,'草稿已建立');
});

test('D-02: the menu run sees the draft was sent; the deadline counts from the send date',()=>{
 const rt=world();
 queue(rt,1);
 rt.ctx.createSignDrafts();
 const msgId=rt.log.drafts[0].message.id;
 assert.match(events(rt,'sig_1','建立草稿')[0][6],new RegExp('郵件ID '+msgId),'the draft message id is kept');
 rt.ctx.createSignDrafts();
 assert.equal(signRow(rt,'sig_1')['簽署狀態'],'草稿已建立','still a draft');
 const sentOn=new Date(Date.now()+3*86400000);
 rt.sendDrafts(sentOn);
 rt.ctx.createSignDrafts();
 const row=signRow(rt,'sig_1');
 assert.equal(row['簽署狀態'],'已寄送');
 assert.equal(row['寄送時間'],sentOn);
 const sendDay=rt.ctx.isoDay(sentOn);
 assert.equal(row['到期日'],rt.ctx.addWorkingDays(sendDay,10));
 assert.equal(events(rt,'sig_1','已寄出').length,1);
 assert.match(rt.log.toasts.at(-1)[0],/1 份草稿已寄出/);
 assert.ok(page(rt,tokenOf(rt.log.drafts[0])).includes('<canvas'));
});

test('D-02: opening the link checks the draft by its message id; the page never searches the mailbox',()=>{
 for(const newIdOnSend of [false,true]){
  const rt=world();
  rt.gmail.newIdOnSend=newIdOnSend;
  let searches=0;const search=rt.ctx.GmailApp.search;rt.ctx.GmailApp.search=(...a)=>{searches++;return search(...a);};
  queue(rt,1);
  rt.ctx.createSignDrafts();
  rt.sendDrafts();
  const token=tokenOf(rt.log.drafts[0]);
  const html=page(rt,token);
  if(newIdOnSend)assert.throws(()=>rt.ctx.downloadQuotePdf(token),/無法下載/,'PDF path');
  else rt.ctx.downloadQuotePdf(token);
  assert.equal(searches,0,'no Gmail search from the public page (new id: '+newIdOnSend+')');
  if(!newIdOnSend){
   assert.ok(html.includes('<canvas'),'signable once sent');
   assert.equal(signRow(rt,'sig_1')['簽署狀態'],'已檢視');
   assert.match(events(rt,'sig_1','已寄出')[0][6],/偵測到草稿已寄出/);
   continue;
  }
  // The id no longer finds it: the page waits; the owner's menu run finds it in Sent.
  assert.ok(!html.includes('<canvas'));
  assert.equal(signRow(rt,'sig_1')['簽署狀態'],'草稿已建立');
  rt.ctx.createSignDrafts();
  assert.equal(searches,1);
  assert.equal(signRow(rt,'sig_1')['簽署狀態'],'已寄送');
  assert.match(events(rt,'sig_1','已寄出')[0][6],/寄件備份/);
  assert.ok(page(rt,token).includes('<canvas'));
 }
});

test('D-02: one menu run searches Sent at most once for all drafts that need it',()=>{
 const rt=world({versions:['V1']});
 rt.gmail.newIdOnSend=true;
 rt.book['報價版本'].appendRow(rowOf(quoteHeaders,{'報價ID':'quo_2','案件ID':'case_A701','報價名稱':'A701 示範品牌活動 互補','版本':'V1','原案互補追加':'互補','報價組ID':'g1','含稅金額':500,'有效成交版本':'否','來源文件ID':'doc_q1'}));
 queue(rt,1);queue(rt,2,{'來源文件ID':'doc_q1'});
 rt.ctx.createSignDrafts();
 assert.equal(signRow(rt,'sig_2')['簽署狀態'],'草稿已建立',signRow(rt,'sig_2')['備註']);
 rt.sendDrafts();
 let searches=0;const search=rt.ctx.GmailApp.search;rt.ctx.GmailApp.search=(...a)=>{searches++;return search(...a);};
 rt.ctx.createSignDrafts();
 assert.equal(searches,1);
 assert.equal(signRow(rt,'sig_1')['簽署狀態'],'已寄送');
 assert.equal(signRow(rt,'sig_2')['簽署狀態'],'已寄送');
 rt.ctx.createSignDrafts();
 assert.equal(searches,1,'nothing left to look for: no search');
});

test('D-02: the menu pages through Sent, so unrelated mail cannot hide the signing e-mail',()=>{
 const rt=world({versions:['V1']});
 rt.gmail.newIdOnSend=true;
 queue(rt,1);
 rt.ctx.createSignDrafts();
 rt.sendDrafts();
 const other={isDraft:()=>false,getPlainBody:()=>'unrelated',getDate:()=>new Date()};
 const search=rt.ctx.GmailApp.search,pages=[];
 rt.ctx.GmailApp.search=(q,start,max)=>{pages.push(start);const all=[...Array(150)].map(()=>({getMessages:()=>[other]})).concat(search(q));return all.slice(start,start+max);};
 rt.ctx.createSignDrafts();
 assert.equal(signRow(rt,'sig_1')['簽署狀態'],'已寄送');
 assert.deepEqual(pages,[0,100]);
});

test('D-02: 標記已寄出 on the selected row makes the link signable from today',()=>{
 const rt=world();
 queue(rt,1);
 rt.ctx.createSignDrafts();
 selectSign(rt,'sig_1');rt.ui.choices.push('YES');
 rt.ctx.markSentFromMenu();
 const row=signRow(rt,'sig_1');
 assert.equal(row['簽署狀態'],'已寄送');
 assert.equal(row['到期日'],rt.ctx.addWorkingDays(today(),10));
 assert.match(rt.log.alerts.at(-1),/已標記為已寄送/);
 assert.equal(events(rt,'sig_1','已寄出')[0][4],'owner@example.com');
 assert.ok(page(rt,tokenOf(rt.log.drafts[0])).includes('<canvas'));
 selectSign(rt,'sig_1');rt.ui.choices.push('YES');
 rt.ctx.markSentFromMenu();
 assert.match(rt.log.alerts.at(-1),/只有「草稿已建立」/,'a sent row is not marked twice');
 const items=[];rt.ctx.addSigningMenu_({addSeparator(){return this;},addItem(label,fn){items.push(fn);return this;}});
 assert.ok(items.includes('markSentFromMenu'));
});

test('D-02: an unsent draft replaced by a new version is voided and the owner is told to delete it',()=>{
 const rt=world({versions:['V1','V2']});
 queue(rt,1);rt.ctx.createSignDrafts();
 queue(rt,2);rt.ctx.createSignDrafts();
 assert.equal(signRow(rt,'sig_1')['簽署狀態'],'已作廢');
 assert.match(rt.log.alerts.at(-1),/1 份還沒寄出的舊草稿已被新版取代/);
 assert.doesNotMatch(rt.log.drafts[1].body,/取代/,'an unsent draft is not an earlier e-mail the client got');
});

// ---------- D-04: holidays ----------

test('D-04: deadlines skip the 國定假日 listed in 設定; no list means weekends only',()=>{
 const {addWorkingDays,holidaysFromSettings,dueAfterSend}=fakeAppsScript().ctx;
 assert.equal(addWorkingDays('2026-12-29',3),'2027-01-01');
 assert.equal(addWorkingDays('2026-12-29',3,['2027-01-01']),'2027-01-04');
 assert.equal(addWorkingDays('2026-12-29',3,[]),'2027-01-01');
 assert.throws(()=>addWorkingDays('2026-01-01',1,Array.from({length:4000},(_,i)=>new Date(Date.UTC(2026,0,2+i)).toISOString().slice(0,10))),/範圍/);
 const values=[['設定項目','設定值','說明','國定假日'],['sign_webapp_url','x','','2027-01-01'],['','','',new Date(2027,1,16)],['','','',''],['','','','不是日期']];
 assert.deepEqual([...holidaysFromSettings(values)],['2027-01-01','2027-02-16']);
 assert.deepEqual([...holidaysFromSettings([['設定項目','設定值']])],[]);
 assert.equal(dueAfterSend('2027-01-20','2027-01-04',[]),'2027-01-20','never earlier than the date the e-mail named');
 // In the runtime: the draft's date and the date after sending both skip the listed holiday.
 const t=today();
 const next=fakeAppsScript().ctx.addWorkingDays(t,1);
 const rt=world({settings:[['設定項目','設定值','說明','國定假日'],['sign_webapp_url','https://script.google.com/macros/s/X/exec','',next]]});
 queue(rt,1);
 rt.ctx.createSignDrafts();
 assert.equal(signRow(rt,'sig_1')['到期日'],addWorkingDays(t,10,[next]));
 assert.notEqual(addWorkingDays(t,10,[next]),addWorkingDays(t,10));
 assert.match(rt.log.drafts[0].body,new RegExp('至少到 '+addWorkingDays(t,10,[next])));
 selectSign(rt,'sig_1');rt.ui.choices.push('YES');rt.ctx.markSentFromMenu();
 assert.equal(signRow(rt,'sig_1')['到期日'],addWorkingDays(t,10,[next]));
});

// ---------- D-05, D-06: reply button and who gets the code ----------

test('D-05: the signing page has a 有問題請回信 button that writes to the sender about this quote',()=>{
 const rt=world();
 queue(rt,1);rt.ctx.createSignDrafts();
 const token=tokenOf(rt.log.drafts[0]);
 const subject=encodeURIComponent('關於報價單「A701 示範品牌活動」的問題');
 const notSent=page(rt,token);
 assert.match(notSent,/有問題請回信/);
 assert.ok(notSent.includes('href="mailto:owner@example.com?subject='+subject+'"'));
 rt.sendDrafts();
 const open=page(rt,token);
 assert.ok(open.includes('<canvas'));
 assert.ok(open.includes('href="mailto:owner@example.com?subject='+subject+'"'));
 assert.ok(!page(rt,'f'.repeat(64)).includes('mailto:'),'an unknown link reveals no address');
 assert.equal(rt.ctx.replyMailto('不是信箱','x'),'');
});

test('D-06: e-mail and page say the code goes to the recipient, who passes it on when someone else signs',()=>{
 const rt=world();
 queue(rt,1);rt.ctx.createSignDrafts();rt.sendDrafts();
 const d=rt.log.drafts[0];
 for(const text of [d.body,d.options.htmlBody])assert.match(text,/驗證碼到這個信箱[\s\S]*其他人簽署（例如主管）[\s\S]*轉交給簽署人/);
 const html=page(rt,tokenOf(d));
 assert.match(html,/收件人信箱 b\*\*\*@example\.com/);
 assert.match(html,/其他人簽署（例如主管），請收件人收信後把驗證碼轉交給簽署人/);
});

// ---------- F-01, F-02: interrupted runs ----------

test('F-01: a run that finds an interrupted row says so and what to do',()=>{
 const rt=world();
 queue(rt,1,{'簽署狀態':'寄送中'});
 rt.ctx.createSignDrafts();
 assert.equal(signRow(rt,'sig_1')['簽署狀態'],'寄送失敗');
 assert.equal(rt.log.alerts.at(-1),'已建立 0 份草稿；1 份寄送中斷，請先查 Gmail 草稿匣，再用『重新處理寄送失敗的報價』。');
 assert.equal(rt.ctx.draftRunMessage({done:2}),'已建立 2 份草稿。請到 Gmail 草稿匣確認後寄出；寄出後再按一次這個選單，狀態會改為已寄送，也可以選那一列按「標記已寄出」。');
});

test('F-02: a draft made again after an interruption is marked in its subject; the owner is told to delete the old one',()=>{
 const rt=world();
 queue(rt,1);
 // The run died right after Gmail saved the draft: the row is still 寄送中.
 rt.book['簽署事件'].hooks.push((op,{row})=>{if(op==='appendRow'&&row[2]==='建立草稿')throw new Error('執行逾時');});
 assert.throws(()=>rt.ctx.createSignDrafts(),/逾時/);
 rt.book['簽署事件'].hooks.length=0;
 setCell(rt,'sig_1','簽署狀態','寄送中');
 rt.ctx.createSignDrafts();
 assert.equal(signRow(rt,'sig_1')['簽署狀態'],'寄送失敗');
 selectSign(rt,'sig_1');rt.ui.choices.push('YES');
 rt.ctx.retrySendFromMenu();
 assert.match(rt.log.alerts.at(-1),/刪除同主旨的舊草稿/);
 rt.ctx.createSignDrafts();
 assert.equal(rt.log.drafts.length,2);
 const [old,fresh]=rt.log.drafts;
 assert.ok(!old.subject.includes('（重新產生）'));
 assert.equal(fresh.subject,old.subject+'（重新產生）');
 assert.match(rt.log.alerts.at(-1),/1 份是重新產生的草稿[\s\S]*刪除同主旨、沒有「（重新產生）」的舊草稿/);
 assert.equal(signRow(rt,'sig_1')['簽署狀態'],'草稿已建立');
 // A later ordinary draft run does not mark it again.
 assert.equal(rt.ctx.isRegeneratedDraft(rt.book['簽署事件'].data,'sig_1'),false);
 // A row that failed for another reason (no draft could exist) is retried without the mark.
 const rt2=world();
 queue(rt2,1,{'簽署狀態':'寄送失敗','備註':'寄送失敗 3/3：Drive 逾時'});
 selectSign(rt2,'sig_1');rt2.ui.choices.push('YES');rt2.ctx.retrySendFromMenu();
 assert.doesNotMatch(rt2.log.alerts.at(-1),/舊草稿/);
 rt2.ctx.createSignDrafts();
 assert.ok(!rt2.log.drafts[0].subject.includes('（重新產生）'));
});

test('F-02: choosing 否 (the draft exists) makes the row 草稿已建立, found in Sent once it goes out',()=>{
 const rt=world();
 queue(rt,1);
 rt.book['簽署事件'].hooks.push((op,{row})=>{if(op==='appendRow'&&row[2]==='建立草稿')throw new Error('執行逾時');});
 assert.throws(()=>rt.ctx.createSignDrafts(),/逾時/);
 rt.book['簽署事件'].hooks.length=0;
 setCell(rt,'sig_1','簽署狀態','寄送中');
 rt.ctx.createSignDrafts();
 selectSign(rt,'sig_1');rt.ui.choices.push('NO');rt.ctx.retrySendFromMenu();
 assert.equal(signRow(rt,'sig_1')['簽署狀態'],'草稿已建立');
 rt.sendDrafts();
 assert.ok(!page(rt,tokenOf(rt.log.drafts[0])).includes('<canvas'),'the page does not search Sent');
 rt.ctx.createSignDrafts();
 assert.ok(page(rt,tokenOf(rt.log.drafts[0])).includes('<canvas'),'the menu run found it by its link in Sent, without a message id');
});

// ---------- F-03: same quote again to a corrected recipient ----------

test('F-03: the same quote re-sent to a corrected recipient says 重新寄送, not 取代',()=>{
 const rt=world();
 queue(rt,1,{'收件人Email':'byuer@example.com'});
 rt.ctx.createSignDrafts();rt.sendDrafts();rt.ctx.createSignDrafts();
 queue(rt,1,{'簽署ID':'sig_1b','收件人Email':'buyer@example.com'});
 rt.ctx.createSignDrafts();
 const d=rt.log.drafts[1];
 assert.equal(d.to,'buyer@example.com');
 assert.doesNotMatch(d.body,/取代/);
 assert.match(d.body,/同一份報價，內容沒有變更，重新寄送/);
 assert.match(d.subject,/（重新寄送）/);
 assert.doesNotMatch(d.subject,/更新版/);
 assert.equal(signRow(rt,'sig_1')['簽署狀態'],'已作廢','the first link closes');
 // Another version still says 取代.
 const m=rt.ctx.buildSignEmail({title:'A701',link:'L',due:'2026-12-20',replaces:'2026-12-01'});
 assert.match(m.text,/取代 2026-12-01 寄出的版本/);
});

// ---------- F-04: invalid recipient ----------

test('F-04: an invalid recipient e-mail says which column to fix',()=>{
 const rt=world();
 queue(rt,1,{'收件人Email':'陳先生'});
 rt.ctx.createSignDrafts();
 const row=signRow(rt,'sig_1');
 assert.equal(row['簽署狀態'],'待寄送');
 assert.match(row['備註'],/收件人Email 格式不對，請直接改『收件人Email』欄，再按選單/);
 assert.ok(rt.signHeaders.includes('收件人Email'),'the note names a real column');
 rt.ctx.createSignDrafts();
 assert.equal(signRow(rt,'sig_1')['備註'].match(/格式不對/g).length,1,'the note is not repeated');
});

// ---------- F-07: row menus act on the selected row ----------

test('F-07: row menus need a selected data row of 簽署 and confirm the quote before acting',()=>{
 const rt=world();
 queue(rt,1);
 rt.ctx.createSignDrafts();
 const prompts=rt.ui.prompts.length;
 for(const fn of ['voidSignatureFromMenu','retrySendFromMenu','markSignedFromMenu','markSentFromMenu']){
  rt.select('報價版本',2);rt.ctx[fn]();
  assert.match(rt.log.alerts.at(-1),/請先到「簽署」分頁，點選要處理的那一列/,fn);
  rt.select('簽署',1);rt.ctx[fn]();
  assert.match(rt.log.alerts.at(-1),/請先到「簽署」分頁/,fn+': the header row');
  rt.select('簽署',2,2);rt.ctx[fn]();
  assert.match(rt.log.alerts.at(-1),/一次只能處理一列/,fn);
 }
 assert.equal(rt.ui.prompts.length,prompts,'no 簽署ID is typed');
 assert.equal(signRow(rt,'sig_1')['簽署狀態'],'草稿已建立');
 // Saying no to the confirmation changes nothing; the dialog names the quote and the case.
 let asked='';
 const alert=rt.ui.alert;
 rt.ui.alert=(...a)=>{if(a.length>1)asked=a[1];return alert(...a);};
 selectSign(rt,'sig_1');rt.ui.choices.push('NO');rt.ctx.voidSignatureFromMenu();
 assert.match(asked,/A701 示範品牌活動（quo_1）/);
 assert.match(asked,/case_A701/);
 assert.equal(signRow(rt,'sig_1')['簽署狀態'],'草稿已建立');
 selectSign(rt,'sig_1');rt.ui.choices.push('YES');rt.ctx.voidSignatureFromMenu();
 assert.equal(signRow(rt,'sig_1')['簽署狀態'],'已作廢');
 assert.match(rt.log.alerts.at(-1),/已作廢[\s\S]*草稿匣刪除/);
 // Mark signed acts on the selected row too, and asks only for the document.
 const rt2=world();
 queue(rt2,1);rt2.ctx.createSignDrafts();rt2.sendDrafts();
 selectSign(rt2,'sig_1');rt2.ui.choices.push('YES');rt2.ui.prompts.push('doc_q1');
 rt2.ctx.markSignedFromMenu();
 assert.match(rt2.log.alerts.at(-1),/sig_1 已標記為已簽回/);
 assert.equal(signRow(rt2,'sig_1')['簽署狀態'],'已簽回');
 assert.equal(sha('x').length,64);
});

test('F-07: a row that moved while the dialog was open is not touched',()=>{
 const rt=world();
 queue(rt,1);
 rt.ctx.createSignDrafts();
 selectSign(rt,'sig_1');
 rt.ui.choices.push('YES');
 const alert=rt.ui.alert;
 // The owner sorts the sheet while the confirmation is open: another row lands where sig_1 was.
 rt.ui.alert=(...a)=>{if(a.length>1){rt.book['簽署'].data.splice(1,0,rowOf(rt.signHeaders,{'簽署ID':'sig_other','簽署狀態':'待寄送'}));}return alert(...a);};
 rt.ctx.voidSignatureFromMenu();
 assert.match(rt.log.alerts.at(-1),/確認期間有變動/);
 assert.equal(signRow(rt,'sig_1')['簽署狀態'],'草稿已建立');
 assert.equal(signRow(rt,'sig_other')['簽署狀態'],'待寄送');
});

// ---------- Review follow-ups: F-03 evidence, queue notes ----------

const unit=()=>{
 const ctx=fakeAppsScript().ctx;const headers=Object.values(ctx.SIGN_HEADERS);
 const sig=(o)=>{const r=headers.map(()=>'');for(const[k,v]of Object.entries(o))r[headers.indexOf(ctx.SIGN_HEADERS[k])]=v;return r;};
 const rec=(k,v)=>ctx.versionRecordFor(k,v);
 return {ctx,headers,sig,rec};
};

test('F-03: resend vs 取代 is decided per quote, not by the latest send in the case',()=>{
 const {ctx,headers,sig,rec}=unit();
 const g='case_A701|g1';
 // Quote A V1 sent first, then a 互補 quote C sent later; now quote A goes again to a corrected recipient.
 const rows=[
  sig({id:'s_a',quoteId:'quo_a',caseId:'case_A701',status:'已檢視',sentAt:'2026-11-10',versionRecord:rec(g,1)}),
  sig({id:'s_c',quoteId:'quo_c',caseId:'case_A701',status:'已寄送',sentAt:'2026-11-15',versionRecord:rec('quote|quo_c',1)}),
  sig({id:'s_a2',quoteId:'quo_a',caseId:'case_A701',status:'待寄送',versionRecord:rec(g,1)}),
 ];
 const resend=ctx.previousSendFor(headers,rows,2,[]);
 assert.equal(resend.id,'s_a');assert.equal(resend.sameQuote,true);assert.equal(resend.sentDay,'2026-11-10');
 // V2 of the same group after the later 互補 send: replaces V1, never the 互補 quote.
 rows[2]=sig({id:'s_b',quoteId:'quo_b',caseId:'case_A701',status:'待寄送',versionRecord:rec(g,2)});
 const replaces=ctx.previousSendFor(headers,rows,2,[]);
 assert.equal(replaces.id,'s_a');assert.equal(replaces.sameQuote,false);
 // A 互補 quote of its own: nothing to replace.
 rows[2]=sig({id:'s_d',quoteId:'quo_d',caseId:'case_A701',status:'待寄送',versionRecord:rec('quote|quo_d',1)});
 assert.equal(ctx.previousSendFor(headers,rows,2,[]),null);
 // Rows without a record take their group from 報價版本.
 const qh=Object.values(ctx.QUOTE_SIGN_HEADERS);
 const q=(o)=>{const r=qh.map(()=>'');for(const[k,v]of Object.entries(o))r[qh.indexOf(ctx.QUOTE_SIGN_HEADERS[k])]=v;return r;};
 const bare=[sig({id:'s_1',quoteId:'quo_1',caseId:'case_A701',status:'已寄送',sentAt:'2026-11-10'}),sig({id:'s_2',quoteId:'quo_2',caseId:'case_A701',status:'待寄送'})];
 const quotes=[q({id:'quo_1',caseId:'case_A701',groupId:'g1',role:'原案'}),q({id:'quo_2',caseId:'case_A701',groupId:'g1',role:'原案'})];
 assert.equal(ctx.previousSendFor(headers,bare,1,[],qh,quotes).id,'s_1');
});

test('F-03: only an e-mail that really went out counts as an earlier send',()=>{
 const {ctx,headers,sig,rec}=unit();
 const g='case_A701|g1';
 const rows=(status)=>[
  sig({id:'s_v1',quoteId:'quo_1',caseId:'case_A701',status,sentAt:'2026-11-10',versionRecord:rec(g,1)}),
  sig({id:'s_v2',quoteId:'quo_2',caseId:'case_A701',status:'待寄送',versionRecord:rec(g,2)}),
 ];
 const ev=(type,note='')=>['evt','s_v1',type,new Date(),'system','',note];
 // A draft voided (or failed) before it was sent: its 寄送時間 is only the draft's creation time.
 assert.equal(ctx.previousSendFor(headers,rows('已作廢'),1,[]),null);
 assert.equal(ctx.previousSendFor(headers,rows('已作廢'),1,[ev('作廢','已有較新的報價 quo_2，作廢前狀態 草稿已建立')]),null);
 assert.equal(ctx.previousSendFor(headers,rows('寄送失敗'),1,[]),null);
 assert.equal(ctx.previousSendFor(headers,rows('草稿已建立'),1,[]),null);
 // Evidence: status, an 已寄出 / 檢視 event, or a void of a row that was 已寄送.
 assert.equal(ctx.previousSendFor(headers,rows('已過期'),1,[]).id,'s_v1');
 assert.equal(ctx.previousSendFor(headers,rows('已作廢'),1,[ev('已寄出')]).id,'s_v1');
 assert.equal(ctx.previousSendFor(headers,rows('已作廢'),1,[ev('檢視')]).id,'s_v1');
 assert.equal(ctx.previousSendFor(headers,rows('已作廢'),1,[ev('作廢','手動作廢，作廢前狀態 已寄送')]).id,'s_v1');
 // The void notes carry the earlier status, so the proof survives.
 const rt=world({versions:['V1','V2']});
 queue(rt,1);rt.ctx.createSignDrafts();rt.sendDrafts();rt.ctx.createSignDrafts();
 queue(rt,2);rt.ctx.createSignDrafts();
 assert.match(events(rt,'sig_1','作廢')[0][6],/作廢前狀態 已寄送/);
 assert.match(rt.log.drafts[1].body,/取代/);
});

test('queue: a row with several problems lists them all in one note',()=>{
 const {ctx,headers,sig}=unit();
 const plan=ctx.planSendQueue(headers,[sig({id:'sig_x',status:'待寄送',recipientEmail:'陳先生'})],'2026-11-17');
 assert.equal(plan.invalid.length,1);
 const reason=plan.invalid[0].reason;
 for(const r of ['缺少報價ID','缺少案件ID','缺少來源文件ID','收件人Email 格式不對'])assert.ok(reason.includes(r),r);
 assert.equal(ctx.clearDraftBlockNote('老闆備註 無法建立草稿：'+reason),'老闆備註');
});

test('queue: a stale 無法建立草稿 note goes once the draft is made; other notes stay',()=>{
 const rt=world();
 queue(rt,1,{'收件人Email':'陳先生','備註':'Claude 登記'});
 rt.ctx.createSignDrafts();
 assert.match(signRow(rt,'sig_1')['備註'],/Claude 登記 無法建立草稿：收件人Email 格式不對/);
 setCell(rt,'sig_1','收件人Email','buyer@example.com');
 rt.ctx.createSignDrafts();
 const row=signRow(rt,'sig_1');
 assert.equal(row['簽署狀態'],'草稿已建立');
 assert.equal(row['備註'],'Claude 登記');
});
