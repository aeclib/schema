"""
AUTO-GENERATED FILE — DO NOT EDIT DIRECTLY.
Generated from packages/ts/src/building/schema.ts via scripts/generate.ts.

Zero-dependency Python 3.9+ dataclasses for aeclib.building/v0
(compatible with aeclib, skill-modules, and Pyodide browser runtimes).
"""

from __future__ import annotations

from dataclasses import dataclass
from typing import Any, Dict, List, Literal, Optional, Tuple

BUILDING_SCHEMA_VERSION: Literal["aeclib.building/v0"] = "aeclib.building/v0"



Point2D = Tuple[float, float]

SourceKind = Literal["pdf_vector", "screenshot", "ifc", "manual", "preset"]

RoofType = Literal["flat", "monoslope", "gable", "hip"]

AxisDirection = Literal["x", "y"]

CardinalSide = Literal["+x", "-x", "+y", "-y"]

PlateKind = Literal["floor", "roof", "canopy"]

WallRole = Literal["exterior", "interior"]

WallStructuralRole = Literal["bearing", "shear", "both", "partition"]

WallOpeningKind = Literal["door", "window", "opening"]

BeamRole = Literal["gravity", "collector", "both"]



@dataclass
class Metadata:
    """Optional descriptive metadata for the building model."""

    title: Optional[str] = None
    description: Optional[str] = None
    source: Optional[SourceKind] = None
    notes: Optional[str] = None

    @classmethod
    def from_dict(cls, data: Dict[str, Any]) -> Metadata:
        return cls(
            title=data.get("title"),
            description=data.get("description"),
            source=data.get("source"),
            notes=data.get("notes"),
        )

    def to_dict(self) -> Dict[str, Any]:
        out: Dict[str, Any] = {}
        if self.title is not None:
            out["title"] = self.title
        if self.description is not None:
            out["description"] = self.description
        if self.source is not None:
            out["source"] = self.source
        if self.notes is not None:
            out["notes"] = self.notes
        return out

@dataclass
class Level:
    """Vertical story/plate elevation datum."""

    id: str
    label: str
    elevation: float

    @classmethod
    def from_dict(cls, data: Dict[str, Any]) -> Level:
        return cls(
            id=data["id"],
            label=data["label"],
            elevation=float(data["elevation"]),
        )

    def to_dict(self) -> Dict[str, Any]:
        out: Dict[str, Any] = {}
        out["id"] = self.id
        out["label"] = self.label
        out["elevation"] = self.elevation
        return out

@dataclass
class GridLine:
    """Single reference gridline."""

    id: str
    pos: float

    @classmethod
    def from_dict(cls, data: Dict[str, Any]) -> GridLine:
        return cls(
            id=data["id"],
            pos=float(data["pos"]),
        )

    def to_dict(self) -> Dict[str, Any]:
        out: Dict[str, Any] = {}
        out["id"] = self.id
        out["pos"] = self.pos
        return out

@dataclass
class Grids:
    """Orthogonal reference grid system."""

    x: List[GridLine]
    y: List[GridLine]

    @classmethod
    def from_dict(cls, data: Dict[str, Any]) -> Grids:
        return cls(
            x=[GridLine.from_dict(v0) for v0 in data["x"]],
            y=[GridLine.from_dict(v0) for v0 in data["y"]],
        )

    def to_dict(self) -> Dict[str, Any]:
        out: Dict[str, Any] = {}
        out["x"] = [v0.to_dict() for v0 in self.x]
        out["y"] = [v0.to_dict() for v0 in self.y]
        return out

@dataclass
class RoofSurface:
    """3D roof surface parameters anchored to the plate elevation."""

    type: RoofType
    pitch_deg: float
    ridge_dir: Optional[AxisDirection] = None
    high_side: Optional[CardinalSide] = None
    overhang: Optional[float] = None
    parapet: Optional[float] = None

    @classmethod
    def from_dict(cls, data: Dict[str, Any]) -> RoofSurface:
        return cls(
            type=data["type"],
            pitch_deg=float(data["pitch_deg"]),
            ridge_dir=data.get("ridge_dir"),
            high_side=data.get("high_side"),
            overhang=None if data.get("overhang") is None else (float(data.get("overhang"))),
            parapet=None if data.get("parapet") is None else (float(data.get("parapet"))),
        )

    def to_dict(self) -> Dict[str, Any]:
        out: Dict[str, Any] = {}
        out["type"] = self.type
        out["pitch_deg"] = self.pitch_deg
        if self.ridge_dir is not None:
            out["ridge_dir"] = self.ridge_dir
        if self.high_side is not None:
            out["high_side"] = self.high_side
        if self.overhang is not None:
            out["overhang"] = self.overhang
        if self.parapet is not None:
            out["parapet"] = self.parapet
        return out

