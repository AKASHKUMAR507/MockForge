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

export interface ProjectDetails {
  project: Project;
  endpoints: MockEndpoint[];
  graphqlConfig: GraphqlConfig;
}

export interface MockForgeStore {
  readonly mode: 'postgres' | 'memory';
  init(): Promise<void>;
  close(): Promise<void>;

  // Projects
  listProjects(): Promise<Project[]>;
  getProjectBySlug(slug: string): Promise<Project | null>;
  getProjectDetails(slug: string): Promise<ProjectDetails | null>;
  createProject(input: CreateProjectInput): Promise<Project>;
  updateProject(
    slug: string,
    patch: Partial<Pick<Project, 'name' | 'authRequired' | 'apiKey'>>,
  ): Promise<Project | null>;
  resetSandbox(slug: string): Promise<{ deletedRecords: number } | null>;

  // REST Endpoints
  listEndpoints(projectId: string): Promise<MockEndpoint[]>;
  upsertEndpoint(projectId: string, input: UpsertEndpointInput): Promise<MockEndpoint>;
  deleteEndpoint(projectId: string, endpointId: string): Promise<boolean>;

  // Stateful Virtual Records
  listRecords(projectId: string, collectionName: string): Promise<SandboxRecord[]>;
  getRecord(
    projectId: string,
    collectionName: string,
    recordId: string,
  ): Promise<SandboxRecord | null>;
  createRecord(
    projectId: string,
    collectionName: string,
    data: Record<string, unknown>,
  ): Promise<SandboxRecord>;
  updateRecord(
    projectId: string,
    collectionName: string,
    recordId: string,
    patch: Record<string, unknown>,
    replace?: boolean,
  ): Promise<SandboxRecord | null>;
  deleteRecord(
    projectId: string,
    collectionName: string,
    recordId: string,
  ): Promise<boolean>;

  // GraphQL Config
  getGraphqlConfig(projectId: string): Promise<GraphqlConfig>;
  upsertGraphqlConfig(projectId: string, input: UpdateGraphqlInput): Promise<GraphqlConfig>;

  // Request Logs
  addLog(input: CreateLogInput): Promise<RequestLog>;
  listLogs(projectId: string, options?: LogQueryOptions): Promise<RequestLog[]>;
  getLog(projectId: string, logId: string): Promise<RequestLog | null>;
  clearLogs(projectId: string): Promise<number>;
}

export function slugifyProjectName(name: string): string {
  const base = name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  const suffix = Math.random().toString(36).slice(2, 6);
  return `${base || 'sandbox'}-${suffix}`;
}
