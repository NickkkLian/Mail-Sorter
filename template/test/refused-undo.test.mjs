import '../scripts/offline-guard.mjs';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {settings} from '../mail/scripts/settings.mjs';
import {emptyState,makeProposal,applyApproval,applyDealt,undoRun} from '../mail/scripts/core.mjs';
import {connectMailbox} from '../mail/scripts/imap.mjs';
import {fake} from './helpers/fake-imap.mjs';
import {message,NOW} from '../eval/synthetic.mjs';
// The IMAP library reports a refused or cut-off STORE/COPY/MOVE by returning false, not by throwing.
function box(){
  const data=new Map([['9000',message({uid:1,gmailId:'9000',subject:'Verification code',seen:false})]]);
  const mailbox={get:async id=>structuredClone(data.get(id)),addLabel:async(id,l)=>{data.get(id).labels.push(l);},removeLabel:async(id,l)=>{data.get(id).labels=data.get(id).labels.filter(x=>x!==l);},
    markRead:async id=>{data.get(id).seen=true;},markUnread:async id=>{data.get(id).seen=false;},archive:async id=>{data.get(id).inInbox=false;},restore:async id=>{data.get(id).inInbox=true;}};
  return {data,mailbox};
}
async function archived(){
  const config=settings({enabled:true}),now=new Date(NOW),state=emptyState(),{data,mailbox}=box(),persist=async()=>{};
  await makeProposal({messages:[...data.values()],config,state,now});
  await applyApproval({config,state,mailbox,persist,now,approval:{proposal_id:state.proposal.id,revision:state.proposal.revision,selected:['9000']}});
  assert.equal(data.get('9000').inInbox,false);
  return {state,data,mailbox,persist,now,runId:state.journal.runs[0].id};
}
for(const verb of ['restore','markUnread','removeLabel'])test('Undo refused at '+verb+' stays pending and succeeds on the next run',async()=>{
  const a=await archived(),real=a.mailbox[verb];a.mailbox[verb]=async()=>false;
  await undoRun(a);
  const entry=a.state.journal.runs[0].entries[0];
  assert.notEqual(entry.status,'undone','history must not say undone');
  assert.equal(entry.undo_status,'retry');
  a.mailbox[verb]=real;await undoRun(a);
  assert.equal(entry.status,'undone');assert.equal(a.data.get('9000').inInbox,true);
});

// The same through the real adapter, with a library client that answers false.
const ID='9007199254740993001';
async function adapter(options){
  const f=fake(options),refused={},log=[];
  for(const verb of ['messageFlagsAdd','messageFlagsRemove','messageMove','messageCopy']){
    const real=f.Client.prototype[verb];
    f.Client.prototype[verb]=async function(uid,what,...rest){log.push(verb);return refused[verb]?.(what)?false:real.call(this,uid,what,...rest);};
  }
  const mailbox=await connectMailbox(settings(),{GMAIL_USER:'synthetic',GMAIL_APP_PASSWORD:'synthetic'},f.Client);
  return {f,mailbox,refused,log};
}
const persist=async()=>{},now=new Date('2026-02-01T00:00:00Z');
test('every change the adapter makes rejects when the library answers false',async()=>{
  for(const [method,verb] of [['addLabel','messageFlagsAdd'],['removeLabel','messageFlagsRemove'],['markRead','messageFlagsAdd'],['markUnread','messageFlagsRemove'],['archive','messageMove'],['trash','messageMove']]){
    const a=await adapter();a.refused[verb]=()=>true;
    await assert.rejects(a.mailbox[method](ID,'AI/Test'),method);
  }
  const a=await adapter();await a.mailbox.archive(ID);a.refused.messageCopy=()=>true;
  await assert.rejects(a.mailbox.restore(ID),'restore');
});
test('reading a body rejects when the message cannot be made unread again',async()=>{
  const a=await adapter({seen:false});a.refused.messageFlagsRemove=()=>true;
  await assert.rejects(a.mailbox.readBody(ID));
});
test('a refused Dealt is recorded as uncertain and is not repeated',async()=>{
  const a=await adapter(),config=settings({enabled:true}),state=emptyState();
  state.digest.items=[{gmailId:ID,uid:11,category:'finance'}];
  const requests=[{id:'r1',items:[{gmailId:ID,category:'finance'}]}];
  a.refused.messageFlagsAdd=()=>true;
  await applyDealt({config,state,mailbox:a.mailbox,persist,now,requests});
  assert.equal(state.journal.runs[0].entries[0].status,'uncertain');
  const before=a.log.length;a.refused.messageFlagsAdd=null;
  await applyDealt({config,state,mailbox:a.mailbox,persist,now,requests});
  assert.equal(a.log.length,before);
});
test('Undo stays pending when an original label cannot be put back',async()=>{
  const a=await adapter({seen:false}),config=settings({enabled:true}),state=emptyState();
  await makeProposal({messages:(await a.mailbox.scan({after:0,limit:10})).messages,config,state,now});
  await applyApproval({config,state,mailbox:a.mailbox,persist,now,approval:{proposal_id:state.proposal.id,revision:state.proposal.revision,selected:[ID]}});
  a.f.record.labels.delete('Original');a.refused.messageFlagsAdd=what=>what[0]==='Original';
  const run={state,mailbox:a.mailbox,persist,now,runId:state.journal.runs[0].id};
  await undoRun(run);
  assert.equal(state.journal.runs[0].entries[0].undo_status,'retry');
  a.refused.messageFlagsAdd=null;await undoRun(run);
  assert.equal(state.journal.runs[0].entries[0].status,'undone');assert.ok(a.f.record.labels.has('Original'));
});
test('a retried Undo does not mark unread again a mail that was read since',async()=>{
  const cleanup=await archived();
  const config=settings({enabled:true}),state=emptyState(),{data,mailbox}=box(),persist=async()=>{};
  state.digest.items=[{gmailId:'9000',uid:1,category:'finance'}];
  await applyDealt({config,state,mailbox,persist,requests:[{id:'r1',items:[{gmailId:'9000',category:'finance'}]}]});
  for(const a of [cleanup,{state,data,mailbox,persist,runId:state.journal.runs[0].id}]){
    const real=a.mailbox.removeLabel;a.mailbox.removeLabel=async()=>false;
    await undoRun(a);assert.equal(a.data.get('9000').seen,false,'the first Undo restores unread');
    a.data.get('9000').seen=true; // the person reads it
    a.mailbox.removeLabel=real;await undoRun(a);
    assert.equal(a.state.journal.runs[0].entries[0].status,'undone');assert.equal(a.data.get('9000').seen,true);
  }
});
