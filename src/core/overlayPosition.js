/**
 * 将 iframe 内部元素的 ClientRect 投影到外层覆盖层坐标系，并判定可视性。
 * @param {object} params
 * @param {{ left: number, top: number, right: number, bottom: number, width: number, height: number }} params.elementRect
 * @param {{ left: number, top: number }} params.iframeRect
 * @param {{ left: number, top: number }} params.layerRect
 * @param {{ width: number, height: number }} params.iframeViewport
 * @param {number} [params.scale=1]
 * @returns {{ visible: boolean, left: number, top: number, width: number, height: number }}
 */
export function computeElementOverlayRect({
  elementRect,
  iframeRect,
  layerRect,
  iframeViewport,
  scale = 1
}) {
  if (!elementRect || elementRect.width <= 0 || elementRect.height <= 0) {
    return { visible: false, left: 0, top: 0, width: 0, height: 0 };
  }

  const elemRight = elementRect.right ?? elementRect.left + elementRect.width;
  const elemBottom = elementRect.bottom ?? elementRect.top + elementRect.height;

  const isOutsideViewport =
    elemBottom <= 0 ||
    elemRight <= 0 ||
    elementRect.top >= iframeViewport.height ||
    elementRect.left >= iframeViewport.width;

  if (isOutsideViewport) {
    return { visible: false, left: 0, top: 0, width: 0, height: 0 };
  }

  const offsetX = iframeRect.left - layerRect.left;
  const offsetY = iframeRect.top - layerRect.top;

  return {
    visible: true,
    left: Math.round((offsetX + elementRect.left * scale) * 100) / 100,
    top: Math.round((offsetY + elementRect.top * scale) * 100) / 100,
    width: Math.round(elementRect.width * scale * 100) / 100,
    height: Math.round(elementRect.height * scale * 100) / 100
  };
}

/**
 * 将数值钳位在 [min, max] 区间内。
 */
function clamp(value, min, max) {
  if (max < min) return min;
  return Math.min(Math.max(value, min), max);
}

/**
 * 计算元素快捷操作浮窗的定位（优先上方，空间不足自动翻转到下方或内嵌顶部）。
 * @param {object} params
 * @param {{ left: number, top: number, width: number, height: number }} params.targetRect
 * @param {{ width: number, height: number }} params.toolbarSize
 * @param {{ width: number, height: number }} params.layerSize
 * @param {number} [params.margin=8]
 * @returns {{ left: number, top: number, placement: 'top'|'bottom'|'inside-top' }}
 */
export function computeToolbarPosition({
  targetRect,
  toolbarSize,
  layerSize,
  margin = 8
}) {
  const maxLeft = Math.max(margin, layerSize.width - toolbarSize.width - margin);
  const maxTop = Math.max(margin, layerSize.height - toolbarSize.height - margin);
  const left = clamp(targetRect.left, margin, maxLeft);

  const aboveTop = targetRect.top - toolbarSize.height - margin;
  if (aboveTop >= margin) {
    return { left, top: aboveTop, placement: 'top' };
  }

  const belowTop = targetRect.top + targetRect.height + margin;
  if (belowTop + toolbarSize.height <= layerSize.height - margin) {
    return { left, top: belowTop, placement: 'bottom' };
  }

  const insideTop = clamp(targetRect.top + margin, margin, maxTop);
  return { left, top: insideTop, placement: 'inside-top' };
}
