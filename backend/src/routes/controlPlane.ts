import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { eventBus } from '../realtime/eventBus.js';
import { validateSdl } from '../runtime/graphqlRuntime.js';
import type { MockForgeStore } from '../store/store.js';
import type {
  CreateProjectInput,
  LogProtocol,
  LogQueryOptions,
  UpdateGraphqlInput,
  UpsertEndpointInput,
} from '../types.js';

function getBaseUrl(request: FastifyRequest): string {
  const host = request.headers.host || 'localhost:4000';
  const proto = request.protocol || 'http';
  return `${proto}://${host}`;
}

export function registerControlPlaneRoutes(
  app: FastifyInstance,
  store: MockForgeStore,
): void {
  app.get('/health', async () => ({
    status: 'ok',
    storeMode: store.mode,
    timestamp: new Date().toISOString(),
  }));

  // 1.1 Projects
  app.get('/api/projects', async () => {
    const projects = await store.listProjects();
    return { projects };
  });

  app.post('/api/projects', async (request, reply) => {
    const body = (request.body ?? {}) as Partial<CreateProjectInput>;
    if (!body.name || typeof body.name !== 'string' || !body.name.trim()) {
      return reply.status(400).send({ error: 'Project name is required' });
    }

    const project = await store.createProject({
      name: body.name,
      slug: body.slug,
      ttlHours: body.ttlHours ?? 72,
      authRequired: body.authRequired ?? false,
      apiKey: body.apiKey ?? null,
    });

    const baseUrl = getBaseUrl(request);
    return reply.status(201).send({
      id: project.id,
      slug: project.slug,
      name: project.name,
      authRequired: project.authRequired,
      apiKey: project.apiKey,
      expiresAt: project.expiresAt,
      createdAt: project.createdAt,
      restBaseUrl: `${baseUrl}/m/${project.slug}`,
      graphqlUrl: `${baseUrl}/g/${project.slug}/graphql`,
    });
  });

  app.get('/api/projects/:slug', async (request, reply) => {
    const { slug } = request.params as { slug: string };
    const details = await store.getProjectDetails(slug);
    if (!details) {
      return reply.status(404).send({ error: `Project '${slug}' not found` });
    }
    const baseUrl = getBaseUrl(request);
    return {
      ...details,
      restBaseUrl: `${baseUrl}/m/${details.project.slug}`,
      graphqlUrl: `${baseUrl}/g/${details.project.slug}/graphql`,
    };
  });

  app.patch('/api/projects/:slug', async (request, reply) => {
    const { slug } = request.params as { slug: string };
    const body = (request.body ?? {}) as {
      name?: string;
      authRequired?: boolean;
      apiKey?: string | null;
    };
    const updated = await store.updateProject(slug, body);
    if (!updated) {
      return reply.status(404).send({ error: `Project '${slug}' not found` });
    }
    return { project: updated };
  });

  app.post('/api/projects/:slug/reset', async (request, reply) => {
    const { slug } = request.params as { slug: string };
    const result = await store.resetSandbox(slug);
    if (!result) {
      return reply.status(404).send({ error: `Project '${slug}' not found` });
    }
    return {
      reset: true,
      slug,
      deletedRecords: result.deletedRecords,
    };
  });

  // 1.2 REST Endpoints
  app.post('/api/projects/:slug/endpoints', async (request, reply) => {
    const { slug } = request.params as { slug: string };
    const project = await store.getProjectBySlug(slug);
    if (!project) {
      return reply.status(404).send({ error: `Project '${slug}' not found` });
    }

    const body = (request.body ?? {}) as Partial<UpsertEndpointInput>;
    if (!body.method || !['GET', 'POST', 'PUT', 'PATCH', 'DELETE'].includes(body.method)) {
      return reply.status(400).send({ error: 'Valid HTTP method is required' });
    }
    if (!body.pathPattern || typeof body.pathPattern !== 'string') {
      return reply.status(400).send({ error: 'pathPattern is required' });
    }

    const endpoint = await store.upsertEndpoint(project.id, {
      id: body.id,
      method: body.method,
      pathPattern: body.pathPattern,
      collectionName: body.collectionName ?? null,
      isStateful: Boolean(body.isStateful),
      requestSchema: body.requestSchema ?? null,
      responseStatus: body.responseStatus ?? 200,
      responseBody: body.responseBody ?? {},
      delayMs: body.delayMs ?? 0,
      errorRate: body.errorRate ?? 0,
    });

    return reply.status(200).send({ endpoint });
  });

  app.delete('/api/projects/:slug/endpoints/:endpointId', async (request, reply) => {
    const { slug, endpointId } = request.params as { slug: string; endpointId: string };
    const project = await store.getProjectBySlug(slug);
    if (!project) {
      return reply.status(404).send({ error: `Project '${slug}' not found` });
    }

    const deleted = await store.deleteEndpoint(project.id, endpointId);
    if (!deleted) {
      return reply.status(404).send({ error: `Endpoint '${endpointId}' not found` });
    }
    return { deleted: true, id: endpointId };
  });

  // Optional convenience route to inspect stateful virtual records
  app.get('/api/projects/:slug/records/:collectionName', async (request, reply) => {
    const { slug, collectionName } = request.params as { slug: string; collectionName: string };
    const project = await store.getProjectBySlug(slug);
    if (!project) {
      return reply.status(404).send({ error: `Project '${slug}' not found` });
    }
    const records = await store.listRecords(project.id, collectionName);
    return { collectionName, records };
  });

  // 1.3 GraphQL Config & Subscription Trigger
  app.put('/api/projects/:slug/graphql', async (request, reply) => {
    const { slug } = request.params as { slug: string };
    const project = await store.getProjectBySlug(slug);
    if (!project) {
      return reply.status(404).send({ error: `Project '${slug}' not found` });
    }

    const body = (request.body ?? {}) as Partial<UpdateGraphqlInput>;
    if (!body.sdlText || typeof body.sdlText !== 'string') {
      return reply.status(400).send({ error: 'sdlText is required' });
    }

    const check = validateSdl(body.sdlText);
    if (!check.valid) {
      return reply.status(400).send({
        error: 'Invalid GraphQL SDL',
        details: check.error,
      });
    }

    const graphqlConfig = await store.upsertGraphqlConfig(project.id, {
      sdlText: body.sdlText,
      mockOverrides: body.mockOverrides ?? {},
    });
    return { graphqlConfig };
  });

  app.post('/api/projects/:slug/graphql/trigger', async (request, reply) => {
    const { slug } = request.params as { slug: string };
    const project = await store.getProjectBySlug(slug);
    if (!project) {
      return reply.status(404).send({ error: `Project '${slug}' not found` });
    }

    const body = (request.body ?? {}) as { topic?: string; payload?: unknown };
    const topic = body.topic?.trim() || 'ITEM_CREATED';
    const rawPayload =
      typeof body.payload === 'object' && body.payload !== null
        ? (body.payload as Record<string, unknown>)
        : { value: body.payload ?? null };

    const enrichedPayload = {
      topic,
      timestamp: new Date().toISOString(),
      ...rawPayload,
    };

    const emitted = eventBus.emitGraphqlEvent(slug, topic, enrichedPayload);
    return {
      emitted: true,
      event: emitted,
    };
  });

  // 1.4 Live Request Logs & Replay
  app.get('/api/projects/:slug/logs', async (request, reply) => {
    const { slug } = request.params as { slug: string };
    const project = await store.getProjectBySlug(slug);
    if (!project) {
      return reply.status(404).send({ error: `Project '${slug}' not found` });
    }

    const query = (request.query ?? {}) as {
      limit?: string;
      protocol?: string;
      method?: string;
      statusGroup?: string;
    };

    const options: LogQueryOptions = {
      limit: query.limit ? Number(query.limit) : 100,
      protocol: (query.protocol?.toUpperCase() as 'ALL' | LogProtocol) || 'ALL',
      method: query.method?.toUpperCase() || 'ALL',
      statusGroup: (query.statusGroup as LogQueryOptions['statusGroup']) || 'ALL',
    };

    const logs = await store.listLogs(project.id, options);
    return { logs };
  });

  app.delete('/api/projects/:slug/logs', async (request, reply) => {
    const { slug } = request.params as { slug: string };
    const project = await store.getProjectBySlug(slug);
    if (!project) {
      return reply.status(404).send({ error: `Project '${slug}' not found` });
    }
    const cleared = await store.clearLogs(project.id);
    return { cleared };
  });

  app.get('/api/projects/:slug/logs/stream', async (request: FastifyRequest, reply: FastifyReply) => {
    const { slug } = request.params as { slug: string };
    const project = await store.getProjectBySlug(slug);
    if (!project) {
      return reply.status(404).send({ error: `Project '${slug}' not found` });
    }

    reply.raw.writeHead(200, {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      'Access-Control-Allow-Origin': '*',
    });

    reply.raw.write(`event: connected\ndata: ${JSON.stringify({ slug })}\n\n`);

    const unsubscribe = eventBus.subscribeLogs(slug, (log) => {
      reply.raw.write(`event: log\ndata: ${JSON.stringify(log)}\n\n`);
    });

    const heartbeat = setInterval(() => {
      reply.raw.write(`: heartbeat\n\n`);
    }, 15_000);

    request.raw.on('close', () => {
      clearInterval(heartbeat);
      unsubscribe();
      reply.raw.end();
    });

    return reply;
  });

  app.post('/api/projects/:slug/logs/:logId/replay', async (request, reply) => {
    const { slug, logId } = request.params as { slug: string; logId: string };
    const project = await store.getProjectBySlug(slug);
    if (!project) {
      return reply.status(404).send({ error: `Project '${slug}' not found` });
    }

    const log = await store.getLog(project.id, logId);
    if (!log) {
      return reply.status(404).send({ error: `Log '${logId}' not found` });
    }

    const queryPairs = new URLSearchParams();
    for (const [k, v] of Object.entries(log.queryParams ?? {})) {
      if (v !== undefined && v !== null) {
        queryPairs.set(k, String(v));
      }
    }
    const qs = queryPairs.toString();

    const targetUrl =
      log.protocol === 'GRAPHQL'
        ? `/g/${slug}/graphql${qs ? `?${qs}` : ''}`
        : `/m/${slug}${log.path.startsWith('/') ? log.path : `/${log.path}`}${qs ? `?${qs}` : ''}`;

    const forwardHeaders: Record<string, string> = {};
    for (const [k, v] of Object.entries(log.headers ?? {})) {
      const lower = k.toLowerCase();
      if (lower === 'host' || lower === 'content-length' || lower === 'connection') continue;
      if (typeof v === 'string') forwardHeaders[lower] = v;
    }

    const hasBody =
      log.method !== 'GET' && log.method !== 'HEAD' && log.requestBody !== null && log.requestBody !== undefined;
    if (hasBody && !forwardHeaders['content-type']) {
      forwardHeaders['content-type'] = 'application/json';
    }

    const injected = await app.inject({
      method: log.method as any,
      url: targetUrl,
      headers: forwardHeaders,
      payload: hasBody ? (log.requestBody as any) : undefined,
    });

    let body: unknown = injected.body;
    try {
      body = JSON.parse(injected.body);
    } catch {
      // keep raw text
    }

    return {
      replayed: true,
      targetUrl,
      status: injected.statusCode,
      body,
    };
  });
}
