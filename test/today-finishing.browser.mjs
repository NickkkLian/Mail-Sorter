// HARNESS_ROOT=/path/to/app-harness HARNESS_HTTP=1 HARNESS_OFFLINE=1 node test/today-finishing.browser.mjs [app root]
import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';

const harness = pathToFileURL(resolve(process.env.HARNESS_ROOT) + '/');
const {launch} = await import(new URL('cdp.mjs', harness));
const {testPage} = await import(new URL('page.mjs', harness));
const {url} = testPage(process.argv[2] || new URL('../', import.meta.url));
const browser = await launch();
const sizes = [[1230,900],[1920,1080],[390,844]];
const phase = process.env.CAPTURE_PHASE;
let page;
try {
  const open = async (width,height,colorScheme) => {
    await page?.close();
    page = await browser.open(url+'?demo=1',{width,height,colorScheme,reducedMotion:'reduce'});
    await page.until("document.querySelector('.tray h2') && document.querySelector('.folds button')");
    await page.eval(`(() => {
      const mail = HeadersortBoard.getMail();
      const recent = mail.items.filter(item=>Number(item.gmailId)<7017);
      mail.items = recent;
      const date = new Date(Date.now()-66*86400000).toISOString();
      for (const box of Object.values(mail.mailboxes)) box.updated_at = date;
      mail.updated_at = date;
      document.dispatchEvent(new Event('headersort-data'));
    })()`);
    await page.until("document.querySelector('.sort-health[data-state=stale]')");
    await page.eval('document.fonts.ready.then(()=>true)');
  };
  if (phase) {
    for (const [w,h] of sizes) for (const theme of ['light','dark']) {
      const shot = name => page.shot(resolve(process.env.EVIDENCE_DIR,`${phase}-finishing-${name}-${w}x${h}-${theme}.png`));
      await open(w,h,theme);
      await shot('today');
      if(w!==1230){
        await page.eval("window.scrollTo(0, document.querySelector('.slips').offsetTop - 16)");
        await shot('rows');
      }
      await page.click('.folds [data-id=read]');
      await page.eval("document.querySelector('.folded').scrollIntoView({block:'end'}); if(innerWidth<600) scrollBy(0,80)");
      await shot('disclosures');
      await page.click('[data-place=sorted]');
      await page.click('.mail:first-child [data-command=done]');
      await page.until("document.querySelector('.mail:first-child [data-command=done]').textContent === 'Waiting'");
      await page.eval("if(innerWidth<600) document.querySelector('.mail-list').scrollIntoView({block:'start'}); else scrollTo(0,0)");
      await shot('mail-status');
    }
  } else {
    await open(1230,900,'light');
    assert.match(await page.eval("document.querySelector('.sort-health').textContent"),/66 days ago.*newer mail is missing here/);
    const warning = await page.eval(`(() => {
      const warning = document.querySelector('.sort-health');
      const css = getComputedStyle(warning);
      return {icon:!!warning.querySelector('svg'),
        lines:Math.round(warning.getBoundingClientRect().height / parseFloat(css.lineHeight))};
    })()`);
    assert.deepEqual(warning,{icon:true,lines:1});
    const styles = await page.eval(`[...document.querySelectorAll('.folds button')].map(n=>{
      const css = getComputedStyle(n);
      return [css.backgroundColor,css.fontSize,css.padding,css.gap];
    })`);
    assert.equal(styles.length,4);
    assert.ok(styles.every(s=>JSON.stringify(s)===JSON.stringify(styles[0]) && s[0]==='rgba(0, 0, 0, 0)'));
    await page.click('.folds [data-id=read]');
    await page.until("document.querySelector('.folded .seen')");
    await page.click('#suite-language-toggle');
    await page.until("document.documentElement.lang.startsWith('zh')");
    assert.match(await page.eval("document.querySelector('.sort-health').textContent"),/之后的新邮件还没列出来/);
    await page.eval(`(() => {
      const mail=HeadersortBoard.getMail(), date=new Date().toISOString();
      for(const box of Object.values(mail.mailboxes)) box.updated_at=date;
      mail.updated_at=date;
      document.dispatchEvent(new Event('headersort-data'));
    })()`);
    assert.equal(await page.eval("!!document.querySelector('.sort-health[data-state=stale]')"),false);
    console.log('PASS Mail-Sorter overdue-only warning in both languages and matching, operable disclosures');
  }
} finally {
  await browser.close();
}
