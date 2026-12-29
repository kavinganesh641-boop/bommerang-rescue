const canvas = document.getElementById("gameCanvas");
const ctx = canvas.getContext("2d");

const GAME_WIDTH = canvas.width;
const GAME_HEIGHT = canvas.height;

const GAME_STATES = {
  MENU: "MENU",
  PLAYING: "PLAYING",
  PAUSED: "PAUSED",
  LEVEL_COMPLETE: "LEVEL_COMPLETE",
  GAME_OVER: "GAME_OVER",
  VICTORY: "VICTORY",
};

const gameState = {
  current: GAME_STATES.MENU,
  selectedLevel: "easy",
  hoveredLevel: null,
  lastTime: 0,
  elapsedTime: 0,
  score: 0,
  levelTime: 0,
  timeBonus: 0,
  rescueCombo: 0,
  rescueComboTimer: 0,
};

let floatingTexts = [];
let audioContext = null;
let musicTimer = null;
let musicStep = 0;
const audioSettings = {
  enabled: true,
  musicEnabled: true,
  volume: 0.16,
};

function getAudioContext() {
  if (!audioContext) {
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    if (!AudioContext) return null;
    audioContext = new AudioContext();
  }
  if (audioContext.state === "suspended") {
    audioContext.resume();
  }
  return audioContext;
}

function playTone(frequency, duration, options = {}) {
  const context = getAudioContext();
  if (!context || !audioSettings.enabled) return;

  const oscillator = context.createOscillator();
  const gain = context.createGain();
  const now = context.currentTime + (options.delay || 0);
  const volume = audioSettings.volume * (options.volume || 1);

  oscillator.type = options.type || "sine";
  oscillator.frequency.setValueAtTime(frequency, now);
  if (options.endFrequency) {
    oscillator.frequency.exponentialRampToValueAtTime(options.endFrequency, now + duration);
  }
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(Math.max(volume, 0.0002), now + 0.01);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

  oscillator.connect(gain);
  gain.connect(context.destination);
  oscillator.start(now);
  oscillator.stop(now + duration + 0.02);
}

function playSfx(name) {
  if (!audioSettings.enabled) return;

  switch (name) {
    case "throw":
      playTone(280, 0.14, { endFrequency: 520, type: "triangle", volume: 0.7 });
      break;
    case "catch":
      playTone(620, 0.12, { endFrequency: 840, type: "sine", volume: 0.6 });
      break;
    case "rescue":
      playTone(660, 0.16, { type: "sine", volume: 0.8 });
      playTone(880, 0.18, { delay: 0.08, type: "sine", volume: 0.7 });
      break;
    case "hit":
      playTone(160, 0.28, { endFrequency: 70, type: "sawtooth", volume: 0.8 });
      break;
    case "complete":
      [523, 659, 784].forEach((frequency, index) =>
        playTone(frequency, 0.3, { delay: index * 0.12, type: "triangle", volume: 0.8 })
      );
      break;
    case "gameOver":
      playTone(330, 0.32, { endFrequency: 220, type: "triangle", volume: 0.8 });
      playTone(220, 0.45, { delay: 0.25, endFrequency: 110, type: "triangle", volume: 0.8 });
      break;
  }
}

function startMusic() {
  if (musicTimer || !audioSettings.musicEnabled) return;
  getAudioContext();
  const notes = [110, 146.83, 164.81, 146.83, 130.81, 146.83, 164.81, 196];
  musicTimer = window.setInterval(() => {
    if (!audioSettings.enabled || !audioSettings.musicEnabled) return;
    const note = notes[musicStep % notes.length];
    playTone(note, 0.34, { type: "triangle", volume: 0.24 });
    if (musicStep % 2 === 0) {
      playTone(note / 2, 0.45, { type: "sine", volume: 0.18 });
    }
    musicStep++;
  }, 420);
}

function stopMusic() {
  if (!musicTimer) return;
  window.clearInterval(musicTimer);
  musicTimer = null;
}

function toggleMusic() {
  audioSettings.musicEnabled = !audioSettings.musicEnabled;
  if (audioSettings.musicEnabled) {
    startMusic();
  } else {
    stopMusic();
  }
}

const keys = {};
const mouse = { x: GAME_WIDTH / 2, y: GAME_HEIGHT / 2 };
let survivors = [];
let obstacles = [];
let hazards = [];

const player = {
  x: GAME_WIDTH / 2,
  y: GAME_HEIGHT / 2,
  radius: 18,
  speed: 260,
  angle: 0,
  hitFlash: 0,
  health: 3,
  maxHealth: 3,
  invincibleTimer: 0,
};

const boomerang = {
  active: false,
  x: 0,
  y: 0,
  vx: 0,
  vy: 0,
  spin: 0,
  radius: 14,
  phase: "OUT",
  distanceTraveled: 0,
  maxRange: 300,
  baseRange: 200,
  maxChargeBonus: 220,
  speed: 540,
  baseSpeed: 480,
  cooldown: 0,
  cooldownDuration: 0.25,
  isCharging: false,
  charge: 0,
  catchFlash: 0,
};

const LEVEL_CONFIGS = [
  {
    id: "easy",
    name: "EASY",
    title: "Sunny Meadow",
    description: "3 Survivors • Gentle Hazards",
    color: "#2ec4b6",
  },
  {
    id: "medium",
    name: "MEDIUM",
    title: "Canyon Ruins",
    description: "5 Survivors • Faster Patrols",
    color: "#ffb703",
  },
  {
    id: "hard",
    name: "HARD",
    title: "Volcanic Fortress",
    description: "7 Survivors • Intense Traps",
    color: "#e63946",
  },
];

