import { createContext, useContext } from 'react'
import type { TutorCue } from '../tutor'
import type { TutorChatState } from './TutorChat'

/** What StepTutorProvider hands its footers: the robot's node, its cue reporter and the chat. */
export interface TutorStage {
  node: HTMLElement
  report: (cue: TutorCue) => void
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
