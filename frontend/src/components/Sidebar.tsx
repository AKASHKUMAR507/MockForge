'use client';

import React from 'react';
import { Braces, Plus } from 'lucide-react';
import type { MockEndpoint } from '@/types/mockforge';
import { MethodBadge } from './MethodBadge';

export type ActiveWorkbenchMode =
  | { kind: 'rest'; endpointId: string | 'new' }
  | { kind: 'graphql' };

interface SidebarProps {
  endpoints: MockEndpoint[];
  activeMode: ActiveWorkbenchMode;
  onSelectEndpoint: (endpointId: string) => void;
  onAddEndpoint: () => void;
  onSelectGraphql: () => void;
}

export function Sidebar({
  endpoints,
  activeMode,
  onSelectEndpoint,
  onAddEndpoint,
  onSelectGraphql,
}: SidebarProps) {
  return (
    <aside className="flex w-[244px] shrink-0 flex-col border-r border-[var(--border-subtle)] bg-[var(--bg-panel)]">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-3 py-2.5">
        <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
          Endpoints
        </span>
        <button
          type="button"
          onClick={onAddEndpoint}
          className="inline-flex items-center gap-1 rounded-md border border-[var(--border-strong)] bg-[var(--bg-elevated)] px-2 py-1 text-[11px] font-medium text-[var(--text-primary)] transition hover:bg-[var(--bg-hover)]"
        >
          <Plus className="h-3 w-3" />
          Add
        </button>
      </div>

      {/* Route list */}
      <div className="flex-1 overflow-y-auto p-2 space-y-1">
        {endpoints.length === 0 ? (
          <div className="m-1 rounded-lg border border-dashed border-[var(--border-strong)] p-4 text-center text-xs text-[var(--text-muted)]">
            No routes yet. Click <strong>Add</strong> to create one.
          </div>
        ) : (
          endpoints.map((ep) => {
            const isSelected = activeMode.kind === 'rest' && activeMode.endpointId === ep.id;
            return (
              <button
                key={ep.id}
                type="button"
                onClick={() => onSelectEndpoint(ep.id)}
                className={`flex w-full items-center justify-between gap-2 rounded-md border px-2 py-1.5 text-left transition ${
                  isSelected
                    ? 'border-[var(--border-strong)] bg-[var(--bg-elevated)] text-[var(--text-primary)] shadow-sm'
                    : 'border-transparent text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]/60 hover:text-[var(--text-primary)]'
                }`}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <MethodBadge method={ep.method} />
                  <span className="truncate font-mono text-[12px]">{ep.pathPattern}</span>
                </div>
                <span className="shrink-0 rounded border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-1.5 py-0.5 font-mono text-[9px] font-medium text-[var(--text-muted)]">
                  {ep.isStateful ? 'DB' : 'JSON'}
                </span>
              </button>
            );
          })
        )}
      </div>

      {/* GraphQL */}
      <div className="border-t border-[var(--border-subtle)] p-2.5">
        <div className="px-1.5 pb-1.5 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
          GraphQL
        </div>
        <button
          type="button"
          onClick={onSelectGraphql}
          className={`flex w-full items-center gap-2 rounded-md border px-2.5 py-2 text-left text-xs font-medium transition ${
            activeMode.kind === 'graphql'
              ? 'border-[var(--border-strong)] bg-[var(--bg-elevated)] text-[var(--text-primary)] shadow-sm'
              : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]'
          }`}
        >
          <Braces className="h-3.5 w-3.5 text-pink-500" />
          <span>Schema &amp; Playground</span>
        </button>
      </div>
    </aside>
  );
}
