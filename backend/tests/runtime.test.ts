import assert from 'node:assert/strict';
import { afterEach, describe, it } from 'node:test';
import { buildApp } from '../src/app.js';

describe('MockForge Backend Core & Runtime', () => {
  const cleanups: Array<() => Promise<void>> = [];

  afterEach(async () => {
    while (cleanups.length > 0) {
      const fn = cleanups.pop()!;
      await fn();
    }
  });

  it('pre-seeds demo project and supports full stateful REST CRUD + validation', async () => {
    const { app } = await buildApp();
    cleanups.push(() => app.close());

    // Verify demo project exists
    const detailsRes = await app.inject({ method: 'GET', url: '/api/projects/demo' });
    assert.equal(detailsRes.statusCode, 200);
    const details = detailsRes.json();
    assert.equal(details.project.slug, 'demo');
    assert.ok(details.endpoints.length >= 6);

    // Initial seeded tasks + users + products + orders
    const listRes = await app.inject({ method: 'GET', url: '/m/demo/tasks' });
    assert.equal(listRes.statusCode, 200);
    const initialTasks = listRes.json();
    assert.equal(Array.isArray(initialTasks), true);
    assert.equal(initialTasks.length, 5);

    const usersRes = await app.inject({ method: 'GET', url: '/m/demo/users' });
    assert.equal(usersRes.statusCode, 200);
    assert.equal(usersRes.json().length, 3);

    const productsRes = await app.inject({ method: 'GET', url: '/m/demo/products' });
    assert.equal(productsRes.statusCode, 200);
    assert.equal(productsRes.json().length, 3);

    const checkoutRes = await app.inject({
      method: 'POST',
      url: '/m/demo/orders/ORD-555/checkout',
      payload: {
        customer: { name: 'Aarav', email: 'aarav@example.com' },
        expressDelivery: true,
        totalAmount: 1999,
        items: [{ sku: 'KB-01', title: 'Keyboard', qty: 1, price: 1999 }],
      },
    });
    assert.equal(checkoutRes.statusCode, 201);
    const checkoutBody = checkoutRes.json();
    assert.equal(checkoutBody.orderId, 'ORD-555');
    assert.equal(checkoutBody.customer.name, 'Aarav');
    assert.equal(checkoutBody.items.length, 1);

    const loginRes = await app.inject({
      method: 'POST',
      url: '/m/demo/auth/login',
      payload: { email: 'aarav@mockforge.dev', password: 'secret' },
    });
    assert.equal(loginRes.statusCode, 200);
    assert.equal(loginRes.json().user.email, 'aarav@mockforge.dev');

    // Validation failure: missing required title
    const badPost = await app.inject({
      method: 'POST',
      url: '/m/demo/tasks',
      payload: { completed: false },
    });
    assert.equal(badPost.statusCode, 400);
    const badBody = badPost.json();
    assert.equal(badBody.error, 'Validation failed');
    assert.equal(badBody.details[0].field, 'title');

    // Validation failure: wrong field type
    const badTypePost = await app.inject({
      method: 'POST',
      url: '/m/demo/tasks',
      payload: { title: 'Valid title', completed: 'not-a-boolean' },
    });
    assert.equal(badTypePost.statusCode, 400);

    // Create valid task
    const createRes = await app.inject({
      method: 'POST',
      url: '/m/demo/tasks',
      payload: { title: 'Ship MockForge', completed: false, priority: 'high' },
    });
    assert.equal(createRes.statusCode, 201);
    const created = createRes.json();
    assert.ok(created.id);
    assert.equal(created.title, 'Ship MockForge');

    // Fetch single task by :id
    const getOneRes = await app.inject({ method: 'GET', url: `/m/demo/tasks/${created.id}` });
    assert.equal(getOneRes.statusCode, 200);
    assert.equal(getOneRes.json().id, created.id);

    // PATCH task
    const patchRes = await app.inject({
      method: 'PATCH',
      url: `/m/demo/tasks/${created.id}`,
      payload: { completed: true },
    });
    assert.equal(patchRes.statusCode, 200);
    assert.equal(patchRes.json().completed, true);
    assert.equal(patchRes.json().title, 'Ship MockForge');

    // PUT task
    const putRes = await app.inject({
      method: 'PUT',
      url: `/m/demo/tasks/${created.id}`,
      payload: { title: 'Updated Task', completed: true, priority: 'low' },
    });
    assert.equal(putRes.statusCode, 200);
    assert.equal(putRes.json().title, 'Updated Task');

    // DELETE task
    const delRes = await app.inject({ method: 'DELETE', url: `/m/demo/tasks/${created.id}` });
    assert.equal(delRes.statusCode, 200);
    assert.deepEqual(delRes.json(), { deleted: true, id: created.id });

    // Confirm deleted
    const missingRes = await app.inject({ method: 'GET', url: `/m/demo/tasks/${created.id}` });
    assert.equal(missingRes.statusCode, 404);

    // Reset sandbox data clears all stateful records
    const resetRes = await app.inject({ method: 'POST', url: '/api/projects/demo/reset' });
    assert.equal(resetRes.statusCode, 200);
    assert.equal(resetRes.json().reset, true);

    const afterResetList = await app.inject({ method: 'GET', url: '/m/demo/tasks' });
    assert.equal(afterResetList.statusCode, 200);
    assert.deepEqual(afterResetList.json(), []);
  });

  it('supports template interpolation, error simulation, and request log replay', async () => {
    const { app } = await buildApp();
    cleanups.push(() => app.close());

    // Create custom project
    const projRes = await app.inject({
      method: 'POST',
      url: '/api/projects',
      payload: { name: 'Checkout Sandbox' },
    });
    assert.equal(projRes.statusCode, 201);
    const { slug } = projRes.json();

    // Upsert static template endpoint with :orderId param
    const epRes = await app.inject({
      method: 'POST',
      url: `/api/projects/${slug}/endpoints`,
      payload: {
        method: 'POST',
        pathPattern: '/orders/:orderId/confirm',
        isStateful: false,
        requestSchema: { required: ['customer'], types: { customer: 'string' } },
        responseStatus: 201,
        responseBody: {
          confirmationId: '{{$uuid}}',
          timestamp: '{{$timestamp}}',
          orderId: '{{$params.orderId}}',
          customer: '{{$body.customer}}',
        },
        delayMs: 0,
        errorRate: 0,
      },
    });
    assert.equal(epRes.statusCode, 200);

    const hitRes = await app.inject({
      method: 'POST',
      url: `/m/${slug}/orders/ord-77/confirm`,
      payload: { customer: 'Alice' },
    });
    assert.equal(hitRes.statusCode, 201);
    const hitBody = hitRes.json();
    assert.equal(hitBody.orderId, 'ord-77');
    assert.equal(hitBody.customer, 'Alice');
    assert.ok(typeof hitBody.confirmationId === 'string' && hitBody.confirmationId.length > 10);

    // Chaos errorRate = 1.0 always returns 500
    await app.inject({
      method: 'POST',
      url: `/api/projects/${slug}/endpoints`,
      payload: {
        method: 'GET',
        pathPattern: '/flaky',
        isStateful: false,
        responseStatus: 200,
        responseBody: { ok: true },
        delayMs: 0,
        errorRate: 1,
      },
    });
    const flakyRes = await app.inject({ method: 'GET', url: `/m/${slug}/flaky` });
    assert.equal(flakyRes.statusCode, 500);

    // Fetch logs and replay the first request
    const logsRes = await app.inject({ method: 'GET', url: `/api/projects/${slug}/logs` });
    assert.equal(logsRes.statusCode, 200);
    const logs = logsRes.json().logs;
    assert.equal(logs.length, 2);

    const confirmLog = logs.find((l: { path: string }) => l.path === '/orders/ord-77/confirm');
    assert.ok(confirmLog);

    const replayRes = await app.inject({
      method: 'POST',
      url: `/api/projects/${slug}/logs/${confirmLog.id}/replay`,
    });
    assert.equal(replayRes.statusCode, 200);
    const replayBody = replayRes.json();
    assert.equal(replayBody.replayed, true);
    assert.equal(replayBody.status, 201);
    assert.equal(replayBody.body.customer, 'Alice');

    const logsAfterReplay = await app.inject({ method: 'GET', url: `/api/projects/${slug}/logs` });
    assert.equal(logsAfterReplay.json().logs.length, 3);
  });

  it('supports GraphQL custom SDL, auto-mocking, stateful mutations, and subscription trigger', async () => {
    const { app } = await buildApp();
    cleanups.push(() => app.close());

    // Query starter ping, tasks, users, products, orders
    const pingRes = await app.inject({
      method: 'POST',
      url: '/g/demo/graphql',
      payload: {
        operationName: 'PingAndCollections',
        query:
          'query PingAndCollections { ping tasks { id title completed } users { id name email } products { id name price } orders { id status totalAmount } }',
      },
    });
    assert.equal(pingRes.statusCode, 200);
    const pingData = pingRes.json();
    assert.equal(pingData.data.ping, 'pong');
    assert.equal(pingData.data.tasks.length, 5);
    assert.equal(pingData.data.users.length, 3);
    assert.equal(pingData.data.products.length, 3);
    assert.equal(pingData.data.orders.length, 2);

    // Stateful GraphQL mutation
    const mutRes = await app.inject({
      method: 'POST',
      url: '/g/demo/graphql',
      payload: {
        query: 'mutation { createTask(input: { title: "GraphQL Task", priority: "high" }) { id title } }',
      },
    });
    assert.equal(mutRes.statusCode, 200);
    assert.equal(mutRes.json().data.createTask.title, 'GraphQL Task');

    // Update SDL with custom mocked type
    const updateSdlRes = await app.inject({
      method: 'PUT',
      url: '/api/projects/demo/graphql',
      payload: {
        sdlText: `
          type Product { id: ID! name: String! price: Float! }
          type Query { product(id: ID!): Product! }
        `,
      },
    });
    assert.equal(updateSdlRes.statusCode, 200);

    const customQueryRes = await app.inject({
      method: 'POST',
      url: '/g/demo/graphql',
      payload: {
        query: 'query { product(id: "p1") { id name price } }',
      },
    });
    assert.equal(customQueryRes.statusCode, 200);
    const prod = customQueryRes.json().data.product;
    assert.ok(prod.id);
    assert.equal(typeof prod.name, 'string');
    assert.equal(typeof prod.price, 'number');

    // Trigger subscription event endpoint
    const triggerRes = await app.inject({
      method: 'POST',
      url: '/api/projects/demo/graphql/trigger',
      payload: {
        topic: 'ITEM_CREATED',
        payload: { id: '101', title: 'Live Event' },
      },
    });
    assert.equal(triggerRes.statusCode, 200);
    assert.equal(triggerRes.json().emitted, true);

    // GraphQL logs recorded
    const logsRes = await app.inject({
      method: 'GET',
      url: '/api/projects/demo/logs?protocol=GRAPHQL',
    });
    assert.equal(logsRes.statusCode, 200);
    assert.equal(logsRes.json().logs.length, 3);
  });
});
