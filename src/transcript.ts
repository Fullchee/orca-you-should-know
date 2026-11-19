// Reads a Claude Code transcript (one JSON record per line) a chunk at a time.

const KEPT_MESSAGES = 60
const MESSAGE_CHARS = 1500
const TOOL_CHARS = 300

export type TranscriptState = {
  /** Bytes already read. */
  offset: number
  /** An Orca chat tab writes `entrypoint: "orca"`; a terminal `claude` writes `cli`. */
  isChat: boolean
  /** Prompts the person sent; chat tabs write no turn-end record, so prompts count turns. */
  turns: number
  /** The latest person and agent messages, oldest first. */
  messages: string[]
  /** The chat's name, as Claude Code titles it. */
  title?: string
  /** A line cut off at the end of the last chunk. */
  partial: string
}

export function emptyTranscript(): TranscriptState {
  return { offset: 0, isChat: false, turns: 0, messages: [], partial: '' }
}

type ContentBlock = {
  type: string
  text?: string
  name?: string
  input?: unknown
  is_error?: boolean
  content?: string | ContentBlock[]
}
type TranscriptRecord = {
  type?: string
  subtype?: string
  entrypoint?: string
  aiTitle?: string
  isMeta?: boolean
  message?: { content?: string | ContentBlock[] }
}

function textOf(content: string | ContentBlock[] | undefined): string {
  if (typeof content === 'string') return content
  return (content ?? [])
    .filter((block) => block.type === 'text' && block.text)
    .map((block) => block.text)
    .join('\n')
}

/** What the agent ran and which runs failed: a mistake usually shows up as a failed tool call. */
function toolLinesOf(content: string | ContentBlock[] | undefined): string[] {
  if (typeof content === 'string') return []
  return (content ?? []).flatMap((block) => {
    if (block.type === 'tool_use') {
      return [`Agent ran ${block.name}: ${JSON.stringify(block.input).slice(0, TOOL_CHARS)}`]
    }
    if (block.type === 'tool_result' && block.is_error) {
      return [`Tool failed: ${textOf(block.content).slice(0, TOOL_CHARS)}`]
    }
    return []
  })
}

/** The person's prompt, or null when the record is not one. */
function promptOf(record: TranscriptRecord): string | null {
  if (record.type !== 'user' || record.isMeta) return null
  // Tool results arrive as user records with no text blocks, so they drop out here.
  const text = textOf(record.message?.content).trim()
  if (!text || text.startsWith('<')) return null
  return `Person: ${text.slice(0, MESSAGE_CHARS)}`
}

function linesOf(record: TranscriptRecord): string[] {
  const prompt = promptOf(record)
  if (prompt) return [prompt]
  if (record.isMeta) return []
  const tools = toolLinesOf(record.message?.content)
  if (record.type !== 'assistant') return tools
  const text = textOf(record.message?.content).trim()
  return text ? [`Agent: ${text.slice(0, MESSAGE_CHARS)}`, ...tools] : tools
}

export function readChunk(state: TranscriptState, chunk: string, bytes: number): TranscriptState {
  const lines = (state.partial + chunk).split('\n')
  const partial = lines.pop() ?? ''
  let { isChat, turns, messages, title } = state
  messages = [...messages]
  for (const line of lines) {
    if (!line) continue
    let record: TranscriptRecord
    try {
      record = JSON.parse(line)
    } catch {
      continue
    }
    if (record.entrypoint === 'orca') isChat = true
    if (record.type === 'ai-title' && record.aiTitle) title = record.aiTitle
    if (promptOf(record)) turns += 1
    messages.push(...linesOf(record))
  }
  return {
    offset: state.offset + bytes,
    isChat,
    turns,
    messages: messages.slice(-KEPT_MESSAGES),
    title,
    partial
  }
}