@dataclass
class Plate:
    """Floor, roof, or canopy horizontal plate."""

    id: str
    level_id: str
    kind: PlateKind
    polygon: List[Point2D]
    openings: Optional[List[List[Point2D]]] = None
    span_dir: Optional[AxisDirection] = None
    load_group: Optional[str] = None
    dead_psf: Optional[float] = None
    live_psf: Optional[float] = None
    roof: Optional[RoofSurface] = None

    @classmethod
    def from_dict(cls, data: Dict[str, Any]) -> Plate:
        return cls(
            id=data["id"],
            level_id=data["level_id"],
            kind=data["kind"],
            polygon=[(float(v0[0]), float(v0[1])) for v0 in data["polygon"]],
            openings=None if data.get("openings") is None else ([[(float(v1[0]), float(v1[1])) for v1 in v0] for v0 in data.get("openings")]),
            span_dir=data.get("span_dir"),
            load_group=data.get("load_group"),
            dead_psf=None if data.get("dead_psf") is None else (float(data.get("dead_psf"))),
            live_psf=None if data.get("live_psf") is None else (float(data.get("live_psf"))),
            roof=None if data.get("roof") is None else (RoofSurface.from_dict(data.get("roof"))),
        )

    def to_dict(self) -> Dict[str, Any]:
        out: Dict[str, Any] = {}
        out["id"] = self.id
        out["level_id"] = self.level_id
        out["kind"] = self.kind
        out["polygon"] = [list(v0) for v0 in self.polygon]
        if self.openings is not None:
            out["openings"] = [[list(v1) for v1 in v0] for v0 in self.openings]
        if self.span_dir is not None:
            out["span_dir"] = self.span_dir
        if self.load_group is not None:
            out["load_group"] = self.load_group
        if self.dead_psf is not None:
            out["dead_psf"] = self.dead_psf
        if self.live_psf is not None:
            out["live_psf"] = self.live_psf
        if self.roof is not None:
            out["roof"] = self.roof.to_dict()
        return out

@dataclass
class WallOpening:
    """Optional opening along a wall line (for shear wall segment lengths, headers, or envelope glazing)."""

    offset: float
    width: float
    kind: WallOpeningKind

    @classmethod
    def from_dict(cls, data: Dict[str, Any]) -> WallOpening:
        return cls(
            offset=float(data["offset"]),
            width=float(data["width"]),
            kind=data["kind"],
        )

    def to_dict(self) -> Dict[str, Any]:
        out: Dict[str, Any] = {}
        out["offset"] = self.offset
        out["width"] = self.width
        out["kind"] = self.kind
        return out

@dataclass
class Wall:
    """Wall segment anchored to a story level."""

    id: str
    level_id: str
    start: Tuple[float, float]
    end: Tuple[float, float]
    role: WallRole
    grid_ref: Optional[str] = None
    structural_role: Optional[WallStructuralRole] = None
    top_elevation: Optional[float] = None
    dead_psf: Optional[float] = None
    openings: Optional[List[WallOpening]] = None

    @classmethod
    def from_dict(cls, data: Dict[str, Any]) -> Wall:
        return cls(
            id=data["id"],
            level_id=data["level_id"],
            start=(float(data["start"][0]), float(data["start"][1])),
            end=(float(data["end"][0]), float(data["end"][1])),
            role=data["role"],
            grid_ref=data.get("grid_ref"),
            structural_role=data.get("structural_role"),
            top_elevation=None if data.get("top_elevation") is None else (float(data.get("top_elevation"))),
            dead_psf=None if data.get("dead_psf") is None else (float(data.get("dead_psf"))),
            openings=None if data.get("openings") is None else ([WallOpening.from_dict(v0) for v0 in data.get("openings")]),
        )

    def to_dict(self) -> Dict[str, Any]:
        out: Dict[str, Any] = {}
        out["id"] = self.id
        out["level_id"] = self.level_id
        out["start"] = list(self.start)
        out["end"] = list(self.end)
        out["role"] = self.role
        if self.grid_ref is not None:
            out["grid_ref"] = self.grid_ref
        if self.structural_role is not None:
            out["structural_role"] = self.structural_role
        if self.top_elevation is not None:
            out["top_elevation"] = self.top_elevation
        if self.dead_psf is not None:
            out["dead_psf"] = self.dead_psf
        if self.openings is not None:
            out["openings"] = [v0.to_dict() for v0 in self.openings]
        return out

