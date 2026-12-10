import type {
  GraphqlConfig,
  MockEndpoint,
  Project,
  ProjectDetails,
  RequestLog,
  UpsertEndpointPayload,
} from '@/types/mockforge';

export const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_URL?.replace(/\/+$/, '') || 'http://localhost:4000';

async function apiFetch<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE_URL}${path}`, {
    ...init,
    headers: {
      ...(init?.body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      ...(init?.headers ?? {}),
    },
    cache: 'no-store',
  });

  const text = await res.text();
  let data: any = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = { message: text };
  }

  if (!res.ok) {
    const errMsg = data?.details
      ? `${data.error || 'Request failed'}: ${typeof data.details === 'string' ? data.details : JSON.stringify(data.details)}`
      : data?.error || data?.message || `HTTP ${res.status}`;
    throw new Error(errMsg);
  }

  return data as T;
}

export async function listProjects(): Promise<Project[]> {
  const res = await apiFetch<{ projects: Project[] }>('/api/projects');
  return res.projects;
}

export async function createProject(name: string, ttlHours = 72): Promise<ProjectDetails & Project> {
  return apiFetch<ProjectDetails & Project>('/api/projects', {
    method: 'POST',
    body: JSON.stringify({ name, ttlHours }),
  });
}

export async function getProjectDetails(slug: string): Promise<ProjectDetails> {
  return apiFetch<ProjectDetails>(`/api/projects/${encodeURIComponent(slug)}`);
}

export async function resetSandbox(slug: string): Promise<{ reset: boolean; deletedRecords: number }> {
  return apiFetch<{ reset: boolean; deletedRecords: number }>(
    `/api/projects/${encodeURIComponent(slug)}/reset`,
    { method: 'POST' },
  );
}

export async function upsertEndpoint(
  slug: string,
  payload: UpsertEndpointPayload,
): Promise<MockEndpoint> {
  const res = await apiFetch<{ endpoint: MockEndpoint }>(
    `/api/projects/${encodeURIComponent(slug)}/endpoints`,
    {
      method: 'POST',
      body: JSON.stringify(payload),
    },
  );
  return res.endpoint;
}

export async function deleteEndpoint(slug: string, endpointId: string): Promise<void> {
  await apiFetch<{ deleted: boolean }>(
    `/api/projects/${encodeURIComponent(slug)}/endpoints/${encodeURIComponent(endpointId)}`,
    { method: 'DELETE' },
  );
}

export async function updateGraphqlSchema(
  slug: string,
  sdlText: string,
  mockOverrides: Record<string, unknown> = {},
): Promise<GraphqlConfig> {
  const res = await apiFetch<{ graphqlConfig: GraphqlConfig }>(
    `/api/projects/${encodeURIComponent(slug)}/graphql`,
    {
      method: 'PUT',
      body: JSON.stringify({ sdlText, mockOverrides }),
    },
  );
  return res.graphqlConfig;
}

export async function triggerGraphqlEvent(
  slug: string,
  topic: string,
  payload: unknown,
): Promise<{ emitted: boolean; event: unknown }> {
  return apiFetch<{ emitted: boolean; event: unknown }>(
    `/api/projects/${encodeURIComponent(slug)}/graphql/trigger`,
    {
      method: 'POST',
      body: JSON.stringify({ topic, payload }),
    },
  );
}

export async function listLogs(slug: string, limit = 100): Promise<RequestLog[]> {
  const res = await apiFetch<{ logs: RequestLog[] }>(
    `/api/projects/${encodeURIComponent(slug)}/logs?limit=${limit}`,
  );
  return res.logs;
}

export async function clearLogs(slug: string): Promise<{ cleared: number }> {
  return apiFetch<{ cleared: number }>(`/api/projects/${encodeURIComponent(slug)}/logs`, {
    method: 'DELETE',
  });
}

export async function replayLog(
  slug: string,
  logId: string,
): Promise<{ replayed: boolean; targetUrl: string; status: number; body: unknown }> {
  return apiFetch<{ replayed: boolean; targetUrl: string; status: number; body: unknown }>(
    `/api/projects/${encodeURIComponent(slug)}/logs/${encodeURIComponent(logId)}/replay`,
    { method: 'POST' },
  );
}

export async function listCollectionRecords(
  slug: string,
  collectionName: string,
): Promise<Array<{ id: string; data: Record<string, unknown> }>> {
  const res = await apiFetch<{ records: Array<{ id: string; data: Record<string, unknown> }> }>(
    `/api/projects/${encodeURIComponent(slug)}/records/${encodeURIComponent(collectionName)}`,
  );
  return res.records;
}

export function buildCurlCommand(
  baseUrl: string,
  method: string,
  path: string,
  body?: unknown,
  headers?: Record<string, unknown>,
  queryParams?: Record<string, unknown>,
): string {
  const cleanPath = path.startsWith('/') ? path : `/${path}`;
  const qs = new URLSearchParams();
  if (queryParams) {
    for (const [k, v] of Object.entries(queryParams)) {
      if (v !== undefined && v !== null) qs.set(k, String(v));
    }
  }
  const queryStr = qs.toString();
  const url = `${baseUrl}${cleanPath}${queryStr ? `?${queryStr}` : ''}`;

  const parts = [`curl -X ${method.toUpperCase()} "${url}"`];
  const hasBody = method.toUpperCase() !== 'GET' && method.toUpperCase() !== 'DELETE' && body !== undefined && body !== null;

  if (headers) {
    for (const [k, v] of Object.entries(headers)) {
      const lower = k.toLowerCase();
      if (['host', 'content-length', 'connection', 'user-agent', 'accept-encoding'].includes(lower)) {
        continue;
      }
      if (typeof v === 'string') {
        parts.push(`-H "${k}: ${v.replace(/"/g, '\\"')}"`);
      }
    }
  } else if (hasBody) {
    parts.push(`-H "Content-Type: application/json"`);
  }

  if (hasBody) {
    const serialized = typeof body === 'string' ? body : JSON.stringify(body);
    parts.push(`-d '${serialized.replace(/'/g, "'\\''")}'`);
  }

  return parts.join(' \\\n  ');
}
