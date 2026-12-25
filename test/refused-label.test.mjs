import '../scripts/offline-guard.mjs';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {settings} from '../mail/scripts/settings.mjs';
import {emptyState,runCycle} from '../mail/scripts/core.mjs';
import {connectMailbox} from '../mail/scripts/imap.mjs';
import {main} from '../mail/scripts/classify.mjs';
// Five invoices in an Inbox. refuse: Gmail answers false for that mail. dropAt: the connection ends while it is labelled.
function gmail(){
  const g={refuse:new Set(),dropAt:null,attempts:[],mails:Array.from({length:5},(_,i)=>({uid:11+i,emailId:BigInt(9000+i),threadId:String(500+i),inInbox:true,labels:new Set(),flags:new Set(),
    envelope:{from:[{address:'billing@utility.example'}],subject:'Your invoice is ready',date:new Date('2026-01-01')},internalDate:new Date('2026-01-01'),bodyStructure:{type:'text/plain',part:'1',size:5}}))};
  g.Client=class{
    constructor(){this.usable=true;this.box='';this.mailbox={uidValidity:9n};}on(){}async connect(){}async logout(){}
    async list(){return ['All','Trash','Sent'].map(x=>({path:x,specialUse:'\\'+x}));}
    async mailboxOpen(box){if(!this.usable)throw Object.assign(Error('closed'),{code:'NoConnection'});this.box=box;}
    async search(query){const here=this.box==='INBOX'?g.mails.filter(m=>m.inInbox):[];if(query.emailId)return here.filter(m=>String(m.emailId)===query.emailId).map(m=>m.uid);if(query.gmailRaw&&query.gmailRaw!=='category:primary')return [];return here.map(m=>m.uid);}
    async *fetch(uids){for(const m of g.mails)if(uids.includes(m.uid))yield m;}
    async fetchOne(uid){return g.mails.find(m=>m.uid===uid);}
    async mailboxCreate(){}
    async messageFlagsAdd(uid,labels){const m=g.mails.find(x=>x.uid===uid),id=String(m.emailId);g.attempts.push(id);if(g.dropAt===id)this.usable=false;if(!this.usable||g.refuse.has(id))return false;for(const l of labels)m.labels.add(l);return true;}
  };
  g.labelled=()=>g.mails.filter(m=>m.labels.size).map(m=>String(m.emailId));
  return g;
}
const env={GMAIL_USER:'synthetic@mail.example',GMAIL_APP_PASSWORD:'synthetic'},now=new Date('2026-02-01T00:00:00Z'),config=settings({enabled:true});
async function run(g,state,phase='all'){
  const mailbox=await connectMailbox(config,env,g.Client);g.attempts=[];
  return runCycle({config,state,mailbox,persist:async()=>{},now,phase,evaluate:async()=>({category:'finance',action:true,rule:null,reason:'Keep signal'})});
}
const status=(state,id)=>state.digest.items.find(x=>x.gmailId===id)?.classification_status;
test('one refused label among five does not stop the mails after it',async()=>{
  const g=gmail(),state=emptyState();g.refuse.add('9002');
  await run(g,state);
  assert.deepEqual(g.labelled(),['9000','9001','9003','9004']);
  assert.equal(g.attempts.filter(id=>id==='9002').length,1,'one attempt in one run');
  assert.deepEqual(state.runtime.unlabelled,['9002']);
  assert.equal(status(state,'9002'),'label_refused');assert.ok(g.mails[2].inInbox);
  g.refuse.clear();await run(g,state);
  assert.deepEqual(g.attempts,['9002']);assert.equal(g.labelled().length,5);
  assert.deepEqual(state.runtime.unlabelled,[]);assert.equal(status(state,'9002'),undefined);
});
test('all five refused: each is tried once and all stay listed',async()=>{
  const g=gmail(),state=emptyState();for(const m of g.mails)g.refuse.add(String(m.emailId));
  assert.equal((await run(g,state,'sort')).sorted,true);
  assert.equal(g.attempts.length,5);assert.equal(state.runtime.unlabelled.length,5);
});
test('refused again in a second run stays listed once, and new mail is still sorted',async()=>{
  const g=gmail(),state=emptyState(),later=g.mails.splice(4);g.refuse.add('9001');
  await run(g,state,'sort');g.mails.push(...later);await run(g,state,'sort');
  assert.deepEqual(g.attempts,['9004','9001']);assert.deepEqual(state.runtime.unlabelled,['9001']);
  g.mails[1].inInbox=false;await run(g,state,'sort');
  assert.deepEqual(state.runtime.unlabelled,[],'a mail that left the Inbox is no longer retried');
});
test('a connection lost after a refusal stops the run',async()=>{
  const g=gmail(),state=emptyState();g.refuse.add('9001');g.dropAt='9002';
  assert.equal((await run(g,state,'sort')).sorted,false);
  assert.deepEqual(g.attempts,['9000','9001','9002']);
  assert.deepEqual(state.runtime.unlabelled,['9001']);assert.equal(state.digest.lastUid,12);
  g.refuse.clear();g.dropAt=null;await run(g,state,'sort');
  assert.equal(g.labelled().length,5);assert.deepEqual(state.runtime.unlabelled,[]);
});
test('the run says how many mails are still without the label Gmail refused',async t=>{
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'refused-'));t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
  fs.writeFileSync(path.join(root,'config.json'),JSON.stringify(config));
  const g=gmail(),lines=[];for(const id of ['9001','9003'])g.refuse.add(id);
  await main({root,env,connect:(c,e)=>connectMailbox(c,e,g.Client),output:line=>lines.push(line)});
  assert.ok(lines.some(line=>line.includes('refused the label of 2 mail')),lines.join('\n'));
});
