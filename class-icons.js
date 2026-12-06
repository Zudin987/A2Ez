"use strict";

window.A2EzClassIcons = (() => {
  // Original weapon and role symbols drawn on a 24 × 24 grid.
  const drawings = {
    gladiator: {
      fill: "M19 3 L20 7 L9 18 L6 15 L16 4 Z M7 16 L8.5 17.5 L4.5 22 L2 20 Z",
      line: "M20 3 L7 16 M4 13 L11.5 20.5 M13 4 L12 9",
    },
    templar: {
      fill: "M12 4 L16 8 L12 15 L8 8 Z",
      line: "M3.5 4 L12 2.5 L20.5 4 V11 C20.5 15 16.8 19 12 22 C7.2 19 3.5 15 3.5 11 Z M12 7 V18",
    },
    assassin: {
      fill: "M3 3 L9 5 L14 11 L12 13 L6 9 Z M21 3 L18 9 L12 13 L10 11 L15 5 Z",
      line: "M5.5 16.5 L8.5 19.5 M15.5 19.5 L18.5 16.5 M8.5 17.5 L15 11 M15.5 17.5 L9 11 M4.5 20.5 L7 18 M19.5 20.5 L17 18",
    },
    ranger: {
      fill: "M22 12 L16.5 8.8 V15.2 Z M2 9 L6 10.5 L7 12 L6 13.5 L2 15 L3.5 12 Z",
      line: "M7 2.8 C13 5.5 16 9 16 12 C16 15 13 18.5 7 21.2 M7 2.8 L9.5 12 L7 21.2 M5.5 12 H18",
    },
    sorcerer: {
      fill: "M12 2 L13.2 5.2 L16.5 6.5 L13.2 7.7 L12 11 L10.8 7.7 L7.5 6.5 L10.8 5.2 Z",
      line: "M12 21 C9 18 5 18 2.5 18.5 V10 C6 9 9.5 10.5 12 13 C14.5 10.5 18 9 21.5 10 V18.5 C19 18 15 18 12 21 Z M12 13 V21 M5.5 13.5 L8.5 14.5 M18.5 13.5 L15.5 14.5",
    },
    spiritmaster: {
      fill: "M12 4 L16.5 11 L12 16 L7.5 11 Z M18 3 L20 5 L18 7 L16 5 Z",
      line: "M4 8 C1.5 12 4 17.5 8 19 M20.5 9 C22 13 19.5 17.5 16 19 M8 20.5 H16 M12 8 L14 11 L12 13",
    },
    cleric: {
      fill: "M10 3 H14 V7 H18 V11 H14 V16 H10 V11 H6 V7 H10 Z",
      line: "M5 13 L3.5 15.5 L8 19.5 L12 21 L16 19.5 L20.5 15.5 L19 13 M5 4 L3 6 M19 4 L21 6",
    },
    chanter: {
      fill: "M15 4 L17.5 2 L20 4.5 L18 7 Z M12 8 L14 9.5 L4.5 22 L3 20.5 Z",
      line: "M16 4 C13 1 9 4 10 8 C11 11 16 12 20 8 M18 13 C18 16.5 15.5 18.5 13 18 M8 8 C8 6 6.5 5 5 6.5",
    },
    other: {
      fill: "M12 6 L14 10 L18 12 L14 14 L12 18 L10 14 L6 12 L10 10 Z",
      line: "M12 2 L22 12 L12 22 L2 12 Z",
    },
  };

  function classKey(playerClass) {
    const key = playerClass.trim().toLowerCase().replace(/[\s_-]+/g, "");
    if (key === "marksman") return "ranger";
    if (key === "elementalist") return "spiritmaster";
    return Object.hasOwn(drawings, key) ? key : "other";
  }

  function draw(container, playerClass) {
    const key = classKey(playerClass);
    if (container.title === playerClass && container.dataset.class === key) return key;

    container.dataset.class = key;
    container.title = playerClass;
    if (container.getAttribute("role") === "img") container.setAttribute("aria-label", playerClass);

    const canvas = document.createElement("canvas");
    canvas.className = "class-symbol";
    canvas.width = canvas.height = 72;
    canvas.setAttribute("aria-hidden", "true");
    const brush = canvas.getContext("2d");
    const color = getComputedStyle(container).color;
    const { fill, line } = drawings[key];

    brush.scale(3, 3);
    brush.lineWidth = 1.35;
    brush.lineCap = "round";
    brush.lineJoin = "round";
    brush.fillStyle = brush.strokeStyle = color;
    brush.fill(new Path2D(fill));
    brush.stroke(new Path2D(line));
    container.replaceChildren(canvas);
    return key;
  }

  return { draw };
})();
