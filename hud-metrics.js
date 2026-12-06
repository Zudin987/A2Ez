"use strict";

globalThis.A2EzHudMetrics = (() => {
  const WINDOW_MS = 30_000;
  const STALE_MS = 10_000;

  function sample(value, max) {
    return typeof value === "number" && Number.isFinite(value) && value > 0 && value <= max
      ? value : undefined;
  }

  function rolling() {
    const samples = [];
    let start = 0;
    let sum = 0;

    function prune(now) {
      while (start < samples.length && samples[start].at <= now - WINDOW_MS) {
        sum -= samples[start++].value;
      }
      if (start > 64 && start * 2 >= samples.length) {
        samples.splice(0, start);
        start = 0;
      }
    }

    return {
      add(value, at) {
        prune(at);
        samples.push({ value, at });
        sum += value;
      },
      read(now) {
        prune(now);
        const latest = samples.at(-1);
        if (start === samples.length || now - latest.at > STALE_MS) return undefined;
        return { latest: latest.value, average: sum / (samples.length - start) };
      },
    };
  }

  function countdown(remainingMs) {
    const seconds = Math.max(0, Math.ceil(remainingMs / 1000));
    const hours = Math.floor(seconds / 3600);
    const minutes = Math.floor((seconds % 3600) / 60);
    const pair = value => String(value).padStart(2, "0");
    return (hours ? hours + ":" : "") + pair(minutes) + ":" + pair(seconds % 60);
  }

  return { sample, rolling, countdown };
})();
