import { describe, expect, it } from 'vitest';
import {
  computeElementOverlayRect,
  computeToolbarPosition
} from '../src/core/overlayPosition.js';

describe('overlayPosition', () => {
  const baseViewport = { width: 1000, height: 700 };

  it('projects element rect into overlay layer coordinates', () => {
    const rect = computeElementOverlayRect({
      elementRect: { left: 40, top: 80, right: 240, bottom: 160, width: 200, height: 80 },
      iframeRect: { left: 100, top: 60 },
      layerRect: { left: 100, top: 60 },
      iframeViewport: baseViewport
    });

    expect(rect).toEqual({
      visible: true,
      left: 40,
      top: 80,
      width: 200,
      height: 80
    });
  });

  it('accounts for iframe-to-layer offset and scale', () => {
    const rect = computeElementOverlayRect({
      elementRect: { left: 20, top: 30, right: 120, bottom: 70, width: 100, height: 40 },
      iframeRect: { left: 120, top: 90 },
      layerRect: { left: 100, top: 60 },
      iframeViewport: baseViewport,
      scale: 0.5
    });

    expect(rect).toEqual({
      visible: true,
      left: 30,
      top: 45,
      width: 50,
      height: 20
    });
  });

  it('marks zero-size or off-screen elements as invisible', () => {
    expect(
      computeElementOverlayRect({
        elementRect: { left: 10, top: 10, right: 10, bottom: 30, width: 0, height: 20 },
        iframeRect: { left: 0, top: 0 },
        layerRect: { left: 0, top: 0 },
        iframeViewport: baseViewport
      }).visible
    ).toBe(false);

    expect(
      computeElementOverlayRect({
        elementRect: { left: 0, top: 750, right: 100, bottom: 800, width: 100, height: 50 },
        iframeRect: { left: 0, top: 0 },
        layerRect: { left: 0, top: 0 },
        iframeViewport: baseViewport
      }).visible
    ).toBe(false);
  });

  it('places floating toolbar above target, flips below when near top, and docks inside for full-height elements', () => {
    const toolbarSize = { width: 240, height: 34 };
    const layerSize = { width: 900, height: 600 };

    const topPos = computeToolbarPosition({
      targetRect: { left: 100, top: 120, width: 200, height: 80 },
      toolbarSize,
      layerSize
    });
    expect(topPos.placement).toBe('top');
    expect(topPos.top).toBe(78);

    const flipped = computeToolbarPosition({
      targetRect: { left: 100, top: 12, width: 200, height: 80 },
      toolbarSize,
      layerSize
    });
    expect(flipped.placement).toBe('bottom');
    expect(flipped.top).toBe(100);

    const docked = computeToolbarPosition({
      targetRect: { left: 800, top: 4, width: 300, height: 590 },
      toolbarSize,
      layerSize
    });
    expect(docked.placement).toBe('inside-top');
    expect(docked.left).toBe(652);
    expect(docked.top).toBe(12);
  });
});
