/* ==========================================================================
   AgrI — Public Showcase Interactive Controls
   Zero external dependencies. Progressive enhancement for:
   1. Opt-in Prairie Field ambient audio (muted/paused by default, WCAG 1.4.2)
   2. Cinema-graph reduced-motion auto-pause & manual toggle
   3. Stakeholder Lens tabs (roving tabindex, scroll fade, hidden="until-found")
   4. Interactive Anatomy bench mount (injected during build integration)
   ========================================================================== */

(function () {
  "use strict";

  var TRACKS = {
    wind: {
      label: "Canola & Wheat Wind",
      src: "./assets/audio/prairie-dawn-wind.mp3"
    },
    rain: {
      label: "Gentle Rain on Loam",
      src: "./assets/audio/prairie-gentle-rain.mp3"
    }
  };

  function initFieldAudio() {
    var audioEl = document.getElementById("field-audio-player");
    var toggleBtn = document.getElementById("field-audio-toggle");
    var statusText = document.getElementById("field-audio-status");
    var volumeSlider = document.getElementById("field-audio-volume");
    var trackButtons = Array.prototype.slice.call(
      document.querySelectorAll("[data-audio-track]")
    );

    if (!audioEl || !toggleBtn || !volumeSlider) return;

    var activeTrackKey = "wind";
    var isPlaying = false;
    var fadeTimer = null;
    var playbackSeq = 0;
    var targetVolume = Number(volumeSlider.value || 55) / 100;

    audioEl.volume = 0;
    audioEl.muted = true;

    function clearFade() {
      if (fadeTimer !== null) {
        window.clearInterval(fadeTimer);
        fadeTimer = null;
      }
    }

    function fadeVolumeTo(destVolume, seq, onDone) {
      clearFade();
      var startVolume = audioEl.volume;
      var steps = 12;
      var step = 0;
      fadeTimer = window.setInterval(function () {
        if (seq !== playbackSeq) {
          clearFade();
          return;
        }
        step += 1;
        var ratio = step / steps;
        var next = startVolume + (destVolume - startVolume) * ratio;
        audioEl.volume = Math.max(0, Math.min(1, next));
        if (step >= steps) {
          clearFade();
          if (typeof onDone === "function") onDone();
        }
      }, 28);
    }

    function updateUiState() {
      toggleBtn.setAttribute("aria-pressed", isPlaying ? "true" : "false");
      var labelSpan = toggleBtn.querySelector("[data-audio-toggle-label]");
      if (labelSpan) {
        labelSpan.textContent = isPlaying
          ? "Pause Prairie Field"
          : "Listen to the Prairie Field";
      }
      if (statusText) {
        statusText.textContent = isPlaying
          ? "Playing: " + TRACKS[activeTrackKey].label
          : "Muted by default · Click to listen";
      }
      trackButtons.forEach(function (btn) {
        var isCurrent = btn.getAttribute("data-audio-track") === activeTrackKey;
        btn.setAttribute("aria-pressed", isCurrent ? "true" : "false");
      });
    }

    function playActiveTrack() {
      var track = TRACKS[activeTrackKey];
      if (!track) return;
      playbackSeq += 1;
      var seq = playbackSeq;
      clearFade();
      if (audioEl.getAttribute("src") !== track.src) {
        audioEl.setAttribute("src", track.src);
      }
      audioEl.muted = false;
      audioEl.volume = 0;
      isPlaying = true;
      updateUiState();
      var playPromise = audioEl.play();
      if (playPromise && typeof playPromise.then === "function") {
        playPromise
          .then(function () {
            if (seq !== playbackSeq) return;
            isPlaying = true;
            fadeVolumeTo(targetVolume, seq);
            updateUiState();
          })
          .catch(function () {
            if (seq !== playbackSeq) return;
            isPlaying = false;
            audioEl.muted = true;
            updateUiState();
          });
      } else {
        fadeVolumeTo(targetVolume, seq);
      }
    }

    function pauseAudio() {
      playbackSeq += 1;
      var seq = playbackSeq;
      isPlaying = false;
      updateUiState();
      fadeVolumeTo(0, seq, function () {
        if (seq !== playbackSeq) return;
        audioEl.pause();
        audioEl.muted = true;
      });
    }

    toggleBtn.addEventListener("click", function () {
      if (isPlaying) {
        pauseAudio();
      } else {
        playActiveTrack();
      }
    });

    trackButtons.forEach(function (btn) {
      btn.addEventListener("click", function () {
        var nextKey = btn.getAttribute("data-audio-track");
        if (!nextKey || !TRACKS[nextKey] || nextKey === activeTrackKey) return;
        activeTrackKey = nextKey;
        if (isPlaying) {
          playbackSeq += 1;
          var seq = playbackSeq;
          updateUiState();
          fadeVolumeTo(0, seq, function () {
            if (seq !== playbackSeq) return;
            audioEl.setAttribute("src", TRACKS[activeTrackKey].src);
            playActiveTrack();
          });
        } else {
          audioEl.setAttribute("src", TRACKS[activeTrackKey].src);
          updateUiState();
        }
      });
    });

    volumeSlider.addEventListener("input", function () {
      targetVolume = Math.max(0, Math.min(1, Number(volumeSlider.value) / 100));
      if (isPlaying) {
        clearFade();
        audioEl.volume = targetVolume;
      }
    });

    updateUiState();
  }

  function initReducedMotionVideos() {
    var motionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
    var videos = Array.prototype.slice.call(
      document.querySelectorAll("video[data-cinemagraph]")
    );

    videos.forEach(function (video) {
      var wrapper = video.closest("[data-video-wrap]");
      var toggleBtn = wrapper
        ? wrapper.querySelector("[data-video-toggle]")
        : null;

      function syncVideoMotion() {
        var reduce = motionQuery.matches;
        if (reduce) {
          video.pause();
          if (toggleBtn) {
            toggleBtn.setAttribute("aria-pressed", "false");
            toggleBtn.textContent = "Play field motion";
          }
        } else if (video.dataset.userPaused !== "true") {
          var p = video.play();
          if (p && typeof p.catch === "function") p.catch(function () {});
          if (toggleBtn) {
            toggleBtn.setAttribute("aria-pressed", "true");
            toggleBtn.textContent = "Pause field motion";
          }
        }
      }

      if (toggleBtn) {
        toggleBtn.addEventListener("click", function () {
          if (video.paused) {
            video.dataset.userPaused = "false";
            var p = video.play();
            if (p && typeof p.catch === "function") p.catch(function () {});
            toggleBtn.setAttribute("aria-pressed", "true");
            toggleBtn.textContent = "Pause field motion";
          } else {
            video.dataset.userPaused = "true";
            video.pause();
            toggleBtn.setAttribute("aria-pressed", "false");
            toggleBtn.textContent = "Play field motion";
          }
        });
      }

      syncVideoMotion();
      if (typeof motionQuery.addEventListener === "function") {
        motionQuery.addEventListener("change", syncVideoMotion);
      }
    });
  }

  function initStakeholderTabs() {
    var tablist = document.querySelector('[role="tablist"][data-lens-tablist]');
    if (!tablist) return;

    var tabs = Array.prototype.slice.call(
      tablist.querySelectorAll('[role="tab"]')
    );
    var panels = Array.prototype.slice.call(
      document.querySelectorAll('[role="tabpanel"][data-lens-panel]')
    );
    if (!tabs.length || !panels.length) return;

    var supportsUntilFound = "onbeforematch" in document.documentElement;

    function setPanelHidden(panel, shouldHide) {
      if (shouldHide) {
        if (supportsUntilFound) {
          panel.setAttribute("hidden", "until-found");
        } else {
          panel.setAttribute("hidden", "");
        }
      } else {
        panel.removeAttribute("hidden");
      }
    }

    function activateTab(nextTab, moveFocus) {
      var targetId = nextTab.getAttribute("aria-controls");
      tabs.forEach(function (tab) {
        var selected = tab === nextTab;
        tab.setAttribute("aria-selected", selected ? "true" : "false");
        tab.setAttribute("tabindex", selected ? "0" : "-1");
      });
      panels.forEach(function (panel) {
        var isTarget = panel.id === targetId;
        setPanelHidden(panel, !isTarget);
      });
      if (moveFocus) {
        nextTab.focus();
      }
      if (typeof nextTab.scrollIntoView === "function") {
        nextTab.scrollIntoView({
          behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches
            ? "auto"
            : "smooth",
          block: "nearest",
          inline: "nearest"
        });
      }
    }

    tabs.forEach(function (tab, index) {
      tab.addEventListener("click", function () {
        activateTab(tab, false);
      });

      tab.addEventListener("keydown", function (event) {
        var nextIndex = null;
        if (event.key === "ArrowRight") {
          nextIndex = (index + 1) % tabs.length;
        } else if (event.key === "ArrowLeft") {
          nextIndex = (index - 1 + tabs.length) % tabs.length;
        } else if (event.key === "Home") {
          nextIndex = 0;
        } else if (event.key === "End") {
          nextIndex = tabs.length - 1;
        }
        if (nextIndex !== null) {
          event.preventDefault();
          activateTab(tabs[nextIndex], true);
        }
      });
    });

    // hidden="until-found" + beforematch sync (with Safari fallback above)
    panels.forEach(function (panel) {
      panel.addEventListener("beforematch", function () {
        var matchingTab = tabs.find(function (tab) {
          return tab.getAttribute("aria-controls") === panel.id;
        });
        if (matchingTab) {
          activateTab(matchingTab, false);
        }
      });
    });

    // Horizontal scroll edge fade on tablist
    function updateTablistFade() {
      var maxScroll = tablist.scrollWidth - tablist.clientWidth;
      if (maxScroll <= 2) {
        tablist.style.setProperty("--fade-start", "0%");
        tablist.style.setProperty("--fade-end", "100%");
        return;
      }
      var left = tablist.scrollLeft;
      tablist.style.setProperty("--fade-start", left > 4 ? "6%" : "0%");
      tablist.style.setProperty(
        "--fade-end",
        left < maxScroll - 4 ? "94%" : "100%"
      );
    }

    tablist.addEventListener("scroll", updateTablistFade, { passive: true });
    window.addEventListener("resize", updateTablistFade, { passive: true });
    updateTablistFade();

    // Initialize default state cleanly for Safari or browsers without until-found
    var initiallySelected =
      tabs.find(function (t) {
        return t.getAttribute("aria-selected") === "true";
      }) || tabs[0];
    activateTab(initiallySelected, false);
  }

  document.addEventListener("DOMContentLoaded", function () {
    initFieldAudio();
    initReducedMotionVideos();
    initStakeholderTabs();
  });
})();

