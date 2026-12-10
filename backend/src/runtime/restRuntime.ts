import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { eventBus } from '../realtime/eventBus.js';
import type { MockForgeStore } from '../store/store.js';
import type { HttpMethod, MockEndpoint, RequestLog } from '../types.js';
import type { ProjectRateLimiter } from '../utils/rateLimiter.js';
import { matchMockEndpoint } from './matcher.js';
import { interpolateTemplate } from './template.js';
import { validateRequestBody } from './validator.js';

const SUPPORTED_METHODS = new Set<string>(['GET', 'POST', 'PUT', 'PATCH', 'DELETE']);

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function sanitizeHeaders(headers: Record<string, unknown>): Record<string, unknown> {
  const result: Record<string, unknown> = {};
  for (const [key, val] of Object.entries(headers)) {
    if (val !== undefined) {
      result[key] = val;
    }
  }
  return result;
}

function inferCollectionName(endpoint: MockEndpoint): string {
  if (endpoint.collectionName && endpoint.collectionName.trim().length > 0) {
    return endpoint.collectionName.trim();
  }
  const segments = endpoint.pathPattern.split('/').filter(Boolean);
  return segments[0] && !segments[0].startsWith(':') ? segments[0] : 'items';
}

function extractRecordId(params: Record<string, string>): string | null {
  if (params.id) return params.id;
  const values = Object.values(params);
  return values.length > 0 ? values[values.length - 1] : null;
}

export function registerRestRuntime(
  app: FastifyInstance,
  store: MockForgeStore,
  rateLimiter: ProjectRateLimiter,
): void {
  const handler = async (request: FastifyRequest, reply: FastifyReply) => {
    const startMs = Date.now();
    const params = request.params as { slug: string; '*'?: string };
    const slug = params.slug;
    const rawSubPath = params['*'] ?? '';
    const subPath = rawSubPath.startsWith('/') ? rawSubPath : `/${rawSubPath}`;
    const method = request.method.toUpperCase();

    const project = await store.getProjectBySlug(slug);
    if (!project) {
      return reply.status(404).send({
        error: 'Project not found or expired',
        slug,
      });
    }

    const rate = rateLimiter.check(slug);
    if (!rate.allowed) {
      const status = 429;
      const responseBody = {
        error: 'Rate limit exceeded (120 requests/minute)',
        retryAfterSeconds: rate.retryAfterSeconds,
      };
      await recordAndBroadcast(store, slug, {
        projectId: project.id,
        protocol: 'REST',
        method,
        path: subPath,
        operationName: null,
        headers: sanitizeHeaders(request.headers as Record<string, unknown>),
        queryParams: (request.query ?? {}) as Record<string, unknown>,
        requestBody: request.body ?? null,
        responseStatus: status,
        responseBody,
        durationMs: Date.now() - startMs,
      });
      return reply
        .header('Retry-After', String(rate.retryAfterSeconds))
        .status(status)
        .send(responseBody);
    }

    if (project.authRequired && project.apiKey) {
      const providedKey = request.headers['x-api-key'];
      if (providedKey !== project.apiKey) {
        const status = 401;
        const responseBody = { error: 'Unauthorized: invalid or missing x-api-key' };
        await recordAndBroadcast(store, slug, {
          projectId: project.id,
          protocol: 'REST',
          method,
          path: subPath,
          operationName: null,
          headers: sanitizeHeaders(request.headers as Record<string, unknown>),
          queryParams: (request.query ?? {}) as Record<string, unknown>,
          requestBody: request.body ?? null,
          responseStatus: status,
          responseBody,
          durationMs: Date.now() - startMs,
        });
        return reply.status(status).send(responseBody);
      }
    }

    if (!SUPPORTED_METHODS.has(method)) {
      const status = 405;
      const responseBody = { error: `Method ${method} is not supported` };
      await recordAndBroadcast(store, slug, {
        projectId: project.id,
        protocol: 'REST',
        method,
        path: subPath,
        operationName: null,
        headers: sanitizeHeaders(request.headers as Record<string, unknown>),
        queryParams: (request.query ?? {}) as Record<string, unknown>,
        requestBody: request.body ?? null,
        responseStatus: status,
        responseBody,
        durationMs: Date.now() - startMs,
      });
      return reply.status(status).send(responseBody);
    }

    const endpoints = await store.listEndpoints(project.id);
    const matched = matchMockEndpoint(endpoints, method, subPath);

    let responseStatus = 404;
    let responseBody: unknown = {
      error: 'Mock route not found',
      method,
      path: subPath,
    };

    if (matched) {
      const { endpoint, params: pathParams } = matched;

      if (endpoint.delayMs > 0) {
        await sleep(endpoint.delayMs);
      }

      if (endpoint.errorRate > 0 && Math.random() < endpoint.errorRate) {
        responseStatus = 500;
        responseBody = {
          error: 'Simulated Chaos Failure',
          endpoint: `${endpoint.method} ${endpoint.pathPattern}`,
          errorRate: endpoint.errorRate,
        };
      } else if (
        (['POST', 'PUT', 'PATCH'] as HttpMethod[]).includes(endpoint.method) &&
        endpoint.requestSchema
      ) {
        const validation = validateRequestBody(request.body, endpoint.requestSchema);
        if (!validation.valid) {
          responseStatus = 400;
          responseBody = {
            error: 'Validation failed',
            details: validation.details,
          };
        } else {
          const result = await executeMatchedEndpoint(
            store,
            project.id,
            endpoint,
            pathParams,
            request.body,
            request.query as Record<string, unknown>,
          );
          responseStatus = result.status;
          responseBody = result.body;
        }
      } else {
        const result = await executeMatchedEndpoint(
          store,
          project.id,
          endpoint,
          pathParams,
          request.body,
          request.query as Record<string, unknown>,
        );
        responseStatus = result.status;
        responseBody = result.body;
      }
    }

    await recordAndBroadcast(store, slug, {
      projectId: project.id,
      protocol: 'REST',
      method,
      path: subPath,
      operationName: null,
      headers: sanitizeHeaders(request.headers as Record<string, unknown>),
      queryParams: (request.query ?? {}) as Record<string, unknown>,
      requestBody: request.body ?? null,
      responseStatus,
      responseBody,
      durationMs: Date.now() - startMs,
    });

    return reply.status(responseStatus).send(responseBody);
  };

  app.all('/m/:slug', handler);
  app.all('/m/:slug/*', handler);
}

