(function () {
  "use strict";

  const LANE_WIDTH = 1.76;
  const ROAD_EDGE = 2.99;
  const CAMERA_BACK = 8.3;
  const CAMERA_HEIGHT = 2.92;
  const PROJECT_LIMIT = 140;
  const TAU = Math.PI * 2;

  function hash(value) {
    const mixed = Math.sin(value * 127.1 + 311.7) * 43758.5453123;
    return mixed - Math.floor(mixed);
  }

  function create(canvas) {
    const context = canvas.getContext("2d", { alpha: false });
    if (!context) throw new Error("浏览器无法启动画面渲染");
    let width = 0;
    let height = 0;
    let centerX = 0;
    let horizon = 0;
    let focal = 0;
    let cameraSway = 0;
    let routeDistance = 0;
    let scenerySeed = 0;
    let backdrop;
    let ratio = 1;
    let particles = [];
    let lastMode = "";
    let lastGhost = false;

    function resize() {
      const nextWidth = Math.round(canvas.clientWidth);
      const nextHeight = Math.round(canvas.clientHeight);
      if (!nextWidth || !nextHeight) return;
      const nextRatio = Math.min(window.devicePixelRatio || 1, 1.85);
      if (nextWidth === width && nextHeight === height && ratio === nextRatio) return;
      width = nextWidth;
      height = nextHeight;
      ratio = nextRatio;
      canvas.width = Math.round(width * ratio);
      canvas.height = Math.round(height * ratio);
      context.setTransform(ratio, 0, 0, ratio, 0, 0);
      backdrop = null;
    }

    function polygon(ctx, points, fill, stroke, lineWidth) {
      if (!points.length) return;
      ctx.beginPath();
      ctx.moveTo(points[0][0], points[0][1]);
      for (let index = 1; index < points.length; index += 1) {
        ctx.lineTo(points[index][0], points[index][1]);
      }
      ctx.closePath();
      if (fill) {
        ctx.fillStyle = fill;
        ctx.fill();
      }
      if (stroke) {
        ctx.strokeStyle = stroke;
        ctx.lineWidth = lineWidth || 1;
        ctx.stroke();
      }
    }

    function ellipse(ctx, x, y, rx, ry, fill) {
      if (rx <= 0 || ry <= 0) return;
      ctx.beginPath();
      ctx.ellipse(x, y, rx, ry, 0, 0, TAU);
      ctx.fillStyle = fill;
      ctx.fill();
    }

    function drawPlanet(ctx, x, y, radius) {
      const halo = ctx.createRadialGradient(x, y, radius * 0.88, x, y, radius * 1.36);
      halo.addColorStop(0, "#7ca5eb71");
      halo.addColorStop(0.39, "#617ece37");
      halo.addColorStop(1, "#526ca400");
      ellipse(ctx, x, y, radius * 1.36, radius * 1.36, halo);
      ctx.save();
      ctx.beginPath();
      ctx.arc(x, y, radius, 0, TAU);
      ctx.clip();
      const ocean = ctx.createRadialGradient(x - radius * 0.34, y - radius * 0.46, 0, x, y, radius * 1.07);
      ocean.addColorStop(0, "#9ec7f2");
      ocean.addColorStop(0.53, "#3b659e");
      ocean.addColorStop(1, "#182b4f");
      ctx.fillStyle = ocean;
      ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2);
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(-0.3);
      ctx.scale(radius, radius);
      const continents = [
        [["M", -0.75, -0.67], ["C", -0.5, -0.86, -0.44, -0.55, -0.2, -0.63], ["C", -0.03, -0.54, -0.06, -0.37, -0.18, -0.32], ["L", -0.26, -0.17], ["L", -0.44, -0.23], ["C", -0.59, -0.19, -0.56, -0.42, -0.68, -0.37], ["L", -0.84, -0.41]],
        [["M", -0.3, -0.12], ["C", -0.15, -0.1, 0.04, -0.04, 0.07, 0.09], ["C", -0.14, 0.22, -0.03, 0.35, -0.22, 0.49], ["L", -0.32, 0.7], ["L", -0.37, 0.44], ["C", -0.42, 0.25, -0.39, 0.16, -0.48, 0.07]],
        [["M", 0.26, -0.8], ["C", 0.47, -0.74, 0.41, -0.58, 0.65, -0.59], ["L", 0.88, -0.43], ["L", 0.94, -0.22], ["L", 0.67, -0.24], ["L", 0.61, -0.05], ["C", 0.4, -0.02, 0.35, -0.25, 0.17, -0.2], ["L", 0.08, -0.34], ["L", 0.22, -0.47], ["L", 0.13, -0.61]],
        [["M", 0.19, -0.15], ["C", 0.39, -0.18, 0.37, 0.03, 0.51, 0.05], ["L", 0.35, 0.24], ["L", 0.26, 0.43], ["L", 0.15, 0.28], ["L", 0.09, 0.05]],
        [["M", 0.75, 0.33], ["L", 0.89, 0.37], ["L", 0.98, 0.53], ["L", 0.78, 0.57], ["L", 0.68, 0.46]]
      ];
      ctx.fillStyle = "#b5d9d59b";
      for (const shape of continents) {
        ctx.beginPath();
        for (const [command, ...coords] of shape) {
          if (command === "M") ctx.moveTo(...coords);
          else if (command === "L") ctx.lineTo(...coords);
          else ctx.bezierCurveTo(...coords);
        }
        ctx.closePath();
        ctx.fill();
      }
      for (let band = 0; band < 34; band += 1) {
        const baseX = hash(band + 13) * 2 - 1;
        const baseY = hash(band + 433) * 2 - 1;
        const bandWidth = 0.11 + hash(band * 5 + 2) * 0.72;
        ctx.beginPath();
        ctx.moveTo(baseX, baseY);
        ctx.bezierCurveTo(baseX + bandWidth * 0.4, baseY - 0.07, baseX + bandWidth * 0.8, baseY + 0.12, baseX + bandWidth, baseY + 0.02);
        ctx.strokeStyle = band % 3 === 0 ? "#edf5ff5c" : "#c2d9fb33";
        ctx.lineWidth = 0.011 + hash(band + 48) * 0.024;
        ctx.stroke();
      }
      ctx.restore();
      const night = ctx.createLinearGradient(x - radius, y - radius * 0.55, x + radius * 0.8, y + radius);
      night.addColorStop(0, "#08162200");
      night.addColorStop(0.52, "#07121b15");
      night.addColorStop(0.78, "#06132467");
      night.addColorStop(1, "#081121ed");
      ctx.fillStyle = night;
      ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2);
      ctx.restore();
      ctx.beginPath();
      ctx.arc(x, y, radius * 0.996, Math.PI * 0.92, Math.PI * 1.79);
      ctx.lineWidth = 1;
      ctx.strokeStyle = "#d4e4ffb4";
      ctx.stroke();
    }

    function drawMountains(ctx, heightScale, baseY, tint, seed, segments) {
      const points = [[-1, height + 1], [-1, baseY]];
      for (let point = 0; point <= segments; point += 1) {
        const x = width * point / segments;
        const ridges = (0.32 + hash((point >> 1) + seed) * 0.65) * Math.pow(Math.abs(Math.cos(point / 6 + seed)), 0.6);
        const y = baseY - (ridges + hash(point + seed) * 0.35) * heightScale;
        points.push([x, y]);
      }
      points.push([width + 1, height + 1]);
      polygon(ctx, points, tint);
    }

    function buildBackdrop(menu) {
      backdrop = document.createElement("canvas");
      backdrop.width = Math.round(width * ratio);
      backdrop.height = Math.round(height * ratio);
      const ctx = backdrop.getContext("2d");
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
      const sky = ctx.createLinearGradient(0, 0, 0, horizon * 1.32);
      sky.addColorStop(0, "#080b17");
      sky.addColorStop(0.61, "#161c31");
      sky.addColorStop(1, "#55647d");
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, width, height);
      const glowX = width * (menu ? 0.76 : 0.62);
      const glow = ctx.createRadialGradient(glowX, horizon * 0.91, 0, glowX, horizon * 0.91, Math.max(height * 0.7, width * 0.39));
      glow.addColorStop(0, "#8cace648");
      glow.addColorStop(1, "#6375a400");
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, width, horizon * 1.15);
      const starCount = Math.min(290, Math.round(width * horizon / 1150));
      for (let i = 0; i < starCount; i += 1) {
        const x = hash(i * 5 + 9) * width;
        const y = hash(i * 5 + 13) * horizon * 0.97;
        const diameter = 0.55 + hash(i * 5 + 4) ** 4 * 1.8;
        ctx.fillStyle = i % 4 === 0 ? "#afd1ff" : "#f2f2fe";
        ctx.globalAlpha = 0.16 + hash(i + 45) * 0.57;
        ctx.fillRect(x, y, diameter, diameter);
        if (i % 43 === 0) {
          ctx.globalAlpha *= 0.65;
          ctx.fillRect(x - 2, y + diameter / 2, diameter + 4, 1);
          ctx.fillRect(x + diameter / 2, y - 2, 1, diameter + 4);
        }
      }
      ctx.globalAlpha = 1;
      const wide = width / height > 1.08;
      const planetX = width * (menu ? (wide ? 0.78 : 0.74) : 0.75);
      const planetY = horizon * (menu ? 0.52 : 0.44);
      const planetRadius = Math.min(width * 0.17, height * (menu ? 0.124 : 0.092));
      drawPlanet(ctx, planetX, planetY, planetRadius);

      drawMountains(ctx, height * 0.092, horizon + height * 0.006, "#44526c", 47, 42);
      drawMountains(ctx, height * 0.059, horizon + height * 0.016, "#313e55", 84, 37);
      drawMountains(ctx, height * 0.042, horizon + height * 0.022, "#465468", 103, 45);
      const terrain = ctx.createLinearGradient(0, horizon, 0, height);
      terrain.addColorStop(0, "#515d71");
      terrain.addColorStop(0.49, "#414858");
      terrain.addColorStop(1, "#242936");
      const groundTop = horizon + height * 0.013;
      ctx.fillStyle = terrain;
      ctx.fillRect(0, groundTop, width, height - groundTop);
      const horizonLight = ctx.createLinearGradient(0, groundTop - 8, 0, groundTop + 29);
      horizonLight.addColorStop(0, "#b0bfe500");
      horizonLight.addColorStop(0.25, "#8c9bc73d");
      horizonLight.addColorStop(1, "#7188bd00");
      ctx.fillStyle = horizonLight;
      ctx.fillRect(0, groundTop - 8, width, 37);
    }

    function trackBend(z) {
      const depthEase = Math.min(1, Math.max(0, z) / 42);
      return (Math.sin((routeDistance + z) / 61 + scenerySeed) - Math.sin(routeDistance / 61 + scenerySeed)) * 3.3 * depthEase;
    }

    function project(x, y, z) {
      const depth = z + CAMERA_BACK;
      const size = focal / Math.max(0.68, depth);
      return [centerX + (x + trackBend(z) - cameraSway) * size, horizon + (CAMERA_HEIGHT - y) * size, size];
    }

    function surface(left, right, near, far, color) {
      polygon(context, [project(left, 0, near), project(right, 0, near), project(right, 0, far), project(left, 0, far)], color);
    }

    function drawTrack() {
      const pieceLength = 6;
      const phase = routeDistance % pieceLength;
      const surfaceColors = ["#2b2f3d", "#2d3140"];
      for (let part = Math.ceil(PROJECT_LIMIT / pieceLength); part >= -2; part -= 1) {
        const near = part * pieceLength - phase;
        const far = near + pieceLength;
        if (far <= -CAMERA_BACK + 0.69) continue;
        const front = Math.max(near, -CAMERA_BACK + 0.69);
        const parity = (Math.floor(routeDistance / pieceLength) + part + 200) % 2;
        const shoulder = parity ? "#727582" : "#4d5364";
        surface(-ROAD_EDGE - 0.52, ROAD_EDGE + 0.52, front, far, shoulder);
        surface(-ROAD_EDGE, ROAD_EDGE, front, far, surfaceColors[parity]);
        surface(-ROAD_EDGE + 0.08, -ROAD_EDGE + 0.125, front, far, "#829cbb");
        surface(ROAD_EDGE - 0.125, ROAD_EDGE - 0.08, front, far, "#829cbb");
        if (parity === 0) {
          surface(-ROAD_EDGE - 0.49, -ROAD_EDGE - 0.21, front, far, "#a2a3a2");
          surface(ROAD_EDGE + 0.21, ROAD_EDGE + 0.49, front, far, "#a2a3a2");
        }
        if (far > front + 1.0) {
          for (const line of [-LANE_WIDTH / 2, LANE_WIDTH / 2]) {
            surface(line - 0.023, line + 0.023, front + 0.1, Math.min(far, front + 2.34), "#687187");
          }
        }
        if (parity === 0 && far > front + 0.6) {
          surface(-ROAD_EDGE - 0.035, -ROAD_EDGE + 0.11, front, front + 0.4, "#e1ecce");
          surface(ROAD_EDGE - 0.11, ROAD_EDGE + 0.035, front, front + 0.4, "#e1ecce");
        }
      }
      const haze = context.createLinearGradient(0, horizon, 0, horizon + height * 0.09);
      haze.addColorStop(0, "#8298c738");
      haze.addColorStop(1, "#8298c700");
      context.fillStyle = haze;
      context.fillRect(0, horizon, width, height * 0.09);
    }

    function drawGround() {
      const sectorSize = 9;
      const firstSector = Math.floor((routeDistance - 4) / sectorSize);
      const lastSector = Math.floor((routeDistance + PROJECT_LIMIT - 13) / sectorSize);
      for (let sector = lastSector; sector >= firstSector; sector -= 1) {
        for (let index = 0; index < 11; index += 1) {
          const key = sector * 71 + index * 7 + scenerySeed * 49;
          const relativeZ = sector * sectorSize + hash(key + 8) * sectorSize - routeDistance;
          if (relativeZ < -4.7) continue;
          const originX = (index % 2 === 0 ? -1 : 1) * (ROAD_EDGE + 1.25 + hash(key + 17) * 29);
          const point = project(originX, 0, relativeZ);
          if (point[0] < -250 || point[0] > width + 250 || point[1] > height + 130) continue;
          const size = point[2] * (0.12 + hash(key + 24) ** 2 * 1.45);
          if (index % 3 === 0 && size > 1.8) {
            ellipse(context, point[0], point[1] + size * 0.075, size, size * 0.24, "#71788869");
            ellipse(context, point[0] - size * 0.07, point[1] - size * 0.04, size * 0.86, size * 0.20, "#20263285");
            ellipse(context, point[0] - size * 0.21, point[1] - size * 0.065, size * 0.53, size * 0.13, "#2228346e");
          } else {
            const texture = hash(key + 3);
            polygon(context, [
              [point[0] - size, point[1] + size * 0.08],
              [point[0] - size * 0.48, point[1] - size * 0.22],
              [point[0] + size * 0.07, point[1] - size * 0.34 * texture],
              [point[0] + size * 0.88, point[1] + size * 0.15]
            ], texture > 0.5 ? "#69738869" : "#252b3a92");
          }
        }
      }
    }

    function addBox(faces, center, size, colors) {
      const [x, y, z] = center;
      const [halfX, halfY, halfZ] = size.map(value => value / 2);
      const lower = [
        [x - halfX, y - halfY, z - halfZ], [x + halfX, y - halfY, z - halfZ],
        [x + halfX, y - halfY, z + halfZ], [x - halfX, y - halfY, z + halfZ]
      ];
      const upper = lower.map(vertex => [vertex[0], y + halfY, vertex[2]]);
      addShell(faces, lower, upper, colors);
    }

    function addShell(faces, lower, upper, colors) {
      for (let side = 0; side < 4; side += 1) {
        const nextSide = (side + 1) % 4;
        faces.push([[lower[side], lower[nextSide], upper[nextSide], upper[side]], colors[side] || colors[0]]);
      }
      faces.push([upper, colors[4] || colors[0]]);
    }

    function wheel(faces, x, y, z, turn, palette) {
      const wheelRadius = 0.26;
      const wheelWidth = 0.24;
      const left = [];
      const right = [];
      for (let segment = 0; segment < 10; segment += 1) {
        const angle = segment / 10 * TAU + turn;
        const pointY = y + Math.sin(angle) * wheelRadius;
        const pointZ = z + Math.cos(angle) * wheelRadius;
        left.push([x - wheelWidth / 2, pointY, pointZ]);
        right.push([x + wheelWidth / 2, pointY, pointZ]);
      }
      for (let segment = 0; segment < 10; segment += 1) {
        const next = (segment + 1) % 10;
        faces.push([[left[segment], right[segment], right[next], left[next]], segment % 2 ? palette.tread : palette.treadLight]);
      }
      const face = x < 0 ? left : right;
      faces.push([face, palette.tire]);
      const rimX = x + (x < 0 ? -0.126 : 0.126);
      faces.push([face.map(vertex => [rimX, y + (vertex[1] - y) * 0.57, z + (vertex[2] - z) * 0.57]), palette.rim]);
      faces.push([face.map(vertex => [rimX * 1.004, y + (vertex[1] - y) * 0.24, z + (vertex[2] - z) * 0.24]), palette.tread]);
    }

    const playerPalette = {
      rubber: ["#151928", "#24283a", "#191d29", "#293043", "#353c4e"],
      metal: ["#b2c2d3", "#5a697d", "#78879b", "#d0dbe2", "#e7edf4"],
      accent: ["#92b532", "#8fa42d", "#a4bf45", "#c5e65a", "#defb7b"],
      glass: ["#2a3d50", "#385674", "#283e55", "#476480", "#7294b0"],
      tail: ["#fff4d0", "#ff8d65", "#e25842", "#ffc9a3", "#ff9f70"],
      tread: "#0d1220",
      treadLight: "#232b3c",
      tire: "#191e2a",
      rim: "#657286"
    };

    const ghostPalette = {
      rubber: ["#233547", "#334b60", "#284455", "#354761", "#3b6380"],
      metal: ["#9fe4f8", "#4b889b", "#6194af", "#a4eefd", "#c4efff"],
      accent: ["#3c9cc8", "#357097", "#48a8d1", "#83e0ff", "#b3f1ff"],
      glass: ["#385779", "#477597", "#345877", "#64a8c4", "#84dcf2"],
      tail: ["#d9fbff", "#71cfff", "#5facf6", "#a3f6ff", "#9ae4ff"],
      tread: "#163449",
      treadLight: "#305c72",
      tire: "#253c4a",
      rim: "#72b7d1"
    };

    function roverMesh(turn, palette) {
      const faces = [];
      for (const side of [-1, 1]) {
        wheel(faces, side * 0.61, 0.275, -0.57, turn, palette);
        wheel(faces, side * 0.61, 0.275, 0.59, turn, palette);
      }
      addBox(faces, [0, 0.37, -0.01], [1.12, 0.38, 1.6], palette.rubber);
      addBox(faces, [0, 0.49, -0.73], [1.11, 0.18, 0.32], palette.metal);
      addShell(faces,
        [[-0.58, 0.46, -0.53], [0.58, 0.46, -0.53], [0.5, 0.42, 0.8], [-0.5, 0.42, 0.8]],
        [[-0.53, 0.64, -0.52], [0.53, 0.64, -0.52], [0.41, 0.61, 0.72], [-0.41, 0.61, 0.72]], palette.accent);
      addShell(faces,
        [[-0.37, 0.62, -0.42], [0.37, 0.62, -0.42], [0.32, 0.59, 0.51], [-0.32, 0.59, 0.51]],
        [[-0.27, 0.95, -0.29], [0.27, 0.95, -0.29], [0.23, 0.95, 0.31], [-0.23, 0.95, 0.31]], palette.glass);
      addBox(faces, [0, 0.971, 0.01], [0.49, 0.055, 0.68], palette.metal);
      addBox(faces, [0, 1.009, -0.01], [0.13, 0.028, 0.69], palette.accent);
      addBox(faces, [0, 0.411, -0.99], [1.23, 0.135, 0.135], palette.rubber);
      addBox(faces, [0, 0.405, -1.064], [0.33, 0.046, 0.035], palette.metal);
      for (const side of [-1, 1]) {
        addBox(faces, [side * 0.36, 0.537, -0.901], [0.22, 0.074, 0.055], palette.tail);
        addBox(faces, [side * 0.53, 0.64, -0.44], [0.10, 0.06, 0.43], palette.metal);
      }
      return faces;
    }

    function renderMesh(faces, x, y, z, rotation = 0, opacity = 1) {
      const cosine = Math.cos(rotation);
      const sine = Math.sin(rotation);
      const hasRotation = rotation !== 0;
      const transformed = faces.map(([vertices, shade]) => {
        let faceDepth = 0;
        const moved = vertices.map(vertex => {
          const widthAxis = vertex[0];
          const longAxis = vertex[2];
          const localX = hasRotation ? widthAxis * cosine + longAxis * sine : widthAxis;
          const localZ = hasRotation ? longAxis * cosine - widthAxis * sine : longAxis;
          faceDepth += localZ;
          return project(localX + x, vertex[1] + y, localZ + z);
        });
        return [moved, shade, faceDepth / vertices.length];
      });
      transformed.sort((first, second) => second[2] - first[2]);
      context.globalAlpha = opacity;
      for (const [vertices, shade] of transformed) {
        polygon(context, vertices, shade);
      }
      context.globalAlpha = 1;
    }

    function groundShadow(x, z, halfWidth, opacity) {
      const floor = project(x, 0.015, z);
      const size = floor[2];
      ellipse(context, floor[0], floor[1] + size * 0.056, halfWidth * size, 0.26 * size, "rgba(10,12,22," + opacity + ")");
    }

    const gateColors = ["#ec6245", "#9e392b", "#94312a", "#c64d34", "#ff9563"];
    const gateDark = ["#38282e", "#29212a", "#39272f", "#392c35", "#64505a"];
    const warning = ["#ffe0a2", "#e0a276", "#cb916d", "#ffd298", "#ffe4b2"];

    function drawGate(x, z) {
      groundShadow(x, z, 0.87, 0.4);
      const faces = [];
      addBox(faces, [0, 0.46, 0], [1.49, 0.74, 0.46], gateColors);
      for (const offset of [-0.53, 0.53]) {
        addBox(faces, [offset, 0.095, 0], [0.25, 0.17, 0.78], gateDark);
        addBox(faces, [offset, 0.75, -0.245], [0.12, 0.1, 0.055], warning);
      }
      addBox(faces, [0, 0.48, -0.25], [1.24, 0.26, 0.047], gateDark);
      for (let stripe = 0; stripe < 5; stripe += 1) {
        const start = -0.54 + stripe * 0.216;
        faces.push([[[start, 0.363, -0.277], [start + 0.095, 0.363, -0.277], [start + 0.232, 0.592, -0.277], [start + 0.137, 0.592, -0.277]], "#ffb17d"]);
      }
      renderMesh(faces, x, 0, z);
    }

    function drawRock(x, z) {
      groundShadow(x, z, 0.82, 0.39);
      const faces = [];
      const orangeRock = ["#92534e", "#6f4750", "#745967", "#ba7563", "#d79477"];
      const ring = [[-0.85, 0.1, -0.44], [0.61, 0.03, -0.5], [0.80, 0.04, 0.35], [-0.61, 0.08, 0.62]];
      const top = [[-0.54, 0.6, -0.23], [0.18, 0.8, -0.41], [0.57, 0.48, 0.23], [-0.23, 0.84, 0.4]];
      addShell(faces, ring, top, orangeRock);
      faces.push([[[-0.86, 0.1, -0.45], [-0.53, 0.616, -0.245], [-0.1, 0.42, -0.468], [-0.12, 0.071, -0.489]], "#aa665e"]);
      faces.push([[[0.18, 0.811, -0.415], [-0.54, 0.615, -0.235], [-0.23, 0.85, 0.4]], "#e1a489"]);
      renderMesh(faces, x, 0, z);
    }

    function drawCell(x, z, time) {
      const bob = 0.1 * Math.sin(time * 5 + z) + 0.7;
      const p = project(x, bob, z);
      const radius = p[2] * 0.52;
      groundShadow(x, z, 0.36, 0.25);
      if (radius > 1) {
        const glow = context.createRadialGradient(p[0], p[1], 0, p[0], p[1], radius * 1.31);
        glow.addColorStop(0, "#d4fd6681");
        glow.addColorStop(1, "#d2ff5500");
        ellipse(context, p[0], p[1], radius * 1.31, radius, glow);
      }
      const shape = [];
      const low = [[-0.2, 0.02, -0.19], [0.2, 0.02, -0.19], [0.2, 0.02, 0.19], [-0.2, 0.02, 0.19]];
      const high = low.map(([vx, , vz]) => [vx, 0.115, vz]);
      addShell(shape, low, high, ["#d5ff51", "#879f34", "#798d2a", "#b3dc4a", "#f0ff9a"]);
      const top = [0, 0.46, 0];
      const bottom = [0, -0.35, 0];
      const shades = ["#ddff62", "#9cb637", "#6d8526", "#b9e749"];
      for (let index = 0; index < 4; index += 1) {
        const next = (index + 1) % 4;
        shape.push([[high[index], high[next], top], shades[index]]);
        shape.push([[low[index], low[next], bottom], shades[(index + 1) % 4]]);
      }
      renderMesh(shape, x, bob, z, time * 1.8 + z * 0.1);
    }

    function drawBeacon(x, z) {
      const faces = [];
      addBox(faces, [0, 0.12, 0], [0.32, 0.24, 0.32], gateDark);
      addBox(faces, [0, 0.32, 0], [0.105, 0.31, 0.105], playerPalette.metal);
      addBox(faces, [0, 0.5, 0], [0.17, 0.12, 0.17], playerPalette.accent);
      renderMesh(faces, x, 0, z);
    }

    function paintSportsLighting(speed, boost, time) {
      if (speed < 23 && boost <= 0) return;
      const power = Math.max(boost * 0.38, Math.min(0.27, (speed - 23) * 0.017));
      context.save();
      context.globalAlpha = power;
      context.strokeStyle = boost > 0 ? "#daff7d" : "#d4d7e5";
      context.lineWidth = 1.15;
      context.beginPath();
      for (let index = 0; index < 21; index += 1) {
        const phase = (time * (0.36 + index % 4 * 0.09) + hash(index + 81)) % 1;
        const lateral = (index % 2 ? 1 : -1) * (0.2 + hash(index + 213) * 0.9);
        const x = centerX + lateral * (0.13 + phase * 0.55) * width;
        const y = horizon + (0.19 + phase * 0.66) * height;
        const length = width * (0.018 + phase * 0.060);
        context.moveTo(x, y);
        context.lineTo(x + lateral * length, y + length * 0.69);
      }
      context.stroke();
      context.restore();
    }

    function drawRover(x, z, time, steer, isGhost, menu) {
      const bob = Math.sin(time * 14.3 + z) * (menu ? 0.009 : 0.014);
      groundShadow(x, z, isGhost ? 0.62 : 0.82, isGhost ? 0.24 : 0.52);
      const palette = isGhost ? ghostPalette : playerPalette;
      renderMesh(roverMesh(time * 22, palette), x, bob, z, steer * 0.145 + (menu ? -0.20 : 0), isGhost ? 0.53 : 1);
      if (isGhost) {
        const p = project(x, 1.21, z);
        const size = Math.max(3, p[2] * 0.078);
        polygon(context, [[p[0], p[1] + size], [p[0] - size, p[1] - size * 0.5], [p[0] + size, p[1] - size * 0.5]], "#afeaffbc");
      }
    }

    function drawDust(frame, carX) {
      if (lastMode !== frame.mode && frame.mode === "playing") particles = [];
      if (frame.mode !== "playing") return;
      const wheelPoints = [project(carX - 0.63, 0.03, -0.75), project(carX + 0.63, 0.03, -0.75)];
      const time = frame.time;
      const tick = Math.floor(time * 27);
      if (!particles.length || particles[particles.length - 1].tick < tick) {
        const plumeAmount = frame.boost > 0 ? 4 : 2;
        for (let index = 0; index < plumeAmount; index += 1) {
          const side = index % 2;
          const point = wheelPoints[side];
          const grain = hash(tick * 7 + index);
          particles.push({ x: point[0], y: point[1], vx: (grain - 0.5) * 90 + (side ? 17 : -17), vy: 24 + grain * 90, born: time, size: 2 + grain * 5, tick });
        }
      }
      particles = particles.filter(particle => time - particle.born <= 0.76);
      for (const particle of particles) {
        const age = Math.max(0, time - particle.born);
        context.globalAlpha = Math.max(0, (1 - age * 1.5) * (frame.boost ? 0.44 : 0.3));
        ellipse(context, particle.x + age * particle.vx, particle.y + age * particle.vy, particle.size * (1 + age * 3.4), particle.size * (0.49 + age), frame.boost > 0 ? "#bde968" : "#b5b6c8");
      }
      context.globalAlpha = 1;
    }

    function draw(frame) {
      resize();
      if (!width || !height) return;
      const menu = frame.mode === "menu";
      const wide = width / height > 1.12;
      const time = frame.time || 0;
      const desiredCenter = width * (menu ? (wide ? 0.693 : 0.51) : 0.5);
      const desiredHorizon = height * (menu && !wide ? 0.56 : 0.425);
      const shake = (frame.shake || 0) * Math.sin(time * 89) * 5;
      centerX = desiredCenter + shake;
      horizon = desiredHorizon;
      focal = Math.min(height * 0.95, width * (wide ? 1.26 : 1.03));
      routeDistance = Math.max(0, frame.distance || 0);
      if (menu) routeDistance += (time * 0.42) % 600;
      scenerySeed = (frame.seed || 0) % 173 / 41;
      cameraSway = menu ? 0 : (frame.x || 0) * 0.20;
      const carX = (frame.x || 0) * LANE_WIDTH;
      const ghost = frame.ghostX !== null && Number.isFinite(frame.ghostX);
      if (lastMode !== frame.mode) backdrop = null;
      if (!backdrop) buildBackdrop(menu);
      context.drawImage(backdrop, 0, 0, width, height);
      drawGround();
      drawTrack();

      const meshes = [];
      const distance = Math.max(0, frame.distance || 0);
      for (const obstacle of frame.obstacles || []) {
        const relative = obstacle.z - distance;
        if (!obstacle.taken && relative >= -1.9 && relative <= PROJECT_LIMIT - 5) {
          meshes.push({ z: relative, x: obstacle.lane * LANE_WIDTH, kind: obstacle.kind });
        }
      }
      if (menu) {
        // Put course markers under the same perspective as the live race.
        meshes.push({ z: 8, x: -0.95 * LANE_WIDTH, kind: "gate" }, { z: 17, x: 0.01 * LANE_WIDTH, kind: "cell" });
      }
      const beaconGap = 9.5;
      const beaconStart = Math.ceil((routeDistance - 2) / beaconGap);
      for (let beacon = beaconStart; beacon <= beaconStart + 10; beacon += 1) {
        const z = beacon * beaconGap - routeDistance;
        meshes.push({ z, x: -ROAD_EDGE - 0.44, kind: "beacon" }, { z, x: ROAD_EDGE + 0.44, kind: "beacon" });
      }
      if (ghost && !menu) meshes.push({ z: 1.65, x: frame.ghostX * LANE_WIDTH, kind: "ghost" });
      meshes.push({ z: menu && !wide ? -2.05 : 0, x: menu ? (wide ? -0.12 : 0.07) : carX, kind: "player" });
      meshes.sort((first, second) => second.z - first.z);
      for (const mesh of meshes) {
        if (mesh.kind === "rock") drawRock(mesh.x, mesh.z);
        else if (mesh.kind === "gate") drawGate(mesh.x, mesh.z);
        else if (mesh.kind === "beacon") drawBeacon(mesh.x, mesh.z);
        else if (mesh.kind === "cell") drawCell(mesh.x, mesh.z, time);
        else if (mesh.kind === "ghost") drawRover(mesh.x, mesh.z, time, 0, true, false);
        else {
          drawDust(frame, carX);
          drawRover(mesh.x, mesh.z, time, frame.steer || 0, false, menu);
        }
      }
      paintSportsLighting(frame.speed || 0, frame.boost || 0, time);
      if (lastGhost && !ghost && frame.mode === "playing" && frame.beat && distance > frame.beat) {
        const p = project(carX, 1.52, 0);
        context.strokeStyle = "#afeaff50";
        context.lineWidth = 2;
        context.beginPath();
        context.arc(p[0], p[1], p[2] * 0.41, 0, TAU);
        context.stroke();
      }
      lastGhost = ghost;
      lastMode = frame.mode;
    }

    return { resize, draw };
  }

  window.MoonScene = { create };
}());
