import test from 'node:test';
import assert from 'node:assert/strict';
import {DEVLOG,DEVLOG_CATEGORIES,newestFirst} from '../lib/devlog.ts';

const realDate=d=>/^\d{4}-\d{2}-\d{2}$/.test(d)&&new Date(`${d}T00:00:00Z`).toISOString().slice(0,10)===d;

test('every devlog entry has a real calendar date, a known category and text',()=>{
 assert.ok(DEVLOG.length>0);
 assert.equal(realDate('2026-02-30'),false,'impossible dates are rejected');
 for(const e of DEVLOG){
  assert.ok(realDate(e.date),`${e.title}: ${e.date}`);
  assert.ok(DEVLOG_CATEGORIES.includes(e.category),`${e.title}: ${e.category}`);
  assert.ok(e.title.trim()&&e.detail.trim(),e.date);
 }
});

test('devlog is appended in date order with unique rows',()=>{
 for(let i=1;i<DEVLOG.length;i++)assert.ok(DEVLOG[i-1].date<=DEVLOG[i].date,`${DEVLOG[i].title} 比前一筆早`);
 assert.equal(new Set(DEVLOG.map(e=>`${e.date}-${e.title}`)).size,DEVLOG.length);
});

test('page lists newest first; on the same day the later-added entry comes first',()=>{
 const rows=[{date:'2026-01-01',title:'a'},{date:'2026-01-02',title:'b'},{date:'2026-01-02',title:'c'}];
 assert.deepEqual(newestFirst(rows).map(r=>r.title),['c','b','a']);
 assert.deepEqual(rows.map(r=>r.title),['a','b','c'],'input is not mutated');
});

test('public repo: no emails, long IDs or money amounts in the devlog',()=>{
 for(const e of DEVLOG){
  const t=`${e.title}${e.detail}${e.ref??''}`;
  assert.doesNotMatch(t,/@[\w-]+\./,`${e.title}: email`);
  assert.doesNotMatch(t,/[A-Za-z0-9_-]{20,}/,`${e.title}: looks like a sheet/folder ID`);
  assert.doesNotMatch(t,/NT\$|\$\s?\d|\d[\d,]*\s?元/,`${e.title}: money amount`);
 }
});
