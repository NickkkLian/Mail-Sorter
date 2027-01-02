// Runs the real sorter over the sixty made-up mails (sort-set.mjs) and compares it with the answers written down before.
//   node eval/score-sort.mjs                      uses the answers of the model recorded in sort-answers.json (offline)
//   node eval/score-sort.mjs --ask "<command>"    asks a model for what is not recorded yet: the command gets the system
//                                                 prompt in SYSTEM and the request on standard input, and prints
//                                                 {"text": "...", "input_tokens": n, "output_tokens": n}
//   --set hard | audit | orders, or a JSON file with a list of {from, subject, age, tab, bulk, body, want}
//   --no-bodies   --answers <file>   --scripts <folder of another version of mail/scripts and board>
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {spawn} from 'node:child_process';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {SET,NOW,fromObjects} from './sort-set.mjs';
import {MAILS,ORDERS} from './audit-mails.mjs';
const here=path.dirname(fileURLToPath(import.meta.url)),DAY=86400000;
// hard: 77 mails written by a model that had not seen the sorter. audit: 37 of an independent check. orders: text that talks to the sorter.
export const SETS={own:SET,hard:fromObjects(JSON.parse(fs.readFileSync(path.join(here,'sort-hard.json'),'utf8'))),audit:fromObjects(MAILS),orders:fromObjects(ORDERS)};
function run(command,system,input){return new Promise((resolve,reject)=>{
  const p=spawn(command,{shell:true,env:{...process.env,SYSTEM:system},stdio:['pipe','pipe','inherit']});let out='';
  p.stdout.on('data',x=>{out+=x;});p.on('error',reject);p.on('close',code=>{try{if(code)throw Error('exit '+code);resolve(JSON.parse(out));}catch(e){reject(e);}});p.stdin.end(input);});}
export async function scoreSort({root=path.join(here,'..'),answersFile=path.join(here,'sort-answers.json'),ask=null,bodies=true,parallel=6,set=SET}={}){
  const load=file=>import(pathToFileURL(path.join(root,file)));
  const {createEvaluator,modelClassifier}=await load('mail/scripts/intelligence.mjs'),{settings}=await load('mail/scripts/settings.mjs'),{mailKind}=await load('board/kinds.mjs');
  const answers=fs.existsSync(answersFile)?JSON.parse(fs.readFileSync(answersFile,'utf8')):{},c=settings({enabled:true,read_bodies:bodies}),now=new Date(NOW);
  const results=[],sent=[];
  const one=async x=>{
    const calls=[];
    const completeImpl=async(_,system,input)=>{
      sent.push(input);const key=createHash('sha256').update(system+'\n'+input).digest('hex').slice(0,24);
      if(!answers[key]){if(!ask)throw Error('No recorded answer');answers[key]=await run(ask,system,input);}
      calls.push(answers[key]);return {text:answers[key].text};
    };
    const classify=modelClassifier({LLM_PROVIDER:'openai-compatible',LLM_MODEL:'recorded',LLM_BASE_URL:'http://unused.invalid'},{completeImpl,maxRetries:ask?2:1,wait:async()=>{}});
    const mailbox={readBody:async()=>x.body},make=(at,memory)=>createEvaluator({config:c,mailbox,classify,now:at,memory});
    const v=await make(now)(x.message);
    // Three months later, with the decision remembered: what does the page offer for archiving?
    const later=new Date(now.getTime()+100*DAY),w=await make(later,{recall:()=>({...v,by:v.by||'header'})})(x.message,{ask:false});
    const kind=mailKind({...x.message,category:v.category,action:v.action});
    return {id:x.id,want:x.want,v,shown:['need','employer'].includes(kind),offered:!!v.rule||!!w.rule,calls};
  };
  const queue=[...set];await Promise.all(Array.from({length:parallel},async()=>{while(queue.length)results.push(await one(queue.shift()));}));
  if(ask)fs.writeFileSync(answersFile,JSON.stringify(Object.fromEntries(Object.entries(answers).sort()),null,1)+'\n');
  results.sort((a,b)=>Number(a.id.slice(1))-Number(b.id.slice(1)));
  const n=f=>results.filter(f).length,dated=results.filter(r=>r.want.ends&&r.want.out),calls=results.flatMap(r=>r.calls);
  return {results,sent,mails:results.length,
    right:n(r=>r.want.folder.includes(r.v.category)),unsorted:n(r=>r.v.category==='other'),failed:n(r=>r.v.classification_status),
    need:n(r=>r.want.need),hidden:n(r=>r.want.need&&(!r.shown||r.offered)),hiddenIds:results.filter(r=>r.want.need&&(!r.shown||r.offered)).map(r=>r.id),
    tooMany:n(r=>!r.want.need&&r.shown),out:n(r=>r.want.out),offered:n(r=>r.want.out&&r.offered),wrongOffer:n(r=>!r.want.out&&r.offered),wrongOfferIds:results.filter(r=>!r.want.out&&r.offered).map(r=>r.id),
    days:dated.length,dayRight:dated.filter(r=>r.v.ends===r.want.ends).length,
    bodies:n(r=>r.v.by==='text'),byRule:n(r=>r.calls.length===0),requests:calls.length,input_tokens:calls.reduce((a,x)=>a+(x.input_tokens||0),0),output_tokens:calls.reduce((a,x)=>a+(x.output_tokens||0),0)};
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  const arg=name=>{const i=process.argv.indexOf(name);return i<0?undefined:process.argv[i+1];};
  const r=await scoreSort({ask:arg('--ask')||null,bodies:!process.argv.includes('--no-bodies'),...(arg('--set')?{set:SETS[arg('--set')]||fromObjects(JSON.parse(fs.readFileSync(arg('--set'),'utf8')))}:{}),...(arg('--answers')?{answersFile:arg('--answers')}:{}),...(arg('--scripts')?{root:arg('--scripts')}:{})});
  for(const x of r.results)if(!x.want.folder.includes(x.v.category)||x.shown!==!!x.want.need||r.hiddenIds.includes(x.id)||r.wrongOfferIds.includes(x.id)||(x.want.ends&&x.want.out&&x.v.ends!==x.want.ends))
    console.log(x.id.padEnd(4),'want',x.want.folder.join('|'),x.want.need?'NEED':'',x.want.ends||'','got',x.v.category,x.shown?'SHOWN':'',x.v.kind||'',x.v.ends||'',x.v.by||'',x.offered?'offered':'');
  const {results,sent,hiddenIds,wrongOfferIds,...numbers}=r;console.log(JSON.stringify(numbers));
  console.log(r.hidden===0&&!r.failed?'SORT EVAL PASS: nothing that needs the reader is hidden':'SORT EVAL FAIL');process.exitCode=r.hidden===0&&!r.failed?0:1;
}
