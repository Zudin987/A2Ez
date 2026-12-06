"use strict";

(() => {
  const { rolling, sample } = A2EzHudMetrics;
  const ping = rolling();
  let fps = rolling();
  const show = document.getElementById("show-widget");
  const lock = document.getElementById("lock-widget");
  const status = document.getElementById("fps-status");
  let fpsState;
  let previous = "";

  function showReadings(force = false) {
    const now = performance.now();
    const latency = ping.read(now);
    const frames = fps.read(now);
    const pingText = latency ? Math.round(latency.latest) + " ms" : "–";
    const fpsText = frames ? String(Math.round(frames.average)) : "–";
    document.getElementById("ping").textContent = pingText;
    document.getElementById("ping").title = latency ? "30-second average: " + Math.round(latency.average) + " ms" : "";
    document.getElementById("fps").textContent = fpsText;
    status.textContent = fpsState === "needsAdmin" ? "Game FPS requires A2Tools to run as administrator."
      : fpsState === "unsupported" ? "Game FPS is unavailable on this platform."
      : frames ? "" : "Waiting for game FPS.";
    const next = pingText + "/" + fpsText;
    if (show.checked && (force || next !== previous)) {
      a2.widgets.send("a2ez-stats", { pingText, fpsText }).catch(() => {});
    }
    previous = next;
  }

  async function setWidget() {
    if (show.checked) {
      await a2.widgets.open("a2ez-stats", { width: 230, height: 34 });
      showReadings(true);
    } else {
      await a2.widgets.close("a2ez-stats");
    }
  }

  a2.on("ping", data => {
    const value = sample(data?.ms, 60_000);
    if (value !== undefined) ping.add(value, performance.now());
    showReadings();
  });
  a2.on("fps", data => {
    fpsState = data?.state;
    const value = data?.state === "ok" ? sample(data.fps, 2000) : undefined;
    if (value !== undefined) fps.add(value, performance.now());
    else if (data?.state !== "ok") fps = rolling();
    showReadings();
  });

  show.addEventListener("change", async () => {
    try {
      await setWidget();
      await a2.storage.set("showWidget", show.checked);
    } catch {
      show.checked = false;
      status.textContent = "The widget could not be opened.";
    }
  });
  lock.addEventListener("change", () => a2.widgets.lock(lock.checked).catch(() => { lock.checked = !lock.checked; }));

  (async () => {
    a2.ready();
    show.checked = (await a2.storage.get("showWidget").catch(() => false)) === true;
    lock.checked = (await a2.widgets.locked().catch(() => false)) === true;
    await setWidget().catch(() => { show.checked = false; });
    const feedback = await a2.watchFps(true).catch(() => null);
    fpsState ??= feedback?.state;
    showReadings();
    setInterval(showReadings, 1000);
  })();
})();
