import { Pool } from 'pg';
import {
  DEMO_ENDPOINTS,
  DEMO_INITIAL_RECORDS,
  DEMO_PROJECT_NAME,
  DEMO_PROJECT_SLUG,
  STARTER_GRAPHQL_SDL,
} from '../seed.js';
import type {
  CreateLogInput,
  CreateProjectInput,
  GraphqlConfig,
  LogQueryOptions,
  MockEndpoint,
  Project,
  RequestLog,
  SandboxRecord,
  UpdateGraphqlInput,
  UpsertEndpointInput,
} from '../types.js';
import { normalizePathPattern } from './memoryStore.js';
import { type MockForgeStore, type ProjectDetails, slugifyProjectName } from './store.js';

const MAX_LOGS_PER_PROJECT = 250;

const SCHEMA_SQL = `
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

CREATE TABLE IF NOT EXISTS projects (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slug VARCHAR(80) UNIQUE NOT NULL,
  name VARCHAR(120) NOT NULL,
  auth_required BOOLEAN NOT NULL DEFAULT FALSE,
  api_key VARCHAR(128),
  expires_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS mock_endpoints (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  method VARCHAR(10) NOT NULL CHECK (method IN ('GET', 'POST', 'PUT', 'PATCH', 'DELETE')),
  path_pattern VARCHAR(255) NOT NULL,
  collection_name VARCHAR(100),
  is_stateful BOOLEAN NOT NULL DEFAULT FALSE,
  request_schema JSONB,
  response_status INT NOT NULL DEFAULT 200,
  response_body JSONB NOT NULL DEFAULT '{}'::jsonb,
  delay_ms INT NOT NULL DEFAULT 0 CHECK (delay_ms >= 0 AND delay_ms <= 15000),
  error_rate REAL NOT NULL DEFAULT 0 CHECK (error_rate >= 0 AND error_rate <= 1),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (project_id, method, path_pattern)
);

CREATE TABLE IF NOT EXISTS sandbox_records (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  collection_name VARCHAR(100) NOT NULL,
  data JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_sandbox_records_lookup ON sandbox_records (project_id, collection_name);

CREATE TABLE IF NOT EXISTS graphql_configs (
  project_id UUID PRIMARY KEY REFERENCES projects(id) ON DELETE CASCADE,
  sdl_text TEXT NOT NULL,
  mock_overrides JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS request_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  protocol VARCHAR(10) NOT NULL CHECK (protocol IN ('REST', 'GRAPHQL')),
  method VARCHAR(10) NOT NULL,
  path TEXT NOT NULL,
  operation_name VARCHAR(120),
  headers JSONB NOT NULL DEFAULT '{}'::jsonb,
  query_params JSONB NOT NULL DEFAULT '{}'::jsonb,
  request_body JSONB,
  response_status INT NOT NULL,
  response_body JSONB,
  duration_ms INT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_request_logs_project_time ON request_logs (project_id, created_at DESC);
`;

export class PostgresStore implements MockForgeStore {
  readonly mode = 'postgres' as const;
  private pool: Pool;

  constructor(databaseUrl: string) {
    this.pool = new Pool({ connectionString: databaseUrl });
  }

  async init(): Promise<void> {
    await this.pool.query(SCHEMA_SQL);
    await this.ensureDemoProject();
  }

  async close(): Promise<void> {
    await this.pool.end();
  }

  private async ensureDemoProject(): Promise<void> {
    const existing = await this.getProjectBySlug(DEMO_PROJECT_SLUG);
    if (existing) return;

    const demo = await this.createProject({
      name: DEMO_PROJECT_NAME,
      slug: DEMO_PROJECT_SLUG,
      ttlHours: null,
      authRequired: false,
      apiKey: null,
    });

    for (const ep of DEMO_ENDPOINTS) {
      await this.upsertEndpoint(demo.id, ep);
    }

    for (const rec of DEMO_INITIAL_RECORDS) {
      await this.createRecord(demo.id, rec.collectionName, rec.data);
    }

    await this.upsertGraphqlConfig(demo.id, {
      sdlText: STARTER_GRAPHQL_SDL,
      mockOverrides: {},
    });
  }

  async listProjects(): Promise<Project[]> {
    const { rows } = await this.pool.query(
      `SELECT id, slug, name, auth_required, api_key, expires_at, created_at
       FROM projects
       WHERE expires_at IS NULL OR expires_at > NOW()
       ORDER BY created_at ASC`,
    );
    return rows.map(mapProjectRow);
  }

