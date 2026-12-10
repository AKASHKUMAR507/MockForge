export type HttpMethod = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

export type FieldType = 'string' | 'number' | 'boolean' | 'object' | 'array';

export interface RequestSchemaConfig {
  required?: string[];
  types?: Record<string, FieldType>;
  jsonSchema?: Record<string, unknown>;
}

export interface Project {
  id: string;
  slug: string;
  name: string;
  authRequired: boolean;
  apiKey: string | null;
  expiresAt: string | null;
  createdAt: string;
}

export interface MockEndpoint {
  id: string;
  projectId: string;
  method: HttpMethod;
  pathPattern: string;
  collectionName: string | null;
  isStateful: boolean;
  requestSchema: RequestSchemaConfig | null;
  responseStatus: number;
  responseBody: unknown;
  delayMs: number;
  errorRate: number;
  createdAt: string;
}

export interface SandboxRecord {
  id: string;
  projectId: string;
  collectionName: string;
  data: Record<string, unknown>;
  createdAt: string;
  updatedAt: string;
}

export interface GraphqlConfig {
  projectId: string;
  sdlText: string;
  mockOverrides: Record<string, unknown>;
  updatedAt: string;
}

export type LogProtocol = 'REST' | 'GRAPHQL';

export interface RequestLog {
  id: string;
  projectId: string;
  protocol: LogProtocol;
  method: string;
  path: string;
  operationName: string | null;
  headers: Record<string, unknown>;
  queryParams: Record<string, unknown>;
  requestBody: unknown;
  responseStatus: number;
  responseBody: unknown;
  durationMs: number;
  createdAt: string;
}

export interface CreateProjectInput {
  name: string;
  slug?: string;
  ttlHours?: number | null;
  authRequired?: boolean;
  apiKey?: string | null;
}

export interface UpsertEndpointInput {
  id?: string;
  method: HttpMethod;
  pathPattern: string;
  collectionName?: string | null;
  isStateful: boolean;
  requestSchema?: RequestSchemaConfig | null;
  responseStatus: number;
  responseBody: unknown;
  delayMs?: number;
  errorRate?: number;
}

export interface UpdateGraphqlInput {
  sdlText: string;
  mockOverrides?: Record<string, unknown>;
}

export interface CreateLogInput {
  projectId: string;
  protocol: LogProtocol;
  method: string;
  path: string;
  operationName?: string | null;
  headers: Record<string, unknown>;
  queryParams: Record<string, unknown>;
  requestBody: unknown;
  responseStatus: number;
  responseBody: unknown;
  durationMs: number;
}

export interface LogQueryOptions {
  limit?: number;
  protocol?: 'ALL' | LogProtocol;
  method?: string;
  statusGroup?: 'ALL' | '2xx' | '4xx' | '5xx' | 'ERRORS';
}
