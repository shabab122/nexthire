const base = (import.meta.env.VITE_API_URL || '/api').replace(/\/$/, '');
export class ApiError extends Error {
  constructor(message, status) {
    super(message);
    this.status = status;
  }
}
export async function api(path, options = {}) {
  let response;
  const multipart = options.body instanceof FormData;
  try {
    response = await fetch(`${base}${path}`, {
      ...options,
      credentials: 'include',
      headers: {
        ...(options.body && !multipart ? { 'Content-Type': 'application/json' } : {}),
        ...options.headers,
      },
      body: multipart ? options.body : options.body ? JSON.stringify(options.body) : undefined,
    });
  } catch (error) {
    if (error.name === 'AbortError') throw error;
    throw new ApiError(
      'Could not reach the server. Check your connection and make sure the API is running.',
      0,
    );
  }
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    if (response.status === 401 && !path.startsWith('/auth/'))
      window.dispatchEvent(new Event('session-expired'));
    throw new ApiError(
      data.message || 'The request could not be completed. Please try again.',
      response.status,
    );
  }
  if (
    options.method &&
    options.method !== 'GET' &&
    [
      'notifications',
      'applications',
      'people',
      'interviews',
      'messaging',
      'discovery',
      'billing',
    ].some((prefix) => path === '/' + prefix || path.startsWith('/' + prefix + '/'))
  )
    window.dispatchEvent(new Event('notifications-updated'));
  return data;
}
export const queryString = (object) => {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(object))
    if (value !== '' && value !== undefined && value !== null) params.set(key, value);
  return params.toString();
};

export const apiUrl = (path) => base + path;
export const fileUrl = (id) => base + '/files/' + id;
export const avatarUrl = (user) =>
  user?.avatarFile?.fileId ? fileUrl(user.avatarFile.fileId) : undefined;
