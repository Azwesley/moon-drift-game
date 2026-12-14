(() => {
  "use strict";

  const byId = id => document.getElementById(id);
  const stage = byId("stage");
  const engine = window.MoonEngine;
  let scene;
  try {
    scene = window.MoonScene.create(byId("orbit"));
  } catch {
    byId("startupError").hidden = false;
    byId("start").disabled = true;
    return;
  }
  if (!engine) {
    byId("startupError").hidden = false;
    byId("start").disabled = true;
    return;
  }

  const ui = Object.fromEntries([
    "hud", "menu", "paused", "result", "controls", "distance", "cells", "speed", "rival",
    "rivalLabel", "rivalProgress", "menuTag", "menuCopy", "start", "pause", "resume", "back",
    "sound", "left", "right", "eventToast", "resultTag", "resultTitle", "resultScore", "resultNote", "resultCells",
    "resultClose", "resultBest", "copy", "share", "replay", "linkFallback", "linkText", "shareFeedback",
    "trackLabel"
  ].map(id => [id, byId(id)]));
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const params = new URLSearchParams(location.search);
  const date = new Date();
  const dayIndex = Math.floor((Date.now() + 8 * 60 * 60 * 1000) / 86400000);
  const dailySeed = Math.imul(dayIndex, 0x9e3779b1) >>> 0;
  const seedParam = params.get("seed");
  const hasTrack = typeof seedParam === "string" && /^\d{1,10}$/.test(seedParam) && Number(seedParam) <= 0xffffffff;
  const seed = hasTrack ? engine.normalizeSeed(seedParam) : dailySeed;
  const beat = hasTrack ? engine.normalizeBeat(params.get("beat")) : 0;
  const ghostParam = params.get("ghost") || "";
  const ghost = beat && ghostParam.length <= 5500 ? engine.decodeReplay(ghostParam) : null;
  const number = new Intl.NumberFormat("zh-CN");
  const key = "moon-drift-best-v1-" + seed;
  let run = freshRun();
  let endFrame = null;
  let shareUrl = "";
  let lastFrameTime = null;
  let lastPaint = -Infinity;
  let mode = "menu";
  let toastTimer;
  let audio;
  let soundOn = read("moon-drift-sound-v1") === "1";
  let lastTapAt = -Infinity;
  let generation = 0;

  function read(name) {
    try { return localStorage.getItem(name); } catch { return null; }
  }

  function write(name, value) {
    try { localStorage.setItem(name, value); } catch { /* Storage is optional. */ }
  }

  function freshRun() {
    return engine.create(seed, { beat, ghost });
  }

  function changeMode(next) {
    mode = next;
    stage.dataset.mode = next;
    ui.menu.hidden = next !== "menu";
    ui.paused.hidden = next !== "paused";
    ui.result.hidden = next !== "result";
    ui.hud.hidden = next !== "playing" && next !== "paused";
    ui.controls.hidden = next !== "playing";
    ui.pause.hidden = next !== "playing";
    if (next !== "playing") {
      clearTimeout(toastTimer);
      ui.eventToast.classList.remove("active");
    }
  }

  function audioReady() {
    if (!soundOn) return;
    try {
      const Context = window.AudioContext || window.webkitAudioContext;
      if (!Context) return;
      audio ||= new Context();
      if (audio.state === "suspended") audio.resume().catch(() => {});
    } catch { /* Keep the game playable without audio. */ }
  }

  function tone(pattern) {
    if (!soundOn || !audio || audio.state !== "running") return;
    const time = audio.currentTime;
    pattern.forEach(([frequency, offset, duration, volume, waveform]) => {
      const oscillator = audio.createOscillator();
      const gain = audio.createGain();
      oscillator.type = waveform || "sine";
      oscillator.frequency.value = frequency;
      gain.gain.setValueAtTime(0.001, time + offset);
      gain.gain.exponentialRampToValueAtTime(volume, time + offset + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.001, time + offset + duration);
      oscillator.connect(gain);
      gain.connect(audio.destination);
      oscillator.start(time + offset);
      oscillator.stop(time + offset + duration);
    });
  }

  function feedback(label) {
    ui.eventToast.textContent = label;
    ui.eventToast.classList.add("active");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => ui.eventToast.classList.remove("active"), 850);
  }

  function updateHud(frame) {
    ui.distance.textContent = number.format(frame.score);
    ui.cells.textContent = String(frame.cells);
    ui.speed.textContent = String(Math.round(frame.speed * 3.6));
    if (beat) {
      ui.rivalLabel.textContent = frame.score > beat ? "已超越好友" : "好友 " + number.format(beat) + " m";
      ui.rivalProgress.style.width = Math.min(100, 100 * frame.distance / beat).toFixed(1) + "%";
    }
  }

  function challengeUrl(frame) {
    const link = new URL(location.href);
    link.search = "";
    link.hash = "";
    link.searchParams.set("seed", String(seed));
    link.searchParams.set("beat", String(frame.score));
    const replay = run.exportReplay();
    if (replay && replay.length <= 5500) link.searchParams.set("ghost", replay);
    return link.href;
  }

  function start() {
    generation++;
    run = freshRun();
    run.start();
    endFrame = null;
    shareUrl = "";
    ui.linkFallback.hidden = true;
    ui.shareFeedback.textContent = "";
    ui.copy.firstElementChild.textContent = "复制好友挑战";
    lastFrameTime = null;
    audioReady();
    tone([[310, 0, .13, .045], [620, .085, .2, .052]]);
    changeMode("playing");
    updateHud(run.getFrame());
  }

  function pause() {
    if (run.pause()) {
      changeMode("paused");
      ui.resume.focus({ preventScroll: true });
    }
  }

  function resume() {
    if (run.resume()) {
      audioReady();
      lastFrameTime = null;
      changeMode("playing");
    }
  }

  function move(direction) {
    if (mode === "playing") run.move(direction);
  }

  function finish(frame) {
    endFrame = frame;
    shareUrl = challengeUrl(frame);
    const previousBest = Number(read(key)) || 0;
    const best = Math.max(frame.score, previousBest);
    if (best > previousBest) write(key, String(best));
    if (beat) {
      const difference = frame.score - beat;
      ui.resultTag.textContent = difference > 0 ? "超越好友" : difference === 0 ? "和好友打平" : "好友领先";
      ui.resultNote.textContent = difference > 0 ? "多跑了 " + number.format(difference) + " m。把这一局发回去。" :
        difference === 0 ? "两辆车停在了同一个距离。" : "还差 " + number.format(-difference) + " m 就追上好友。";
    } else {
      ui.resultTag.textContent = best > previousBest ? "赛道新纪录" : "本局成绩";
      ui.resultNote.textContent = "好友点开挑战，就能在同一条赛道遇见你的幽灵车。";
    }
    ui.resultScore.textContent = number.format(frame.score);
    ui.resultCells.textContent = frame.cells;
    ui.resultClose.textContent = frame.nearMisses;
    ui.resultBest.textContent = number.format(best);
    ui.linkText.value = shareUrl;
    changeMode("result");
    ui.resultTitle.focus({ preventScroll: true });
  }

  function handleEvents(events) {
    for (const event of events) {
      if (event.type === "cell") {
        feedback("能量加速 ϟ");
        tone([[485, 0, .11, .047], [732, .06, .16, .055], [970, .13, .21, .044]]);
      } else if (event.type === "near") {
        feedback("擦肩闪避");
        tone([[690, 0, .12, .028, "triangle"]]);
      } else if (event.type === "move") {
        tone([[110, 0, .09, .033, "triangle"]]);
      } else if (event.type === "win") {
        feedback("超越好友！");
        tone([[392, 0, .16, .04], [523, .1, .2, .045], [785, .2, .25, .048]]);
      } else if (event.type === "crash") {
        tone([[95, 0, .28, .10, "triangle"], [58, .04, .38, .072, "square"]]);
      }
    }
  }

  function animate(now) {
    requestAnimationFrame(animate);
    if (document.hidden) return;
    const delta = lastFrameTime === null ? 0 : (now - lastFrameTime) / 1000;
    lastFrameTime = now;
    const frame = mode === "playing" ? run.update(delta) : run.getFrame();
    if (mode === "playing") {
      handleEvents(run.drainEvents());
      updateHud(frame);
      if (frame.finished) finish(frame);
    }
    if (now - lastPaint < (mode === "playing" ? 14 : 33)) return;
    lastPaint = now;
    const preview = mode === "menu" && !reducedMotion.matches;
    scene.draw({
      ...frame,
      mode,
      time: preview ? now / 1000 : frame.time,
      shake: reducedMotion.matches || mode !== "playing" ? 0 : frame.shake
    });
  }

  function fallbackCopy(url) {
    ui.linkFallback.hidden = false;
    ui.linkText.value = url;
    ui.linkText.focus({ preventScroll: true });
    ui.linkText.select();
    ui.linkText.setSelectionRange(0, url.length);
    let copied = false;
    try { copied = document.execCommand("copy"); } catch { /* The selected link can be copied manually. */ }
    if (copied) ui.linkFallback.hidden = true;
    return copied;
  }

  async function copy() {
    if (!shareUrl) return;
    const pending = generation;
    const url = shareUrl;
    let copied = false;
    if (navigator.clipboard?.writeText) {
      try {
        await navigator.clipboard.writeText(url);
        copied = true;
      } catch { /* Fall back to the selectable link below. */ }
    }
    if (generation !== pending || mode !== "result") return;
    if (!copied) copied = fallbackCopy(url);
    ui.copy.firstElementChild.textContent = copied ? "再复制一次" : "复制好友挑战";
    ui.shareFeedback.textContent = copied ? "链接已复制。发给好友就能开始挑战。" : "已选中链接，可以长按或用键盘复制。";
    if (copied) ui.copy.focus({ preventScroll: true });
  }

  async function share() {
    if (!shareUrl || !endFrame) return;
    const pending = generation;
    try {
      await navigator.share({
        title: "月面急转",
        text: "我在月面急转跑了 " + number.format(endFrame.score) + " 米。来同一条赛道追我的幽灵车！",
        url: shareUrl
      });
    } catch (error) {
      if (error.name !== "AbortError" && pending === generation) await copy();
    }
  }

  function bindTurn(button, direction) {
    button.addEventListener("pointerdown", event => {
      if (event.button !== 0) return;
      event.preventDefault();
      move(direction);
    });
    button.addEventListener("click", event => {
      if (event.detail === 0) move(direction);
    });
  }

  ui.start.addEventListener("click", start);
  ui.replay.addEventListener("click", start);
  ui.pause.addEventListener("click", pause);
  ui.resume.addEventListener("click", resume);
  ui.back.addEventListener("click", () => {
    generation++;
    run = freshRun();
    changeMode("menu");
    ui.start.focus({ preventScroll: true });
  });
  ui.copy.addEventListener("click", copy);
  ui.share.addEventListener("click", share);
  ui.sound.addEventListener("click", () => {
    soundOn = !soundOn;
    write("moon-drift-sound-v1", soundOn ? "1" : "0");
    ui.sound.setAttribute("aria-pressed", String(soundOn));
    ui.sound.setAttribute("aria-label", soundOn ? "关闭音效" : "开启音效");
    audioReady();
  });
  bindTurn(ui.left, -1);
  bindTurn(ui.right, 1);

  stage.addEventListener("pointerdown", event => {
    if (mode !== "playing" || event.target !== byId("orbit") || event.button !== 0) return;
    if (event.pointerType === "touch") event.preventDefault();
    const now = performance.now();
    if (now - lastTapAt < 50) return;
    lastTapAt = now;
    const bounds = stage.getBoundingClientRect();
    move(event.clientX < bounds.left + bounds.width / 2 ? -1 : 1);
  });

  window.addEventListener("keydown", event => {
    if (event.altKey || event.ctrlKey || event.metaKey || event.target.tagName === "INPUT") return;
    if (event.code === "Escape" && (mode === "playing" || mode === "paused")) {
      event.preventDefault();
      if (!event.repeat) mode === "playing" ? pause() : resume();
    } else if (mode === "playing" && ["ArrowLeft", "ArrowRight", "KeyA", "KeyD"].includes(event.code)) {
      event.preventDefault();
      if (!event.repeat) move(["ArrowLeft", "KeyA"].includes(event.code) ? -1 : 1);
    }
  });

  document.addEventListener("visibilitychange", () => {
    lastFrameTime = null;
    if (document.hidden && mode === "playing") pause();
  });

  const dayLabel = new Intl.DateTimeFormat("zh-CN", { timeZone: "Asia/Shanghai", month: "numeric", day: "numeric" }).format(date);
  ui.trackLabel.textContent = hasTrack && seed !== dailySeed ? "分享赛道" : dayLabel + " · 今日赛道";
  if (beat) {
    ui.menuTag.textContent = "好友挑战 · " + number.format(beat) + " m";
    ui.menuCopy.textContent = ghost ? "好友的幽灵车已经在赛道上。超过 " + number.format(beat) + " m 就赢。" :
      "同一条月面赛道。超过 " + number.format(beat) + " m 就赢。";
    ui.start.firstElementChild.textContent = "接受挑战";
    ui.rival.hidden = false;
  }
  ui.share.hidden = typeof navigator.share !== "function";
  ui.sound.hidden = !(window.AudioContext || window.webkitAudioContext);
  ui.sound.setAttribute("aria-pressed", String(soundOn));
  ui.sound.setAttribute("aria-label", soundOn ? "关闭音效" : "开启音效");
  if (typeof ResizeObserver === "function") new ResizeObserver(() => scene.resize()).observe(stage);
  else window.addEventListener("resize", () => scene.resize());
  scene.resize();
  changeMode("menu");
  requestAnimationFrame(animate);
})();
