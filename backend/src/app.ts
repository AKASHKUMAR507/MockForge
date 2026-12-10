import cors from '@fastify/cors';
import Fastify, { type FastifyInstance } from 'fastify';
import { registerControlPlaneRoutes } from './routes/controlPlane.js';
import { registerGraphqlRuntime } from './runtime/graphqlRuntime.js';
import { registerRestRuntime } from './runtime/restRuntime.js';
import { MemoryStore } from './store/memoryStore.js';
import { PostgresStore } from './store/pgStore.js';
import type { MockForgeStore } from './store/store.js';
import { ProjectRateLimiter } from './utils/rateLimiter.js';

export interface BuildAppOptions {
  databaseUrl?: string;
  store?: MockForgeStore;
  rateLimitPerMinute?: number;
}

export async function createStore(databaseUrl?: string): Promise<MockForgeStore> {
  if (databaseUrl && databaseUrl.trim().length > 0) {
    const pgStore = new PostgresStore(databaseUrl.trim());
    try {
      await pgStore.init();
      return pgStore;
    } catch (err) {
      console.warn(
        '[MockForge] Failed to initialize PostgresStore, falling back to MemoryStore:',
        err instanceof Error ? err.message : err,
      );
      await pgStore.close().catch(() => {});
    }
  }

  const memStore = new MemoryStore();
  await memStore.init();
  return memStore;
}

export async function buildApp(
  options: BuildAppOptions = {},
): Promise<{ app: FastifyInstance; store: MockForgeStore }> {
  const store = options.store ?? (await createStore(options.databaseUrl ?? process.env.DATABASE_URL));
  const rateLimiter = new ProjectRateLimiter(options.rateLimitPerMinute ?? 120, 60_000);

  const app = Fastify({
    logger: false,
    bodyLimit: 256 * 1024, // 256 KB max payload per PRD
  });

  await app.register(cors, {
    origin: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  });

  app.addHook('onClose', async () => {
    await store.close();
  });

  registerControlPlaneRoutes(app, store);
  registerRestRuntime(app, store, rateLimiter);
  registerGraphqlRuntime(app, store, rateLimiter);

  return { app, store };
}
