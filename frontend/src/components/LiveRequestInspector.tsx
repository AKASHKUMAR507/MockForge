'use client';

import React, { useMemo, useState } from 'react';
import { Check, Copy, Eye, EyeOff, RotateCw, Trash2 } from 'lucide-react';
import { buildCurlCommand } from '@/lib/api';
import type { RequestLog } from '@/types/mockforge';
import { MethodBadge, StatusPill } from './MethodBadge';

type SimpleFilter = 'ALL' | 'REST' | 'GRAPHQL' | 'ERRORS';

const SENSITIVE_HEADERS = new Set(['authorization', 'cookie', 'set-cookie', 'x-api-key']);

interface LiveRequestInspectorProps {
  restBaseUrl: string;
  graphqlUrl: string;
  logs: RequestLog[];
  sseConnected: boolean;
  onClearLogs: () => Promise<void>;
  onReplayLog: (logId: string) => Promise<void>;
}

function formatRelativeTime(iso: string): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - Date.parse(iso)) / 1000));
  if (diffSec < 5) return 'just now';
  if (diffSec < 60) return `${diffSec}s ago`;
  const min = Math.floor(diffSec / 60);
  if (min < 60) return `${min}m ago`;
  const hr = Math.floor(min / 60);
  return `${hr}h ago`;
}

