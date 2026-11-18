// Reads a Claude Code transcript (one JSON record per line) a chunk at a time.

const KEPT_MESSAGES = 30
const MESSAGE_CHARS = 1500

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

type ContentBlock = { type: string; text?: string }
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

function messageOf(record: TranscriptRecord): string | null {
  if (record.isMeta) return null
  const speaker = record.type === 'user' ? 'Person' : record.type === 'assistant' ? 'Agent' : null
  if (!speaker) return null
  // Tool results arrive as user records with no text blocks, so they drop out here.
  const text = textOf(record.message?.content).trim()
  if (!text || text.startsWith('<')) return null
  return `${speaker}: ${text.slice(0, MESSAGE_CHARS)}`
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
    const message = messageOf(record)
    if (!message) continue
    messages.push(message)
    if (record.type === 'user') turns += 1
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