const CARD_WIDTH = 220;
const CARD_HEIGHT = 170;
const CARD_GAP = 30;

function getMenuCardRects() {
  const totalWidth = LEVEL_CONFIGS.length * CARD_WIDTH + (LEVEL_CONFIGS.length - 1) * CARD_GAP;
  const startX = (GAME_WIDTH - totalWidth) / 2;
  const startY = 235;
  return LEVEL_CONFIGS.map((cfg, i) => ({
    ...cfg,
    x: startX + i * (CARD_WIDTH + CARD_GAP),
    y: startY,
    w: CARD_WIDTH,
    h: CARD_HEIGHT,
  }));
}

function getCanvasMousePos(e) {
  const rect = canvas.getBoundingClientRect();
  const scaleX = GAME_WIDTH / rect.width;
  const scaleY = GAME_HEIGHT / rect.height;
  return {
    x: (e.clientX - rect.left) * scaleX,
    y: (e.clientY - rect.top) * scaleY,
  };
}

function isPointInRect(px, py, r) {
  return px >= r.x && px <= r.x + r.w && py >= r.y && py <= r.y + r.h;
}

function isCircleOverlappingRect(cx, cy, cr, r) {
  const closestX = Math.max(r.x, Math.min(cx, r.x + r.w));
  const closestY = Math.max(r.y, Math.min(cy, r.y + r.h));
  const dx = cx - closestX;
  const dy = cy - closestY;
  return dx * dx + dy * dy < cr * cr;
}

function resolveCircleRectCollision(circle, r) {
  const closestX = Math.max(r.x, Math.min(circle.x, r.x + r.w));
  const closestY = Math.max(r.y, Math.min(circle.y, r.y + r.h));
  const dx = circle.x - closestX;
  const dy = circle.y - closestY;
  const distSq = dx * dx + dy * dy;

  if (distSq >= circle.radius * circle.radius) return false;

  const dist = Math.sqrt(distSq);
  if (dist > 0.0001) {
    const overlap = circle.radius - dist;
    circle.x += (dx / dist) * overlap;
    circle.y += (dy / dist) * overlap;
  } else {
    // Center is inside rect; push out along shortest axis
    const leftPen = circle.x - r.x;
    const rightPen = r.x + r.w - circle.x;
    const topPen = circle.y - r.y;
    const bottomPen = r.y + r.h - circle.y;
    const minPen = Math.min(leftPen, rightPen, topPen, bottomPen);
    if (minPen === leftPen) circle.x = r.x - circle.radius;
    else if (minPen === rightPen) circle.x = r.x + r.w + circle.radius;
    else if (minPen === topPen) circle.y = r.y - circle.radius;
    else circle.y = r.y + r.h + circle.radius;
  }
  return true;
}

function spawnSurvivors(count) {
  survivors = [];
  const margin = 80;
  for (let i = 0; i < count; i++) {
    let x, y;
    let attempts = 0;
    do {
      x = margin + Math.random() * (GAME_WIDTH - margin * 2);
      y = margin + Math.random() * (GAME_HEIGHT - margin * 2);
      attempts++;
    } while (
      attempts < 100 &&
      (Math.hypot(x - player.x, y - player.y) < 120 ||
        obstacles.some((o) => isCircleOverlappingRect(x, y, 22, o)))
    );

    survivors.push({
      x,
      y,
      radius: 15,
      rescued: false,
      rescueAnim: 0,
      bobOffset: Math.random() * Math.PI * 2,
    });
  }
}

function setupDefaultObstacles() {
  obstacles = [
    { x: 220, y: 150, w: 40, h: 160, type: "wall" },
    { x: 640, y: 290, w: 40, h: 160, type: "wall" },
    { x: 380, y: 110, w: 140, h: 45, type: "water" },
  ];
}

function setupDefaultHazards() {
  hazards = [
    {
      x: 160,
      y: 440,
      startX: 160,
      startY: 440,
      endX: 460,
      endY: 440,
      radius: 14,
      speed: 130,
      t: 0,
      dir: 1,
      stunnedTimer: 0,
    },
    {
      x: 740,
      y: 130,
      startX: 740,
      startY: 130,
      endX: 740,
      endY: 450,
      radius: 14,
      speed: 150,
      t: 0,
      dir: 1,
      stunnedTimer: 0,
    },
  ];
}

