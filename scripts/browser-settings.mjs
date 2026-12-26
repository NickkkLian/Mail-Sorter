// The Settings window and the long All mail list, on the fictional demo mail only. No server or network needed beyond localhost.
// PLAYWRIGHT_MODULE=/absolute/path/to/playwright-core/index.mjs node scripts/browser-settings.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
const {chromium}=await import(pathToFileURL(process.env.PLAYWRIGHT_MODULE));
const root=process.cwd(),types={'.html':'text/html','.mjs':'text/javascript','.js':'text/javascript','.css':'text/css','.svg':'image/svg+xml','.png':'image/png','.json':'application/json','.woff2':'font/woff2'};
const server=http.createServer((req,res)=>{const url=new URL(req.url,'http://localhost'),name=path.resolve(root,'.'+(url.pathname==='/'?'/index.html':url.pathname));if(!name.startsWith(root+path.sep)||!fs.existsSync(name)){res.writeHead(404).end();return;}res.writeHead(200,{'content-type':types[path.extname(name)]||'application/octet-stream'});res.end(fs.readFileSync(name));});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const origin='http://127.0.0.1:'+server.address().port;
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',args:['--no-sandbox']});
const open=async(width,height,language)=>{
  const page=await browser.newPage({viewport:{width,height}}),errors=[];page.on('pageerror',e=>errors.push(e.message));page.errors=errors;
  await page.route('**/*',route=>route.request().url().startsWith(origin+'/')?route.continue():route.abort());
  await page.goto(`${origin}/?demo=1&lang=${language}`);await page.waitForFunction(()=>window.Mailroom?.review.data.proposal&&window.SuiteSettings);
  await page.evaluate(language=>settingsAdapter.setLanguage(language),language);return page;
};
// Every pair of controls that can be pressed, closer than 8 px. A stuck save bar lies over the form on purpose.
const crowded=()=>{
  const nodes=[...document.querySelectorAll('#suite-settings :is(button,a[href],select,input:not([type=hidden]),textarea)')].filter(n=>n.checkVisibility()&&n.getBoundingClientRect().width>1),bad=[];
  for(let i=0;i<nodes.length;i++)for(let j=i+1;j<nodes.length;j++){
    if(Boolean(nodes[i].closest('.mail-savebar'))!==Boolean(nodes[j].closest('.mail-savebar')))continue;
    if(Boolean(nodes[i].closest('.suite-panel-header'))!==Boolean(nodes[j].closest('.suite-panel-header')))continue;
    const a=nodes[i].getBoundingClientRect(),b=nodes[j].getBoundingClientRect(),dx=Math.max(0,Math.max(a.left,b.left)-Math.min(a.right,b.right)),dy=Math.max(0,Math.max(a.top,b.top)-Math.min(a.bottom,b.bottom));
    if(Math.hypot(dx,dy)<7.9)bad.push([nodes[i],nodes[j]].map(n=>n.id||n.textContent.trim()||n.tagName).join(' + ')+' '+Math.round(Math.hypot(dx,dy))+'px');
  }
  return bad;
};
const saves=()=>[...document.querySelectorAll('#suite-settings button')].filter(n=>n.checkVisibility()&&/^(Save|Cancel|保存|取消)/.test(n.textContent.trim())).map(n=>n.id||n.textContent.trim());
try{
  for(const language of ['en','zh'])for(const [width,height] of [[390,844],[1440,900]]){
    const label=language+' '+width,page=await open(width,height,language);
    await page.locator('#nl-settings-button').click();await page.locator('#suite-classifier-enabled').waitFor();
    assert.equal(await page.locator('#suite-close').getAttribute('aria-label'),language==='en'?'Close':'关闭');
    assert.equal(await page.evaluate(()=>getComputedStyle(document.querySelector('#suite-settings-title')).outlineStyle),'none',label+': no box round the title after a click');
    assert.deepEqual(await page.evaluate(saves),[],label+': no Save or Cancel without a change');
    for(const id of ['suite-classifier-enabled','suite-dealt-read','suite-second-mailbox'])assert.equal(await page.locator('#'+id).getAttribute('role'),'switch');
    assert.deepEqual(await page.evaluate(crowded),[],label+': gaps, closed');
    await page.evaluate(()=>document.querySelectorAll('#suite-settings details').forEach(d=>d.open=true));
    assert.deepEqual(await page.evaluate(saves),[],label+': opening a form shows no Save');
    assert.deepEqual(await page.evaluate(crowded),[],label+': gaps, everything open');
    const days=page.locator('#settings-cleanup input[type=number]').first();await days.fill('12');
    assert.deepEqual(await page.evaluate(saves),['mail-cleanup-save','suite-mail-discard'],label+': one Save and one Cancel after a change');
    assert.deepEqual(await page.evaluate(crowded),[],label+': gaps with the save bar');
    await page.locator('#suite-mail-discard').click();await page.waitForFunction(()=>!settingsAdapter.settingsDirty());
    assert.deepEqual(await page.evaluate(saves),[],label+': Cancel takes both away');
    assert.equal(await page.evaluate(()=>document.querySelector('.suite-panel-body').scrollWidth>document.querySelector('.suite-panel-body').clientWidth+1),false,label+': no sideways scroll');
    await page.locator('#suite-close').click();

    await page.locator('[data-place=sorted]').click();
    const rows=page.locator('#list .mail'),total=await page.evaluate(()=>HeadersortBoard.getMail().items.length);
    assert(total>70,'the demo holds a long list');assert.equal(await rows.count(),30,label+': the list starts short');
    assert((await page.evaluate(()=>document.documentElement.scrollHeight))<height*4.2,label+': All mail ends within about four screens');
    await page.locator('[data-command=list-more]').click();assert.equal(await rows.count(),70);
    assert.equal(await page.evaluate(()=>document.activeElement===document.querySelectorAll('#list .mail a.subj')[30]),true,label+': focus on the first new mail');
    await page.locator('[data-place=today]').first().click();await page.locator('[data-place=sorted]').click();assert.equal(await rows.count(),70,label+': still open after coming back');
    await page.locator('[data-command=list-all]').click();assert.equal(await rows.count(),total);assert.equal(await page.locator('.list-more').count(),0);
    // A search looks through everything and starts at the first part again.
    const last=await page.evaluate(()=>HeadersortBoard.getMail().items.at(-1).subject);
    await page.locator('#q').fill(last.toLowerCase());await page.waitForFunction(()=>document.querySelectorAll('#list .mail').length<=30);
    assert((await page.locator('#list').innerText()).includes(last),label+': search finds a mail that was not shown');
    await page.locator('#q').fill('');await page.waitForFunction(()=>document.querySelectorAll('#list .mail').length===30);
    const chip=page.locator('#filter button[data-filter]:not([data-filter=all]):not([data-filter=__action])').first();await chip.click();
    const hits=Number(await chip.locator('.n').innerText());assert.equal(await rows.count(),Math.min(hits,30));
    assert((await page.locator('#bulk').innerText()).includes(String(Math.min(hits,150))),label+': bulk counts every match, not only the rows shown');
    assert.deepEqual(page.errors,[]);console.log('PASS '+label+': settings rows, gaps, Save only after a change; All mail opens short');await page.close();
  }
}finally{await browser.close();server.closeAllConnections();await new Promise(resolve=>server.close(resolve));}
