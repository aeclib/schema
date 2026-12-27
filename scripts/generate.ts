/**
 * Single-source-of-truth schema generator:
 *   1. Converts Zod BuildingModelSchema -> schemas/building/v0/building-model.schema.json
 *   2. Generates zero-dependency Python 3.9+ dataclasses -> packages/py/src/aeclib_schema/building/models.py
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { zodToJsonSchema } from 'zod-to-json-schema';
import {
  AxisDirectionSchema,
  BUILDING_SCHEMA_VERSION,
  BeamRoleSchema,
  BeamSchema,
  BuildingModelSchema,
  CardinalSideSchema,
  ColumnSchema,
  GridLineSchema,
  GridsSchema,
  LevelSchema,
  MetadataSchema,
  PlateKindSchema,
  PlateSchema,
  Point2DSchema,
  RoofSurfaceSchema,
  RoofTypeSchema,
  SourceKindSchema,
  WallOpeningKindSchema,
  WallOpeningSchema,
  WallRoleSchema,
  WallSchema,
  WallStructuralRoleSchema,
} from '../packages/ts/src/building/schema';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');

const SCHEMA_OUT = path.join(ROOT, 'schemas', 'building', 'v0', 'building-model.schema.json');
const PY_MODELS_OUT = path.join(ROOT, 'packages', 'py', 'src', 'aeclib_schema', 'building', 'models.py');

// 1. Generate canonical JSON Schema from Zod
const rawJsonSchema = zodToJsonSchema(BuildingModelSchema, {
  name: 'BuildingModel',
  target: 'jsonSchema2019-09',
  $refStrategy: 'root',
  definitions: {
    Point2D: Point2DSchema,
    SourceKind: SourceKindSchema,
    Metadata: MetadataSchema,
    Level: LevelSchema,
    GridLine: GridLineSchema,
    Grids: GridsSchema,
    RoofType: RoofTypeSchema,
    AxisDirection: AxisDirectionSchema,
    CardinalSide: CardinalSideSchema,
    RoofSurface: RoofSurfaceSchema,
    PlateKind: PlateKindSchema,
    Plate: PlateSchema,
    WallRole: WallRoleSchema,
    WallStructuralRole: WallStructuralRoleSchema,
    WallOpeningKind: WallOpeningKindSchema,
    WallOpening: WallOpeningSchema,
    Wall: WallSchema,
    BeamRole: BeamRoleSchema,
    Beam: BeamSchema,
    Column: ColumnSchema,
  },
}) as Record<string, unknown>;

const canonicalSchema: Record<string, unknown> = {
  ...rawJsonSchema,
  $id: 'https://aeclib.org/schemas/building/v0.json',
  title: 'BuildingModel',
};

fs.mkdirSync(path.dirname(SCHEMA_OUT), { recursive: true });
fs.writeFileSync(SCHEMA_OUT, JSON.stringify(canonicalSchema, null, 2) + '\n', 'utf-8');
console.log(`Wrote JSON Schema: ${path.relative(ROOT, SCHEMA_OUT)}`);

// 2. Generate zero-dependency Python 3.9+ dataclasses directly from the JSON Schema
type JsonSchemaNode = {
  type?: string;
  const?: string | number | boolean;
  enum?: (string | number)[];
  $ref?: string;
  description?: string;
  properties?: Record<string, JsonSchemaNode>;
  required?: string[];
  items?: JsonSchemaNode | JsonSchemaNode[];
  minItems?: number;
  maxItems?: number;
};

const definitions = (canonicalSchema.definitions ?? {}) as Record<string, JsonSchemaNode>;

function resolveDirectDefName(ref: string): string | null {
  const m = /^#\/definitions\/([^/]+)$/.exec(ref);
  return m ? m[1] : null;
}

function resolveJsonPointer(root: Record<string, unknown>, ref: string): JsonSchemaNode | null {
  if (!ref.startsWith('#/')) return null;
  let cur: unknown = root;
  for (const part of ref.slice(2).split('/')) {
    if (cur === null || cur === undefined || typeof cur !== 'object') return null;
    if (Array.isArray(cur)) {
      const idx = Number(part);
      cur = Number.isInteger(idx) ? cur[idx] : undefined;
    } else {
      cur = (cur as Record<string, unknown>)[part];
    }
  }
  return cur && typeof cur === 'object' ? (cur as JsonSchemaNode) : null;
}

function isObjectDef(name: string): boolean {
  const def = definitions[name];
  return Boolean(def && def.type === 'object' && def.properties);
}

function pyType(node: JsonSchemaNode, optional = false): string {
  let base = 'Any';
  if (node.$ref) {
    const direct = resolveDirectDefName(node.$ref);
    if (direct) {
      base = direct;
    } else {
      const target = resolveJsonPointer(canonicalSchema, node.$ref);
      base = target ? pyType(target, false) : 'Any';
    }
  } else if (node.const !== undefined) {
    base = `Literal[${JSON.stringify(node.const)}]`;
  } else if (node.enum) {
    base = `Literal[${node.enum.map((v) => JSON.stringify(v)).join(', ')}]`;
  } else if (node.type === 'string') {
    base = 'str';
  } else if (node.type === 'number') {
    base = 'float';
  } else if (node.type === 'integer') {
    base = 'int';
  } else if (node.type === 'boolean') {
    base = 'bool';
  } else if (node.type === 'array') {
    if (Array.isArray(node.items)) {
      base = `Tuple[${node.items.map((it) => pyType(it, false)).join(', ')}]`;
    } else if (node.items) {
      base = `List[${pyType(node.items, false)}]`;
    } else {
      base = 'List[Any]';
    }
  }
  return optional ? `Optional[${base}]` : base;
}

function pyFromDictExpr(node: JsonSchemaNode, varExpr: string, optional: boolean, depth = 0): string {
  const wrap = (inner: string) => (optional ? `None if ${varExpr} is None else (${inner})` : inner);
  if (node.$ref) {
    const direct = resolveDirectDefName(node.$ref);
    if (direct && isObjectDef(direct)) {
      return wrap(`${direct}.from_dict(${varExpr})`);
    }
    const target = resolveJsonPointer(canonicalSchema, node.$ref);
    if (target) {
      return pyFromDictExpr(target, varExpr, optional, depth);
    }
    return varExpr;
  }
  if (node.type === 'number') {
    return wrap(`float(${varExpr})`);
  }
  if (node.type === 'integer') {
    return wrap(`int(${varExpr})`);
  }
  if (node.type === 'array') {
    if (Array.isArray(node.items)) {
      const tupleConv = node.items
        .map((it, idx) => pyFromDictExpr(it, `${varExpr}[${idx}]`, false, depth + 1))
        .join(', ');
      return wrap(`(${tupleConv})`);
    }
    if (node.items) {
      const loopVar = `v${depth}`;
      const innerItem = pyFromDictExpr(node.items, loopVar, false, depth + 1);
      return wrap(`[${innerItem} for ${loopVar} in ${varExpr}]`);
    }
  }
  return varExpr;
}

function pyToDictExpr(node: JsonSchemaNode, varExpr: string, depth = 0): string {
  if (node.$ref) {
    const direct = resolveDirectDefName(node.$ref);
    if (direct && isObjectDef(direct)) {
      return `${varExpr}.to_dict()`;
    }
    const target = resolveJsonPointer(canonicalSchema, node.$ref);
    if (target) {
      return pyToDictExpr(target, varExpr, depth);
    }
    return varExpr;
  }
  if (node.type === 'array') {
    if (Array.isArray(node.items)) {
      return `list(${varExpr})`;
    }
    if (node.items) {
      const loopVar = `v${depth}`;
      const innerItem = pyToDictExpr(node.items, loopVar, depth + 1);
      return `[${innerItem} for ${loopVar} in ${varExpr}]`;
    }
  }
  return varExpr;
}

const aliasLines: string[] = [];
const classNames: string[] = [];

for (const [name, def] of Object.entries(definitions)) {
  if (isObjectDef(name)) {
    classNames.push(name);
  } else {
    aliasLines.push(`${name} = ${pyType(def, false)}`);
  }
}

function emitDataclass(name: string, node: JsonSchemaNode): string {
  const props = node.properties ?? {};
  const required = new Set(node.required ?? []);

  const entries = Object.entries(props);
  const reqEntries = entries.filter(([k]) => required.has(k));
  const optEntries = entries.filter(([k]) => !required.has(k));
  const ordered = [...reqEntries, ...optEntries];

  const lines: string[] = [];
  lines.push('@dataclass');
  lines.push(`class ${name}:`);
  if (node.description) {
    lines.push(`    """${node.description}"""`);
    lines.push('');
  }

  for (const [fieldName, fieldSchema] of ordered) {
    const isOpt = !required.has(fieldName);
    const t = pyType(fieldSchema, isOpt);
    const defaultSuffix = isOpt ? ' = None' : '';
    lines.push(`    ${fieldName}: ${t}${defaultSuffix}`);
  }

  lines.push('');
  lines.push('    @classmethod');
  lines.push(`    def from_dict(cls, data: Dict[str, Any]) -> ${name}:`);
  lines.push('        return cls(');
  for (const [fieldName, fieldSchema] of ordered) {
    const isOpt = !required.has(fieldName);
    const access = isOpt ? `data.get(${JSON.stringify(fieldName)})` : `data[${JSON.stringify(fieldName)}]`;
    const expr = pyFromDictExpr(fieldSchema, access, isOpt);
    lines.push(`            ${fieldName}=${expr},`);
  }
  lines.push('        )');

  lines.push('');
  lines.push('    def to_dict(self) -> Dict[str, Any]:');
  lines.push('        out: Dict[str, Any] = {}');
  for (const [fieldName, fieldSchema] of ordered) {
    const isOpt = !required.has(fieldName);
    const expr = pyToDictExpr(fieldSchema, `self.${fieldName}`);
    if (isOpt) {
      lines.push(`        if self.${fieldName} is not None:`);
      lines.push(`            out[${JSON.stringify(fieldName)}] = ${expr}`);
    } else {
      lines.push(`        out[${JSON.stringify(fieldName)}] = ${expr}`);
    }
  }
  lines.push('        return out');

  return lines.join('\n');
}

const pyHeader = `"""
AUTO-GENERATED FILE — DO NOT EDIT DIRECTLY.
Generated from packages/ts/src/building/schema.ts via scripts/generate.ts.

Zero-dependency Python 3.9+ dataclasses for ${BUILDING_SCHEMA_VERSION}
(compatible with aeclib, skill-modules, and Pyodide browser runtimes).
"""

from __future__ import annotations

from dataclasses import dataclass
from typing import Any, Dict, List, Literal, Optional, Tuple

BUILDING_SCHEMA_VERSION: Literal[${JSON.stringify(BUILDING_SCHEMA_VERSION)}] = ${JSON.stringify(BUILDING_SCHEMA_VERSION)}

`;

const rootDef = definitions.BuildingModel;
const orderedClasses = classNames.filter((n) => n !== 'BuildingModel');
if (rootDef) {
  orderedClasses.push('BuildingModel');
}

const pyBody = [
  pyHeader.trimEnd(),
  '',
  ...aliasLines,
  '',
  ...orderedClasses.map((name) => emitDataclass(name, definitions[name])),
  '',
].join('\n\n');

fs.mkdirSync(path.dirname(PY_MODELS_OUT), { recursive: true });
fs.writeFileSync(PY_MODELS_OUT, pyBody, 'utf-8');
console.log(`Wrote Python dataclasses: ${path.relative(ROOT, PY_MODELS_OUT)}`);
