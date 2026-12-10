import type { UpsertEndpointInput } from './types.js';

export const STARTER_GRAPHQL_SDL = `type Task {
  id: ID!
  title: String!
  completed: Boolean!
  priority: String!
  assignee: String
  tags: [String!]
  createdAt: String!
}

type UserProfile {
  city: String
  team: String
}

type User {
  id: ID!
  name: String!
  email: String!
  role: String!
  active: Boolean!
  profile: UserProfile
}

type Product {
  id: ID!
  sku: String!
  name: String!
  price: Float!
  category: String!
  inStock: Boolean!
}

type OrderItem {
  sku: String!
  title: String!
  qty: Int!
  price: Float!
}

type OrderCustomer {
  name: String!
  email: String!
}

type Order {
  id: ID!
  status: String!
  totalAmount: Float!
  customer: OrderCustomer!
  items: [OrderItem!]!
}

type EventPayload {
  id: ID!
  title: String!
  topic: String
  timestamp: String!
}

input CreateTaskInput {
  title: String!
  completed: Boolean
  priority: String
  assignee: String
}

input UpdateTaskInput {
  title: String
  completed: Boolean
  priority: String
  assignee: String
}

type Query {
  ping: String!
  tasks: [Task!]!
  task(id: ID!): Task
  users: [User!]!
  products: [Product!]!
  orders: [Order!]!
}

type Mutation {
  createTask(input: CreateTaskInput!): Task!
  updateTask(id: ID!, input: UpdateTaskInput!): Task
  deleteTask(id: ID!): Boolean!
}

type Subscription {
  itemCreated: EventPayload!
  taskUpdated: Task!
}
`;

export const DEMO_PROJECT_SLUG = 'demo';
export const DEMO_PROJECT_NAME = 'Demo Full-Stack Sandbox';

