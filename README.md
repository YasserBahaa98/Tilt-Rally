# Tilt Rally

An original kart racer for 1–6 friends in split screen on one laptop or TV, played with iPhones as steering wheels. Built with Three.js on top of the [Wii-Phone](https://github.com/YasserBahaa98/Wii-Phone) phone-remote package. $0, hosted on Cloudflare's free tier.

> **Status:** designing and building the first playable slice. See the [design](docs/superpowers/specs/2026-12-04-tilt-rally-design.md) and the [plan](docs/superpowers/plans/2026-12-04-tilt-rally-slice.md).

## Setup

This repo uses the phone package straight from a Wii-Phone checkout next to it, until the package is on npm:

```
Github Repos/
  Wii Remote/    git clone https://github.com/YasserBahaa98/Wii-Phone "Wii Remote"  (then npm install)
  Tilt-Rally/    this repo
```

## Run it

```sh
npm install        # in Wii Remote first, then here
npm run dev        # http://localhost:5175 (also run the Wii-Phone worker and controller dev servers)
npm test
npm run typecheck
```
