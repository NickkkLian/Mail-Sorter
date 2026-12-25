import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {DealtController} from '../board/dealt.mjs';
import {mailKey,mailboxOf} from '../mail/scripts/mailbox-key.mjs';

// Runs the real Today view renderer and returns the lines of its done list.
function doneList(entryStatus,zh=false){
  const source=fs.readFileSync(new URL('../board/mailroom.mjs',import.meta.url),'utf8'),start=source.indexOf('function renderToday(){'),end=source.indexOf('\n}\n',start)+2;
  const item={gmailId:'9000',subject:'Invoice',action:true},dealt=new DealtController({});
  dealt.requests=[{id:'r1',items:[{gmailId:'9000',category:'finance'}]}];dealt.undos=[];
  dealt.runs=entryStatus?[{dealt_request_id:'r1',entries:[{gmailId:'9000',status:entryStatus}]}]:[];
  const view={innerHTML:''},none=()=>'';
  vm.runInNewContext(source.slice(start,end)+';renderToday()',{
    bridge:{getMail:()=>({items:[item]}),getConfig:()=>({}),available:()=>true,demo:false},$:()=>view,document:{querySelectorAll:()=>[]},matchMedia:()=>({matches:false}),
    requestStatus:id=>dealt.status(id),mailKey,mailboxOf,dealt,review:{data:{undo:{requests:[]}}},meterData:()=>({available:false,history:[]}),historySpan:()=>0,
    t:(en,cn)=>zh?cn:en,esc:x=>x,showDone:true,showAll:false,busy:false,clock:'',healthLine:none,renderMeter:none,renderDecisions:none,ledgerRows:()=>[],renderLedgerRow:none,renderNeed:none,postmark:none,button:none,atSort:none,
  });
  return [...view.innerHTML.matchAll(/<p class="done-tray">([^<]*)<\/p>/g)].map(match=>match[1]);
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
