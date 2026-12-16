import { useEffect, useState } from "react";

/** The current time in epoch milliseconds, updated often enough for countdowns and the Perth date. */
export default function useNow() {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 15_000);
    return () => window.clearInterval(timer);
  }, []);
  return now;
}