const LEVEL_LAYOUTS = {
  easy: {
    bgTint: "rgba(46, 196, 182, 0.04)",
    playerSpawn: { x: 110, y: 300 },
    obstacles: [
      { x: 260, y: 120, w: 36, h: 150, type: "wall" },
      { x: 260, y: 340, w: 36, h: 150, type: "wall" },
      { x: 520, y: 200, w: 130, h: 200, type: "water" },
    ],
    hazards: [
      { startX: 430, startY: 120, endX: 430, endY: 480, speed: 95 },
    ],
    survivors: [
      { x: 350, y: 140 },
      { x: 760, y: 300 },
      { x: 585, y: 115 },
    ],
  },
  medium: {
    bgTint: "rgba(255, 183, 3, 0.04)",
    playerSpawn: { x: 95, y: 500 },
    obstacles: [
      { x: 200, y: 140, w: 36, h: 320, type: "wall" },
      { x: 360, y: 80, w: 220, h: 36, type: "wall" },
      { x: 360, y: 260, w: 180, h: 48, type: "water" },
      { x: 660, y: 160, w: 36, h: 280, type: "wall" },
      { x: 360, y: 460, w: 200, h: 45, type: "water" },
    ],
    hazards: [
      { startX: 290, startY: 160, endX: 290, endY: 510, speed: 145 },
      { startX: 410, startY: 185, endX: 610, endY: 185, speed: 160 },
      { startX: 750, startY: 120, endX: 750, endY: 480, speed: 140 },
    ],
    survivors: [
      { x: 110, y: 120 },
      { x: 460, y: 145 },
      { x: 450, y: 375 },
      { x: 790, y: 110 },
      { x: 790, y: 500 },
    ],
  },
  hard: {
    bgTint: "rgba(230, 57, 70, 0.05)",
    playerSpawn: { x: 450, y: 530 },
    obstacles: [
      { x: 160, y: 120, w: 36, h: 240, type: "wall" },
      { x: 704, y: 120, w: 36, h: 240, type: "wall" },
      { x: 310, y: 190, w: 280, h: 36, type: "wall" },
      { x: 310, y: 360, w: 280, h: 36, type: "wall" },
      { x: 220, y: 440, w: 120, h: 42, type: "water" },
      { x: 560, y: 440, w: 120, h: 42, type: "water" },
      { x: 390, y: 80, w: 120, h: 42, type: "water" },
    ],
    hazards: [
      { startX: 100, startY: 100, endX: 100, endY: 500, speed: 185 },
      { startX: 800, startY: 100, endX: 800, endY: 500, speed: 185 },
      { startX: 250, startY: 280, endX: 650, endY: 280, speed: 210 },
      { startX: 240, startY: 150, endX: 660, endY: 150, speed: 175 },
      { startX: 240, startY: 415, endX: 660, endY: 415, speed: 195 },
    ],
    survivors: [
      { x: 85, y: 90 },
      { x: 815, y: 90 },
      { x: 450, y: 150 },
      { x: 255, y: 280 },
      { x: 645, y: 280 },
      { x: 110, y: 510 },
      { x: 790, y: 510 },
    ],
  },
};

function createHazard(cfg) {
  return {
    x: cfg.startX,
    y: cfg.startY,
    startX: cfg.startX,
    startY: cfg.startY,
    endX: cfg.endX,
    endY: cfg.endY,
    radius: 14,
    speed: cfg.speed,
    t: 0,
    dir: 1,
    stunnedTimer: 0,
  };
}

function createSurvivor(x, y) {
  return {
    x,
    y,
    radius: 15,
    rescued: false,
    rescueAnim: 0,
    bobOffset: Math.random() * Math.PI * 2,
  };
}

function startLevel(levelId) {
  getAudioContext();
  startMusic();
  canvas.focus({ preventScroll: true });
  gameState.selectedLevel = levelId;
  const layout = LEVEL_LAYOUTS[levelId];

  if (layout) {
    player.x = layout.playerSpawn.x;
    player.y = layout.playerSpawn.y;
    obstacles = layout.obstacles.map((o) => ({ ...o }));
    hazards = layout.hazards.map(createHazard);
    survivors = layout.survivors.map((s) => createSurvivor(s.x, s.y));
  } else {
    player.x = GAME_WIDTH / 2;
    player.y = GAME_HEIGHT / 2;
    setupDefaultObstacles();
    setupDefaultHazards();
    const count = levelId === "medium" ? 5 : 7;
    spawnSurvivors(count);
  }

  player.angle = 0;
  player.hitFlash = 0;
  player.health = player.maxHealth;
  player.invincibleTimer = 0;
  boomerang.active = false;
  boomerang.cooldown = 0;
  boomerang.isCharging = false;
  boomerang.charge = 0;
  boomerang.catchFlash = 0;
  gameState.score = 0;
  gameState.levelTime = 0;
  gameState.timeBonus = 0;
  gameState.rescueCombo = 0;
  gameState.rescueComboTimer = 0;
  floatingTexts = [];
  setState(GAME_STATES.PLAYING);
}

canvas.addEventListener("mousemove", (e) => {
  const pos = getCanvasMousePos(e);
  mouse.x = pos.x;
  mouse.y = pos.y;

  if (gameState.current !== GAME_STATES.MENU) {
    gameState.hoveredLevel = null;
    canvas.style.cursor = gameState.current === GAME_STATES.PLAYING ? "none" : "default";
    return;
  }
  const cards = getMenuCardRects();
  const hovered = cards.find((c) => isPointInRect(pos.x, pos.y, c));
  gameState.hoveredLevel = hovered ? hovered.id : null;
  canvas.style.cursor = hovered ? "pointer" : "default";
});

canvas.addEventListener("click", (e) => {
  canvas.focus();
  const pos = getCanvasMousePos(e);
  if (gameState.current === GAME_STATES.MENU) {
    const cards = getMenuCardRects();
    const clicked = cards.find((c) => isPointInRect(pos.x, pos.y, c));
    if (clicked) {
      startLevel(clicked.id);
    }
  }
});

canvas.addEventListener("mousedown", (e) => {
  if (e.button !== 0 || gameState.current !== GAME_STATES.PLAYING) return;
  if (!boomerang.active && boomerang.cooldown <= 0) {
    boomerang.isCharging = true;
    boomerang.charge = 0;
  }
});

window.addEventListener("mouseup", (e) => {
  if (e.button !== 0 || !boomerang.isCharging) return;
  boomerang.isCharging = false;
  if (gameState.current === GAME_STATES.PLAYING && !boomerang.active && boomerang.cooldown <= 0) {
    throwBoomerang(mouse.x, mouse.y, boomerang.charge);
  }
  boomerang.charge = 0;
});

