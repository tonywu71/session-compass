export type StepStatus = 'done' | 'doing' | 'todo'
export type Step = { text: string; status: StepStatus }
export type Summary = {
  title: string
  objective: string
  doneWhen: string
  steps: Step[]
  decisions: string[]
  questions: string[]
  parked: string[]
  lastTurn: string
}
export type Sections = {
  done: boolean
  decisions: boolean
  parked: boolean
}

declare module 'claude-code' {
  interface PluginState {
    'session-compass': {
      summary: Shaped<Summary | null>
      sections: Shaped<Sections>
      prompts: number
      answeredPrompts: number
      coveredPrompts: number
      lastAnswer: string
    }
  }
}
