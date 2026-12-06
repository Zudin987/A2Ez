"use strict";

(() => {
  const widget = document.getElementById("vitals-widget");
  a2.on("widget", data => {
    document.getElementById("ping").textContent = data?.pingText || "–";
    document.getElementById("fps").textContent = data?.fpsText || "–";
  });
  widget.addEventListener("pointerdown", event => {
    if (event.button === 0) a2.widget.drag().catch(() => {});
  });
})();
