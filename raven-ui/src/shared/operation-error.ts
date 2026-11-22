export function operationErrorMessage(
  error: { message?: string; details?: { model?: string } } | null | undefined
): string | undefined {
  if (!error?.message) return undefined
  return typeof error.details?.model === 'string'
    ? `${error.details.model}: ${error.message}`
    : error.message
}