  async getProjectBySlug(slug: string): Promise<Project | null> {
    const { rows } = await this.pool.query(
      `SELECT id, slug, name, auth_required, api_key, expires_at, created_at
       FROM projects
       WHERE slug = $1 AND (expires_at IS NULL OR expires_at > NOW())
       LIMIT 1`,
      [slug],
    );
    return rows[0] ? mapProjectRow(rows[0]) : null;
  }

  async getProjectDetails(slug: string): Promise<ProjectDetails | null> {
    const project = await this.getProjectBySlug(slug);
    if (!project) return null;
    const [endpoints, graphqlConfig] = await Promise.all([
      this.listEndpoints(project.id),
      this.getGraphqlConfig(project.id),
    ]);
    return { project, endpoints, graphqlConfig };
  }

  async createProject(input: CreateProjectInput): Promise<Project> {
    let slug = input.slug?.trim().toLowerCase() || slugifyProjectName(input.name);
    while (await this.getProjectBySlug(slug)) {
      slug = slugifyProjectName(input.name);
    }

    const expiresAt =
      typeof input.ttlHours === 'number' && input.ttlHours > 0
        ? new Date(Date.now() + input.ttlHours * 3600 * 1000).toISOString()
        : null;

    const { rows } = await this.pool.query(
      `INSERT INTO projects (slug, name, auth_required, api_key, expires_at)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING id, slug, name, auth_required, api_key, expires_at, created_at`,
      [slug, input.name.trim(), Boolean(input.authRequired), input.apiKey ?? null, expiresAt],
    );

    const project = mapProjectRow(rows[0]);
    await this.upsertGraphqlConfig(project.id, {
      sdlText: STARTER_GRAPHQL_SDL,
      mockOverrides: {},
    });
    return project;
  }

  async updateProject(
    slug: string,
    patch: Partial<Pick<Project, 'name' | 'authRequired' | 'apiKey'>>,
  ): Promise<Project | null> {
    const existing = await this.getProjectBySlug(slug);
    if (!existing) return null;

    const { rows } = await this.pool.query(
      `UPDATE projects
       SET name = $2, auth_required = $3, api_key = $4
       WHERE id = $1
       RETURNING id, slug, name, auth_required, api_key, expires_at, created_at`,
      [
        existing.id,
        patch.name ?? existing.name,
        patch.authRequired ?? existing.authRequired,
        patch.apiKey !== undefined ? patch.apiKey : existing.apiKey,
      ],
    );
    return rows[0] ? mapProjectRow(rows[0]) : null;
  }

  async resetSandbox(slug: string): Promise<{ deletedRecords: number } | null> {
    const project = await this.getProjectBySlug(slug);
    if (!project) return null;
    const res = await this.pool.query(`DELETE FROM sandbox_records WHERE project_id = $1`, [
      project.id,
    ]);
    return { deletedRecords: res.rowCount ?? 0 };
  }

  async listEndpoints(projectId: string): Promise<MockEndpoint[]> {
    const { rows } = await this.pool.query(
      `SELECT id, project_id, method, path_pattern, collection_name, is_stateful,
              request_schema, response_status, response_body, delay_ms, error_rate, created_at
       FROM mock_endpoints
       WHERE project_id = $1
       ORDER BY created_at ASC`,
      [projectId],
    );
    return rows.map(mapEndpointRow);
  }

