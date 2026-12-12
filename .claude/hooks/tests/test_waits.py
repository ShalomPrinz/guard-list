from conftest import decision, run_hook


def call(tool, agent=False):
    payload = {"tool_name": tool, "tool_input": {"command": "tail -f x"}}
    if agent:
        payload["agent_id"] = "a1"
    return decision(run_hook("waits.py", payload))


def test_denies_monitor_only_in_a_subagent():
    assert call("Monitor", agent=True) == "deny"
    assert call("Monitor") is None
    assert call("Bash", agent=True) is None
