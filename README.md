# You Should Know

An Orca sidebar panel that shows the notes from Claude Code's built-in "You should know" mod
(`cc-plugin-you-should-know@builtin`).

Orca chat tabs run Claude Code headless, so the mod's band above the prompt never appears
([stablyai/orca#37646](https://github.com/stablyai/orca/issues/37646),
[anthropics/claude-code#106868](https://github.com/anthropics/claude-code/issues/106868)).
The panel shows the notes from terminal `claude` sessions in the focused Orca workspace. The mod
keeps a session's current note in `view.line` of its entry in
`~/.claude/plugins/store/cc-plugin-you-should-know_builtin-*.json` and clears it once you move on, so
the worker copies each one into plugin storage, keeping 10 per session.

## Limits

- Orca chat tabs never run the mod: it skips sessions with no display attached.
- Orca exposes the focused workspace, not the focused tab, so the panel groups notes by session.
- A note shown and cleared while Orca was closed is missed.
- The store file format is undocumented and may change with a Claude Code update.

## Develop

```sh
orca plugin test .
orca plugin dev load .    # prints an approval fingerprint; re-run with --approve <fingerprint>
orca plugin open local.you-should-know
```
