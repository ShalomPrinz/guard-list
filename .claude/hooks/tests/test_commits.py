import pytest
from conftest import decision, run_hook


def bash(cmd, agent=False):
    payload = {"tool_name": "Bash", "tool_input": {"command": cmd}}
    if agent:
        payload["agent_id"] = "a1"
    return decision(run_hook("commits.py", payload))


def test_denies_a_session_trailer_from_anyone():
    assert bash('git commit -m x -m "Claude-Session: https://x"') == "deny"
    assert bash('git -C /w commit -m x -m "Claude-Session: y"', agent=True) == "deny"
    heredoc = "git commit -m \"$(cat <<'EOF'\nx\n\nClaude-Session: y\nEOF\n)\""
    assert bash(heredoc) == "deny"


def test_allows_the_main_session_to_stage_and_commit():
    assert bash("git add a && git commit -m x") is None


def test_a_heredoc_message_body_with_an_apostrophe_still_parses():
    assert bash("git commit -m \"$(cat <<'EOF'\ndon't\nEOF\n)\"") is None
    assert bash("git commit -F - <<'EOF'\ndon't\nEOF") is None


def test_an_unparseable_git_command_is_refused():
    assert bash("git commit -m 'unbalanced") == "deny"


@pytest.mark.parametrize(
    "cmd",
    [
        "git add a",
        "git -C /w commit -m x",
        "git -c core.x=1 stash",
        "git stash pop",
        "/usr/bin/git add a",
        "echo `git add a`",
        "echo $(git add a)",
        "git --git-dir .git add a",
        'bash -c "git add -A && git commit -m wip"',
        "sh -c 'git stash'",
        "git status && git add a",
        "git status 'unbalanced",
        'echo "a <<X"\ngit add a',
        "cat <<< foo\ngit add a",
        "echo $((1<<2))\ngit add a",
    ],
)
def test_denies_a_subagent_a_state_change(cmd):
    assert bash(cmd, agent=True) == "deny"


@pytest.mark.parametrize(
    "cmd",
    [
        "git status --short",
        "git diff HEAD -- a",
        "git log --grep add",
        "git -C /w show HEAD",
        "git grep commit",
        "git stash list",
        "git branch --sort -committerdate",
        'grep -rn "use git add" .claude',
        "rg 'git commit' docs",
        "cat <<'EOF'\ndon't git add this\nEOF",
    ],
)
def test_allows_a_subagent_read_only_git(cmd):
    assert bash(cmd, agent=True) is None
