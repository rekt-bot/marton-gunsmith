# Rhea — Local Curated Marathon Database & PvP TTK Calculator

A full local recreation of **[rhea.sarl](https://rhea.sarl/)** with 100% locally archived Marathon item, weapon, mod, skin, font, and sprite data — enhanced with live **PvP Time-To-Kill (TTK)** analytics across all Runner shield tiers for every weapon.

## Quick Start

```powershell
npm install
npm run dev
```

Open `http://localhost:5173/` in your browser.

## Deploying to GitHub Pages

This project is pre-configured for **GitHub Pages** (both root/custom domains and `/<repo-name>/` project subpaths):

1. Push this repository to GitHub (`main` or `master` branch).
2. In your GitHub repository, go to **Settings → Pages → Build and deployment** and set **Source** to **GitHub Actions**.
3. The included workflow (`.github/workflows/deploy.yml`) automatically detects your Pages `base_path`, runs `npm run build`, generates `.nojekyll`, `404.html`, and static route entrypoints (`/weapons`, `/items`, `/changelog`, `/cards`), and publishes the site.

## Key Features

- **Complete Weapon & Build Customizer (`/weapons`)**:
  - All **98 weapons, unique variants, and priority weapons** across all 10 weapon classes (`Assault Rifle`, `Hybrid Weapon`, `Machine Gun`, `Pistol`, `Precision Rifle`, `Railgun`, `Shotgun`, `Sniper Rifle`, `Submachine Gun`, `Thrower`).
  - Stacked `.webp` part sprites & animated masked `<video>` weapon skins, with 1-click composite PNG download and enlarged view transitions.
  - Full Mod Slot customization with multi-rarity tier selectors, hover card previews, `SITUATIONAL` perk toggles & stack sliders, and shareable URL query parameters (`?id=...&skin=...&mods=...`).
- **Live PvP TTK Analytics (`PvpTtkPanel`) on Every Weapon**:
  - **All Marathon PvP Runner Health & Shield Configurations**:
    - **Unshielded (Broken)**: `120 HP`
    - **Base / Standard (White)**: `140 HP` (`120 + 20`, 1 Shield Slot)
    - **Enhanced (Green)**: `160 EHP` (`120 + 40`, `Protector V1` +1 Slot / `Reinforced Shields V1` 20 @ 50% DR)
    - **Deluxe (Blue)**: `180 HP` (`120 + 60`, `Protector V2` +2 Slots)
    - **Superior (Purple)**: `200 HP` (`120 + 80`, `Protector V3` +3 Slots)
    - **Prestige (Gold)**: `200 EHP` (`120 + 80`, `Spectre Armor` +3 Slots w/ invis-on-break / `Reinforced Shields V2` 40 @ 50% DR)
  - **Archetype-Accurate Simulation**:
    - Optimal TTK + minimum Headshot/Bodyshot forgiveness mix (`XH YB`) alongside Bodyshot TTK.
    - Live **Stock Base vs Modified Build TTK Deltas** (`-0.13S ↗` / `+0.08S ↘`) whenever equipped mods or situational perks alter damage, precision, RPM, range, magazine, reload, or charge time.
    - Burst-fire inter-burst cooldowns (`D54 Battle Pistol`, `BR33 Volley Rifle`, `BRRT SMG`, `Twin Tap HBR`), multi-pellet shotgun multipliers, spool/overheat RPM toggles (`Conquest LMG`, `V17 Flamethrower`, `V75 SCAR`, `V22 Volt Thrower`), multi-stage charge selectors (`V99 Channel Rifle`, `V66 Lookout`, `V11 Punch`, `V85 Circuit Breaker`, `V00 ZEUS RG`, `ARES RG`), and interactive **Range Falloff TTK Curves**.
- **Full 12-Category Marathon Item Database (`/items`)**:
  - **1,771 item entries** across `Implants` (Head, Torso, Leg, Shields), `Weapon Mods`, `Runner Cores` (all 9 Runner shells), `Backpacks`, `Consumables`, `Equipment`, `Flash Boosts`, `Keys`, `Salvage`, `Schemas` (with interactive unlocked weapon/item previews), `Trinkets`, and `Valuables`.

## Curating & Updating Game Data

- Editable source JSON datasets live in `src_data/`:
  - `src_data/weapons/<weapon-slug>.json` — Per-weapon 101-point stat curves, base ratings, charge stages, skins, and gameplay states.
  - `src_data/weapon_mods/<weapon-hash>.json` — Compatible mods, rating deltas, and perks per weapon.
  - `src_data/items/<category>.json` — All 12 item categories.
  - `scripts/prepare_public_data.py` — Generates normalized `public/api/*` endpoints (including `public/api/pvp-shields.json` for Runner base HP, shield tier HP, and burst delays).
- After editing any file in `src_data/` or `scripts/prepare_public_data.py`, run:
  ```powershell
  npm run sync-data
  ```
- To re-scrape upstream `rhea.sarl` updates in the future:
  ```powershell
  python -u scripts/scrape_rhea.py
  npm run sync-data
  ```
