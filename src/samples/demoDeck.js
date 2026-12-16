const INLINE_CHART_SVG = encodeURIComponent(`
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 420 220" width="420" height="220">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#EEF3FF"/>
      <stop offset="100%" stop-color="#F8FAFC"/>
    </linearGradient>
    <linearGradient id="bar" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#1F5EFF"/>
      <stop offset="100%" stop-color="#6090FF"/>
    </linearGradient>
  </defs>
  <rect width="420" height="220" rx="14" fill="url(#bg)"/>
  <line x1="36" y1="176" x2="384" y2="176" stroke="#CBD5E1" stroke-width="1.5"/>
  <rect x="60" y="122" width="44" height="54" rx="6" fill="#94A3B8" opacity="0.45"/>
  <rect x="132" y="96" width="44" height="80" rx="6" fill="#94A3B8" opacity="0.65"/>
  <rect x="204" y="68" width="44" height="108" rx="6" fill="url(#bar)"/>
  <rect x="276" y="42" width="44" height="134" rx="6" fill="url(#bar)"/>
  <rect x="348" y="80" width="24" height="96" rx="6" fill="#0EA5E9" opacity="0.75"/>
  <text x="64" y="198" font-family="sans-serif" font-size="12" fill="#475569">Q1</text>
  <text x="136" y="198" font-family="sans-serif" font-size="12" fill="#475569">Q2</text>
  <text x="208" y="198" font-family="sans-serif" font-size="12" fill="#1F5EFF" font-weight="700">Q3</text>
  <text x="280" y="198" font-family="sans-serif" font-size="12" fill="#1F5EFF" font-weight="700">Q4</text>
</svg>
`);

export const DEMO_HTML = `<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>HTML_Edit 示例演示文稿</title>
  <style>
    * { box-sizing: border-box; }
    body {
      margin: 0;
      padding: 36px 24px 64px;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif;
      background: #F3F5F9;
      color: #14181F;
      line-height: 1.6;
    }
    .deck {
      max-width: 920px;
      margin: 0 auto;
      display: flex;
      flex-direction: column;
      gap: 28px;
    }
    .slide {
      background: #FFFFFF;
      border: 1px solid #E2E8F0;
      border-radius: 16px;
      padding: 44px 48px;
      box-shadow: 0 8px 28px rgba(15, 23, 42, 0.05);
    }
    .badge {
      display: inline-block;
      padding: 4px 12px;
      border-radius: 999px;
      background: #EBF1FF;
      color: #1F5EFF;
      font-size: 13px;
      font-weight: 600;
      margin-bottom: 14px;
    }
    h1 {
      margin: 0 0 12px;
      font-size: 36px;
      line-height: 1.2;
      letter-spacing: -0.02em;
    }
    h2 {
      margin: 0 0 10px;
      font-size: 24px;
      line-height: 1.3;
    }
    p {
      margin: 0 0 16px;
      color: #475569;
      font-size: 16px;
    }
    .kpi-grid {
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      gap: 16px;
      margin-top: 24px;
    }
    .kpi-card {
      background: #F8FAFC;
      border: 1px solid #E2E8F0;
      border-radius: 12px;
      padding: 20px;
    }
    .kpi-value {
      font-size: 28px;
      font-weight: 700;
      color: #1F5EFF;
      margin-bottom: 4px;
    }
    .kpi-label {
      font-size: 14px;
      color: #5E6875;
      margin: 0;
    }
    .split {
      display: grid;
      grid-template-columns: 1.1fr 0.9fr;
      gap: 28px;
      align-items: center;
    }
    .hero-img {
      width: 100%;
      border-radius: 12px;
      border: 1px solid #E2E8F0;
      display: block;
    }
    .bullet-list {
      margin: 12px 0 0;
      padding-left: 20px;
      color: #334155;
    }
    .bullet-list li {
      margin-bottom: 8px;
    }
  </style>
</head>
<body>
  <main class="deck">
    <section class="slide">
      <span class="badge">HTML_Edit 示例页 · 双击任意文字直接改字</span>
      <h1>告别重复让 AI 返工，直接微调你的单文件 HTML</h1>
      <p>选中卡片可上移、下移、复制或删除；右侧面板支持实时微调字号、颜色与内外边距，导出时自动剥离全部编辑器痕迹。</p>
      <div class="kpi-grid">
        <div class="kpi-card">
          <div class="kpi-value">0 后端</div>
          <p class="kpi-label">纯浏览器本地读写与导出</p>
        </div>
        <div class="kpi-card">
          <div class="kpi-value">1 文件</div>
          <p class="kpi-label">告别 Ctrl+S 产生的 _files 文件夹</p>
        </div>
        <div class="kpi-card">
          <div class="kpi-value">50 步</div>
          <p class="kpi-label">支持 Ctrl+Z / Ctrl+Y 快照撤回</p>
        </div>
      </div>
    </section>

    <section class="slide">
      <div class="split">
        <div>
          <h2>季度交付效率趋势（试试替换右侧图片）</h2>
          <p>点击右侧图表图片，即可在属性面板中替换为新的网络 URL 或上传本地图片并自动转为 Base64 内嵌。</p>
          <ul class="bullet-list">
            <li>支持拖拽本地 .html 文件到画布直接打开</li>
            <li>支持点击快捷栏“选中父级”精准定位容器</li>
            <li>支持切换“预览模式”测试幻灯片交互脚本</li>
          </ul>
        </div>
        <div>
          <img class="hero-img" src="data:image/svg+xml;utf8,${INLINE_CHART_SVG}" alt="季度趋势示意图表" />
        </div>
      </div>
    </section>
  </main>
</body>
</html>
`;