window.addEventListener("keydown", (e) => {
  const gameKeys = ["w", "a", "s", "d", "arrowup", "arrowdown", "arrowleft", "arrowright"];
  if (gameKeys.includes(e.key.toLower()) && gameState.current === GAME_STATES.PLAYING) {
    e.preventDefault();
  }

  keys[e.key.toLowerCase()] = true;

  if (e.key.toLowerCase() === "m" && !e.repeat) {
    toggleMusic();
  }

  if (gameState.current === GAME_STATES.MENU) {
    if (e.key === "1") startLevel("easy");
    if (e.key === "2") startLevel("medium");
    if (e.key === "3") startLevel("hard");
  } else if (gameState.current === GAME_STATES.PLAYING && e.key === "Escape") {
    setState(GAME_STATES.MENU);
  } else if (gameState.current === GAME_STATES.LEVEL_COMPLETE && (e.key === "Enter" || e.key === " ")) {
    setState(GAME_STATES.MENU);
  } else if (gameState.current === GAME_STATES.GAME_OVER) {
    if (e.key.toLowerCase() === "r") {
      startLevel(gameState.selectedLevel);
    } else if (e.key === "Enter" || e.key === " " || e.key === "Escape") {
      setState(GAME_STATES.MENU);
    }
  }
});

window.addEventListener("keyup", (e) => {
  keys[e.key.toLowerCase()] = false;
});

window.addEventListener("blur", () => {
  for (const key of Object.keys(keys)) {
    keys[key] = false;
  }
  boomerang.isCharging = false;
  boomerang.charge = 0;
});

document.addEventListener("visibilitychange", () => {
  if (document.hidden) {
    gameState.lastTime = 0;
    for (const key of Object.keys(keys)) {
      keys[key] = false;
    }
    boomerang.isCharging = false;
    boomerang.charge = 0;
  }
});

function throwBoomerang(targetX, targetY, charge = 0) {
  playSfx("throw");
  const dx = targetX - player.x;
  const dy = targetY - player.y;
  const dist = Math.hypot(dx, dy) || 1;
  const nx = dx / dist;
  const ny = dy / dist;

  const power = Math.max(0, Math.min(1, charge));
  boomerang.maxRange = boomerang.baseRange + power * boomerang.maxChargeBonus;
  boomerang.speed = boomerang.baseSpeed + power * 180;

  boomerang.active = true;
  boomerang.x = player.x + nx * (player.radius + 6);
  boomerang.y = player.y + ny * (player.radius + 6);
  boomerang.vx = nx * boomerang.speed;
  boomerang.vy = ny * boomerang.speed;
  boomerang.spin = 0;
  boomerang.phase = "OUT";
  boomerang.distanceTraveled = 0;
}

function updateBoomerang(dt) {
  if (boomerang.cooldown > 0) {
    boomerang.cooldown = Math.max(0, boomerang.cooldown - dt);
  }
  if (boomerang.catchFlash > 0) {
    boomerang.catchFlash = Math.max(0, boomerang.catchFlash - dt);
  }
  if (boomerang.isCharging) {
    boomerang.charge = Math.min(1, boomerang.charge + dt / 0.7);
  }

  if (!boomerang.active) return;

  boomerang.spin += 20 * dt;

  if (boomerang.phase === "OUT") {
    // Subtle perpendicular curve for boomerang arc
    const curve = 140 * dt;
    const speed = Math.hypot(boomerang.vx, boomerang.vy) || 1;
    const px = -boomerang.vy / speed;
    const py = boomerang.vx / speed;
    boomerang.vx += px * curve;
    boomerang.vy += py * curve;

    // Re-normalize to maintain consistent speed
    const newSpeed = Math.hypot(boomerang.vx, boomerang.vy) || 1;
    boomerang.vx = (boomerang.vx / newSpeed) * boomerang.speed;
    boomerang.vy = (boomerang.vy / newSpeed) * boomerang.speed;

    const stepX = boomerang.vx * dt;
    const stepY = boomerang.vy * dt;
    boomerang.x += stepX;
    boomerang.y += stepY;
    boomerang.distanceTraveled += Math.hypot(stepX, stepY);

    const hitEdge =
      boomerang.x <= boomerang.radius ||
      boomerang.x >= GAME_WIDTH - boomerang.radius ||
      boomerang.y <= boomerang.radius ||
      boomerang.y >= GAME_HEIGHT - boomerang.radius;

    // Ricochet off solid walls
    for (const obs of obstacles) {
      if (obs.type !== "wall") continue;
      if (isCircleOverlappingRect(boomerang.x, boomerang.y, boomerang.radius, obs)) {
        const closestX = Math.max(obs.x, Math.min(boomerang.x, obs.x + obs.w));
        const closestY = Math.max(obs.y, Math.min(boomerang.y, obs.y + obs.h));
        const dx = boomerang.x - closestX;
        const dy = boomerang.y - closestY;
        if (Math.abs(dx) > Math.abs(dy)) {
          boomerang.vx *= -1;
        } else {
          boomerang.vy *= -1;
        }
        resolveCircleRectCollision(boomerang, obs);
        break;
      }
    }

    if (boomerang.distanceTraveled >= boomerang.maxRange || hitEdge) {
      boomerang.phase = "RETURN";
    }
  } else {
    const dx = player.x - boomerang.x;
    const dy = player.y - boomerang.y;
    const dist = Math.hypot(dx, dy);

    if (dist <= player.radius + boomerang.radius) {
      boomerang.active = false;
      boomerang.cooldown = boomerang.cooldownDuration;
      boomerang.catchFlash = 0.25;
      playSfx("catch");
      return;
    }

    const returnSpeed = boomerang.speed * 1.15;
    boomerang.x += (dx / dist) * returnSpeed * dt;
    boomerang.y += (dy / dist) * returnSpeed * dt;
  }
}

