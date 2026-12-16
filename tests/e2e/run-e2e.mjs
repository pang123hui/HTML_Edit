import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium } from 'playwright-core';
import {
  DYNAMIC_CHART_HTML,
  DYNAMIC_DECK_HTML,
  NESTED_SCROLL_ABS_HTML,
  RESIZE_WRAP_HTML
} from './fixtures.mjs';

const ROOT_DIR = process.cwd();
const ENTRY_URL = pathToFileURL(path.join(ROOT_DIR, 'index.html')).href;
const DIST_URL = pathToFileURL(path.join(ROOT_DIR, 'dist/index.html')).href;

async function launchBrowser() {
  const customPath = process.env.E2E_BROWSER_PATH;
  if (customPath) {
    return chromium.launch({ headless: true, executablePath: customPath });
  }
  for (const channel of ['msedge', 'chrome']) {
    try {
      return await chromium.launch({ headless: true, channel });
    } catch {
      // 尝试下一个可用浏览器通道
    }
  }
  throw new Error('未找到可用的 Edge/Chrome 浏览器，请设置 E2E_BROWSER_PATH。');
}

async function createSession(browser, url = DIST_URL) {
  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    acceptDownloads: true
  });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (err) => errors.push(`pageerror: ${err.message}`));
  page.on('console', (msg) => {
    if (msg.type() === 'error') {
      errors.push(`console.error: ${msg.text()}`);
    }
  });
  await page.goto(url);
  await page.waitForSelector('#empty-state');
  return { context, page, errors };
}

async function getIframeHandle(page) {
  const handle = await page.locator('#preview-iframe').elementHandle();
  assert.ok(handle, 'iframe 节点不存在');
  const frame = await handle.contentFrame();
  assert.ok(frame, 'iframe contentFrame 不可用');
  return frame;
}

async function loadDemo(page, { viaEmpty = false } = {}) {
  await page.click(viaEmpty ? '#btn-empty-demo' : '#btn-load-demo');
  await page.waitForFunction(
    () =>
      document.getElementById('doc-name')?.textContent === 'html-edit-demo.html' &&
      document.getElementById('empty-state')?.classList.contains('hidden')
  );
  const frame = await getIframeHandle(page);
  await frame.waitForSelector('h1');
  return frame;
}

async function pasteHtmlAndLoad(page, html) {
  await page.click('#btn-paste-html');
  await page.waitForSelector('#paste-modal:not(.hidden)');
  await page.fill('#paste-html-input', html);
  await page.click('#btn-paste-confirm');
  await page.waitForFunction(
    () =>
      document.getElementById('doc-name')?.textContent === 'pasted-page.html' &&
      document.getElementById('empty-state')?.classList.contains('hidden')
  );
  const frame = await getIframeHandle(page);
  await frame.waitForSelector('body > *');
  return frame;
}

async function waitForToast(page, text) {
  await page.waitForFunction(
    (expected) =>
      Array.from(document.querySelectorAll('#toast-container .toast')).some((el) =>
        el.textContent?.includes(expected)
      ),
    text
  );
}

async function testEntryRedirectAndInitialState(browser) {
  const { context, page, errors } = await createSession(browser, ENTRY_URL);
  await page.waitForURL(/\/dist\/index\.html$/i);
  assert.equal(await page.isVisible('#empty-state'), true);
  assert.equal(await page.isVisible('#btn-back-home'), false);
  assert.equal(await page.isDisabled('#btn-prev-page'), true);
  assert.equal(await page.isDisabled('#btn-next-page'), true);
  assert.equal(await page.isDisabled('#btn-export-html'), true);
  assert.deepEqual(errors, []);
  await context.close();
}

