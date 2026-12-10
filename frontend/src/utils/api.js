/**
 * API base URL helper for dev proxy (/api) and optional external backend (VITE_API_URL).
 */

const rawApiBase = import.meta.env.VITE_API_URL || '';
export const API_BASE_URL = rawApiBase.replace(/\/+$/, '');

export function apiUrl(path) {
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  return `${API_BASE_URL}${normalizedPath}`;
}
