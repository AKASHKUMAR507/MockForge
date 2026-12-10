'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, Check, Copy, Moon, Sun } from 'lucide-react';
import { MethodBadge } from '@/components/MethodBadge';

function CodeSnippet({
  title,
  lang,
  code,
}: {
  title: string;
  lang: string;
  code: string;
}) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1400);
    } catch {
      // ignore
    }
  };

  return (
    <div className="overflow-hidden rounded-lg border border-[var(--border-subtle)] bg-[var(--code-bg)]">
      <div className="flex items-center justify-between border-b border-[var(--border-subtle)] bg-[var(--bg-panel)] px-3.5 py-2">
        <div className="flex items-center gap-2">
          <span className="text-xs font-medium text-[var(--text-primary)]">{title}</span>
          <span className="font-mono text-[10px] uppercase text-[var(--text-muted)]">{lang}</span>
        </div>
        <button
          type="button"
          onClick={handleCopy}
          className="inline-flex items-center gap-1 rounded-md border border-[var(--border-strong)] bg-[var(--bg-elevated)] px-2.5 py-1 text-[11px] font-medium text-[var(--text-primary)] transition hover:bg-[var(--bg-hover)]"
        >
          {copied ? (
            <>
              <Check className="h-3 w-3 text-emerald-500" /> Copied
            </>
          ) : (
            <>
              <Copy className="h-3 w-3" /> Copy
            </>
          )}
        </button>
      </div>
      <pre className="overflow-x-auto p-3.5 font-mono text-xs leading-relaxed text-[var(--code-fg)]">
        {code}
      </pre>
    </div>
  );
}

function InlineCopy({ value }: { value: string }) {
  const [copied, setCopied] = useState(false);

  return (
    <button
      type="button"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(value);
          setCopied(true);
          setTimeout(() => setCopied(false), 1200);
        } catch {
          // ignore
        }
      }}
      className="inline-flex items-center gap-1.5 rounded-md border border-[var(--border-strong)] bg-[var(--bg-elevated)] px-2.5 py-1 font-mono text-xs text-[var(--text-primary)] transition hover:bg-[var(--bg-hover)]"
    >
      <span>{value}</span>
      {copied ? (
        <Check className="h-3 w-3 text-emerald-500" />
      ) : (
        <Copy className="h-3 w-3 text-[var(--text-muted)]" />
      )}
    </button>
  );
}

const CHECKOUT_RESPONSE_JSON = `{
  "transactionId": "{{$uuid}}",
  "orderId": "{{$params.orderId}}",
  "status": "CONFIRMED",
  "processedAt": "{{$timestamp}}",
  "customer": {
    "name": "{{$body.customer.name}}",
    "email": "{{$body.customer.email}}",
    "tier": "GOLD"
  },
  "shipping": {
    "express": "{{$body.expressDelivery}}",
    "city": "{{$body.shippingAddress.city}}"
  },
  "totalAmount": "{{$body.totalAmount}}",
  "items": "{{$body.items}}"
}`;

const CHECKOUT_REQUEST_JSON = `{
  "customer": {
    "name": "Aarav Sharma",
    "email": "aarav@example.com"
  },
  "shippingAddress": {
    "city": "Bengaluru",
    "pincode": "560001"
  },
  "expressDelivery": true,
  "totalAmount": 2499.5,
  "items": [
    { "sku": "KB-MECH-01", "title": "Mechanical Keyboard", "qty": 1, "price": 1999.5 },
    { "sku": "MS-PAD-02", "title": "Desk Mat XL", "qty": 1, "price": 500 }
  ]
}`;

const AUTH_RESPONSE_JSON = `{
  "token": "mock-jwt-{{$uuid}}",
  "tokenType": "Bearer",
  "issuedAt": "{{$timestamp}}",
  "user": {
    "email": "{{$body.email}}",
    "role": "admin"
  }
}`;

const FRONTEND_FETCH_CODE = `const res = await fetch("http://localhost:4000/m/demo/orders/ORD-9081/checkout", {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({
    customer: { name: "Aarav Sharma", email: "aarav@example.com" },
    shippingAddress: { city: "Bengaluru", pincode: "560001" },
    expressDelivery: true,
    totalAmount: 2499.5,
    items: [{ sku: "KB-MECH-01", title: "Mechanical Keyboard", qty: 1, price: 1999.5 }]
  })
});

const data = await res.json();
console.log(data);`;

