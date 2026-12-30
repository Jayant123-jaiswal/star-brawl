# Star Brawl

Fast-paced **Mini Militia-style twin-stick online space combat arena** with 3D-shaded visuals, procedural Web Audio SFX & synthwave music, smart AI bots, and live **QR/Code knockout tournaments** — built for both **laptop** and **phone**.

## Run locally
1. Install Node.js (LTS).
2. Open a terminal inside `star-brawl`.
3. Run `npm install`
4. Run `npm start`
5. Open `http://localhost:3000`

> Do not open `index.html` directly — the game requires `server.js` for real-time multiplayer, tournaments, and QR code generation.

## Play together online & on Wi-Fi
- **Same Wi-Fi (Phone + Laptop):** Start the server on your laptop and open **Tournament → Host Lobby**. Star Brawl automatically detects your laptop's Wi-Fi IPv4 address (`http://192.168.x.x:3000/?room=CODE`) so friends on phones simply **scan the QR code** or type the 4-character lobby code to join and play together!
- **Over the internet:** Deploy the `star-brawl` folder to any Node host with WebSocket support (Render, Railway, Fly.io, etc.) with build command `npm install` and start command `npm start`.

## Modes
- **Play Online:** Live free-for-all rooms (up to 6 players, bots fill up to 4). New players join active matches smoothly without resetting the game!
- **Tournament (2–20 pilots):** Host a knockout lobby with QR code, 4-char join code, live quick-chat & emotes, host spectate toggle, kick controls, explicit BYE rounds for odd counts, and live match spectating.
- **Practice vs Bots:** Solo instant dogfight against 3 AI aces on selectable arenas (`Nebula Drift`, `Asteroid Belt`, `Reactor Ring`).

## Controls
- **Laptop:** `WASD` / `Arrow Keys` to fly · **Mouse** to aim (laser sight!) · **Left Click** / `Space` to fire · **Shift** / **Right Click** for Nitro Dash · `Esc` / `P` for Settings.
- **Phone / Tablet:** **Left Joystick** to fly · **Right Joystick** to aim 360° & auto-fire (or tap **FIRE**) · **⚡ BOOST** button for Nitro Dash.

## Pickups
- **W** Spread Cannon (5-bolt plasma volley)
- **R** Nova Rocket (smoking warhead with splash damage)
- **L** Railgun (instant piercing beam)
- **+** Repair (+40 HP)
- **S** Shield (absorbing energy dome)
- **»** Overdrive (speed + fire rate boost)