@dataclass
class Beam:
    """Horizontal framing beam, girder, header, or collector."""

    id: str
    level_id: str
    start: Tuple[float, float]
    end: Tuple[float, float]
    grid_ref: Optional[str] = None
    role: Optional[BeamRole] = None

    @classmethod
    def from_dict(cls, data: Dict[str, Any]) -> Beam:
        return cls(
            id=data["id"],
            level_id=data["level_id"],
            start=(float(data["start"][0]), float(data["start"][1])),
            end=(float(data["end"][0]), float(data["end"][1])),
            grid_ref=data.get("grid_ref"),
            role=data.get("role"),
        )

    def to_dict(self) -> Dict[str, Any]:
        out: Dict[str, Any] = {}
        out["id"] = self.id
        out["level_id"] = self.level_id
        out["start"] = list(self.start)
        out["end"] = list(self.end)
        if self.grid_ref is not None:
            out["grid_ref"] = self.grid_ref
        if self.role is not None:
            out["role"] = self.role
        return out

@dataclass
class Column:
    """Vertical column or post."""

    id: str
    level_id: str
    pos: Tuple[float, float]
    grid_ref: Optional[Tuple[str, str]] = None
    top_elevation: Optional[float] = None

    @classmethod
    def from_dict(cls, data: Dict[str, Any]) -> Column:
        return cls(
            id=data["id"],
            level_id=data["level_id"],
            pos=(float(data["pos"][0]), float(data["pos"][1])),
            grid_ref=None if data.get("grid_ref") is None else ((data.get("grid_ref")[0], data.get("grid_ref")[1])),
            top_elevation=None if data.get("top_elevation") is None else (float(data.get("top_elevation"))),
        )

    def to_dict(self) -> Dict[str, Any]:
        out: Dict[str, Any] = {}
        out["id"] = self.id
        out["level_id"] = self.level_id
        out["pos"] = list(self.pos)
        if self.grid_ref is not None:
            out["grid_ref"] = list(self.grid_ref)
        if self.top_elevation is not None:
            out["top_elevation"] = self.top_elevation
        return out

@dataclass
class BuildingModel:
    """Minimal 3D building geometry model shared across aeclib, lateral-viz, skill-modules, dac, and other AEC tools."""

    schema: Literal["aeclib.building/v0"]
    units: Literal["ft"]
    levels: List[Level]
    grids: Grids
    plates: List[Plate]
    walls: List[Wall]
    beams: List[Beam]
    columns: List[Column]
    metadata: Optional[Metadata] = None

    @classmethod
    def from_dict(cls, data: Dict[str, Any]) -> BuildingModel:
        return cls(
            schema=data["schema"],
            units=data["units"],
            levels=[Level.from_dict(v0) for v0 in data["levels"]],
            grids=Grids.from_dict(data["grids"]),
            plates=[Plate.from_dict(v0) for v0 in data["plates"]],
            walls=[Wall.from_dict(v0) for v0 in data["walls"]],
            beams=[Beam.from_dict(v0) for v0 in data["beams"]],
            columns=[Column.from_dict(v0) for v0 in data["columns"]],
            metadata=None if data.get("metadata") is None else (Metadata.from_dict(data.get("metadata"))),
        )

    def to_dict(self) -> Dict[str, Any]:
        out: Dict[str, Any] = {}
        out["schema"] = self.schema
        out["units"] = self.units
        out["levels"] = [v0.to_dict() for v0 in self.levels]
        out["grids"] = self.grids.to_dict()
        out["plates"] = [v0.to_dict() for v0 in self.plates]
        out["walls"] = [v0.to_dict() for v0 in self.walls]
        out["beams"] = [v0.to_dict() for v0 in self.beams]
        out["columns"] = [v0.to_dict() for v0 in self.columns]
        if self.metadata is not None:
            out["metadata"] = self.metadata.to_dict()
        return out