const GRAPHQL_SDL_EXAMPLE = `type Course {
  id: ID!
  title: String!
  instructor: String!
  price: Float!
  published: Boolean!
}

type Query {
  courses: [Course!]!
  course(id: ID!): Course
}

type Mutation {
  enrollCourse(courseId: ID!, studentEmail: String!): Boolean!
}`;

const GRAPHQL_QUERY_EXAMPLE = `query {
  courses {
    id
    title
    instructor
    price
    published
  }
}`;

const SECTIONS = [
  { id: 'overview', label: 'Overview' },
  { id: 'modes', label: 'Response Modes' },
  { id: 'variables', label: 'Template Variables' },
  { id: 'checkout', label: 'Complex Checkout API' },
  { id: 'crud', label: 'CRUD & Auth' },
  { id: 'graphql', label: 'GraphQL' },
];

export default function HowToGuidePage() {
  const [theme, setTheme] = useState<'dark' | 'light'>('dark');

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [theme]);

  return (
    <div className="min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      {/* Slim Header */}
      <header className="sticky top-0 z-30 border-b border-[var(--border-subtle)] bg-[var(--bg-panel)]/90 backdrop-blur">
        <div className="mx-auto flex h-12 max-w-5xl items-center justify-between px-4 sm:px-6">
          <div className="flex items-center gap-2.5">
            <span className="flex h-6 w-6 items-center justify-center rounded-md bg-[var(--accent-bg)] font-mono text-[11px] font-bold text-[var(--accent-fg)]">
              M
            </span>
            <span className="text-[13px] font-semibold">MockForge</span>
            <span className="text-[var(--text-muted)]">/</span>
            <span className="text-[13px] text-[var(--text-secondary)]">Guide</span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'))}
              title="Toggle theme"
              className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-primary)] hover:border-[var(--border-strong)] hover:bg-[var(--bg-hover)]"
            >
              {theme === 'dark' ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
            </button>

            <Link
              href="/"
              className="inline-flex items-center gap-1.5 rounded-md bg-[var(--accent-bg)] px-3 py-1 text-xs font-medium text-[var(--accent-fg)] transition hover:opacity-90"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Workbench
            </Link>
          </div>
        </div>
      </header>

      <div className="mx-auto flex max-w-5xl gap-10 px-4 py-10 sm:px-6">
        {/* Clean Sidebar TOC */}
        <aside className="hidden md:block w-48 shrink-0">
          <nav className="sticky top-20 space-y-1">
            <div className="pb-2 text-[11px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
              Documentation
            </div>
            {SECTIONS.map((sec) => (
              <a
                key={sec.id}
                href={`#${sec.id}`}
                className="block rounded-md px-2.5 py-1.5 text-xs text-[var(--text-secondary)] transition hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]"
              >
                {sec.label}
              </a>
            ))}
          </nav>
        </aside>

        {/* Editorial Content */}
        <main className="min-w-0 flex-1 max-w-3xl space-y-12">
          {/* Overview */}
          <section id="overview" className="space-y-4">
            <h1 className="text-2xl font-semibold tracking-tight">
              Building Mock APIs with MockForge
            </h1>
            <p className="text-sm leading-relaxed text-[var(--text-secondary)]">
              MockForge provides instant REST and GraphQL endpoints with in-memory persistence,
              request validation, template interpolation, and real-time traffic inspection. The
              default <code className="text-xs">demo</code> project comes pre-loaded with{' '}
              <code className="text-xs">/tasks</code>, <code className="text-xs">/users</code>,{' '}
              <code className="text-xs">/products</code>, <code className="text-xs">/orders</code>,
              and <code className="text-xs">/auth/login</code>.
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
              <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-panel)] p-3.5">
                <div className="text-[11px] font-medium text-[var(--text-muted)]">REST Base URL</div>
                <div className="mt-1 font-mono text-xs text-[var(--text-primary)]">
                  http://localhost:4000/m/demo
                </div>
              </div>
              <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-panel)] p-3.5">
                <div className="text-[11px] font-medium text-[var(--text-muted)]">
                  GraphQL Endpoint
                </div>
                <div className="mt-1 font-mono text-xs text-[var(--text-primary)]">
                  http://localhost:4000/g/demo/graphql
                </div>
              </div>
            </div>
          </section>

          <hr className="border-[var(--border-subtle)]" />

          {/* Modes */}
          <section id="modes" className="space-y-4">
            <h2 className="text-lg font-semibold tracking-tight">Response Modes</h2>
            <p className="text-sm text-[var(--text-secondary)]">
              Each REST route operates in one of two modes, configured under the{' '}
              <strong>Configuration</strong> tab.
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-panel)] p-4 space-y-2">
                <h3 className="text-xs font-semibold text-[var(--text-primary)]">
                  Stateful Collection
                </h3>
                <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
                  Behaves like a real database table. <code className="font-mono">POST</code>{' '}
                  inserts records with a generated <code className="font-mono">id</code>;{' '}
                  <code className="font-mono">GET</code>, <code className="font-mono">PUT</code>,{' '}
                  <code className="font-mono">PATCH</code>, and{' '}
                  <code className="font-mono">DELETE</code> read or mutate them.
                </p>
              </div>

              <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-panel)] p-4 space-y-2">
                <h3 className="text-xs font-semibold text-[var(--text-primary)]">
                  Static / Template JSON
                </h3>
                <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
                  Returns a custom JSON body and status code. Ideal for checkout responses, login
                  mocks, webhook echoes, and testing error states or latency.
                </p>
              </div>
            </div>
          </section>

          <hr className="border-[var(--border-subtle)]" />

          {/* Template Variables */}
          <section id="variables" className="space-y-4">
            <h2 className="text-lg font-semibold tracking-tight">Template Variables</h2>
            <p className="text-sm text-[var(--text-secondary)]">
              Use placeholders inside any Static / Template JSON response to echo incoming request
              values or generate dynamic data at runtime.
            </p>

            <div className="overflow-x-auto rounded-lg border border-[var(--border-subtle)]">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[var(--border-subtle)] bg-[var(--bg-panel)] text-[var(--text-muted)]">
                  <tr>
                    <th className="px-4 py-2.5 font-medium">Variable</th>
                    <th className="px-4 py-2.5 font-medium">Description</th>
                    <th className="px-4 py-2.5 font-medium">Example Output</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-subtle)] bg-[var(--bg-canvas)]">
                  <tr>
                    <td className="px-4 py-2.5">
                      <InlineCopy value="{{$uuid}}" />
                    </td>
                    <td className="px-4 py-2.5 text-[var(--text-secondary)]">
                      Random v4 UUID per request
                    </td>
                    <td className="px-4 py-2.5 font-mono text-[var(--text-muted)]">
                      &quot;8f92a1c4-...&quot;
                    </td>
                  </tr>
                  <tr>
                    <td className="px-4 py-2.5">
                      <InlineCopy value="{{$timestamp}}" />
                    </td>
                    <td className="px-4 py-2.5 text-[var(--text-secondary)]">
                      Current ISO-8601 timestamp
                    </td>
                    <td className="px-4 py-2.5 font-mono text-[var(--text-muted)]">
                      &quot;2026-12-10T14:00:00Z&quot;
                    </td>
                  </tr>
                  <tr>
                    <td className="px-4 py-2.5">
                      <InlineCopy value="{{$body.customer.name}}" />
                    </td>
                    <td className="px-4 py-2.5 text-[var(--text-secondary)]">
                      Nested value from JSON request body
                    </td>
                    <td className="px-4 py-2.5 font-mono text-[var(--text-muted)]">
                      &quot;Aarav Sharma&quot;
                    </td>
                  </tr>
                  <tr>
                    <td className="px-4 py-2.5">
                      <InlineCopy value="{{$body.items}}" />
                    </td>
                    <td className="px-4 py-2.5 text-[var(--text-secondary)]">
                      Preserves arrays, numbers, and booleans as-is
                    </td>
                    <td className="px-4 py-2.5 font-mono text-[var(--text-muted)]">
                      [{` "sku": "KB-01" `}]
                    </td>
                  </tr>
                  <tr>
                    <td className="px-4 py-2.5">
                      <InlineCopy value="{{$params.orderId}}" />
                    </td>
                    <td className="px-4 py-2.5 text-[var(--text-secondary)]">
                      Path parameter from <code className="font-mono">:orderId</code>
                    </td>
                    <td className="px-4 py-2.5 font-mono text-[var(--text-muted)]">
                      &quot;ORD-9081&quot;
                    </td>
                  </tr>
                  <tr>
                    <td className="px-4 py-2.5">
                      <InlineCopy value="{{$query.page}}" />
                    </td>
                    <td className="px-4 py-2.5 text-[var(--text-secondary)]">
                      Query parameter from <code className="font-mono">?page=2</code>
                    </td>
                    <td className="px-4 py-2.5 font-mono text-[var(--text-muted)]">&quot;2&quot;</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </section>

          <hr className="border-[var(--border-subtle)]" />

          {/* Complex Checkout API */}
          <section id="checkout" className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-lg font-semibold tracking-tight">
                Example 1: Complex Checkout Endpoint
              </h2>
              <div className="flex items-center gap-2 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-panel)] px-2.5 py-1">
                <MethodBadge method="POST" compact />
                <span className="font-mono text-xs">/orders/:orderId/checkout</span>
              </div>
            </div>

            <p className="text-sm text-[var(--text-secondary)]">
              Create a new route with method <code className="font-mono text-xs">POST</code> and
              path <code className="font-mono text-xs">/orders/:orderId/checkout</code>. Under{' '}
              <strong>Validation</strong>, require <code className="font-mono text-xs">customer</code>{' '}
              (object), <code className="font-mono text-xs">items</code> (array), and{' '}
              <code className="font-mono text-xs">totalAmount</code> (number).
            </p>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <CodeSnippet
                title="Response Template"
                lang="json"
                code={CHECKOUT_RESPONSE_JSON}
              />
              <CodeSnippet
                title="Sample Request Body"
                lang="json"
                code={CHECKOUT_REQUEST_JSON}
              />
            </div>

            <CodeSnippet title="Client Fetch Call" lang="ts" code={FRONTEND_FETCH_CODE} />
          </section>

          <hr className="border-[var(--border-subtle)]" />

          {/* Full CRUD + Auth */}
          <section id="crud" className="space-y-4">
            <h2 className="text-lg font-semibold tracking-tight">
              Example 2: Full CRUD Resource &amp; Auth
            </h2>
            <p className="text-sm text-[var(--text-secondary)]">
              Point all five HTTP methods to the same <strong>Collection Name</strong> (e.g.{' '}
              <code className="font-mono text-xs">invoices</code>) in Stateful Collection mode:
            </p>

            <div className="divide-y divide-[var(--border-subtle)] rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-panel)]">
              {[
                { m: 'GET', p: '/invoices', d: 'List all records in collection' },
                { m: 'GET', p: '/invoices/:id', d: 'Fetch single record by id' },
                { m: 'POST', p: '/invoices', d: 'Create record with generated UUID' },
                { m: 'PATCH', p: '/invoices/:id', d: 'Partially update record fields' },
                { m: 'DELETE', p: '/invoices/:id', d: 'Delete record from collection' },
              ].map((row) => (
                <div
                  key={`${row.m}-${row.p}`}
                  className="flex items-center justify-between px-4 py-2.5 text-xs"
                >
                  <div className="flex items-center gap-3">
                    <MethodBadge method={row.m} />
                    <span className="font-mono text-[var(--text-primary)]">{row.p}</span>
                  </div>
                  <span className="text-[var(--text-muted)]">{row.d}</span>
                </div>
              ))}
            </div>

            <CodeSnippet
              title="Auth Login Response (POST /auth/login)"
              lang="json"
              code={AUTH_RESPONSE_JSON}
            />
          </section>

          <hr className="border-[var(--border-subtle)]" />

          {/* GraphQL */}
          <section id="graphql" className="space-y-4 pb-12">
            <h2 className="text-lg font-semibold tracking-tight">Example 3: GraphQL Sandbox</h2>
            <p className="text-sm text-[var(--text-secondary)]">
              Open <strong>GraphQL → Schema &amp; Playground</strong> in the sidebar, paste any SDL
              definition, and click <strong>Save</strong>. MockForge automatically generates mock
              data for every custom type, query, and mutation.
            </p>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <CodeSnippet title="Schema (SDL)" lang="graphql" code={GRAPHQL_SDL_EXAMPLE} />
              <CodeSnippet title="Query" lang="graphql" code={GRAPHQL_QUERY_EXAMPLE} />
            </div>
          </section>
        </main>
      </div>
    </div>
  );
}
