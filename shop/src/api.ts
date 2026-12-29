export class ApiError extends Error {
  status: number
  data: Record<string, unknown>
  constructor(status: number, data: Record<string, unknown>) {
    super(typeof data.error === 'string' ? data.error : 'Щось пішло не так, спробуйте ще раз')
    this.status = status
    this.data = data
  }
}

export async function api<T>(path: string, init: { method?: string; json?: unknown; body?: Blob; cache?: RequestCache } = {}): Promise<T> {
  const isJson = init.json !== undefined
  let res: Response
  try {
    res = await fetch(`/api${path}`, {
      method: init.method ?? (isJson || init.body ? 'POST' : 'GET'),
      cache: init.cache,
      headers: isJson ? { 'Content-Type': 'application/json' } : init.body ? { 'Content-Type': init.body.type } : undefined,
      body: isJson ? JSON.stringify(init.json) : init.body,
    })
  } catch {
    throw new ApiError(0, { error: "Немає з'єднання. Перевірте інтернет і спробуйте ще раз." })
  }
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new ApiError(res.status, data as Record<string, unknown>)
  return data as T
}

export const message = (e: unknown) => (e instanceof Error ? e.message : String(e))
