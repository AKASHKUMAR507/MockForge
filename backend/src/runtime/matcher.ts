import type { HttpMethod, MockEndpoint } from '../types.js';

export interface RouteMatchResult {
  endpoint: MockEndpoint;
  params: Record<string, string>;
}

function splitSegments(path: string): string[] {
  const cleaned = path.split('?')[0].trim();
  const normalized = cleaned.startsWith('/') ? cleaned : `/${cleaned}`;
  return normalized
    .split('/')
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
}

export function matchMockEndpoint(
  endpoints: MockEndpoint[],
  method: string,
  subPath: string,
): RouteMatchResult | null {
  const upperMethod = method.toUpperCase() as HttpMethod;
  const candidates = endpoints.filter((ep) => ep.method === upperMethod);
  const targetSegments = splitSegments(subPath);

  let bestMatch: { endpoint: MockEndpoint; params: Record<string, string>; score: number } | null =
    null;

  for (const endpoint of candidates) {
    const patternSegments = splitSegments(endpoint.pathPattern);
    if (patternSegments.length !== targetSegments.length) {
      continue;
    }

    const params: Record<string, string> = {};
    let matched = true;
    let score = 0;

    for (let i = 0; i < patternSegments.length; i++) {
      const patternSeg = patternSegments[i];
      const targetSeg = targetSegments[i];

      if (patternSeg.startsWith(':') && patternSeg.length > 1) {
        const paramName = patternSeg.slice(1);
        params[paramName] = decodeURIComponent(targetSeg);
        score += 1;
      } else if (patternSeg === targetSeg) {
        score += 10;
      } else {
        matched = false;
        break;
      }
    }

    if (matched && (!bestMatch || score > bestMatch.score)) {
      bestMatch = { endpoint, params, score };
    }
  }

  if (!bestMatch) return null;
  return {
    endpoint: bestMatch.endpoint,
    params: bestMatch.params,
  };
}
