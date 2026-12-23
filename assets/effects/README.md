# Elemental Effects Library (Phase 2)

Seven playable elements only: `hydro/ electro/ pyro/ cryo/ geo/ light/ anemo/`
Reusable effect sprites, **separate from character bodies** (never baked in).

Per element (naming): `<element>_idle_aura.png`, `<element>_attack.png`,
`<element>_projectile.png`, `<element>_impact.png`, `<element>_special.png`

Production technique: generated on solid black, exported as transparent PNG
with luminance-keyed alpha; in-game drawn with additive (`lighter`) blending.

Status (35/35 COMPLETE):
- ✅ `hydro/hydro_projectile.png`, `pyro/pyro_impact.png`, `anemo/anemo_projectile.png`,
  `electro/electro_impact.png`, `cryo/cryo_projectile.png`
- ✅ hydro complete set; pyro complete set; electro complete set; cryo complete set;
  geo complete set; light complete set; anemo complete set (special = wind falcon cyclone)
- ✅ **Library COMPLETE: 35/35** (7 elements x 5 types). Preview sheet:
  `docs/effects_preview_phase2.png` (regenerate: `python3 tools/make_effects_preview.py`)
- Exporter: `tools/process_effects.py`
