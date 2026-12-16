import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  DYNAMIC_CHART_HTML,
  DYNAMIC_DECK_HTML,
  NESTED_SCROLL_ABS_HTML,
  RESIZE_WRAP_HTML
} from './fixtures.mjs';
import {
  assertDynamicDeckInvariants,
  createSession,
  loadDemo,
  pasteHtmlAndLoad,
  waitForToast
} from './helpers.mjs';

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

async function testP0GuardsAndScaledStageTransform(browser) {
  const { context, page, errors } = await createSession(browser);
  const scaledHtml = `<!DOCTYPE html><html><body style="margin: 0;">
    <div id="native-ce" contenteditable="true">原生可编辑</div>
    <div id="scale-stage" style="width: 1000px; height: 400px; transform: scale(0.5); transform-origin: top left;">
      <h1 id="scaled-title" style="width: 200px; margin: 0;">缩放标题</h1>
    </div>
  </body></html>`;
  const frame = await pasteHtmlAndLoad(page, scaledHtml);

  await frame.click('#scaled-title');
  await page.waitForSelector('#floating-toolbar:not(.box-hidden)');
  const dragBox = await page.locator('#floating-toolbar [data-action="drag"]').boundingBox();
  const sx = dragBox.x + dragBox.width / 2;
  const sy = dragBox.y + dragBox.height / 2;
  await page.mouse.move(sx, sy);
  await page.mouse.down();
  await page.mouse.move(sx + 50, sy + 30, { steps: 5 });
  await page.mouse.up();

  const afterMove = await frame.evaluate(() => {
    const el = document.getElementById('scaled-title');
    return { left: parseInt(el.style.left, 10), top: parseInt(el.style.top, 10) };
  });
  assert.ok(Math.abs(afterMove.left - 100) <= 4, `0.5x 缩放移动 +50 应补偿为 ~100px，实际 ${afterMove.left}`);
  assert.ok(Math.abs(afterMove.top - 60) <= 4, `0.5x 缩放移动 +30 应补偿为 ~60px，实际 ${afterMove.top}`);

  const eHandle = await page.locator('#selected-box .resize-handle-e').boundingBox();
  const rx = eHandle.x + eHandle.width / 2;
  const ry = eHandle.y + eHandle.height / 2;
  await page.mouse.move(rx, ry);
  await page.mouse.down();
  await page.mouse.move(rx + 40, ry, { steps: 5 });
  await page.mouse.up();

  const scaledWidth = await frame.evaluate(() => parseInt(document.getElementById('scaled-title').style.width, 10));
  assert.ok(Math.abs(scaledWidth - 280) <= 4, `0.5x 缩放拉宽 +40 应补偿为 ~280px，实际 ${scaledWidth}`);

  // 脏态防丢拦截：取消应保留当前文档
  page.once('dialog', (d) => d.dismiss());
  await page.click('#btn-load-demo');
  await page.waitForTimeout(80);
  assert.equal(await page.textContent('#doc-name'), 'pasted-page.html');

  // 原生未编辑的 contenteditable 导出时应被保留
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.click('#btn-export-html')
  ]);
  const exported = fs.readFileSync(await download.path(), 'utf8');
  assert.ok(exported.includes('id="native-ce" contenteditable="true"'));

  assert.deepEqual(errors, []);
  await context.close();
}

async function testP1InspectorPropsInsertTextAndPageBadge(browser) {
  const { context, page, errors } = await createSession(browser);
  const frame = await loadDemo(page);

  await page.waitForSelector('#slide-page-badge:not(.hidden)');
  assert.equal(await page.textContent('#slide-page-badge'), '1 / 3');

  await page.click('#btn-next-page');
  await page.waitForTimeout(560);
  assert.equal(await page.textContent('#slide-page-badge'), '2 / 3');

  await frame.click('h2');
  await page.fill('#prop-letter-spacing', '4');
  await page.locator('#prop-letter-spacing').dispatchEvent('change');
  await page.fill('#prop-border-radius', '12');
  await page.locator('#prop-border-radius').dispatchEvent('change');
  await page.locator('#prop-opacity').fill('70');
  await page.locator('#prop-opacity').dispatchEvent('input');
  await page.locator('#prop-opacity').dispatchEvent('change');
  await page.click('#btn-bring-front');

  const styled = await frame.evaluate(() => {
    const s = document.querySelector('h2').style;
    return { ls: s.letterSpacing, br: s.borderRadius, op: s.opacity, z: s.zIndex, pos: s.position };
  });
  assert.deepEqual(styled, { ls: '4px', br: '12px', op: '0.7', z: '1', pos: 'relative' });

  for (let i = 0; i < 4; i += 1) await page.keyboard.press('Control+z');
  assert.equal(await frame.evaluate(() => document.querySelector('h2').style.letterSpacing), '');
  for (let i = 0; i < 4; i += 1) await page.keyboard.press('Control+y');
  assert.equal(await frame.evaluate(() => document.querySelector('h2').style.letterSpacing), '4px');

  await page.click('#floating-toolbar [data-action="insert-text"]');
  assert.equal(await frame.evaluate(() => document.querySelector('h2').nextElementSibling?.textContent), '双击编辑新增文本');
  await page.keyboard.press('Control+z');
  assert.notEqual(await frame.evaluate(() => document.querySelector('h2').nextElementSibling?.textContent), '双击编辑新增文本');
  await page.keyboard.press('Control+y');
  assert.equal(await frame.evaluate(() => document.querySelector('h2').nextElementSibling?.textContent), '双击编辑新增文本');

  assert.deepEqual(errors, []);
  await context.close();
}