async function testDemoNavigationButtons(browser) {
  const { context, page, errors } = await createSession(browser);
  const frame = await loadDemo(page, { viaEmpty: true });

  await page.click('#btn-prev-page');
  await waitForToast(page, '已经是第一页了');

  await page.click('#btn-next-page');
  await page.waitForTimeout(450);
  const y2 = await frame.evaluate(() => window.scrollY);
  assert.ok(y2 > 100, `第 2 页 scrollY 应大于 100，实际为 ${y2}`);

  await page.click('#btn-next-page');
  await page.waitForTimeout(450);
  const y3 = await frame.evaluate(() => window.scrollY);
  assert.ok(y3 > y2 + 100, `第 3 页 scrollY 应大于第 2 页 (${y2})，实际为 ${y3}`);

  await page.click('#btn-next-page');
  await waitForToast(page, '已经是最后一页了');

  await page.click('#btn-prev-page');
  await page.waitForTimeout(450);
  const yBack = await frame.evaluate(() => window.scrollY);
  assert.ok(yBack < y3 - 50, `点击上一页后 scrollY 应回退，实际为 ${yBack}`);

  assert.deepEqual(errors, []);
  await context.close();
}

async function testWheelAndDiverseDecks(browser) {
  const { context, page, errors } = await createSession(browser);
  const demoFrame = await loadDemo(page);
  const box = await page.locator('#preview-iframe').boundingBox();
  assert.ok(box, '画布 iframe 边界不可用');

  await demoFrame.evaluate(() => window.scrollTo(0, 0));
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.wheel(0, 500);
  await page.waitForTimeout(300);
  const demoY = await demoFrame.evaluate(() => window.scrollY);
  assert.ok(demoY > 0, `示例页滚轮向下后 scrollY 应大于 0，实际为 ${demoY}`);

  // 锁屏单页键盘驱动 PPT（仅监听 ArrowRight/ArrowLeft，无 wheel 监听）
  const keyDeckHtml = `<!DOCTYPE html><html><head><style>
    html, body { margin: 0; height: 100vh; overflow: hidden; }
    .slide { display: none; height: 100vh; }
    .slide.active { display: block; }
  </style></head><body>
    <div id="s1" class="slide active">Slide 1</div>
    <div id="s2" class="slide">Slide 2</div>
    <div id="s3" class="slide">Slide 3</div>
    <script>
      let idx = 0;
      const slides = Array.from(document.querySelectorAll('.slide'));
      document.addEventListener('keydown', (e) => {
        if (e.key === 'ArrowRight' && idx < 2) idx += 1;
        else if (e.key === 'ArrowLeft' && idx > 0) idx -= 1;
        else return;
        slides.forEach((s, i) => s.classList.toggle('active', i === idx));
      });
    </script>
  </body></html>`;
  const keyFrame = await pasteHtmlAndLoad(page, keyDeckHtml);
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.wheel(0, 120);
  await page.waitForTimeout(80);
  assert.equal(await keyFrame.locator('#s2.active').count(), 1, '滚轮向下应翻至第 2 页');

  // 320ms 冷却期内再滚不连跳到第 3 页
  await page.mouse.wheel(0, 120);
  await page.waitForTimeout(80);
  assert.equal(await keyFrame.locator('#s2.active').count(), 1, '冷却期内不应连跳');

  await page.waitForTimeout(300);
  await page.mouse.wheel(0, -120);
  await page.waitForTimeout(80);
  assert.equal(await keyFrame.locator('#s1.active').count(), 1, '冷却后向上滚轮应回到第 1 页');

  // 横向 translateX 轨道 + 仅原生按钮翻页 PPT
  const trackDeckHtml = `<!DOCTYPE html><html><head><style>
    html, body { margin: 0; height: 100vh; overflow: hidden; }
    #track { display: flex; width: 300vw; height: 100vh; transform: translateX(0%); }
    .slide { width: 100vw; height: 100vh; }
  </style></head><body>
    <div id="track" style="transform: translateX(0%)">
      <section class="slide">1</section><section class="slide">2</section><section class="slide">3</section>
    </div>
    <button id="native-prev" type="button">上一页</button>
    <button id="native-next" type="button">下一页</button>
    <script>
      let idx = 0;
      const track = document.getElementById('track');
      const sync = () => { track.style.transform = 'translateX(-' + (idx * 100) + '%)'; };
      document.getElementById('native-next').addEventListener('click', () => { if (idx < 2) { idx += 1; sync(); } });
      document.getElementById('native-prev').addEventListener('click', () => { if (idx > 0) { idx -= 1; sync(); } });
    </script>
  </body></html>`;
  const trackFrame = await pasteHtmlAndLoad(page, trackDeckHtml);
  await page.click('#btn-next-page');
  assert.equal(
    await trackFrame.evaluate(() => document.getElementById('track').style.transform),
    'translateX(-100%)'
  );
  await page.waitForTimeout(360);
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.wheel(0, 120);
  await page.waitForTimeout(80);
  assert.equal(
    await trackFrame.evaluate(() => document.getElementById('track').style.transform),
    'translateX(-200%)'
  );
  await page.click('#btn-prev-page');
  assert.equal(
    await trackFrame.evaluate(() => document.getElementById('track').style.transform),
    'translateX(-100%)'
  );

  assert.deepEqual(errors, []);
  await context.close();
}

