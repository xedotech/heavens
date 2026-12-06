# HEAVEN'S GATE

An open-world action game that runs entirely in your browser — no engine, no
frameworks, no downloads. The whole city, every sound, and every character is
generated procedurally at boot from ~6,000 lines of dependency-free
JavaScript.

![genre] open world · missions · driving · shooting · life sim
![platform] any desktop browser (Chrome / Edge / Firefox / Safari) · keyboard+mouse · gamepad

## Play

**Instant (dev):** clone, then open `index.html` — or serve the folder with any
static server:

```bash
npx serve .        # or: python -m http.server, or node serve.mjs 8077
```

**Deploy to GitHub Pages in 5 minutes:**

1. Create a repository and push this folder (it's the whole site).
2. Repo → Settings → Pages → Source: *Deploy from a branch* → `main` / root.
3. Done. The game is live at `https://<you>.github.io/<repo>/` and served
   globally. No build step exists — what's in the repo is what ships.

Because there are zero dependencies, the folder also deploys unchanged to
Netlify, Vercel, Cloudflare Pages, itch.io (zip upload), or a USB stick.

## What's inside

- **A 13×13-block island city** (6 districts: glass-tower Downtown, Neon
  Strip, brick Old Town, Palm Heights, container Docks, Greenway parks) with
  traffic lights, street lamps, a beach, a swimmable ocean, and a pier with a
  working ferris wheel.
- **A living population** — 90+ pedestrians with day/night schedules, jobs,
  chat pairs, panic/flee behavior, and inspectable name chips; traffic AI with
  lanes, lights, and kinematic-to-physics collisions.
- **Systems** — 5-star wanted system with LOS evasion and police escalation,
  day/night cycle with weather, apartments (sleep/wardrobe), shops (guns,
  hospital, garage respray/repair), collectible shards, achievements, stats.
- **Story** — a 10-mission campaign ("WAKE UP CALL" → broadcast finale) with
  dialog cinematics, chases, stealth, a boss fight, plus courier/race side
  jobs.
- **Feel** — first/known third-person camera with collision pull-in, arcade
  car physics with handbrake drifts, hitmarks, screen shake, film grain, ACES
  tonemapping.
- **Audio** — 100% synthesized WebAudio: SFX, engine/siren/rain loops, and a
  4-station radio with original generative tracks.
- **Access** — rebindable-quality settings (FOV, sensitivity, invert Y,
  quality presets, volume buses, FPS overlay, reduced motion), gamepad edge
  detection, autosave every 30 s to localStorage.

## Performance

7 draw calls for the entire frame (everything is instanced), zero per-frame
allocation, ~12–20 MB JS heap, 60 fps with the full crowd at 1280×720 on a
mid-range GPU — and adaptive resolution/crowd scaling on weaker hardware.
See [BENCHMARKS.md](BENCHMARKS.md) for methodology and numbers.

## Self-test & QA

The build ships with its own test lab:

```bash
node test/pass1.mjs   # 17 checks: boot, world, walking, driving, shooting
node test/pass2.mjs   # 21 checks: missions, shops, map, radio, wanted, saves
node test/api-check.mjs  # cross-file API existence audit
node test/bench.mjs   # performance capture (writes JSON to stdout)
```

In-game: append `?selftest=1` to the URL for the 18-test engine selftest,
`?debug=1` for the debug overlay. Errors surface in a visible on-page trap so
automated runs can read them.

## Controls

| Input | Action |
|---|---|
| WASD / arrows | move / drive |
| mouse | look (pointer-lock) · LMB fire · RMB aim |
| E | enter/exit vehicles, talk, shops, missions |
| F | fire (foot) · Space jump / handbrake · Shift sprint |
| R reload · Q aim · B radio (in car) · H horn |
| 1–4 weapons · wheel scrolls too |
| M map · T quick-cheat · P/Esc pause |
| Gamepad | sticks move/look, triggers fire/aim, A jump/handbrake, Y interact |

## License

MIT — see [LICENSE](LICENSE). Made as a one-shot build exercise: one agent,
one codebase, no assets, no libraries.
