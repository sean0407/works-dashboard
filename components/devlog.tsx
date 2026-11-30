'use client';
import {useMemo,useState} from 'react';
import {DEVLOG,DEVLOG_CATEGORIES,newestFirst,type DevlogCategory,type DevlogEntry} from '@/lib/devlog';
import {KpiCards} from './kpi-cards';
import {DataTable,type Column} from './data-table';

type View='all'|DevlogCategory;
const columns:Column<DevlogEntry>[]=[
 {key:'date',label:'日期',kind:'date',value:r=>r.date,width:'120px'},
 {key:'category',label:'類別',value:r=>r.category,filter:'select',width:'120px'},
 {key:'title',label:'項目',value:r=>r.title,width:'240px',render:r=><strong>{r.title}</strong>},
 {key:'detail',label:'說明',value:r=>r.detail},
 {key:'ref',label:'紀錄',value:r=>r.ref,width:'180px',render:r=>r.ref?<span className="muted">{r.ref}</span>:'—'},
];

/** 開發歷程：類別卡片點選後，下方表格只列該類別。 */
export function DevlogPanel(){
 const [view,setView]=useState<View>('all');
 const sorted=useMemo(()=>newestFirst(DEVLOG),[]);
 const latest=(rows:DevlogEntry[])=>rows[0]?`最近 ${rows[0].date.replaceAll('-',' / ')}`:'尚無紀錄';
 const items=[
  {key:'all' as View,label:'全部',value:sorted.length,unit:'筆',note:`${sorted.at(-1)?.date.replaceAll('-',' / ')??''} 起`},
  ...DEVLOG_CATEGORIES.map(c=>{const rows=sorted.filter(e=>e.category===c);return {key:c as View,label:c,value:rows.length,unit:'筆',note:latest(rows)};}),
 ];
 const rows=view==='all'?sorted:sorted.filter(e=>e.category===view);
 return <><KpiCards className="page-kpis" label="依類別篩選開發歷程" value={view} onChange={setView} items={items}/>
  <section className="panel"><div className="panel-heading"><div><h2>{view==='all'?'所有開發紀錄':view}</h2><p>由新到舊 · 每次開發完成後新增一筆</p></div></div>
   <DataTable rows={rows} columns={columns} rowKey={r=>`${r.date}-${r.title}`} fileName="開發歷程" empty="這個類別還沒有紀錄"/>
  </section></>;
}
