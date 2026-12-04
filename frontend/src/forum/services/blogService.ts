/**
 * Host adapter: the one helper the forum UI takes from plant_id_community's
 * blog service.
 */
import { API_ORIGIN } from '../config/api';

/**
 * Make an image URL from the API loadable by the browser: a `/media/...`
 * path, or an absolute URL whose path is under `/media/`, is re-based on the
 * API origin. Anything else is returned unchanged.
 */
export function mediaUrl(url: string): string {
  if (url.startsWith('/media/')) {
    return `${API_ORIGIN}${url}`;
  }
  try {
    const parsed = new URL(url);
    if (parsed.pathname.startsWith('/media/')) {
      return `${API_ORIGIN}${parsed.pathname}${parsed.search}${parsed.hash}`;
    }
  } catch {
    // Not an absolute URL: fall through to the relative-path case.
  }
  return url.startsWith('/') ? `${API_ORIGIN}${url}` : url;
}
