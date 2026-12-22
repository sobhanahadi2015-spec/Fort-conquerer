# Phase 2 Roster Manifest — status per creature × element

Elements (exactly seven): HYDRO · ELECTRO · PYRO · CRYO · GEO · LIGHT · ANEMO (permanent)
Base form = neutral design reference (not a 7th element). Naming: `<creature>_<element>.png`.

## ✅ Complete (base + all 7 elements, transparent PNG)
- **Gel Lumi slime** — `mini_monsters/slime_{base,hydro,electro,pyro,cryo,geo,light,anemo}.png`
- **Silvane wolf** — `animals/wolf_{base,hydro,electro,pyro,cryo,geo,light,anemo}.png`
- **Mori mushroom warrior** — `infantry/mushroom_{base,hydro,electro,pyro,cryo,geo,light,anemo}.png`

## ✅ Complete (base + all 7 elements)
- **Kaelvor shadow knight** — `infantry/shadow_knight_{base,hydro,electro,pyro,cryo,geo,light,anemo}.png`
  (legacy `mushroom_nature.png` / `mushroom_shadow.png` are archived non-playable art)

## ⏳ New categories (base concept done, battle + 7 forms next)
Concept art exists in `assets/concept_art/` (three-quarter, white background):
- `giant_robot_base_concept.png` — Astrak, furnace-core iron giant (prefix: `giant_robot`)
- `minotaur_base_concept.png` — Gorvan, greataxe minotaur (prefix: `minotaur`)
- `orc_base_concept.png` — Dragosh, cleaver orc brute (prefix: `orc`)
- `ninja_base_concept.png` — Kage, tanto ninja (prefix: `ninja`)
- `elven_mage_base_concept.png` — Elara, crystal-staff elf mage (prefix: `elven_mage`)
- `human_mage_base_concept.png` — Osric, orb-staff human wizard (prefix: `human_mage`)
Next: side-view battle base for each (from its concept), then 7 elemental forms each.
- Animals: giant crabs (concept next round, prefix: `giant_crab`)

## ⏳ Effects library (separate from sprites)
- Done: `effects/hydro/hydro_projectile.png`, `effects/pyro/pyro_impact.png`
- Remaining 33 files: 7 elements × (idle_aura, attack, projectile, impact, special), minus 2 done

Legacy prototype filenames (`*_fire`, `*_ice`, `*_lightning`) are preserved
untouched; canonical Phase-2 files (`*_pyro`, `*_cryo`, `*_electro`) are
exports of the same approved art under the new naming standard.
