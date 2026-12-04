/goal Finish Tilt Rally milestone 1 (local split screen, phones as wheels) to polished cartoon kart-racer quality, fully on your own. Don't ask me anything; I'll check the result at the end.

CONTEXT
- Game: F:\Github Repos\Tilt-Rally. Phone package: F:\Github Repos\Wii Remote (Wii-Phone).
- Read first: docs/superpowers/specs/2026-12-04-tilt-rally-design.md, 2026-12-05-look-and-sound-design.md (wins on conflicts), plans/2026-12-05-look-stage-a.md, the ledger .superpowers/sdd/*/progress.md, docs/MUSIC.md.
- Branches: feat/slice (PR #1), feat/look-and-sound (stacked). Wii-Phone PR #4.

DO, IN ORDER
1. Stage A: follow plans/2026-12-05-look-stage-a.md.
2. Stage B (look spec): Hot Rod model, title screen, garage with 3D turntable, track select, results podium, all remaining sounds, music wiring (public/music/*.mp3; run silent if a file is missing; pick files up whenever they appear), Low/High quality with auto step-down and render scale. Write its plan first.
3. Content (first spec, built in the new style):
   - courses Battery Boulevard, Snowglobe Summit, Gearworks Volcano, each with its own trick
   - vehicles Zip, Hover, Brick, Moto
   - items Homing Drone, Shield, EMP, Magnet, Power Surge
   - cups with points and a podium
   - per-player assist toggle

   One plan, staged PRs.
4. Fix the deferred minors in the ledger.

HOW
- Superpowers process: writing-plans, then executing-plans inline. TDD for sim and pure logic. After each stage, a fresh review subagent on the most capable model; fix Critical/Important test-first; ledger minors.
- Quality bar: the "quality bar" section of the look spec. Screenshot every visual task and compare; if anything looks cheap or boxy, iterate before moving on.
- Performance: Low avg ≤ 12 ms, p99 ≤ 16.7 ms at 1920x1080 with 6 views on the Intel UHD 770 (Chrome --force_low_power_gpu, scratchpad perf.mjs). Measure after each stage.
- Original theme (the Wind-Up Isles). Never copy the reference games' themes or characters, or Nintendo IP.
- $0: Cloudflare free tier only. If anything needs payment or a card, stop and tell me.
- Everything made in code. No downloads except the Lilita One font via Google Fonts.
- Ponytail: smallest complete change, no speculative code.
- Validate every phone message (existing parsePad/parseHost).

PERMISSIONS (pre-approved)
- Commit and push freely on feature branches. PRs with why/what/risks and screenshots (pr-assets branch).
- You may merge your own PRs into main, in stack order, once tests, typecheck and the stage review pass.
- You may deploy tilt-rally, wii-phone and wii-phone-server to Cloudflare (free tier) after each stage.
- Make rulings instead of asking; record each in the ledger with its cost if wrong.
- Stop only for payment, secrets, or something destructive beyond the above.

DONE MEANS
- All four steps merged to main in both repos and deployed at https://tilt-rally.yasserb9898.workers.dev.
- npm test and typecheck green.
- Performance measured and within the bar.
- docs/PLAYTEST-2.md written: exact iPhone 13 steps and what to report.
- Final report: what shipped, URLs, performance table, every ruling with its cost if wrong, deferred minors.
