import { EventEmitter } from 'node:events';
import type { RequestLog } from '../types.js';

export interface GraphqlTriggerEvent {
  topic: string;
  payload: unknown;
  emittedAt: string;
}

class MockForgeEventBus {
  private emitter = new EventEmitter();

  constructor() {
    this.emitter.setMaxListeners(500);
  }

  emitLog(slug: string, log: RequestLog): void {
    this.emitter.emit(`log:${slug}`, log);
  }

  subscribeLogs(slug: string, listener: (log: RequestLog) => void): () => void {
    const channel = `log:${slug}`;
    this.emitter.on(channel, listener);
    return () => {
      this.emitter.off(channel, listener);
    };
  }

  emitGraphqlEvent(slug: string, topic: string, payload: unknown): GraphqlTriggerEvent {
    const event: GraphqlTriggerEvent = {
      topic,
      payload,
      emittedAt: new Date().toISOString(),
    };
    this.emitter.emit(`gql:${slug}:${topic}`, event);
    this.emitter.emit(`gql:${slug}:*`, event);
    return event;
  }

  async *subscribeGraphqlTopic(
    slug: string,
    topic: string,
    signal?: AbortSignal,
  ): AsyncGenerator<GraphqlTriggerEvent> {
    const queue: GraphqlTriggerEvent[] = [];
    let resolveNext: ((value: IteratorResult<GraphqlTriggerEvent>) => void) | null = null;
    let closed = false;

    const handler = (event: GraphqlTriggerEvent) => {
      if (closed) return;
      if (resolveNext) {
        const res = resolveNext;
        resolveNext = null;
        res({ value: event, done: false });
      } else {
        queue.push(event);
      }
    };

    const specificChannel = `gql:${slug}:${topic}`;
    const wildcardChannel = `gql:${slug}:*`;
    this.emitter.on(specificChannel, handler);
    this.emitter.on(wildcardChannel, (event: GraphqlTriggerEvent) => {
      if (event.topic === topic || topic === '*') {
        handler(event);
      }
    });

    const onAbort = () => {
      closed = true;
      if (resolveNext) {
        const res = resolveNext;
        resolveNext = null;
        res({ value: undefined as unknown as GraphqlTriggerEvent, done: true });
      }
    };

    if (signal) {
      if (signal.aborted) onAbort();
      signal.addEventListener('abort', onAbort, { once: true });
    }

    try {
      while (!closed) {
        if (queue.length > 0) {
          yield queue.shift()!;
        } else {
          const next = await new Promise<IteratorResult<GraphqlTriggerEvent>>((resolve) => {
            resolveNext = resolve;
          });
          if (next.done) break;
          yield next.value;
        }
      }
    } finally {
      closed = true;
      this.emitter.off(specificChannel, handler);
      if (signal) {
        signal.removeEventListener('abort', onAbort);
      }
    }
  }
}

export const eventBus = new MockForgeEventBus();
