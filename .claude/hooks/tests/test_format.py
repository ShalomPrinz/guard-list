import json
import os

from conftest import git, run_hook


def fmt(repo):
    p = run_hook("format.sh", {"cwd": str(repo)})
    assert p.returncode == 0
    return json.loads(p.stdout)["systemMessage"]


def stub_prettier(repo):
    # Records its arguments, so a test sees what the hook would format without a real prettier.
    bin_dir = repo / "node_modules" / ".bin"
    bin_dir.mkdir(parents=True)
    (bin_dir / "prettier").write_text('#!/bin/sh\necho "$@" >> "$(dirname "$0")/calls"\n')
    (bin_dir / "prettier").chmod(0o755)
    (repo / ".gitignore").write_text("node_modules/\n.claude/.format-baseline\n")
    git(repo, "add", ".gitignore")
    git(repo, "commit", "-qm", "ignore")
    return bin_dir / "calls"


def test_skips_without_the_repos_prettier(repo):
    (repo / "a.ts").write_text("x\n")
    assert fmt(repo) == "format skipped: prettier not installed (npm ci)"
    assert not (repo / ".claude" / ".format-baseline").exists()


def test_sweeps_once_then_formats_only_changed_files(repo):
    calls = stub_prettier(repo)
    assert fmt(repo).startswith("format ✓")
    assert (repo / ".claude" / ".format-baseline").exists()
    assert calls.read_text().split()[-1] == "."
    assert fmt(repo) == "format -"
    (repo / "שם עם רווח.ts").write_text("x\n")
    assert fmt(repo).startswith("format ✓")
    assert calls.read_text().splitlines()[-1].endswith("שם עם רווח.ts")
    assert os.path.getsize(calls) > 0
