import crypto from 'node:crypto';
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
import { type MockForgeStore, type ProjectDetails, slugifyProjectName } from './store.js';

const MAX_LOGS_PER_PROJECT = 250;

export class MemoryStore implements MockForgeStore {
  readonly mode = 'memory' as const;

  private projects = new Map<string, Project>();
  private endpoints = new Map<string, MockEndpoint[]>();
  private records = new Map<string, SandboxRecord[]>();
  private graphqlConfigs = new Map<string, GraphqlConfig>();
  private logs = new Map<string, RequestLog[]>();

  async init(): Promise<void> {
    await this.ensureDemoProject();
  }

  async close(): Promise<void> {
    // No external resources to close.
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

  private isExpired(project: Project): boolean {
    if (!project.expiresAt) return false;
    return Date.parse(project.expiresAt) <= Date.now();
  }

  async listProjects(): Promise<Project[]> {
    const result: Project[] = [];
    for (const project of this.projects.values()) {
      if (!this.isExpired(project)) {
        result.push(project);
      }
    }
    return result.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  }

  async getProjectBySlug(slug: string): Promise<Project | null> {
    for (const project of this.projects.values()) {
      if (project.slug === slug) {
        if (this.isExpired(project)) {
          return null;
        }
        return project;
      }
    }
    return null;
  }

  async getProjectDetails(slug: string): Promise<ProjectDetails | null> {
    const project = await this.getProjectBySlug(slug);
    if (!project) return null;
    const endpoints = await this.listEndpoints(project.id);
    const graphqlConfig = await this.getGraphqlConfig(project.id);
    return { project, endpoints, graphqlConfig };
  }

  async createProject(input: CreateProjectInput): Promise<Project> {
    const now = new Date().toISOString();
    let slug = input.slug?.trim().toLowerCase() || slugifyProjectName(input.name);
    while (await this.getProjectBySlug(slug)) {
      slug = slugifyProjectName(input.name);
    }

    const expiresAt =
      typeof input.ttlHours === 'number' && input.ttlHours > 0
        ? new Date(Date.now() + input.ttlHours * 3600 * 1000).toISOString()
        : null;

    const project: Project = {
      id: crypto.randomUUID(),
      slug,
      name: input.name.trim(),
      authRequired: Boolean(input.authRequired),
      apiKey: input.apiKey ?? null,
      expiresAt,
      createdAt: now,
    };

    this.projects.set(project.id, project);
    this.endpoints.set(project.id, []);
    this.records.set(project.id, []);
    this.logs.set(project.id, []);
    this.graphqlConfigs.set(project.id, {
      projectId: project.id,
      sdlText: STARTER_GRAPHQL_SDL,
      mockOverrides: {},
      updatedAt: now,
    });

    return project;
  }

  async updateProject(
    slug: string,
    patch: Partial<Pick<Project, 'name' | 'authRequired' | 'apiKey'>>,
  ): Promise<Project | null> {
    const project = await this.getProjectBySlug(slug);
    if (!project) return null;

    const updated: Project = {
      ...project,
      name: patch.name !== undefined ? patch.name : project.name,
      authRequired: patch.authRequired !== undefined ? patch.authRequired : project.authRequired,
      apiKey: patch.apiKey !== undefined ? patch.apiKey : project.apiKey,
    };
    this.projects.set(project.id, updated);
    return updated;
  }

  async resetSandbox(slug: string): Promise<{ deletedRecords: number } | null> {
    const project = await this.getProjectBySlug(slug);
    if (!project) return null;
    const current = this.records.get(project.id) ?? [];
    const deletedRecords = current.length;
    this.records.set(project.id, []);
    return { deletedRecords };
  }

  async listEndpoints(projectId: string): Promise<MockEndpoint[]> {
    return [...(this.endpoints.get(projectId) ?? [])];
  }

  async upsertEndpoint(projectId: string, input: UpsertEndpointInput): Promise<MockEndpoint> {
    const list = this.endpoints.get(projectId) ?? [];
    const normalizedPath = normalizePathPattern(input.pathPattern);
    const now = new Date().toISOString();

    const matchIndex = list.findIndex(
      (ep) =>
        (input.id && ep.id === input.id) ||
        (ep.method === input.method && ep.pathPattern === normalizedPath),
    );

    const endpoint: MockEndpoint = {
      id: matchIndex >= 0 ? list[matchIndex].id : input.id || crypto.randomUUID(),
      projectId,
      method: input.method,
      pathPattern: normalizedPath,
      collectionName: input.collectionName?.trim() || null,
      isStateful: Boolean(input.isStateful),
      requestSchema: input.requestSchema ?? null,
      responseStatus: input.responseStatus ?? 200,
      responseBody: input.responseBody ?? {},
      delayMs: clampNumber(input.delayMs ?? 0, 0, 15000),
      errorRate: clampNumber(input.errorRate ?? 0, 0, 1),
      createdAt: matchIndex >= 0 ? list[matchIndex].createdAt : now,
    };

    if (matchIndex >= 0) {
      list[matchIndex] = endpoint;
    } else {
      list.push(endpoint);
    }
    this.endpoints.set(projectId, list);
    return endpoint;
  }

  async deleteEndpoint(projectId: string, endpointId: string): Promise<boolean> {
    const list = this.endpoints.get(projectId) ?? [];
    const next = list.filter((ep) => ep.id !== endpointId);
    if (next.length === list.length) return false;
    this.endpoints.set(projectId, next);
    return true;
  }

  async listRecords(projectId: string, collectionName: string): Promise<SandboxRecord[]> {
    const list = this.records.get(projectId) ?? [];
    return list.filter((r) => r.collectionName === collectionName);
  }

  async getRecord(
    projectId: string,
    collectionName: string,
    recordId: string,
  ): Promise<SandboxRecord | null> {
    const list = this.records.get(projectId) ?? [];
    return (
      list.find(
        (r) =>
          r.collectionName === collectionName &&
          (r.id === recordId || String(r.data.id ?? '') === recordId),
      ) ?? null
    );
  }

  async createRecord(
    projectId: string,
    collectionName: string,
    data: Record<string, unknown>,
  ): Promise<SandboxRecord> {
    const now = new Date().toISOString();
    const recordId =
      typeof data.id === 'string' && data.id.trim().length > 0
        ? data.id.trim()
        : crypto.randomUUID();
    const mergedData: Record<string, unknown> = {
      ...data,
      id: recordId,
    };
    const record: SandboxRecord = {
      id: recordId,
      projectId,
      collectionName,
      data: mergedData,
      createdAt: now,
      updatedAt: now,
    };
    const list = this.records.get(projectId) ?? [];
    list.push(record);
    this.records.set(projectId, list);
    return record;
  }

  async updateRecord(
    projectId: string,
    collectionName: string,
    recordId: string,
    patch: Record<string, unknown>,
    replace = false,
  ): Promise<SandboxRecord | null> {
    const list = this.records.get(projectId) ?? [];
    const idx = list.findIndex(
      (r) =>
        r.collectionName === collectionName &&
        (r.id === recordId || String(r.data.id ?? '') === recordId),
    );
    if (idx < 0) return null;

    const existing = list[idx];
    const nextData: Record<string, unknown> = replace
      ? { ...patch, id: existing.data.id ?? existing.id }
      : { ...existing.data, ...patch, id: existing.data.id ?? existing.id };

    const updated: SandboxRecord = {
      ...existing,
      data: nextData,
      updatedAt: new Date().toISOString(),
    };
    list[idx] = updated;
    this.records.set(projectId, list);
    return updated;
  }

  async deleteRecord(
    projectId: string,
    collectionName: string,
    recordId: string,
  ): Promise<boolean> {
    const list = this.records.get(projectId) ?? [];
    const next = list.filter(
      (r) =>
        !(
          r.collectionName === collectionName &&
          (r.id === recordId || String(r.data.id ?? '') === recordId)
        ),
    );
    if (next.length === list.length) return false;
    this.records.set(projectId, next);
    return true;
  }

  async getGraphqlConfig(projectId: string): Promise<GraphqlConfig> {
    const existing = this.graphqlConfigs.get(projectId);
    if (existing) return existing;
    const created: GraphqlConfig = {
      projectId,
      sdlText: STARTER_GRAPHQL_SDL,
      mockOverrides: {},
      updatedAt: new Date().toISOString(),
    };
    this.graphqlConfigs.set(projectId, created);
    return created;
  }

  async upsertGraphqlConfig(projectId: string, input: UpdateGraphqlInput): Promise<GraphqlConfig> {
    const current = await this.getGraphqlConfig(projectId);
    const updated: GraphqlConfig = {
      projectId,
      sdlText: input.sdlText,
      mockOverrides: input.mockOverrides ?? current.mockOverrides ?? {},
      updatedAt: new Date().toISOString(),
    };
    this.graphqlConfigs.set(projectId, updated);
    return updated;
  }

  async addLog(input: CreateLogInput): Promise<RequestLog> {
    const log: RequestLog = {
      id: crypto.randomUUID(),
      projectId: input.projectId,
      protocol: input.protocol,
      method: input.method,
      path: input.path,
      operationName: input.operationName ?? null,
      headers: input.headers,
      queryParams: input.queryParams,
      requestBody: input.requestBody,
      responseStatus: input.responseStatus,
      responseBody: input.responseBody,
      durationMs: input.durationMs,
      createdAt: new Date().toISOString(),
    };

    const list = this.logs.get(input.projectId) ?? [];
    list.unshift(log);
    if (list.length > MAX_LOGS_PER_PROJECT) {
      list.length = MAX_LOGS_PER_PROJECT;
    }
    this.logs.set(input.projectId, list);
    return log;
  }

  async listLogs(projectId: string, options: LogQueryOptions = {}): Promise<RequestLog[]> {
    const limit = clampNumber(options.limit ?? 100, 1, MAX_LOGS_PER_PROJECT);
    const list = this.logs.get(projectId) ?? [];

    const filtered = list.filter((log) => {
      if (options.protocol && options.protocol !== 'ALL' && log.protocol !== options.protocol) {
        return false;
      }
      if (options.method && options.method !== 'ALL') {
        if (options.method === 'GRAPHQL') {
          if (log.protocol !== 'GRAPHQL') return false;
        } else if (log.method.toUpperCase() !== options.method.toUpperCase()) {
          return false;
        }
      }
      if (options.statusGroup && options.statusGroup !== 'ALL') {
        if (options.statusGroup === '2xx' && (log.responseStatus < 200 || log.responseStatus >= 300)) {
          return false;
        }
        if (options.statusGroup === '4xx' && (log.responseStatus < 400 || log.responseStatus >= 500)) {
          return false;
        }
        if (options.statusGroup === '5xx' && (log.responseStatus < 500 || log.responseStatus >= 600)) {
          return false;
        }
        if (options.statusGroup === 'ERRORS' && log.responseStatus < 400) {
          return false;
        }
      }
      return true;
    });

    return filtered.slice(0, limit);
  }

  async getLog(projectId: string, logId: string): Promise<RequestLog | null> {
    const list = this.logs.get(projectId) ?? [];
    return list.find((l) => l.id === logId) ?? null;
  }

  async clearLogs(projectId: string): Promise<number> {
    const list = this.logs.get(projectId) ?? [];
    const count = list.length;
    this.logs.set(projectId, []);
    return count;
  }
}

export function normalizePathPattern(pathPattern: string): string {
  const trimmed = pathPattern.trim();
  if (!trimmed) return '/';
  const withLeadingSlash = trimmed.startsWith('/') ? trimmed : `/${trimmed}`;
  if (withLeadingSlash.length > 1 && withLeadingSlash.endsWith('/')) {
    return withLeadingSlash.slice(0, -1);
  }
  return withLeadingSlash;
}

function clampNumber(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, value));
}
