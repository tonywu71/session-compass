export type Summary = {
  title: string
  now: string
  next: string
  questions: string[]
  isDone: boolean
}

declare module 'claude-code' {
  interface PluginState {
    'session-compass': {
      summary: Shaped<Summary | null>
      prompts: number
      answeredPrompts: number
      coveredPrompts: number
      lastAnswer: string
    }
  }
}