async function executeMatchedEndpoint(
  store: MockForgeStore,
  projectId: string,
  endpoint: MockEndpoint,
  pathParams: Record<string, string>,
  requestBody: unknown,
  queryParams: Record<string, unknown>,
): Promise<{ status: number; body: unknown }> {
  if (!endpoint.isStateful) {
    const interpolated = interpolateTemplate(endpoint.responseBody, {
      body: requestBody,
      params: pathParams,
      query: queryParams,
    });
    return {
      status: endpoint.responseStatus,
      body: interpolated,
    };
  }

  const collectionName = inferCollectionName(endpoint);
  const recordId = extractRecordId(pathParams);
  const bodyObj =
    typeof requestBody === 'object' && requestBody !== null && !Array.isArray(requestBody)
      ? (requestBody as Record<string, unknown>)
      : {};

  switch (endpoint.method) {
    case 'GET': {
      if (recordId) {
        const record = await store.getRecord(projectId, collectionName, recordId);
        if (!record) {
          return {
            status: 404,
            body: { error: `Record '${recordId}' not found in '${collectionName}'` },
          };
        }
        return { status: endpoint.responseStatus || 200, body: record.data };
      }
      const records = await store.listRecords(projectId, collectionName);
      return {
        status: endpoint.responseStatus || 200,
        body: records.map((r) => r.data),
      };
    }

    case 'POST': {
      const created = await store.createRecord(projectId, collectionName, bodyObj);
      return {
        status: endpoint.responseStatus || 201,
        body: created.data,
      };
    }

    case 'PUT':
    case 'PATCH': {
      if (!recordId) {
        return {
          status: 400,
          body: { error: 'Stateful PUT/PATCH route requires a :id path parameter' },
        };
      }
      const updated = await store.updateRecord(
        projectId,
        collectionName,
        recordId,
        bodyObj,
        endpoint.method === 'PUT',
      );
      if (!updated) {
        return {
          status: 404,
          body: { error: `Record '${recordId}' not found in '${collectionName}'` },
        };
      }
      return {
        status: endpoint.responseStatus || 200,
        body: updated.data,
      };
    }

    case 'DELETE': {
      if (!recordId) {
        return {
          status: 400,
          body: { error: 'Stateful DELETE route requires a :id path parameter' },
        };
      }
      const deleted = await store.deleteRecord(projectId, collectionName, recordId);
      if (!deleted) {
        return {
          status: 404,
          body: { error: `Record '${recordId}' not found in '${collectionName}'` },
        };
      }
      return {
        status: endpoint.responseStatus || 200,
        body: { deleted: true, id: recordId },
      };
    }
  }
}

export async function recordAndBroadcast(
  store: MockForgeStore,
  slug: string,
  input: Parameters<MockForgeStore['addLog']>[0],
): Promise<RequestLog> {
  const log = await store.addLog(input);
  eventBus.emitLog(slug, log);
  return log;
}