export const DEMO_ENDPOINTS: UpsertEndpointInput[] = [
  // Tasks CRUD
  {
    method: 'GET',
    pathPattern: '/tasks',
    collectionName: 'tasks',
    isStateful: true,
    requestSchema: null,
    responseStatus: 200,
    responseBody: [],
    delayMs: 0,
    errorRate: 0,
  },
  {
    method: 'GET',
    pathPattern: '/tasks/:id',
    collectionName: 'tasks',
    isStateful: true,
    requestSchema: null,
    responseStatus: 200,
    responseBody: {},
    delayMs: 0,
    errorRate: 0,
  },
  {
    method: 'POST',
    pathPattern: '/tasks',
    collectionName: 'tasks',
    isStateful: true,
    requestSchema: {
      required: ['title'],
      types: {
        title: 'string',
        completed: 'boolean',
        priority: 'string',
        assignee: 'string',
      },
    },
    responseStatus: 201,
    responseBody: { message: 'Task created' },
    delayMs: 0,
    errorRate: 0,
  },
  {
    method: 'PUT',
    pathPattern: '/tasks/:id',
    collectionName: 'tasks',
    isStateful: true,
    requestSchema: {
      required: ['title'],
      types: {
        title: 'string',
        completed: 'boolean',
        priority: 'string',
      },
    },
    responseStatus: 200,
    responseBody: { message: 'Task updated' },
    delayMs: 0,
    errorRate: 0,
  },
  {
    method: 'PATCH',
    pathPattern: '/tasks/:id',
    collectionName: 'tasks',
    isStateful: true,
    requestSchema: {
      required: [],
      types: {
        title: 'string',
        completed: 'boolean',
        priority: 'string',
      },
    },
    responseStatus: 200,
    responseBody: { message: 'Task patched' },
    delayMs: 0,
    errorRate: 0,
  },
  {
    method: 'DELETE',
    pathPattern: '/tasks/:id',
    collectionName: 'tasks',
    isStateful: true,
    requestSchema: null,
    responseStatus: 200,
    responseBody: { deleted: true },
    delayMs: 0,
    errorRate: 0,
  },

  // Users CRUD
  {
    method: 'GET',
    pathPattern: '/users',
    collectionName: 'users',
    isStateful: true,
    requestSchema: null,
    responseStatus: 200,
    responseBody: [],
    delayMs: 0,
    errorRate: 0,
  },
  {
    method: 'GET',
    pathPattern: '/users/:id',
    collectionName: 'users',
    isStateful: true,
    requestSchema: null,
    responseStatus: 200,
    responseBody: {},
    delayMs: 0,
    errorRate: 0,
  },
  {
    method: 'POST',
    pathPattern: '/users',
    collectionName: 'users',
    isStateful: true,
    requestSchema: {
      required: ['name', 'email'],
      types: {
        name: 'string',
        email: 'string',
        role: 'string',
        active: 'boolean',
        profile: 'object',
      },
    },
    responseStatus: 201,
    responseBody: { message: 'User created' },
    delayMs: 0,
    errorRate: 0,
  },
  {
    method: 'PATCH',
    pathPattern: '/users/:id',
    collectionName: 'users',
    isStateful: true,
    requestSchema: {
      required: [],
      types: {
        name: 'string',
        role: 'string',
        active: 'boolean',
        profile: 'object',
      },
    },
    responseStatus: 200,
    responseBody: { message: 'User updated' },
    delayMs: 0,
    errorRate: 0,
  },

  // Products CRUD
  {
    method: 'GET',
    pathPattern: '/products',
    collectionName: 'products',
    isStateful: true,
    requestSchema: null,
    responseStatus: 200,
    responseBody: [],
    delayMs: 0,
    errorRate: 0,
  },
  {
    method: 'GET',
    pathPattern: '/products/:id',
    collectionName: 'products',
    isStateful: true,
    requestSchema: null,
    responseStatus: 200,
    responseBody: {},
    delayMs: 0,
    errorRate: 0,
  },
  {
    method: 'POST',
    pathPattern: '/products',
    collectionName: 'products',
    isStateful: true,
    requestSchema: {
      required: ['name', 'price'],
      types: {
        name: 'string',
        sku: 'string',
        price: 'number',
        category: 'string',
        inStock: 'boolean',
      },
    },
    responseStatus: 201,
    responseBody: { message: 'Product added' },
    delayMs: 0,
    errorRate: 0,
  },

  // Orders CRUD + Complex Checkout Template
  {
    method: 'GET',
    pathPattern: '/orders',
    collectionName: 'orders',
    isStateful: true,
    requestSchema: null,
    responseStatus: 200,
    responseBody: [],
    delayMs: 0,
    errorRate: 0,
  },
  {
    method: 'POST',
    pathPattern: '/orders',
    collectionName: 'orders',
    isStateful: true,
    requestSchema: {
      required: ['customer', 'items', 'totalAmount'],
      types: {
        customer: 'object',
        items: 'array',
        totalAmount: 'number',
        status: 'string',
      },
    },
    responseStatus: 201,
    responseBody: { message: 'Order created' },
    delayMs: 0,
    errorRate: 0,
  },
  {
    method: 'POST',
    pathPattern: '/orders/:orderId/checkout',
    collectionName: null,
    isStateful: false,
    requestSchema: {
      required: ['customer', 'items', 'totalAmount'],
      types: {
        customer: 'object',
        items: 'array',
        totalAmount: 'number',
        expressDelivery: 'boolean',
      },
    },
    responseStatus: 201,
    responseBody: {
      transactionId: '{{$uuid}}',
      orderId: '{{$params.orderId}}',
      status: 'CONFIRMED',
      processedAt: '{{$timestamp}}',
      customer: {
        name: '{{$body.customer.name}}',
        email: '{{$body.customer.email}}',
      },
      expressDelivery: '{{$body.expressDelivery}}',
      totalAmount: '{{$body.totalAmount}}',
      items: '{{$body.items}}',
    },
    delayMs: 0,
    errorRate: 0,
  },

  // Auth Login Mock & Webhook Echo & Latency/Chaos Check
  {
    method: 'POST',
    pathPattern: '/auth/login',
    collectionName: null,
    isStateful: false,
    requestSchema: {
      required: ['email', 'password'],
      types: {
        email: 'string',
        password: 'string',
      },
    },
    responseStatus: 200,
    responseBody: {
      token: 'mock-jwt-{{$uuid}}',
      tokenType: 'Bearer',
      issuedAt: '{{$timestamp}}',
      user: {
        email: '{{$body.email}}',
        role: 'admin',
      },
    },
    delayMs: 0,
    errorRate: 0,
  },
  {
    method: 'POST',
    pathPattern: '/webhooks/echo',
    collectionName: null,
    isStateful: false,
    requestSchema: {
      required: ['event'],
      types: {
        event: 'string',
        payload: 'object',
      },
    },
    responseStatus: 202,
    responseBody: {
      received: true,
      traceId: '{{$uuid}}',
      receivedAt: '{{$timestamp}}',
      event: '{{$body.event}}',
      payload: '{{$body.payload}}',
    },
    delayMs: 0,
    errorRate: 0,
  },
  {
    method: 'GET',
    pathPattern: '/slow-check',
    collectionName: null,
    isStateful: false,
    requestSchema: null,
    responseStatus: 200,
    responseBody: {
      ok: true,
      note: 'Simulated 800ms network delay',
      checkedAt: '{{$timestamp}}',
    },
    delayMs: 800,
    errorRate: 0,
  },
];

