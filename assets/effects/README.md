# Elemental Effects Library (Phase 2)

Seven playable elements only: `hydro/ electro/ pyro/ cryo/ geo/ light/ anemo/`
Reusable effect sprites, **separate from character bodies** (never baked in).

Per element (naming): `<element>_idle_aura.png`, `<element>_attack.png`,
`<element>_projectile.png`, `<element>_impact.png`, `<element>_special.png`

Production technique: generated on solid black, exported as transparent PNG
with luminance-keyed alpha; in-game drawn with additive (`lighter`) blending.

Status:
- ✅ `hydro/hydro_projectile.png`, `pyro/pyro_impact.png` (proven technique)
- ⏳ remaining 33 effect files in upcoming generation rounds (7 elements x 5 types = 35 total)
