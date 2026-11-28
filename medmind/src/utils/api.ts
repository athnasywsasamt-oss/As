/**
 * Centralized backend URL resolver using `import.meta.env.VITE_API_BASE_URL`.
 * - When `VITE_API_BASE_URL` is empty/unset, returns relative paths (e.g. "/api/health").
 * - When `VITE_API_BASE_URL` is set (e.g. "https://medmind.bonto.page"), returns full URLs.
 */
const RAW_API_BASE_URL = (import.meta.env.VITE_API_BASE_URL ?? '').trim();

export const API_BASE_URL = RAW_API_BASE_URL.replace(/\/+$/, '');

export function apiUrl(path: string): string {
  if (/^https?:\/\//i.test(path)) {
    return path;
  }

  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  if (!API_BASE_URL) {
    return normalizedPath;
  }

  if (API_BASE_URL.endsWith('/api') && normalizedPath.startsWith('/api/')) {
    return `${API_BASE_URL}${normalizedPath.slice(4)}`;
  }

  return `${API_BASE_URL}${normalizedPath}`;
}
