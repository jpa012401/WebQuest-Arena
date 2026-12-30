import type { ApiError } from '../../shared/contracts/api.ts';
import { Failure, HOST_SIGNED_OUT, offline } from './failure.ts';

type Options = { method?: 'GET' | 'POST' | 'PUT' | 'DELETE'; body?: unknown; token?: string };

/** Calls the server. `T` is the reply type the route's contract promises. */
export async function api<T>(path: string, { method = 'GET', body, token }: Options = {}): Promise<T> {
  const headers: Record<string, string> = {};
  if (body !== undefined) headers['content-type'] = 'application/json';
  if (token) headers.authorization = `Bearer ${token}`;
  let response: Response;
  try {
    response = await fetch(path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
  } catch {
    throw offline();
  }
  if (response.status === 204) return undefined as T;
  // The dev proxy answers with plain text when the server is down.
  const reply = (await response.json().catch(() => {
    throw offline();
  })) as unknown;
  if (!response.ok) {
    const { error } = reply as ApiError;
    if (error.code === 'HOST_ONLY') window.dispatchEvent(new Event(HOST_SIGNED_OUT));
    throw new Failure(error.code, error.message, reply);
  }
  return reply as T;
}
