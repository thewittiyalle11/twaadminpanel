export interface ApiErrorDetails {
  message?: string;
}

export class ApiClientError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly details?: ApiErrorDetails
  ) {
    super(message);
    this.name = 'ApiClientError';
  }
}

export function getApiBaseUrl(): string {
  return (process.env.NEXT_PUBLIC_API_BASE_URL ?? 'http://localhost:8081').replace(/\/+$/, '');
}

function getApiPath(path: string): string {
  if (/^https?:\/\//i.test(path)) return path;

  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  return `${getApiBaseUrl()}/api${normalizedPath}`;
}

function isApiErrorDetails(value: unknown): value is ApiErrorDetails {
  return (
    typeof value === 'object' &&
    value !== null &&
    !Array.isArray(value) &&
    (!('message' in value) || typeof value.message === 'string')
  );
}

export async function apiFetch<T>(
  path: string,
  options: RequestInit = {}
): Promise<T> {
  const headers = new Headers(options.headers);
  if (options.body !== undefined && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const response = await fetch(getApiPath(path), {
    ...options,
    credentials: 'include',
    headers,
  });

  if (!response.ok) {
    let details: ApiErrorDetails | undefined;
    try {
      const body: unknown = await response.json();
      if (isApiErrorDetails(body)) details = body;
    } catch {
      // Some API errors do not include a JSON body.
    }

    throw new ApiClientError(
      details?.message ?? `Request failed (${response.status})`,
      response.status,
      details
    );
  }

  if (response.status === 204) return undefined as T;
  return (await response.json()) as T;
}