async function testDragDropOverLoadedIframe(browser) {
  const { context, page, errors } = await createSession(browser);
  const frame = await loadDemo(page);

  const dragHtml =
    '<!DOCTYPE html><html><body><h1 id="dragged-h1">Dragged In</h1></body></html>';

  // 从 iframe 内部触发文件 dragenter，应激活遮罩并禁用 iframe pointer-events
  await frame.evaluate(() => {
    const dt = new DataTransfer();
    dt.items.add(new File(['<h1>tmp</h1>'], 'tmp.html', { type: 'text/html' }));
    const evt = new DragEvent('dragenter', { bubbles: true, cancelable: true, dataTransfer: dt });
    document.body.dispatchEvent(evt);
  });

  await page.waitForSelector('#stage-wrap.drag-over');
  const pe = await page.evaluate(() => getComputedStyle(document.getElementById('preview-iframe')).pointerEvents);
  assert.equal(pe, 'none', '拖拽遮罩激活时 iframe 应禁用 pointer-events');

  // Escape 可随时退出遮罩不卡死
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => !document.getElementById('stage-wrap')?.classList.contains('drag-over'));

  // 再次拖入新 HTML 文件并 drop，验证替换文档且自动进入编辑模式
  await page.evaluate((html) => {
    const dt = new DataTransfer();
    dt.items.add(new File([html], 'dragged.html', { type: 'text/html' }));
    window.dispatchEvent(new DragEvent('dragenter', { bubbles: true, cancelable: true, dataTransfer: dt }));
    window.dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: dt }));
  }, dragHtml);

  await page.waitForFunction(
    () =>
      !document.getElementById('stage-wrap')?.classList.contains('drag-over') &&
      document.getElementById('doc-name')?.textContent === 'dragged.html'
  );
  const nextFrame = await getIframeHandle(page);
  await nextFrame.waitForSelector('#dragged-h1');
  assert.equal(await page.locator('#mode-edit.active').count(), 1, '拖入后应处于编辑模式');

  await nextFrame.click('#dragged-h1');
  await page.waitForSelector('#selected-box:not(.box-hidden)');
  assert.equal(await page.textContent('#inspector-selected-label'), 'h1#dragged-h1');

  assert.deepEqual(errors, []);
  await context.close();
}

async function testReturnHomeAndDirtyConfirm(browser) {
  const { context, page, errors } = await createSession(browser);
  await loadDemo(page);

  await page.click('#btn-back-home');
  await page.waitForSelector('#empty-state:not(.hidden)');
  assert.equal(await page.isVisible('#btn-back-home'), false);
  assert.equal(await page.isDisabled('#btn-inspector-parent'), true);

  const frame = await loadDemo(page, { viaEmpty: true });
  await frame.dblclick('h1');
  await frame.evaluate(() => {
    const h1 = document.querySelector('h1');
    h1.textContent = 'Modified Title';
    h1.blur();
  });
  await page.waitForSelector('#dirty-dot:not(.hidden)');

  page.once('dialog', (dialog) => dialog.dismiss());
  await page.click('#btn-brand-home');
  await page.waitForTimeout(100);
  assert.equal(await page.isVisible('#empty-state'), false, '取消确认应留在当前文档');

  page.once('dialog', (dialog) => dialog.accept());
  await page.click('#btn-brand-home');
  await page.waitForSelector('#empty-state:not(.hidden)');
  assert.equal(await page.isVisible('#dirty-dot'), false);
  assert.equal(await page.isVisible('#btn-back-home'), false);

  assert.deepEqual(errors, []);
  await context.close();
}

