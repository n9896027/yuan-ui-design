"""Require positive evidence of execution in addition to a zero exit status."""
import re
import subprocess
import sys


def verified(kind, output):
    if re.search(r"\b(?:0 passed|pass(?:ed)?[: ]+0|Ran 0 tests?|Executed 0 tests?)\b", output, re.I):
        return False
    if kind == "unittest":
        return bool(re.search(r"^Ran [1-9]\d* tests? in .+\s+OK\s*\Z", output, re.M))
    if kind == "xctest":
        cases = re.findall(r"^Test Case '(.+)' passed \(", output, re.M)
        return bool(cases) and re.search(
            rf"Executed {len(cases)} tests?, with 0 failures", output
        ) is not None and " skipped " not in output
    if kind == "script":
        return bool(re.search(r"^PASS\b", output, re.M))
    raise ValueError("Expected unittest, xctest or script")


if __name__ == "__main__":
    kind, command, *args = sys.argv[1:]
    result = subprocess.run([command, *args], stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True)
    print(result.stdout, end="", flush=True)
    if result.returncode:
        sys.exit(result.returncode)
    if not verified(kind, result.stdout):
        sys.exit("Missing or empty test results")
