'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { GraphqlWorkbench } from '@/components/GraphqlWorkbench';
import { LiveRequestInspector } from '@/components/LiveRequestInspector';
import { RestEndpointEditor } from '@/components/RestEndpointEditor';
import { type ActiveWorkbenchMode, Sidebar } from '@/components/Sidebar';
import { TopBar } from '@/components/TopBar';
import {
  API_BASE_URL,
  clearLogs,
  createProject,
  deleteEndpoint,
  getProjectDetails,
  listLogs,
  listProjects,
  replayLog,
  resetSandbox,
  upsertEndpoint,
} from '@/lib/api';
import type {
  Project,
  ProjectDetails,
  RequestLog,
  UpsertEndpointPayload,
} from '@/types/mockforge';

export default function MockForgeWorkbenchPage() {
  const [projects, setProjects] = useState<Project[]>([]);
  const [currentSlug, setCurrentSlug] = useState<string>('demo');
  const [details, setDetails] = useState<ProjectDetails | null>(null);
  const [activeMode, setActiveMode] = useState<ActiveWorkbenchMode>({
    kind: 'rest',
    endpointId: 'new',
  });
  const [logs, setLogs] = useState<RequestLog[]>([]);
  const [sseConnected, setSseConnected] = useState(false);
  const [refreshSignal, setRefreshSignal] = useState(0);

  const [theme, setTheme] = useState<'dark' | 'light'>('dark');
  const [inspectorOpen, setInspectorOpen] = useState(true);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [theme]);

  const loadWorkspace = useCallback(async (slug: string, keepMode = false) => {
    setLoadError(null);
    try {
      const [allProjects, projDetails, initialLogs] = await Promise.all([
        listProjects(),
        getProjectDetails(slug),
        listLogs(slug, 100),
      ]);
      setProjects(allProjects);
      setDetails(projDetails);
      setLogs(initialLogs);

      if (!keepMode) {
        if (projDetails.endpoints.length > 0) {
          setActiveMode({ kind: 'rest', endpointId: projDetails.endpoints[0].id });
        } else {
          setActiveMode({ kind: 'rest', endpointId: 'new' });
        }
      }
    } catch (err) {
      setLoadError(
        err instanceof Error
          ? err.message
          : 'Unable to reach MockForge backend API on port 4000.',
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadWorkspace(currentSlug);
  }, [currentSlug, loadWorkspace]);

  // Subscribe to SSE live logs for the active project
  useEffect(() => {
    const streamUrl = `${API_BASE_URL}/api/projects/${encodeURIComponent(currentSlug)}/logs/stream`;
    const eventSource = new EventSource(streamUrl);

    eventSource.addEventListener('connected', () => {
      setSseConnected(true);
    });

    eventSource.addEventListener('log', (evt: MessageEvent) => {
      try {
        const incoming = JSON.parse(evt.data) as RequestLog;
        setLogs((prev) => {
          if (prev.some((l) => l.id === incoming.id)) return prev;
          return [incoming, ...prev].slice(0, 250);
        });
        setRefreshSignal((n) => n + 1);
      } catch {
        // Ignore malformed SSE payload
      }
    });

    eventSource.onerror = () => {
      setSseConnected(false);
    };

    return () => {
      setSseConnected(false);
      eventSource.close();
    };
  }, [currentSlug]);

  const selectedEndpoint = useMemo(() => {
    if (!details || activeMode.kind !== 'rest' || activeMode.endpointId === 'new') {
      return null;
    }
    return details.endpoints.find((ep) => ep.id === activeMode.endpointId) ?? null;
  }, [details, activeMode]);

  const handleCreateProject = async (name: string) => {
    const created = await createProject(name);
    setCurrentSlug(created.slug);
  };

  const handleResetSandbox = async () => {
    await resetSandbox(currentSlug);
    await loadWorkspace(currentSlug, true);
    setRefreshSignal((n) => n + 1);
  };

  const handleSaveEndpoint = async (payload: UpsertEndpointPayload) => {
    const saved = await upsertEndpoint(currentSlug, payload);
    await loadWorkspace(currentSlug, true);
    setActiveMode({ kind: 'rest', endpointId: saved.id });
  };

  const handleDeleteEndpoint = async (endpointId: string) => {
    await deleteEndpoint(currentSlug, endpointId);
    const updated = await getProjectDetails(currentSlug);
    setDetails(updated);
    if (updated.endpoints.length > 0) {
      setActiveMode({ kind: 'rest', endpointId: updated.endpoints[0].id });
    } else {
      setActiveMode({ kind: 'rest', endpointId: 'new' });
    }
  };

  if (loading && !details) {
    return (
      <div className="flex h-screen items-center justify-center bg-[var(--bg-canvas)] text-sm text-[var(--text-secondary)]">
        Loading MockForge...
      </div>
    );
  }

  if (loadError && !details) {
    return (
      <div className="flex h-screen flex-col items-center justify-center gap-3 bg-[var(--bg-canvas)] p-6 text-center">
        <h1 className="text-lg font-semibold text-rose-400">Backend Connection Failed</h1>
        <p className="max-w-md text-xs text-[var(--text-secondary)]">{loadError}</p>
        <button
          type="button"
          onClick={() => loadWorkspace(currentSlug)}
          className="rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-500"
        >
          Retry Connection
        </button>
      </div>
    );
  }

  const restBaseUrl = details?.restBaseUrl ?? `${API_BASE_URL}/m/${currentSlug}`;
  const graphqlUrl = details?.graphqlUrl ?? `${API_BASE_URL}/g/${currentSlug}/graphql`;

  return (
    <div className="flex h-screen flex-col overflow-hidden bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      <TopBar
        projects={projects}
        currentSlug={currentSlug}
        restBaseUrl={restBaseUrl}
        theme={theme}
        inspectorOpen={inspectorOpen}
        logCount={logs.length}
        onSelectProject={(slug) => setCurrentSlug(slug)}
        onCreateProject={handleCreateProject}
        onResetSandbox={handleResetSandbox}
        onToggleTheme={() => setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'))}
        onToggleInspector={() => setInspectorOpen((prev) => !prev)}
      />

      <div className="flex flex-1 overflow-hidden">
        <Sidebar
          endpoints={details?.endpoints ?? []}
          activeMode={activeMode}
          onSelectEndpoint={(endpointId) => setActiveMode({ kind: 'rest', endpointId })}
          onAddEndpoint={() => setActiveMode({ kind: 'rest', endpointId: 'new' })}
          onSelectGraphql={() => setActiveMode({ kind: 'graphql' })}
        />

        <main className="flex-1 overflow-hidden">
          {activeMode.kind === 'rest' ? (
            <RestEndpointEditor
              slug={currentSlug}
              restBaseUrl={restBaseUrl}
              endpoint={selectedEndpoint}
              theme={theme}
              refreshSignal={refreshSignal}
              onSave={handleSaveEndpoint}
              onDelete={handleDeleteEndpoint}
            />
          ) : (
            <GraphqlWorkbench
              slug={currentSlug}
              graphqlUrl={graphqlUrl}
              initialSdl={details?.graphqlConfig.sdlText ?? ''}
              theme={theme}
              onSchemaUpdated={(nextSdl) => {
                setDetails((prev) =>
                  prev
                    ? {
                        ...prev,
                        graphqlConfig: { ...prev.graphqlConfig, sdlText: nextSdl },
                      }
                    : prev,
                );
              }}
            />
          )}
        </main>

        {inspectorOpen && (
          <LiveRequestInspector
            restBaseUrl={restBaseUrl}
            graphqlUrl={graphqlUrl}
            logs={logs}
            sseConnected={sseConnected}
            onClearLogs={async () => {
              await clearLogs(currentSlug);
              setLogs([]);
            }}
            onReplayLog={async (logId) => {
              await replayLog(currentSlug, logId);
            }}
          />
        )}
      </div>
    </div>
  );
}
