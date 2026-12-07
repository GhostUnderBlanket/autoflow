import type { Flow } from '../types/flow';

/** 128 random bits as hex. Callers send it in the X-Autoflow-Token header. */
export function newWebhookToken(): string {
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), b => b.toString(16).padStart(2, '0')).join('');
}

/** Gives every webhook trigger without a token a fresh one. Returns the same object if nothing changed. */
export function withWebhookTokens(flow: Flow): Flow {
  let changed = false;
  const nodes = flow.nodes.map(n => {
    const d = (n.data ?? {}) as { mode?: string; webhookToken?: string };
    if (n.type !== 'trigger' || d.mode !== 'webhook' || d.webhookToken) return n;
    changed = true;
    return { ...n, data: { ...n.data, webhookToken: newWebhookToken() } };
  });
  return changed ? { ...flow, nodes } : flow;
}
