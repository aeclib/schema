import { z } from 'zod';

/**
 * Canonical schema version URI for aeclib building geometry models.
 */
export const BUILDING_SCHEMA_VERSION = 'aeclib.building/v0' as const;

export const Point2DSchema = z
  .tuple([z.number(), z.number()])
  .describe('2D plan coordinate [x, y] in decimal feet (+X East, +Y North).');
export type Point2D = z.infer<typeof Point2DSchema>;

export const SourceKindSchema = z
  .enum(['pdf_vector', 'screenshot', 'ifc', 'manual', 'preset'])
  .describe('Origin of the extracted or authored building geometry.');
export type SourceKind = z.infer<typeof SourceKindSchema>;

export const MetadataSchema = z
  .object({
    title: z.string().max(160).optional().describe('Human-readable project or building title.'),
    description: z.string().max(500).optional().describe('Optional summary of the building model.'),
    source: SourceKindSchema.optional().describe('How this geometry model was produced.'),
    notes: z.string().max(2000).optional().describe('Optional engineering or modeling notes.'),
  })
  .strict()
  .describe('Optional descriptive metadata for the building model.');
export type Metadata = z.infer<typeof MetadataSchema>;

export const LevelSchema = z
  .object({
    id: z.string().min(1).describe('Stable unique level identifier (e.g. "L1", "L2", "ROOF").'),
    label: z.string().min(1).describe('Display label (e.g. "Level 1", "Roof").'),
    elevation: z
      .number()
      .describe('Vertical datum elevation in decimal feet (typically 0.0 at base floor / top of foundation).'),
  })
  .strict()
  .describe('Vertical story/plate elevation datum.');
export type Level = z.infer<typeof LevelSchema>;

export const GridLineSchema = z
  .object({
    id: z.string().min(1).describe('Gridline label/ID (e.g. "A", "B", "1", "2").'),
    pos: z.number().describe('Coordinate along the perpendicular axis in decimal feet.'),
  })
  .strict()
  .describe('Single reference gridline.');
export type GridLine = z.infer<typeof GridLineSchema>;

export const GridsSchema = z
  .object({
    x: z.array(GridLineSchema).describe('Vertical gridlines positioned along the X axis (e.g. A, B, C).'),
    y: z.array(GridLineSchema).describe('Horizontal gridlines positioned along the Y axis (e.g. 1, 2, 3).'),
  })
  .strict()
  .describe('Orthogonal reference grid system.');
export type Grids = z.infer<typeof GridsSchema>;

export const RoofTypeSchema = z
  .enum(['flat', 'monoslope', 'gable', 'hip'])
  .describe('Roof geometry type used for 3D extrusion, envelope area, and ASCE 7 wind calculations.');
export type RoofType = z.infer<typeof RoofTypeSchema>;

export const AxisDirectionSchema = z
  .enum(['x', 'y'])
  .describe('Primary plan axis ("x" = East-West, "y" = North-South).');
export type AxisDirection = z.infer<typeof AxisDirectionSchema>;

export const CardinalSideSchema = z
  .enum(['+x', '-x', '+y', '-y'])
  .describe('Plan side direction (+x East, -x West, +y North, -y South).');
export type CardinalSide = z.infer<typeof CardinalSideSchema>;

export const RoofSurfaceSchema = z
  .object({
    type: RoofTypeSchema,
    pitch_deg: z.number().min(0).max(60).describe('Roof slope angle in degrees (0 for flat).'),
    ridge_dir: AxisDirectionSchema.optional().describe(
      'Axis along which the ridge (gable/hip) or constant-height eave (monoslope) runs.',
    ),
    high_side: CardinalSideSchema.optional().describe(
      'High eave side for monoslope roofs (e.g. "+y" if roof slopes up toward North).',
    ),
    overhang: z.number().min(0).max(12).optional().describe('Horizontal eave overhang in decimal feet.'),
    parapet: z.number().min(0).max(12).optional().describe('Parapet height above flat roof eave in decimal feet.'),
  })
  .strict()
  .describe('3D roof surface parameters anchored to the plate elevation.');
export type RoofSurface = z.infer<typeof RoofSurfaceSchema>;

export const PlateKindSchema = z
  .enum(['floor', 'roof', 'canopy'])
  .describe('Building plate / diaphragm category.');
export type PlateKind = z.infer<typeof PlateKindSchema>;

export const PlateSchema = z
  .object({
    id: z.string().min(1).describe('Stable unique plate identifier (e.g. "roof_core", "floor_L1").'),
    level_id: z.string().min(1).describe('Reference to levels[].id giving the base/eave elevation of this plate.'),
    kind: PlateKindSchema,
    polygon: z
      .array(Point2DSchema)
      .min(3)
      .describe('Closed counter-clockwise plan footprint polygon [[x, y], ...] in decimal feet.'),
    openings: z
      .array(z.array(Point2DSchema).min(3))
      .optional()
      .describe('Optional interior cutout polygons (stairwells, skylights, atriums) in decimal feet.'),
    span_dir: AxisDirectionSchema.optional().describe(
      'Primary one-way joist/rafter framing span direction ("x" or "y") for gravity tributary width.',
    ),
    load_group: z
      .string()
      .min(1)
      .optional()
      .describe('Optional key binding this plate to a load/assembly definition in external criteria.'),
    dead_psf: z.number().min(0).max(500).optional().describe('Optional dead load override in psf.'),
    live_psf: z.number().min(0).max(500).optional().describe('Optional live load override in psf.'),
    roof: RoofSurfaceSchema.optional().describe('3D roof surface geometry (for kind="roof" or "canopy").'),
  })
  .strict()
  .describe('Floor, roof, or canopy horizontal plate.');
