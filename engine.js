(function (global) {
  "use strict";

  const STEP = 1 / 120;
  const VIEW_DISTANCE = 260;
  const REPLAY_INTERVAL = 3;
  const REPLAY_SAMPLE_LIMIT = 12000;
  const REPLAY_PREFIX = "1";
  const ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
  const DEFAULT_SEED = 104729;
  const MAX_CHALLENGE_SCORE = 9_999_999;
  const LANES = [-1, 0, 1];
  const CELL_DURATION = 1.4;

  function normalizeSeed(seed) {
    if (seed === null || seed === undefined || seed === "") return DEFAULT_SEED;
    const value = Number(seed);
    return Number.isInteger(value) && value >= 0 && value <= 0xffffffff ? value >>> 0 : DEFAULT_SEED;
  }

  function normalizeBeat(beat) {
    const value = Number(beat);
    return Number.isInteger(value) && value > 0 && value <= MAX_CHALLENGE_SCORE ? value : 0;
  }

  function makeRandom(seed) {
    let state = seed >>> 0;
    return function random() {
      state = (state + 0x6d2b79f5) >>> 0;
      let value = state;
      value = Math.imul(value ^ (value >>> 15), value | 1);
      value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
      return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
    };
  }

  function replayValue(x) {
    return Math.max(0, Math.min(6, Math.round((x + 1) * 3)));
  }

  function encodeReplay(samples) {
    if (!samples || !samples.length) return "";
    let encoded = REPLAY_PREFIX;
    let packed = 0;
    let count = 0;
    for (const sample of samples) {
      if (count === 0) {
        packed = sample << 3;
        count = 1;
      } else {
        encoded += ALPHABET[packed | sample];
        count = 0;
      }
    }
    if (count) encoded += ALPHABET[packed | 7];
    return encoded;
  }

  function decodeReplay(encoded) {
    if (typeof encoded !== "string" || encoded.length < 2 ||
        encoded.length > 1 + Math.ceil(REPLAY_SAMPLE_LIMIT / 2) || encoded[0] !== REPLAY_PREFIX) return null;
    const samples = [];
    for (let i = 1; i < encoded.length; i++) {
      const byte = ALPHABET.indexOf(encoded[i]);
      if (byte < 0 || (byte >> 3) === 7 || ((byte & 7) === 7 && i !== encoded.length - 1)) return null;
      samples.push(byte >> 3);
      if ((byte & 7) !== 7) samples.push(byte & 7);
    }
    return samples.length <= REPLAY_SAMPLE_LIMIT ? samples : null;
  }

  function ease(progress) {
    return progress * progress * (3 - 2 * progress);
  }

  function create(seed, options = {}) {
    const courseSeed = normalizeSeed(seed);
    const beat = normalizeBeat(options.beat);
    const replay = typeof options.ghost === "string" ? decodeReplay(options.ghost) : options.ghost;
    const ghostSamples = Array.isArray(replay) ? replay : null;
    const random = makeRandom(courseSeed);
    const rows = [];
    const samples = [replayValue(0)];
    let visibleObstacles = [];
    let events = [];
    let eventId = 0;
    let mode = "menu";
    let cause = null;
    let distance = 0;
    let elapsed = 0;
    let speed = 26;
    let lane = 0;
    let x = 0;
    let laneFrom = 0;
    let transitionTime = 0.24;
    let steer = 0;
    let accumulator = 0;
    let boostTime = 0;
    let justHit = 0;
    let nearMisses = 0;
    let cells = 0;
    let passed = 0;
    let chase = false;
    let nextSampleDistance = REPLAY_INTERVAL;
    let rowNumber = 0;
    let lastRowZ = 0;
    let lastSafeLane = 1;
    let previousDouble = false;

    function emit(type, extras = {}) {
      events.push({ id: ++eventId, type, ...extras });
      if (events.length > 32) events.shift();
    }

    function makeObstacle(z, obstacleLane, kind) {
      return { z, lane: obstacleLane, kind, taken: false };
    }

    function addRow() {
      let z;
      const obstacles = [];
      if (rowNumber === 0) {
        z = 68;
        obstacles.push(makeObstacle(z, 0, "gate"), makeObstacle(z, 1, "cell"));
      } else if (rowNumber === 1) {
        z = 113;
        obstacles.push(makeObstacle(z, 1, "rock"), makeObstacle(z, 0, "cell"));
        lastSafeLane = 0;
      } else if (rowNumber === 2) {
        z = 157;
        obstacles.push(makeObstacle(z, 0, "rock"), makeObstacle(z, -1, "cell"));
        lastSafeLane = -1;
      } else {
        const difficulty = Math.min(1, lastRowZ / 1700);
        const minimumSpacing = 48 - 16 * difficulty;
        z = lastRowZ + minimumSpacing + Math.round(random() * (17 - 7 * difficulty));
        const useDouble = !previousDouble && random() < 0.26 + difficulty * 0.35;
        let safeLane = LANES[Math.floor(random() * LANES.length)];
        if (safeLane === -lastSafeLane && lastSafeLane !== 0 && z - lastRowZ < 39) safeLane = 0;
        const unsafeLanes = LANES.filter(candidate => candidate !== safeLane);
        if (useDouble) {
          obstacles.push(...unsafeLanes.map(candidate => makeObstacle(z, candidate, "gate")));
        } else {
          const blockedLane = unsafeLanes[Math.floor(random() * unsafeLanes.length)];
          obstacles.push(makeObstacle(z, blockedLane, random() < 0.55 ? "rock" : "gate"));
        }
        if (random() < 0.56) obstacles.push(makeObstacle(z, safeLane, "cell"));
        previousDouble = useDouble;
        lastSafeLane = safeLane;
      }
      rows.push({ z, obstacles, handled: false });
      lastRowZ = z;
      rowNumber++;
    }

    function updateVisible() {
      while (lastRowZ - distance < VIEW_DISTANCE) addRow();
      while (rows.length && rows[0].z < distance - 20) rows.shift();
      visibleObstacles = rows.flatMap(row => row.obstacles);
    }

    function replayPosition() {
      if (!ghostSamples || !ghostSamples.length || (beat && distance > beat + 1)) return null;
      const cursor = distance / REPLAY_INTERVAL;
      const index = Math.floor(cursor);
      if (index >= ghostSamples.length) return null;
      const nextIndex = Math.min(index + 1, ghostSamples.length - 1);
      const first = ghostSamples[index];
      return (first + (ghostSamples[nextIndex] - first) * (cursor - index)) / 3 - 1;
    }

    function step(dt) {
      const previousDistance = distance;
      const previousX = x;
      elapsed += dt;
      boostTime = Math.max(0, boostTime - dt);
      justHit = Math.max(0, justHit - dt * 2);
      transitionTime += dt;
      x = laneFrom + (lane - laneFrom) * ease(Math.min(1, transitionTime / 0.24));
      steer += ((x - previousX) / dt * 0.18 - steer) * 0.23;
      speed = Math.min(73, 26 + distance * 0.031) + (boostTime > 0 ? 8 * Math.min(1, boostTime * 2) : 0);
      distance += speed * dt;

      for (const row of rows) {
        if (row.handled || row.z - 1.5 > distance) continue;
        row.handled = true;
        const alignment = Math.min(1, Math.max(0, (row.z - 1.5 - previousDistance) / (distance - previousDistance)));
        const xAtRow = previousX + (x - previousX) * alignment;
        for (const obstacle of row.obstacles) {
          if (obstacle.kind === "cell") continue;
          const gap = Math.abs(xAtRow - obstacle.lane);
          const radius = obstacle.kind === "gate" ? 0.53 : 0.47;
          if (gap < radius) {
            distance = row.z - 1.5;
            x = xAtRow;
            justHit = 1;
            cause = obstacle.kind;
            mode = "result";
            emit("crash", { kind: cause, distance, lane: obstacle.lane });
            break;
          }
          if (gap < radius + 0.26) {
            nearMisses++;
            emit("near", { distance: row.z, lane: obstacle.lane });
          }
        }
        if (mode === "result") break;
        passed++;
        for (const obstacle of row.obstacles) {
          if (obstacle.kind === "cell" && Math.abs(xAtRow - obstacle.lane) < 0.45) {
            obstacle.taken = true;
            cells++;
            boostTime = CELL_DURATION;
            emit("cell", { distance: row.z, lane: obstacle.lane });
          }
        }
      }

      if (beat && distance >= beat + 1 && !chase) {
        chase = true;
        emit("win", { beat });
      }
      while (distance >= nextSampleDistance && samples.length < REPLAY_SAMPLE_LIMIT) {
        const fraction = Math.min(1, (nextSampleDistance - previousDistance) / (distance - previousDistance));
        samples.push(replayValue(previousX + (x - previousX) * fraction));
        nextSampleDistance += REPLAY_INTERVAL;
      }
    }

    function getFrame() {
      return {
        mode,
        distance,
        score: Math.floor(distance),
        speed,
        x,
        lane,
        steer: Math.max(-1, Math.min(1, steer)),
        time: elapsed,
        obstacles: visibleObstacles,
        ghostX: replayPosition(),
        beat,
        shake: justHit,
        boost: Math.min(1, boostTime),
        seed: courseSeed,
        cells,
        collected: cells,
        nearMisses,
        passed,
        chase,
        events: events.slice(),
        reason: cause,
        finished: mode === "result"
      };
    }

    function update(seconds) {
      if (mode !== "playing" || !Number.isFinite(seconds) || seconds <= 0) return getFrame();
      accumulator += Math.min(seconds, 0.25);
      const oldDistance = distance;
      while (accumulator >= STEP && mode === "playing") {
        step(STEP);
        accumulator -= STEP;
      }
      if (distance !== oldDistance) updateVisible();
      return getFrame();
    }

    function move(direction) {
      if (mode !== "playing" || (direction !== -1 && direction !== 1)) return false;
      const nextLane = Math.max(-1, Math.min(1, lane + direction));
      if (nextLane === lane) return false;
      laneFrom = x;
      lane = nextLane;
      transitionTime = 0;
      emit("move", { direction, lane });
      return true;
    }

    function start() {
      if (mode !== "menu") return false;
      mode = "playing";
      return true;
    }

    function pause() {
      if (mode !== "playing") return false;
      mode = "paused";
      accumulator = 0;
      return true;
    }

    function resume() {
      if (mode !== "paused") return false;
      mode = "playing";
      return true;
    }

    function drainEvents() {
      const pending = events;
      events = [];
      return pending;
    }

    function exportReplay() {
      return encodeReplay(samples);
    }

    updateVisible();
    return { start, update, move, pause, resume, getFrame, drainEvents, exportReplay };
  }

  const api = { create, normalizeSeed, normalizeBeat, decodeReplay };
  global.MoonEngine = api;
  if (typeof module === "object" && module.exports) module.exports = api;
})(globalThis);
