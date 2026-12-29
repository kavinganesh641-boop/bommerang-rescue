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
  lastTime: 0,
  elapsedTime: 0,
};

function setState(newState) {
  gameState.current = newState;
}

function update(dt) {
  gameState.elapsedTime += dt;

  switch (gameState.current) {
    case GAME_STATES.MENU:
      break;
    case GAME_STATES.PLAYING:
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

function render() {
  drawBackground();

  ctx.fillStyle = "#ffb703";
  ctx.font = "bold 42px Segoe UI, sans-serif";
  ctx.textAlign = "center";
  ctx.fillText("BOOMERANG RESCUE", GAME_WIDTH / 2, GAME_HEIGHT / 2 - 20);

  ctx.fillStyle = "#8d99ae";
  ctx.font = "18px Segoe UI, sans-serif";
  const pulse = 0.65 + 0.35 * Math.sin(gameState.elapsedTime * 3);
  ctx.globalAlpha = pulse;
  ctx.fillText(`State: ${gameState.current} — Engine Ready`, GAME_WIDTH / 2, GAME_HEIGHT / 2 + 24);
  ctx.globalAlpha = 1;
}

function gameLoop(timestamp) {
  if (!gameState.lastTime) {
    gameState.lastTime = timestamp;
  }
  const dt = Math.min((timestamp - gameState.lastTime) / 1000, 0.05);
  gameState.lastTime = timestamp;

  update(dt);
  render();

  requestAnimationFrame(gameLoop);
}

requestAnimationFrame(gameLoop);
