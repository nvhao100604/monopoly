'use client';

import { useEffect, useState } from 'react';

export type ViewportMode =
  | 'desktop'
  | 'tablet'
  | 'mobile-landscape'
  | 'mobile-portrait';

export interface ViewportState {
  mode: ViewportMode;
  width: number;
  height: number;
  isTouch: boolean;
  isMobileLandscape: boolean;
  isMobilePortrait: boolean;
  isTablet: boolean;
  isDesktop: boolean;
}

const SSR_DEFAULT_STATE: ViewportState = {
  mode: 'desktop',
  width: 1280,
  height: 800,
  isTouch: false,
  isMobileLandscape: false,
  isMobilePortrait: false,
  isTablet: false,
  isDesktop: true,
};

export function classifyViewportMode(
  width: number,
  height: number,
): ViewportMode {
  if (width < 640 && height >= width) {
    return 'mobile-portrait';
  }
  if (height < 540 && width > height) {
    return 'mobile-landscape';
  }
  if (width >= 1280 && height >= 700) {
    return 'desktop';
  }
  return 'tablet';
}

function buildViewportState(
  mode: ViewportMode,
  width: number,
  height: number,
  isTouch: boolean,
): ViewportState {
  return {
    mode,
    width,
    height,
    isTouch,
    isMobileLandscape: mode === 'mobile-landscape',
    isMobilePortrait: mode === 'mobile-portrait',
    isTablet: mode === 'tablet',
    isDesktop: mode === 'desktop',
  };
}

function isEditableFocused(): boolean {
  if (typeof document === 'undefined') return false;
  const active = document.activeElement;
  if (!active) return false;
  const tag = active.tagName;
  return (
    tag === 'INPUT' ||
    tag === 'TEXTAREA' ||
    (active as HTMLElement).isContentEditable === true
  );
}

/**
 * Hook SSR-safe nhận diện kích thước & hướng xoay thiết bị cho Desktop / Tablet / Phone nằm ngang / Phone dọc.
 * Giữ ổn định `mode` khi bàn phím ảo bật lên lúc gõ Chat hoặc nhập form trên thiết bị cảm ứng.
 */
export function useViewportMode(): ViewportState {
  const [state, setState] = useState<ViewportState>(SSR_DEFAULT_STATE);

  useEffect(() => {
    const computeNext = () => {
      const width = window.innerWidth;
      const height = window.innerHeight;
      const isTouch =
        window.matchMedia?.('(pointer: coarse)').matches === true ||
        navigator.maxTouchPoints > 0;
      const rawMode = classifyViewportMode(width, height);

      setState((prev) => {
        // Khi bàn phím ảo bật lên trên mobile/tablet làm co chiều cao viewport nhưng chiều rộng gần như giữ nguyên,
        // giữ nguyên mode hiện tại để không làm giật đổi bố cục HUD đang mở.
        const keepModeForVirtualKeyboard =
          isTouch &&
          isEditableFocused() &&
          Math.abs(width - prev.width) < 80 &&
          height < prev.height;

        const effectiveMode = keepModeForVirtualKeyboard ? prev.mode : rawMode;

        if (
          prev.mode === effectiveMode &&
          prev.width === width &&
          prev.height === height &&
          prev.isTouch === isTouch
        ) {
          return prev;
        }
        return buildViewportState(effectiveMode, width, height, isTouch);
      });
    };

    computeNext();

    window.addEventListener('resize', computeNext);
    window.addEventListener('orientationchange', computeNext);
    const vv = window.visualViewport;
    vv?.addEventListener('resize', computeNext);

    return () => {
      window.removeEventListener('resize', computeNext);
      window.removeEventListener('orientationchange', computeNext);
      vv?.removeEventListener('resize', computeNext);
    };
  }, []);

  return state;
}