async function testInlineFormatBarAndCopyCleanHtml(browser) {
  const { context, page, errors } = await createSession(browser, undefined, { grantClipboard: true });
  const frame = await loadDemo(page);

  await frame.dblclick('h1');
  await page.waitForSelector('#inline-format-bar:not(.box-hidden)');
  await frame.evaluate(() => {
    const h1 = document.querySelector('h1');
    const range = document.createRange();
    range.setStart(h1.firstChild, 0);
    range.setEnd(h1.firstChild, 4);
    const sel = window.getSelection();
    sel.removeAllRanges();
    sel.addRange(range);
  });

  await page.click('#inline-format-bar [data-format="bold"]');
  await page.click('#inline-format-bar [data-format="italic"]');
  await frame.evaluate(() => document.querySelector('h1').blur());

  const formattedHtml = await frame.evaluate(() => document.querySelector('h1').innerHTML);
  assert.ok(/<(?:b|strong|i|em|span)/i.test(formattedHtml), `应包含行内格式标签，实际为 ${formattedHtml}`);

  await page.keyboard.press('Control+z');
  const revertedHtml = await frame.evaluate(() => document.querySelector('h1').innerHTML);
  assert.equal(revertedHtml.includes('<'), false, '撤销后应退回纯文本');

  await page.keyboard.press('Control+y');
  assert.equal(await frame.evaluate(() => document.querySelector('h1').innerHTML), formattedHtml);

  await page.click('#btn-copy-html');
  await waitForToast(page, '已复制纯净单文件 HTML 源码');
  let copied = '';
  try {
    copied = await page.evaluate(() => navigator.clipboard.readText());
  } catch {
    copied = '';
  }
  if (!copied) {
    await page.evaluate(() => {
      const ta = document.createElement('textarea');
      ta.id = '__e2e_paste_probe';
      ta.style.cssText = 'position:fixed;top:0;left:0;width:20px;height:20px;z-index:99999;';
      document.body.appendChild(ta);
      ta.focus();
    });
    await page.keyboard.press('Control+v');
    copied = await page.evaluate(() => {
      const ta = document.getElementById('__e2e_paste_probe');
      const val = ta?.value || '';
      ta?.remove();
      return val;
    });
  }
  assert.ok(copied.includes(formattedHtml));
  assert.equal(copied.includes('data-htmledit-'), false);
  assert.equal(copied.includes('htmledit-selected'), false);

  assert.deepEqual(errors, []);
  await context.close();
}

export const ADVANCED_SCENARIOS = [
  ['11. 动态脚本与 Canvas 复合编辑撤销及脚本存活', testDynamicDeckFullEditUndoAndScriptSurvival],
  ['12. 动态 SVG 图表与 Canvas 撤销不变式', testDynamicChartUndoInvariants],
  ['13. 嵌套局部滚动优先级与绝对定位元素撤销不变式', testNestedScrollAndAbsoluteCardInvariants],
  ['14. 选中框边缘拉宽合并多行文字与尺寸面板重置', testResizeHandleAndWidthPanelMergeLines],
  ['15. P0 防护：原生可编辑保留、缩放舞台补偿与脏态确认', testP0GuardsAndScaledStageTransform],
  ['16. P1 属性扩展、插文本、撤销与页码指示', testP1InspectorPropsInsertTextAndPageBadge],
  ['17. 双击改字行内格式条与纯净源码复制', testInlineFormatBarAndCopyCleanHtml]
];