export function LiveRequestInspector({
  restBaseUrl,
  graphqlUrl,
  logs,
  sseConnected,
  onClearLogs,
  onReplayLog,
}: LiveRequestInspectorProps) {
  const [filter, setFilter] = useState<SimpleFilter>('ALL');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [detailTab, setDetailTab] = useState<'response' | 'request' | 'headers'>('response');
  const [revealSensitive, setRevealSensitive] = useState(false);
  const [replaying, setReplaying] = useState(false);
  const [copiedCurl, setCopiedCurl] = useState(false);

  const filteredLogs = useMemo(() => {
    return logs.filter((log) => {
      if (filter === 'ALL') return true;
      if (filter === 'REST') return log.protocol === 'REST';
      if (filter === 'GRAPHQL') return log.protocol === 'GRAPHQL';
      return log.responseStatus >= 400;
    });
  }, [logs, filter]);

  const selectedLog = useMemo(() => {
    if (selectedId) {
      const found = filteredLogs.find((l) => l.id === selectedId);
      if (found) return found;
    }
    return filteredLogs[0] ?? null;
  }, [filteredLogs, selectedId]);

  const handleReplay = async () => {
    if (!selectedLog) return;
    setReplaying(true);
    try {
      await onReplayLog(selectedLog.id);
    } finally {
      setReplaying(false);
    }
  };

  const handleCopyCurl = async () => {
    if (!selectedLog) return;
    const cmd =
      selectedLog.protocol === 'GRAPHQL'
        ? buildCurlCommand(
            graphqlUrl,
            selectedLog.method,
            '',
            selectedLog.requestBody,
            selectedLog.headers,
            selectedLog.queryParams,
          )
        : buildCurlCommand(
            restBaseUrl,
            selectedLog.method,
            selectedLog.path,
            selectedLog.requestBody,
            selectedLog.headers,
            selectedLog.queryParams,
          );
    await navigator.clipboard.writeText(cmd);
    setCopiedCurl(true);
    setTimeout(() => setCopiedCurl(false), 1400);
  };

  const maskedHeaders = useMemo(() => {
    if (!selectedLog) return {};
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(selectedLog.headers ?? {})) {
      if (!revealSensitive && SENSITIVE_HEADERS.has(k.toLowerCase())) {
        out[k] = '••••••••';
      } else {
        out[k] = v;
      }
    }
    return out;
  }, [selectedLog, revealSensitive]);

  return (
    <aside className="flex w-[340px] shrink-0 flex-col border-l border-[var(--border-subtle)] bg-[var(--bg-panel)] overflow-hidden">
      {/* Header */}
      <div className="border-b border-[var(--border-subtle)] px-3.5 py-2.5 space-y-2.5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                sseConnected ? 'bg-emerald-500' : 'bg-amber-500'
              }`}
            />
            <span className="text-xs font-semibold">Live Traffic</span>
          </div>

          <button
            type="button"
            onClick={onClearLogs}
            className="inline-flex items-center gap-1 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2 py-1 text-[11px] font-medium text-[var(--text-primary)] transition hover:border-rose-500/40 hover:text-rose-400"
          >
            <Trash2 className="h-3 w-3" />
            Clear
          </button>
        </div>

        <div className="grid grid-cols-4 gap-1 rounded-lg bg-[var(--bg-canvas)] p-1 border border-[var(--border-subtle)]">
          {(
            [
              { id: 'ALL', label: 'All' },
              { id: 'REST', label: 'REST' },
              { id: 'GRAPHQL', label: 'GQL' },
              { id: 'ERRORS', label: 'Errors' },
            ] as const
          ).map((pill) => (
            <button
              key={pill.id}
              type="button"
              onClick={() => setFilter(pill.id)}
              className={`rounded-md py-1 text-[11px] font-semibold transition ${
                filter === pill.id
                  ? 'bg-[var(--accent-bg)] text-[var(--accent-fg)] shadow-sm'
                  : 'text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]'
              }`}
            >
              {pill.label}
            </button>
          ))}
        </div>
      </div>

      {/* Log List */}
      <div className="flex-1 overflow-y-auto divide-y divide-[var(--border-subtle)]">
        {filteredLogs.length === 0 ? (
          <div className="flex h-full items-center justify-center p-6 text-center text-xs text-[var(--text-muted)]">
            Waiting for requests...
          </div>
        ) : (
          filteredLogs.map((log) => {
            const isSelected = selectedLog?.id === log.id;
            return (
              <button
                key={log.id}
                type="button"
                onClick={() => setSelectedId(log.id)}
                className={`flex w-full items-center justify-between gap-2 px-3.5 py-2 text-left transition ${
                  isSelected
                    ? 'bg-[var(--bg-elevated)]'
                    : 'hover:bg-[var(--bg-hover)]/50'
                }`}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <MethodBadge
                    method={log.protocol === 'GRAPHQL' ? 'GRAPHQL' : log.method}
                    compact
                  />
                  <div className="min-w-0">
                    <div className="truncate font-mono text-[11px] text-[var(--text-primary)]">
                      {log.protocol === 'GRAPHQL' ? log.operationName || '/graphql' : log.path}
                    </div>
                    <div className="text-[10px] text-[var(--text-muted)]">
                      {formatRelativeTime(log.createdAt)} · {log.durationMs}ms
                    </div>
                  </div>
                </div>
                <StatusPill status={log.responseStatus} />
              </button>
            );
          })
        )}
      </div>

      {/* Selected Detail */}
      {selectedLog && (
        <div className="flex h-[48%] flex-col border-t border-[var(--border-subtle)] bg-[var(--bg-canvas)] overflow-hidden">
          <div className="flex items-center justify-between border-b border-[var(--border-subtle)] bg-[var(--bg-panel)] px-3 py-1.5">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={replaying}
                onClick={handleReplay}
                className="inline-flex items-center gap-1 rounded bg-[var(--accent-bg)] px-2 py-1 text-[11px] font-medium text-[var(--accent-fg)] hover:opacity-90 disabled:opacity-50"
              >
                <RotateCw className={`h-3 w-3 ${replaying ? 'animate-spin' : ''}`} />
                Replay
              </button>
              <button
                type="button"
                onClick={handleCopyCurl}
                className="inline-flex items-center gap-1 rounded-md border border-[var(--border-strong)] bg-[var(--bg-elevated)] px-2.5 py-1 text-[11px] font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
              >
                {copiedCurl ? (
                  <Check className="h-3 w-3 text-emerald-500" />
                ) : (
                  <Copy className="h-3 w-3" />
                )}
                {copiedCurl ? 'Copied' : 'cURL'}
              </button>
            </div>

            {detailTab === 'headers' && (
              <button
                type="button"
                onClick={() => setRevealSensitive((prev) => !prev)}
                className="inline-flex items-center gap-1 text-[10px] text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              >
                {revealSensitive ? (
                  <>
                    <EyeOff className="h-3 w-3" /> Hide
                  </>
                ) : (
                  <>
                    <Eye className="h-3 w-3" /> Reveal
                  </>
                )}
              </button>
            )}
          </div>

          <div className="flex gap-1.5 border-b border-[var(--border-subtle)] bg-[var(--bg-panel)] px-3 py-1.5">
            {(
              [
                { id: 'response', label: 'Response' },
                { id: 'request', label: 'Request' },
                { id: 'headers', label: 'Headers' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setDetailTab(tab.id)}
                className={`rounded px-2.5 py-1 text-[11px] font-medium transition ${
                  detailTab === tab.id
                    ? 'bg-[var(--bg-elevated)] border border-[var(--border-strong)] text-[var(--text-primary)]'
                    : 'border border-transparent text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="flex-1 overflow-auto p-3 bg-[var(--code-bg)]">
            {detailTab === 'response' && (
              <pre className="font-mono text-[11px] text-[var(--code-fg)] whitespace-pre-wrap break-words">
                {JSON.stringify(selectedLog.responseBody ?? null, null, 2)}
              </pre>
            )}
            {detailTab === 'request' && (
              <pre className="font-mono text-[11px] text-[var(--code-fg)] whitespace-pre-wrap break-words">
                {selectedLog.requestBody !== null && selectedLog.requestBody !== undefined
                  ? JSON.stringify(selectedLog.requestBody, null, 2)
                  : '// No request body'}
              </pre>
            )}
            {detailTab === 'headers' && (
              <pre className="font-mono text-[11px] text-[var(--text-secondary)] whitespace-pre-wrap break-all">
                {JSON.stringify(maskedHeaders, null, 2)}
              </pre>
            )}
          </div>
        </div>
      )}
    </aside>
  );
}
