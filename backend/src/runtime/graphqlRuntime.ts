import crypto from 'node:crypto';
import { addMocksToSchema } from '@graphql-tools/mock';
import { makeExecutableSchema } from '@graphql-tools/schema';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { buildSchema, type GraphQLSchema, parse } from 'graphql';
import { createYoga } from 'graphql-yoga';
import { eventBus } from '../realtime/eventBus.js';
import type { MockForgeStore } from '../store/store.js';
import type { Project } from '../types.js';
import type { ProjectRateLimiter } from '../utils/rateLimiter.js';
import { recordAndBroadcast } from './restRuntime.js';

export function validateSdl(sdlText: string): { valid: boolean; error?: string } {
  try {
    buildSchema(sdlText);
    return { valid: true };
  } catch (err) {
    return {
      valid: false,
      error: err instanceof Error ? err.message : 'Invalid GraphQL SDL',
    };
  }
}

function buildMockedSchemaForProject(
  store: MockForgeStore,
  project: Project,
  sdlText: string,
  mockOverrides: Record<string, unknown>,
): GraphQLSchema {
  const ast = parse(sdlText);

  const subscriptionFields: string[] = [];
  const queryFields = new Set<string>();
  const mutationFields = new Set<string>();

  for (const def of ast.definitions) {
    if (def.kind === 'ObjectTypeDefinition' && def.fields) {
      if (def.name.value === 'Subscription') {
        for (const f of def.fields) subscriptionFields.push(f.name.value);
      } else if (def.name.value === 'Query') {
        for (const f of def.fields) queryFields.add(f.name.value);
      } else if (def.name.value === 'Mutation') {
        for (const f of def.fields) mutationFields.add(f.name.value);
      }
    }
  }

  const resolvers: Record<string, Record<string, unknown>> = {};

  const queryResolvers: Record<string, unknown> = {};
  if (queryFields.has('ping')) {
    queryResolvers.ping = () => 'pong';
  }
  if (queryFields.has('tasks')) {
    queryResolvers.tasks = async () => {
      const records = await store.listRecords(project.id, 'tasks');
      return records.map((r) => ({
        ...r.data,
        id: r.data.id ?? r.id,
        createdAt: r.createdAt,
      }));
    };
  }
  if (queryFields.has('task')) {
    queryResolvers.task = async (_parent: unknown, args: { id: string }) => {
      const record = await store.getRecord(project.id, 'tasks', args.id);
      if (!record) return null;
      return {
        ...record.data,
        id: record.data.id ?? record.id,
        createdAt: record.createdAt,
      };
    };
  }
  for (const col of ['users', 'products', 'orders'] as const) {
    if (queryFields.has(col)) {
      queryResolvers[col] = async () => {
        const records = await store.listRecords(project.id, col);
        return records.map((r) => ({
          ...r.data,
          id: r.data.id ?? r.id,
        }));
      };
    }
  }
  if (Object.keys(queryResolvers).length > 0) {
    resolvers.Query = queryResolvers;
  }

  const mutationResolvers: Record<string, unknown> = {};
  if (mutationFields.has('createTask')) {
    mutationResolvers.createTask = async (
      _parent: unknown,
      args: { input: Record<string, unknown> },
    ) => {
      const payload = {
        completed: false,
        priority: 'medium',
        ...(args.input ?? {}),
      };
      const created = await store.createRecord(project.id, 'tasks', payload);
      const task = {
        ...created.data,
        id: created.data.id ?? created.id,
        createdAt: created.createdAt,
      };
      eventBus.emitGraphqlEvent(project.slug, 'ITEM_CREATED', {
        id: task.id,
        title: String((task as Record<string, unknown>).title ?? 'New Task'),
        topic: 'ITEM_CREATED',
        timestamp: created.createdAt,
      });
      return task;
    };
  }
  if (mutationFields.has('updateTask')) {
    mutationResolvers.updateTask = async (
      _parent: unknown,
      args: { id: string; input: Record<string, unknown> },
    ) => {
      const updated = await store.updateRecord(
        project.id,
        'tasks',
        args.id,
        args.input ?? {},
        false,
      );
      if (!updated) return null;
      const task = {
        ...updated.data,
        id: updated.data.id ?? updated.id,
        createdAt: updated.createdAt,
      };
      eventBus.emitGraphqlEvent(project.slug, 'TASK_UPDATED', task);
      return task;
    };
  }
  if (mutationFields.has('deleteTask')) {
    mutationResolvers.deleteTask = async (_parent: unknown, args: { id: string }) => {
      return store.deleteRecord(project.id, 'tasks', args.id);
    };
  }
  if (Object.keys(mutationResolvers).length > 0) {
    resolvers.Mutation = mutationResolvers;
  }

  if (subscriptionFields.length > 0) {
    const subResolvers: Record<string, unknown> = {};
    for (const fieldName of subscriptionFields) {
      subResolvers[fieldName] = {
        subscribe: async function* (
          _parent: unknown,
          args: Record<string, unknown>,
          context: { request?: Request },
        ) {
          const requestedTopic =
            typeof args?.topic === 'string'
              ? args.topic
              : fieldName === 'itemCreated'
                ? 'ITEM_CREATED'
                : fieldName === 'taskUpdated'
                  ? 'TASK_UPDATED'
                  : '*';
          const signal = context?.request?.signal;
          for await (const evt of eventBus.subscribeGraphqlTopic(
            project.slug,
            requestedTopic,
            signal,
          )) {
            yield { [fieldName]: evt.payload };
          }
        },
      };
    }
    resolvers.Subscription = subResolvers;
  }

  const executable = makeExecutableSchema({
    typeDefs: sdlText,
    resolvers,
  });

  const baseMocks: Record<string, () => unknown> = {
    ID: () => crypto.randomUUID().slice(0, 8),
    String: () => 'MockForge String',
    Int: () => Math.floor(Math.random() * 100) + 1,
    Float: () => Number((Math.random() * 100).toFixed(2)),
    Boolean: () => true,
  };

  for (const [typeName, overrideVal] of Object.entries(mockOverrides ?? {})) {
    if (typeof overrideVal === 'object' && overrideVal !== null) {
      baseMocks[typeName] = () => overrideVal;
    } else if (overrideVal !== undefined) {
      baseMocks[typeName] = () => overrideVal;
    }
  }

  return addMocksToSchema({
    schema: executable,
    mocks: baseMocks,
    preserveResolvers: true,
  });
}

