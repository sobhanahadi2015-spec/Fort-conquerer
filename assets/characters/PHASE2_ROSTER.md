# Phase 2 Roster Manifest — status per creature × element

Elements (exactly six): HYDRO · ELECTRO · PYRO · CRYO · GEO · LIGHT
Base form = neutral design reference (not a 7th element). Naming: `<creature>_<element>.png`.

## ✅ Complete (base + all 6 elements, transparent PNG)
- **Gel Lumi slime** — `mini_monsters/slime_{base,hydro,electro,pyro,cryo,geo,light}.png`
- **Silvane wolf** — `animals/wolf_{base,hydro,electro,pyro,cryo,geo,light}.png`

## 🔄 Partial
- **Kaelvor shadow knight** — base + electro + light done; hydro/pyro/cryo/geo next round
- **Mori mushroom warrior** — base done; all 6 canonical forms next round
  (legacy `mushroom_nature.png` / `mushroom_shadow.png` are archived non-playable art)

## ⏳ New categories (base concept + battle next, then 6 forms each)
- Infantry: giant iron robots, giant elemental knights, minotaurs, orcs, ninjas
- Mages: elven mages, human mages (elemental clothing/staff/spell identity)
- Animals: giant crabs

## ⏳ Effects library (separate from sprites)
- Done: `effects/hydro/hydro_projectile.png`, `effects/pyro/pyro_impact.png`
- Remaining 28 files: 6 elements × (idle_aura, attack, projectile, impact, special)

Legacy prototype filenames (`*_fire`, `*_ice`, `*_lightning`) are preserved
untouched; canonical Phase-2 files (`*_pyro`, `*_cryo`, `*_electro`) are
exports of the same approved art under the new naming standard.
