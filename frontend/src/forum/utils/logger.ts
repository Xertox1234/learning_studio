/**
 * Logger for the forum UI.
 *
 * Host adapter (not from plant_id_community, whose logger reports to Sentry).
 * Same call shape, console only: warnings and errors always, the rest only
 * in development.
 */
type LogContext = Record<string, unknown>;

/* eslint-disable no-console */
export const logger = {
  debug(message: string, context?: LogContext): void {
    if (import.meta.env.DEV) console.debug(message, context ?? '');
  },
  info(message: string, context?: LogContext): void {
    if (import.meta.env.DEV) console.info(message, context ?? '');
  },
  warn(message: string, context?: LogContext): void {
    console.warn(message, context ?? '');
  },
  error(message: string, context?: LogContext): void {
    console.error(message, context ?? '');
  },
};
/* eslint-enable no-console */

export default logger;
