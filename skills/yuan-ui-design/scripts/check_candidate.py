"""Exercise clean, offline package discovery and local examples. Never launch a host."""
import argparse
from importlib.util import find_spec
import json
import os
from pathlib import Path
import re
import shutil
import subprocess
import sys
import tempfile

SKILL = Path(__file__).resolve().parents[1]
ROOT = SKILL.parents[1]
HOSTS = {
    "Codex": ".codex/skills",
    "Claude Code": ".claude/skills",
    "Antigravity": ".gemini/antigravity/skills",
    "Orca": ".mirasim/skills-active",
}
MODULES = {"device-inspection": "image-direction", "subtitle-persistence": "interaction-truth",
           "programme": "media-delivery", "setup": "candidate"}
TOOLS = ("Node", "Playwright", "Pillow", "python-pptx", "FFmpeg", "Xcode")
VERSION = "2.7.0-dev.2"


def discover(home, host):
    base = home / HOSTS[host]
    entries = list(base.glob("*/SKILL.md"))
    if len(entries) != 1 or entries[0].relative_to(base).as_posix() != "yuan-ui-design/SKILL.md":
        raise ValueError(f"{host}: expected one installed skill")
    entry = entries[0]
    if entry.resolve() != entry.absolute():
        raise ValueError("Linked skill entry")
    # Parse only this package's single-line frontmatter subset. No YAML execution.
    with entry.open(encoding="utf-8") as stream:
        if stream.readline().strip() != "---":
            raise ValueError("Missing frontmatter")
        header = []
        for line in stream:
            if line.strip() == "---":
                break
            header.append(line)
        else:
            raise ValueError("Unclosed frontmatter")
    patterns = (r"name: yuan-ui-design", r"description: \S.+", "metadata:",
                f'  version: "{re.escape(VERSION)}"', r'  last-reviewed: "\d{4}-\d{2}-\d{2}"',
                r"  short-description: \S.+")
    if len(header) != len(patterns) or not all(re.fullmatch(p, line.rstrip()) for p, line in zip(patterns, header)):
        raise ValueError("Unexpected skill metadata")
    return entry.parent


def load_module(package, task):
    relative = "references/" + MODULES[task] + ".md"
    entry = (package / "SKILL.md").read_text(encoding="utf-8")
    path = package / relative
    if f"]({relative})" not in entry or path.resolve() != path.absolute():
        raise ValueError(f"Missing or linked module: {relative}")
    content = path.read_text(encoding="utf-8")
    if not content.startswith("# ") or not content.partition("\n")[2].strip():
        raise ValueError(f"Empty module: {relative}")
    return content


def guidance(matrix, tool):
    prefix = f"- **{tool}** — "
    rows = [line[len(prefix):] for line in matrix.splitlines() if line.startswith(prefix)]
    if len(rows) != 1 or not re.search("[一-龥]", rows[0]) or not re.search("[A-Za-z]+ [a-z]+", rows[0]):
        raise ValueError(f"Missing bilingual guidance for {tool}")
    return rows[0]


def probe(host):
    package = discover(Path.home(), host)
    if package != SKILL:
        raise ValueError("Probe must run from the discovered installation")
    matrix = load_module(package, "setup")
    if any(k not in matrix for k in (VERSION, *HOSTS, *HOSTS.values(), "local-runtime", "offline-project", "device-pending")):
        raise ValueError("Incomplete candidate matrix")
    missing = [tool for tool, cmd in (("Node", "node"), ("Playwright", "playwright"),
                                      ("FFmpeg", "ffmpeg"), ("Xcode", "xcodebuild")) if not shutil.which(cmd)]
    missing.extend(name for name, module in (("Pillow", "PIL"), ("python-pptx", "pptx")) if find_spec(module) is None)
    loaded = []
    for task in ("device-inspection", "subtitle-persistence", "programme"):
        load_module(package, task)
        loaded.append(MODULES[task])
    return {"host": host, "version": VERSION, "loaded": loaded,
            "fallbacks": {name: guidance(matrix, name) for name in missing}}


def copy_package(source, destination):
    def exclude(directory, names):
        ignored = set()
        for name in names:
            if name.startswith(".") or name in ("node_modules", "__pycache__"):
                ignored.add(name)
            elif (Path(directory) / name).is_symlink():
                raise ValueError("Linked package member")
        return ignored
    if source.is_symlink():
        raise ValueError("Linked package")
    shutil.copytree(source, destination, ignore=exclude)


def bootstrap(home, host):
    if any(home.iterdir()):
        raise ValueError("Expected an empty HOME")
    package = home / HOSTS[host] / "yuan-ui-design"
    copy_package(SKILL, package)
    sample = home / "examples/device-inspection"
    copy_package(ROOT / "examples/device-inspection", sample)
    env = {"HOME": str(home), "TMPDIR": str(home), "PATH": "", "LC_ALL": "C"}
    output = subprocess.check_output([sys.executable, "-I", "-S", package / "scripts/check_candidate.py",
                                      "--probe", host], cwd=home, env=env, text=True, encoding="utf-8")
    report = json.loads(output)
    if (report["host"] != host or report["version"] != VERSION or set(report["fallbacks"]) != set(TOOLS)
            or report["loaded"] != ["image-direction", "interaction-truth", "media-delivery"]):
        raise ValueError(f"{host}: incomplete isolated probe")
    return package, sample, report


def exercise(home, package, sample, report):
    node = shutil.which("node")
    if not node:
        raise RuntimeError(report["fallbacks"]["Node"])
    # Only the test runner and preinstalled browser binaries are shared.
    cache = Path.home() / ("Library/Caches" if sys.platform == "darwin" else ".cache")
    env = {"HOME": str(home), "TMPDIR": str(home), "PATH": str(Path(node).parent) + os.pathsep + os.defpath,
           "NODE_PATH": str(ROOT / "node_modules"),
           "PLAYWRIGHT_BROWSERS_PATH": os.environ.get("PLAYWRIGHT_BROWSERS_PATH", str(cache / "ms-playwright"))}
    for project, marker in ((sample, "PASS three photo hotspots"),
                            (package / "evals/subtitle-persistence", "PASS existing and empty records")):
        result = subprocess.run([node, project / "check.cjs"], env=env, cwd=home,
                                stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True)
        lines = result.stdout.splitlines()
        if (result.returncode or len([line for line in lines if line.startswith("PASS ")]) != 1
                or not any(line.startswith(marker) for line in lines)
                or re.search(r"\b(?:skip(?:ped)?|0 passed|FAIL)\b", result.stdout, re.I)):
            hint = report["fallbacks"]["Playwright"] if "Cannot find module" in result.stdout or "Executable doesn't exist" in result.stdout else ""
            raise RuntimeError(f"{report['host']} {project.name} failed\n{result.stdout}\n{hint}")
        print("PASS", report["host"], project.name, "local-runtime")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--probe", choices=HOSTS, help="Internal metadata and missing-tool probe")
    args = parser.parse_args()
    if args.probe:
        print(json.dumps(probe(args.probe)))
        return
    if len(set(HOSTS.values())) != 4:
        raise ValueError("Expected four isolated host layouts")
    for host in HOSTS:
        with tempfile.TemporaryDirectory(prefix="candidate-") as temp:
            home = Path(temp).resolve()
            package, sample, report = bootstrap(home, host)
            print("PASS", host, VERSION, "simulated discovery, 3 task modules, 6 missing-tool guides", flush=True)
            exercise(home, package, sample, report)


if __name__ == "__main__":
    main()
