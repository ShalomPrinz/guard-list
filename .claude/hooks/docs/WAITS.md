# Foreground waits

`waits.py` runs on `PreToolUse` for `Bash` and `Monitor` and denies a `Monitor` from a subagent (an input
with `agent_id`): ending its turn ends a subagent, so it re-arms instead of idling. The subagent runs the
command in the foreground instead, within `BASH_MAX_TIMEOUT_MS` from `settings.json`.
