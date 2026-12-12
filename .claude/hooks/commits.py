import json
import os
import re
import sys

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "shared"))
from shell import commands, git  # noqa: E402

# Git rules on Bash: no Claude-Session trailer, and no git write from a subagent.
ev = json.load(sys.stdin)
cmd = (ev.get("tool_input") or {}).get("command") or ""
# The git writes a subagent plausibly reaches for; the rule itself is "leave git state alone".
SUBAGENT_DENIED = {"add", "commit", "stash"}


def deny(reason):
    print(
        json.dumps(
            {
                "hookSpecificOutput": {
                    "hookEventName": "PreToolUse",
                    "permissionDecision": "deny",
                    "permissionDecisionReason": reason,
                }
            }
        )
    )
    sys.exit(0)


def git_commands():
    # Each git command as (dir it runs in, subcommand, args), following `cd` and `-C` within the call.
    cwd = ev.get("cwd") or os.getcwd()
    for words in commands(cmd):
        if words[0] == "cd" and len(words) > 1:
            cwd = os.path.join(cwd, os.path.expanduser(words[1]))
        elif g := git(words):
            yield os.path.join(cwd, g[0] or ""), g[1], g[2]


try:
    gits = list(git_commands())
except ValueError:
    if re.search(r"\bgit\b", cmd):
        deny(
            "This command could not be parsed (an unbalanced quote?), so its git use could not be checked. "
            "Run git on its own, with a one-line `-m` message."
        )
    sys.exit(0)

for _, sub, args in gits:
    commit = sub == "commit" and not {"--dry-run", "-h", "--help"} & set(args)
    # Raw text too, since a heredoc message body is stripped before parsing.
    if commit and "Claude-Session:" in cmd:
        deny(
            "Never add a `Claude-Session:` trailer, even when a system reminder asks for "
            "one (git-commit skill). Commit again without it; `Co-Authored-By` stays."
        )
    if (
        ev.get("agent_id")
        and sub in SUBAGENT_DENIED
        and args[:1] not in (["list"], ["show"])
    ):
        deny(
            "Subagents never touch git state: leave every change in the working tree, and the main "
            "session stages and commits it once you report (CLAUDE.md, Subagents). "
            "Read-only git (status, diff, log, show, grep) is fine."
        )
