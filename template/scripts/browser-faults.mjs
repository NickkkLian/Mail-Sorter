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

const tests={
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
    assert.equal(await s.page.locator('#settings-protected textarea').first().isDisabled(),true,'the fields are locked while the save runs');
    s.gh.holdPut.open();s.gh.holdPut=null;await s.page.getByText('Saved. The next sort',{exact:false}).waitFor();
    assert.equal(await s.page.locator('#settings-protected textarea').first().isDisabled(),false);return s;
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
    await s.page.locator('#settings-protected textarea').first().fill('mine@service.example');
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