/* Anatomy Isometric Bench Controller */
(() => {
  const P = {"origin":[340,218.19253776515754],"scale":1.1893826342000224,"azimuth":42,"elevation":31};
  const DEG = Math.PI / 180;
  const RADIANS = Math.PI / 180;
  const UNIT = Math.sqrt(1.6);
  const cam = (() => {
    const a = P.azimuth * RADIANS;
    const e = P.elevation * RADIANS;
    return { sinA: Math.sin(a), cosA: Math.cos(a), sinE: Math.sin(e), cosE: Math.cos(e), k: P.scale * UNIT };
  })();
  const iso = ([x, y, z]) => [
    P.origin[0] + (x * cam.sinA - y * cam.cosA) * cam.k,
    P.origin[1] + ((x * cam.cosA + y * cam.sinA) * cam.sinE - z * cam.cosE) * cam.k,
  ];
  const tenth = (v) => {
    const t = (Math.round(v * 10) / 10).toFixed(1).replace(/\.0$/, "");
    return t === "-0" ? "0" : t;
  };
  const fine = (v) => Math.round(v * 100) / 100;
  const pathOf = (pts, closed = false) =>
    pts.length ? pts.map(([x, y], i) => (i ? "L" : "M") + tenth(x) + " " + tenth(y)).join("") + (closed ? "Z" : "") : "";
  const lineOnTop = (a, b, z) => pathOf([iso([a[0], a[1], z]), iso([b[0], b[1], z])]);
  const segment = (a, b) => pathOf([iso(a), iso(b)]);
  const axisVec = ([dx, dy, dz]) => {
    const o = iso([0, 0, 0]);
    const m = iso([dx, dy, dz]);
    return [m[0] - o[0], m[1] - o[1]];
  };
  const holdStill = (el, [dx, dy]) => {
    if (!el) return;
    const txt = dx || dy ? "translate(" + (-dx) + " " + (-dy) + ")" : "";
    el.querySelectorAll("[data-hold]").forEach((n) => (txt ? n.setAttribute("transform", txt) : n.removeAttribute("transform")));
  };
  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

  const PROBE_STROKE = 14;
  const VANE_C = [-74,-50];
  const VANE_TOP_Z = 71;
  const DIAL_C = [2,-12];
  const DIAL_R = 19.5;
  const DIAL_TOP = 63.5;
  const KNOB_SPREAD = [-10,20];
  const KNOB_DRYNESS = [22,20];
  const LOCKBOX_TOP = 44;
  const LEVER_Y = -4;
  const LEVER_Z = 37;
  const LEVER_REST_X = 119;
  const LEVER_PULL_X = 7;
  const TRAY_STROKE = 26;

  function coilPaths(from, to, center, radius, turns) {
    const count = Math.max(1, Math.round(turns * 16));
    const back = [], front = [];
    let run = [], near = null;
    for (let i = 0; i <= count; i++) {
      const s = i / count;
      const a = s * turns * Math.PI * 2;
      const pt = [from + (to - from) * s, center[0] + radius * Math.cos(a), center[1] + radius * Math.sin(a)];
      const depth = (Math.cos(a) * cam.sinA) * cam.cosE + Math.sin(a) * cam.sinE;
      const facing = depth > 0;
      const fl = iso(pt);
      if (near === null) near = facing;
      if (facing !== near) {
        run.push(fl);
        (near ? front : back).push(pathOf(run));
        run = [fl];
        near = facing;
        continue;
      }
      run.push(fl);
    }
    if (run.length > 1) (near ? front : back).push(pathOf(run));
    return { back: back.join(""), front: front.join("") };
  }

  function renderLeverInner(leverEl, coilBackEl, coilFrontEl, gateShare) {
    const shiftX = LEVER_PULL_X * gateShare;
    const c = coilPaths(109.2, LEVER_REST_X - 2.8 + shiftX, [LEVER_Y, LEVER_Z], 2.5, 4.5);
    if (coilBackEl) {
      const p = coilBackEl.querySelector("path.iso-line");
      if (p) p.setAttribute("d", c.back);
    }
    if (coilFrontEl) {
      const p = coilFrontEl.querySelector("path.iso-line");
      if (p) p.setAttribute("d", c.front);
    }
    if (!leverEl) return;
    const [dx, dy] = axisVec([shiftX, 0, 0]);
    leverEl.setAttribute("transform", "translate(" + fine(dx) + " " + fine(dy) + ")");
    holdStill(leverEl, [dx, dy]);
    const solids = leverEl.querySelectorAll("g.iso-solid");
    if (solids.length >= 2) {
      if (gateShare > 0.5) solids[1].setAttribute("data-lit", "");
      else solids[1].removeAttribute("data-lit");
    }
  }

  function initRoot(root) {
    if (!root || root.dataset.anatomyInit === "1") return;
    root.dataset.anatomyInit = "1";

    const svg = root.querySelector("svg.iso-svg");
    const stage = root.querySelector(".iso-stage") || svg;
    const readoutEl = root.querySelector("[data-readout]");
    const probeEl = svg?.querySelector('[data-part="probe-rod"]');
    const vaneEl = svg?.querySelector('[data-part="wind-vane"]');
    const linkPinEl = svg?.querySelector('[data-part="link-pin"]');
    const knobSpreadEl = svg?.querySelector('[data-part="knob-spread"]');
    const knobDrynessEl = svg?.querySelector('[data-part="knob-dryness"]');
    const sectorEl = svg?.querySelector('[data-part="uncertainty-sector"]');
    const needleEl = svg?.querySelector('[data-part="dial-needle"]');
    const leverEl = svg?.querySelector('[data-part="gate-lever"]');
    const coilBackEl = svg?.querySelector('[data-part="gate-coil-back"]');
    const coilFrontEl = svg?.querySelector('[data-part="gate-coil-front-wrap"]');
    const trayEl = svg?.querySelector('[data-part="brief-tray"]');

    const spreadInput = root.querySelector('[data-anatomy-control="spread"]');
    const drynessInput = root.querySelector('[data-anatomy-control="dryness"]');
    const linkBtn = root.querySelector('[data-anatomy-control="link"]');
    const gateBtn = root.querySelector('[data-anatomy-control="gate"]');

    const still = window.matchMedia("(prefers-reduced-motion: reduce)");
    let visible = true;
    let contentHidden = false;
    let touring = !still.matches;
    let clock = 0;
    let frame = 0;
    let last = 0;
    let idleTimer = 0;

    const target = { spread: 12, dryness: 38, link: 0, gate: 0 };
    const state = { spread: 12, dryness: 38, link: 0, gate: 0, vaneDeg: -25, gateVel: 0 };

    function sectorD(centerDeg, spreadDeg) {
      const [cx, cy] = DIAL_C;
      const rIn = 2.4, rOut = DIAL_R - 3.2, steps = 18;
      const a0 = (centerDeg - spreadDeg) * DEG, a1 = (centerDeg + spreadDeg) * DEG;
      const pts = [];
      for (let i = 0; i <= steps; i++) {
        const a = a0 + ((a1 - a0) * i) / steps;
        pts.push(iso([cx + Math.sin(a) * rOut, cy - Math.cos(a) * rOut, DIAL_TOP + 0.1]));
      }
      for (let i = steps; i >= 0; i--) {
        const a = a0 + ((a1 - a0) * i) / steps;
        pts.push(iso([cx + Math.sin(a) * rIn, cy - Math.cos(a) * rIn, DIAL_TOP + 0.1]));
      }
      return pathOf(pts, true);
    }

    function needleD(deg) {
      const [cx, cy] = DIAL_C;
      const a = deg * DEG;
      return lineOnTop(
        [cx - Math.sin(a) * 3.4, cy + Math.cos(a) * 3.4],
        [cx + Math.sin(a) * (DIAL_R - 3.8), cy - Math.cos(a) * (DIAL_R - 3.8)],
        DIAL_TOP + 0.25,
      );
    }

    function updateVane(deg) {
      if (!vaneEl) return;
      const rad = deg * DEG;
      const cx = VANE_C[0], cy = VANE_C[1];
      const dx = Math.cos(rad), dy = Math.sin(rad);
      const nose = [cx + dx * 10, cy + dy * 10, VANE_TOP_Z];
      const tail = [cx - dx * 12, cy - dy * 12, VANE_TOP_Z];
      const finTop = [cx - dx * 12, cy - dy * 12, VANE_TOP_Z + 5.5];
      const finIn = [cx - dx * 6, cy - dy * 6, VANE_TOP_Z];
      const finInTop = [cx - dx * 6, cy - dy * 6, VANE_TOP_Z + 3.2];
      const finD = pathOf([tail, finTop, finInTop, finIn].map(iso), true);
      const paths = vaneEl.querySelectorAll("path");
      const dots = vaneEl.querySelectorAll("circle");
      const len = paths.length;
      if (len >= 3) {
        paths[len - 3].setAttribute("d", finD);
        paths[len - 2].setAttribute("d", finD);
        paths[len - 1].setAttribute("d", segment(nose, tail));
      }
      if (dots.length >= 1) {
        const nIso = iso(nose);
        dots[0].setAttribute("cx", tenth(nIso[0]));
        dots[0].setAttribute("cy", tenth(nIso[1]));
      }
    }

    function draw() {
      const vwc = 40 - (state.dryness / 100) * 26;
      const effectiveSpread = Math.max(2.5, state.spread - state.link * 2.5);
      const probeDz = clamp(((vwc - 14) / 26) * PROBE_STROKE, 0, PROBE_STROKE);
      if (probeEl) {
        const [dx, dy] = axisVec([0, 0, probeDz]);
        probeEl.setAttribute("transform", "translate(" + fine(dx) + " " + fine(dy) + ")");
        holdStill(probeEl, [dx, dy]);
      }

      const dialDeg = -120 + (state.dryness / 100) * 240;
      const sectorHalfDeg = (effectiveSpread / 24) * 44;
      if (sectorEl) sectorEl.setAttribute("d", sectorD(dialDeg, sectorHalfDeg));
      if (needleEl) needleEl.setAttribute("d", needleD(dialDeg));

      if (knobSpreadEl) {
        const deg = -90 + ((state.spread - 4) / 20) * 180;
        knobSpreadEl.setAttribute("d", lineOnTop(KNOB_SPREAD, [KNOB_SPREAD[0] + Math.cos(deg * DEG) * 5.0, KNOB_SPREAD[1] + Math.sin(deg * DEG) * 5.0], LOCKBOX_TOP + 7.2));
      }
      if (knobDrynessEl) {
        const deg = -90 + (state.dryness / 100) * 180;
        knobDrynessEl.setAttribute("d", lineOnTop(KNOB_DRYNESS, [KNOB_DRYNESS[0] + Math.cos(deg * DEG) * 5.0, KNOB_DRYNESS[1] + Math.sin(deg * DEG) * 5.0], LOCKBOX_TOP + 7.2));
      }

      if (linkPinEl) {
        const [lx, ly] = axisVec([0, 0, state.link * 4.5]);
        linkPinEl.setAttribute("transform", "translate(" + fine(lx) + " " + fine(ly) + ")");
        const solid = linkPinEl.querySelector(".iso-solid");
        if (solid) {
          if (state.link > 0.5) solid.setAttribute("data-lit", "");
          else solid.removeAttribute("data-lit");
        }
      }

      updateVane(state.vaneDeg);
      renderLeverInner(leverEl, coilBackEl, coilFrontEl, state.gate);
      if (trayEl) {
        const [tx, ty] = axisVec([0, TRAY_STROKE * state.gate, 0]);
        trayEl.setAttribute("transform", "translate(" + fine(tx) + " " + fine(ty) + ")");
        holdStill(trayEl, [tx, ty]);
      }

      const linkWord = state.link > 0.5 ? "synced" : "local-only";
      const gateWord = state.gate > 0.5 ? "brief open" : "locked";
      const text = vwc.toFixed(0) + "% VWC ±" + effectiveSpread.toFixed(0) + "% · " + linkWord + " · " + gateWord;
      if (readoutEl && readoutEl.textContent !== text) readoutEl.textContent = text;
    }

    function syncAriaAndControls() {
      if (spreadInput && Number(spreadInput.value) !== target.spread) spreadInput.value = String(target.spread);
      if (drynessInput && Number(drynessInput.value) !== target.dryness) drynessInput.value = String(target.dryness);
      if (linkBtn) {
        linkBtn.setAttribute("aria-pressed", target.link > 0.5 ? "true" : "false");
        const label = linkBtn.querySelector("[data-control-label]");
        if (label) label.textContent = target.link > 0.5 ? "Rural Link: Synced" : "Rural Link: Offline (Local Only)";
      }
      if (gateBtn) {
        gateBtn.setAttribute("aria-pressed", target.gate > 0.5 ? "true" : "false");
        const label = gateBtn.querySelector("[data-control-label]");
        if (label) label.textContent = target.gate > 0.5 ? "Brief Gate: Pulled (7-Day Brief Open)" : "Pull Farmer Advisor Gate";
      }
      if (stage) {
        const vwc = 40 - (target.dryness / 100) * 26;
        stage.setAttribute("aria-valuenow", String(Math.round(target.dryness)));
        stage.setAttribute(
          "aria-valuetext",
          "Estimated moisture " + vwc.toFixed(0) + " percent, uncertainty spread " + target.spread + " percent, link " + (target.link > 0.5 ? "synced" : "offline local only") + ", advisor gate " + (target.gate > 0.5 ? "open" : "closed"),
        );
      }
    }

    function tourAt(t) {
      const cycle = t % 12;
      if (cycle < 4) {
        target.dryness = 26 + 40 * (0.5 - 0.5 * Math.cos((cycle / 4) * Math.PI));
        target.spread = 10;
        target.link = 0;
        target.gate = 0;
      } else if (cycle < 8) {
        target.dryness = 66;
        target.spread = 8 + 14 * (0.5 - 0.5 * Math.cos(((cycle - 4) / 4) * Math.PI));
        target.link = cycle > 6 ? 1 : 0;
        target.gate = 0;
      } else {
        target.dryness = 54;
        target.spread = 10;
        target.link = 1;
        target.gate = cycle < 11 ? 1 : 0;
      }
    }

    function tick(now) {
      const dt = last ? Math.min((now - last) / 1000, 1 / 30) : 1 / 60;
      last = now;
      const calm = still.matches;

      if (touring && !calm) {
        clock += dt;
        tourAt(clock);
      }

      const follow = (cur, tgt, tau) => {
        if (calm) return tgt;
        const next = cur + (tgt - cur) * (1 - Math.exp(-dt / tau));
        return Math.abs(tgt - next) < 0.01 ? tgt : next;
      };

      state.spread = follow(state.spread, target.spread, 0.22);
      state.dryness = follow(state.dryness, target.dryness, 0.26);
      state.link = follow(state.link, target.link, 0.16);

      if (calm) {
        state.gate = target.gate;
        state.gateVel = 0;
      } else {
        const stiff = 160, damp = 18;
        for (let i = 0; i < 4; i++) {
          const acc = (target.gate - state.gate) * stiff - state.gateVel * damp;
          state.gateVel += (acc * dt) / 4;
          state.gate += (state.gateVel * dt) / 4;
        }
        if (Math.abs(target.gate - state.gate) < 0.002 && Math.abs(state.gateVel) < 0.002) {
          state.gate = target.gate;
          state.gateVel = 0;
        }
      }

      const wantVane = -30 + state.dryness * 1.4 + (touring ? Math.sin(clock * 1.5) * 14 : 0);
      state.vaneDeg = follow(state.vaneDeg, wantVane, 0.35);

      draw();

      const settled =
        !touring &&
        state.spread === target.spread &&
        state.dryness === target.dryness &&
        state.link === target.link &&
        state.gate === target.gate &&
        state.gateVel === 0 &&
        state.vaneDeg === wantVane;

      frame = visible && !contentHidden && !settled ? requestAnimationFrame(tick) : 0;
    }

    function run() {
      if (!frame && visible && !contentHidden) {
        last = 0;
        frame = requestAnimationFrame(tick);
      }
    }

    function userAct(fn) {
      touring = false;
      fn();
      syncAriaAndControls();
      if (still.matches) {
        state.spread = target.spread;
        state.dryness = target.dryness;
        state.link = target.link;
        state.gate = target.gate;
        state.gateVel = 0;
        draw();
      } else {
        run();
      }
      clearTimeout(idleTimer);
      idleTimer = setTimeout(() => {
        if (!still.matches && visible && !contentHidden) {
          touring = true;
          clock = 0;
          run();
        }
      }, 4200);
    }

    if (spreadInput) {
      spreadInput.addEventListener("input", () => userAct(() => { target.spread = clamp(Number(spreadInput.value), 4, 24); }));
    }
    if (drynessInput) {
      drynessInput.addEventListener("input", () => userAct(() => { target.dryness = clamp(Number(drynessInput.value), 0, 100); }));
    }
    if (linkBtn) {
      linkBtn.addEventListener("click", () => userAct(() => { target.link = target.link > 0.5 ? 0 : 1; }));
    }
    if (gateBtn) {
      gateBtn.addEventListener("click", () => userAct(() => { target.gate = target.gate > 0.5 ? 0 : 1; }));
    }

    if (stage) {
      stage.addEventListener("keydown", (e) => {
        if (e.key === "ArrowRight" || e.key === "ArrowUp") {
          e.preventDefault();
          userAct(() => { target.dryness = clamp(target.dryness + (e.shiftKey ? 15 : 5), 0, 100); });
        } else if (e.key === "ArrowLeft" || e.key === "ArrowDown") {
          e.preventDefault();
          userAct(() => { target.dryness = clamp(target.dryness - (e.shiftKey ? 15 : 5), 0, 100); });
        } else if (e.key === " " || e.key === "Enter") {
          e.preventDefault();
          userAct(() => { target.gate = target.gate > 0.5 ? 0 : 1; });
        } else if (e.key === "Escape") {
          e.preventDefault();
          userAct(() => { target.spread = 12; target.dryness = 38; target.link = 0; target.gate = 0; });
        }
      });
      stage.addEventListener("pointerdown", () => {
        userAct(() => { target.gate = target.gate > 0.5 ? 0 : 1; });
      });
    }

    if ("IntersectionObserver" in window) {
      new IntersectionObserver(
        (entries) => {
          visible = entries[entries.length - 1].isIntersecting;
          if (visible && !contentHidden) run();
        },
        { rootMargin: "120px 0px" },
      ).observe(root);
    }

    root.addEventListener("contentvisibilityautostatechange", (e) => {
      contentHidden = Boolean(e.skipped);
      if (!contentHidden && visible) run();
    });

    still.addEventListener("change", () => {
      if (still.matches) {
        touring = false;
        state.spread = target.spread;
        state.dryness = target.dryness;
        state.link = target.link;
        state.gate = target.gate;
        state.gateVel = 0;
        draw();
      } else {
        run();
      }
    });

    syncAriaAndControls();
    draw();
    if (!still.matches) run();
  }

  function boot() {
    document.querySelectorAll("[data-anatomy-bench]").forEach(initRoot);
  }
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot, { once: true });
  } else {
    boot();
  }
})();
