# Phase 2 Roster Manifest — status per creature × element

Elements (exactly seven): HYDRO · ELECTRO · PYRO · CRYO · GEO · LIGHT · ANEMO (permanent)
Base form = neutral design reference (not a 7th element). Naming: `<creature>_<element>.png`.

## ✅ Complete (base + all 7 elements, transparent PNG)
- **Gel Lumi slime** — `mini_monsters/slime_{base,hydro,electro,pyro,cryo,geo,light,anemo}.png`
- **Silvane wolf** — `animals/wolf_{base,hydro,electro,pyro,cryo,geo,light,anemo}.png`
- **Mori mushroom warrior** — `infantry/mushroom_{base,hydro,electro,pyro,cryo,geo,light,anemo}.png`

## 🔄 Partial
- **Kaelvor shadow knight** — base + electro + light + anemo done (3/7); hydro/pyro/cryo/geo next round
  (legacy `mushroom_nature.png` / `mushroom_shadow.png` are archived non-playable art)

## ⏳ New categories (base concept + battle next, then 6 forms each)
- Infantry: giant iron robots, giant elemental knights, minotaurs, orcs, ninjas
- Mages: elven mages, human mages (elemental clothing/staff/spell identity)
- Animals: giant crabs

## ⏳ Effects library (separate from sprites)
- Done: `effects/hydro/hydro_projectile.png`, `effects/pyro/pyro_impact.png`
- Remaining 33 files: 7 elements × (idle_aura, attack, projectile, impact, special), minus 2 done

Legacy prototype filenames (`*_fire`, `*_ice`, `*_lightning`) are preserved
untouched; canonical Phase-2 files (`*_pyro`, `*_cryo`, `*_electro`) are
exports of the same approved art under the new naming standard.
