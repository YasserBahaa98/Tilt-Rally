# Technical Preferences

<!-- project.yaml at the repo root is the machine-readable source of truth for
     engine, specialists, naming, performance, platform, and testing.framework.
     This file is the human-readable LEGACY FALLBACK: agents and skills resolve
     each key from project.yaml first and fall back here only when the
     project.yaml key is absent. /setup-engine dual-writes both.
     Forbidden patterns and allowed libraries are NOT migrated — they live only
     in this file. Populated by /setup-engine; updated as decisions are made. -->

## Engine & Language

- **Engine**: Web (Vite 8.4.1)
- **Language**: TypeScript
- **Rendering**: three.js (WebGL), toon-shaded, auto quality governor (High/Low, render scale)
- **Physics**: none (own fixed 60 Hz kart sim in `src/sim/`)

## Input & Platform

<!-- Written by /setup-engine. Read by /ux-design, /ux-review, /test-setup, /team-ui, and /dev-story -->
<!-- to scope interaction specs, test helpers, and implementation to the correct input methods. -->

- **Target Platforms**: Web — Chrome/Edge on a laptop (Intel UHD 770 class iGPU), shown on a TV over HDMI
- **Input Methods**: Phones as tilt controllers (Wii-Phone package), keyboard, mouse for menus
- **Primary Input**: iPhone tilt + touch buttons via Wii-Phone (do not modify the Wii-Phone package)
- **Gamepad Support**: None
- **Touch Support**: Full (on the phone controller)
- **Platform Notes**: 1–6 local players on one screen; menus must fit 16:9 TV and short laptop windows

## Naming Conventions

- **Classes**: PascalCase
- **Variables**: camelCase
- **Signals/Events**: on<Event>
- **Files**: lowercase, short (e.g. `kart.ts`, `items.ts`)
- **Scenes/Prefabs**: n/a
- **Constants**: SCREAMING_SNAKE

## Performance Budgets

- **Target Framerate**: 60 fps (sim fixed at 60 Hz; render interpolated)
- **Frame Budget**: 4 players avg ≤ 12 ms, p99 ≤ 16.7 ms; 6 players avg ≤ 16.7 ms; no mid-race hitch > 35 ms (UHD 770, see docs/M2-REPORT.md)
- **Draw Calls**: not budgeted yet
- **Memory Ceiling**: not budgeted yet

## Testing

- **Framework**: node:test (`npm test`, `test/*.test.ts`), `npm run typecheck`
- **Minimum Coverage**: [TO BE CONFIGURED]
- **Required Tests**: Balance formulas, gameplay systems, networking (if applicable)

## Forbidden Patterns

<!-- Add patterns that should never appear in this project's codebase -->
- [None configured yet — add as architectural decisions are made]

## Allowed Libraries / Addons

<!-- Add approved third-party dependencies here -->
- [None configured yet — add as dependencies are approved]

## Architecture Decisions Log

<!-- Quick reference linking to full ADRs in docs/architecture/ -->
- [No ADRs yet — use /architecture-decision to create one]

## Engine Specialists

<!-- Written by /setup-engine when engine is configured. -->
<!-- Read by /code-review, /architecture-decision, /architecture-review, and team skills -->
<!-- to know which specialist to spawn for engine-specific validation. -->

- **Primary**: lead-programmer (Web has no engine specialist)
- **Language/Code Specialist**: [TO BE CONFIGURED]
- **Shader Specialist**: [TO BE CONFIGURED]
- **UI Specialist**: [TO BE CONFIGURED]
- **Additional Specialists**: [TO BE CONFIGURED]
- **Routing Notes**: [TO BE CONFIGURED]

### File Extension Routing

<!-- Skills use this table to select the right specialist per file type. -->
<!-- If a row says [TO BE CONFIGURED], fall back to Primary for that file type. -->

| File Extension / Type | Specialist to Spawn |
|-----------------------|---------------------|
| Game code (primary language) | [TO BE CONFIGURED] |
| Shader / material files | [TO BE CONFIGURED] |
| UI / screen files | [TO BE CONFIGURED] |
| Scene / prefab / level files | [TO BE CONFIGURED] |
| Native extension / plugin files | [TO BE CONFIGURED] |
| General architecture review | Primary |
