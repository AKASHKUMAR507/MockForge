import type { FieldType, RequestSchemaConfig } from '../types.js';

export interface ValidationErrorDetail {
  field: string;
  message: string;
  expected?: string;
  received?: string;
}

export interface ValidationResult {
  valid: boolean;
  details: ValidationErrorDetail[];
}

function getActualType(value: unknown): string {
  if (value === null) return 'null';
  if (Array.isArray(value)) return 'array';
  return typeof value;
}

function matchesExpectedType(value: unknown, expected: FieldType): boolean {
  switch (expected) {
    case 'string':
      return typeof value === 'string';
    case 'number':
      return typeof value === 'number' && Number.isFinite(value);
    case 'boolean':
      return typeof value === 'boolean';
    case 'array':
      return Array.isArray(value);
    case 'object':
      return typeof value === 'object' && value !== null && !Array.isArray(value);
    default:
      return true;
  }
}

export function validateRequestBody(
  body: unknown,
  schema: RequestSchemaConfig | null | undefined,
): ValidationResult {
  if (!schema) {
    return { valid: true, details: [] };
  }

  const hasRules =
    (Array.isArray(schema.required) && schema.required.length > 0) ||
    (schema.types && Object.keys(schema.types).length > 0) ||
    (schema.jsonSchema && Object.keys(schema.jsonSchema).length > 0);

  if (!hasRules) {
    return { valid: true, details: [] };
  }

  if (typeof body !== 'object' || body === null || Array.isArray(body)) {
    return {
      valid: false,
      details: [
        {
          field: '$body',
          message: 'Request body must be a JSON object',
          expected: 'object',
          received: getActualType(body),
        },
      ],
    };
  }

  const record = body as Record<string, unknown>;
  const details: ValidationErrorDetail[] = [];

  const requiredFields = new Set<string>(schema.required ?? []);
  const typeMap: Record<string, FieldType> = { ...(schema.types ?? {}) };

  // Also support standard JSON Schema properties/required if provided
  if (schema.jsonSchema) {
    const js = schema.jsonSchema as {
      required?: unknown;
      properties?: Record<string, { type?: string }>;
    };
    if (Array.isArray(js.required)) {
      for (const reqField of js.required) {
        if (typeof reqField === 'string') {
          requiredFields.add(reqField);
        }
      }
    }
    if (js.properties && typeof js.properties === 'object') {
      for (const [key, prop] of Object.entries(js.properties)) {
        if (
          prop &&
          typeof prop.type === 'string' &&
          ['string', 'number', 'boolean', 'object', 'array'].includes(prop.type) &&
          !(key in typeMap)
        ) {
          typeMap[key] = prop.type as FieldType;
        }
      }
    }
  }

  for (const field of requiredFields) {
    const value = record[field];
    if (value === undefined || value === null || (typeof value === 'string' && value.trim() === '')) {
      details.push({
        field,
        message: `Field '${field}' is required`,
      });
    }
  }

  for (const [field, expectedType] of Object.entries(typeMap)) {
    const value = record[field];
    if (value === undefined) continue;
    if (!matchesExpectedType(value, expectedType)) {
      details.push({
        field,
        message: `Field '${field}' must be of type '${expectedType}'`,
        expected: expectedType,
        received: getActualType(value),
      });
    }
  }

  return {
    valid: details.length === 0,
    details,
  };
}
