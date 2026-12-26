import { createContext, useContext } from 'react'
import type { TutorCue } from '../tutor'
import type { StepStatus } from './StepFooter'
import type { TutorChatState } from './TutorChat'

/** What StepTutorProvider hands its footers: the robot's node, its cue reporter and the chat. */
export interface TutorStage {
  node: HTMLElement
  report: (cue: TutorCue) => void
  /** The robot stands in the column beside the card, not in the footer. */
  beside: boolean
  /** Where the chat's button goes while the robot has the wide column; null: it stays in the footer. */
  ask: HTMLElement | null
  /** What the talking tutor is told; each does nothing without a voice. Always the same functions. */
  tell: {
    verdict: (status: StepStatus) => void
    /** The learner took a hint, counted from 1. */
    hint: (level: number) => void
    /** The learner is answering, so he stops talking. */
    answering: () => void
  }
  /** The conversation, when the lesson has a tutor to ask. */
  chat: TutorChatState | null
}

export const TutorStageContext = createContext<TutorStage | null>(null)

/**
 * The hints panel is open: it then shows and speaks each hint, so a footer
 * leaves its own copy of the hint's words out.
 */
export function useHintsPanelOpen(): boolean {
  const chat = useContext(TutorStageContext)?.chat
  return Boolean(chat?.open && chat.mode === 'scripted')
}
