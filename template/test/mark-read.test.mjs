import '../scripts/offline-guard.mjs';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {settings} from '../mail/scripts/settings.mjs';
import {policyHash} from '../mail/scripts/rules.mjs';
import {overKind,READ_KIND_KEYS} from '../mail/scripts/signals.mjs';
import {emptyState,makeProposal,markOverRead,runCycle} from '../mail/scripts/core.mjs';
import {connectMailbox} from '../mail/scripts/imap.mjs';
import {main} from '../mail/scripts/classify.mjs';
import {message} from '../eval/synthetic.mjs';
import {fake} from './helpers/fake-imap.mjs';
const now=new Date('2026-10-31T12:00:00Z'),old='2026-08-01T00:00:00Z';
const kind=(from,subject,more={},facts={})=>overKind({from:`Name <${from}>`,subject,date:old,starred:false,...more},{now,...facts});

test('mail that is over by itself gets its group',()=>{
  for(const [expected,from,subject,more,facts] of [
    ['job_alerts','jobalerts-noreply@board.example','Shop Assistant at Fern Books and 4 other jobs'],
    ['job_alerts','jobalerts-noreply@board.example','Contract Analyst at Fern Books',{},{category:'official'}],
    ['applications','no-reply@hire.lever.co','Thank you for applying to Fern Books',{},{category:'job'}],
    ['applications','careers@fern.example','We received your application',{},{category:'people'}],
    ['payments','alerts@bank.example','Interac e-Transfer sent',{},{category:'finance'}],
    ['payments','receipts@shop.example','Your receipt from Fern Books'],
    ['payments','noreply@bank.example','Your e-statement is ready',{},{category:'finance'}],
    ['orders','shipment-tracking@shop.example','Shipped: "Blue lamp"'],
    ['sign_ins','noreply@service.example','New sign-in on your account',{},{category:'security'}],
    ['sign_ins','noreply@service.example','Steam 上有新的登录操作',{},{category:'security'}],
    ['codes','service@shop.example','Your verification code is ready'],
    ['events','host@calendar.luma-mail.com','Garden Day is starting tomorrow',{},{category:'people'}],
    ['newsletters','hello@fern.example','Ten plants for a dark room',{bulk:true}],
    ['newsletters','newsletters-noreply@paper.example','Markets this week',{bulk:true},{category:'finance'}],
    ['notices','info@fern.example',"We've updated our Terms and Privacy Notice"],
    ['notices','notifications@github.com','[someone/project] Run failed: Check - main (abc1234)',{list:true}],
    ['notices','ada@people.example','Automatic reply: Position at Fern Books'],
    ['job','noreply@fern.example','A look at our team',{},{category:'job'}],
    ['school','me@school.example','转发: Free access week for students',{},{category:'school',forwarders:['me@school.example']}],
    ['travel','noreply@stay.example','Trip on 2026-08-04',{},{category:'travel'}],
    ['cleanup','notify@app.example','Three people looked at your page',{},{cleanup:true}]
  ])assert.equal(kind(from,subject,more,facts),expected,subject);
});
test('mail that may still need him stays unread, whatever group it resembles',()=>{
  for(const [from,subject,more,facts] of [
    ['ada@people.example','Lunch on Sunday?'],['ada@people.example','Your receipt from Saturday'],
    ['no-reply@hire.lever.co','Thank you for applying: book your interview',{},{category:'job'}],
    ['no-reply@hire.lever.co','Next steps for your application at Fern Books',{},{category:'job'}],
    ['no-reply@hire.lever.co','A quick question',{},{category:'job'}],['talent@fern.example','Are you free on Tuesday?',{},{category:'job'}],['noreply@fern.example','Do you play the piano?',{bulk:true},{category:'job'}],['noreply@fern.example','Your recent job application for Shop Assistant',{},{category:'job'}],['Fern Careers <noreply@fern.example>','Shop Assistant (12) at Fern Books',{},{category:'job'}],
    ['noreply@phone.example','Your bill is ready',{},{category:'finance'}],['noreply@bank.example','Payment due soon',{},{category:'finance'}],
    ['noreply@bank.example','Your payment has failed',{},{category:'finance'}],['noreply@shop.example','Payment received, but action required'],
    ['noreply@service.example','Your token is about to expire'],['noreply@service.example','Security alert',{},{category:'security'}],
    ['noreply@service.example','New sign-in from an unknown device',{},{category:'security'}],['noreply@service.example','Suspicious login blocked',{bulk:true}],
    ['noreply@notification.canada.ca','Your receipt'],['noreply@cra.gc.ca','Notice'],['noreply@school.example','Documents are required by Friday',{},{category:'school'}],
    ['noreply@air.example','Your flight to Lisbon is confirmed',{},{category:'travel'}],['noreply@air.example','Trip on 2026-11-20',{},{category:'travel'}],
    ['host@calendar.luma-mail.com','Registration pending approval for Garden Day',{bulk:true}],
    ['hello@fern.example','Re: your order was shipped',{bulk:true}],['member@club.example','Who can bring chairs?',{list:true,bulk:true}],
    ['me@school.example','转发: Free access week for students',{},{category:'school'}],
    ['alerts@bank.example','Interac e-Transfer sent',{starred:true}],['alerts@bank.example','Interac e-Transfer sent',{needsReply:true}],
    ['alerts@bank.example','Interac e-Transfer sent',{everWritten:true}],['alerts@bank.example','Interac e-Transfer sent',{},{flagged:true}],
    ['noreply@fern.example','Something unclear'],['noreply@phone.example','请确认您的地址',{bulk:true}]
  ])assert.equal(kind(from,subject,more,facts),null,subject);
  assert.equal(kind('alerts@bank.example','Interac e-Transfer sent',{date:'2026-10-25T00:00:00Z'}),null,'too recent');
  assert.equal(kind('noreply@bank.example','Your e-statement is ready',{date:'2026-10-10T00:00:00Z'}),null,'a statement can still have a due date');
});

