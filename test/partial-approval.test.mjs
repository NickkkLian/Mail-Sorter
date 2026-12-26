import test from 'node:test';
import assert from 'node:assert/strict';
import {ReviewController} from '../board/review.mjs';
import {mailKey} from '../mail/scripts/mailbox-key.mjs';

const item=(gmailId,mailbox)=>({gmailId,mailbox,from:`Shop ${gmailId} <news${gmailId}@shop.example>`,subject:'Offer '+gmailId,rule:'O4',action:'archive'});
function board(){
  const files={'mail/cleanup-proposal.json':{id:'p1',revision:1,items:[...['1','2','3'].map(id=>item(id,'primary')),...['4','5','6','7'].map(id=>item(id,'secondary'))]}};
  let config={enabled:true,keep_items:300,protected:{senders:['family@home.example'],domains:['clinic.example'],labels:[]}},saved=null;
  const io={get:async path=>({data:structuredClone(files[path]??null),sha:null}),put:async(path,data)=>{files[path]=structuredClone(data);},
    getConfig:()=>config,saveConfig:async value=>{saved={value,before:structuredClone(config)};config=value;}};
  return {files,io,saved:()=>saved,open:async()=>{const review=new ReviewController(io);await review.load();return review;}};
}
const keysOf=(files,ids)=>files['mail/cleanup-proposal.json'].items.filter(x=>ids.includes(x.gmailId)).map(mailKey).sort();

test('a mail left out of an approval is not ticked again after the page is opened anew',async()=>{
  const b=board(),first=await b.open();
  await first.approve({selected:new Set(keysOf(b.files,['4','5','6']))});
  const again=await b.open();
  assert.deepEqual([...again.selected].sort(),keysOf(b.files,['1','2','3']));
  await again.undoApproval();
  assert.deepEqual([...again.selected].sort(),keysOf(b.files,['1','2','3','4','5','6']),'undo offers the approved mails again, not the one he kept');
});
test('Always keep adds the sender and leaves the settings on the page untouched until they are saved',async()=>{
  const b=board(),review=await b.open();
  await review.protect('Shop 1 <news1@shop.example>');
  assert.deepEqual(b.saved().before.protected.senders,['family@home.example']);
  assert.deepEqual(b.saved().value.protected.senders,['family@home.example','news1@shop.example']);
  assert.deepEqual(b.saved().value.protected.domains,['clinic.example']);
});
