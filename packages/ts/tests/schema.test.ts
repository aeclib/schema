import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  BUILDING_SCHEMA_VERSION,
  BuildingModelSchema,
  polygonSignedArea,
  validateBuildingModel,
} from '../src/index';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const EXAMPLES_DIR = path.resolve(__dirname, '../../../examples');
const SCHEMA_JSON_PATH = path.resolve(__dirname, '../../../schemas/building/v0/building-model.schema.json');

describe('@aeclib/schema (building/v0)', () => {
  it('validates all shared JSON fixtures with zero errors or warnings', () => {
    const files = fs.readdirSync(EXAMPLES_DIR).filter((f) => f.endsWith('.json'));
    expect(files.length).toBeGreaterThanOrEqual(2);

    for (const file of files) {
      const raw = JSON.parse(fs.readFileSync(path.join(EXAMPLES_DIR, file), 'utf-8'));
      const res = validateBuildingModel(raw);
      expect(res.issues, `Unexpected issues in ${file}: ${JSON.stringify(res.issues)}`).toEqual([]);
      expect(res.valid).toBe(true);
      expect(res.model?.schema).toBe(BUILDING_SCHEMA_VERSION);
    }
  });

  it('commits a valid JSON Schema matching BUILDING_SCHEMA_VERSION', () => {
    const jsonSchema = JSON.parse(fs.readFileSync(SCHEMA_JSON_PATH, 'utf-8'));
    expect(jsonSchema.$id).toBe('https://aeclib.org/schemas/building/v0.json');
    expect(jsonSchema.definitions.BuildingModel.properties.schema.const).toBe(BUILDING_SCHEMA_VERSION);
  });

  it('computes positive signed area for CCW polygons', () => {
    expect(
      polygonSignedArea([
        [0, 0],
        [10, 0],
        [10, 5],
        [0, 5],
      ]),
    ).toBeCloseTo(50);
  });

  it('rejects unknown level_id, unknown grid_ref, non-monotonic levels, and zero-length walls', () => {
    const base = JSON.parse(fs.readFileSync(path.join(EXAMPLES_DIR, 'oregon-dadu-2br.json'), 'utf-8'));
    base.levels[2].elevation = 5.0;
    base.walls[0].level_id = 'MISSING_LVL';
    base.walls[1].grid_ref = 'Z99';
    base.walls[2].end = [...base.walls[2].start];
    base.columns[0].grid_ref = ['NO_X', 'NO_Y'];

    const res = validateBuildingModel(base);
    expect(res.valid).toBe(false);
    const codes = new Set(res.issues.map((i) => i.code));
    expect(codes.has('non_monotonic_level_elevation')).toBe(true);
    expect(codes.has('unknown_level_ref')).toBe(true);
    expect(codes.has('unknown_grid_ref')).toBe(true);
    expect(codes.has('zero_length_wall')).toBe(true);
  });

  it('rejects wall openings that extend beyond the wall length', () => {
    const base = JSON.parse(fs.readFileSync(path.join(EXAMPLES_DIR, 'box-3s-gable.json'), 'utf-8'));
    base.walls[0].openings = [{ offset: 55, width: 10, kind: 'door' }];
    const res = validateBuildingModel(base);
    expect(res.valid).toBe(false);
    expect(res.issues.some((i) => i.code === 'opening_exceeds_wall')).toBe(true);
  });

  it('enforces strict unknown-key rejection via Zod', () => {
    const base = JSON.parse(fs.readFileSync(path.join(EXAMPLES_DIR, 'box-3s-gable.json'), 'utf-8'));
    base.extra_key = 123;
    expect(BuildingModelSchema.safeParse(base).success).toBe(false);
  });
});