function updatePlayer(dt) {
  if (player.hitFlash > 0) {
    player.hitFlash = Math.max(0, player.hitFlash - dt);
  }
  if (player.invincibleTimer > 0) {
    player.invincibleTimer = Math.max(0, player.invincibleTimer - dt);
  }

  let dx = 0;
  let dy = 0;

  if (keys["w"] || keys["arrowup"]) dy -= 1;
  if (keys["s"] || keys["arrowdown"]) dy += 1;
  if (keys["a"] || keys["arrowleft"]) dx -= 1;
  if (keys["d"] || keys["arrowright"]) dx += 1;

  if (dx !== 0 || dy !== 0) {
    const len = Math.hypot(dx, dy);
    dx /= len;
    dy /= len;
    player.x += dx * player.speed * dt;
    player.y += dy * player.speed * dt;
  }

  player.angle = Math.atan2(mouse.y - player.y, mouse.x - player.x);
  player.x = Math.max(player.radius, Math.min(GAME_WIDTH - player.radius, player.x));
  player.y = Math.max(player.radius, Math.min(GAME_HEIGHT - player.radius, player.y));

  for (const obs of obstacles) {
    resolveCircleRectCollision(player, obs);
  }
}

function setState(newState) {
  if (newState === gameState.current) return;
  if (newState === GAME_STATES.LEVEL_COMPLETE) {
    playSfx("complete");
  } else if (newState === GAME_STATES.GAME_OVER) {
    playSfx("gameOver");
  }
  gameState.current = newState;
}

function updateSurvivors(dt) {
  let remaining = 0;

  if (gameState.rescueComboTimer > 0) {
    gameState.rescueComboTimer = Math.max(0, gameState.rescueComboTimer - dt);
    if (gameState.rescueComboTimer === 0) {
      gameState.rescueCombo = 0;
    }
  }

  for (const s of survivors) {
    if (s.rescued) {
      if (s.rescueAnim > 0) {
        s.rescueAnim = Math.max(0, s.rescueAnim - dt * 2.5);
      }
      continue;
    }

    const hitByBoomerang =
      boomerang.active &&
      Math.hypot(boomerang.x - s.x, boomerang.y - s.y) <= boomerang.radius + s.radius;
    const hitByPlayer =
      Math.hypot(player.x - s.x, player.y - s.y) <= player.radius + s.radius;

    if (hitByBoomerang || hitByPlayer) {
      s.rescued = true;
      s.rescueAnim = 1;
      playSfx("rescue");

      gameState.rescueCombo =
        gameState.rescueComboTimer > 0 ? gameState.rescueCombo + 1 : 1;
      gameState.rescueComboTimer = 2.5;

      const rescuePoints = 100;
      const comboBonus = (gameState.rescueCombo - 1) * 50;
      const points = rescuePoints + comboBonus;
      gameState.score += points;

      floatingTexts.push({
        text: `+${points}${gameState.rescueCombo > 1 ? ` x${gameState.rescueCombo}` : ""}`,
        x: s.x,
        y: s.y - 24,
        life: 1,
        color: gameState.rescueCombo > 1 ? "#ffb703" : "#2ec4b6",
      });
    } else {
      remaining++;
    }
  }

  if (survivors.length > 0 && remaining === 0) {
    gameState.timeBonus = Math.max(0, Math.round((120 - gameState.levelTime) * 10));
    gameState.score += gameState.timeBonus;
    setState(GAME_STATES.LEVEL_COMPLETE);
  }
}

function updateFloatingTexts(dt) {
  for (const ft of floatingTexts) {
    ft.y -= 35 * dt;
    ft.life = Math.max(0, ft.life - dt * 1.25);
  }

  let writeIndex = 0;
  for (let readIndex = 0; readIndex < floatingTexts.length; readIndex++) {
    if (floatingTexts[readIndex].life > 0) {
      floatingTexts[writeIndex++] = floatingTexts[readIndex];
    }
  }
  floatingTexts.length = writeIndex;
}

function updateHazards(dt) {
  for (const h of hazards) {
    if (h.stunnedTimer > 0) {
      h.stunnedTimer = Math.max(0, h.stunnedTimer - dt);
    } else {
      const segLen = Math.hypot(h.endX - h.startX, h.endY - h.startY) || 1;
      h.t += ((h.speed * dt) / segLen) * h.dir;
      if (h.t >= 1) {
        h.t = 1;
        h.dir = -1;
      } else if (h.t <= 0) {
        h.t = 0;
        h.dir = 1;
      }
      h.x = h.startX + (h.endX - h.startX) * h.t;
      h.y = h.startY + (h.endY - h.startY) * h.t;
    }

    // Boomerang stuns hazard on hit
    if (
      boomerang.active &&
      h.stunnedTimer <= 0 &&
      Math.hypot(boomerang.x - h.x, boomerang.y - h.y) <= boomerang.radius + h.radius
    ) {
      h.stunnedTimer = 1.6;
      boomerang.phase = "RETURN";
    }

    // Hazard damages/knocks back player when active
    if (
      h.stunnedTimer <= 0 &&
      player.invincibleTimer <= 0 &&
      Math.hypot(player.x - h.x, player.y - h.y) <= player.radius + h.radius
    ) {
      player.health = Math.max(0, player.health - 1);
      player.hitFlash = 0.4;
      player.invincibleTimer = 1.2;
      playSfx("hit");
      const dx = player.x - h.x;
      const dy = player.y - h.y;
      const dist = Math.hypot(dx, dy) || 1;
      player.x += (dx / dist) * 28;
      player.y += (dy / dist) * 28;

      if (player.health <= 0) {
        setState(GAME_STATES.GAME_OVER);
      }
    }
  }
}