export type Plate = z.infer<typeof PlateSchema>;

export const WallRoleSchema = z
  .enum(['exterior', 'interior'])
  .describe('Architectural enclosure role (maps to IFC IsExternal).');
export type WallRole = z.infer<typeof WallRoleSchema>;

export const WallStructuralRoleSchema = z
  .enum(['bearing', 'shear', 'both', 'partition'])
  .describe('Structural load-path role (bearing for gravity, shear for lateral, both, or non-structural partition).');
export type WallStructuralRole = z.infer<typeof WallStructuralRoleSchema>;

export const WallOpeningKindSchema = z
  .enum(['door', 'window', 'opening'])
  .describe('Opening category interrupting a wall line.');
export type WallOpeningKind = z.infer<typeof WallOpeningKindSchema>;

export const WallOpeningSchema = z
  .object({
    offset: z.number().min(0).describe('Distance in decimal feet from wall start to opening start.'),
    width: z.number().positive().describe('Opening width in decimal feet.'),
    kind: WallOpeningKindSchema,
  })
  .strict()
  .describe('Optional opening along a wall line (for shear wall segment lengths, headers, or envelope glazing).');
export type WallOpening = z.infer<typeof WallOpeningSchema>;

export const WallSchema = z
  .object({
    id: z.string().min(1).describe('Stable unique wall identifier (e.g. "W_A1").'),
    level_id: z.string().min(1).describe('Base story level_id from which this wall rises.'),
    start: Point2DSchema.describe('Wall centerline start coordinate [x1, y1] in decimal feet.'),
    end: Point2DSchema.describe('Wall centerline end coordinate [x2, y2] in decimal feet.'),
    grid_ref: z.string().min(1).optional().describe('Optional gridline ID if wall lies on a grid (e.g. "A").'),
    role: WallRoleSchema,
    structural_role: WallStructuralRoleSchema.optional().describe(
      'Optional structural role for gravity and lateral analysis.',
    ),
    top_elevation: z
      .number()
      .optional()
      .describe('Optional top elevation override in ft (defaults to next level above or roof plane).'),
    dead_psf: z.number().min(0).max(300).optional().describe('Optional wall self-weight override in psf.'),
    openings: z.array(WallOpeningSchema).optional().describe('Optional list of openings interrupting this wall.'),
  })
  .strict()
  .describe('Wall segment anchored to a story level.');
export type Wall = z.infer<typeof WallSchema>;

export const BeamRoleSchema = z
  .enum(['gravity', 'collector', 'both'])
  .describe('Structural function of a horizontal beam/girder/header/drag-strut.');
export type BeamRole = z.infer<typeof BeamRoleSchema>;

export const BeamSchema = z
  .object({
    id: z.string().min(1).describe('Stable unique beam identifier (e.g. "B_patio_w").'),
    level_id: z.string().min(1).describe('Framing level_id at which this beam sits (e.g. "L2" or "ROOF").'),
    start: Point2DSchema.describe('Beam start coordinate [x1, y1] in decimal feet.'),
    end: Point2DSchema.describe('Beam end coordinate [x2, y2] in decimal feet.'),
    grid_ref: z.string().min(1).optional().describe('Optional gridline ID along which this beam runs.'),
    role: BeamRoleSchema.optional().describe('Gravity girder, lateral collector/drag strut, or both.'),
  })
  .strict()
  .describe('Horizontal framing beam, girder, header, or collector.');
export type Beam = z.infer<typeof BeamSchema>;

export const ColumnSchema = z
  .object({
    id: z.string().min(1).describe('Stable unique column/post identifier (e.g. "C1").'),
    level_id: z.string().min(1).describe('Base story level_id from which this column rises.'),
    pos: Point2DSchema.describe('Column centerline coordinate [x, y] in decimal feet.'),
    grid_ref: z
      .tuple([z.string().min(1), z.string().min(1)])
      .optional()
      .describe('Optional [x_grid_id, y_grid_id] grid intersection reference (e.g. ["A", "1"]).'),
    top_elevation: z
      .number()
      .optional()
      .describe('Optional top elevation override in ft (defaults to next level above or roof plane).'),
  })
  .strict()
  .describe('Vertical column or post.');
export type Column = z.infer<typeof ColumnSchema>;

export const BuildingModelSchema = z
  .object({
    schema: z.literal(BUILDING_SCHEMA_VERSION).describe('Schema version identifier.'),
    units: z.literal('ft').describe('Canonical length unit (decimal feet).'),
    metadata: MetadataSchema.optional(),
    levels: z.array(LevelSchema).min(1).describe('Vertical story/plate datums ordered bottom to top.'),
    grids: GridsSchema,
    plates: z.array(PlateSchema).describe('Floor, roof, and canopy horizontal plates.'),
    walls: z.array(WallSchema).describe('Exterior and interior wall lines.'),
    beams: z.array(BeamSchema).describe('Horizontal beams, girders, headers, and collectors.'),
    columns: z.array(ColumnSchema).describe('Vertical columns and posts.'),
  })
  .strict()
  .describe('Minimal 3D building geometry model shared across aeclib, lateral-viz, skill-modules, dac, and other AEC tools.');

export type BuildingModel = z.infer<typeof BuildingModelSchema>;
