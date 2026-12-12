import json

import pytest
from conftest import run_hook


@pytest.fixture
def lint(repo, tmpdir_env):
    """Runs lint.sh with a stub eslint in the repo whose exit code the test sets."""
    bin_dir = repo / "node_modules" / ".bin"

    def run(eslint_exit=None):
        if eslint_exit is not None:
            bin_dir.mkdir(parents=True, exist_ok=True)
            (bin_dir / "eslint").write_text(f"#!/bin/sh\necho stub-eslint-output\nexit {eslint_exit}\n")
            (bin_dir / "eslint").chmod(0o755)
        p = run_hook("lint.sh", {"cwd": str(repo), "session_id": "s1"}, env=tmpdir_env)
        return p.returncode, json.loads(p.stdout)["systemMessage"] if p.stdout else p.stderr

    return run


def test_reports_nothing_to_do_without_a_changed_script(repo, lint):
    (repo / "notes.md").write_text("x\n")
    assert lint(0) == (0, "lint -")


def test_skips_without_the_repos_eslint(repo, lint):
    (repo / "a.ts").write_text("x\n")
    assert lint() == (0, "lint skipped: eslint not installed (npm ci)")


def test_blocks_once_then_downgrades_an_unchanged_failure(repo, lint):
    (repo / "a.ts").write_text("x\n")
    code, out = lint(1)
    assert code == 2 and "stub-eslint-output" in out
    code, out = lint(1)
    assert code == 0 and "not blocking again" in out
    # The downgrade clears the state, so the next identical failure blocks again.
    assert lint(1)[0] == 2
    assert lint(0) == (0, "lint ✓")