function update(dt) {
  gameState.elapsedTime += dt;

  switch (gameState.current) {
    case GAME_STATES.MENU:
      break;
    case GAME_STATES.PLAYING:
      gameState.levelTime += dt;
      updatePlayer(dt);
      updateBoomerang(dt);
      updateHazards(dt);
      updateSurvivors(dt);
      updateFloatingTexts(dt);
      break;
    case GAME_STATES.PAUSED:
      break;
    case GAME_STATES.LEVEL_COMPLETE:
      break;
    case GAME_STATES.GAME_OVER:
      break;
    case GAME_STATES.VICTORY:
      break;
  }
}

function drawBackground() {
  ctx.fillStyle = "#0b132b";
  ctx.fillRect(0, 0, GAME_WIDTH, GAME_HEIGHT);

  ctx.strokeStyle = "rgba(65, 90, 119, 0.2)";
  ctx.lineWidth = 1;
  const gridSize = 45;
  for (let x = 0; x <= GAME_WIDTH; x += gridSize) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, GAME_HEIGHT);
    ctx.stroke();
  }
  for (let y = 0; y <= GAME_HEIGHT; y += gridSize) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(GAME_WIDTH, y);
    ctx.stroke();
  }
}

function drawRoundRect(x, y, w, h, r) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

function renderMenu() {
  ctx.fillStyle = "#ffb703";
  ctx.font = "bold 48px Segoe UI, sans-serif";
  ctx.textAlign = "center";
  ctx.fillText("BOOMERANG RESCUE", GAME_WIDTH / 2, 115);

  ctx.fillStyle = "#adb5bd";
  ctx.font = "18px Segoe UI, sans-serif";
  ctx.fillText("Select a difficulty level to begin your rescue mission", GAME_WIDTH / 2, 160);

  const cards = getMenuCardRects();
  cards.forEach((card, index) => {
    const isHovered = gameState.hoveredLevel === card.id;
    const lift = isHovered ? -6 : 0;

    ctx.save();
    ctx.fillStyle = isHovered ? "#1b263b" : "#131d33";
    ctx.strokeStyle = isHovered ? card.color : "#415a77";
    ctx.lineWidth = isHovered ? 3 : 1.5;
    drawRoundRect(card.x, card.y + lift, card.w, card.h, 12);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = card.color;
    ctx.font = "bold 22px Segoe UI, sans-serif";
    ctx.fillText(card.name, card.x + card.w / 2, card.y + lift + 45);

    ctx.fillStyle = "#e0e1dd";
    ctx.font = "600 16px Segoe UI, sans-serif";
    ctx.fillText(card.title, card.x + card.w / 2, card.y + lift + 82);

    ctx.fillStyle = "#8d99ae";
    ctx.font = "13px Segoe UI, sans-serif";
    ctx.fillText(card.description, card.x + card.w / 2, card.y + lift + 114);

    ctx.fillStyle = card.color;
    ctx.font = "bold 12px Segoe UI, sans-serif";
    ctx.fillText(`Press [${index + 1}] or Click`, card.x + card.w / 2, card.y + lift + 146);
    ctx.restore();
  });

  ctx.fillStyle = "#778da9";
  ctx.font = "14px Segoe UI, sans-serif";
  ctx.fillText("Controls: WASD / Arrows to Move • Mouse to Aim & Throw Boomerang", GAME_WIDTH / 2, 475);
  ctx.fillText(
    `Music: ${audioSettings.musicEnabled ? "ON" : "OFF"} • Press [M] to toggle`,
    GAME_WIDTH / 2,
    500
  );
}

