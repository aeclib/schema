import copy
import json
import unittest
from pathlib import Path

from aeclib_schema import (
    BUILDING_SCHEMA_VERSION,
    BuildingModel,
    load_building_model,
    polygon_signed_area,
    validate_building_model,
)

EXAMPLES_DIR = Path(__file__).resolve().parents[3] / "examples"


class TestBuildingSchema(unittest.TestCase):
    def test_all_fixtures_validate_and_round_trip(self) -> None:
        fixture_paths = sorted(EXAMPLES_DIR.glob("*.json"))
        self.assertGreaterEqual(len(fixture_paths), 2)

        for path in fixture_paths:
            with self.subTest(fixture=path.name):
                raw = json.loads(path.read_text(encoding="utf-8"))
                result = validate_building_model(raw)
                self.assertEqual(result.issues, [], f"Issues in {path.name}: {result.issues}")
                self.assertTrue(result.valid)
                assert result.model is not None
                self.assertEqual(result.model.schema, BUILDING_SCHEMA_VERSION)

                # Ensure lossless dict round-trip
                self.assertEqual(result.model.to_dict(), raw)

                # Ensure convenience loader works
                loaded = load_building_model(path)
                self.assertIsInstance(loaded, BuildingModel)

    def test_polygon_signed_area(self) -> None:
        self.assertAlmostEqual(
            polygon_signed_area([(0.0, 0.0), (10.0, 0.0), (10.0, 5.0), (0.0, 5.0)]),
            50.0,
        )

    def test_topological_errors_detected(self) -> None:
        raw = json.loads((EXAMPLES_DIR / "oregon-dadu-2br.json").read_text(encoding="utf-8"))
        bad = copy.deepcopy(raw)
        bad["levels"][2]["elevation"] = 5.0
        bad["walls"][0]["level_id"] = "MISSING_LVL"
        bad["walls"][1]["grid_ref"] = "Z99"
        bad["walls"][2]["end"] = list(bad["walls"][2]["start"])
        bad["columns"][0]["grid_ref"] = ["NO_X", "NO_Y"]

        res = validate_building_model(bad)
        self.assertFalse(res.valid)
        codes = {issue.code for issue in res.issues}
        self.assertIn("non_monotonic_level_elevation", codes)
        self.assertIn("unknown_level_ref", codes)
        self.assertIn("unknown_grid_ref", codes)
        self.assertIn("zero_length_wall", codes)

    def test_opening_exceeding_wall_length(self) -> None:
        raw = json.loads((EXAMPLES_DIR / "box-3s-gable.json").read_text(encoding="utf-8"))
        raw["walls"][0]["openings"] = [{"offset": 55.0, "width": 10.0, "kind": "door"}]
        res = validate_building_model(raw)
        self.assertFalse(res.valid)
        self.assertTrue(any(i.code == "opening_exceeds_wall" for i in res.issues))


if __name__ == "__main__":
    unittest.main()
