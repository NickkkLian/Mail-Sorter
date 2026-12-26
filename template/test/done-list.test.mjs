import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {DealtController} from '../board/dealt.mjs';
import {mailKey} from '../mail/scripts/mailbox-key.mjs';

// Runs the real function that writes the rows of Today's done list.
function doneList(entryStatus,zh=false){
  const source=fs.readFileSync(new URL('../board/mailroom.mjs',import.meta.url),'utf8'),start=source.indexOf('function doneRows(items){'),end=source.indexOf('\n}\n',start)+2;
  const item={gmailId:'9000',subject:'Invoice',action:true},dealt=new DealtController({});
  dealt.requests=[{id:'r1',items:[{gmailId:'9000',category:'finance'}]}];dealt.undos=[];
  dealt.runs=entryStatus?[{dealt_request_id:'r1',entries:[{gmailId:'9000',status:entryStatus}]}]:[];
  const html=vm.runInNewContext(source.slice(start,end)+';doneRows(items)',{items:[item],requestStatus:id=>dealt.status(id),mailKey,t:(en,cn)=>zh?cn:en,esc:x=>x});
  return [...html.matchAll(/<p class="done-tray"><span>([^<]*)<\/span> <small>([^<]*)<\/small><\/p>/g)].map(match=>match[1]+' · '+match[2]);
}
test('the done list says a change is not confirmed, in History’s words, instead of Applied',()=>{
  for(const status of ['uncertain','intent']){
    assert.deepEqual(doneList(status),['Invoice · Change not confirmed']);
    assert.deepEqual(doneList(status,true),['Invoice · 改动尚未确认']);
  }
});
test('the done list still says Applied and Waiting where that is true',()=>{
  assert.deepEqual(doneList('done'),['Invoice · Applied']);
  assert.deepEqual(doneList(null),['Invoice · Waiting for the next sort']);
});
