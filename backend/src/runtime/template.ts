import crypto from 'node:crypto';

export interface TemplateContext {
  body?: unknown;
  params?: Record<string, string>;
  query?: Record<string, unknown>;
}

function getByPath(source: unknown, dotPath: string): unknown {
  if (!dotPath) return source;
  const parts = dotPath.split('.');
  let current: unknown = source;
  for (const part of parts) {
    if (current === null || current === undefined || typeof current !== 'object') {
      return undefined;
    }
    current = (current as Record<string, unknown>)[part];
  }
  return current;
}

function resolveExpression(expr: string, ctx: TemplateContext): unknown {
  const trimmed = expr.trim();
  if (trimmed === '$uuid') {
    return crypto.randomUUID();
  }
  if (trimmed === '$timestamp') {
    return new Date().toISOString();
  }
  if (trimmed === '$body') {
    return ctx.body ?? null;
  }
  if (trimmed.startsWith('$body.')) {
    return getByPath(ctx.body, trimmed.slice('$body.'.length));
  }
  if (trimmed.startsWith('$params.')) {
    return ctx.params?.[trimmed.slice('$params.'.length)];
  }
  if (trimmed.startsWith('$query.')) {
    return ctx.query?.[trimmed.slice('$query.'.length)];
  }
  return undefined;
}

export function interpolateTemplate(value: unknown, ctx: TemplateContext): unknown {
  if (typeof value === 'string') {
    const exactMatch = /^\{\{\s*([^}]+)\s*\}\}$/.exec(value);
    if (exactMatch) {
      const resolved = resolveExpression(exactMatch[1], ctx);
      return resolved === undefined ? null : resolved;
    }

    return value.replace(/\{\{\s*([^}]+)\s*\}\}/g, (_full, expr: string) => {
      const resolved = resolveExpression(expr, ctx);
      if (resolved === undefined || resolved === null) return '';
      if (typeof resolved === 'object') return JSON.stringify(resolved);
      return String(resolved);
    });
  }

  if (Array.isArray(value)) {
    return value.map((item) => interpolateTemplate(item, ctx));
  }

  if (value !== null && typeof value === 'object') {
    const result: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      result[k] = interpolateTemplate(v, ctx);
    }
    return result;
  }

  return value;
}
