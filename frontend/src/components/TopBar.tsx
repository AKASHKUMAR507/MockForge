'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import {
  Activity,
  BookOpen,
  Check,
  ChevronDown,
  Copy,
  Moon,
  Plus,
  RotateCcw,
  Sun,
} from 'lucide-react';
import type { Project } from '@/types/mockforge';

interface TopBarProps {
  projects: Project[];
  currentSlug: string;
  restBaseUrl: string;
  theme: 'dark' | 'light';
  inspectorOpen: boolean;
  logCount: number;
  onSelectProject: (slug: string) => void;
  onCreateProject: (name: string) => Promise<void>;
  onResetSandbox: () => Promise<void>;
  onToggleTheme: () => void;
  onToggleInspector: () => void;
}

export function TopBar({
  projects,
  currentSlug,
  restBaseUrl,
  theme,
  inspectorOpen,
  logCount,
  onSelectProject,
  onCreateProject,
  onResetSandbox,
  onToggleTheme,
  onToggleInspector,
}: TopBarProps) {
  const [copiedUrl, setCopiedUrl] = useState(false);
  const [showNewModal, setShowNewModal] = useState(false);
  const [newProjectName, setNewProjectName] = useState('');
  const [creating, setCreating] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const [resetting, setResetting] = useState(false);

  const copyBaseUrl = async () => {
    try {
      await navigator.clipboard.writeText(restBaseUrl);
      setCopiedUrl(true);
      setTimeout(() => setCopiedUrl(false), 1400);
    } catch {
      // ignore
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newProjectName.trim()) return;
    setCreating(true);
    try {
      await onCreateProject(newProjectName.trim());
      setNewProjectName('');
      setShowNewModal(false);
    } finally {
      setCreating(false);
    }
  };

  const handleReset = async () => {
    setResetting(true);
    try {
      await onResetSandbox();
      setConfirmReset(false);
    } finally {
      setResetting(false);
    }
  };

  return (
    <>
      <header className="flex h-13 shrink-0 items-center justify-between border-b border-[var(--border-subtle)] bg-[var(--bg-panel)] px-4 py-2">
        {/* Left: Wordmark + Project selector */}
        <div className="flex items-center gap-2.5">
          <div className="flex items-center gap-2 pr-1">
            <span className="flex h-7 w-7 items-center justify-center rounded-md bg-[var(--accent-bg)] font-mono text-xs font-bold text-[var(--accent-fg)]">
              M
            </span>
            <span className="text-sm font-semibold tracking-tight">MockForge</span>
          </div>

          <span className="text-[var(--text-muted)]">/</span>

          <div className="relative flex items-center">
            <select
              aria-label="Select project"
              value={currentSlug}
              onChange={(e) => onSelectProject(e.target.value)}
              className="appearance-none rounded-md border border-[var(--border-subtle)] bg-[var(--bg-elevated)] py-1.5 pl-2.5 pr-7 text-xs font-medium text-[var(--text-primary)] outline-none transition hover:border-[var(--border-strong)]"
            >
              {projects.map((p) => (
                <option key={p.id} value={p.slug}>
                  {p.name}
                </option>
              ))}
            </select>
            <ChevronDown className="pointer-events-none absolute right-2 h-3.5 w-3.5 text-[var(--text-secondary)]" />
          </div>

          <button
            type="button"
            onClick={() => setShowNewModal(true)}
            title="New project"
            className="inline-flex items-center gap-1 rounded-md border border-[var(--border-strong)] bg-[var(--bg-elevated)] px-2.5 py-1.5 text-xs font-medium text-[var(--text-primary)] transition hover:bg-[var(--bg-hover)]"
          >
            <Plus className="h-3.5 w-3.5" />
            New
          </button>

          <button
            type="button"
            onClick={copyBaseUrl}
            title={`Copy base URL: ${restBaseUrl}`}
            className="hidden lg:inline-flex items-center gap-2 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-1 font-mono text-[11px] text-[var(--text-primary)] transition hover:border-[var(--border-strong)]"
          >
            <span>{restBaseUrl.replace(/^https?:\/\//, '')}</span>
            {copiedUrl ? (
              <Check className="h-3 w-3 text-emerald-500" />
            ) : (
              <Copy className="h-3 w-3 text-[var(--text-secondary)]" />
            )}
          </button>
        </div>

        {/* Right: Visible action buttons */}
        <div className="flex items-center gap-2">
          <Link
            href="/how-to"
            className="inline-flex items-center gap-1.5 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-1.5 text-xs font-medium text-[var(--text-primary)] transition hover:border-[var(--border-strong)] hover:bg-[var(--bg-hover)]"
          >
            <BookOpen className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Guide</span>
          </Link>

          {confirmReset ? (
            <div className="flex items-center gap-1.5 rounded-md border border-rose-500/40 bg-rose-500/15 px-2.5 py-1">
              <span className="text-xs font-medium text-rose-400">Reset records?</span>
              <button
                type="button"
                disabled={resetting}
                onClick={handleReset}
                className="rounded bg-rose-600 px-2 py-0.5 text-xs font-medium text-white hover:bg-rose-500 disabled:opacity-50"
              >
                {resetting ? '...' : 'Confirm'}
              </button>
              <button
                type="button"
                onClick={() => setConfirmReset(false)}
                className="px-1.5 py-0.5 text-xs text-[var(--text-primary)] hover:underline"
              >
                Cancel
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmReset(true)}
              title="Clear all saved sandbox records"
              className="inline-flex items-center gap-1.5 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-1.5 text-xs font-medium text-[var(--text-primary)] transition hover:border-rose-500/40 hover:text-rose-400"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Reset</span>
            </button>
          )}

          <button
            type="button"
            onClick={onToggleInspector}
            className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-xs font-medium transition ${
              inspectorOpen
                ? 'border-[var(--accent-bg)] bg-[var(--accent-bg)] text-[var(--accent-fg)]'
                : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-primary)] hover:border-[var(--border-strong)]'
            }`}
          >
            <Activity className="h-3.5 w-3.5" />
            <span>Traffic</span>
            <span
              className={`rounded-full px-1.5 py-0.2 font-mono text-[10px] font-semibold ${
                inspectorOpen
                  ? 'bg-black/15 dark:bg-black/20'
                  : 'bg-[var(--bg-canvas)] text-[var(--text-primary)]'
              }`}
            >
              {logCount}
            </span>
          </button>

          <button
            type="button"
            onClick={onToggleTheme}
            title="Toggle theme"
            className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-primary)] transition hover:border-[var(--border-strong)] hover:bg-[var(--bg-hover)]"
          >
            {theme === 'dark' ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
          </button>
        </div>
      </header>

      {showNewModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-[2px]">
          <div className="w-full max-w-sm rounded-xl border border-[var(--border-strong)] bg-[var(--bg-panel)] p-5 shadow-2xl">
            <h2 className="text-sm font-semibold">New Project</h2>
            <p className="mt-1 text-xs text-[var(--text-secondary)]">
              Create an isolated REST and GraphQL sandbox.
            </p>
            <form onSubmit={handleCreate} className="mt-4 space-y-4">
              <input
                autoFocus
                type="text"
                placeholder="e.g. Storefront API"
                value={newProjectName}
                onChange={(e) => setNewProjectName(e.target.value)}
                className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 py-2 text-xs text-[var(--text-primary)] outline-none"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowNewModal(false)}
                  className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-1.5 text-xs font-medium text-[var(--text-primary)]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={creating || !newProjectName.trim()}
                  className="rounded-md bg-[var(--accent-bg)] px-3.5 py-1.5 text-xs font-medium text-[var(--accent-fg)] hover:opacity-90 disabled:opacity-50"
                >
                  {creating ? 'Creating...' : 'Create'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
