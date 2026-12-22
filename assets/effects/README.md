# Elemental Effects Library (Phase 2)

Six playable elements only: `hydro/ electro/ pyro/ cryo/ geo/ light/`
Reusable effect sprites, **separate from character bodies** (never baked in).

Per element (naming): `<element>_idle_aura.png`, `<element>_attack.png`,
`<element>_projectile.png`, `<element>_impact.png`, `<element>_special.png`

Production technique: generated on solid black, exported as transparent PNG
with luminance-keyed alpha; in-game drawn with additive (`lighter`) blending.

Status:
- ✅ `hydro/hydro_projectile.png`, `pyro/pyro_impact.png` (proven technique)
- ⏳ remaining 28 effect files in upcoming generation rounds
