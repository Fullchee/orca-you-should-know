import { execFile } from 'node:child_process'
import { userInfo } from 'node:os'

const MODEL = 'haiku'
const TIMEOUT_MS = 90_000
const TRANSCRIPT_CHARS = 24_000

/** A mistake the agent made, and the change to its setup that would stop it happening again. */
export type Lesson = { mistake: string; fix: string; category: string }
export type Review = { note: string | null; lesson: Lesson | null }

// The categories of the `/retro` skill: each names where a fix to the agent's setup goes.
const CATEGORIES = {
  check: 'a lint rule, type check, test or pre-commit hook that would have caught it',
  rule: "a reviewer rule in the repo's coding standards, for a judgement call no check can make",
  pointer: 'a navigation pointer in CLAUDE.md or AGENTS.md to a file the agent struggled to find',
  'failure-log': "a one-line rule in the repo's or the global failure log, for a setup-specific gotcha",
  tooling: 'a cheaper command, script or skill for a tool call that was slow or wasteful',
  access: 'access to information the agent lacked, such as logs or a read-only service'
}

export function reviewPrompt(earlier: { notes: string[]; lessons: Lesson[] }): string {
  const list = (items: string[]) => items.map((item) => `- ${item}`).join('\n')
  const earlierNotes = earlier.notes.length ? `\n\nEarlier notes:\n${list(earlier.notes)}` : ''
  const earlierLessons = earlier.lessons.length
    ? `\n\nEarlier lessons:\n${list(earlier.lessons.map((l) => l.mistake))}`
    : ''
  return `You watch a coding session between a person and an AI coding agent. The person skims.

Answer two questions.

1. note: the one thing the person most needs to know: the agent did something different from what \
they asked, said something was done when it was not, left a step unfinished, or caused a risky side \
effect. One plain sentence under 30 words, such as "The agent ...". null if nothing qualifies.

2. lesson: a mistake the agent made in this session (a failed command, a wrong assumption, a \
correction from the person, wasted searching), and the change to the agent's setup that would stop \
it happening in future sessions. null if there was no mistake. Pick the category of the fix:
${Object.entries(CATEGORIES).map(([key, where]) => `- ${key}: ${where}`).join('\n')}
"mistake" and "fix" are each one plain sentence under 30 words. "fix" says what to add and where.

Do not repeat or rephrase an earlier note or lesson.${earlierNotes}${earlierLessons}

Reply with only JSON: {"note": string | null, "lesson": {"mistake": string, "fix": string, "category": string} | null}`
}

export function parseReview(text: string): Review {
  const json = text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1)
  const parsed = JSON.parse(json) as { note?: unknown; lesson?: Partial<Lesson> | null }
  const note = typeof parsed.note === 'string' && parsed.note.trim() ? parsed.note.trim() : null
  const { mistake, fix, category } = parsed.lesson ?? {}
  const lesson =
    mistake && fix && category && category in CATEGORIES ? { mistake, fix, category } : null
  return { note, lesson }
}

/** Asks Claude Code headless to review the recent messages. */
export function reviewChat(
  messages: string[],
  earlier: { notes: string[]; lessons: Lesson[] }
): Promise<Review> {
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
        '--system-prompt', reviewPrompt(earlier)
      ],
      {
        timeout: TIMEOUT_MS,
        // Orca withholds USER from workers; Claude Code needs it to find its login in the keychain.
        env: { ...process.env, USER: userInfo().username },
        maxBuffer: 1024 * 1024
      },
      (error, stdout) => {
        if (error) return reject(error)
        try {
          resolve(parseReview(stdout))
        } catch {
          reject(new Error(`unreadable review: ${stdout.slice(0, 200)}`))
        }
      }
    )
    child.stdin?.end(transcript)
  })
}
