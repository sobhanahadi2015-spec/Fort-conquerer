# Phase 2 Roster Manifest — status per creature × element

Elements (exactly seven): HYDRO · ELECTRO · PYRO · CRYO · GEO · LIGHT · ANEMO (permanent)
Base form = neutral design reference (not a 7th element). Naming: `<creature>_<element>.png`.

## ✅ Complete (base + all 7 elements, transparent PNG)
- **Gel Lumi slime** — `mini_monsters/slime_{base,hydro,electro,pyro,cryo,geo,light,anemo}.png`
- **Silvane wolf** — `animals/wolf_{base,hydro,electro,pyro,cryo,geo,light,anemo}.png`
- **Mori mushroom warrior** — `infantry/mushroom_{base,hydro,electro,pyro,cryo,geo,light,anemo}.png`

## ✅ Complete (base + all 7 elements)
- **Kaelvor shadow knight** — `infantry/shadow_knight_{base,hydro,electro,pyro,cryo,geo,light,anemo}.png`
- **Astrak giant robot** — `infantry/robots/giant_robot_{base,hydro,electro,pyro,cryo,geo,light,anemo}.png` ✅ 7/7
  (legacy `mushroom_nature.png` / `mushroom_shadow.png` are archived non-playable art)

## ⏳ New categories (base concept done, battle + 7 forms next)
Concept art exists in `assets/concept_art/` (three-quarter, white background):
- `giant_robot_base_concept.png` — Astrak, furnace-core iron giant (prefix: `giant_robot`)
- `minotaur_base_concept.png` — Gorvan, greataxe minotaur (prefix: `minotaur`)
- `orc_base_concept.png` — Dragosh, cleaver orc brute (prefix: `orc`)
- `ninja_base_concept.png` — Kage, tanto ninja (prefix: `ninja`)
- `elven_mage_base_concept.png` — Elara, crystal-staff elf mage (prefix: `elven_mage`)
- `human_mage_base_concept.png` — Osric, orb-staff human wizard (prefix: `human_mage`)
Side-view battle bases are DONE for all six above (transparent PNG, ground-aligned):
`giant_robot_base.png` (640h), `minotaur_base.png` (640h), `orc_base.png`, `ninja_base.png`,
`elven_mage_base.png`, `human_mage_base.png` (512h). QA sheet: `docs/new_roster_bases_qa.png`.
Elemental forms progress: giant robot ✅ 7/7; minotaur ✅ 7/7 (`minotaur_{hydro,electro,pyro,cryo,geo,light,anemo}.png`).
- Animals: giant crab ✅ 7/7 (`animals/giant_crabs/giant_crab_{base,hydro,electro,pyro,cryo,geo,light,anemo}.png`)
- Infantry: orc ✅ 7/7 (`infantry/orcs/orc_{base,hydro,electro,pyro,cryo,geo,light,anemo}.png`)
- Infantry: ninja ✅ 7/7 (`infantry/ninjas/ninja_{base,hydro,electro,pyro,cryo,geo,light,anemo}.png`)
- Mages: elven mage 🔄 3/7 (hydro/electro/pyro done); cryo/geo/light/anemo next round

## ⏳ Effects library (separate from sprites) — 5/35 done
- Done: `hydro_projectile`, `pyro_impact`, `anemo_projectile`, `electro_impact`, `cryo_projectile`
- Remaining 30 files: the other element/type combinations (7×5 matrix)
- Exporter: `python3 tools/process_effects.py` (black-bg additive technique)

Legacy prototype filenames (`*_fire`, `*_ice`, `*_lightning`) are preserved
untouched; canonical Phase-2 files (`*_pyro`, `*_cryo`, `*_electro`) are
exports of the same approved art under the new naming standard.
