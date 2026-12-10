'use client';

import React, { useEffect, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import { Check, ChevronDown, ChevronRight, Copy, Play, Radio, Save, Send, Square } from 'lucide-react';
import { triggerGraphqlEvent, updateGraphqlSchema } from '@/lib/api';

const MonacoEditor = dynamic(() => import('@monaco-editor/react'), {
  ssr: false,
  loading: () => (
    <div className="flex h-full items-center justify-center text-xs text-[var(--text-muted)]">
      Loading editor...
    </div>
  ),
});

interface GraphqlWorkbenchProps {
  slug: string;
  graphqlUrl: string;
  initialSdl: string;
  theme: 'dark' | 'light';
  onSchemaUpdated: (nextSdl: string) => void;
}

const PRESET_QUERIES = [
  {
    label: 'Tasks',
    query: `query GetTasks {\n  tasks {\n    id\n    title\n    completed\n    priority\n  }\n}`,
  },
  {
    label: 'Create Task',
    query: `mutation CreateTask {\n  createTask(input: { title: "New GraphQL Task", priority: "high" }) {\n    id\n    title\n    completed\n  }\n}`,
  },
  {
    label: 'Ping',
    query: `query Ping {\n  ping\n}`,
  },
];

export function GraphqlWorkbench({
  slug,
  graphqlUrl,
  initialSdl,
  theme,
  onSchemaUpdated,
}: GraphqlWorkbenchProps) {
  const [sdlText, setSdlText] = useState(initialSdl);
  const [savingSchema, setSavingSchema] = useState(false);
  const [schemaSaved, setSchemaSaved] = useState(false);
  const [schemaError, setSchemaError] = useState<string | null>(null);
  const [copiedUrl, setCopiedUrl] = useState(false);

  const [queryText, setQueryText] = useState(PRESET_QUERIES[0].query);
  const [running, setRunning] = useState(false);
  const [queryResult, setQueryResult] = useState('// Click Run to execute operation');

  const [subOpen, setSubOpen] = useState(false);
  const [topic, setTopic] = useState('ITEM_CREATED');
  const [payloadText, setPayloadText] = useState('{"id":"101","title":"Live Event"}');
  const [triggering, setTriggering] = useState(false);
  const [subscribing, setSubscribing] = useState(false);
  const [subEvents, setSubEvents] = useState<string[]>([]);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    setSdlText(initialSdl);
    setSchemaError(null);
  }, [initialSdl, slug]);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  const handleSaveSchema = async () => {
    setSavingSchema(true);
    setSchemaError(null);
    try {
      const updated = await updateGraphqlSchema(slug, sdlText);
      onSchemaUpdated(updated.sdlText);
      setSchemaSaved(true);
      setTimeout(() => setSchemaSaved(false), 1600);
    } catch (err) {
      setSchemaError(err instanceof Error ? err.message : 'Invalid GraphQL SDL');
    } finally {
      setSavingSchema(false);
    }
  };

  const handleRunOperation = async () => {
    setRunning(true);
    try {
      const res = await fetch(graphqlUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query: queryText }),
      });
      const data = await res.json();
      setQueryResult(JSON.stringify(data, null, 2));
    } catch (err) {
      setQueryResult(
        JSON.stringify(
          { error: err instanceof Error ? err.message : 'Failed to run query' },
          null,
          2,
        ),
      );
    } finally {
      setRunning(false);
    }
  };

  const handleTriggerEvent = async () => {
    setTriggering(true);
    try {
      const payload = payloadText.trim() ? JSON.parse(payloadText) : {};
      await triggerGraphqlEvent(slug, topic, payload);
    } catch (err) {
      setSubEvents((prev) => [
        `Error: ${err instanceof Error ? err.message : 'Invalid JSON'}`,
        ...prev,
      ]);
    } finally {
      setTriggering(false);
    }
  };

  const toggleSubscriptionListener = async () => {
    if (subscribing) {
      abortRef.current?.abort();
      setSubscribing(false);
      return;
    }

    const controller = new AbortController();
    abortRef.current = controller;
    setSubscribing(true);
    setSubEvents([]);

    try {
      const res = await fetch(graphqlUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'text/event-stream' },
        body: JSON.stringify({
          query: 'subscription { itemCreated { id title topic timestamp } }',
        }),
        signal: controller.signal,
      });

      const reader = res.body?.getReader();
      if (!reader) {
        setSubscribing(false);
        return;
      }

      const decoder = new TextDecoder();
      let buffer = '';
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() ?? '';
        for (const line of lines) {
          if (line.startsWith('data:')) {
            const payload = line.slice(5).trim();
            if (payload) setSubEvents((prev) => [payload, ...prev].slice(0, 15));
          }
        }
      }
    } catch {
      // Aborted
    } finally {
      setSubscribing(false);
    }
  };

  return (
    <div className="flex h-full flex-col overflow-hidden bg-[var(--bg-canvas)]">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] bg-[var(--bg-panel)] px-5 py-2.5">
        <div>
          <h2 className="text-xs font-semibold">GraphQL Schema &amp; Playground</h2>
          <p className="text-[11px] text-[var(--text-muted)]">
            Custom SDL types and queries are automatically mocked.
          </p>
        </div>

        <button
          type="button"
          onClick={async () => {
            await navigator.clipboard.writeText(graphqlUrl);
            setCopiedUrl(true);
            setTimeout(() => setCopiedUrl(false), 1400);
          }}
          className="inline-flex items-center gap-2 rounded-full border border-[var(--border-strong)] bg-[var(--bg-elevated)] px-3 py-1 font-mono text-[11px] text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
        >
          <span>{graphqlUrl.replace(/^https?:\/\//, '')}</span>
          {copiedUrl ? (
            <Check className="h-3 w-3 text-emerald-500" />
          ) : (
            <Copy className="h-3 w-3 text-[var(--text-secondary)]" />
          )}
        </button>
      </div>

      <div className="grid flex-1 grid-cols-1 lg:grid-cols-2 overflow-hidden">
        {/* Schema Editor */}
        <div className="flex flex-col border-b lg:border-b-0 lg:border-r border-[var(--border-subtle)] overflow-hidden">
          <div className="flex items-center justify-between border-b border-[var(--border-subtle)] bg-[var(--bg-panel)] px-4 py-2">
            <span className="text-[11px] font-medium text-[var(--text-muted)]">Schema (SDL)</span>
            <button
              type="button"
              disabled={savingSchema}
              onClick={handleSaveSchema}
              className="inline-flex items-center gap-1.5 rounded-md bg-[var(--accent-bg)] px-3 py-1 text-xs font-medium text-[var(--accent-fg)] hover:opacity-90 disabled:opacity-50"
            >
              {schemaSaved ? <Check className="h-3 w-3" /> : <Save className="h-3 w-3" />}
              {savingSchema ? 'Saving...' : schemaSaved ? 'Saved' : 'Save'}
            </button>
          </div>

          {schemaError && (
            <div className="border-b border-rose-500/30 bg-rose-500/10 px-4 py-2 text-xs text-rose-500">
              {schemaError}
            </div>
          )}

          <div className="flex-1 min-h-[260px]">
            <MonacoEditor
              height="100%"
              language="graphql"
              theme={theme === 'dark' ? 'vs-dark' : 'light'}
              value={sdlText}
              onChange={(val) => setSdlText(val ?? '')}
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

        {/* Runner */}
        <div className="flex flex-col overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] bg-[var(--bg-panel)] px-4 py-2">
            <div className="flex items-center gap-1.5">
              {PRESET_QUERIES.map((preset) => (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() => setQueryText(preset.query)}
                  className="rounded-full border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-1 text-[11px] font-medium text-[var(--text-primary)] transition hover:border-[var(--border-strong)] hover:bg-[var(--bg-hover)]"
                >
                  {preset.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              disabled={running}
              onClick={handleRunOperation}
              className="inline-flex items-center gap-1.5 rounded-md bg-emerald-600 px-3 py-1 text-xs font-medium text-white hover:bg-emerald-500 disabled:opacity-50"
            >
              <Play className="h-3 w-3" />
              {running ? 'Running...' : 'Run'}
            </button>
          </div>

          <div className="grid flex-1 grid-rows-2 overflow-hidden">
            <textarea
              aria-label="GraphQL Query"
              value={queryText}
              onChange={(e) => setQueryText(e.target.value)}
              className="resize-none border-b border-[var(--border-subtle)] bg-[var(--code-bg)] p-4 font-mono text-xs text-[var(--code-fg)] outline-none"
            />
            <pre className="overflow-auto bg-[var(--bg-canvas)] p-4 font-mono text-xs text-[var(--code-fg)]">
              {queryResult}
            </pre>
          </div>

          <div className="border-t border-[var(--border-subtle)] bg-[var(--bg-panel)]">
            <button
              type="button"
              onClick={() => setSubOpen((prev) => !prev)}
              className="flex w-full items-center justify-between px-4 py-2 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            >
              <span className="inline-flex items-center gap-1.5">
                <Radio className="h-3.5 w-3.5 text-pink-500" />
                Subscription Event Trigger
              </span>
              {subOpen ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
            </button>

            {subOpen && (
              <div className="border-t border-[var(--border-subtle)] p-3 space-y-2">
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="text"
                    value={topic}
                    onChange={(e) => setTopic(e.target.value)}
                    className="w-32 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 py-1 font-mono text-xs outline-none"
                  />
                  <input
                    type="text"
                    value={payloadText}
                    onChange={(e) => setPayloadText(e.target.value)}
                    className="flex-1 min-w-[140px] rounded-md border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 py-1 font-mono text-xs outline-none"
                  />
                  <button
                    type="button"
                    onClick={toggleSubscriptionListener}
                    className={`inline-flex items-center gap-1 rounded-md border px-2.5 py-1 text-xs font-medium ${
                      subscribing
                        ? 'border-emerald-500/50 bg-emerald-500/15 text-emerald-400'
                        : 'border-[var(--border-strong)] bg-[var(--bg-elevated)] text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'
                    }`}
                  >
                    {subscribing ? (
                      <>
                        <Square className="h-3 w-3" /> Stop
                      </>
                    ) : (
                      <>
                        <Radio className="h-3 w-3" /> Listen
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    disabled={triggering}
                    onClick={handleTriggerEvent}
                    className="inline-flex items-center gap-1 rounded-md bg-[var(--accent-bg)] px-2.5 py-1 text-xs font-medium text-[var(--accent-fg)] hover:opacity-90 disabled:opacity-50"
                  >
                    <Send className="h-3 w-3" />
                    Emit
                  </button>
                </div>

                {subEvents.length > 0 && (
                  <div className="max-h-24 overflow-auto rounded-md border border-[var(--border-subtle)] bg-[var(--code-bg)] p-2 font-mono text-[11px] text-[var(--code-fg)] space-y-1">
                    {subEvents.map((ev, i) => (
                      <div key={i}>{ev}</div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