async function testEditingInspectorAndToolbar(browser) {
  const { context, page, errors } = await createSession(browser);
  const frame = await loadDemo(page);

  await frame.click('h1');
  await page.waitForSelector('#selected-box:not(.box-hidden)');
  await page.waitForSelector('#floating-toolbar:not(.box-hidden)');
  assert.ok((await page.textContent('#breadcrumb-bar'))?.includes('h1'));

  await frame.dblclick('h1');
  assert.equal(await frame.getAttribute('h1', 'contenteditable'), 'true');
  await frame.evaluate(() => {
    const h1 = document.querySelector('h1');
    h1.textContent = 'Edited Heading';
    h1.blur();
  });
  assert.equal(await frame.getAttribute('h1', 'contenteditable'), null);

  await page.fill('#prop-font-size', '42');
  await page.locator('#prop-font-size').dispatchEvent('change');
  await page.fill('#prop-color-text', '#ff0000');
  await page.locator('#prop-color-text').dispatchEvent('change');
  await page.fill('#prop-pad-top', '18');
  await page.locator('#prop-pad-top').dispatchEvent('change');

  const h1Styles = await frame.evaluate(() => {
    const h1 = document.querySelector('h1');
    return { fs: h1.style.fontSize, color: h1.style.color, pt: h1.style.paddingTop };
  });
  assert.equal(h1Styles.fs, '42px');
  assert.equal(h1Styles.color, 'rgb(255, 0, 0)');
  assert.equal(h1Styles.pt, '18px');

  assert.equal(await page.locator('#floating-toolbar [data-action="hide"]').count(), 0);

  await frame.locator('.kpi-card').first().click({ position: { x: 8, y: 8 } });
  await page.click('#floating-toolbar [data-action="duplicate"]');
  assert.equal(await frame.locator('.kpi-card').count(), 4);

  await frame.locator('.kpi-card').first().click({ position: { x: 8, y: 8 } });
  await page.click('#floating-toolbar [data-action="delete"]');
  assert.equal(await frame.locator('.kpi-card').count(), 3);

  await frame.locator('.kpi-card').last().click({ position: { x: 8, y: 8 } });
  await page.click('#floating-toolbar [data-action="parent"]');
  assert.equal(await page.textContent('#inspector-selected-label'), 'div.kpi-grid');

  assert.deepEqual(errors, []);
  await context.close();
}

async function testDragAndKeyboardNudge(browser) {
  const { context, page, errors } = await createSession(browser);
  const frame = await loadDemo(page);

  await frame.click('h1');
  await page.waitForSelector('#floating-toolbar:not(.box-hidden)');
  const handleBox = await page.locator('#floating-toolbar [data-action="drag"]').boundingBox();
  assert.ok(handleBox, '拖动手柄不可用');

  const sx = handleBox.x + handleBox.width / 2;
  const sy = handleBox.y + handleBox.height / 2;
  await page.mouse.move(sx, sy);
  await page.mouse.down();
  await page.mouse.move(sx + 40, sy + 20, { steps: 5 });
  await page.mouse.up();

  const afterDrag = await frame.evaluate(() => {
    const h1 = document.querySelector('h1');
    return { pos: h1.style.position, left: parseInt(h1.style.left, 10), top: parseInt(h1.style.top, 10) };
  });
  assert.equal(afterDrag.pos, 'relative');
  assert.ok(Math.abs(afterDrag.left - 40) <= 1 && Math.abs(afterDrag.top - 20) <= 1);

  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('Shift+ArrowDown');
  const afterNudge = await frame.evaluate(() => {
    const h1 = document.querySelector('h1');
    return { left: parseInt(h1.style.left, 10), top: parseInt(h1.style.top, 10) };
  });
  assert.equal(afterNudge.left, afterDrag.left + 1);
  assert.equal(afterNudge.top, afterDrag.top + 10);

  await page.click('#btn-reset-offset');
  const afterReset = await frame.evaluate(() => {
    const h1 = document.querySelector('h1');
    return { left: h1.style.left, top: h1.style.top };
  });
  assert.equal(afterReset.left, '');
  assert.equal(afterReset.top, '');

  assert.deepEqual(errors, []);
  await context.close();
}

