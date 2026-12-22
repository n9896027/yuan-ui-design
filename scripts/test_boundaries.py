import json
from pathlib import Path
import subprocess
import tempfile
import unittest

TOOLS = Path(__file__).resolve().parents[1] / "skills/yuan-ui-design/scripts"


class BoundaryTests(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.root = Path(temp.name) / "review"
        self.root.mkdir()

    def command(self, script, *args):
        return subprocess.run(["node", TOOLS / script, *args], text=True, capture_output=True)

    def test_local_evidence(self):
        tool = "validate-ui-evidence.mjs"
        report = json.loads(self.command(tool, "--print-example").stdout)
        for check in report["checks"]:
            check["evidence"] = ["evidence"]
        target = self.root / "report.json"
        (self.root / "evidence").write_text("fixture")
        (self.root / "empty").touch()
        outside = self.root.parent / "outside"
        outside.write_text("other")
        (self.root / "link").symlink_to(outside)
        for item in ["evidence", "empty", "..", "../outside", "link", str(outside), "."]:
            with self.subTest(item=item):
                report["checks"][0]["assertions"][0]["evidence"] = item
                target.write_text(json.dumps(report))
                result = self.command(tool, "--strict", "--check-local-evidence", target)
                self.assertEqual(result.returncode == 0, item == "evidence", result.stderr)

    def test_manifest_cannot_overwrite_through_link(self):
        file = self.root / "sample"
        file.write_text("untouched")
        link = self.root / "manifest"
        link.symlink_to(file)
        result = self.command("ui-artifacts.mjs", "create", self.root, link, "sample")
        self.assertNotEqual(result.returncode, 0)
        self.assertEqual(file.read_text(), "untouched")

    def test_bad_social_names_before_capture(self):
        for pages in [[], ["social-cover", "../outside"], ["social-cover", "social-cover"]]:
            (self.root / "manifest.json").write_text(json.dumps({"social_pages": pages}))
            result = self.command("capture-silent-programme.mjs", self.root)
            self.assertNotEqual(result.returncode, 0)
            self.assertIn("Invalid social page names", result.stderr)
            self.assertFalse((self.root / "programme.pdf").exists())


if __name__ == "__main__":
    unittest.main()
