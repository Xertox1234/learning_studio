import { useEffect } from 'react'

export const SITE_NAME = 'Learning Studio'

/**
 * The browser tab's title for one page: "<title> | Learning Studio".
 *
 * Django sends a blog post and a course with that title already in the page
 * (apps/frontend/head_tags.py), so while `title` is still loading this leaves
 * the tab alone. Leaving the page puts the plain site name back; without
 * that, a title the server set would follow the visitor to every other page.
 */
export function usePageTitle(title: string | null | undefined): void {
  useEffect(() => {
    if (title) {
      document.title = `${title} | ${SITE_NAME}`
    }
    return () => {
      document.title = SITE_NAME
    }
  }, [title])
}
