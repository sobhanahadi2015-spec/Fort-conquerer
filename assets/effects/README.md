# Elemental Effects Library (Phase 2)

Seven playable elements only: `hydro/ electro/ pyro/ cryo/ geo/ light/ anemo/`
Reusable effect sprites, **separate from character bodies** (never baked in).

Per element (naming): `<element>_idle_aura.png`, `<element>_attack.png`,
`<element>_projectile.png`, `<element>_impact.png`, `<element>_special.png`

Production technique: generated on solid black, exported as transparent PNG
with luminance-keyed alpha; in-game drawn with additive (`lighter`) blending.

Status (14/35 done):
- ✅ `hydro/hydro_projectile.png`, `pyro/pyro_impact.png`, `anemo/anemo_projectile.png`,
  `electro/electro_impact.png`, `cryo/cryo_projectile.png`
- ✅ hydro complete set (idle_aura/attack/impact/special added); pyro idle_aura/attack/projectile;
  electro idle_aura/attack
- ⏳ remaining 21 effect files (pyro special; electro projectile+special; cryo idle_aura/attack/
  impact/special; geo x5; light x5; anemo idle_aura/attack/impact/special)
- Exporter: `tools/process_effects.py`
