import { isVisitSection, visitEventTypes } from "../contracts/visitEventContract";
import { recordVisitEvent } from "./visitEvents";

// Observe small landmarks (headings, controls and the fee list), not tall sections
// whose visible fraction would depend heavily on the screen size.
export function observePageSections() {
  if (typeof IntersectionObserver === "undefined") return;
  const pending = new Set(document.querySelectorAll<HTMLElement>("main [data-visit-section]"));
  if (!pending.size) return;

  const timers = new Map<Element, number>();
  const observer = new IntersectionObserver((entries) => {
    for (const { target, intersectionRatio } of entries) {
      if (!(target instanceof HTMLElement) || !pending.has(target)) continue;
      if (intersectionRatio < 0.5 || document.visibilityState !== "visible") {
        window.clearTimeout(timers.get(target));
        timers.delete(target);
        continue;
      }
      if (timers.has(target)) continue;

      const timer = window.setTimeout(() => {
        timers.delete(target);
        if (!target.isConnected || document.visibilityState !== "visible") return;
        observer.unobserve(target);
        pending.delete(target);
        const section = target.dataset.visitSection;
        if (isVisitSection(section)) recordVisitEvent(visitEventTypes.sectionVisible, { section });
      }, 1000);
      timers.set(target, timer);
    }
  }, { threshold: 0.5 });

  function pause() {
    observer.disconnect();
    for (const timer of timers.values()) window.clearTimeout(timer);
    timers.clear();
  }

  function updateVisibility() {
    if (document.visibilityState === "visible") {
      for (const target of pending) observer.observe(target);
    } else {
      pause();
    }
  }

  updateVisibility();
  document.addEventListener("visibilitychange", updateVisibility);
  return () => {
    document.removeEventListener("visibilitychange", updateVisibility);
    pending.clear();
    pause();
  };
}
