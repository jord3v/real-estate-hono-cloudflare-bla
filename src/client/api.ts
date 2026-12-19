export class ApiError extends Error {
  status: number
  fields: Record<string, string>
  setupRequired: boolean

  constructor(message: string, status: number, fields: Record<string, string> = {}, setupRequired = false) {
    super(message)
    this.status = status
    this.fields = fields
    this.setupRequired = setupRequired
  }
}

export async function api<T>(path: string, options: RequestInit = {}): Promise<T> {
  const response = await fetch(path, {
    ...options,
    headers: { 'Content-Type': 'application/json', ...(options.headers ?? {}) }
  })
  const data = (await response.json().catch(() => ({}))) as Record<string, unknown>
  if (!response.ok) {
    throw new ApiError(
      typeof data.error === 'string' ? data.error : 'Não foi possível concluir. Tente novamente.',
      response.status,
      (data.fields as Record<string, string>) ?? {},
      data.setupRequired === true
    )
  }
  return data as T
}
