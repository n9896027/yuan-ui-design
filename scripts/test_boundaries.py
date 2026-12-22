import json
from pathlib import Path, PureWindowsPath
import shutil
import subprocess
import tempfile
import unittest

TOOLS = Path(__file__).resolve().parents[1] / "skills/yuan-ui-design/scripts"


class RepositoryPathTests(unittest.TestCase):
    def setUp(self):
        # Run the actual repository checker against a disposable, valid package.
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        root = Path(temp.name)
        self.checker = root / "scripts/check-repository.mjs"
        self.checker.parent.mkdir()
        shutil.copyfile(Path(__file__).with_name(self.checker.name), self.checker)
        skill = root / "skills/yuan-ui-design"
        assets = "assets/visual-cases"
        shutil.copytree(TOOLS.parent / assets, skill / assets)
        header, delimiter, _ = (TOOLS.parent / "SKILL.md").read_text().partition("\n---\n")
        (skill / "SKILL.md").write_text(header + delimiter)
        self.sample = root / "sample.txt"
        self.users = Path("/") / "Users"

    def check(self, content):
        self.sample.write_text(content)
        return subprocess.run(["node", self.checker], text=True, capture_output=True)

    def test_public_placeholder(self):
        example = self.users / "example"
        result = self.check(f'{example}\n"{example}/project/file.txt"')
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertIn("PASS repository integrity", result.stdout)

    def test_private_paths(self):
        account = Path.home().name
        private = self.users / (account if account.lower() != "example" else "example-local")
        for label, content in {
            "user": str(private / "project"),
            "escaped": str(private / "project").replace("/", "\\/"),
            "mixed": f"{self.users}/example/docs and {private}/project",
            "suffix": f"{self.users}/example.dev/docs",
            "space": f"{self.users}/example team/docs",
            "linux": str(Path("/") / "home" / "local-account" / "project"),
            "windows": str(PureWindowsPath("C:/", "Users", "local-account", "project")),
            "private": str(Path("/") / "private" / "tmp"),
            "temporary": str(Path("/") / "var" / "folders" / "ab"),
        }.items():
            with self.subTest(label=label):
                result = self.check(content)
                self.assertEqual(result.returncode, 1)
                self.assertIn("sample.txt contains a private machine-local path", result.stderr)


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
