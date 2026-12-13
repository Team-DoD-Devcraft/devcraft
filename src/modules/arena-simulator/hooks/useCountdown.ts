import { useEffect, useState } from 'react';
import { useArena } from './useArena';

export function useCountdown(deadline: number | null): number {
  const { serverClockOffsetMs } = useArena();
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (!deadline) return;
    setNow(Date.now());
    const id = window.setInterval(() => setNow(Date.now()), 250);
    return () => window.clearInterval(id);
  }, [deadline]);

  return deadline ? Math.max(0, deadline - (now + serverClockOffsetMs)) : 0;
}
