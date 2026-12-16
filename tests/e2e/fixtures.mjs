export const DYNAMIC_DECK_HTML = `<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8" />
  <style>
    html, body {
      margin: 0;
      height: 100vh;
      overflow: hidden;
      background: #002fa7;
      color: #ffffff;
      font-family: sans-serif;
    }
    .slide {
      display: none;
      height: 100vh;
      padding: 48px;
      box-sizing: border-box;
    }
    .slide.active {
      display: block;
    }
    #hero-title {
      opacity: 0;
      transition: none;
      margin: 0 0 18px;
      font-size: 32px;
    }
    #hero-title.revealed {
      opacity: 1;
    }
    .deck-card {
      padding: 16px;
      margin-bottom: 12px;
      background: rgba(255, 255, 255, 0.14);
      border-radius: 8px;
    }
    #deck-counter {
      position: fixed;
      right: 24px;
      bottom: 20px;
      font-size: 13px;
    }
  </style>
</head>
<body>
  <section class="slide canvas-card active">
    <h1 id="hero-title">AI 研发工作流</h1>
    <div class="deck-card">卡片 A</div>
    <div class="deck-card">卡片 B</div>
    <canvas id="bg-canvas" width="120" height="60"></canvas>
  </section>
  <section class="slide canvas-card"><h2>第 2 页内容</h2></section>
  <section class="slide canvas-card"><h2>第 3 页内容</h2></section>
  <div id="deck-counter">01 / 03</div>
  <script>
    const titleEl = document.getElementById('hero-title');
    const canvasEl = document.getElementById('bg-canvas');
    const slides = Array.from(document.querySelectorAll('.slide'));
    const counter = document.getElementById('deck-counter');
    window.__deckRefs = { title: titleEl, canvas: canvasEl, slides };
    window.__deckState = { idx: 0 };

    const ctx = canvasEl.getContext('2d');
    ctx.fillStyle = '#ffc800';
    ctx.fillRect(0, 0, 120, 60);

    setTimeout(() => {
      titleEl.classList.add('revealed');
    }, 60);

    document.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowRight' && window.__deckState.idx < slides.length - 1) {
        window.__deckState.idx += 1;
      } else if (e.key === 'ArrowLeft' && window.__deckState.idx > 0) {
        window.__deckState.idx -= 1;
      } else {
        return;
      }
      slides.forEach((s, i) => s.classList.toggle('active', i === window.__deckState.idx));
      counter.textContent = '0' + (window.__deckState.idx + 1) + ' / 03';
    });
  </script>
</body>
</html>`;

export const DYNAMIC_CHART_HTML = `<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8" />
  <style>
    html, body {
      margin: 0;
      padding: 32px;
      font-family: sans-serif;
      background: #f8fafc;
    }
    #chart-title {
      margin: 0 0 16px;
      font-size: 24px;
    }
    svg, canvas {
      display: block;
      margin-bottom: 16px;
    }
  </style>
</head>
<body>
  <h2 id="chart-title">季度增长趋势</h2>
  <svg id="svg-chart" width="240" height="120" viewBox="0 0 240 120"></svg>
  <canvas id="line-canvas" width="160" height="80"></canvas>
  <script>
    const titleEl = document.getElementById('chart-title');
    const svg = document.getElementById('svg-chart');
    const canvas = document.getElementById('line-canvas');
    window.__chartRefs = { title: titleEl, svg, canvas };

    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#1f5eff';
    ctx.fillRect(0, 0, 160, 80);

    setTimeout(() => {
      for (let i = 0; i < 4; i += 1) {
        const rect = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
        rect.setAttribute('class', 'chart-bar');
        rect.setAttribute('x', String(16 + i * 52));
        rect.setAttribute('y', String(20 + i * 10));
        rect.setAttribute('width', '32');
        rect.setAttribute('height', String(90 - i * 10));
        rect.setAttribute('fill', '#1f5eff');
        svg.appendChild(rect);
      }
    }, 40);
  </script>
</body>
</html>`;

export const NESTED_SCROLL_ABS_HTML = `<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8" />
  <style>
    html, body {
      margin: 0;
      height: 100vh;
      overflow: hidden;
      font-family: sans-serif;
    }
    #h-track {
      display: flex;
      width: 100vw;
      height: 100vh;
      overflow-x: auto;
      overflow-y: hidden;
    }
    .slide {
      flex: 0 0 100vw;
      width: 100vw;
      height: 100vh;
      position: relative;
      padding: 24px;
      box-sizing: border-box;
    }
    #abs-card {
      position: absolute;
      left: 60px;
      top: 40px;
      width: 180px;
      padding: 12px;
      background: #e0e7ff;
    }
    #inner-scroll-box {
      width: 320px;
      height: 120px;
      overflow-y: auto;
      border: 1px solid #cbd5e1;
      margin-top: 160px;
      background: #ffffff;
    }
  </style>
</head>
<body>
  <div id="h-track">
    <section class="slide">
      <div id="abs-card">绝对定位卡片</div>
      <div id="inner-scroll-box">
        <div style="height: 480px; padding: 12px;">可局部纵向滚动的长内容</div>
      </div>
    </section>
    <section class="slide">
      <h2>横向第二页</h2>
    </section>
  </div>
  <script>
    window.__absCardRef = document.getElementById('abs-card');
  </script>
</body>
</html>`;

export const RESIZE_WRAP_HTML = `<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8" />
  <style>
    html, body {
      margin: 0;
      height: 100vh;
      background: #002fa7;
      color: #ffffff;
      font-family: sans-serif;
    }
    .canvas-card {
      padding: 48px;
    }
    #wrap-title {
      margin: 0;
      max-width: 340px;
      font-size: 46px;
      line-height: 1.15;
    }
  </style>
</head>
<body>
  <div class="canvas-card">
    <h1 id="wrap-title">从工程师，<br>到 System Builder!</h1>
  </div>
  <script>
    window.__wrapTitleRef = document.getElementById('wrap-title');
  </script>
</body>
</html>`;