  async upsertEndpoint(projectId: string, input: UpsertEndpointInput): Promise<MockEndpoint> {
    const normalizedPath = normalizePathPattern(input.pathPattern);
    const delayMs = Math.min(15000, Math.max(0, Math.round(input.delayMs ?? 0)));
    const errorRate = Math.min(1, Math.max(0, input.errorRate ?? 0));

    if (input.id) {
      const { rows } = await this.pool.query(
        `UPDATE mock_endpoints
         SET method = $3,
             path_pattern = $4,
             collection_name = $5,
             is_stateful = $6,
             request_schema = $7::jsonb,
             response_status = $8,
             response_body = $9::jsonb,
             delay_ms = $10,
             error_rate = $11
         WHERE id = $1 AND project_id = $2
         RETURNING id, project_id, method, path_pattern, collection_name, is_stateful,
                   request_schema, response_status, response_body, delay_ms, error_rate, created_at`,
        [
          input.id,
          projectId,
          input.method,
          normalizedPath,
          input.collectionName?.trim() || null,
          Boolean(input.isStateful),
          input.requestSchema ? JSON.stringify(input.requestSchema) : null,
          input.responseStatus ?? 200,
          JSON.stringify(input.responseBody ?? {}),
          delayMs,
          errorRate,
        ],
      );
      if (rows[0]) {
        return mapEndpointRow(rows[0]);
      }
    }

    const { rows } = await this.pool.query(
      `INSERT INTO mock_endpoints (
         project_id, method, path_pattern, collection_name, is_stateful,
         request_schema, response_status, response_body, delay_ms, error_rate
       )
       VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7, $8::jsonb, $9, $10)
       ON CONFLICT (project_id, method, path_pattern)
       DO UPDATE SET
         collection_name = EXCLUDED.collection_name,
         is_stateful = EXCLUDED.is_stateful,
         request_schema = EXCLUDED.request_schema,
         response_status = EXCLUDED.response_status,
         response_body = EXCLUDED.response_body,
         delay_ms = EXCLUDED.delay_ms,
         error_rate = EXCLUDED.error_rate
       RETURNING id, project_id, method, path_pattern, collection_name, is_stateful,
                 request_schema, response_status, response_body, delay_ms, error_rate, created_at`,
      [
        projectId,
        input.method,
        normalizedPath,
        input.collectionName?.trim() || null,
        Boolean(input.isStateful),
        input.requestSchema ? JSON.stringify(input.requestSchema) : null,
        input.responseStatus ?? 200,
        JSON.stringify(input.responseBody ?? {}),
        delayMs,
        errorRate,
      ],
    );
    return mapEndpointRow(rows[0]);
  }

  async deleteEndpoint(projectId: string, endpointId: string): Promise<boolean> {
    const res = await this.pool.query(
      `DELETE FROM mock_endpoints WHERE id = $1 AND project_id = $2`,
      [endpointId, projectId],
    );
    return (res.rowCount ?? 0) > 0;
  }

  async listRecords(projectId: string, collectionName: string): Promise<SandboxRecord[]> {
    const { rows } = await this.pool.query(
      `SELECT id, project_id, collection_name, data, created_at, updated_at
       FROM sandbox_records
       WHERE project_id = $1 AND collection_name = $2
       ORDER BY created_at ASC`,
      [projectId, collectionName],
    );
    return rows.map(mapRecordRow);
  }

  async getRecord(
    projectId: string,
    collectionName: string,
    recordId: string,
  ): Promise<SandboxRecord | null> {
    const { rows } = await this.pool.query(
      `SELECT id, project_id, collection_name, data, created_at, updated_at
       FROM sandbox_records
       WHERE project_id = $1 AND collection_name = $2
         AND (id::text = $3 OR data->>'id' = $3)
       LIMIT 1`,
      [projectId, collectionName, recordId],
    );
    return rows[0] ? mapRecordRow(rows[0]) : null;
  }

  async createRecord(
    projectId: string,
    collectionName: string,
    data: Record<string, unknown>,
  ): Promise<SandboxRecord> {
    const initialData = { ...data };
    const providedId =
      typeof initialData.id === 'string' && initialData.id.trim().length > 0
        ? initialData.id.trim()
        : null;

    if (providedId) {
      initialData.id = providedId;
      const { rows } = await this.pool.query(
        `INSERT INTO sandbox_records (project_id, collection_name, data)
         VALUES ($1, $2, $3::jsonb)
         RETURNING id, project_id, collection_name, data, created_at, updated_at`,
        [projectId, collectionName, JSON.stringify(initialData)],
      );
      return mapRecordRow(rows[0]);
    }

    const { rows } = await this.pool.query(
      `WITH inserted AS (
         INSERT INTO sandbox_records (id, project_id, collection_name, data)
         VALUES (gen_random_uuid(), $1, $2, $3::jsonb)
         RETURNING id, project_id, collection_name, data, created_at, updated_at
       )
       UPDATE sandbox_records s
       SET data = jsonb_set(s.data, '{id}', to_jsonb(s.id::text))
       FROM inserted
       WHERE s.id = inserted.id
       RETURNING s.id, s.project_id, s.collection_name, s.data, s.created_at, s.updated_at`,
      [projectId, collectionName, JSON.stringify(initialData)],
    );
    return mapRecordRow(rows[0]);
  }

