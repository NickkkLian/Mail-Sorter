import '../scripts/offline-guard.mjs';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {settings} from '../mail/scripts/settings.mjs';
import {policyHash} from '../mail/scripts/rules.mjs';
import {emptyState,makeProposal,markMatchesRead,runCycle} from '../mail/scripts/core.mjs';
import {main} from '../mail/scripts/classify.mjs';
import {message} from '../eval/synthetic.mjs';
const now=new Date('2026-10-31T12:00:00Z'),old='2026-01-01T00:00:00Z';
function setup(mode='on'){
 const config=settings({enabled:true,mark_matches_read:mode,protected:{senders:['keep@sender.example']}}),state=emptyState(),calls=[];let saved;
 const rows=[{},{},{starred:true},{replied:true,threadParticipated:true},{labels:['AI/Money']},{from:'Keep <keep@sender.example>'},{subject:'Lunch on Sunday?'},{date:'2026-10-28T00:00:00Z'}]
  .map((x,i)=>message({uid:i+1,gmailId:String(100+i),subject:'Verification code',date:old,seen:false,tab:'primary',...x}));
 const data=new Map(rows.map(m=>[m.gmailId,m]));
 const mailbox={scan:async()=>({messages:[],done:true,uidValidity:'1'}),
  scanReview:async({primaryOnly})=>{if(!primaryOnly)return {messages:[],done:true};return {messages:[...data.values()].filter(m=>!m.seen).map(m=>structuredClone(m)),done:true};},
  get:async id=>structuredClone(data.get(id)),
  markRead:async id=>{assert.equal(saved.journal.runs.at(-1).entries.find(e=>e.gmailId===id).status,'intent');calls.push('read:'+id);data.get(id).seen=true;},
  markUnread:async id=>{calls.push('unread:'+id);data.get(id).seen=false;}}; // any other change would throw: there is no archive, label or restore here
 return {config,state,data,calls,mailbox,now,persist:async s=>{saved=structuredClone(s);}};
}
test('only mail a cleanup rule would archive is marked read; it never moves and each change is listed',async()=>{
 const x=setup(),r=await markMatchesRead(x);
 assert.deepEqual(x.calls,['read:100','read:101']);
 assert.deepEqual({older_unread:r.older_unread,fit:r.fit,protected:r.protected,marked:r.marked},{older_unread:7,fit:{O1:2},protected:4,marked:2});
 assert.equal(Object.values(r.rest).reduce((a,b)=>a+b,0),5);assert.equal(r.rest.finance,1);
 assert.deepEqual(x.state.journal.runs[0].entries.map(e=>[e.gmailId,e.rule,e.at,e.status]),[['100','O1',now.toISOString(),'done'],['101','O1',now.toISOString(),'done']]);
 assert([...x.data.values()].every(m=>m.inInbox));
});
test('off does nothing, count changes no mail and starts no journal run',async()=>{
 const off=setup('off');off.mailbox.scanReview=async()=>{throw Error('must not scan');};assert.equal(await markMatchesRead(off),null);
 assert.equal(settings().mark_matches_read,'off');assert.throws(()=>settings({mark_matches_read:true}));
 const x=setup('count'),r=await markMatchesRead(x);
 assert.deepEqual(r.fit,{O1:2});assert.equal(r.marked,0);assert.deepEqual(x.calls,[]);assert.equal(x.state.journal.runs.length,0);assert.deepEqual(x.state.runtime.matches_read,r);
});
test('Undo makes exactly those mails unread again and later runs leave them alone',async()=>{
 const x=setup();await markMatchesRead(x);const id=x.state.journal.runs[0].id;x.calls.length=0;
 await runCycle({...x,undoRequests:[{run_id:id}]});
 assert.deepEqual(x.calls,['unread:100','unread:101']);assert.equal(x.state.journal.reviews.length,0);
 const again=await markMatchesRead(x);assert.equal(again.rest.handled_before,2);assert.equal(x.calls.length,2);
});
test('a mail starred after the scan is not marked, and a mail set back to unread still reaches cleanup review',async()=>{
 const x=setup(),get=x.mailbox.get;x.mailbox.get=async id=>({...await get(id),starred:id==='100'});
 await markMatchesRead(x);assert.deepEqual(x.calls,['read:101']);
 x.data.get('101').seen=false;const p=await makeProposal({messages:[x.data.get('101')],config:x.config,state:x.state,now});
 assert.equal(p.items.length,1);
});
test('no model is asked about mail that fits no rule',async()=>{
 const x=setup('count'),asked=[];await markMatchesRead({...x,evaluate:async m=>{asked.push(m.gmailId);return {rule:null};}});
 assert.deepEqual(asked,['100','101']);assert.deepEqual(x.state.runtime.matches_read.fit,{});
});
test('switching the setting keeps a waiting review and its approval valid',()=>{
 assert.equal(new Set(['off','count','on'].map(v=>policyHash({mark_matches_read:v}))).size,1);
});
test('a cleanup that uses up its time still leaves time for the unread count',async()=>{
 const x=setup('count'),root=fs.mkdtempSync(new URL('../.tmp-matches-',import.meta.url));let tick=0,archived=0;const lines=[];
 try{
  const many=Array.from({length:40},(_,i)=>message({uid:i+1,gmailId:String(500+i),subject:'Verification code',date:old,seen:false}));
  await makeProposal({messages:many,config:x.config,state:x.state,now});const p=x.state.proposal,inbox=new Map(many.map(m=>[m.gmailId,m]));
  for(const [n,d] of Object.entries({'config.json':x.config,'mail.json':x.state.digest,'runtime.json':x.state.runtime,'cleanup-proposal.json':p,'cleanup-log.json':x.state.journal,'cleanup-approval.json':{proposal_id:p.id,revision:p.revision,selected:p.items.map(i=>i.gmailId)}}))fs.writeFileSync(root+'/'+n,JSON.stringify(d));
  const mailbox={...x.mailbox,get:async id=>structuredClone(inbox.get(id)),addLabel:async()=>{},markRead:async()=>{},archive:async id=>{inbox.get(id).inInbox=false;archived++;tick+=60000;},inboxCounts:async()=>({inbox_unread_primary:3,inbox_unread_all:9}),close:async()=>{}};
  assert.equal(await main({root,env:{ANTHROPIC_API_KEY:'synthetic-placeholder',RUN_BUDGET_MINUTES:'20',GMAIL_USER:'synthetic',GMAIL_APP_PASSWORD:'synthetic'},clock:()=>tick,connect:async()=>mailbox,output:line=>lines.push(line)}),0,lines.join('\n'));
  assert.equal(archived,18);assert.equal(JSON.parse(fs.readFileSync(root+'/mail.json')).inbox_history.at(-1).inbox_unread_primary,3);
  assert(lines.some(line=>line.includes('"fit":{"O1":3}')));
 }finally{fs.rmSync(root,{recursive:true,force:true});}
});