async function testPreviewModeAndViewports(browser) {
  const { context, page, errors } = await createSession(browser);
  const html = `<!DOCTYPE html><html><body>
    <button id="count-btn" type="button">Inc</button><span id="counter">0</span>
    <script>
      document.getElementById('count-btn').addEventListener('click', () => {
        const el = document.getElementById('counter');
        el.textContent = String(Number(el.textContent) + 1);
      });
    </script>
  </body></html>`;
  const frame = await pasteHtmlAndLoad(page, html);

  await frame.click('#count-btn');
  assert.equal(await frame.textContent('#counter'), '0', '编辑模式下点击不应触发页面业务按钮');

  await page.click('#mode-preview');
  assert.equal(await page.locator('#selected-box.box-hidden').count(), 1);
  await frame.click('#count-btn');
  assert.equal(await frame.textContent('#counter'), '1', '预览模式下点击应触发页面脚本');

  await page.click('#mode-edit');
  await frame.click('#counter');
  await page.waitForSelector('#selected-box:not(.box-hidden)');

  for (const vp of ['desktop', 'tablet', 'mobile', 'full']) {
    await page.click(`.viewport-btn[data-viewport="${vp}"]`);
    assert.equal(await page.getAttribute('#canvas-frame', 'data-viewport'), vp);
  }

  assert.deepEqual(errors, []);
  await context.close();
}

async function testUndoRedoAndCleanExport(browser) {
  const { context, page, errors } = await createSession(browser);
  const frame = await loadDemo(page);

  await frame.click('h1');
  await frame.dblclick('h1');
  await frame.evaluate(() => {
    const h1 = document.querySelector('h1');
    h1.textContent = 'Export Clean Heading';
    h1.blur();
  });
  await page.fill('#prop-font-size', '48');
  await page.locator('#prop-font-size').dispatchEvent('change');
  assert.equal(await frame.evaluate(() => document.querySelector('h1').style.fontSize), '48px');

  await page.click('#btn-undo');
  assert.notEqual(await frame.evaluate(() => document.querySelector('h1').style.fontSize), '48px');

  await page.click('#btn-redo');
  assert.equal(await frame.evaluate(() => document.querySelector('h1').style.fontSize), '48px');

  await frame.click('h1');
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.click('#btn-export-html')
  ]);
  const exported = fs.readFileSync(await download.path(), 'utf8');
  assert.ok(exported.includes('Export Clean Heading'));
  assert.ok(exported.includes('font-size: 48px'));
  assert.equal(exported.includes('data-htmledit-'), false);
  assert.equal(exported.includes('htmledit-selected'), false);
  assert.equal(exported.includes('htmledit-edit-mode'), false);
  assert.equal(exported.includes('contenteditable'), false);

  assert.deepEqual(errors, []);
  await context.close();
}

async function assertDynamicDeckInvariants(frame, expectedRevealed = true) {
  const state = await frame.evaluate(() => {
    const el = document.getElementById('hero-title');
    const pixel = document.getElementById('bg-canvas').getContext('2d').getImageData(10, 10, 1, 1).data;
    return {
      sameInstance: el === window.__deckRefs.title,
      revealed: el.classList.contains('revealed'),
      opacity: getComputedStyle(el).opacity,
      pixel: Array.from(pixel)
    };
  });
  assert.equal(state.sameInstance, true, '撤销/重做后应保留原有 DOM 实例');
  if (expectedRevealed) {
    assert.equal(state.revealed, true, '不应丢失脚本异步添加的显示类');
    assert.equal(state.opacity, '1', '元素应保持可见');
  }
  assert.deepEqual(state.pixel, [255, 200, 0, 255], 'canvas 绘图像素应完好无损');
}

