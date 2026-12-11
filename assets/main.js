const frame = document.querySelector("[data-src]");
const reloadButton = document.querySelector("[data-game-reload]");
const fullscreenButton = document.querySelector("[data-game-fullscreen]");
const shell = document.querySelector("[data-player-shell]");
const statusLine = document.querySelector("[data-game-status]");

function setStatus(message) {
  if (!statusLine) return;
  statusLine.textContent = message;
  if (!message) return;
  window.setTimeout(() => {
    if (statusLine.textContent === message) {
      statusLine.textContent = "";
    }
  }, 2400);
}

if (reloadButton && frame) {
  reloadButton.addEventListener("click", () => {
    const source = frame.dataset.src || frame.src;
    reloadButton.disabled = true;
    frame.src = "about:blank";
    window.setTimeout(() => {
      frame.src = source;
      reloadButton.disabled = false;
      setStatus("Game reloaded.");
    }, 120);
  });
}

if (fullscreenButton && frame) {
  fullscreenButton.addEventListener("click", async () => {
    const targets = [shell, frame].filter((target) => target && target.requestFullscreen);

    if (targets.length === 0) {
      setStatus("Fullscreen is not available in this browser.");
      return;
    }

    for (const target of targets) {
      try {
        await target.requestFullscreen();
        setStatus("Fullscreen opened.");
        return;
      } catch (error) {
        // Try the next eligible target before reporting failure.
      }
    }

    setStatus("Fullscreen could not be opened.");
  });
}
