/**
 * Standard Kano JSON-RPC 2.0 and host plugin error codes and type guards.
 */
export const PluginErrorCode = {
  PARSE_ERROR: -32700,
  INVALID_REQUEST: -32600,
  METHOD_NOT_FOUND: -32601,
  INVALID_PARAMS: -32602,
  INTERNAL_ERROR: -32603,
  PROCESS_NOT_FOUND: -32000,
  PROCESS_RUNNING: -32001,
  PYTHON_NOT_FOUND: -32002,
  GIT_ERROR: -32003,
  DOWNLOAD_ERROR: -32004,
  SYSTEM_ERROR: -32005,
  GPU_NOT_AVAILABLE: -32006,
  PACKAGE_ERROR: -32007,
  FILE_NOT_FOUND: -32008,
  PERMISSION_DENIED: -32009,
  NOT_FOUND: -32010,
  INSTALL_ERROR: -32011,
  PLUGIN_ERROR: -32012,
  PROCESS_ERROR: -32013,
  FILE_ERROR: -32014,
  CONFLICT: -32015,
  CANCELED: -32016,
  TIMEOUT: -32017,
  HTTP_ERROR: -32018,
  NODE_ERROR: -32019,
  PYTHON_ERROR: -32020
} as const

export type PluginErrorCodeValue = (typeof PluginErrorCode)[keyof typeof PluginErrorCode]

export interface PluginErrorLike extends Error {
  code: number
  detail?: string
  permission?: string
  manifestSnippet?: Record<string, unknown>
}

export function isPluginError(error: unknown): error is PluginErrorLike {
  return (
    error instanceof Error &&
    typeof (error as Partial<PluginErrorLike>).code === 'number' &&
    Number.isInteger((error as Partial<PluginErrorLike>).code)
  )
}

export function getPluginErrorCode(error: unknown): number | undefined {
  return isPluginError(error) ? error.code : undefined
}

export function getPluginErrorDetail(error: unknown): string | undefined {
  if (isPluginError(error) && typeof error.detail === 'string' && error.detail.trim()) {
    return error.detail
  }
  if (error instanceof Error && error.message) {
    return error.message
  }
  return typeof error === 'string' && error.trim() ? error : undefined
}

export function isNotFoundError(error: unknown): boolean {
  const code = getPluginErrorCode(error)
  return (
    code === PluginErrorCode.FILE_NOT_FOUND ||
    code === PluginErrorCode.NOT_FOUND ||
    code === PluginErrorCode.PROCESS_NOT_FOUND ||
    code === PluginErrorCode.PYTHON_NOT_FOUND
  )
}

export function isPermissionError(error: unknown): error is PluginErrorLike {
  if (getPluginErrorCode(error) === PluginErrorCode.PERMISSION_DENIED) {
    return true
  }
  return error instanceof Error && error.name === 'PluginPermissionError'
}

export const isPluginPermissionError = isPermissionError

export function isConflictError(error: unknown): boolean {
  const code = getPluginErrorCode(error)
  return code === PluginErrorCode.CONFLICT || code === PluginErrorCode.PROCESS_RUNNING
}

export function isCancelledError(error: unknown): boolean {
  if (getPluginErrorCode(error) === PluginErrorCode.CANCELED) {
    return true
  }
  return error instanceof Error && error.name === 'AbortError'
}

export function isTimeoutError(error: unknown): boolean {
  if (getPluginErrorCode(error) === PluginErrorCode.TIMEOUT) {
    return true
  }
  return error instanceof Error && error.name === 'TimeoutError'
}