function setup(mode='on',mark={}){
  const config=settings({enabled:true,mark_read:{mode,...mark},protected:{senders:['alerts@bank.example']}}),state=emptyState(),calls=[];let saved;
  const rows=[{subject:'Verification code'},{from:'Bank <alerts@bank.example>',subject:'Interac e-Transfer sent',labels:['AI/Money']},{subject:'Verification code',starred:true},{from:'Ada <ada@people.example>',subject:'Lunch on Sunday?'}]
    .map((x,i)=>message({uid:i+1,gmailId:String(100+i),date:old,seen:false,tab:'primary',from:'Shop <no-reply@shop.example>',...x}));
  const data=new Map(rows.map(m=>[m.gmailId,m]));
  // Any other change would throw: there is no archive, label or restore here.
  const mailbox={scan:async()=>({messages:[],done:true,uidValidity:'1'}),
    scanReview:async({marked=[]})=>({messages:[...data.values()].filter(m=>!m.seen||marked.some(x=>x.uid===m.uid&&x.gmailId===m.gmailId)).map(m=>({...structuredClone(m),...(m.seen?{markedRead:true}:{})})),done:true}),
    get:async id=>structuredClone(data.get(id)),markUnread:async id=>{calls.push('unread:'+id);data.get(id).seen=false;},
    setSeen:async(items,seen)=>{const ids=[];for(const {gmailId} of items){const m=data.get(gmailId),entry=saved.journal.runs.at(-1).entries.find(e=>e.gmailId===gmailId);assert.equal(seen?entry.status:entry.undo_status,'intent');if(!m.inInbox||seen&&m.starred)continue;m.seen=seen;calls.push((seen?'read:':'unread:')+gmailId);ids.push(gmailId);}return ids;}};
  return {config,state,data,calls,mailbox,now,persist:async s=>{saved=structuredClone(s);}};
}
test('on marks finished mail, also from a protected sender; it stays in the Inbox and every change is listed by group',async()=>{
  const x=setup(),{list,...r}=await markOverRead(x);
  assert.deepEqual(x.calls,['read:100','read:101']);assert.deepEqual(r,{at:now.toISOString(),mode:'on',unread:4,kinds:{codes:1,payments:1},stays:2,marked:2});
  assert.deepEqual(x.state.journal.runs[0].entries.map(e=>[e.gmailId,e.read_kind,e.status]),[['100','codes','done'],['101','payments','done']]);
  assert([...x.data.values()].every(m=>m.inInbox));assert.deepEqual(x.state.digest.marked_read,r);
});
test('off does nothing, the trial changes nothing and lists each mail, a switched-off group stays unread',async()=>{
  assert.equal(await markOverRead(setup('off')),null);assert.equal(settings().mark_read.mode,'off');
  for(const bad of [{mode:true},{kinds:{other:true}},{kinds:{codes:'yes'}},{forwarders:['x']},{extra:1}])assert.throws(()=>settings({mark_read:bad}));
  const x=setup('count'),r=await markOverRead(x);assert.deepEqual(x.calls,[]);assert.equal(x.state.journal.runs.length,0);
  assert.deepEqual(r.list.map(m=>[m.kind,m.subject]),[['codes','Verification code'],['payments','Interac e-Transfer sent']]);
  const y=setup('on',{kinds:{payments:false}});await markOverRead(y);assert.deepEqual(y.calls,['read:100']);
});
test('Undo works for one group, then for the run; a mail set back is not marked again',async()=>{
  const x=setup();await markOverRead(x);const id=x.state.journal.runs[0].id;x.calls.length=0;
  await runCycle({...x,undoRequests:[{run_id:id,read_kind:'payments'}]});assert.deepEqual(x.calls,['unread:101']);
  x.data.get('100').inInbox=false; // archived since: goes the slower way
  await runCycle({...x,undoRequests:[{run_id:id}]});assert.deepEqual(x.calls,['unread:101','unread:100']);
  x.data.get('100').inInbox=true;assert.equal((await markOverRead(x)).marked,0);assert.equal(x.calls.length,2);assert.equal(x.state.journal.reviews.length,0);
});
test('mail he starred or opened since the scan is not listed; a refused change leaves no trace, a lost one can be undone',async()=>{
  const x=setup(),change=x.mailbox.setSeen;x.mailbox.setSeen=async(items,seen)=>{x.data.get('100').starred=true;return change(items,seen);};
  await markOverRead(x);assert.deepEqual(x.state.journal.runs[0].entries.map(e=>e.gmailId),['101']);
  const y=setup();y.mailbox.setSeen=async()=>{throw Object.assign(Error('no'),{refused:true});};await markOverRead(y);assert.equal(y.state.journal.runs.length,0);
  const z=setup();z.mailbox.setSeen=async()=>{throw Error('lost');};await markOverRead(z);assert(z.state.journal.runs[0].entries.every(e=>e.status==='uncertain'));
});
test('mail marked by the runner stays in the archive review; mail he opened himself does not',async()=>{
  const x=setup();x.data.get('103').seen=true;await markOverRead(x);await runCycle({...x,force:true});
  assert.deepEqual(x.state.proposal.items.map(i=>[i.gmailId,i.unread]),[['100',false]]);
  await runCycle({...x,force:true});assert.equal(x.state.proposal.items.length,1,'a waiting list keeps it');
  const opened=setup();opened.data.get('100').seen=true;await runCycle({...opened,force:true});assert.equal(opened.state.proposal.items.length,0);
  const p=await makeProposal({messages:[{...opened.data.get('100')}],config:opened.config,state:emptyState(),now});assert.equal(p.items.length,0);
});
test('Gmail adapter changes many messages in one step and only the ones that still match',async()=>{
  const f=fake({seen:false}),box=await connectMailbox(settings(),{GMAIL_USER:'a',GMAIL_APP_PASSWORD:'b'},f.Client),id=String(f.record.emailId);
  assert.deepEqual(await box.setSeen([{uid:11,gmailId:'1'}],true),[]);assert(!f.flags.has('\\Seen'));
  assert.deepEqual(await box.setSeen([{uid:11,gmailId:id}],true),[id]);assert(f.flags.has('\\Seen'));
  assert.deepEqual((await box.scanReview({limit:5})).messages,[]);assert.equal((await box.scanReview({limit:5,marked:[{uid:11,gmailId:id}]})).messages[0].markedRead,true);
  assert.deepEqual(await box.setSeen([{uid:11,gmailId:id}],false),[id]);assert(!f.flags.has('\\Seen'));
  f.flags.add('\\Flagged');assert.deepEqual(await box.setSeen([{uid:11,gmailId:id}],true),[]);await box.close();
});
test('switching the setting keeps a waiting review and its approval valid',()=>{
  assert.equal(new Set(['off','count','on'].map(mode=>policyHash({mark_read:{mode}}))).size,1);
});
test('the page names every group',()=>{
  const source=fs.readFileSync(new URL('../board/mailroom.mjs',import.meta.url),'utf8'),names=source.match(/const READ_NAMES=\{(.*)\};/)[1];
  for(const key of READ_KIND_KEYS)assert(names.includes(key+':['),key);
});
test('a cleanup that uses up its time still leaves time for the unread count; the trial list is saved',async()=>{
  const x=setup('count'),root=fs.mkdtempSync(new URL('../.tmp-mark-',import.meta.url));let tick=0,archived=0;const lines=[];
  try{
    const many=Array.from({length:40},(_,i)=>message({uid:i+1,gmailId:String(500+i),subject:'Verification code',date:old,seen:false}));
    await makeProposal({messages:many,config:x.config,state:x.state,now});const p=x.state.proposal,inbox=new Map(many.map(m=>[m.gmailId,m]));
    for(const [n,d] of Object.entries({'config.json':x.config,'mail.json':x.state.digest,'runtime.json':x.state.runtime,'cleanup-proposal.json':p,'cleanup-log.json':x.state.journal,'cleanup-approval.json':{proposal_id:p.id,revision:p.revision,selected:p.items.map(i=>i.gmailId)}}))fs.writeFileSync(root+'/'+n,JSON.stringify(d));
    const mailbox={...x.mailbox,get:async id=>structuredClone(inbox.get(id)),addLabel:async()=>{},markRead:async()=>{},archive:async id=>{inbox.get(id).inInbox=false;archived++;tick+=60000;},inboxCounts:async()=>({inbox_unread_primary:3,inbox_unread_all:9}),close:async()=>{}};
    assert.equal(await main({root,env:{ANTHROPIC_API_KEY:'synthetic-placeholder',RUN_BUDGET_MINUTES:'20',GMAIL_USER:'synthetic',GMAIL_APP_PASSWORD:'synthetic'},clock:()=>tick,connect:async()=>mailbox,output:line=>lines.push(line)}),0,lines.join('\n'));
    assert.equal(archived,18);const digest=JSON.parse(fs.readFileSync(root+'/mail.json'));assert.equal(digest.inbox_history.at(-1).inbox_unread_primary,3);assert.equal(digest.mailboxes.primary.marked_read.kinds.payments,1);
    assert.equal(JSON.parse(fs.readFileSync(root+'/mark-read-list.json')).primary.length,2);
    assert(lines.some(line=>line.includes('"payments":1'))&&!lines.some(line=>/e-Transfer|bank\.example/.test(line)),'the run output holds counts only');
  }finally{fs.rmSync(root,{recursive:true,force:true});}
});
