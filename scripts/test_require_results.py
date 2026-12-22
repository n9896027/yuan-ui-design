import subprocess
import sys
from pathlib import Path
import unittest


class ResultGuardTests(unittest.TestCase):
    def run_guard(self, kind, output, status=0):
        return subprocess.run([
            sys.executable, str(Path(__file__).with_name("require-results.py")), kind,
            sys.executable, "-c", f"print({output!r}); raise SystemExit({status})",
        ], capture_output=True).returncode

    def test_empty_or_zero(self):
        for kind, output in [
            ("script", ""), ("script", "PASS 0 passed"), ("script", "PASS\npass 0"),
            ("unittest", "Ran 0 tests in 0s\nOK"), ("xctest", "Executed 0 tests, with 0 failures"),
            ("unittest", "Ran 1 test in 0s\nOK (skipped=1)"),
        ]:
            with self.subTest(output=output):
                self.assertNotEqual(self.run_guard(kind, output), 0)

    def test_exact_counts_and_negative_summaries(self):
        valid = {"unittest": "Ran 1 test in 0.1s\nOK", "script": "PASS checked",
                 "xctest": "Test Case 'A' passed (0s)\nExecuted 1 test, with 0 failures"}
        for kind, output in valid.items():
            self.assertEqual(self.run_guard(kind + ":1", output), 0)
            for count in ("0", "2", "-1"):
                self.assertNotEqual(self.run_guard(kind + ":" + count, output), 0)
            self.assertNotEqual(self.run_guard(kind + ":2", output + "\n" + output), 0)
        for bad in ("SKIP photo", "1 skipped", "skipped=1", "FAIL record", "failed: 2", "passed=0"):
            self.assertNotEqual(self.run_guard("script:1", "PASS checked\n" + bad), 0)
        self.assertEqual(self.run_guard("script:2", "PASS one\nPASS two\n0 failed / 0 skipped"), 0)

    def test_positive_and_failure(self):
        self.assertEqual(self.run_guard("script", "PASS checked"), 0)
        self.assertEqual(self.run_guard("script", "PASS checked", 2), 2)
        self.assertEqual(self.run_guard("unittest", "Ran 1 test in 0.1s\n\nOK"), 0)
        self.assertEqual(self.run_guard("xctest", "Test Case 'A' passed (0s)\nExecuted 1 test, with 0 failures"), 0)


if __name__ == "__main__":
    unittest.main()
