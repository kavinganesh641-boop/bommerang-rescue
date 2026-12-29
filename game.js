const canvas = document.getElementById("gameCanvas");
const ctx = canvas.getContext("2d");

const GAME_WIDTH = canvas.width;
const GAME_HEIGHT = canvas.height;

function drawInitialScreen() {
  ctx.fillStyle = "#0b132b";
  ctx.fillRect(0, 0, GAME_WIDTH, GAME_HEIGHT);

  ctx.fillStyle = "#ffb703";
  ctx.font = "bold 42px Segoe UI, sans-serif";
  ctx.textAlign = "center";
  ctx.fillText("BOOMERANG RESCUE", GAME_WIDTH / 2, GAME_HEIGHT / 2 - 20);

  ctx.fillStyle = "#8d99ae";
  ctx.font = "18px Segoe UI, sans-serif";
  ctx.fillText("Initializing Game Engine...", GAME_WIDTH / 2, GAME_HEIGHT / 2 + 24);
}

drawInitialScreen();
