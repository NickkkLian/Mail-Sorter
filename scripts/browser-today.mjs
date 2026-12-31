// Run: PLAYWRIGHT_MODULE=/absolute/path/to/playwright-core/index.mjs node scripts/browser-today.mjs
// Clicks through the fictional demo: every control of the page, with a mouse or a key. No external requests.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
const {chromium}=await import(pathToFileURL(process.env.PLAYWRIGHT_MODULE));
const root=process.cwd(),types={'.html':'text/html','.mjs':'text/javascript','.js':'text/javascript','.css':'text/css','.svg':'image/svg+xml','.png':'image/png','.json':'application/json'};
const server=http.createServer((req,res)=>{const url=new URL(req.url,'http://localhost'),name=path.resolve(root,'.'+(url.pathname==='/'?'/index.html':url.pathname));if(!name.startsWith(root+path.sep)||!fs.existsSync(name)){res.writeHead(404).end();return;}res.setHeader('Content-Type',types[path.extname(name)]||'application/octet-stream');fs.createReadStream(name).pipe(res);});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const origin='http://127.0.0.1:'+server.address().port;
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'});
const ok=name=>console.log('PASS '+name);
const errors=[];
async function open(width=1440,height=900){
  const page=await browser.newPage({viewport:{width,height}});page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/*',route=>route.request().url().startsWith(origin+'/')?route.continue():route.abort());
  await page.goto(origin+'/?demo=1');await page.waitForFunction(()=>window.Mailroom?.review.data.proposal&&window.settingsAdapter);
  await page.evaluate(()=>settingsAdapter.setLanguage('en'));return page;
}
const text=(page,sel)=>page.locator(sel).first().innerText();
const number=async(page,sel)=>Number((await text(page,sel)).match(/\d+/)[0]);
const settingsOpens=async(page,name,id)=>{await page.getByRole('button',{name,exact:true}).click();await page.locator('.suite-panel #'+id).waitFor({state:'visible'});assert(await page.locator('#'+id).evaluate(node=>node.open));await page.keyboard.press('Escape');await page.locator('.suite-panel').waitFor({state:'hidden'});ok(name+' opens its section in Settings');};
try{
  let page=await open();
  assert.match(await text(page,'#needs-title'),/^3 from employers, not opened yet$/);
  assert.equal(await page.locator('.need-entry.lg').count(),3);ok('headline counts the three employer mails shown as cards');
  assert(!(await page.locator('.lead .slips').innerText()).includes('applying'));ok('a receipt is not a card');
  for(const id of ['older','read','acks','away']){
    await page.locator(`.fold[data-id=${id}]`).click();assert((await page.locator('.folded').innerText()).trim().length>0);
    await page.locator(`.fold[data-id=${id}]`).click();assert.equal(await page.locator('.folded').count(),0);
  }
  ok('each folded group opens and closes');
  await page.locator('.need-entry > summary').first().click();
  await page.locator('.need-entry[open] .gmail-link').click();assert.match(await text(page,'#toast'),/fictional/);ok('a card opens and Open in Gmail answers');
  await page.locator('.need-entry[open] [data-command=done]').click();
  await page.waitForFunction(()=>/^2 /.test(document.getElementById('needs-title').textContent));
  assert.equal(await page.locator('.fold[data-id=done]').count(),1);ok('Done removes the card and lowers the headline');
  await page.locator('#toast button').click();await page.waitForFunction(()=>/^3 /.test(document.getElementById('needs-title').textContent));ok('Undo in the message brings it back');

  const total=await number(page,'.tray h2');
  await page.locator('.tray .shelf').click();await page.locator('#cleanup-sheet[open]').waitFor();ok('the strip opens Choose');
  await page.locator('[data-command=close-sheet]').click();await page.locator('#cleanup-sheet[open]').waitFor({state:'detached'});
  await page.getByRole('button',{name:'Choose',exact:true}).click();await page.locator('#cleanup-sheet[open]').waitFor();
  const secondColumn=()=>page.locator('.senders').first().locator('> div').nth(1).evaluate(node=>node.innerText+'|'+node.offsetLeft),column=await secondColumn();
  await page.locator('.sender-expand').first().click();assert(await page.locator('.review-item').count()>0);assert.equal(await secondColumn(),column);ok('Choose: a sender opens its mails, and the other columns stay where they are');
  const first=page.locator('.review-item input[type=checkbox]').first();await first.click();assert.equal(await number(page,'[data-command=approve]'),total-1);await first.click();ok('Choose: one mail can be kept');
  const rule=page.locator('[data-rule]').first();await rule.click();assert((await number(page,'[data-command=approve]'))<total);await rule.click();assert.equal(await number(page,'[data-command=approve]'),total);ok('Choose: a whole kind can be kept');
  assert.equal(await page.locator('[data-command=reload-review]').count(),1);await page.locator('#cleanup-panel [data-command=reload-review]').click();await page.locator('#cleanup-sheet[open]').waitFor();ok('Choose: Refresh the list');
  await page.locator('#cleanup-panel .safety-info summary').click();assert((await text(page,'.safety-info .disclosure-body')).length>20);ok('Choose: Safety opens');
  await page.locator('.sender-expand').first().focus();await page.keyboard.press('ArrowDown');assert(await page.evaluate(()=>document.activeElement.matches('.sender-expand')));await page.keyboard.press('Space');
  assert((await number(page,'[data-command=approve]'))<total);await page.keyboard.press('Space');ok('Choose: arrows move, space keeps a sender');
  await page.keyboard.press('Escape');await page.locator('#cleanup-sheet[open]').waitFor({state:'detached'});ok('Escape closes Choose');
  // a mail kept in Choose is kept on Today too, also when the ticks change twice before the approval
  const today=()=>number(page,'[data-command=approve-mailbox]'),keepOne=async()=>{await page.getByRole('button',{name:'Choose',exact:true}).click();await page.locator('#cleanup-sheet[open]').waitFor();if(!await page.locator('.review-item').count())await page.locator('.sender-expand').first().click();await page.locator('.review-item input[type=checkbox]').first().click();await page.keyboard.press('Escape');await page.locator('#cleanup-sheet[open]').waitFor({state:'detached'});};
  await keepOne();assert.equal(await today(),total-1);ok('Today counts a mail he kept in Choose');
  await keepOne();assert.equal(await today(),total);await keepOne();const shown=await today();await page.locator('[data-command=approve-mailbox]').click();
  await page.getByRole('button',{name:'Undo approval'}).waitFor();assert.equal(await page.evaluate(()=>Mailroom.review.data.approval.selected.length),shown);ok('Today approves exactly the number on its button');
  await page.getByRole('button',{name:'Undo approval'}).click();await page.locator('[data-command=approve-mailbox]').waitFor();await keepOne();

  await page.getByRole('button',{name:`Move all ${total} out`}).click();
  await page.getByRole('button',{name:'Undo approval'}).waitFor();assert.match(await text(page,'.tray h2'),new RegExp('^'+total+' leave at '));ok('Move all prepares, it does not move');
  await page.getByRole('button',{name:'Undo approval'}).click();await page.getByRole('button',{name:/^Move all \d+ out$/}).waitFor();ok('Undo approval');
  await page.getByRole('button',{name:'Choose',exact:true}).click();
  if(!await page.locator('[data-command=move-sender]').count())await page.locator('.sender-expand').first().click();
  const n=await number(page,'.sender-row b');await page.locator('[data-command=move-sender]').first().click();
  await page.waitForFunction(()=>document.querySelector('[data-command=move-sender]')===null||document.querySelector('.sender-group.off')!==null||window.Mailroom.review.data.approval);
  assert.equal(await page.evaluate(()=>Mailroom.review.data.approval.selected.length),n);ok('Choose: Move only these');
  await page.keyboard.press('Escape');await page.locator('#cleanup-sheet[open]').waitFor({state:'detached'});
  await page.close();page=await open();
  await page.getByRole('button',{name:'Choose',exact:true}).click();await page.locator('.sender-expand').first().click();await page.locator('[data-command=protect]').first().click();await page.waitForFunction(()=>Mailroom.review.policyChanged);ok('Choose: Always keep protects the sender');
  await page.keyboard.press('Escape');await page.close();page=await open();
  // the demo list comes from one mailbox: move some of it to the other one to get the mailbox switch
  await page.evaluate(()=>{const review=Mailroom.review;for(const item of review.data.proposal.items.slice(0,10)){const on=review.selected.delete((item.mailbox==='secondary'?'secondary:':'')+item.gmailId);delete item.mailbox;if(on)review.selected.add(item.gmailId);}});
  await page.getByRole('button',{name:'Choose',exact:true}).click();
  const boxes=page.locator('[data-command=sheet-box]');assert.equal(await boxes.count(),3);await boxes.nth(1).click();
  assert((await number(page,'#review-title'))<total);await page.locator('[data-command=sheet-box][data-id=all]').click();assert.equal(await number(page,'#review-title'),total);ok('Choose: one mailbox at a time, or all');
  await page.keyboard.press('Escape');await page.close();page=await open();
  await page.getByRole('button',{name:'Put back',exact:true}).click();await page.waitForFunction(()=>/come back at the next sort/.test(document.querySelector('.latest-change').textContent));ok('Put back');
  await page.getByRole('button',{name:'Run next sort'}).click();await page.waitForFunction(()=>/put back/.test(document.querySelector('.latest-change').textContent));ok('demo: Run next sort');

  await page.locator('[data-place=sorted]').click();assert.equal(await page.locator('#list .mail').count(),30);
  await page.locator('#q').fill('invoice');await page.waitForFunction(()=>/\d+ of 300 mails/.test(document.querySelector('#sorted-count').textContent));ok('All mail: search');
  await page.locator('#clear-filters').click();assert.equal(await page.locator('#q').inputValue(),'');ok('All mail: Clear filters');
  await page.locator('#filter [data-filter=__action]').click();const needing=await page.locator('#list .mail').count();assert(needing>0&&needing<=30);ok('All mail: folder list');
  await page.locator('#mailbox-filter').selectOption('secondary');assert(await page.locator('.mail .mailbox-dot.secondary').count()===await page.locator('#list .mail').count());ok('All mail: mailbox filter and mark');
  await page.locator('#mailbox-filter').selectOption('all');await page.locator('#mail-details-toggle').click();assert(await page.locator('.mail .entry-details').count()>0);ok('All mail: show mail details');
  await page.locator('[data-command=bulk]').click();await page.waitForFunction(()=>[...document.querySelectorAll('#list [data-command=done]')].every(node=>node.disabled));ok('All mail: mark the shown mail done');
  assert.equal(await page.locator('#clear-filters').isVisible(),false);await page.locator('#list [data-command=clear]').click();await page.locator('#list .mail a.subj').first().click();assert.match(await text(page,'#toast'),/fictional/);ok('All mail: a subject opens Gmail');

  await page.locator('[data-place=rules]').click();assert.equal(await page.locator('#rules-view .cols .ln').count(),7);
  await page.selectOption('#read-mode','count');await page.waitForFunction(()=>HeadersortBoard.getConfig().mark_read?.mode==='count');assert.match(await text(page,'.read-status'),/^Trial/);
  await page.locator('[data-read-kind=codes]').click();await page.waitForFunction(()=>HeadersortBoard.getConfig().mark_read.kinds.codes===false);ok('Rules: mark as read has a trial and a switch per group');
  await settingsOpens(page,'Change the rules','settings-cleanup');await settingsOpens(page,'Edit the list','settings-protected');

  await page.locator('[data-place=history]').click();assert.equal(await page.locator('#history-view .meter').count(),3);ok('Changes: unread per mailbox and incoming mail');
  // the demo has fewer runs than one page: add copies to get the Older button
  await page.evaluate(()=>{const runs=Mailroom.review.data.journal.runs;runs.push(...runs.flatMap(run=>[1,2,3].map(n=>({...run,id:run.id+'-copy'+n}))));Mailroom.setPlace('today');Mailroom.setPlace('history');});
  const rows=await page.locator('#history-ledger .ledger-row').count();await page.getByRole('button',{name:'Older'}).click();assert((await page.locator('#history-ledger .ledger-row').count())>rows);ok('Changes: Older');
  await page.locator('#history-mailbox').selectOption('primary');assert((await page.locator('#history-ledger .ledger-row').count())>0);ok('Changes: one mailbox');
  await page.locator('#history-ledger .run-details summary').first().click();ok('Changes: run details');
  await page.locator('#how-it-works summary').click();assert(await page.locator('.pipeline a').count()>2);ok('Changes: How it works');
  await page.locator('.history-safety summary').click();ok('Changes: Kept safe');
  await page.getByRole('button',{name:'Load the newest list'}).click();ok('Changes: Load the newest list');
  assert.match(await page.getByRole('link',{name:'Open the run log'}).getAttribute('href'),/^https:\/\/github\.com\//);ok('Changes: run log link');
  await page.getByRole('button',{name:'Review the current list'}).click();await page.locator('#cleanup-sheet[open]').waitFor();await page.keyboard.press('Escape');ok('Changes: Review the current list');
  await page.close();

  page=await open();
  for(const [key,place]of [['s','sorted'],['r','rules'],['h','history'],['t','today']]){await page.keyboard.press('g');await page.keyboard.press(key);assert.equal(await page.locator('[data-place][aria-current=page]').getAttribute('data-place'),place);}
  ok('keys: g then t / s / r / h');
  await page.keyboard.press('j');assert(await page.evaluate(()=>!!document.activeElement.closest('.need-entry')));
  assert(await page.evaluate(()=>getComputedStyle(document.activeElement).outlineStyle!=='none'));ok('keys: j moves to a card with a visible focus ring');
  await page.keyboard.press('e');await page.waitForFunction(()=>/^2 /.test(document.getElementById('needs-title').textContent));ok('keys: e marks done');
  await page.keyboard.press('z');await page.waitForFunction(()=>/^3 /.test(document.getElementById('needs-title').textContent));ok('keys: z undoes');
  await page.keyboard.press('j');await page.keyboard.press('o');await page.waitForFunction(()=>/fictional/.test(document.getElementById('toast').textContent));ok('keys: o opens Gmail');
  await page.keyboard.press('Shift+?');assert.match(await text(page,'#toast'),/g then t/);ok('keys: ? shows the help');
  await page.keyboard.press('/');assert.equal(await page.evaluate(()=>document.activeElement.id),'q');ok('keys: / searches');
  await page.locator('[data-place=today]').click();await page.getByRole('button',{name:'Choose',exact:true}).click();await page.keyboard.press('ControlOrMeta+Enter');await page.getByRole('button',{name:'Undo approval'}).first().waitFor();ok('keys: command or control + Enter approves in Choose');
  await page.close();

  for(const width of [390,1230,1440,1920]){
    const view=await open(width,width<600?844:900);
    for(const language of ['en','zh']){
      await view.evaluate(language=>settingsAdapter.setLanguage(language),language);
      for(const place of ['today','sorted','rules','history']){
        await view.evaluate(place=>Mailroom.setPlace(place),place);
        assert.equal(await view.evaluate(()=>document.documentElement.scrollWidth>document.documentElement.clientWidth),false,`sideways scroll: ${place} ${language} ${width}`);
      }
    }
    await view.close();
  }
  ok('no sideways scroll at 390, 1230, 1440 and 1920 px in both languages');
  assert.deepEqual(errors,[]);ok('no page errors');
}finally{await browser.close();server.closeAllConnections();await new Promise(resolve=>server.close(resolve));}