function extractOperationName(body: unknown, queryObj: Record<string, unknown>): string | null {
  if (typeof body === 'object' && body !== null) {
    const op = (body as Record<string, unknown>).operationName;
    if (typeof op === 'string' && op.trim()) return op.trim();
    const q = (body as Record<string, unknown>).query;
    if (typeof q === 'string') {
      const match = /\b(?:query|mutation|subscription)\s+([A-Za-z0-9_]+)/.exec(q);
      if (match) return match[1];
    }
  }
  if (typeof queryObj.operationName === 'string' && queryObj.operationName.trim()) {
    return queryObj.operationName.trim();
  }
  return null;
}

function isSubscriptionOperation(body: unknown, queryObj: Record<string, unknown>): boolean {
  const queryText =
    typeof body === 'object' && body !== null && typeof (body as Record<string, unknown>).query === 'string'
      ? ((body as Record<string, unknown>).query as string)
      : typeof queryObj.query === 'string'
        ? queryObj.query
        : '';
  return /^\s*subscription\b/m.test(queryText);
}

export function registerGraphqlRuntime(
  app: FastifyInstance,
  store: MockForgeStore,
  rateLimiter: ProjectRateLimiter,
): void {
  const handler = async (request: FastifyRequest, reply: FastifyReply) => {
    const startMs = Date.now();
    const { slug } = request.params as { slug: string };
    const project = await store.getProjectBySlug(slug);

    if (!project) {
      return reply.status(404).send({
        errors: [{ message: `Project '${slug}' not found or expired` }],
      });
    }

    const rate = rateLimiter.check(slug);
    if (!rate.allowed) {
      return reply
        .header('Retry-After', String(rate.retryAfterSeconds))
        .status(429)
        .send({
          errors: [{ message: 'Rate limit exceeded (120 requests/minute)' }],
        });
    }

    if (project.authRequired && project.apiKey) {
      const providedKey = request.headers['x-api-key'];
      if (providedKey !== project.apiKey) {
        const responseBody = { errors: [{ message: 'Unauthorized: invalid or missing x-api-key' }] };
        await recordAndBroadcast(store, slug, {
          projectId: project.id,
          protocol: 'GRAPHQL',
          method: request.method.toUpperCase(),
          path: `/g/${slug}/graphql`,
          operationName: extractOperationName(
            request.body,
            (request.query ?? {}) as Record<string, unknown>,
          ),
          headers: request.headers as Record<string, unknown>,
          queryParams: (request.query ?? {}) as Record<string, unknown>,
          requestBody: request.body ?? null,
          responseStatus: 401,
          responseBody,
          durationMs: Date.now() - startMs,
        });
        return reply.status(401).send(responseBody);
      }
    }

    const config = await store.getGraphqlConfig(project.id);
    let schema: GraphQLSchema;
    try {
      schema = buildMockedSchemaForProject(store, project, config.sdlText, config.mockOverrides);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Invalid GraphQL SDL';
      const responseBody = { errors: [{ message }] };
      await recordAndBroadcast(store, slug, {
        projectId: project.id,
        protocol: 'GRAPHQL',
        method: request.method.toUpperCase(),
        path: `/g/${slug}/graphql`,
        operationName: extractOperationName(
          request.body,
          (request.query ?? {}) as Record<string, unknown>,
        ),
        headers: request.headers as Record<string, unknown>,
        queryParams: (request.query ?? {}) as Record<string, unknown>,
        requestBody: request.body ?? null,
        responseStatus: 400,
        responseBody,
        durationMs: Date.now() - startMs,
      });
      return reply.status(400).send(responseBody);
    }

    const yoga = createYoga({
      schema,
      graphqlEndpoint: `/g/${slug}/graphql`,
      graphiql: false,
      maskedErrors: false,
    });

    const protocol = request.protocol || 'http';
    const host = request.headers.host || 'localhost:4000';
    const url = `${protocol}://${host}${request.url}`;

    const headers = new Headers();
    for (const [k, v] of Object.entries(request.headers)) {
      if (typeof v === 'string') headers.set(k, v);
      else if (Array.isArray(v)) headers.set(k, v.join(', '));
    }

    const method = request.method.toUpperCase();
    const isBodyMethod = method !== 'GET' && method !== 'HEAD';
    const bodyString =
      isBodyMethod && request.body !== undefined
        ? typeof request.body === 'string'
          ? request.body
          : JSON.stringify(request.body)
        : undefined;

    if (isBodyMethod && !headers.has('content-type')) {
      headers.set('content-type', 'application/json');
    }

    const abortController = new AbortController();
    request.raw.on('close', () => {
      abortController.abort();
    });

    const yogaResponse = await yoga.fetch(url, {
      method,
      headers,
      body: bodyString,
      signal: abortController.signal,
    });

    const contentType = yogaResponse.headers.get('content-type') || '';
    const isEventStream =
      contentType.includes('text/event-stream') ||
      isSubscriptionOperation(request.body, (request.query ?? {}) as Record<string, unknown>);

    const operationName = extractOperationName(
      request.body,
      (request.query ?? {}) as Record<string, unknown>,
    );

    if (isEventStream && yogaResponse.body) {
      reply.raw.writeHead(yogaResponse.status, {
        'Content-Type': contentType || 'text/event-stream',
        'Cache-Control': 'no-cache, no-transform',
        Connection: 'keep-alive',
        'Access-Control-Allow-Origin': '*',
      });

      await recordAndBroadcast(store, slug, {
        projectId: project.id,
        protocol: 'GRAPHQL',
        method,
        path: `/g/${slug}/graphql`,
        operationName: operationName ?? 'Subscription',
        headers: request.headers as Record<string, unknown>,
        queryParams: (request.query ?? {}) as Record<string, unknown>,
        requestBody: request.body ?? null,
        responseStatus: yogaResponse.status,
        responseBody: { stream: 'SSE subscription started' },
        durationMs: Date.now() - startMs,
      });

      const reader = yogaResponse.body.getReader();
      try {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          reply.raw.write(value);
        }
      } catch {
        // Client closed SSE stream
      } finally {
        reply.raw.end();
      }
      return reply;
    }

    const text = await yogaResponse.text();
    let parsedResponse: unknown = text;
    try {
      parsedResponse = JSON.parse(text);
    } catch {
      // Keep raw text if non-JSON
    }

    yogaResponse.headers.forEach((value, key) => {
      if (key.toLowerCase() !== 'content-length') {
        reply.header(key, value);
      }
    });

    await recordAndBroadcast(store, slug, {
      projectId: project.id,
      protocol: 'GRAPHQL',
      method,
      path: `/g/${slug}/graphql`,
      operationName,
      headers: request.headers as Record<string, unknown>,
      queryParams: (request.query ?? {}) as Record<string, unknown>,
      requestBody: request.body ?? null,
      responseStatus: yogaResponse.status,
      responseBody: parsedResponse,
      durationMs: Date.now() - startMs,
    });

    return reply.status(yogaResponse.status).send(parsedResponse);
  };

  app.all('/g/:slug/graphql', handler);
}
