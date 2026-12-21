export function createId(prefix?: string): string {
  const start = prefix ? `${prefix}_` : '';

  try {
    if (typeof globalThis.crypto?.randomUUID === 'function') return `${start}${globalThis.crypto.randomUUID()}`;

    if (typeof globalThis.crypto?.getRandomValues === 'function') {
      const bytes = globalThis.crypto.getRandomValues(new Uint8Array(16));
      const randomPart = Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('');
      return `${start}${randomPart}`;
    }
  } catch {
    // Fall through to a runtime-independent ID.
  }

  const timestamp = Date.now().toString(36);
  const randomPart = `${Math.random().toString(36).slice(2)}${Math.random().toString(36).slice(2)}`;
  return `${start}${timestamp}_${randomPart}`;
}