async function testDynamicDeckFullEditUndoAndScriptSurvival(browser) {
  const { context, page, errors } = await createSession(browser);
  const frame = await pasteHtmlAndLoad(page, DYNAMIC_DECK_HTML);
  await frame.waitForSelector('#hero-title.revealed');

  await frame.click('#hero-title');
  await page.waitForSelector('#floating-toolbar:not(.box-hidden)');
  const handleBox = await page.locator('#floating-toolbar [data-action="drag"]').boundingBox();
  assert.ok(handleBox, '拖动手柄不可用');

  const sx = handleBox.x + handleBox.width / 2;
  const sy = handleBox.y + handleBox.height / 2;
  await page.mouse.move(sx, sy);
  await page.mouse.down();
  await page.mouse.move(sx + 40, sy + 20, { steps: 4 });
  await page.mouse.up();
  const movedLeft = await frame.evaluate(() => document.getElementById('hero-title').style.left);
  assert.ok(movedLeft && movedLeft !== '0px');

  await frame.dblclick('#hero-title');
  await frame.evaluate(() => {
    const el = document.getElementById('hero-title');
    el.textContent = '已修改工作流';
    el.blur();
  });

  await page.fill('#prop-color-text', '#ffdd00');
  await page.locator('#prop-color-text').dispatchEvent('change');

  await frame.locator('.deck-card').first().click({ position: { x: 6, y: 6 } });
  await page.click('#floating-toolbar [data-action="duplicate"]');
  assert.equal(await frame.locator('.deck-card').count(), 3);

  await frame.locator('.deck-card').last().click({ position: { x: 6, y: 6 } });
  await page.click('#floating-toolbar [data-action="delete"]');
  assert.equal(await frame.locator('.deck-card').count(), 2);

  for (let i = 0; i < 5; i += 1) {
    await page.keyboard.press('Control+z');
  }
  const undone = await frame.evaluate(() => {
    const el = document.getElementById('hero-title');
    return {
      left: el.style.left,
      top: el.style.top,
      text: el.textContent,
      color: el.style.color,
      cards: document.querySelectorAll('.deck-card').length
    };
  });
  assert.deepEqual(undone, {
    left: '',
    top: '',
    text: 'AI 研发工作流',
    color: '',
    cards: 2
  });
  await assertDynamicDeckInvariants(frame, true);

  await page.keyboard.press('Control+y');
  await page.keyboard.press('Control+y');
  assert.equal(await frame.evaluate(() => document.getElementById('hero-title').style.left), movedLeft);
  assert.equal(await frame.textContent('#hero-title'), '已修改工作流');
  await assertDynamicDeckInvariants(frame, true);

  // 验证撤销/重做后页面自带翻页脚本仍然完全存活
  await page.click('#btn-next-page');
  assert.equal(await frame.evaluate(() => window.__deckState.idx), 1);
  assert.equal(await frame.textContent('#deck-counter'), '02 / 03');

  const iframeBox = await page.locator('#preview-iframe').boundingBox();
  await page.mouse.move(iframeBox.x + iframeBox.width / 2, iframeBox.y + iframeBox.height / 2);
  await page.waitForTimeout(360);
  await page.mouse.wheel(0, 120);
  await page.waitForTimeout(80);
  assert.equal(await frame.evaluate(() => window.__deckState.idx), 2);
  assert.equal(await frame.textContent('#deck-counter'), '03 / 03');

  assert.deepEqual(errors, []);
  await context.close();
}

