import { execFile } from 'node:child_process'
import { userInfo } from 'node:os'

const MODEL = 'haiku'
const TIMEOUT_MS = 90_000
const TRANSCRIPT_CHARS = 15_000
const NONE = 'NONE'

export function notePrompt(earlierNotes: string[]): string {
  const earlier = earlierNotes.length
    ? `\n\nEarlier notes, which you must not repeat or rephrase:\n${earlierNotes.map((n) => `- ${n}`).join('\n')}`
    : ''
  return `You watch a coding session between a person and an AI coding agent. The person skims and \
may miss things. Find the one thing they most need to know: the agent did something different from \
what they asked, said something was done when it was not, left a step unfinished, or caused a risky \
side effect. Reply with one plain sentence under 30 words about the session, such as "The agent ...". \
No preamble. If nothing qualifies, reply exactly ${NONE}.${earlier}`
}

/** Asks Claude Code headless for a note on the recent messages, or null when there is none. */
export function askForNote(messages: string[], earlierNotes: string[]): Promise<string | null> {
  const transcript = messages.join('\n\n').slice(-TRANSCRIPT_CHARS)
  return new Promise((resolve, reject) => {
    const child = execFile(
      'claude',
      [
        '-p',
        '--model', MODEL,
        // Skips the person's hooks, plugins and MCP servers, and writes no transcript of its own.
        '--safe-mode',
        '--no-session-persistence',
        '--tools', '',
        '--system-prompt', notePrompt(earlierNotes)
      ],
      {
        timeout: TIMEOUT_MS,
        // Orca withholds USER from workers; Claude Code needs it to find its login in the keychain.
        env: { ...process.env, USER: userInfo().username },
        maxBuffer: 1024 * 1024
      },
      (error, stdout) => {
        if (error) return reject(error)
        const note = stdout.trim()
        resolve(!note || note === NONE ? null : note)
      }
    )
    child.stdin?.end(transcript)
  })
}
