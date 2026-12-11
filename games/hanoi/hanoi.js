/* Tower of Hanoi — move the stack, obey the size rule. */
(function () {
  "use strict";
  const boardEl = document.querySelector("[data-board]");
  const resetButton = document.querySelector("[data-reset]");
  const overlay = document.querySelector("[data-overlay]");
  const oTitle = document.querySelector("[data-overlay-title]");
  const oText = document.querySelector("[data-overlay-text]");
  const oStart = document.querySelector("[data-overlay-start]");
  const disksEl = document.querySelector("[data-disks]");
  const movesEl = document.querySelector("[data-moves]");
  const minEl = document.querySelector("[data-min]");
  const statusEl = document.querySelector("[data-status]");

  const MAX_DISKS = 7;
  let diskCount = 3;
  let pegs = [[], [], []];
  let selected = -1;
  let moves = 0;
  let done = false;
  const pegEls = [];

  function buildUi() {
    for (let p = 0; p < 3; p += 1) {
      const peg = document.createElement("button");
      peg.type = "button";
      peg.className = "hanoi-peg";
      peg.setAttribute("aria-label", "Peg " + (p + 1));
      const rod = document.createElement("i");
      rod.className = "hanoi-rod";
      peg.appendChild(rod);
      const stackEl = document.createElement("span");
      stackEl.className = "hanoi-stack";
      peg.appendChild(stackEl);
      peg.addEventListener("click", () => tap(p));
      boardEl.appendChild(peg);
      pegEls.push(peg);
    }
  }

  function setStatus(t, tone) {
    statusEl.textContent = t;
    statusEl.classList.toggle("is-good", tone === "good");
    statusEl.classList.toggle("is-alert", tone === "alert");
  }

  function render() {
    pegEls.forEach((peg, p) => {
      peg.classList.toggle("is-selected", selected === p);
      const stackEl = peg.querySelector(".hanoi-stack");
      stackEl.innerHTML = "";
      // top disk first in DOM, rendered bottom-up via column-reverse
      pegs[p].forEach((disk, idx) => {
        const d = document.createElement("i");
        d.className = "hanoi-disk";
        d.style.width = (26 + disk * (64 / MAX_DISKS)) + "%";
        d.style.background = "hsl(" + (152 + disk * 26) % 360 + " 62% 50%)";
        if (selected === p && idx === pegs[p].length - 1) d.classList.add("is-lifted");
        stackEl.appendChild(d);
      });
      const top = pegs[p].length ? pegs[p][pegs[p].length - 1] : null;
      peg.setAttribute("aria-label", "Peg " + (p + 1) + ", " + pegs[p].length + " disk" + (pegs[p].length === 1 ? "" : "s") + (top ? ", top disk size " + top : ", empty"));
    });
    disksEl.textContent = String(diskCount);
    movesEl.textContent = String(moves);
    minEl.textContent = String(Math.pow(2, diskCount) - 1);
  }

  function startLevel(count) {
    diskCount = count;
    pegs = [[], [], []];
    for (let d = diskCount; d >= 1; d -= 1) pegs[0].push(d);
    selected = -1;
    moves = 0;
    done = false;
    overlay.hidden = true;
    setStatus("Move the whole tower to peg 2 or 3.", "");
    render();
  }

  function tap(p) {
    if (done) return;
    if (selected === -1) {
      if (!pegs[p].length) { window.GameSfx && GameSfx.play("error"); setStatus("That peg is empty.", "alert"); return; }
      selected = p;
      window.GameSfx && GameSfx.play("tap");
      setStatus("Lifted disk " + pegs[p][pegs[p].length - 1] + " from peg " + (p + 1) + ".", "");
    } else if (selected === p) {
      selected = -1;
      window.GameSfx && GameSfx.play("click");
      setStatus("Put it back down.", "");
    } else {
      const moving = pegs[selected][pegs[selected].length - 1];
      const target = pegs[p].length ? pegs[p][pegs[p].length - 1] : Infinity;
      if (moving > target) {
        window.GameSfx && GameSfx.play("error");
        setStatus("Bigger disks can't sit on smaller ones.", "alert");
        return;
      }
      pegs[selected].pop();
      pegs[p].push(moving);
      selected = -1;
      moves += 1;
      window.GameSfx && GameSfx.play("move");
      if (pegs[1].length === diskCount || pegs[2].length === diskCount) {
        done = true;
        const min = Math.pow(2, diskCount) - 1;
        const perfect = moves === min;
        window.GameSfx && GameSfx.play("win");
        setStatus(perfect ? "Perfect! Minimum moves." : "Tower moved in " + moves + "!", "good");
        oTitle.textContent = perfect ? "Perfect solution!" : "Tower moved!";
        oText.textContent = diskCount + " disks in " + moves + " moves (minimum " + min + ")." + (diskCount < MAX_DISKS ? " Next level adds a disk." : " That was the biggest tower. Legendary.");
        oStart.textContent = diskCount < MAX_DISKS ? "Next level" : "Play again";
        setTimeout(() => { if (done) overlay.hidden = false; }, 550);
      } else {
        setStatus(moves + " moves so far.", "");
      }
    }
    render();
  }

  resetButton.addEventListener("click", () => { window.GameSfx && GameSfx.play("click"); startLevel(diskCount); });
  oStart.addEventListener("click", () => {
    window.GameSfx && GameSfx.play("click");
    startLevel(diskCount < MAX_DISKS ? diskCount + 1 : 3);
  });
  window.GameSfx && GameSfx.bindButton(document.querySelector("[data-mute]"));
  buildUi();
  startLevel(3);
})();