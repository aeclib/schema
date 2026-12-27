"""Zero-dependency schema and geometric/topological validator for BuildingModel."""

from __future__ import annotations

import json
import math
from dataclasses import dataclass
from pathlib import Path
from typing import Any, Dict, List, Literal, Optional, Sequence, Union

from .models import BUILDING_SCHEMA_VERSION, BuildingModel, Point2D

_EPS = 1e-6


@dataclass
class ValidationIssue:
    code: str
    severity: Literal["error", "warning"]
    path: str
    message: str


@dataclass
class ValidationResult:
    valid: bool
    model: Optional[BuildingModel]
    issues: List[ValidationIssue]


def polygon_signed_area(polygon: Sequence[Point2D]) -> float:
    """Signed area of a 2D polygon via the shoelace formula (positive for CCW)."""
    n = len(polygon)
    area2 = 0.0
    for i in range(n):
        x1, y1 = polygon[i]
        x2, y2 = polygon[(i + 1) % n]
        area2 += x1 * y2 - x2 * y1
    return 0.5 * area2


def _segment_length(start: Point2D, end: Point2D) -> float:
    return math.hypot(end[0] - start[0], end[1] - start[1])


def validate_building_model(data: Union[Dict[str, Any], BuildingModel]) -> ValidationResult:
    """
    Validate both schema shape and geometric/topological integrity
    (unique IDs, monotonic levels, valid references, non-zero geometry).

    Uses Python stdlib only so it runs identically in aeclib, skill-modules, and Pyodide.
    """
    issues: List[ValidationIssue] = []

    if isinstance(data, BuildingModel):
        model = data
    elif isinstance(data, dict):
        if data.get("schema") != BUILDING_SCHEMA_VERSION:
            issues.append(
                ValidationIssue(
                    code="schema_error",
                    severity="error",
                    path="schema",
                    message=f'Expected schema "{BUILDING_SCHEMA_VERSION}", got {data.get("schema")!r}.',
                )
            )
        if data.get("units") != "ft":
            issues.append(
                ValidationIssue(
                    code="schema_error",
                    severity="error",
                    path="units",
                    message=f'Expected units "ft", got {data.get("units")!r}.',
                )
            )
        if issues:
            return ValidationResult(valid=False, model=None, issues=issues)

        try:
            model = BuildingModel.from_dict(data)
        except (KeyError, TypeError, ValueError, IndexError) as exc:
            return ValidationResult(
                valid=False,
                model=None,
                issues=[
                    ValidationIssue(
                        code="schema_error",
                        severity="error",
                        path="",
                        message=f"Failed to parse BuildingModel: {exc}",
                    )
                ],
            )
    else:
        return ValidationResult(
            valid=False,
            model=None,
            issues=[
                ValidationIssue(
                    code="schema_error",
                    severity="error",
                    path="",
                    message="Input must be a dict or BuildingModel.",
                )
            ],
        )

    if not model.levels:
        issues.append(
            ValidationIssue(
                code="schema_error",
                severity="error",
                path="levels",
                message="At least one level is required.",
            )
        )

    # 1. Levels
    level_ids = set()
    level_elev_by_id: Dict[str, float] = {}
    for i, lvl in enumerate(model.levels):
        if lvl.id in level_ids:
            issues.append(
                ValidationIssue(
                    code="duplicate_level_id",
                    severity="error",
                    path=f"levels.{i}.id",
                    message=f'Duplicate level id "{lvl.id}".',
                )
            )
        level_ids.add(lvl.id)
        level_elev_by_id[lvl.id] = lvl.elevation
        if i > 0 and lvl.elevation <= model.levels[i - 1].elevation:
            prev = model.levels[i - 1]
            issues.append(
                ValidationIssue(
                    code="non_monotonic_level_elevation",
                    severity="error",
                    path=f"levels.{i}.elevation",
                    message=(
                        f'Level "{lvl.id}" elevation ({lvl.elevation} ft) must be strictly greater '
                        f'than "{prev.id}" ({prev.elevation} ft).'
                    ),
                )
            )

    # 2. Grids
    x_grid_ids = set()
    y_grid_ids = set()
    for i, g in enumerate(model.grids.x):
        if g.id in x_grid_ids:
            issues.append(
                ValidationIssue(
                    code="duplicate_grid_id",
                    severity="error",
                    path=f"grids.x.{i}.id",
                    message=f'Duplicate X grid id "{g.id}".',
                )
            )
        x_grid_ids.add(g.id)
    for i, g in enumerate(model.grids.y):
        if g.id in y_grid_ids:
            issues.append(
                ValidationIssue(
                    code="duplicate_grid_id",
                    severity="error",
                    path=f"grids.y.{i}.id",
                    message=f'Duplicate Y grid id "{g.id}".',
                )
            )
        y_grid_ids.add(g.id)
    all_grid_ids = x_grid_ids | y_grid_ids

    # 3. Plates
    plate_ids = set()
    for i, plate in enumerate(model.plates):
        if plate.id in plate_ids:
            issues.append(
                ValidationIssue(
                    code="duplicate_plate_id",
                    severity="error",
                    path=f"plates.{i}.id",
                    message=f'Duplicate plate id "{plate.id}".',
                )
            )
        plate_ids.add(plate.id)

        if plate.level_id not in level_ids:
            issues.append(
                ValidationIssue(
                    code="unknown_level_ref",
                    severity="error",
                    path=f"plates.{i}.level_id",
                    message=f'Plate "{plate.id}" references unknown level_id "{plate.level_id}".',
                )
            )

        if len(plate.polygon) < 3:
            issues.append(
                ValidationIssue(
                    code="schema_error",
                    severity="error",
                    path=f"plates.{i}.polygon",
                    message=f'Plate "{plate.id}" polygon must have at least 3 vertices.',
                )
            )
        else:
            signed_area = polygon_signed_area(plate.polygon)
            if abs(signed_area) <= _EPS:
                issues.append(
                    ValidationIssue(
                        code="degenerate_plate_polygon",
                        severity="error",
                        path=f"plates.{i}.polygon",
                        message=f'Plate "{plate.id}" polygon has zero area.',
                    )
                )
            elif signed_area < 0:
                issues.append(
                    ValidationIssue(
                        code="clockwise_plate_polygon",
                        severity="warning",
                        path=f"plates.{i}.polygon",
                        message=f'Plate "{plate.id}" polygon is wound clockwise; CCW is recommended.',
                    )
                )

        if plate.openings:
            for oi, opening in enumerate(plate.openings):
                if len(opening) < 3 or abs(polygon_signed_area(opening)) <= _EPS:
                    issues.append(
                        ValidationIssue(
                            code="degenerate_opening_polygon",
                            severity="error",
                            path=f"plates.{i}.openings.{oi}",
                            message=f'Plate "{plate.id}" opening #{oi} has zero area.',
                        )
                    )

        if plate.roof is not None:
            if plate.roof.type == "flat" and plate.roof.pitch_deg > 0:
                issues.append(
                    ValidationIssue(
                        code="flat_roof_nonzero_pitch",
                        severity="warning",
                        path=f"plates.{i}.roof.pitch_deg",
                        message=f'Plate "{plate.id}" has roof type "flat" with non-zero pitch ({plate.roof.pitch_deg} deg).',
                    )
                )
            if plate.roof.type == "monoslope" and plate.roof.high_side is None:
                issues.append(
                    ValidationIssue(
                        code="monoslope_missing_high_side",
                        severity="warning",
                        path=f"plates.{i}.roof.high_side",
                        message=f'Plate "{plate.id}" is a monoslope roof without an explicit high_side.',
                    )
                )

    # 4. Walls
    wall_ids = set()
    for i, wall in enumerate(model.walls):
        if wall.id in wall_ids:
            issues.append(
                ValidationIssue(
                    code="duplicate_wall_id",
                    severity="error",
                    path=f"walls.{i}.id",
                    message=f'Duplicate wall id "{wall.id}".',
                )
            )
        wall_ids.add(wall.id)

        if wall.level_id not in level_ids:
            issues.append(
                ValidationIssue(
                    code="unknown_level_ref",
                    severity="error",
                    path=f"walls.{i}.level_id",
                    message=f'Wall "{wall.id}" references unknown level_id "{wall.level_id}".',
                )
            )
        elif wall.top_elevation is not None:
            base_elev = level_elev_by_id[wall.level_id]
            if wall.top_elevation <= base_elev:
                issues.append(
                    ValidationIssue(
                        code="invalid_top_elevation",
                        severity="error",
                        path=f"walls.{i}.top_elevation",
                        message=(
                            f'Wall "{wall.id}" top_elevation ({wall.top_elevation}) must exceed '
                            f'level "{wall.level_id}" elevation ({base_elev}).'
                        ),
                    )
                )

        if wall.grid_ref is not None and wall.grid_ref not in all_grid_ids:
            issues.append(
                ValidationIssue(
                    code="unknown_grid_ref",
                    severity="error",
                    path=f"walls.{i}.grid_ref",
                    message=f'Wall "{wall.id}" references unknown grid_ref "{wall.grid_ref}".',
                )
            )

        length = _segment_length(wall.start, wall.end)
        if length <= _EPS:
            issues.append(
                ValidationIssue(
                    code="zero_length_wall",
                    severity="error",
                    path=f"walls.{i}",
                    message=f'Wall "{wall.id}" has zero length.',
                )
            )

        if wall.openings:
            for oi, op in enumerate(wall.openings):
                if op.offset + op.width > length + 1e-4:
                    issues.append(
                        ValidationIssue(
                            code="opening_exceeds_wall",
                            severity="error",
                            path=f"walls.{i}.openings.{oi}",
                            message=(
                                f'Wall "{wall.id}" opening #{oi} ({op.offset} + {op.width} ft) '
                                f"exceeds wall length ({length:.2f} ft)."
                            ),
                        )
                    )

    # 5. Beams
    beam_ids = set()
    for i, beam in enumerate(model.beams):
        if beam.id in beam_ids:
            issues.append(
                ValidationIssue(
                    code="duplicate_beam_id",
                    severity="error",
                    path=f"beams.{i}.id",
                    message=f'Duplicate beam id "{beam.id}".',
                )
            )
        beam_ids.add(beam.id)

        if beam.level_id not in level_ids:
            issues.append(
                ValidationIssue(
                    code="unknown_level_ref",
                    severity="error",
                    path=f"beams.{i}.level_id",
                    message=f'Beam "{beam.id}" references unknown level_id "{beam.level_id}".',
                )
            )
        if beam.grid_ref is not None and beam.grid_ref not in all_grid_ids:
            issues.append(
                ValidationIssue(
                    code="unknown_grid_ref",
                    severity="error",
                    path=f"beams.{i}.grid_ref",
                    message=f'Beam "{beam.id}" references unknown grid_ref "{beam.grid_ref}".',
                )
            )
        if _segment_length(beam.start, beam.end) <= _EPS:
            issues.append(
                ValidationIssue(
                    code="zero_length_beam",
                    severity="error",
                    path=f"beams.{i}",
                    message=f'Beam "{beam.id}" has zero length.',
                )
            )

    # 6. Columns
    col_ids = set()
    for i, col in enumerate(model.columns):
        if col.id in col_ids:
            issues.append(
                ValidationIssue(
                    code="duplicate_column_id",
                    severity="error",
                    path=f"columns.{i}.id",
                    message=f'Duplicate column id "{col.id}".',
                )
            )
        col_ids.add(col.id)

        if col.level_id not in level_ids:
            issues.append(
                ValidationIssue(
                    code="unknown_level_ref",
                    severity="error",
                    path=f"columns.{i}.level_id",
                    message=f'Column "{col.id}" references unknown level_id "{col.level_id}".',
                )
            )
        elif col.top_elevation is not None:
            base_elev = level_elev_by_id[col.level_id]
            if col.top_elevation <= base_elev:
                issues.append(
                    ValidationIssue(
                        code="invalid_top_elevation",
                        severity="error",
                        path=f"columns.{i}.top_elevation",
                        message=(
                            f'Column "{col.id}" top_elevation ({col.top_elevation}) must exceed '
                            f'level "{col.level_id}" elevation ({base_elev}).'
                        ),
                    )
                )

        if col.grid_ref is not None:
            gx, gy = col.grid_ref
            if gx not in x_grid_ids:
                issues.append(
                    ValidationIssue(
                        code="unknown_grid_ref",
                        severity="error",
                        path=f"columns.{i}.grid_ref.0",
                        message=f'Column "{col.id}" references unknown X grid "{gx}".',
                    )
                )
            if gy not in y_grid_ids:
                issues.append(
                    ValidationIssue(
                        code="unknown_grid_ref",
                        severity="error",
                        path=f"columns.{i}.grid_ref.1",
                        message=f'Column "{col.id}" references unknown Y grid "{gy}".',
                    )
                )

    has_errors = any(issue.severity == "error" for issue in issues)
    return ValidationResult(valid=not has_errors, model=model, issues=issues)


def load_building_model(path: Union[str, Path]) -> BuildingModel:
    """Read, validate, and parse a BuildingModel JSON file."""
    raw = json.loads(Path(path).read_text(encoding="utf-8"))
    res = validate_building_model(raw)
    if not res.valid or res.model is None:
        summary = "; ".join(f"{i.path}: {i.message}" for i in res.issues if i.severity == "error")
        raise ValueError(f"Invalid BuildingModel ({path}): {summary}")
    return res.model
