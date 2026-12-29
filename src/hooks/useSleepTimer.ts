import { useCallback, useEffect, useRef, useState } from 'react';

export const SLEEP_TIMER_PRESETS = [0, 5, 10, 15, 30, 60] as const;
export type SleepTimerMinutes = (typeof SLEEP_TIMER_PRESETS)[number];

export function formatSleepRemaining(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function useSleepTimer(onExpire: () => void) {
  const [selectedMinutes, setSelectedMinutesState] = useState<SleepTimerMinutes>(0);
  const [remainingSec, setRemainingSec] = useState(0);
  const onExpireRef = useRef(onExpire);

  useEffect(() => {
    onExpireRef.current = onExpire;
  }, [onExpire]);

  useEffect(() => {
    if (remainingSec <= 0) return;
    const id = window.setInterval(() => {
      setRemainingSec((prev) => {
        if (prev <= 1) {
          setSelectedMinutesState(0);
          window.setTimeout(() => onExpireRef.current(), 0);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [remainingSec > 0]);

  const setSleepMinutes = useCallback((mins: SleepTimerMinutes) => {
    setSelectedMinutesState(mins);
    setRemainingSec(mins > 0 ? mins * 60 : 0);
  }, []);

  const clearSleepTimer = useCallback(() => {
    setSelectedMinutesState(0);
    setRemainingSec(0);
  }, []);

  return {
    selectedMinutes,
    remainingSec,
    isActive: remainingSec > 0,
    setSleepMinutes,
    clearSleepTimer,
  };
}
