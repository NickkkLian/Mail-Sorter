// Today's groups and headline, with invented mail only.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {mailKind,todayGroups} from '../board/kinds.mjs';
import {mailKey} from '../mail/scripts/mailbox-key.mjs';
import {RECEIPT,overKind} from '../mail/scripts/signals.mjs';

const mail=(subject,extra={})=>({subject,from:'Northwind <talent@northwind.example>',category:'job',...extra});
const cases=[
  ['employer',mail('Interview for the Data Analyst position')],
  ['employer',mail('Update on your job application to Fernhill Labs')],
  ['employer',mail('Re: Office assistant, your application',{category:'people'})],
  ['employer',mail('Thank you for applying: please book your interview')],
  ['employer',mail('Thank you for your interest in the position of Office Clerk')],
  ['employer',mail('面试邀请：数据分析师')],
  ['employer',mail('回复：数据分析师实习申请',{category:'people'})],
  ['employer',mail('Documents for Thursday',{action:true})],
  ['employer',mail('Your coding assessment',{category:'other',from:'Cedar <no-reply@greenhouse.io>'})],
  ['receipt',mail('Thank you for applying to Harbor Foods')],
  ['receipt',mail('We received your application',{action:true})],
  ['receipt',mail('Maple Freight: application received')],
  ['receipt',mail('已收到您的简历')],
  ['receipt',mail('投递成功')],
  ['receipt',mail('感谢您的申请',{category:'other',from:'no-reply@ashbyhq.com'})],
  ['away',mail('Automatic reply: Office assistant',{category:'people'})],
  ['away',mail('自动回复：周末不在',{category:'finance'})],
  ['alert',mail('10 new jobs for you',{from:'Board <jobalerts@board.example>'})],
  ['receipt',mail('Your application for Night Baker, Mill Street Kitchen was received')],
  // the same opening words with another message in them are an answer, never a receipt
  ['employer',mail('Your application: an offer has been sent')],
  ['employer',mail('Your application for Night Baker: an offer was received for you')],
  ['employer',mail('Your application for Night Baker and the interview plan has been received')],
  ['employer',mail('Your application to Mill Street Kitchen, an invitation was received')],
  ['employer',mail('Two papers are still missing',{action:true,from:'Cedar <no-reply@greenhouse.io>'})],
  // a no-reply address that is no hiring system
  ['need',mail('Your locker key runs out on Sunday',{action:true,from:'Pool <donotreply@pool.example>'})],
  // unsure, or flagged for action outside job mail: it stays with what needs him
  ['need',mail('10 new jobs for you',{from:'Board <jobalerts@board.example>',action:true})],
  ['need',mail('Your application has been received',{category:'finance',from:'Bank <card@bank.example>',action:true})],
  ['need',mail('Please look at this',{category:'people',action:true})],
  ['need',mail('Confirm your tax residency',{category:'official',action:true})],
  ['rest',mail('Weekend offers',{category:'other',from:'shop@store.example'})],
  ['rest',mail('Hello from an old friend',{category:'people'})],
  ['rest',mail('An update to your request')],
  ['rest',{}]
];
test('a mail is told apart by its folder, sender and subject, in English and Chinese',()=>{
  for(const [want,item]of cases)assert.equal(mailKind(item),want,item.subject);
});

test('a mail that asks for action is never folded away unless it is clearly a receipt or an absence note',()=>{
  for(const [,item]of cases)assert.ok(['need','employer','receipt','away'].includes(mailKind({...item,action:true})),item.subject);
});

const now=Date.parse('2026-05-20T12:00:00Z'),ago=days=>new Date(now-days*86400000).toISOString();
test('Today shows new employer mail first, and keeps older, opened, receipts and done apart',()=>{
  const items=[
    mail('Interview invitation',{gmailId:'1',date:ago(1),unread:true}),
    mail('Interview invitation',{gmailId:'2',date:ago(20),unread:true}),
    mail('Interview invitation',{gmailId:'3',date:ago(2),unread:false}),
    mail('Thank you for applying',{gmailId:'4',date:ago(1),unread:true}),
    mail('Automatic reply: hello',{gmailId:'5',date:ago(1),unread:true}),
    mail('Pay the invoice',{gmailId:'6',date:ago(1),category:'finance',action:true}),
    mail('Pay the invoice',{gmailId:'7',date:ago(1),category:'finance',action:true})
  ];
  const groups=todayGroups(items,{now,status:item=>item.gmailId==='7'?'queued':null});
  const ids=Object.fromEntries(Object.entries(groups).map(([key,list])=>[key,list.map(item=>item.gmailId)]));
  assert.deepEqual(ids,{employers:['1'],others:['6'],older:['2'],read:['3'],receipts:['4'],away:['5'],done:['7']});
});

test('the receipt pattern leaves an offer, an interview and an invitation alone',()=>{
  for(const subject of ['Your application: an offer has been sent','Your application for Night Baker, an offer has been received','Your application for Night Baker, interview times and plan was received','Your application to Mill Street Kitchen, an invitation has been received'])assert.equal(RECEIPT.test(subject),false,subject);
  for(const subject of ['Your application has been received','Your application for Night Baker, Mill Street Kitchen was received'])assert.equal(RECEIPT.test(subject),true,subject);
});

