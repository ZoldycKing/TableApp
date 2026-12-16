/**
 * Ошибки слоя ИИ. Код стабилен для интерфейса; текст — для человека.
 */
export type AiErrorCode =
  | 'LIMIT_REACHED'
  | 'PROVIDER_ERROR'
  | 'NOT_CONFIGURED'
  | 'SECRETS_KEY_MISSING'
  | 'UNAUTHORIZED'
  | 'INVALID_INPUT'
  | 'TEST_FAILED'

export class AiError extends Error {
  readonly code: AiErrorCode
  readonly details?: unknown

  constructor(code: AiErrorCode, message: string, details?: unknown) {
    super(message)
    this.name = 'AiError'
    this.code = code
    this.details = details
  }
}

export function isAiError(value: unknown): value is AiError {
  return value instanceof AiError
}
