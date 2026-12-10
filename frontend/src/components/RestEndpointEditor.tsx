'use client';

import React, { useEffect, useMemo, useState } from 'react';
import dynamic from 'next/dynamic';
import {
  Check,
  Copy,
  Database,
  FileJson,
  Play,
  Plus,
  Save,
  Trash2,
} from 'lucide-react';
import { buildCurlCommand, listCollectionRecords } from '@/lib/api';
import type {
  FieldType,
  HttpMethod,
  MockEndpoint,
  RequestSchemaConfig,
  UpsertEndpointPayload,
} from '@/types/mockforge';
import { StatusPill } from './MethodBadge';

const MonacoEditor = dynamic(() => import('@monaco-editor/react'), {
  ssr: false,
  loading: () => (
    <div className="flex h-full items-center justify-center text-xs text-[var(--text-muted)]">
      Loading editor...
    </div>
  ),
});

interface FieldRuleRow {
  id: string;
  name: string;
  type: FieldType;
  required: boolean;
}

interface RestEndpointEditorProps {
  slug: string;
  restBaseUrl: string;
  endpoint: MockEndpoint | null;
  theme: 'dark' | 'light';
  refreshSignal: number;
  onSave: (payload: UpsertEndpointPayload) => Promise<void>;
  onDelete: (endpointId: string) => Promise<void>;
}

const HTTP_METHODS: HttpMethod[] = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'];
const STATUS_OPTIONS = [200, 201, 202, 204, 400, 401, 403, 404, 422, 500];
const FIELD_TYPES: FieldType[] = ['string', 'number', 'boolean', 'object', 'array'];

function schemaToRows(schema: RequestSchemaConfig | null | undefined): FieldRuleRow[] {
  if (!schema) return [];
  const requiredSet = new Set(schema.required ?? []);
  const types = schema.types ?? {};
  const allKeys = Array.from(new Set([...Object.keys(types), ...requiredSet]));
  return allKeys.map((name, idx) => ({
    id: `${name}-${idx}`,
    name,
    type: types[name] ?? 'string',
    required: requiredSet.has(name),
  }));
}

function rowsToSchema(rows: FieldRuleRow[]): RequestSchemaConfig | null {
  const validRows = rows.filter((r) => r.name.trim().length > 0);
  if (validRows.length === 0) return null;
  const required: string[] = [];
  const types: Record<string, FieldType> = {};
  for (const row of validRows) {
    const key = row.name.trim();
    types[key] = row.type;
    if (row.required) required.push(key);
  }
  return { required, types };
}

function generateSampleValue(type: FieldType, name: string): unknown {
  const lower = name.toLowerCase();
  switch (type) {
    case 'string':
      if (lower.includes('email')) return 'user@example.com';
      if (lower.includes('priority')) return 'high';
      if (lower.includes('title')) return 'Ship release notes';
      if (lower.includes('name')) return 'Ada Lovelace';
      return `sample_${name || 'value'}`;
    case 'number':
      return 42;
    case 'boolean':
      return false;
    case 'array':
      return ['item-1'];
    case 'object':
      return { key: 'value' };
  }
}

