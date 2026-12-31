"use client";

import { useEffect, useState } from "react";

/** Seconds left until `deadline` (server time), or null when there is no deadline. */
export function useCountdown(deadline: number | null, serverNow: () => number): number | null {
  const [left, setLeft] = useState<number | null>(null);
  useEffect(() => {
    if (deadline === null) {
      setLeft(null);
      return;
    }
    const tick = () => setLeft(Math.max(0, Math.ceil((deadline - serverNow()) / 1000)));
    tick();
    const handle = setInterval(tick, 250);
    return () => clearInterval(handle);
  }, [deadline, serverNow]);
  return left;
}
