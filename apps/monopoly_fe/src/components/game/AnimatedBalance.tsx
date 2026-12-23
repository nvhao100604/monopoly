'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';

interface AnimatedBalanceProps {
  balance: number;
  ready: boolean;
  paused?: boolean;
  flushGainSignal?: number;
}

interface DeltaPill {
  id: string;
  amount: number;
}

export const AnimatedBalance: React.FC<AnimatedBalanceProps> = ({
  balance,
  ready,
  paused = false,
  flushGainSignal = 0,
}) => {
  const [displayedBalance, setDisplayedBalance] = useState<number>(balance);
  const [deltas, setDeltas] = useState<DeltaPill[]>([]);
  const [trend, setTrend] = useState<'up' | 'down' | null>(null);

  const hydratedRef = useRef(false);
  const lastCommittedRef = useRef(balance);
  const displayedRef = useRef(balance);
  const prevPausedRef = useRef(paused);
  const lastUnpausedAtRef = useRef(0);
  const prevFlushSignalRef = useRef(flushGainSignal);

  const rafRef = useRef<number | null>(null);
  const settleTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const countdownDelayRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const trendTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    displayedRef.current = displayedBalance;
  }, [displayedBalance]);

  const runDeltaAnimation = useCallback((targetVal: number, latestDiff: number) => {
    if (latestDiff === 0) return;

    lastCommittedRef.current = targetVal;

    // 1. Bắn nhãn -$X / +$X bật nhảy lên phía trên con số
    const pillId = `${Date.now()}-${Math.random()}`;
    setDeltas((prev) => [...prev.slice(-3), { id: pillId, amount: latestDiff }]);
    setTimeout(() => {
      setDeltas((prev) => prev.filter((item) => item.id !== pillId));
    }, 1500);

    // 2. Đổi màu highlight + rung nhẹ khi bị trừ tiền
    setTrend(latestDiff < 0 ? 'down' : 'up');
    if (trendTimerRef.current) clearTimeout(trendTimerRef.current);
    trendTimerRef.current = setTimeout(() => setTrend(null), 1050);

    // 3. Dừng nhịp ngắn 220ms cho mắt thấy nhãn trừ/cộng tiền rồi mới chạy giảm/tăng dần
    if (countdownDelayRef.current) clearTimeout(countdownDelayRef.current);
    if (rafRef.current) cancelAnimationFrame(rafRef.current);

    const startVal = displayedRef.current;
    const duration = Math.min(900, Math.max(480, Math.abs(latestDiff) * 2.2));

    countdownDelayRef.current = setTimeout(() => {
      const startTime = performance.now();
      const tick = (now: number) => {
        const elapsed = now - startTime;
        const progress = Math.min(1, elapsed / duration);
        const eased = 1 - Math.pow(1 - progress, 3);
        const current = Math.round(startVal + (targetVal - startVal) * eased);

        displayedRef.current = current;
        setDisplayedBalance(current);

        if (progress < 1) {
          rafRef.current = requestAnimationFrame(tick);
        } else {
          displayedRef.current = targetVal;
          setDisplayedBalance(targetVal);
        }
      };

      rafRef.current = requestAnimationFrame(tick);
    }, 220);
  }, []);

  // Khi nhân vật vừa bước ngang qua ô Bắt Đầu (GO), cộng ngay +$200 trên số dư cùng nhịp với đô la có cánh
  // (tránh giữ +$200 lại tới lúc đóng modal ô đất thế chấp / ô đất đích làm người chơi tưởng ô đích cộng tiền)
  useEffect(() => {
    if (!ready || !hydratedRef.current) {
      prevFlushSignalRef.current = flushGainSignal;
      return;
    }
    if (flushGainSignal !== prevFlushSignalRef.current) {
      prevFlushSignalRef.current = flushGainSignal;
      const diff = balance - lastCommittedRef.current;
      if (diff > 0) {
        const goGain = Math.min(200, diff);
        runDeltaAnimation(lastCommittedRef.current + goGain, goGain);
      }
    }
  }, [flushGainSignal, balance, ready, runDeltaAnimation]);

  useEffect(() => {
    if (!ready) return;

    // Lần nạp dữ liệu đầu tiên: chốt thẳng số dư, không chạy hiệu ứng
    if (!hydratedRef.current) {
      hydratedRef.current = true;
      lastCommittedRef.current = balance;
      displayedRef.current = balance;
      setDisplayedBalance(balance);
      prevPausedRef.current = paused;
      return;
    }

    // Ghi nhận đúng khoảnh khắc popup / animation vừa kết thúc
    if (prevPausedRef.current && !paused) {
      lastUnpausedAtRef.current = Date.now();
    }
    prevPausedRef.current = paused;

    // Đang có popup hoặc nhân vật đang di chuyển -> tạm giữ nguyên số hiển thị cũ
    if (paused) {
      if (settleTimerRef.current) clearTimeout(settleTimerRef.current);
      return;
    }

    const diff = balance - lastCommittedRef.current;
    if (diff === 0) return;

    // Chờ đủ 260ms sau khi đóng popup để lớp nền mờ tan hết rồi mới nhảy hiệu ứng
    const elapsedSinceClose = Date.now() - lastUnpausedAtRef.current;
    const initialSettle = Math.max(0, 260 - elapsedSinceClose);

    if (settleTimerRef.current) clearTimeout(settleTimerRef.current);
    settleTimerRef.current = setTimeout(() => {
      const latestDiff = balance - lastCommittedRef.current;
      if (latestDiff === 0) return;
      runDeltaAnimation(balance, latestDiff);
    }, initialSettle);
  }, [balance, ready, paused, runDeltaAnimation]);

  useEffect(() => {
    return () => {
      if (settleTimerRef.current) clearTimeout(settleTimerRef.current);
      if (countdownDelayRef.current) clearTimeout(countdownDelayRef.current);
      if (trendTimerRef.current) clearTimeout(trendTimerRef.current);
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, []);

  const isNegative = displayedBalance < 0;

  return (
    <div className="relative inline-flex flex-col items-end">
      <div className="pointer-events-none absolute -top-5 right-0 flex flex-col items-end z-20">
        {deltas.map((pill) => {
          const isLoss = pill.amount < 0;
          return (
            <span
              key={pill.id}
              className={`animate-balance-delta px-2 py-0.5 rounded-lg border-2 font-display font-black text-sm leading-tight whitespace-nowrap ${
                isLoss
                  ? 'bg-red-600 text-white border-red-950 shadow-[0_2px_0_#450a0a]'
                  : 'bg-emerald-600 text-amber-200 border-emerald-950 shadow-[0_2px_0_#052e16]'
              }`}
            >
              {isLoss
                ? `-$${Math.abs(pill.amount).toLocaleString()}`
                : `+$${pill.amount.toLocaleString()}`}
            </span>
          );
        })}
      </div>

      <div
        className={`font-display font-black text-3xl leading-none tracking-tight tabular-nums transition-colors duration-200 ${
          trend === 'down'
            ? 'text-red-600 animate-balance-deduct'
            : trend === 'up'
              ? 'text-emerald-500 animate-balance-gain'
              : isNegative
                ? 'text-red-600'
                : 'text-emerald-600'
        }`}
      >
        {isNegative
          ? `-$${Math.abs(displayedBalance).toLocaleString()}`
          : `$${displayedBalance.toLocaleString()}`}
      </div>
    </div>
  );
};