async function testDynamicChartUndoInvariants(browser) {
  const { context, page, errors } = await createSession(browser);
  const frame = await pasteHtmlAndLoad(page, DYNAMIC_CHART_HTML);
  await frame.waitForFunction(() => document.querySelectorAll('#svg-chart .chart-bar').length === 4);

  await frame.click('#chart-title');
  await frame.dblclick('#chart-title');
  await frame.evaluate(() => {
    const el = document.getElementById('chart-title');
    el.textContent = '新趋势标题';
    el.blur();
  });
  await page.fill('#prop-font-size', '36');
  await page.locator('#prop-font-size').dispatchEvent('change');

  await page.keyboard.press('Control+z');
  await page.keyboard.press('Control+z');
  const afterUndo = await frame.evaluate(() => {
    const el = document.getElementById('chart-title');
    const pixel = document.getElementById('line-canvas').getContext('2d').getImageData(10, 10, 1, 1).data;
    return {
      sameInstance: el === window.__chartRefs.title,
      text: el.textContent,
      fontSize: el.style.fontSize,
      bars: document.querySelectorAll('#svg-chart .chart-bar').length,
      pixel: Array.from(pixel)
    };
  });
  assert.deepEqual(afterUndo, {
    sameInstance: true,
    text: '季度增长趋势',
    fontSize: '',
    bars: 4,
    pixel: [31, 94, 255, 255]
  });

  await page.keyboard.press('Control+y');
  await page.keyboard.press('Control+y');
  assert.equal(await frame.textContent('#chart-title'), '新趋势标题');
  assert.equal(await frame.evaluate(() => document.getElementById('chart-title').style.fontSize), '36px');

  assert.deepEqual(errors, []);
  await context.close();
}

async function testNestedScrollAndAbsoluteCardInvariants(browser) {
  const { context, page, errors } = await createSession(browser);
  const frame = await pasteHtmlAndLoad(page, NESTED_SCROLL_ABS_HTML);

  const innerBox = await frame.locator('#inner-scroll-box').boundingBox();
  assert.ok(innerBox, '局部滚动盒边界不可用');
  await page.mouse.move(innerBox.x + innerBox.width / 2, innerBox.y + innerBox.height / 2);
  await page.mouse.wheel(0, 140);
  await page.waitForTimeout(120);

  const afterInnerScroll = await frame.evaluate(() => ({
    innerTop: document.getElementById('inner-scroll-box').scrollTop,
    trackLeft: document.getElementById('h-track').scrollLeft
  }));
  assert.ok(afterInnerScroll.innerTop > 0, '局部滚动容器应优先原生滚动');
  assert.equal(afterInnerScroll.trackLeft, 0, '局部滚动时不应误触发外层横向翻页');

  const iframeBox = await page.locator('#preview-iframe').boundingBox();
  await page.mouse.move(iframeBox.x + iframeBox.width - 80, iframeBox.y + 80);
  await page.mouse.wheel(0, 140);
  await page.waitForTimeout(450);
  const trackLeft = await frame.evaluate(() => document.getElementById('h-track').scrollLeft);
  assert.ok(trackLeft > 0, '在空白区滚轮应驱动横向主容器翻页');

  await frame.evaluate(() => {
    document.getElementById('h-track').scrollLeft = 0;
  });
  await frame.click('#abs-card');
  await page.keyboard.press('Shift+ArrowRight');
  await page.keyboard.press('ArrowDown');
  const movedPos = await frame.evaluate(() => {
    const cs = getComputedStyle(document.getElementById('abs-card'));
    return { pos: cs.position, left: cs.left, top: cs.top };
  });
  assert.deepEqual(movedPos, { pos: 'absolute', left: '70px', top: '41px' });

  await page.keyboard.press('Control+z');
  await page.keyboard.press('Control+z');
  const restored = await frame.evaluate(() => {
    const el = document.getElementById('abs-card');
    const cs = getComputedStyle(el);
    return {
      sameInstance: el === window.__absCardRef,
      pos: cs.position,
      left: cs.left,
      top: cs.top
    };
  });
  assert.deepEqual(restored, {
    sameInstance: true,
    pos: 'absolute',
    left: '60px',
    top: '40px'
  });

  assert.deepEqual(errors, []);
  await context.close();
}