export function RestEndpointEditor({
  slug,
  restBaseUrl,
  endpoint,
  theme,
  refreshSignal,
  onSave,
  onDelete,
}: RestEndpointEditorProps) {
  const isNew = endpoint === null;

  const [method, setMethod] = useState<HttpMethod>(endpoint?.method ?? 'GET');
  const [pathPattern, setPathPattern] = useState(endpoint?.pathPattern ?? '/items');
  const [isStateful, setIsStateful] = useState(endpoint?.isStateful ?? true);
  const [collectionName, setCollectionName] = useState(endpoint?.collectionName ?? 'items');
  const [responseStatus, setResponseStatus] = useState(endpoint?.responseStatus ?? 200);
  const [responseText, setResponseText] = useState(
    JSON.stringify(endpoint?.responseBody ?? { ok: true, id: '{{$uuid}}' }, null, 2),
  );
  const [delayMs, setDelayMs] = useState(endpoint?.delayMs ?? 0);
  const [errorRatePercent, setErrorRatePercent] = useState(
    Math.round((endpoint?.errorRate ?? 0) * 100),
  );
  const [fieldRows, setFieldRows] = useState<FieldRuleRow[]>(
    schemaToRows(endpoint?.requestSchema),
  );

  const [activeTab, setActiveTab] = useState<'test' | 'behavior' | 'validation'>(
    isNew ? 'behavior' : 'test',
  );
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState(false);

  const [testPath, setTestPath] = useState('/tasks');
  const [testBodyText, setTestBodyText] = useState('{}');
  const [sendingTest, setSendingTest] = useState(false);
  const [testResult, setTestResult] = useState<{
    status: number;
    durationMs: number;
    body: string;
  } | null>(null);

  const [copiedKey, setCopiedKey] = useState<'url' | 'curl' | null>(null);
  const [collectionRecords, setCollectionRecords] = useState<
    Array<{ id: string; data: Record<string, unknown> }>
  >([]);

  const samplePayload = useMemo(() => {
    const obj: Record<string, unknown> = {};
    for (const row of fieldRows) {
      if (!row.name.trim()) continue;
      obj[row.name.trim()] = generateSampleValue(row.type, row.name.trim());
    }
    return obj;
  }, [fieldRows]);

  useEffect(() => {
    const nextMethod = endpoint?.method ?? 'GET';
    const nextPath = endpoint?.pathPattern ?? '/items';
    const nextRows = schemaToRows(endpoint?.requestSchema);

    setMethod(nextMethod);
    setPathPattern(nextPath);
    setIsStateful(endpoint?.isStateful ?? true);
    setCollectionName(endpoint?.collectionName ?? 'items');
    setResponseStatus(endpoint?.responseStatus ?? 200);
    setResponseText(
      JSON.stringify(endpoint?.responseBody ?? { ok: true, id: '{{$uuid}}' }, null, 2),
    );
    setDelayMs(endpoint?.delayMs ?? 0);
    setErrorRatePercent(Math.round((endpoint?.errorRate ?? 0) * 100));
    setFieldRows(nextRows);
    setErrorMsg(null);
    setTestResult(null);
    setActiveTab(endpoint === null ? 'behavior' : 'test');

    const sampleId = nextPath.includes('users')
      ? 'usr-201'
      : nextPath.includes('products')
        ? 'prod-301'
        : nextPath.includes('orders')
          ? 'ord-401'
          : 'task-101';
    setTestPath(nextPath.replace(/:([A-Za-z0-9_]+)/g, sampleId));

    const nextSample: Record<string, unknown> = {};
    for (const row of nextRows) {
      if (row.name.trim()) {
        nextSample[row.name.trim()] = generateSampleValue(row.type, row.name.trim());
      }
    }
    setTestBodyText(
      Object.keys(nextSample).length > 0
        ? JSON.stringify(nextSample, null, 2)
        : '{\n  "title": "Sample item"\n}',
    );
  }, [endpoint]);

  useEffect(() => {
    if (!isStateful || !collectionName.trim()) {
      setCollectionRecords([]);
      return;
    }
    let cancelled = false;
    listCollectionRecords(slug, collectionName.trim())
      .then((records) => {
        if (!cancelled) setCollectionRecords(records);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [slug, isStateful, collectionName, savedNotice, refreshSignal]);

  const supportsBody = ['POST', 'PUT', 'PATCH'].includes(method);
  const fullUrl = `${restBaseUrl}${testPath.startsWith('/') ? testPath : `/${testPath}`}`;

  const curlCommand = useMemo(() => {
    let parsedBody: unknown = undefined;
    if (supportsBody) {
      try {
        parsedBody = JSON.parse(testBodyText);
      } catch {
        parsedBody = samplePayload;
      }
    }
    return buildCurlCommand(restBaseUrl, method, testPath, parsedBody);
  }, [restBaseUrl, method, testPath, testBodyText, supportsBody, samplePayload]);

  const copyText = async (key: 'url' | 'curl', text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 1400);
    } catch {
      // ignore
    }
  };

  const handleSave = async () => {
    setErrorMsg(null);
    let parsedResponseBody: unknown = {};
    try {
      parsedResponseBody = responseText.trim() ? JSON.parse(responseText) : {};
    } catch {
      setErrorMsg('Invalid JSON in response template.');
      setActiveTab('behavior');
      return;
    }

    setSaving(true);
    try {
      await onSave({
        id: endpoint?.id,
        method,
        pathPattern,
        collectionName: isStateful ? collectionName.trim() || 'items' : null,
        isStateful,
        requestSchema: supportsBody ? rowsToSchema(fieldRows) : null,
        responseStatus,
        responseBody: parsedResponseBody,
        delayMs,
        errorRate: Number((errorRatePercent / 100).toFixed(2)),
      });
      setSavedNotice(true);
      setTimeout(() => setSavedNotice(false), 1600);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to save route');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!endpoint) return;
    setDeleting(true);
    try {
      await onDelete(endpoint.id);
    } finally {
      setDeleting(false);
    }
  };

  const handleRunTest = async () => {
    setSendingTest(true);
    const start = performance.now();
    try {
      const res = await fetch(fullUrl, {
        method,
        headers: supportsBody ? { 'Content-Type': 'application/json' } : undefined,
        body: supportsBody ? testBodyText : undefined,
      });
      const elapsed = Math.round(performance.now() - start);
      const text = await res.text();
      let formatted = text;
      try {
        formatted = JSON.stringify(JSON.parse(text), null, 2);
      } catch {
        // keep text
      }
      setTestResult({ status: res.status, durationMs: elapsed, body: formatted });
    } catch (err) {
      setTestResult({
        status: 0,
        durationMs: Math.round(performance.now() - start),
        body: err instanceof Error ? err.message : 'Request failed',
      });
    } finally {
      setSendingTest(false);
    }
  };

  return (
    <div className="flex h-full flex-col overflow-hidden bg-[var(--bg-canvas)]">
      {/* Route Header */}
      <div className="border-b border-[var(--border-subtle)] bg-[var(--bg-panel)] px-6 py-3.5 space-y-2">
        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="HTTP Method"
            value={method}
            onChange={(e) => {
              const next = e.target.value as HttpMethod;
              setMethod(next);
              if (next === 'POST' && responseStatus === 200) setResponseStatus(201);
            }}
            className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-1.5 font-mono text-xs font-semibold text-[var(--text-primary)] outline-none focus:border-[var(--border-strong)]"
          >
            {HTTP_METHODS.map((m) => (
              <option key={m} value={m}>
                {m}
              </option>
            ))}
          </select>

          <div className="flex flex-1 min-w-[200px] items-center rounded-md border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-1.5 focus-within:border-[var(--border-strong)]">
            <span className="mr-1 font-mono text-xs text-[var(--text-muted)]">/m/{slug}</span>
            <input
              type="text"
              value={pathPattern}
              onChange={(e) => setPathPattern(e.target.value)}
              placeholder="/tasks"
              className="w-full bg-transparent font-mono text-xs text-[var(--text-primary)] outline-none"
            />
          </div>

          <button
            type="button"
            disabled={saving}
            onClick={handleSave}
            className="inline-flex items-center gap-1.5 rounded-md bg-[var(--accent-bg)] px-3.5 py-1.5 text-xs font-medium text-[var(--accent-fg)] transition hover:opacity-90 disabled:opacity-50"
          >
            {savedNotice ? <Check className="h-3.5 w-3.5" /> : <Save className="h-3.5 w-3.5" />}
            {saving ? 'Saving...' : savedNotice ? 'Saved' : isNew ? 'Create' : 'Save'}
          </button>

          {!isNew && (
            <button
              type="button"
              disabled={deleting}
              onClick={handleDelete}
              title="Delete route"
              className="inline-flex items-center justify-center rounded-md border border-[var(--border-strong)] bg-[var(--bg-elevated)] p-1.5 text-[var(--text-primary)] transition hover:border-rose-500/50 hover:text-rose-500 disabled:opacity-50"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--text-muted)]">
          <span>
            {isStateful
              ? `Backed by "${collectionName || 'items'}" collection`
              : `Returns custom JSON with status ${responseStatus}`}
          </span>
          {(delayMs > 0 || errorRatePercent > 0) && (
            <span className="font-mono text-[11px] text-amber-500">
              {delayMs}ms latency · {errorRatePercent}% error rate
            </span>
          )}
        </div>

        {errorMsg && (
          <div className="rounded-md border border-rose-500/30 bg-rose-500/10 px-3 py-1.5 text-xs text-rose-500">
            {errorMsg}
          </div>
        )}
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-2 border-b border-[var(--border-subtle)] bg-[var(--bg-panel)] px-6 py-2">
        {(
          [
            { id: 'test', label: 'Test & Data' },
            { id: 'behavior', label: 'Configuration' },
            {
              id: 'validation',
              label: fieldRows.length > 0 ? `Validation (${fieldRows.length})` : 'Validation',
            },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id)}
            className={`rounded-md border px-3 py-1.5 text-xs font-medium transition ${
              activeTab === tab.id
                ? 'border-[var(--accent-bg)] bg-[var(--accent-bg)] text-[var(--accent-fg)]'
                : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Body */}
      <div className="flex-1 overflow-y-auto p-6 space-y-6">
        {activeTab === 'test' && (
          <>
            <section className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-panel)] p-4 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-xs font-semibold text-[var(--text-primary)]">
                  Request Runner
                </h2>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => copyText('url', fullUrl)}
                    className="inline-flex items-center gap-1.5 rounded-md border border-[var(--border-strong)] bg-[var(--bg-elevated)] px-2.5 py-1 text-[11px] font-medium text-[var(--text-primary)] transition hover:bg-[var(--bg-hover)]"
                  >
                    {copiedKey === 'url' ? (
                      <Check className="h-3 w-3 text-emerald-500" />
                    ) : (
                      <Copy className="h-3 w-3" />
                    )}
                    {copiedKey === 'url' ? 'Copied' : 'Copy URL'}
                  </button>
                  <button
                    type="button"
                    onClick={() => copyText('curl', curlCommand)}
                    className="inline-flex items-center gap-1.5 rounded-md border border-[var(--border-strong)] bg-[var(--bg-elevated)] px-2.5 py-1 text-[11px] font-medium text-[var(--text-primary)] transition hover:bg-[var(--bg-hover)]"
                  >
                    {copiedKey === 'curl' ? (
                      <Check className="h-3 w-3 text-emerald-500" />
                    ) : (
                      <Copy className="h-3 w-3" />
                    )}
                    {copiedKey === 'curl' ? 'Copied' : 'cURL'}
                  </button>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-1.5 font-mono text-xs font-semibold">
                  {method}
                </span>
                <div className="flex flex-1 min-w-[200px] items-center rounded-md border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-1.5">
                  <span className="mr-1 font-mono text-xs text-[var(--text-muted)] truncate">
                    {restBaseUrl}
                  </span>
                  <input
                    type="text"
                    value={testPath}
                    onChange={(e) => setTestPath(e.target.value)}
                    className="w-full bg-transparent font-mono text-xs text-[var(--text-primary)] outline-none"
                  />
                </div>
                <button
                  type="button"
                  disabled={sendingTest || isNew}
                  onClick={handleRunTest}
                  className="inline-flex items-center gap-1.5 rounded-md bg-emerald-600 px-3.5 py-1.5 text-xs font-medium text-white transition hover:bg-emerald-500 disabled:opacity-50"
                >
                  <Play className="h-3 w-3" />
                  {sendingTest ? 'Sending...' : 'Send'}
                </button>
              </div>

              {isNew && (
                <p className="text-xs text-amber-500">
                  Save this route first before sending a test request.
                </p>
              )}

              <div className={`grid gap-4 ${supportsBody ? 'grid-cols-1 lg:grid-cols-2' : 'grid-cols-1'}`}>
                {supportsBody && (
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-[11px] text-[var(--text-muted)]">
                      <span>Request Body</span>
                      <button
                        type="button"
                        onClick={() => setTestBodyText(JSON.stringify(samplePayload, null, 2))}
                        className="rounded border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2 py-0.5 text-[11px] font-medium text-[var(--text-primary)] hover:border-[var(--border-strong)]"
                      >
                        Reset sample
                      </button>
                    </div>
                    <textarea
                      rows={7}
                      value={testBodyText}
                      onChange={(e) => setTestBodyText(e.target.value)}
                      className="w-full rounded-md border border-[var(--border-subtle)] bg-[var(--code-bg)] p-3 font-mono text-xs text-[var(--code-fg)] outline-none focus:border-[var(--border-strong)]"
                    />
                  </div>
                )}

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-[11px] text-[var(--text-muted)]">
                    <span>Response</span>
                    {testResult && (
                      <div className="flex items-center gap-2">
                        <StatusPill status={testResult.status} />
                        <span className="font-mono">{testResult.durationMs}ms</span>
                      </div>
                    )}
                  </div>
                  <pre className="min-h-[150px] max-h-[260px] overflow-auto rounded-md border border-[var(--border-subtle)] bg-[var(--code-bg)] p-3 font-mono text-xs text-[var(--code-fg)]">
                    {testResult ? testResult.body : '// Click Send to inspect the response'}
                  </pre>
                </div>
              </div>
            </section>

            {isStateful && (
              <section className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-panel)] p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="text-xs font-semibold text-[var(--text-primary)]">
                      Collection · {collectionName || 'items'}
                    </h3>
                    <p className="text-[11px] text-[var(--text-muted)]">
                      Records persist across requests until sandbox reset.
                    </p>
                  </div>
                  <span className="font-mono text-xs text-[var(--text-muted)]">
                    {collectionRecords.length} {collectionRecords.length === 1 ? 'record' : 'records'}
                  </span>
                </div>

                {collectionRecords.length === 0 ? (
                  <div className="rounded-md border border-dashed border-[var(--border-subtle)] p-6 text-center text-xs text-[var(--text-muted)]">
                    No records in this collection. Send a POST request to create one.
                  </div>
                ) : (
                  <div className="divide-y divide-[var(--border-subtle)] rounded-md border border-[var(--border-subtle)] bg-[var(--code-bg)]">
                    {collectionRecords.map((rec) => (
                      <pre
                        key={rec.id}
                        className="overflow-x-auto p-3 font-mono text-[11px] text-[var(--code-fg)]"
                      >
                        {JSON.stringify(rec.data)}
                      </pre>
                    ))}
                  </div>
                )}
              </section>
            )}
          </>
        )}

        {activeTab === 'behavior' && (
          <div className="space-y-6 max-w-4xl">
            <section className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-panel)] p-5 space-y-4">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                Response Mode
              </h2>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setIsStateful(true)}
                  className={`flex flex-col items-start gap-1 rounded-lg border p-3.5 text-left transition ${
                    isStateful
                      ? 'border-[var(--text-primary)] bg-[var(--bg-elevated)]'
                      : 'border-[var(--border-subtle)] hover:border-[var(--border-strong)]'
                  }`}
                >
                  <div className="flex items-center gap-2 text-xs font-semibold">
                    <Database className="h-3.5 w-3.5" />
                    Stateful Collection
                  </div>
                  <p className="text-xs text-[var(--text-secondary)]">
                    Automatically handles GET, POST, PUT, PATCH, and DELETE against an in-memory
                    collection.
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => setIsStateful(false)}
                  className={`flex flex-col items-start gap-1 rounded-lg border p-3.5 text-left transition ${
                    !isStateful
                      ? 'border-[var(--text-primary)] bg-[var(--bg-elevated)]'
                      : 'border-[var(--border-subtle)] hover:border-[var(--border-strong)]'
                  }`}
                >
                  <div className="flex items-center gap-2 text-xs font-semibold">
                    <FileJson className="h-3.5 w-3.5" />
                    Static / Template JSON
                  </div>
                  <p className="text-xs text-[var(--text-secondary)]">
                    Returns a custom JSON payload with variables like <code>{'{{$uuid}}'}</code> and{' '}
                    <code>{'{{$body.x}}'}</code>.
                  </p>
                </button>
              </div>

              {isStateful ? (
                <div className="pt-1 flex items-center gap-3">
                  <label className="text-xs text-[var(--text-secondary)]">Collection name</label>
                  <input
                    type="text"
                    value={collectionName}
                    onChange={(e) => setCollectionName(e.target.value)}
                    placeholder="tasks"
                    className="w-48 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-1.5 font-mono text-xs outline-none focus:border-[var(--border-strong)]"
                  />
                </div>
              ) : (
                <div className="pt-1 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <label className="text-xs text-[var(--text-secondary)]">Status code</label>
                      <select
                        value={responseStatus}
                        onChange={(e) => setResponseStatus(Number(e.target.value))}
                        className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 py-1 font-mono text-xs outline-none focus:border-[var(--border-strong)]"
                      >
                        {STATUS_OPTIONS.map((code) => (
                          <option key={code} value={code}>
                            {code}
                          </option>
                        ))}
                      </select>
                    </div>
                    <span className="font-mono text-[11px] text-[var(--text-muted)]">
                      {'{{$uuid}}'} · {'{{$timestamp}}'} · {'{{$params.id}}'} · {'{{$body.x}}'}
                    </span>
                  </div>

                  <div className="h-[240px] overflow-hidden rounded-md border border-[var(--border-subtle)]">
                    <MonacoEditor
                      height="100%"
                      language="json"
                      theme={theme === 'dark' ? 'vs-dark' : 'light'}
                      value={responseText}
                      onChange={(val) => setResponseText(val ?? '')}
                      options={{
                        minimap: { enabled: false },
                        fontSize: 12,
                        tabSize: 2,
                        scrollBeyondLastLine: false,
                        automaticLayout: true,
                      }}
                    />
                  </div>
                </div>
              )}
            </section>

            <section className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-panel)] p-5 space-y-4">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                Network Simulation
              </h2>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-[var(--text-secondary)]">Artificial Latency</span>
                    <span className="font-mono text-[var(--text-primary)]">{delayMs} ms</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={5000}
                    step={50}
                    value={Math.min(5000, delayMs)}
                    onChange={(e) => setDelayMs(Number(e.target.value))}
                    className="w-full accent-zinc-400"
                  />
                </div>

                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-[var(--text-secondary)]">Error Injection (500)</span>
                    <span className="font-mono text-[var(--text-primary)]">{errorRatePercent}%</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    step={5}
                    value={errorRatePercent}
                    onChange={(e) => setErrorRatePercent(Number(e.target.value))}
                    className="w-full accent-zinc-400"
                  />
                </div>
              </div>
            </section>
          </div>
        )}

        {activeTab === 'validation' && (
          <section className="max-w-3xl rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-panel)] p-5 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-xs font-semibold text-[var(--text-primary)]">
                  Request Body Schema
                </h2>
                <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                  Invalid payloads automatically return 400 Bad Request with field-level details.
                </p>
              </div>
              <button
                type="button"
                onClick={() =>
                  setFieldRows((prev) => [
                    ...prev,
                    { id: `${Date.now()}-${prev.length}`, name: '', type: 'string', required: true },
                  ])
                }
                className="inline-flex items-center gap-1 rounded-md border border-[var(--border-strong)] bg-[var(--bg-elevated)] px-3 py-1.5 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
              >
                <Plus className="h-3.5 w-3.5" />
                Add field
              </button>
            </div>

            {!supportsBody && (
              <p className="text-xs text-amber-500">
                Body validation only executes on POST, PUT, and PATCH methods.
              </p>
            )}

            {fieldRows.length === 0 ? (
              <div className="rounded-md border border-dashed border-[var(--border-subtle)] p-6 text-center text-xs text-[var(--text-muted)]">
                No validation rules defined. Any JSON payload is accepted.
              </div>
            ) : (
              <div className="space-y-2">
                {fieldRows.map((row) => (
                  <div
                    key={row.id}
                    className="grid grid-cols-12 items-center gap-2 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-2"
                  >
                    <input
                      type="text"
                      placeholder="fieldName"
                      value={row.name}
                      onChange={(e) =>
                        setFieldRows((prev) =>
                          prev.map((r) =>
                            r.id === row.id ? { ...r, name: e.target.value } : r,
                          ),
                        )
                      }
                      className="col-span-5 rounded border border-[var(--border-subtle)] bg-[var(--bg-panel)] px-2.5 py-1 font-mono text-xs outline-none focus:border-[var(--border-strong)]"
                    />

                    <select
                      value={row.type}
                      onChange={(e) =>
                        setFieldRows((prev) =>
                          prev.map((r) =>
                            r.id === row.id ? { ...r, type: e.target.value as FieldType } : r,
                          ),
                        )
                      }
                      className="col-span-3 rounded border border-[var(--border-subtle)] bg-[var(--bg-panel)] px-2 py-1 font-mono text-xs outline-none focus:border-[var(--border-strong)]"
                    >
                      {FIELD_TYPES.map((t) => (
                        <option key={t} value={t}>
                          {t}
                        </option>
                      ))}
                    </select>

                    <label className="col-span-3 flex items-center gap-2 text-xs text-[var(--text-secondary)] cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={row.required}
                        onChange={(e) =>
                          setFieldRows((prev) =>
                            prev.map((r) =>
                              r.id === row.id ? { ...r, required: e.target.checked } : r,
                            ),
                          )
                        }
                        className="h-3.5 w-3.5 rounded accent-zinc-400"
                      />
                      Required
                    </label>

                    <button
                      type="button"
                      onClick={() =>
                        setFieldRows((prev) => prev.filter((r) => r.id !== row.id))
                      }
                      className="col-span-1 flex justify-center text-[var(--text-muted)] hover:text-rose-500"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}
      </div>
    </div>
  );
}