test('a receipt that also brings an offer or an invitation stays unread and stands with the employers',()=>{
  const from='Cedar <no-reply@greenhouse.io>',at=Date.now();
  const runner=subject=>overKind({from,subject,date:new Date(at-20*86400000).toISOString(),starred:false},{category:'job',now:at});
  for(const subject of ['Thank you for your application: an offer has been sent','We received your application and have an offer','Thank you for applying, you are invited to meet us','Thank you for applying - congratulations']){assert.equal(runner(subject),null,subject);assert.equal(mailKind({from,subject,category:'job'}),'employer',subject);}
  for(const subject of ['We received your application','Thank you for applying to Mill Street Kitchen']){assert.equal(runner(subject),'applications',subject);assert.equal(mailKind({from,subject,category:'job'}),'receipt',subject);}
});

// Equal to look at is not equal: every mail has its own row, and Done takes the mail of its row and no other.
const handler=(()=>{const source=fs.readFileSync(new URL('../board/mailroom.mjs',import.meta.url),'utf8'),from=source.indexOf("document.addEventListener('click',async event=>{");return source.slice(from,source.indexOf('\n});',from)+4);})();
const press=(items,item)=>{
  let click,marked;const control={dataset:{command:'done',id:mailKey(item)}};
  vm.runInNewContext(handler,{document:{addEventListener:(_,run)=>{click=run;}},bridge:{getMail:()=>({items})},mailKey,mark:all=>{marked=all;}});
  click({target:{closest:selector=>selector==='[data-command]'?control:null}});
  return marked.map(mailKey);
};
const equal=(from,extra={})=>[1,2,3].map(i=>mail('The file is open again',{gmailId:'90'+i,date:ago(i/10),action:true,from,...extra}));
test('Today: three equal mails are three rows, and Done marks only its own; account safety stands first',()=>{
  for(const [from,group] of [['Cedar <no-reply@greenhouse.io>','employers'],['Pool <donotreply@pool.example>','others']]){
    const items=equal(from),shown=todayGroups(items,{now})[group];
    assert.deepEqual(shown.map(item=>item.gmailId),['901','902','903']);
    assert.deepEqual(press(items,shown[0]),[mailKey(items[0])]);
  }
  const safety=mail('A new padlock code',{gmailId:'904',date:ago(3),category:'security',action:true,from:'Shed <noreply@shed.example>'});
  assert.deepEqual(todayGroups([...equal('Pool <donotreply@pool.example>'),safety],{now}).others.map(item=>item.gmailId),['904','901','902','903']);
});
test('All mail: Done on one of two equal mails leaves the other, also with the same id in another mailbox',()=>{
  const items=[...equal('Cedar <no-reply@greenhouse.io>').slice(0,2),...equal('Cedar <no-reply@greenhouse.io>',{mailbox:'secondary'}).slice(0,2)];
  for(const item of items)assert.deepEqual(press(items,item),[mailKey(item)]);
});

test('the last change adds up both mailboxes and gives each its own button',()=>{
  const source=fs.readFileSync(new URL('../board/mailroom.mjs',import.meta.url),'utf8');
  const cut=(from,to)=>source.slice(source.indexOf(from),source.indexOf(to,source.indexOf(from)));
  const run=(id,mailbox,n,at='2026-05-20T15:00:00')=>({id,type:'run',kind:'cleanup',mailbox,mailbox_address:mailbox+'@example.com',at,entries:Array.from({length:n},()=>({action:'archive',status:'done'}))});
  const say=rows=>vm.runInNewContext(cut('function lastChange(','function doneRows(')+';lastChange()',{changeRows:()=>rows,t:x=>x,esc:String,formatDay:()=>'May 20',boxName:a=>a.split('@')[0],mailboxLabel:String,
    undoStatus:()=>'',review:{data:{undo:{requests:[]}}},noWrite:()=>false,count:String,button:(label,command,extra)=>`[${label} ${extra.match(/data-id="(.*?)"/)[1]}]`}).replace(/<[^>]*>/g,' ').replace(/\s+/g,' ').trim();
  assert.equal(say([run('a','ann',2),run('b','bob',3),run('c','ann',1,'2026-05-19T15:00:00')]),'May 20: 5 moved out ann: 2 moved out [Put back a] bob: 3 moved out [Put back b]');
  assert.equal(say([run('a','ann',2),run('c','ann',1,'2026-05-19T15:00:00')]),'May 20: 2 moved out [Put back a]');
});

test('the headline is right for none, one and many, in both languages',()=>{
  const source=fs.readFileSync(new URL('../board/mailroom.mjs',import.meta.url),'utf8');
  const part=name=>{const start=source.indexOf('function '+name+'('),end=source.indexOf('\n}\n',start)+2;return source.slice(start,end);};
  const countLine=source.match(/^const count=.*$/m)[0];
  const say=(employers,others,zh)=>vm.runInNewContext(countLine+'\n'+part('headline')+';headline(groups,mail)',
    {groups:{employers:Array(employers).fill({unread:true}),others:Array(others).fill({})},mail:{updated_at:'x'},bridge:{loadError:()=>null,loading:()=>false},t:(en,cn)=>zh?cn:en,esc:x=>x}).replace(/<[^>]*>/g,'');
  assert.equal(say(0,0),'Nothing needs you');assert.equal(say(0,0,true),'没有要你处理的');
  assert.equal(say(1,0),'1 from an employer, not opened yet');assert.equal(say(3,2),'3 from employers, not opened yet');
  assert.equal(say(1,0,true),'1 封雇主来信，还没打开');assert.equal(say(3,0,true),'3 封雇主来信，还没打开');
  assert.equal(say(0,1),'1 thing for you');assert.equal(say(0,4),'4 things for you');assert.equal(say(0,4,true),'4 件事要你看');
});
