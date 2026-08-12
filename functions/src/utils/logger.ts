import { logger } from 'firebase-functions';

/**
 * Structured logging facade for Cloud Functions.
 *
 * Wraps firebase-functions/logger so call sites stay readable and the runtime
 * emits JSON-structured logs in production. The second argument carries
 * structured context; passing `undefined` would emit a malformed field, so we
 * default to an empty object.
 */
export interface LogContext {
  [key: string]: unknown;
}

export const log = {
  info: (message: string, context?: LogContext): void => {
    logger.info(message, context ?? {});
  },
  warn: (message: string, context?: LogContext): void => {
    logger.warn(message, context ?? {});
  },
  error: (message: string, context?: LogContext): void => {
    logger.error(message, context ?? {});
  },
};
