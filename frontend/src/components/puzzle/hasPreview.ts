import type { PuzzleLanguage } from './types'

/** Whether an answer is shown as a page (ResultPreview). Such a language has nothing to run. */
export function hasPreview(language: PuzzleLanguage): boolean {
  return language === 'html' || language === 'css'
}
