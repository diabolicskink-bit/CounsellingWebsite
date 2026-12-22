import { useState } from "react";
import { useSearchParams } from "react-router-dom";
import { getPerthDateKey, shiftDateKey } from "../../../shared/dates";
import useAnalyticsReport from "./useAnalyticsReport";
import { websiteRange } from "./websitePeriod";

export function useRangeReport<Type extends "pageViews" | "referrers" | "keywords">(type: Type) {
  const [params, setParams] = useSearchParams();
  const [todayKey, setTodayKey] = useState(getPerthDateKey);
  const includeBots = params.get("bots") === "include";
  const range = websiteRange(params.get("start"), params.get("end"), todayKey)
    ?? { start: type === "keywords" ? shiftDateKey(todayKey, -29) : todayKey, end: todayKey };
  const request = new URLSearchParams(range);
  if (type !== "pageViews") request.set("report", type);
  if (includeBots) request.set("bots", "include");
  const { report, retry, status } = useAnalyticsReport(`/api/analytics?${request}`, type);

  function refreshReport() {
    setTodayKey(getPerthDateKey());
    retry();
  }

  function updateIncludeBots(include: boolean) {
    const next = new URLSearchParams(params);
    if (include) next.set("bots", "include");
    else next.delete("bots");
    setParams(next);
  }

  function updateRange(start: string, end: string) {
    if (!websiteRange(start, end, todayKey)) return;
    setParams(includeBots ? { start, end, bots: "include" } : { start, end });
  }

  return { todayKey, report, status, includeBots, updateIncludeBots, refreshReport, updateRange };
}
