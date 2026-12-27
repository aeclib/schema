import { BuildingModelSchema, type BuildingModel, type Point2D } from './schema';

export interface ValidationIssue {
  code: string;
  severity: 'error' | 'warning';
  path: string;
  message: string;
}

export interface ValidationResult {
  valid: boolean;
  model: BuildingModel | null;
  issues: ValidationIssue[];
}

const EPS = 1e-6;

/** Signed area of a 2D polygon via the shoelace formula (positive for CCW). */
export function polygonSignedArea(polygon: readonly Point2D[]): number {
  let area2 = 0;
  for (let i = 0; i < polygon.length; i++) {
    const [x1, y1] = polygon[i];
    const [x2, y2] = polygon[(i + 1) % polygon.length];
    area2 += x1 * y2 - x2 * y1;
  }
  return 0.5 * area2;
}

function segmentLength(start: Point2D, end: Point2D): number {
  return Math.hypot(end[0] - start[0], end[1] - start[1]);
}

/**
 * Validate both schema shape (Zod) and geometric/topological integrity
 * (unique IDs, monotonic levels, valid references, non-zero geometry).
 */
export function validateBuildingModel(input: unknown): ValidationResult {
  const parsed = BuildingModelSchema.safeParse(input);
  if (!parsed.success) {
    return {
      valid: false,
      model: null,
      issues: parsed.error.issues.map((issue) => ({
        code: 'schema_error',
        severity: 'error',
        path: issue.path.join('.'),
        message: issue.message,
      })),
    };
  }

  const model = parsed.data;
  const issues: ValidationIssue[] = [];

  // 1. Levels: unique IDs & strictly increasing elevations
  const levelIds = new Set<string>();
  const levelElevById = new Map<string, number>();
  for (let i = 0; i < model.levels.length; i++) {
    const lvl = model.levels[i];
    if (levelIds.has(lvl.id)) {
      issues.push({
        code: 'duplicate_level_id',
        severity: 'error',
        path: `levels.${i}.id`,
        message: `Duplicate level id "${lvl.id}".`,
      });
    }
    levelIds.add(lvl.id);
    levelElevById.set(lvl.id, lvl.elevation);
    if (i > 0 && lvl.elevation <= model.levels[i - 1].elevation) {
      issues.push({
        code: 'non_monotonic_level_elevation',
        severity: 'error',
        path: `levels.${i}.elevation`,
        message: `Level "${lvl.id}" elevation (${lvl.elevation} ft) must be strictly greater than "${model.levels[i - 1].id}" (${model.levels[i - 1].elevation} ft).`,
      });
    }
  }

  // 2. Grids: unique IDs
  const xGridIds = new Set<string>();
  const yGridIds = new Set<string>();
  model.grids.x.forEach((g, i) => {
    if (xGridIds.has(g.id)) {
      issues.push({
        code: 'duplicate_grid_id',
        severity: 'error',
        path: `grids.x.${i}.id`,
        message: `Duplicate X grid id "${g.id}".`,
      });
    }
    xGridIds.add(g.id);
  });
  model.grids.y.forEach((g, i) => {
    if (yGridIds.has(g.id)) {
      issues.push({
        code: 'duplicate_grid_id',
        severity: 'error',
        path: `grids.y.${i}.id`,
        message: `Duplicate Y grid id "${g.id}".`,
      });
    }
    yGridIds.add(g.id);
  });
  const allGridIds = new Set<string>([...xGridIds, ...yGridIds]);

  // 3. Plates
  const plateIds = new Set<string>();
  model.plates.forEach((plate, i) => {
    if (plateIds.has(plate.id)) {
      issues.push({
        code: 'duplicate_plate_id',
        severity: 'error',
        path: `plates.${i}.id`,
        message: `Duplicate plate id "${plate.id}".`,
      });
    }
    plateIds.add(plate.id);

    if (!levelIds.has(plate.level_id)) {
      issues.push({
        code: 'unknown_level_ref',
        severity: 'error',
        path: `plates.${i}.level_id`,
        message: `Plate "${plate.id}" references unknown level_id "${plate.level_id}".`,
      });
    }

    const signedArea = polygonSignedArea(plate.polygon);
    if (Math.abs(signedArea) <= EPS) {
      issues.push({
        code: 'degenerate_plate_polygon',
        severity: 'error',
        path: `plates.${i}.polygon`,
        message: `Plate "${plate.id}" polygon has zero area.`,
      });
    } else if (signedArea < 0) {
      issues.push({
        code: 'clockwise_plate_polygon',
        severity: 'warning',
        path: `plates.${i}.polygon`,
        message: `Plate "${plate.id}" polygon is wound clockwise; counter-clockwise (CCW) is recommended.`,
      });
    }

    plate.openings?.forEach((opening, oi) => {
      if (Math.abs(polygonSignedArea(opening)) <= EPS) {
        issues.push({
          code: 'degenerate_opening_polygon',
          severity: 'error',
          path: `plates.${i}.openings.${oi}`,
          message: `Plate "${plate.id}" opening #${oi} has zero area.`,
        });
      }
    });

    if (plate.roof) {
      if (plate.roof.type === 'flat' && plate.roof.pitch_deg > 0) {
        issues.push({
          code: 'flat_roof_nonzero_pitch',
          severity: 'warning',
          path: `plates.${i}.roof.pitch_deg`,
          message: `Plate "${plate.id}" has roof type "flat" with non-zero pitch (${plate.roof.pitch_deg} deg).`,
        });
      }
      if (plate.roof.type === 'monoslope' && !plate.roof.high_side) {
        issues.push({
          code: 'monoslope_missing_high_side',
          severity: 'warning',
          path: `plates.${i}.roof.high_side`,
          message: `Plate "${plate.id}" is a monoslope roof without an explicit high_side.`,
        });
      }
    }
  });

  // 4. Walls
  const wallIds = new Set<string>();
  model.walls.forEach((wall, i) => {
    if (wallIds.has(wall.id)) {
      issues.push({
        code: 'duplicate_wall_id',
        severity: 'error',
        path: `walls.${i}.id`,
        message: `Duplicate wall id "${wall.id}".`,
      });
    }
    wallIds.add(wall.id);

    if (!levelIds.has(wall.level_id)) {
      issues.push({
        code: 'unknown_level_ref',
        severity: 'error',
        path: `walls.${i}.level_id`,
        message: `Wall "${wall.id}" references unknown level_id "${wall.level_id}".`,
      });
    } else if (wall.top_elevation !== undefined) {
      const baseElev = levelElevById.get(wall.level_id)!;
      if (wall.top_elevation <= baseElev) {
        issues.push({
          code: 'invalid_top_elevation',
          severity: 'error',
          path: `walls.${i}.top_elevation`,
          message: `Wall "${wall.id}" top_elevation (${wall.top_elevation}) must exceed level "${wall.level_id}" elevation (${baseElev}).`,
        });
      }
    }

    if (wall.grid_ref && !allGridIds.has(wall.grid_ref)) {
      issues.push({
        code: 'unknown_grid_ref',
        severity: 'error',
        path: `walls.${i}.grid_ref`,
        message: `Wall "${wall.id}" references unknown grid_ref "${wall.grid_ref}".`,
      });
    }

    const len = segmentLength(wall.start, wall.end);
    if (len <= EPS) {
      issues.push({
        code: 'zero_length_wall',
        severity: 'error',
        path: `walls.${i}`,
        message: `Wall "${wall.id}" has zero length.`,
      });
    }

    wall.openings?.forEach((op, oi) => {
      if (op.offset + op.width > len + 1e-4) {
        issues.push({
          code: 'opening_exceeds_wall',
          severity: 'error',
          path: `walls.${i}.openings.${oi}`,
          message: `Wall "${wall.id}" opening #${oi} (${op.offset} + ${op.width} ft) exceeds wall length (${len.toFixed(2)} ft).`,
        });
      }
    });
  });

  // 5. Beams
  const beamIds = new Set<string>();
  model.beams.forEach((beam, i) => {
    if (beamIds.has(beam.id)) {
      issues.push({
        code: 'duplicate_beam_id',
        severity: 'error',
        path: `beams.${i}.id`,
        message: `Duplicate beam id "${beam.id}".`,
      });
    }
    beamIds.add(beam.id);

    if (!levelIds.has(beam.level_id)) {
      issues.push({
        code: 'unknown_level_ref',
        severity: 'error',
        path: `beams.${i}.level_id`,
        message: `Beam "${beam.id}" references unknown level_id "${beam.level_id}".`,
      });
    }
    if (beam.grid_ref && !allGridIds.has(beam.grid_ref)) {
      issues.push({
        code: 'unknown_grid_ref',
        severity: 'error',
        path: `beams.${i}.grid_ref`,
        message: `Beam "${beam.id}" references unknown grid_ref "${beam.grid_ref}".`,
      });
    }
    if (segmentLength(beam.start, beam.end) <= EPS) {
      issues.push({
        code: 'zero_length_beam',
        severity: 'error',
        path: `beams.${i}`,
        message: `Beam "${beam.id}" has zero length.`,
      });
    }
  });

  // 6. Columns
  const colIds = new Set<string>();
  model.columns.forEach((col, i) => {
    if (colIds.has(col.id)) {
      issues.push({
        code: 'duplicate_column_id',
        severity: 'error',
        path: `columns.${i}.id`,
        message: `Duplicate column id "${col.id}".`,
      });
    }
    colIds.add(col.id);

    if (!levelIds.has(col.level_id)) {
      issues.push({
        code: 'unknown_level_ref',
        severity: 'error',
        path: `columns.${i}.level_id`,
        message: `Column "${col.id}" references unknown level_id "${col.level_id}".`,
      });
    } else if (col.top_elevation !== undefined) {
      const baseElev = levelElevById.get(col.level_id)!;
      if (col.top_elevation <= baseElev) {
        issues.push({
          code: 'invalid_top_elevation',
          severity: 'error',
          path: `columns.${i}.top_elevation`,
          message: `Column "${col.id}" top_elevation (${col.top_elevation}) must exceed level "${col.level_id}" elevation (${baseElev}).`,
        });
      }
    }

    if (col.grid_ref) {
      const [gx, gy] = col.grid_ref;
      if (!xGridIds.has(gx)) {
        issues.push({
          code: 'unknown_grid_ref',
          severity: 'error',
          path: `columns.${i}.grid_ref.0`,
          message: `Column "${col.id}" references unknown X grid "${gx}".`,
        });
      }
      if (!yGridIds.has(gy)) {
        issues.push({
          code: 'unknown_grid_ref',
          severity: 'error',
          path: `columns.${i}.grid_ref.1`,
          message: `Column "${col.id}" references unknown Y grid "${gy}".`,
        });
      }
    }
  });

  const hasErrors = issues.some((issue) => issue.severity === 'error');
  return {
    valid: !hasErrors,
    model,
    issues,
  };
}
