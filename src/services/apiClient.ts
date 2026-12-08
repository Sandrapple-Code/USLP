// In-memory auth token store (NEVER persisted to localStorage or sessionStorage)
let memoryAccessToken: string | null = null;

export function setApiAccessToken(token: string | null) {
  memoryAccessToken = token;
}

export function getApiAccessToken(): string | null {
  return memoryAccessToken;
}

export class ApiError extends Error {
  status: number;
  code?: string;
  constructor(message: string, status: number, code?: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export async function apiRequest<T>(
  url: string,
  options: {
    method?: string;
    body?: unknown;
    headers?: Record<string, string>;
  } = {}
): Promise<T> {
  const headers: Record<string, string> = {
    ...(options.headers ?? {}),
  };

  if (memoryAccessToken) {
    headers.Authorization = `Bearer ${memoryAccessToken}`;
  }

  let fetchBody: BodyInit | undefined;
  if (options.body instanceof FormData) {
    fetchBody = options.body;
  } else if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
    fetchBody = JSON.stringify(options.body);
  }

  const res = await fetch(url, {
    method: options.method ?? 'GET',
    headers,
    body: fetchBody,
  });

  const data = (await res.json().catch(() => ({}))) as {
    error?: string;
    code?: string;
  } & T;

  if (!res.ok) {
    throw new ApiError(
      data.error || `Request failed with status ${res.status}`,
      res.status,
      data.code
    );
  }

  return data as T;
}

export function uploadFormDataWithProgress<T>(
  url: string,
  formData: FormData,
  onProgress?: (pct: number) => void,
  method: 'POST' | 'PUT' = 'POST'
): Promise<T> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open(method, url, true);
    if (memoryAccessToken) {
      xhr.setRequestHeader('Authorization', `Bearer ${memoryAccessToken}`);
    }

    xhr.upload.onprogress = (ev) => {
      if (ev.lengthComputable && onProgress) {
        onProgress(Math.round((ev.loaded / ev.total) * 100));
      }
    };

    xhr.onload = () => {
      try {
        const parsed = JSON.parse(xhr.responseText || '{}') as { error?: string; code?: string } & T;
        if (xhr.status >= 200 && xhr.status < 300) {
          resolve(parsed);
        } else {
          reject(new ApiError(parsed.error || `Upload failed (${xhr.status})`, xhr.status, parsed.code));
        }
      } catch {
        reject(new ApiError(`Upload failed with status ${xhr.status}`, xhr.status));
      }
    };

    xhr.onerror = () => reject(new ApiError('Network error while uploading file.', 0));
    xhr.send(formData);
  });
}