export const DEMO_INITIAL_TASKS = [
  {
    id: 'task-101',
    title: 'Wire up frontend checkout flow',
    completed: false,
    priority: 'high',
    assignee: 'Aarav',
    tags: ['frontend', 'payments'],
  },
  {
    id: 'task-102',
    title: 'Verify POST /tasks validation rules',
    completed: true,
    priority: 'medium',
    assignee: 'Priya',
    tags: ['qa', 'api'],
  },
  {
    id: 'task-103',
    title: 'Test GraphQL subscriptions in live inspector',
    completed: false,
    priority: 'low',
    assignee: 'Kabir',
    tags: ['graphql', 'realtime'],
  },
  {
    id: 'task-104',
    title: 'Add loading skeleton for slow /products endpoint',
    completed: false,
    priority: 'high',
    assignee: 'Meera',
    tags: ['ui', 'ux'],
  },
  {
    id: 'task-105',
    title: 'Implement Bearer token storage after /auth/login',
    completed: true,
    priority: 'medium',
    assignee: 'Rohan',
    tags: ['auth'],
  },
];

export const DEMO_INITIAL_RECORDS: Array<{
  collectionName: string;
  data: Record<string, unknown>;
}> = [
  ...DEMO_INITIAL_TASKS.map((t) => ({ collectionName: 'tasks', data: t })),
  {
    collectionName: 'users',
    data: {
      id: 'usr-201',
      name: 'Aarav Sharma',
      email: 'aarav@mockforge.dev',
      role: 'admin',
      active: true,
      profile: { city: 'Bengaluru', team: 'Platform' },
    },
  },
  {
    collectionName: 'users',
    data: {
      id: 'usr-202',
      name: 'Priya Nair',
      email: 'priya@mockforge.dev',
      role: 'developer',
      active: true,
      profile: { city: 'Pune', team: 'Frontend' },
    },
  },
  {
    collectionName: 'users',
    data: {
      id: 'usr-203',
      name: 'Kabir Verma',
      email: 'kabir@mockforge.dev',
      role: 'qa',
      active: false,
      profile: { city: 'Delhi', team: 'Quality' },
    },
  },
  {
    collectionName: 'products',
    data: {
      id: 'prod-301',
      sku: 'KB-MECH-01',
      name: 'Keychron Mechanical Keyboard',
      price: 4999,
      category: 'Peripherals',
      inStock: true,
      specs: { switches: 'Brown', wireless: true },
    },
  },
  {
    collectionName: 'products',
    data: {
      id: 'prod-302',
      sku: 'MN-4K-27',
      name: '27" 4K IPS Developer Monitor',
      price: 28999,
      category: 'Displays',
      inStock: true,
      specs: { resolution: '3840x2160', refreshHz: 60 },
    },
  },
  {
    collectionName: 'products',
    data: {
      id: 'prod-303',
      sku: 'ST-DESK-09',
      name: 'Ergonomic Standing Desk Mat',
      price: 1899,
      category: 'Accessories',
      inStock: false,
      specs: { size: '900x400mm', material: 'Vegan Leather' },
    },
  },
  {
    collectionName: 'orders',
    data: {
      id: 'ord-401',
      status: 'CONFIRMED',
      totalAmount: 4999,
      customer: { name: 'Aarav Sharma', email: 'aarav@mockforge.dev' },
      shippingAddress: { city: 'Bengaluru', pincode: '560001' },
      items: [{ sku: 'KB-MECH-01', title: 'Keychron Mechanical Keyboard', qty: 1, price: 4999 }],
    },
  },
  {
    collectionName: 'orders',
    data: {
      id: 'ord-402',
      status: 'SHIPPED',
      totalAmount: 30898,
      customer: { name: 'Priya Nair', email: 'priya@mockforge.dev' },
      shippingAddress: { city: 'Pune', pincode: '411001' },
      items: [
        { sku: 'MN-4K-27', title: '27" 4K IPS Developer Monitor', qty: 1, price: 28999 },
        { sku: 'ST-DESK-09', title: 'Ergonomic Standing Desk Mat', qty: 1, price: 1899 },
      ],
    },
  },
];
