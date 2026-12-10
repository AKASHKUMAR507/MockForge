import { buildApp } from './app.js';

const PORT = Number(process.env.PORT ?? 4000);
const HOST = process.env.HOST ?? '0.0.0.0';

async function main() {
  const { app, store } = await buildApp();
  await app.listen({ port: PORT, host: HOST });
  console.log(
    `[MockForge API] listening on http://localhost:${PORT} (store: ${store.mode})`,
  );
}

main().catch((err) => {
  console.error('[MockForge API] fatal startup error:', err);
  process.exit(1);
});
