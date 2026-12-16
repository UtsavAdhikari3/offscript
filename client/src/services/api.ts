let token = '';
export const setToken = (value: string) => {
  token = value;
};
export async function api<T>(path: string, body?: unknown, method = 'POST'): Promise<T> {
  const response = await fetch('/api' + path, {
    method: body === undefined ? 'GET' : method,
    headers:
      body === undefined ? {} : { 'Content-Type': 'application/json', 'X-Offscript-Token': token },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  const result = await response.json();
  if (!response.ok || !result.ok) throw new Error(result.error ?? 'Request failed');
  return result.data;
}
