"""Require execution evidence. A kind:N argument also pins the exact count.
For scripts, count unique PASS records, not individual assertions.
"""
import re
import subprocess
import sys


def verified(kind, output):
    kind, separator, count = kind.partition(":")
    if separator and not re.fullmatch("[1-9][0-9]*", count):
        return False
    expected = int(count) if separator else None

    def matches(actual):
        return actual > 0 and (expected is None or actual == expected)

    if re.search(r"\b(?:0 passed|pass(?:ed)?[: =]+0|Ran 0 tests?|Executed 0 tests?|"
                 r"[1-9]\d* (?:skipped|failed)|(?:skipped|failed)[: =]+[1-9]\d*)\b|"
                 r"^\s*(?:SKIP(?:PED)?|FAIL(?:ED)?)\b(?![: =]+0\b)", output, re.I | re.M):
        return False
    if kind == "unittest":
        runs = re.findall(r"^Ran (\d+) tests? in .+$", output, re.M)
        return (len(runs) == 1 and matches(int(runs[0]))
                and bool(re.search(r"^Ran \d+ tests? in .+\s+OK\s*\Z", output, re.M)))
    if kind == "xctest":
        cases = re.findall(r"^Test Case '(.+)' passed \(", output, re.M)
        return len(set(cases)) == len(cases) and matches(len(cases)) and re.search(
            rf"Executed {len(cases)} tests?, with 0 failures", output
        ) is not None and " skipped " not in output
    if kind == "script":
        lines = re.findall(r"^PASS[ \t]+\S.*$", output, re.M)
        return len(set(lines)) == len(lines) and matches(len(lines))
    raise ValueError("Expected unittest, xctest or script")


if __name__ == "__main__":
    kind, command, *args = sys.argv[1:]
    result = subprocess.run([command, *args], stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True)
    print(result.stdout, end="", flush=True)
    if result.returncode:
        sys.exit(result.returncode)
    if not verified(kind, result.stdout):
        sys.exit(f"Missing, invalid or unexpected test results ({kind})")