  async updateRecord(
    projectId: string,
    collectionName: string,
    recordId: string,
    patch: Record<string, unknown>,
    replace = false,
  ): Promise<SandboxRecord | null> {
    const existing = await this.getRecord(projectId, collectionName, recordId);
    if (!existing) return null;

    const nextData: Record<string, unknown> = replace
      ? { ...patch, id: existing.data.id ?? existing.id }
      : { ...existing.data, ...patch, id: existing.data.id ?? existing.id };

    const { rows } = await this.pool.query(
      `UPDATE sandbox_records
       SET data = $2::jsonb, updated_at = NOW()
       WHERE id = $1
       RETURNING id, project_id, collection_name, data, created_at, updated_at`,
      [existing.id, JSON.stringify(nextData)],
    );
    return rows[0] ? mapRecordRow(rows[0]) : null;
  }

  async deleteRecord(
    projectId: string,
    collectionName: string,
    recordId: string,
  ): Promise<boolean> {
    const res = await this.pool.query(
      `DELETE FROM sandbox_records
       WHERE project_id = $1 AND collection_name = $2
         AND (id::text = $3 OR data->>'id' = $3)`,
      [projectId, collectionName, recordId],
    );
    return (res.rowCount ?? 0) > 0;
  }

  async getGraphqlConfig(projectId: string): Promise<GraphqlConfig> {
    const { rows } = await this.pool.query(
      `SELECT project_id, sdl_text, mock_overrides, updated_at
       FROM graphql_configs
       WHERE project_id = $1
       LIMIT 1`,
      [projectId],
    );
    if (rows[0]) {
      return mapGraphqlRow(rows[0]);
    }
    return this.upsertGraphqlConfig(projectId, {
      sdlText: STARTER_GRAPHQL_SDL,
      mockOverrides: {},
    });
  }

  async upsertGraphqlConfig(projectId: string, input: UpdateGraphqlInput): Promise<GraphqlConfig> {
    const { rows } = await this.pool.query(
      `INSERT INTO graphql_configs (project_id, sdl_text, mock_overrides, updated_at)
       VALUES ($1, $2, $3::jsonb, NOW())
       ON CONFLICT (project_id)
       DO UPDATE SET
         sdl_text = EXCLUDED.sdl_text,
         mock_overrides = EXCLUDED.mock_overrides,
         updated_at = NOW()
       RETURNING project_id, sdl_text, mock_overrides, updated_at`,
      [projectId, input.sdlText, JSON.stringify(input.mockOverrides ?? {})],
    );
    return mapGraphqlRow(rows[0]);
  }

  async addLog(input: CreateLogInput): Promise<RequestLog> {
    const { rows } = await this.pool.query(
      `INSERT INTO request_logs (
         project_id, protocol, method, path, operation_name,
         headers, query_params, request_body, response_status, response_body, duration_ms
       )
       VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7::jsonb, $8::jsonb, $9, $10::jsonb, $11)
       RETURNING id, project_id, protocol, method, path, operation_name,
                 headers, query_params, request_body, response_status, response_body, duration_ms, created_at`,
      [
        input.projectId,
        input.protocol,
        input.method,
        input.path,
        input.operationName ?? null,
        JSON.stringify(input.headers ?? {}),
        JSON.stringify(input.queryParams ?? {}),
        input.requestBody === undefined ? null : JSON.stringify(input.requestBody),
        input.responseStatus,
        input.responseBody === undefined ? null : JSON.stringify(input.responseBody),
        Math.max(0, Math.round(input.durationMs)),
      ],
    );

    // FIFO cleanup to keep latest 250 logs per project
    await this.pool.query(
      `DELETE FROM request_logs
       WHERE project_id = $1
         AND id NOT IN (
           SELECT id FROM request_logs
           WHERE project_id = $1
           ORDER BY created_at DESC
           LIMIT $2
         )`,
      [input.projectId, MAX_LOGS_PER_PROJECT],
    );

    return mapLogRow(rows[0]);
  }

