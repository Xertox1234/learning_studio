/**
 * Where the forum UI finds the API.
 *
 * Host adapter (not from plant_id_community). The API is served from the
 * page's own origin: Django serves the built app in production, and the Vite
 * dev server proxies `/api` and `/media` to Django. So the origin is empty
 * and every URL the forum builds is a same-origin path.
 */
export const API_ORIGIN = '';

/** This project's own auth endpoints (cookie login, see apps/api/views/auth.py). */
export const AUTH_BASE = `${API_ORIGIN}/api/v1/auth`;

/**
 * Live topic updates need a WebSocket consumer on the server. The forum
 * package does not ship one and this project has not written one, so thread
 * pages fall back to polling for new replies.
 */
export const LIVE_UPDATES_ENABLED = false;
