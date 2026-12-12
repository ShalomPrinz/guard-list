import json
import sys

# Denies a Monitor in a subagent: ending its turn ends a subagent, so it re-arms in a loop instead of idling.
ev = json.load(sys.stdin)
if ev.get("tool_name") == "Monitor" and ev.get("agent_id"):
    print(
        json.dumps(
            {
                "hookSpecificOutput": {
                    "hookEventName": "PreToolUse",
                    "permissionDecision": "deny",
                    "permissionDecisionReason": (
                        "Monitor is not available to subagents: a subagent cannot idle until it fires, so it "
                        "re-arms in a loop. Run the command in the foreground (Bash timeout up to 1200000) instead."
                    ),
                }
            }
        )
    )
