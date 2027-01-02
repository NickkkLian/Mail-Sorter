// HARNESS_ROOT=/path/to/app-harness HARNESS_HTTP=1 HARNESS_OFFLINE=1 node test/fluid-layout.browser.mjs [app root]
import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';

const harness = pathToFileURL(resolve(process.env.HARNESS_ROOT) + '/');
const {launch} = await import(new URL('cdp.mjs', harness));
const {testPage} = await import(new URL('page.mjs', harness));
const {url} = testPage(process.argv[2] || new URL('../', import.meta.url));
const browser = await launch();
try {
  const page = await browser.open(url + '?demo=1', {width:1230, height:900});
  await page.until("document.querySelector('#needs-title') && document.querySelector('.tray h2')");
  const size = async (width, height) => {
    await page.size(width, height);
    return page.eval(`(() => {
      const title = document.getElementById('needs-title'), tray = document.querySelector('.tray');
      return {font:parseFloat(getComputedStyle(title).fontSize), tray:tray.getBoundingClientRect().width,
        root:parseFloat(getComputedStyle(document.documentElement).fontSize),
        overflow:document.documentElement.scrollWidth > ${width}};
    })()`);
  };
  const baseline = await size(1230,900), large = await size(1920,1080), phone = await size(390,844);
  assert.ok(large.font / baseline.font >= 1.5, `heading grew ${large.font / baseline.font}×`);
  assert.ok(large.tray / baseline.tray >= 1.5, `tray grew ${large.tray / baseline.tray}×`);
  assert.equal(phone.root,16);
  assert.ok([baseline,large,phone].every(metric => !metric.overflow));
  console.log(`PASS Mail-Sorter fluid layout: heading ${baseline.font} → ${large.font}px, tray ${baseline.tray} → ${large.tray}px`);
} finally {
  await browser.close();
}
