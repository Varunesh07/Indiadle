import { useEffect, useState } from 'react';
import { formatCountdown, getISTDateKey, getMsUntilNextISTMidnight } from '../lib/istTime.js';

/**
 * Isolated IST midnight countdown hook so ticking every second
 * never causes parent components or the India map to re-render.
 */
export function useISTCountdown(onDayRollover) {
  const [countdown, setCountdown] = useState(() => formatCountdown(getMsUntilNextISTMidnight()));

  useEffect(() => {
    let lastDateKey = getISTDateKey();
    const timer = window.setInterval(() => {
      const now = new Date();
      const currentKey = getISTDateKey(now);
      if (currentKey !== lastDateKey) {
        lastDateKey = currentKey;
        if (onDayRollover) onDayRollover(currentKey);
      }
      setCountdown(formatCountdown(getMsUntilNextISTMidnight(now)));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [onDayRollover]);

  return countdown;
}
