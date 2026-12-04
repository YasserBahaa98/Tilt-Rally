# Tilt Rally

An original kart racer for 1–6 friends in split screen on one laptop or TV, played with iPhones as steering wheels. Built with Three.js on top of the [Wii-Phone](https://github.com/YasserBahaa98/Wii-Phone) phone-remote package. $0, hosted on Cloudflare's free tier.

> **Status:** playable slice. One track (Sunset Coast), Buggy and Hot Rod, Nitro / Bounce Orb / Sticky Mine, drifting with a 3-tier mini-turbo, split screen for 1–6, lobby → race → results. Placeholder models; the Blender art and the look pass are next. See the [design](docs/superpowers/specs/2026-12-04-tilt-rally-design.md), the [plan](docs/superpowers/plans/2026-12-04-tilt-rally-slice.md) and the [playtest checklist](docs/PLAYTEST-1.md).

## How to play

1. Open the game on the laptop (full screen, F11), ideally on a TV over HDMI.
2. Each player scans the QR code with their iPhone, opens it in Safari and taps Start.
3. Tilt to pick a vehicle, press **Gas** when ready. The race starts 3 s after everyone is ready.
4. Hold the phone sideways like a wheel. **Gas** and **Brake** at the bottom, **Drift** above Brake, **Item** above Gas (Item also counts as gas). **Look back** in the middle.
5. Drift: hold Drift while turning. Sparks go blue → orange → purple; release on the gas for a boost.

## Setup

This repo uses the phone package straight from a Wii-Phone checkout next to it, until the package is on npm:

```
Github Repos/
  Wii Remote/    git clone https://github.com/YasserBahaa98/Wii-Phone "Wii Remote"  (then npm install)
  Tilt-Rally/    this repo
```

## Run it locally

```sh
npm install        # in Wii Remote first, then here
npm run dev        # http://localhost:5175 (also run the Wii-Phone worker and controller dev servers)
npm test
npm run typecheck
```

Without `.env.local` the game uses the local Wii-Phone servers (`ws://localhost:8787`, `http://localhost:5174/`).

URL options for development:

| Option | What it does |
|---|---|
| `?keys=1` or `?keys=2` | Keyboard seats. Set 1: arrows, Right Shift drift, Enter item, / look back. Set 2: WASD, Q drift, E item, R look back. In the lobby, left/right picks a vehicle and up is ready. |
| `?dummies=N` | Adds N autopilot seats (up to 6), always ready. |
| `?stats` | Frame time (avg and 99th percentile), draw calls, triangles and GPU name. |
| `?aa` | Turns on antialiasing. |

## Deploy (Cloudflare free tier)

1. Deploy the Wii-Phone Worker and controller first (see its README).
2. Create `.env.local` here (git-ignored):
   ```
   VITE_SERVER=wss://wii-phone-server.YOU.workers.dev
   VITE_CONTROLLER=https://wii-phone.YOU.workers.dev/
   ```
3. `npm run deploy` builds the game and deploys it as a static-assets Worker named `tilt-rally`. Open `https://tilt-rally.YOU.workers.dev` on the laptop.

## Performance

Measured on an Intel UHD 770 (integrated graphics), Chrome, 1920×1080, 6 split-screen views on Sunset Coast, 60 s: 4.4–5.8 ms per frame on average, 99th percentile under 10 ms, about 134 draw calls. The target is a steady 60 fps (16.7 ms).
