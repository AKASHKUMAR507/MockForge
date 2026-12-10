'use client';

import React from 'react';

const METHOD_STYLES: Record<string, string> = {
  GET: 'text-emerald-700 dark:text-emerald-300 bg-emerald-500/15 border-emerald-500/35',
  POST: 'text-amber-700 dark:text-amber-300 bg-amber-500/15 border-amber-500/35',
  PUT: 'text-blue-700 dark:text-blue-300 bg-blue-500/15 border-blue-500/35',
  PATCH: 'text-violet-700 dark:text-violet-300 bg-violet-500/15 border-violet-500/35',
  DELETE: 'text-rose-700 dark:text-rose-300 bg-rose-500/15 border-rose-500/35',
  GRAPHQL: 'text-pink-700 dark:text-pink-300 bg-pink-500/15 border-pink-500/35',
};

export function MethodBadge({
  method,
  compact = false,
}: {
  method: string;
  compact?: boolean;
}) {
  const key = method.toUpperCase();
  const cls = METHOD_STYLES[key] ?? 'text-zinc-400 bg-zinc-500/15 border-zinc-500/35';
  return (
    <span
      className={`inline-flex items-center justify-center rounded-md border font-mono font-semibold tracking-tight ${
        compact ? 'px-1.5 py-0.5 text-[10px]' : 'w-[54px] py-0.5 text-[11px]'
      } ${cls}`}
    >
      {key === 'GRAPHQL' ? 'GQL' : key}
    </span>
  );
}

export function StatusPill({ status }: { status: number }) {
  let cls = 'text-zinc-500 bg-zinc-500/15 border-zinc-500/35';
  if (status >= 200 && status < 300) {
    cls = 'text-emerald-700 dark:text-emerald-300 bg-emerald-500/15 border-emerald-500/35';
  } else if (status >= 400 && status < 500) {
    cls = 'text-amber-700 dark:text-amber-300 bg-amber-500/15 border-amber-500/35';
  } else if (status >= 500) {
    cls = 'text-rose-700 dark:text-rose-300 bg-rose-500/15 border-rose-500/35';
  }

  return (
    <span
      className={`inline-flex items-center rounded-md border px-2 py-0.5 font-mono text-[11px] font-semibold ${cls}`}
    >
      {status}
    </span>
  );
}
