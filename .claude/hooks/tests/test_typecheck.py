import json

import pytest
from conftest import run_hook


@pytest.fixture
def typecheck(repo, tmpdir_env):
    """Runs typecheck.sh with a stub tsc in the repo whose exit code the test sets."""
    bin_dir = repo / "node_modules" / ".bin"
    bin_dir.mkdir(parents=True)

    def run(tsc_exit=0):
        (bin_dir / "tsc").write_text(f"#!/bin/sh\necho stub-tsc-output\nexit {tsc_exit}\n")
        (bin_dir / "tsc").chmod(0o755)
        p = run_hook("typecheck.sh", {"cwd": str(repo), "session_id": "s1"}, env=tmpdir_env)
        return p.returncode, json.loads(p.stdout)["systemMessage"] if p.stdout else p.stderr

    return run


def test_skips_when_no_typescript_tsc_reads_changed(repo, typecheck):
    (repo / "api").mkdir()
    (repo / "api" / "kv.ts").write_text("x\n")
    (repo / "src").mkdir()
    (repo / "src" / "notes.md").write_text("x\n")
    assert typecheck() == (0, "typecheck -")


def test_checks_a_src_change_and_blocks_on_failure(repo, typecheck):
    (repo / "src").mkdir()
    (repo / "src" / "a.tsx").write_text("x\n")
    assert typecheck() == (0, "typecheck ✓")
    code, out = typecheck(tsc_exit=1)
    assert code == 2 and "stub-tsc-output" in out
