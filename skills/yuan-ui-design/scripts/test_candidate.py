"""Negative controls for the isolated four-host harness."""
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch

import check_candidate as candidate


class CandidateTests(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.home = Path(temp.name).resolve()
        self.host = "Codex"
        self.package = self.home / candidate.HOSTS[self.host] / "yuan-ui-design"

    def install(self):
        candidate.copy_package(candidate.SKILL, self.package)

    def test_clean_layouts_and_missing_dependencies(self):
        self.assertEqual(set(candidate.HOSTS), {"Codex", "Claude Code", "Antigravity", "Orca"})
        self.assertEqual(len(set(candidate.HOSTS.values())), 4)
        for host in candidate.HOSTS:
            with tempfile.TemporaryDirectory(dir=self.home) as temp:
                home = Path(temp)
                package, sample, report = candidate.bootstrap(home, host)
                self.assertEqual(candidate.discover(home, host), package)
                self.assertEqual(report["version"], "2.7.0-dev.2")
                self.assertTrue((sample / "index.html").is_file())
                self.assertTrue((package / "evals/subtitle-persistence/reference/editor.js").is_file())
                self.assertEqual(set(report["fallbacks"]), {
                    "Node", "Playwright", "Pillow", "python-pptx", "FFmpeg", "Xcode"})
                self.assertIn("视频", report["fallbacks"]["FFmpeg"])
                self.assertIn("Chromium", report["fallbacks"]["Playwright"])
                self.assertIn("edition.py", report["fallbacks"]["python-pptx"])
            self.assertFalse(home.exists())

    def test_refuse_nonempty_home(self):
        marker = self.home / "keep"
        marker.touch()
        with self.assertRaisesRegex(ValueError, "empty HOME"):
            candidate.bootstrap(self.home, self.host)
        self.assertEqual(list(self.home.iterdir()), [marker])

    def test_reject_missing_duplicate_or_wrong_host(self):
        with self.assertRaises(ValueError):
            candidate.discover(self.home, self.host)
        self.install()
        with self.assertRaises(ValueError):
            candidate.discover(self.home, "Orca")
        other = self.package.parent / "other"
        other.mkdir()
        (other / "SKILL.md").touch()
        with self.assertRaises(ValueError):
            candidate.discover(self.home, self.host)

    def test_metadata_is_read_from_installation(self):
        self.install()
        entry = self.package / "SKILL.md"
        source = entry.read_text(encoding="utf-8")
        for key in ("name:", "description:", "metadata:", "2.7.0-dev.2", "---"):
            entry.write_text(source.replace(key, "", 1), encoding="utf-8")
            with self.assertRaises(ValueError):
                candidate.discover(self.home, self.host)

    def test_unrelated_references_are_lazy(self):
        self.install()
        path = self.package / "references/interaction-truth.md"
        path.unlink()
        package = candidate.discover(self.home, self.host)
        self.assertIn("protectedRegion", candidate.load_module(package, "device-inspection"))
        with self.assertRaises(FileNotFoundError):
            candidate.load_module(package, "subtitle-persistence")
        path.symlink_to(candidate.SKILL / "references/interaction-truth.md")
        with self.assertRaises(ValueError):
            candidate.load_module(package, "subtitle-persistence")

    def test_missing_link_and_empty_module(self):
        self.install()
        path = self.package / "references/media-delivery.md"
        path.write_text("# Empty", encoding="utf-8")
        with self.assertRaisesRegex(ValueError, "Empty"):
            candidate.load_module(self.package, "programme")
        entry = self.package / "SKILL.md"
        entry.write_text(entry.read_text(encoding="utf-8").replace(path.name, "missing.md"), encoding="utf-8")
        with self.assertRaisesRegex(ValueError, "Missing"):
            candidate.load_module(self.package, "programme")

    def test_no_silent_fallback(self):
        for help_text in ("", "- **Node** — Only English", "- **Node** — 缺少指引"):
            with self.assertRaises(ValueError):
                candidate.guidance(help_text, "Node")
        with patch.object(candidate.shutil, "which", return_value=None):
            with self.assertRaisesRegex(RuntimeError, "Open HTML manually"):
                candidate.exercise(self.home, self.package, self.home, {
                    "fallbacks": {"Node": candidate.guidance(candidate.load_module(candidate.SKILL, "setup"), "Node")}})


if __name__ == "__main__":
    unittest.main()
