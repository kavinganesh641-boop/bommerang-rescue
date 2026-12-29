# Boomerang Rescue

Boomerang Rescue is a browser-based 2D action rescue game built with HTML5 Canvas, CSS, and vanilla JavaScript.

## Features

- Easy, medium, and hard difficulty levels
- Player movement, aiming, charged boomerang throws, and catch mechanics
- Survivors, obstacles, hazards, health, and invincibility frames
- Rescue combos, score feedback, and time bonuses
- Synthesized sound effects and optional background music
- Responsive layout, keyboard focus, canvas instructions, and reduced-motion support

## Controls

| Action | Control |
| --- | --- |
| Move | WASD or arrow keys |
| Aim | Mouse |
| Charge and throw boomerang | Hold and release the left mouse button |
| Select a level | Click a level card or press 1, 2, or 3 |
| Toggle background music | M |
| Return to the menu | Escape during play |
| Retry the failed level | R on the game-over screen |
| Return to the menu after completion/game over | Enter or Space |

## Run locally

The game has no package manager or build step. Serve the project directory with any static HTTP server.

### Option 1: Open the file

Open `index.html` directly in a modern browser.

### Option 2: Use Python

From the project directory:

```powershell
python -m http.server 8000
```

Then visit <http://localhost:8000>.

### Option 3: Use Node.js

If `npx` is available:

```powershell
npx serve .
```

Browser audio starts after a user interaction because browsers normally block autoplay.

## Project structure

- `index.html` - page structure, canvas, metadata, and accessibility labels
- `style.css` - layout, responsive styling, focus styling, and reduced-motion support
- `game.js` - game states, rendering, controls, physics, scoring, audio, and gameplay loop
- `README.md` - project setup and GitHub documentation

## Scoring

- Each rescue gives 100 base points.
- Consecutive rescues within 2.5 seconds receive a 50-point combo bonus per additional rescue.
- A level-complete time bonus is calculated as up to 10 points for each second saved from a 120-second target.
- The level-complete screen displays the final score, clear time, and time bonus.

## Browser support

Use a current version of Chrome, Edge, Firefox, or Safari. The game requires JavaScript and HTML5 Canvas support. Web Audio is used for sound effects and music.

## GitHub setup

This repository uses the remote:

```text
https://github.com/kavinganesh641-boop/bommerang-rescue.git
```

Clone it:

```powershell
git clone https://github.com/kavinganesh641-boop/bommerang-rescue.git
cd bommerang-rescue
```

Run the local setup commands above to play the game.

## Git workflow

Configure the repository identity once:

```powershell
git config --local user.name "kavinganesh641-boop"
git config --local user.email "kavinganesh641@gmail.com"
```

Create or update files, review changes, and commit:

```powershell
git status
git add .
git commit -m "Describe the changes"
git push origin main
```

To avoid committing generated or temporary files, add them to `.gitignore` when the project introduces build output or tooling.

## GitHub Pages

Because the project is a static site, it can be hosted with GitHub Pages:

1. Open the repository on GitHub.
2. Go to **Settings > Pages**.
3. Under **Build and deployment**, select **Deploy from a branch**.
4. Select the `main` branch and `/ (root)` folder.
5. Save and wait for GitHub to publish the site.

## Contributing

1. Create a focused branch.
2. Make and test the changes locally.
3. Run `git diff --check`.
4. Commit with a clear message.
5. Push the branch and open a pull request.