async function testResizeHandleAndWidthPanelMergeLines(browser) {
  const { context, page, errors } = await createSession(browser);
  const frame = await pasteHtmlAndLoad(page, RESIZE_WRAP_HTML);

  const beforeRect = await frame.evaluate(() => {
    const r = document.getElementById('wrap-title').getBoundingClientRect();
    return { width: Math.round(r.width), height: Math.round(r.height) };
  });

  await frame.click('#wrap-title');
  await page.waitForSelector('#selected-box .resize-handle-e');
  const eHandle = await page.locator('#selected-box .resize-handle-e').boundingBox();
  assert.ok(eHandle, '右侧拉宽手柄不可用');

  const sx = eHandle.x + eHandle.width / 2;
  const sy = eHandle.y + eHandle.height / 2;
  await page.mouse.move(sx, sy);
  await page.mouse.down();
  await page.mouse.move(sx + 360, sy, { steps: 5 });
  await page.mouse.up();

  const afterDrag = await frame.evaluate(() => {
    const el = document.getElementById('wrap-title');
    const r = el.getBoundingClientRect();
    return {
      width: Math.round(r.width),
      height: Math.round(r.height),
      maxWidth: getComputedStyle(el).maxWidth
    };
  });
  assert.ok(afterDrag.width > beforeRect.width + 250, `拉宽后宽度应显著增大，实际为 ${afterDrag.width}`);
  assert.equal(afterDrag.maxWidth, 'none');
  assert.ok(afterDrag.height < beforeRect.height - 20, `合行后高度应降低，原 ${beforeRect.height} 现 ${afterDrag.height}`);

  await page.fill('#prop-width', '540');
  await page.locator('#prop-width').dispatchEvent('change');
  assert.equal(await frame.evaluate(() => document.getElementById('wrap-title').style.width), '540px');

  await page.keyboard.press('Control+z');
  await page.keyboard.press('Control+z');
  const undone = await frame.evaluate(() => {
    const el = document.getElementById('wrap-title');
    const r = el.getBoundingClientRect();
    return {
      sameInstance: el === window.__wrapTitleRef,
      width: Math.round(r.width),
      height: Math.round(r.height)
    };
  });
  assert.equal(undone.sameInstance, true);
  assert.equal(undone.width, beforeRect.width);
  assert.equal(undone.height, beforeRect.height);

  await page.fill('#prop-width', '620');
  await page.locator('#prop-width').dispatchEvent('change');
  await page.click('#btn-reset-size');
  assert.equal(await frame.evaluate(() => document.getElementById('wrap-title').style.width), '');

  assert.deepEqual(errors, []);
  await context.close();
}

const SCENARIOS = [
  ['1. 入口重定向与初始态', testEntryRedirectAndInitialState],
  ['2. 示例页加载与顶栏上下页翻页', testDemoNavigationButtons],
  ['3. 鼠标滚轮翻页与多形态演示页', testWheelAndDiverseDecks],
  ['4. 已加载文档时拖拽外部文件导入与编辑模式', testDragDropOverLoadedIframe],
  ['5. 返回首页与未保存修改确认保护', testReturnHomeAndDirtyConfirm],
  ['6. 元素选中、双击改字、属性面板与悬浮工具栏', testEditingInspectorAndToolbar],
  ['7. 拖拽微调位置、方向键微调与归零', testDragAndKeyboardNudge],
  ['8. 预览模式切换与画布宽度预设', testPreviewModeAndViewports],
  ['9-10. 撤销重做与零污染单文件 HTML 导出', testUndoRedoAndCleanExport],
  ['11. 动态脚本与 Canvas 复合编辑撤销及脚本存活', testDynamicDeckFullEditUndoAndScriptSurvival],
  ['12. 动态 SVG 图表与 Canvas 撤销不变式', testDynamicChartUndoInvariants],
  ['13. 嵌套局部滚动优先级与绝对定位元素撤销不变式', testNestedScrollAndAbsoluteCardInvariants],
  ['14. 选中框边缘拉宽合并多行文字与尺寸面板重置', testResizeHandleAndWidthPanelMergeLines]
];

async function main() {
  const browser = await launchBrowser();
  try {
    for (const [name, fn] of SCENARIOS) {
      await fn(browser);
      console.log(`PASS ${name}`);
    }
    console.log(`E2E ALL PASSED (${SCENARIOS.length} scenarios)`);
  } finally {
    await browser.close();
  }
}

main().catch((err) => {
  console.error('E2E FAILED:', err);
  process.exit(1);
});
