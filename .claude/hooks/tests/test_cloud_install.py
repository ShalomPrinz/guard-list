import hashlib

from conftest import run_hook


def test_does_nothing_outside_a_cloud_session(repo):
    p = run_hook("cloud-install.sh", {}, env={"CLAUDE_PROJECT_DIR": str(repo)})
    assert (p.returncode, p.stdout) == (0, "")


def test_skips_a_matching_lockfile(repo):
    (repo / "node_modules").mkdir()
    (repo / "package-lock.json").write_text("{}\n")
    stamp = hashlib.sha256(b"{}\n").hexdigest()
    (repo / "node_modules" / ".cloud-lock-hash").write_text(stamp)
    env = {"CLAUDE_CODE_REMOTE": "true", "CLAUDE_PROJECT_DIR": str(repo)}
    p = run_hook("cloud-install.sh", {}, env=env)
    assert (p.returncode, p.stdout) == (0, "")


def test_names_a_failed_install_without_failing(repo):
    (repo / "package-lock.json").write_text("not json\n")
    env = {"CLAUDE_CODE_REMOTE": "true", "CLAUDE_PROJECT_DIR": str(repo)}
    p = run_hook("cloud-install.sh", {}, env=env)
    assert p.returncode == 0 and p.stdout.startswith("Cloud install failed: npm ci.")
