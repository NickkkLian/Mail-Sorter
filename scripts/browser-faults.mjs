// Saving and bulk Done against a made-up, in-memory GitHub repository. No request leaves this machine.
// PLAYWRIGHT_MODULE=/absolute/path/to/playwright-core/index.mjs node scripts/browser-faults.mjs  (APP_ROOT=<folder> tries another copy)
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {settings} from '../mail/scripts/settings.mjs';
const {chromium}=await import(pathToFileURL(process.env.PLAYWRIGHT_MODULE));
const root=path.resolve(process.env.APP_ROOT||process.cwd()),types={'.html':'text/html','.mjs':'text/javascript','.js':'text/javascript','.css':'text/css','.svg':'image/svg+xml','.png':'image/png','.json':'application/json','.woff2':'font/woff2'};
const server=http.createServer((req,res)=>{const url=new URL(req.url,'http://localhost'),name=path.resolve(root,'.'+(url.pathname==='/'?'/index.html':url.pathname));if(!name.startsWith(root+path.sep)||!fs.existsSync(name)){res.writeHead(404).end();return;}res.writeHead(200,{'content-type':types[path.extname(name)]||'application/octet-stream'});res.end(fs.readFileSync(name));});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const origin='http://127.0.0.1:'+server.address().port;
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',args:['--no-sandbox']});
const mail=(n,category)=>({gmailId:String(n),uid:n,category,subject:'Synthetic statement '+n,from:'sender'+n+'@service.example',date:new Date(Date.now()-n*60000).toISOString()});
const gate=()=>{let open;const wait=new Promise(resolve=>{open=resolve;});return {wait,open};};

async function site({items=[mail(1,'finance')],config={},place='',hold=null}={}){
  const gh={files:new Map(),writes:[],refuse:false,loseAnswer:false,holdPut:null,holdConfig:hold,revision:1};
  const put=(key,data)=>gh.files.set(key,{data,sha:String(gh.revision++)});
  for(const [key,data] of Object.entries({'mail/config.json':{...settings({enabled:true}),...config},'mail/mail.json':{items,updated_at:new Date().toISOString()},'mail/cleanup-log.json':{runs:[],reviews:[]},'mail/cleanup-undo.json':{requests:[]}}))put(key,data);
  gh.file=key=>gh.files.get(key)?.data;gh.change=(key,fn)=>{const data=structuredClone(gh.file(key));fn(data);put(key,data);};
  const context=await browser.newContext({viewport:{width:1280,height:900}}),page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.addInitScript(()=>{localStorage.setItem('pha-lang','en');localStorage.setItem('mail_connection',JSON.stringify({owner:'synthetic-owner',repo:'synthetic-repository',token:'synthetic-placeholder'}));localStorage.setItem('Mail-Sorter:public-preferences:pha-settings-v1:Mail-Sorter',JSON.stringify({connectionMode:'override',lang:'en'}));});
  await page.route('**/*',async route=>{
    const url=new URL(route.request().url());if(url.origin===origin)return route.continue();
    if(url.hostname!=='api.github.com')return route.abort();
    const key=url.pathname.split('/contents/')[1];
    if(route.request().method()==='PUT'){
      if(gh.holdPut)await gh.holdPut.wait;
      if(gh.refuse&&key==='mail/config.json')return route.fulfill({status:500,json:{message:'Synthetic failure'}});
      const body=route.request().postDataJSON(),current=gh.files.get(key);
      if(body.sha!==current?.sha&&(body.sha||current))return route.fulfill({status:409,json:{message:'Synthetic conflict'}});
      put(key,JSON.parse(Buffer.from(body.content,'base64').toString()));gh.writes.push(key);
      if(gh.loseAnswer&&key==='mail/config.json')return route.abort();   // stored, but the page never hears it
      return route.fulfill({json:{content:{sha:gh.files.get(key).sha}}});
    }
    if(gh.holdConfig&&key==='mail/config.json')await gh.holdConfig.wait;
    const current=gh.files.get(key);
    return route.fulfill(current?{json:{sha:current.sha,encoding:'base64',content:Buffer.from(JSON.stringify(current.data)).toString('base64')}}:{status:404,json:{message:'Synthetic missing file'}});
  });
  await page.goto(origin+'/'+(place?'?place='+place:''));
  const idle=()=>page.waitForFunction(()=>HubSettingsRuntime.pending===0&&!document.querySelector('#suite-settings input[data-saving]'));
  const ready=async()=>{await page.waitForFunction(()=>window.Mailroom&&window.SuiteSettings&&HeadersortBoard.getConfig()&&!HeadersortBoard.loading());await idle();};
  const openSettings=async()=>{await page.locator('#nl-settings-button').click();await page.locator('#suite-dealt-read').waitFor();};
  const reload=async()=>{await page.reload();await ready();await page.waitForTimeout(1500);await idle();};
  return {page,gh,errors,idle,ready,openSettings,reload,close:()=>context.close()};
}
const firstAction='#settings-cleanup .cleanup-rule-settings select';

