import {test} from 'node:test';
import {settings} from '../mail/scripts/settings.mjs';
import {safeText,redact,stripHistory,calendarEnd,modelInput} from '../mail/scripts/privacy.mjs';
import {createEvaluator,modelClassifier} from '../mail/scripts/intelligence.mjs';
import {complete,config as llmConfig} from '../mail/scripts/llm.mjs';
import {emptyState,runCycle,memoryOf,ruleHash} from '../mail/scripts/core.mjs';
import {message,NOW} from '../eval/synthetic.mjs';
const check=x=>{if(!x)throw Error('Privacy expectation failed (data suppressed)');};
const now=new Date(NOW),base=settings({enabled:true}),canary='BODY-CANARY-NOT-FOR-STORAGE';
const mail=message({subject:'Verification code'}),agree={category:'notice',kind:'notice',action:false,ends:null,enough:false,orders:false};
// A mail that no rule and no header decides.
const open=message({subject:'Unknown notice',bulk:true});
test('body switch off prevents fetching and rule matches avoid model requests',async()=>{
  let fetches=0,models=0;const v=await createEvaluator({config:base,mailbox:{readBody:async()=>{fetches++;}},classify:async()=>{models++;return agree;},now})(mail);check(v.rule==='O1'&&fetches===0&&models===0);
});
test('protected mail is judged by its header; its text is read only when the owner allowed that too',async()=>{
  for(const allowed of [false,true]){
    let bodies=0,models=0;const evaluate=createEvaluator({config:{...base,read_bodies:true,read_protected:allowed},mailbox:{readBody:async()=>{bodies++;return 'Nothing to do.';}},classify:async()=>{models++;return agree;},now});
    for(const patch of [{starred:true},{everWritten:true},{labels:['AI/Money']}]){const v=await evaluate({...open,...patch});check(v.rule===null);}
    check(bodies===(allowed?3:0)&&models===(allowed?6:3));
  }
});
test('redacts cards, spaced digits, account identifiers, short suffixes, and IBANs',()=>{
  const numbers=['4111111111111111','4111 1111 1111 1111','123456789','GB82 WEST 1234 5698 7654 32','account ending in 1234','acct: ABCD12345'];
  for(const value of numbers){const v=redact(value);check(!v.includes('4111')&&!v.includes('1234')&&!v.includes('GB82')&&!v.includes('ABCD12345'));}
  check(safeText('&#52;&#49;&#49;&#49;&#49;&#49;&#49;&#49;&#49;&#49;&#49;&#49;&#49;&#49;&#49;&#49;').includes('[NUMBER]'));
});
test('HTML/plain quoted history and forwarded sections are stripped before model calls',()=>{
  for(const input of ['Current\nOn yesterday Someone wrote:\n'+canary,'<p>Current</p><blockquote>'+canary+'</blockquote>','<div>Current</div><div class="gmail_quote">'+canary+'</div>','Current\n> '+canary,'Current\n-----Original Message-----\n'+canary])check(!stripHistory(input).includes(canary));
  check(!safeText('<script>'+canary+'</script>Current').includes(canary));check(safeText('a '.repeat(4500),128).length>=126&&safeText('中'.repeat(9000),128).length===128&&!/\d/.test(safeText('中'.repeat(125)+'48291377',128)));
});
test('all model-visible fields are sanitized and body length is bounded',async()=>{
  const cfg=settings({...base,read_bodies:true,body_max_chars:128}),sent=[];
  const evaluate=createEvaluator({config:cfg,mailbox:{readBody:async()=> 'Current card 4111 1111 1111 1111\n'+'x '.repeat(4500)+'\nOn yesterday Person wrote:\n'+canary},classify:async x=>{sent.push(x);return agree;},now});
  await evaluate({...open,from:'sender12345678@service.example',subject:'Notice 12345678'});
  check(sent.length===2&&sent[0].text===undefined&&sent[1].text.length<=128+60&&!JSON.stringify(sent).includes('12345678')&&!JSON.stringify(sent).includes('4111')&&!JSON.stringify(sent).includes(canary));
});
test('the end day of an attached invitation is read without storing the body',async()=>{
  const cfg={...base,read_bodies:true},text='BEGIN:VCALENDAR\nDTEND:20260101T150000Z\nEND:VCALENDAR\n'+canary,m=message({subject:'Invitation: quarterly event',bulk:true});
  const evaluate=createEvaluator({config:cfg,mailbox:{readBody:async()=>text},classify:async()=>({...agree,kind:'event'}),now}),v=await evaluate(m);
  check((await createEvaluator({config:base,mailbox:{},now})(m)).rule===null);check(v.rule==='O3'&&v.ends==='2026-01-01'&&v.read===true);
  check(!JSON.stringify(v).includes(canary));check(calendarEnd('DTEND;TZID=America/Toronto:20260101T150000')==='2026-01-01'&&calendarEnd('DTEND:20261399')===null);
});
test('a text with a receipt, an incident or something open keeps the mail; a running offer waits for its last day',async()=>{
  const cases=[{category:'finance',kind:'receipt'},{category:'security',kind:'account'},{action:true},{kind:'offer',category:'news',ends:'2027-01-01'},{category:'other',kind:'other'}];
  for(const patch of cases){const v=await createEvaluator({config:{...base,read_bodies:true},mailbox:{readBody:async()=>'text'},classify:async x=>x.text?{...agree,...patch}:agree,now})({...open,tab:'primary'});check(!v.rule&&v.category===(patch.category||'notice')&&v.action===(patch.action===true));}
});
test('a model alone never cleans: what it read is only offered, never moved by an automatic rule',async()=>{
  const old={...open,date:'2026-01-01T12:00:00.000Z'},v=await createEvaluator({config:{...base,read_bodies:true},mailbox:{readBody:async()=>'text'},classify:async()=>agree,now})(old);
  check(v.rule==='O6'&&v.read===true);
  const cfg=settings({...base,approval_mode:'eligible_rules',rules:{O6:{auto:true}}}),state=emptyState(),policy=ruleHash(cfg,'O6');let moved=0;
  state.digest.items=[{gmailId:old.gmailId,category:'notice',kind:'notice',by:'text',action:false,date:old.date}];
  for(let i=40;i>=0;i--)state.journal.reviews.push({rule:'O6',policy,at:new Date(now-i*86400000).toISOString(),reviewed:1,rejected:0,complete:true});
  const mailbox={get:async()=>old,scan:async()=>({messages:[old],done:true,uidValidity:'1'}),addLabel:async()=>{},archive:async()=>{moved++;}},evaluate=createEvaluator({config:cfg,mailbox,now,memory:memoryOf(state,cfg)});
  await runCycle({config:cfg,state,mailbox,persist:async()=>{},now,evaluate});
  check(moved===0&&state.proposal.items.length===1&&state.proposal.items[0].read===true);
});
test('model prose, extra fields, error echoes and fetch failures never persist or log body',async()=>{
  for(const fail of ['extra','kind','throw','fetch']){const state=emptyState(),cfg={...base,read_bodies:true},mailbox={readBody:async()=>{if(fail==='fetch')throw Error(canary);return canary;},scan:async()=>({messages:[open],done:true,uidValidity:'1'}),addLabel:async()=>{}},evaluate=createEvaluator({config:cfg,mailbox,classify:async x=>{if(!x.text)return agree;if(fail==='throw')throw Error(canary);return fail==='kind'?{...agree,kind:canary}:{...agree,reason:canary};},now});
    await runCycle({config:cfg,state,mailbox,persist:async()=>{},now,evaluate});check(state.digest.items[0].classification_status&&!JSON.stringify(state).includes(canary));
  }
});
test('digest persists only fixed reasons and metadata, never model/body content',async()=>{
  const state=emptyState(),cfg={...base,read_bodies:true},evaluate=createEvaluator({config:cfg,mailbox:{readBody:async()=>canary},classify:async()=>({...agree,category:'job',kind:'application',action:true}),now});
  const mailbox={scan:async()=>({messages:[open],done:true,uidValidity:'1'}),addLabel:async()=>{}};
  await runCycle({config:cfg,state,mailbox,persist:async s=>{check(!JSON.stringify(s).includes(canary));},now,evaluate});check(state.digest.items[0].category==='job'&&state.digest.items[0].action);
});
test('classifier retries with bounded attempts and emits only generic errors',async()=>{
  let count=0;const classify=modelClassifier({LLM_PROVIDER:'openai-compatible',LLM_MODEL:'mock',LLM_BASE_URL:'http://unused.invalid'},{maxRetries:3,wait:async()=>{},completeImpl:async()=>{count++;throw Error(canary);}});
  let safe=false;try{await classify(modelInput(mail,base));}catch(e){safe=!e.message.includes(canary);}check(count===3&&safe);
});
test('all provider errors discard echoed HTTP and network content without local servers',async()=>{
  for(const provider of ['anthropic','openai','gemini','openai-compatible']){
    const cfg=llmConfig({provider,model:'mock',baseUrl:'https://unused.invalid',apiKey:'synthetic-placeholder'});
    for(const fetchImpl of [async()=>({ok:false,status:400,text:async()=>canary}),async()=>{throw Error(canary);}]){
      let safe=false;try{await complete(cfg,'','',{fetchImpl});}catch(e){safe=!e.message.includes(canary);}check(safe);
    }
  }
});
test('a mail is read and asked about once; later runs and the cleanup list use the earlier decision',async()=>{
  const state=emptyState(),cfg={...base,read_bodies:true};let calls=0,bodies=0;const mailbox={readBody:async()=>{bodies++;return canary;},scan:async()=>({messages:[open],done:true,uidValidity:'1'}),addLabel:async()=>{}};
  for(let run=0;run<3;run++){const evaluate=createEvaluator({config:cfg,mailbox,classify:async()=>{calls++;return agree;},now,memory:memoryOf(state,cfg)});await runCycle({config:cfg,state,mailbox,persist:async()=>{},now,evaluate,force:true});}
  check(calls===2&&bodies===1&&state.digest.items[0].category==='notice'&&state.digest.items[0].by==='text'&&state.proposal.items.length===1);
});