function drawPlayer() {
  // Catch flash ring
  if (boomerang.catchFlash > 0) {
    const alpha = boomerang.catchFlash / 0.25;
    ctx.save();
    ctx.strokeStyle = `rgba(255, 183, 3, ${alpha})`;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(player.x, player.y, player.radius + 10 * (1 - alpha) + 4, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // Charge or cooldown ring around player
  if (boomerang.isCharging && boomerang.charge > 0) {
    ctx.save();
    ctx.strokeStyle = "#ffb703";
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(player.x, player.y, player.radius + 8, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * boomerang.charge);
    ctx.stroke();
    ctx.restore();
  } else if (boomerang.cooldown > 0) {
    const ratio = 1 - boomerang.cooldown / boomerang.cooldownDuration;
    ctx.save();
    ctx.strokeStyle = "rgba(141, 153, 174, 0.7)";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(player.x, player.y, player.radius + 7, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * ratio);
    ctx.stroke();
    ctx.restore();
  }

  ctx.save();
  if (player.invincibleTimer > 0 && Math.floor(player.invincibleTimer * 15) % 2 === 0) {
    ctx.globalAlpha = 0.4;
  }
  ctx.translate(player.x, player.y);
  ctx.rotate(player.angle);

  // Soft shadow
  ctx.fillStyle = "rgba(0, 0, 0, 0.35)";
  ctx.beginPath();
  ctx.arc(2, 4, player.radius, 0, Math.PI * 2);
  ctx.fill();

  // Rescuer body
  ctx.fillStyle = player.hitFlash > 0 ? "#e63946" : "#4cc9f0";
  ctx.strokeStyle = "#e0fbfc";
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(0, 0, player.radius, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Facing visor
  ctx.fillStyle = "#0b132b";
  ctx.beginPath();
  ctx.arc(6, 0, 7, -Math.PI / 2.2, Math.PI / 2.2);
  ctx.fill();

  ctx.restore();
}

function drawAimPreview() {
  const dx = mouse.x - player.x;
  const dy = mouse.y - player.y;
  const dist = Math.hypot(dx, dy);
  if (dist < 1) return;

  const maxRange = boomerang.baseRange + boomerang.charge * boomerang.maxChargeBonus;
  const previewLen = Math.min(dist, maxRange);
  const nx = dx / dist;
  const ny = dy / dist;
  const endX = player.x + nx * previewLen;
  const endY = player.y + ny * previewLen;

  // Dashed trajectory line
  ctx.save();
  ctx.strokeStyle = "rgba(255, 183, 3, 0.45)";
  ctx.lineWidth = 2;
  ctx.setLineDash([7, 7]);
  ctx.lineDashOffset = -gameState.elapsedTime * 40;
  ctx.beginPath();
  ctx.moveTo(player.x, player.y);
  ctx.lineTo(endX, endY);
  ctx.stroke();

  // Custom aiming reticle at mouse
  ctx.setLineDash([]);
  ctx.translate(mouse.x, mouse.y);
  ctx.strokeStyle = "#ffb703";
  ctx.lineWidth = 2;

  ctx.beginPath();
  ctx.arc(0, 0, 11, 0, Math.PI * 2);
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(-16, 0);
  ctx.lineTo(-7, 0);
  ctx.moveTo(7, 0);
  ctx.lineTo(16, 0);
  ctx.moveTo(0, -16);
  ctx.lineTo(0, -7);
  ctx.moveTo(0, 7);
  ctx.lineTo(0, 16);
  ctx.stroke();

  ctx.fillStyle = "#ffb703";
  ctx.beginPath();
  ctx.arc(0, 0, 2.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawBoomerang() {
  if (!boomerang.active) return;

  ctx.save();
  ctx.translate(boomerang.x, boomerang.y);
  ctx.rotate(boomerang.spin);

  ctx.strokeStyle = "#ffb703";
  ctx.lineWidth = 6;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  ctx.beginPath();
  ctx.moveTo(-12, -8);
  ctx.quadraticCurveTo(4, 0, -12, 8);
  ctx.stroke();

  ctx.strokeStyle = "#fb8500";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(-10, -7);
  ctx.quadraticCurveTo(2, 0, -10, 7);
  ctx.stroke();

  ctx.restore();
}

function drawSurvivors() {
  for (const s of survivors) {
    if (s.rescued && s.rescueAnim <= 0) continue;

    ctx.save();
    if (s.rescued) {
      ctx.globalAlpha = s.rescueAnim;
      ctx.translate(s.x, s.y - (1 - s.rescueAnim) * 28);
      ctx.scale(1 + (1 - s.rescueAnim) * 0.4, 1 + (1 - s.rescueAnim) * 0.4);
    } else {
      const bob = Math.sin(gameState.elapsedTime * 4 + s.bobOffset) * 3;
      ctx.translate(s.x, s.y + bob);

      // Distress pulse ring
      const pulse = (gameState.elapsedTime * 1.5 + s.bobOffset) % 1;
      ctx.strokeStyle = `rgba(46, 196, 182, ${1 - pulse})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, s.radius + pulse * 14, 0, Math.PI * 2);
      ctx.stroke();

      // SOS label
      ctx.fillStyle = "#90e0ef";
      ctx.font = "bold 10px Segoe UI, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText("SOS", 0, -s.radius - 8);
    }

    // Survivor body
    ctx.fillStyle = "#2ec4b6";
    ctx.strokeStyle = "#cbf3f0";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, s.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Inner heart/cross icon
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(-2, -6, 4, 12);
    ctx.fillRect(-6, -2, 12, 4);

    ctx.restore();
  }
}

function drawObstacles() {
  for (const obs of obstacles) {
    ctx.save();
    if (obs.type === "wall") {
      ctx.fillStyle = "#334155";
      ctx.strokeStyle = "#64748b";
      ctx.lineWidth = 2;
      drawRoundRect(obs.x, obs.y, obs.w, obs.h, 6);
      ctx.fill();
      ctx.stroke();

      // Inner bevel highlight
      ctx.strokeStyle = "rgba(255, 255, 255, 0.12)";
      ctx.lineWidth = 1;
      drawRoundRect(obs.x + 4, obs.y + 4, obs.w - 8, obs.h - 8, 4);
      ctx.stroke();
    } else if (obs.type === "water") {
      ctx.fillStyle = "rgba(14, 116, 144, 0.55)";
      ctx.strokeStyle = "#22d3ee";
      ctx.lineWidth = 1.5;
      drawRoundRect(obs.x, obs.y, obs.w, obs.h, 6);
      ctx.fill();
      ctx.stroke();

      // Animated water ripple lines
      const waveOffset = Math.sin(gameState.elapsedTime * 3) * 4;
      ctx.strokeStyle = "rgba(165, 243, 252, 0.35)";
      ctx.beginPath();
      ctx.moveTo(obs.x + 12, obs.y + obs.h / 2 + waveOffset);
      ctx.lineTo(obs.x + obs.w - 12, obs.y + obs.h / 2 - waveOffset);
      ctx.stroke();
    }
    ctx.restore();
  }
}

function drawHazards() {
  for (const h of hazards) {
    ctx.save();

    // Patrol track line
    ctx.strokeStyle = "rgba(230, 57, 70, 0.2)";
    ctx.lineWidth = 2;
    ctx.setLineDash([4, 6]);
    ctx.beginPath();
    ctx.moveTo(h.startX, h.startY);
    ctx.lineTo(h.endX, h.endY);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.translate(h.x, h.y);
    const isStunned = h.stunnedTimer > 0;
    const rot = isStunned ? 0 : gameState.elapsedTime * 6;
    ctx.rotate(rot);

    // Outer hazard spikes
    ctx.strokeStyle = isStunned ? "#64748b" : "#ff4d6d";
    ctx.lineWidth = 2.5;
    for (let i = 0; i < 4; i++) {
      ctx.rotate(Math.PI / 2);
      ctx.beginPath();
      ctx.moveTo(0, -h.radius - 4);
      ctx.lineTo(0, h.radius + 4);
      ctx.stroke();
    }

    // Core body
    ctx.fillStyle = isStunned ? "#334155" : "#e63946";
    ctx.strokeStyle = isStunned ? "#94a3b8" : "#ffb3c1";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, h.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.restore();
  }
}

function drawFloatingTexts() {
  for (const ft of floatingTexts) {
    ctx.save();
    ctx.globalAlpha = Math.max(0, ft.life);
    ctx.fillStyle = ft.color;
    ctx.font = "bold 16px Segoe UI, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(ft.text, ft.x, ft.y);
    ctx.restore();
  }
}

function renderPlaying() {
  const level = LEVEL_CONFIGS.find((l) => l.id === gameState.selectedLevel);
  const layout = LEVEL_LAYOUTS[gameState.selectedLevel];
  if (layout && layout.bgTint) {
    ctx.fillStyle = layout.bgTint;
    ctx.fillRect(0, 0, GAME_WIDTH, GAME_HEIGHT);
  }

  const rescuedCount = survivors.filter((s) => s.rescued).length;
  ctx.fillStyle = "rgba(255, 255, 255, 0.18)";
  ctx.font = "bold 18px Segoe UI, sans-serif";
  ctx.textAlign = "left";
  ctx.fillText(
    `${level.name} — Rescued: ${rescuedCount}/${survivors.length} • Score: ${gameState.score}`,
    20,
    32
  );

  drawObstacles();
  drawHazards();
  drawSurvivors();
  drawAimPreview();
  drawBoomerang();
  drawPlayer();
  drawFloatingTexts();
}

function renderLevelComplete() {
  renderPlaying();
  ctx.fillStyle = "rgba(11, 19, 43, 0.82)";
  ctx.fillRect(0, 0, GAME_WIDTH, GAME_HEIGHT);

  ctx.fillStyle = "#2ec4b6";
  ctx.font = "bold 40px Segoe UI, sans-serif";
  ctx.textAlign = "center";
  ctx.fillText("ALL SURVIVORS RESCUED!", GAME_WIDTH / 2, GAME_HEIGHT / 2 - 55);

  ctx.fillStyle = "#ffb703";
  ctx.font = "bold 26px Segoe UI, sans-serif";
  ctx.fillText(`Final Score: ${gameState.score}`, GAME_WIDTH / 2, GAME_HEIGHT / 2 - 8);

  ctx.fillStyle = "#adb5bd";
  ctx.font = "16px Segoe UI, sans-serif";
  ctx.fillText(
    `Clear Time: ${gameState.levelTime.toFixed(1)}s  •  Time Bonus: +${gameState.timeBonus}`,
    GAME_WIDTH / 2,
    GAME_HEIGHT / 2 + 28
  );

  ctx.fillStyle = "#e0e1dd";
  ctx.font = "18px Segoe UI, sans-serif";
  ctx.fillText("Press Enter or Space to return to Menu", GAME_WIDTH / 2, GAME_HEIGHT / 2 + 72);
}

function renderGameOver() {
  renderPlaying();
  ctx.fillStyle = "rgba(11, 19, 43, 0.82)";
  ctx.fillRect(0, 0, GAME_WIDTH, GAME_HEIGHT);

  ctx.fillStyle = "#e63946";
  ctx.font = "bold 44px Segoe UI, sans-serif";
  ctx.textAlign = "center";
  ctx.fillText("MISSION FAILED", GAME_WIDTH / 2, GAME_HEIGHT / 2 - 24);

  ctx.fillStyle = "#e0e1dd";
  ctx.font = "18px Segoe UI, sans-serif";
  ctx.fillText("Press [R] to Retry  •  [Enter / ESC] for Menu", GAME_WIDTH / 2, GAME_HEIGHT / 2 + 24);
}

function render() {
  drawBackground();

  if (gameState.current === GAME_STATES.MENU) {
    renderMenu();
  } else if (gameState.current === GAME_STATES.PLAYING) {
    renderPlaying();
  } else if (gameState.current === GAME_STATES.LEVEL_COMPLETE) {
    renderLevelComplete();
  } else if (gameState.current === GAME_STATES.GAME_OVER) {
    renderGameOver();
  }
}

function gameLoop(timestamp) {
  if (!gameState.lastTime) {
    gameState.lastTime = timestamp;
  }
  const dt = Math.min((timestamp - gameState.lastTime) / 1000, 0.05);
  gameState.lastTime = timestamp;

  if (!document.hidden) {
    update(dt);
    render();
  }

  requestAnimationFrame(gameLoop);
}

requestAnimationFrame(gameLoop);