const addSender='#settings-protected [data-kind=senders] .entry-add input';
const boxes=(s,kind)=>s.page.locator(`#settings-protected [data-kind=${kind}] .entries input`);
const values=(s,kind)=>boxes(s,kind).evaluateAll(all=>all.map(x=>x.value));
// Entries of every sort, among them ones the form does not understand.
const odd=()=>({protected:{senders:['Keep Me <Keep@example.com>','not-an-address','old@example.com'],domains:['@at.example.com','clinic.example.com'],labels:['Keep'],phrases:['kept by hand']},
  sender_labels:{'News@shop.example.com':'finance','bills@example.com':'finance'}});
const save=async s=>{await s.page.locator('#mail-cleanup-save').click();await s.page.getByText('Saved. The next sort',{exact:false}).waitFor();await s.idle();};
const openProtected=async s=>{await s.ready();await s.openSettings();await s.page.locator('#settings-protected > summary').click();};

const tests={
  async protected_entries_are_added_changed_and_removed_one_by_one_and_nothing_else_moves(){
    const s=await site({config:odd()});await openProtected(s);
    const expected=structuredClone(s.gh.file('mail/config.json')),same=()=>assert.equal(JSON.stringify(s.gh.file('mail/config.json')),JSON.stringify(expected));
    assert.deepEqual(await values(s,'senders'),[...expected.protected.senders].reverse(),'every stored entry is shown, newest first');
    assert.deepEqual(await values(s,'folders'),Object.keys(expected.sender_labels).reverse());
    assert.equal(await s.page.locator('#settings-protected .entry-note:visible').count(),4,'not-an-address, @at.example.com, News@, and the unknown list');
    assert.match(await s.page.locator('#settings-protected').innerText(),/phrases: \["kept by hand"\]/);
    assert.equal(await s.page.locator('#mail-cleanup-save').isVisible(),false);
    // A wrong new entry is named in words and not saved.
    await s.page.locator(addSender).fill('example.com');await s.page.locator('#mail-cleanup-save').click();
    await s.page.getByText('An address needs an @',{exact:false}).waitFor();await s.idle();assert.deepEqual(s.gh.writes,[]);
    assert.equal(await s.page.locator(addSender).inputValue(),'example.com','what was typed stays');
    // Typed but never added: Save takes it along.
    await s.page.locator(addSender).fill('new@example.com');await save(s);expected.protected.senders.push('new@example.com');same();
    // Change one; a wrong change blocks the save and writes nothing.
    const old=()=>boxes(s,'senders').nth(1);assert.equal(await old().inputValue(),'old@example.com');
    await old().fill('old');await s.page.locator('#mail-cleanup-save').click();await s.page.getByText('An address needs an @',{exact:false}).waitFor();
    await s.idle();same();
    await old().fill('older@example.com');await save(s);expected.protected.senders[2]='older@example.com';same();
    // Remove one domain, change one folder.
    await s.page.locator('#settings-protected [data-kind=domains] .entry-remove').first().click();
    await s.page.locator('#settings-protected [data-kind=folders] .entries select').first().selectOption('job');
    await save(s);expected.protected.domains=['@at.example.com'];expected.sender_labels['bills@example.com']='job';same();
    // An entry the form does not understand, edited and then typed back, goes back as it was.
    const strange=()=>boxes(s,'domains').first();await strange().fill('x');await strange().fill('@at.example.com');
    await s.page.locator('#settings-protected [data-kind=labels] .entry-add input').fill('Later');
    await save(s);expected.protected.labels.push('Later');same();
    await s.reload();await openProtected(s);assert.deepEqual(await values(s,'senders'),[...expected.protected.senders].reverse());return s;
  },
  async a_long_list_shows_five_rows_and_never_hides_what_he_has_to_see(){
    const twelve=Array.from({length:12},(_,i)=>`person${i+1}@example.com`);twelve[1]='not-an-address';
    const s=await site({config:{protected:{senders:twelve,domains:Array.from({length:6},(_,i)=>`d${i+1}.example.com`),labels:[]}}});await openProtected(s);
    const part=s.page.locator('#settings-protected [data-kind=senders]'),more=part.locator('.entry-more');
    const seen=()=>part.locator('.entries input').evaluateAll(all=>all.filter(x=>x.checkVisibility()).map(x=>x.value));
    const newest=[12,11,10,9,8].map(n=>`person${n}@example.com`);
    assert.deepEqual(await seen(),[...newest,'not-an-address'],'five newest, and the entry that matches no mail');
    assert.equal(await more.innerText(),'Show all 12');
    assert.equal(await s.page.locator('#settings-protected [data-kind=domains] .entry-more').isVisible(),false,'six rows all show');
    assert.equal(await s.page.locator('#settings-protected [data-kind=domains] .entries input:visible').count(),6);
    await more.click();assert.equal((await seen()).length,12);assert.equal(await more.innerText(),'Show less');
    const box=value=>part.locator('.entries input').nth([...twelve].reverse().indexOf(value));
    await box('person4@example.com').fill('four@example.com');await box('person3@example.com').fill('three');
    await more.click();assert.deepEqual(await seen(),[...newest,'four@example.com','three','not-an-address'],'the change and the mistake stay');
    await part.locator('.entry-add input').fill('new@example.com');await part.locator('.entry-add button').click();
    assert.deepEqual(await seen(),['new@example.com',...newest.slice(0,4),'four@example.com','three','not-an-address']);
    assert.equal(await more.innerText(),'Show all 13');
    await s.page.evaluate(()=>{settingsAdapter.setLanguage('zh');SuiteSettings.refresh();});
    await s.page.getByText('显示全部 13 个',{exact:true}).waitFor();return s;
  },
  async protected_edits_survive_a_redraw_and_cancel_brings_every_entry_back(){
    const s=await site({config:odd()});await openProtected(s);
    const before=JSON.stringify(s.gh.file('mail/config.json')),shown=await values(s,'senders');
    await boxes(s,'senders').first().fill('half');await s.page.locator(addSender).fill('typed@');
    await s.page.locator('#settings-protected [data-kind=domains] .entry-remove').first().click();
    await s.page.evaluate(()=>{settingsAdapter.setLanguage('zh');SuiteSettings.refresh();});await s.page.getByText('发件地址',{exact:true}).waitFor();
    assert.equal(await boxes(s,'senders').first().inputValue(),'half');assert.equal(await s.page.locator(addSender).inputValue(),'typed@');
    assert.equal((await values(s,'domains')).length,1);
    await s.page.locator('#suite-mail-discard').click();await s.idle();await s.page.waitForTimeout(200);
    assert.deepEqual(await values(s,'senders'),shown);assert.equal((await values(s,'domains')).length,2);
    assert.equal(await s.page.locator(addSender).inputValue(),'');assert.equal(JSON.stringify(s.gh.file('mail/config.json')),before);return s;
  },
  async switch_that_failed_stays_back_after_a_reload(){
    const s=await site();await s.ready();await s.openSettings();s.gh.refuse=true;
    await s.page.locator('#suite-dealt-read').click();await s.idle();
    assert.equal(await s.page.locator('#suite-dealt-read').isChecked(),true,'the switch went back');
    s.gh.refuse=false;await s.reload();
    assert.notEqual(s.gh.file('mail/config.json').mark_dealt_read,false,'the reload must not write the refused value');
    assert.deepEqual(s.gh.writes,[]);return s;
  },
  async cancel_after_a_failed_save_is_cancelled_for_good(){
    const s=await site();await s.ready();await s.openSettings();s.gh.refuse=true;
    await s.page.locator('#settings-cleanup > summary').click();await s.page.locator(firstAction).first().selectOption('trash');
    await s.page.locator('#mail-cleanup-save').click();await s.page.getByText('Could not save.',{exact:false}).waitFor();await s.idle();
    await s.page.locator('#suite-mail-discard').click();await s.idle();
    assert.equal(await s.page.locator(firstAction).first().inputValue(),'archive');
    s.gh.refuse=false;await s.reload();
    assert.notEqual(s.gh.file('mail/config.json').rules?.O1?.action,'trash','the reload must not bring the cancelled rule back');
    assert.deepEqual(s.gh.writes,[]);return s;
  },
  async discard_while_a_save_runs_that_then_fails_is_discarded_for_good(){
    const s=await site();await s.ready();await s.openSettings();s.gh.holdPut=gate();s.gh.refuse=true;
    await s.page.locator('#settings-cleanup > summary').click();await s.page.locator(firstAction).first().selectOption('trash');
    await s.page.locator('#mail-cleanup-save').click();await s.page.waitForTimeout(200);
    await s.page.evaluate(()=>settingsAdapter.discardSettings());   // what Discard in the closing question does
    s.gh.holdPut.open();s.gh.holdPut=null;await s.idle();await s.page.waitForTimeout(300);await s.idle();
    assert.equal(await s.page.locator(firstAction).first().inputValue(),'archive');
    assert.equal(await s.page.locator(firstAction).first().isDisabled(),false,'the form can be used again');
    s.gh.refuse=false;await s.reload();
    assert.notEqual(s.gh.file('mail/config.json').rules?.O1?.action,'trash','the reload must not bring the discarded rule back');
    assert.deepEqual(s.gh.writes,[]);return s;
  },
  async a_write_without_an_answer_shows_what_the_file_holds(){
    const s=await site();await s.ready();await s.openSettings();s.gh.loseAnswer=true;
    await s.page.locator('#suite-dealt-read').click();await s.idle();
    assert.equal(s.gh.file('mail/config.json').mark_dealt_read,false,'the write did arrive');
    assert.equal(await s.page.locator('#suite-dealt-read').isChecked(),false,'the switch must not show the opposite of the file');
    s.gh.loseAnswer=false;await s.reload();assert.equal(s.gh.file('mail/config.json').mark_dealt_read,false);return s;
  },
  async nothing_typed_is_lost_while_a_save_runs(){
    const s=await site();await s.ready();await s.openSettings();s.gh.holdPut=gate();
    await s.page.locator('#settings-cleanup > summary').click();await s.page.locator('#settings-protected > summary').click();
    await s.page.locator(firstAction).first().selectOption('trash');await s.page.locator('#mail-cleanup-save').click();
    await s.page.waitForTimeout(200);
    assert.equal(await s.page.locator(addSender).isDisabled(),true,'the fields are locked while the save runs');
    assert.equal(await s.page.locator('#settings-protected .entry-add button').first().isDisabled(),true);
    s.gh.holdPut.open();s.gh.holdPut=null;await s.page.getByText('Saved. The next sort',{exact:false}).waitFor();
    assert.equal(await s.page.locator(addSender).isDisabled(),false);return s;
  },
  async bulk_done_says_how_many_it_marked(){
    const s=await site({items:[...Array.from({length:225},(_,i)=>mail(i+1,'finance')),mail(900,'travel')],place:'sorted'});await s.ready();
    await s.page.locator('[data-filter=finance]').click();await s.page.locator('#bulk:enabled').click();
    await s.page.locator('#toast button').waitFor({state:'visible'});
    assert.match(await s.page.locator('#toast').innerText(),/^150 done/);
    assert.equal(s.gh.file('mail/dealt-queue.json').requests[0].items.length,150);
    assert.match(await s.page.locator('#bulk').innerText(),/Mark these 75 done/,'only mail that will change is counted');return s;
  },
  async a_slow_first_read_says_loading_and_not_set_up(){
    const held=gate(),s=await site({hold:held,place:'sorted'});await s.page.waitForFunction(()=>window.Mailroom&&window.HeadersortBoard?.loading());
    assert.equal(await s.page.locator('#setupBox').isVisible(),false,'the setup steps are for a mailbox that is not set up');
    assert.match(await s.page.locator('main').innerText(),/^\s*(Headersort\s*)?Getting your mail…\s*$/);
    held.open();await s.ready();assert.equal(await s.page.locator('#sorted-view .mail').count(),1);return s;
  },
  async settings_opened_during_the_first_read_becomes_usable(){
    const held=gate(),s=await site({config:{protected:{senders:['keep@service.example'],domains:[],labels:[]}},hold:held});
    await s.page.waitForFunction(()=>window.SuiteSettings&&window.HeadersortBoard?.renderSettings);await s.openSettings();held.open();await s.ready();
    await s.page.waitForFunction(()=>!document.querySelector('#suite-dealt-read').disabled,null,{timeout:4000});
    await s.page.waitForFunction(()=>document.querySelector('#settings-protected .row-state').textContent==='1',null,{timeout:4000});return s;
  },
  async a_domain_added_elsewhere_survives_a_save_from_an_older_form(){
    const s=await site();await s.ready();await s.openSettings();await s.page.locator('#settings-protected > summary').click();
    await s.page.locator(addSender).fill('mine@service.example');await s.page.locator(addSender).press('Enter');
    s.gh.change('mail/config.json',c=>{c.protected={...c.protected,domains:['elsewhere.example']};});
    await s.page.evaluate(()=>HeadersortBoard.reload());await s.idle();
    await s.page.locator('#mail-cleanup-save').click();await s.page.getByText('Saved. The next sort',{exact:false}).waitFor();await s.idle();
    const saved=s.gh.file('mail/config.json').protected;
    assert.deepEqual([saved.senders,saved.domains],[['mine@service.example'],['elsewhere.example']]);return s;
  },
};
let failed=0;
try{
  for(const [name,test] of Object.entries(tests)){
    let s;
    try{s=await test();assert.deepEqual(s.errors,[]);console.log('PASS '+name);}
    catch(error){failed++;console.log('FAIL '+name+': '+error.message.split('\n')[0]);}
    finally{await s?.close();}
  }
}finally{await browser.close();server.closeAllConnections();await new Promise(resolve=>server.close(resolve));}
process.exitCode=failed?1:0;
