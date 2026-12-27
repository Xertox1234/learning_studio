import { useEffect, useState } from 'react'
import { api } from '../../utils/api'
import type { Character } from '../tutor'
import type { LessonVoice } from './lessonVoice'

/**
 * This tutor's recorded lines for a lesson, fetched when `wanted`. 'loading' until they are here;
 * null when there are none, or they did not come: the lesson then goes on without them.
 */
export function useRecordedVoice(
  course: string,
  lesson: string,
  tutor: Character,
  wanted: boolean,
): LessonVoice | 'loading' | null {
  const url = wanted ? `/learning/courses/${course}/lessons/${lesson}/voice/?tutor=${tutor}` : null
  const [loaded, setLoaded] = useState<{ url: string; voice: LessonVoice | null } | null>(null)
  useEffect(() => {
    if (!url) return
    let gone = false
    const done = (voice: LessonVoice | null): void => {
      if (!gone) setLoaded({ url, voice })
    }
    ;(api.get(url) as Promise<{ data: LessonVoice }>)
      .then(({ data }) => done(data.lines.length > 0 ? data : null))
      .catch(() => done(null))
    return () => {
      gone = true
    }
  }, [url])
  if (!url) return null
  return loaded?.url === url ? loaded.voice : 'loading'
}
