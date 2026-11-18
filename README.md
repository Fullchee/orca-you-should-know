# You Should Know

An Orca sidebar panel that shows the notes from Claude Code's built-in "You should know" mod
(`cc-plugin-you-should-know@builtin`).

Orca chat tabs run Claude Code headless, so the mod's band above the prompt never appears
([stablyai/orca#37646](https://github.com/stablyai/orca/issues/37646),
[anthropics/claude-code#106868](https://github.com/anthropics/claude-code/issues/106868)).
The mod still saves each note to `~/.claude/plugins/store/cc-plugin-you-should-know_builtin-*.json`.
This plugin's worker reads the last 10 and updates the panel when the file changes.

## Limits

- Notes carry no session ID, so the panel shows the newest notes across all sessions.
- The store file format is undocumented and may change with a Claude Code update.

## Develop

```sh
orca plugin test .
orca plugin dev load .    # prints an approval fingerprint; re-run with --approve <fingerprint>
orca plugin open local.you-should-know
```
