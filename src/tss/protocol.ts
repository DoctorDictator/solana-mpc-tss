import type { ThresholdProtocolAdapter } from '../core/types';

export type { ThresholdProtocolAdapter } from '../core/types';

let registeredAdapter: ThresholdProtocolAdapter | null = null;
let mockAdapterEnabled = false;

export function registerThresholdProtocolAdapter(adapter: ThresholdProtocolAdapter): void {
  registeredAdapter = adapter;
}

export function getRegisteredAdapter(): ThresholdProtocolAdapter | null {
  return registeredAdapter;
}

export function clearRegisteredAdapter(): void {
  registeredAdapter = null;
  mockAdapterEnabled = false;
}

export function enableMockThresholdAdapter(): void {
  mockAdapterEnabled = true;
}

export function isMockThresholdAdapterEnabled(): boolean {
  return mockAdapterEnabled;
}

export function requireThresholdAdapter(): ThresholdProtocolAdapter {
  if (registeredAdapter) return registeredAdapter;
  if (mockAdapterEnabled) {
    const { MockThresholdAdapter } = require('./adapters/mock');
    const adapter = MockThresholdAdapter.create();
    registeredAdapter = adapter;
    return adapter;
  }
  const { SDKError } = require('../core/errors');
  throw SDKError.unsupportedThresholdProtocol(
    'No threshold protocol adapter configured. Call registerThresholdProtocolAdapter() or enableMockThresholdAdapter() first.',
  );
}
