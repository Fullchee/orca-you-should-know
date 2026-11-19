# You Should Know

An Orca sidebar panel that shows the notes from Claude Code's built-in "You should know" mod
(`cc-plugin-you-should-know@builtin`).

Orca chat tabs run Claude Code headless, so the mod's band above the prompt never appears
([stablyai/orca#37646](https://github.com/stablyai/orca/issues/37646),
[anthropics/claude-code#106868](https://github.com/anthropics/claude-code/issues/106868)).
Claude Code's mod never runs in Orca chat tabs: it skips sessions with no display attached. This
plugin does its job instead. The worker watches `~/.claude/projects/` for chat transcripts
(`entrypoint: "orca"`). Every 5 prompts, once the chat has been quiet for 30 seconds, it sends the
last 60 messages and tool calls to `claude -p --model haiku` and asks for two things, each optional:

- **Note:** one thing you should know, such as a step the agent said it finished but didn't.
- **Lesson:** like the `/retro` skill, a mistake the agent made (a failed command, a correction from
  you) and the change to its setup that would prevent it: a `check`, reviewer `rule`, navigation
  `pointer`, `failure-log` line, cheaper `tooling` or more `access`. The plugin only suggests; you
  apply the fix.

The worker includes the agent's tool calls and failed tool results, so Haiku can spot mistakes.
The panel lists the notes for each chat in the focused workspace, newest first, 10 per chat.

## Limits

- Orca tells plugins the focused workspace, not the focused tab, so each chat gets its own section.
- A chat's count starts when the worker first sees it, so old chats are not all checked at once.
- Orca stops an idle worker; agent activity or opening the panel starts it again.
- Haiku's prompt is not Anthropic's, so notes differ from the built-in mod's.

## Develop

```sh
orca plugin test .
orca plugin dev load .    # prints an approval fingerprint; re-run with --approve <fingerprint>
orca plugin open local.you-should-know
```
