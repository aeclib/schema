# schema

Open-source, language-neutral AEC schemas for `aeclib-org` (`aeclib`, `lateral-viz`) and downstream tools (`skill-modules`, `dac`, `loadtakedown-vsix`, envelope/estimating/zoning tools).

## Schemas Included

- **`aeclib.building/v0`** (`schemas/building/v0/building-model.schema.json`): Minimal 3D building geometry model (`levels`, `grids`, `plates`, `walls`, `beams`, `columns`). *(Pre-1.0 incubating schema until stabilized in public tools.)*

Future domain schemas (e.g., site, design criteria, load takedown results) can be added as sibling domain folders under `schemas/`, `packages/ts/src/`, and `packages/py/src/aeclib_schema/`.

## Design Goals

- **Single source of truth:** Authored in declarative TypeScript/Zod (`packages/ts/src/<domain>/schema.ts`), compiled via one command (`npm run generate`) into:
  1. Canonical JSON Schema (`schemas/<domain>/v0/*.schema.json`) for AI agents, editors, and external consumers.
  2. Zero-dependency Python 3.9+ `dataclasses` (`packages/py/src/aeclib_schema/<domain>/models.py`) suitable for `aeclib`, `skill-modules`, and Pyodide browser runtimes.
- **General-purpose building core:** Clean spatial geometry with optional domain tags (`structural_role`, `span_dir`, `load_group`, `openings`) rather than CAD clutter.
- **Decoupled from design criteria:** Site hazards (`V`, `Ss`, `S1`, `IBC` edition) and unit-load assemblies stay separate and bind to `plates[].kind` / `load_group` at analysis time.

## Conventions (`aeclib.building/v0`)

- **Canonical units:** Decimal feet (`units: "ft"`). (2D CAD exporters like DaC multiply by `12` for inches.)
- **Coordinate system:** Right-handed 3D Cartesian:
  - `+X` = East (`grids.x`: `A, B, C...`)
  - `+Y` = North (`grids.y`: `1, 2, 3...`)
  - `+Z` = Up (`elevation = 0.0` at base level / top of foundation)
- **Polygons:** Counter-clockwise (CCW) closed vertex lists `[[x, y], ...]` without repeating the first vertex.
- **Wire field names:** `snake_case` across JSON, TypeScript, and Python for 1:1 zero-translation interop with `aeclib`.

## Repository Layout

```text
schema/
├── schemas/
│   └── building/v0/building-model.schema.json  # Generated canonical JSON Schema
├── scripts/generate.ts                         # Zod -> JSON Schema -> pure-Python dataclasses
├── examples/
│   ├── box-3s-gable.json                       # Matches lateral-viz default 3-story preset
│   └── oregon-dadu-2br.json                    # Multi-plate L-shaped wood-frame DADU
└── packages/
    ├── ts/                                     # @aeclib/schema (Zod + validators)
    └── py/                                     # aeclib-schema (stdlib-only Python)
```

## Development

```bash
npm install
npm run generate   # Regenerate JSON Schema + Python dataclasses from Zod
npm run verify     # generate + typecheck + TS tests + Python tests
npm run build      # generate + build @aeclib/schema dist/
```

## Usage

### TypeScript (`lateral-viz`, `dac`)

```ts
import { validateBuildingModel } from '@aeclib/schema';

const result = validateBuildingModel(jsonData);
if (!result.valid) {
  console.error(result.issues);
}
```

### Python (`aeclib`, `skill-modules`, Pyodide)

```python
from aeclib_schema import load_building_model, validate_building_model

model = load_building_model("examples/oregon-dadu-2br.json")
```

## License

Apache-2.0
