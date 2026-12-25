'use client';

import { useCallback, useEffect, useState } from 'react';

const TUTOR_STORAGE_KEY = 'monopoly_tutor_state_v1';

interface StoredTutorState {
  autoShowFirstTime: boolean;
  hasSeenFirstTime: boolean;
}

const DEFAULT_STORED_STATE: StoredTutorState = {
  autoShowFirstTime: true,
  hasSeenFirstTime: false,
};

function readStoredTutorState(): StoredTutorState {
  if (typeof window === 'undefined') return DEFAULT_STORED_STATE;
  try {
    const raw = window.localStorage.getItem(TUTOR_STORAGE_KEY);
    if (!raw) return DEFAULT_STORED_STATE;
    const parsed = JSON.parse(raw) as Partial<StoredTutorState>;
    return {
      autoShowFirstTime:
        typeof parsed.autoShowFirstTime === 'boolean'
          ? parsed.autoShowFirstTime
          : DEFAULT_STORED_STATE.autoShowFirstTime,
      hasSeenFirstTime:
        typeof parsed.hasSeenFirstTime === 'boolean'
          ? parsed.hasSeenFirstTime
          : DEFAULT_STORED_STATE.hasSeenFirstTime,
    };
  } catch {
    return DEFAULT_STORED_STATE;
  }
}

function writeStoredTutorState(next: StoredTutorState): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(TUTOR_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Bỏ qua an toàn nếu trình duyệt chặn localStorage
  }
}

/**
 * Quản lý trạng thái bật/tắt bảng Hướng dẫn (Tutorial) và tùy chọn tự mở lần đầu.
 * Khởi tạo SSR luôn cố định (isOpen = false, autoShowFirstTime = true) và chỉ đọc
 * localStorage sau khi mount ở client để tránh tuyệt đối lỗi hydration mismatch trên Next.js.
 */
export function useTutorialState(options?: { enableAutoOpenOnFirstVisit?: boolean }) {
  const enableAutoOpen = options?.enableAutoOpenOnFirstVisit ?? true;

  const [isOpen, setIsOpen] = useState(false);
  const [autoShowFirstTime, setAutoShowFirstTime] = useState(true);

  useEffect(() => {
    const stored = readStoredTutorState();
    setAutoShowFirstTime(stored.autoShowFirstTime);

    if (enableAutoOpen && stored.autoShowFirstTime && !stored.hasSeenFirstTime) {
      setIsOpen(true);
      writeStoredTutorState({
        ...stored,
        hasSeenFirstTime: true,
      });
    }
  }, [enableAutoOpen]);

  const openTutorial = useCallback(() => {
    setIsOpen(true);
  }, []);

  const closeTutorial = useCallback(() => {
    setIsOpen(false);
    const current = readStoredTutorState();
    if (!current.hasSeenFirstTime) {
      writeStoredTutorState({
        ...current,
        hasSeenFirstTime: true,
      });
    }
  }, []);

  const toggleTutorial = useCallback(() => {
    setIsOpen((prev) => {
      const next = !prev;
      if (!next) {
        const current = readStoredTutorState();
        if (!current.hasSeenFirstTime) {
          writeStoredTutorState({
            ...current,
            hasSeenFirstTime: true,
          });
        }
      }
      return next;
    });
  }, []);

  const setAutoShowPreference = useCallback((enabled: boolean) => {
    setAutoShowFirstTime(enabled);
    const current = readStoredTutorState();
    writeStoredTutorState({
      autoShowFirstTime: enabled,
      // Nếu người chơi bật lại gợi ý lần đầu thì cho phép lần vào kế tiếp tự mở 1 lần;
      // nếu tắt đi thì đánh dấu đã xem luôn để không tự bật nữa.
      hasSeenFirstTime: enabled ? current.hasSeenFirstTime : true,
    });
  }, []);

  return {
    isTutorialOpen: isOpen,
    autoShowFirstTime,
    openTutorial,
    closeTutorial,
    toggleTutorial,
    setAutoShowPreference,
  };
}
