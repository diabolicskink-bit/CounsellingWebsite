import { isVisitSection, visitEventTypes, type VisitSection } from "../contracts/visitEventContract";
import { recordVisitEvent } from "./visitEvents";

const visibleRatio = 0.5;
const visibleMilliseconds = 1000;

// Observe small landmarks (headings, controls and the fee list), not tall sections
// whose visible fraction would depend heavily on the screen size. Each marker is
// recorded at most once for the page view that started the observation.
export function observePageSections() {
  if (typeof IntersectionObserver === "undefined") return undefined;

  const pending = new Map<Element, VisitSection>();
  for (const element of document.querySelectorAll<HTMLElement>("main [data-visit-section]")) {
    const section = element.dataset.visitSection;
    if (isVisitSection(section)) pending.set(element, section);
  }
  if (!pending.size) return undefined;

  const timers = new Map<Element, number>();

  const observer = new IntersectionObserver((entries) => {
    for (const { intersectionRatio, target } of entries) {
      if (!pending.has(target)) continue;

      if (intersectionRatio < visibleRatio) {
        window.clearTimeout(timers.get(target));
        timers.delete(target);
      } else if (!timers.has(target)) {
        timers.set(target, window.setTimeout(() => record(target), visibleMilliseconds));
      }
    }
  }, { threshold: visibleRatio });

  // Entries queued before the document was hidden can still arrive after pausing.
  function record(target: Element) {
    timers.delete(target);
    const section = pending.get(target);
    if (!section || !target.isConnected || document.visibilityState !== "visible") return;
    pending.delete(target);
    observer.unobserve(target);
    recordVisitEvent(visitEventTypes.sectionVisible, { section });
  }

  // A hidden document pauses observation; observing again restarts the visible time.
  function pause() {
    observer.disconnect();
    for (const timer of timers.values()) window.clearTimeout(timer);
    timers.clear();
  }

  function handleVisibilityChange() {
    if (document.visibilityState === "visible") {
      for (const target of pending.keys()) observer.observe(target);
    } else {
      pause();
    }
  }

  handleVisibilityChange();
  document.addEventListener("visibilitychange", handleVisibilityChange);

  return () => {
    document.removeEventListener("visibilitychange", handleVisibilityChange);
    pending.clear();
    pause();
  };
}
