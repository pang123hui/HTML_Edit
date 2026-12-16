import assert from 'node:assert/strict';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium } from 'playwright-core';

const ROOT_DIR = process.cwd();
export const ENTRY_URL = pathToFileURL(path.join(ROOT_DIR, 'index.html')).href;
export const DIST_URL = pathToFileURL(path.join(ROOT_DIR, 'dist/index.html')).href;

export async function launchBrowser() {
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
  return chromium.launch({ headless: true });
}

export async function createSession(browser, url = DIST_URL, { grantClipboard = false } = {}) {
  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    acceptDownloads: true
  });
  if (grantClipboard) {
    await context.grantPermissions(['clipboard-read', 'clipboard-write']).catch(() => {});
  }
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

export async function getIframeHandle(page) {
  const handle = await page.locator('#preview-iframe').elementHandle();
  assert.ok(handle, 'iframe 节点不存在');
  const frame = await handle.contentFrame();
  assert.ok(frame, 'iframe contentFrame 不可用');
  return frame;
}

export async function loadDemo(page, { viaEmpty = false } = {}) {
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

export async function pasteHtmlAndLoad(page, html) {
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

export async function waitForToast(page, text) {
  await page.waitForFunction(
    (expected) =>
      Array.from(document.querySelectorAll('#toast-container .toast')).some((el) =>
        el.textContent?.includes(expected)
      ),
    text
  );
}

export async function assertDynamicDeckInvariants(frame, expectedRevealed = true) {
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
