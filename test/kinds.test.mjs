// Today's groups and headline, with invented mail only.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {mailKind,todayGroups} from '../board/kinds.mjs';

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
