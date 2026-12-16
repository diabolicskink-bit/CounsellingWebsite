import { useEffect, useState } from "react";

/** The current time in epoch milliseconds, updated often enough for countdowns and the Perth date. */
export default function useNow(intervalMs = 15_000) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), intervalMs);
    return () => window.clearInterval(timer);
  }, [intervalMs]);
  return now;
}