  async listLogs(projectId: string, options: LogQueryOptions = {}): Promise<RequestLog[]> {
    const limit = Math.min(MAX_LOGS_PER_PROJECT, Math.max(1, options.limit ?? 100));
    const conditions: string[] = ['project_id = $1'];
    const params: unknown[] = [projectId];

    if (options.protocol && options.protocol !== 'ALL') {
      params.push(options.protocol);
      conditions.push(`protocol = $${params.length}`);
    }

    if (options.method && options.method !== 'ALL') {
      if (options.method === 'GRAPHQL') {
        conditions.push(`protocol = 'GRAPHQL'`);
      } else {
        params.push(options.method.toUpperCase());
        conditions.push(`UPPER(method) = $${params.length}`);
      }
    }

    if (options.statusGroup === '2xx') {
      conditions.push(`response_status >= 200 AND response_status < 300`);
    } else if (options.statusGroup === '4xx') {
      conditions.push(`response_status >= 400 AND response_status < 500`);
    } else if (options.statusGroup === '5xx') {
      conditions.push(`response_status >= 500 AND response_status < 600`);
    } else if (options.statusGroup === 'ERRORS') {
      conditions.push(`response_status >= 400`);
    }

    params.push(limit);
    const { rows } = await this.pool.query(
      `SELECT id, project_id, protocol, method, path, operation_name,
              headers, query_params, request_body, response_status, response_body, duration_ms, created_at
       FROM request_logs
       WHERE ${conditions.join(' AND ')}
       ORDER BY created_at DESC
       LIMIT $${params.length}`,
      params,
    );
    return rows.map(mapLogRow);
  }

  async getLog(projectId: string, logId: string): Promise<RequestLog | null> {
    const { rows } = await this.pool.query(
      `SELECT id, project_id, protocol, method, path, operation_name,
              headers, query_params, request_body, response_status, response_body, duration_ms, created_at
       FROM request_logs
       WHERE project_id = $1 AND id = $2
       LIMIT 1`,
      [projectId, logId],
    );
    return rows[0] ? mapLogRow(rows[0]) : null;
  }

  async clearLogs(projectId: string): Promise<number> {
    const res = await this.pool.query(`DELETE FROM request_logs WHERE project_id = $1`, [
      projectId,
    ]);
    return res.rowCount ?? 0;
  }
}

function mapProjectRow(row: Record<string, any>): Project {
  return {
    id: String(row.id),
    slug: String(row.slug),
    name: String(row.name),
    authRequired: Boolean(row.auth_required),
    apiKey: row.api_key ? String(row.api_key) : null,
    expiresAt: row.expires_at ? new Date(row.expires_at).toISOString() : null,
    createdAt: new Date(row.created_at).toISOString(),
  };
}

function mapEndpointRow(row: Record<string, any>): MockEndpoint {
  return {
    id: String(row.id),
    projectId: String(row.project_id),
    method: row.method,
    pathPattern: String(row.path_pattern),
    collectionName: row.collection_name ? String(row.collection_name) : null,
    isStateful: Boolean(row.is_stateful),
    requestSchema: row.request_schema ?? null,
    responseStatus: Number(row.response_status),
    responseBody: row.response_body ?? {},
    delayMs: Number(row.delay_ms),
    errorRate: Number(row.error_rate),
    createdAt: new Date(row.created_at).toISOString(),
  };
}

function mapRecordRow(row: Record<string, any>): SandboxRecord {
  return {
    id: String(row.id),
    projectId: String(row.project_id),
    collectionName: String(row.collection_name),
    data: (row.data ?? {}) as Record<string, unknown>,
    createdAt: new Date(row.created_at).toISOString(),
    updatedAt: new Date(row.updated_at).toISOString(),
  };
}

function mapGraphqlRow(row: Record<string, any>): GraphqlConfig {
  return {
    projectId: String(row.project_id),
    sdlText: String(row.sdl_text),
    mockOverrides: (row.mock_overrides ?? {}) as Record<string, unknown>,
    updatedAt: new Date(row.updated_at).toISOString(),
  };
}

function mapLogRow(row: Record<string, any>): RequestLog {
  return {
    id: String(row.id),
    projectId: String(row.project_id),
    protocol: row.protocol,
    method: String(row.method),
    path: String(row.path),
    operationName: row.operation_name ? String(row.operation_name) : null,
    headers: (row.headers ?? {}) as Record<string, unknown>,
    queryParams: (row.query_params ?? {}) as Record<string, unknown>,
    requestBody: row.request_body ?? null,
    responseStatus: Number(row.response_status),
    responseBody: row.response_body ?? null,
    durationMs: Number(row.duration_ms),
    createdAt: new Date(row.created_at).toISOString(),
  };
}
