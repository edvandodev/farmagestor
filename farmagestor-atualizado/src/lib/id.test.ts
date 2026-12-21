import test from 'node:test';
import assert from 'node:assert/strict';
import { createId } from './id';

test('createId gera IDs com prefixo sem depender da Web Crypto', () => {
  const cryptoDescriptor = Object.getOwnPropertyDescriptor(globalThis, 'crypto');
  Object.defineProperty(globalThis, 'crypto', { configurable: true, value: undefined });

  try {
    const first = createId('produto');
    const second = createId('produto');
    assert.match(first, /^produto_[a-z0-9]+_[a-z0-9]+$/);
    assert.notEqual(first, second);
  } finally {
    if (cryptoDescriptor) Object.defineProperty(globalThis, 'crypto', cryptoDescriptor);
    else Reflect.deleteProperty(globalThis, 'crypto');
  }
});

test('createId usa getRandomValues quando randomUUID não está disponível', () => {
  const cryptoDescriptor = Object.getOwnPropertyDescriptor(globalThis, 'crypto');
  Object.defineProperty(globalThis, 'crypto', {
    configurable: true,
    value: { getRandomValues: (bytes: Uint8Array) => bytes.fill(7) },
  });

  try {
    assert.equal(createId('lote'), `lote_${'07'.repeat(16)}`);
  } finally {
    if (cryptoDescriptor) Object.defineProperty(globalThis, 'crypto', cryptoDescriptor);
    else Reflect.deleteProperty(globalThis, 'crypto');
  }
});

test('createId sobrevive a falhas dos métodos de Web Crypto', () => {
  const cryptoDescriptor = Object.getOwnPropertyDescriptor(globalThis, 'crypto');
  Object.defineProperty(globalThis, 'crypto', {
    configurable: true,
    value: {
      randomUUID: () => { throw new Error('indisponível'); },
      getRandomValues: () => { throw new Error('indisponível'); },
    },
  });

  try {
    assert.match(createId('mov'), /^mov_[a-z0-9]+_[a-z0-9]+$/);
  } finally {
    if (cryptoDescriptor) Object.defineProperty(globalThis, 'crypto', cryptoDescriptor);
    else Reflect.deleteProperty(globalThis, 'crypto');
  }
});