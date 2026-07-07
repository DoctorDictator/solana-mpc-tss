import type { CryptoProvider } from '../core/types';
import { NaclCryptoProvider } from './naclProvider';
import { WasmCryptoProvider } from './wasmProvider';
import { SDKError } from '../core/errors';

let defaultProvider: CryptoProvider | null = null;

export async function resolveProvider(preferWasm?: boolean): Promise<CryptoProvider> {
  if (defaultProvider) return defaultProvider;

  if (preferWasm !== false) {
    const wasm = await WasmCryptoProvider.tryCreate();
    if (wasm) {
      defaultProvider = wasm;
      return wasm;
    }
  }
  defaultProvider = new NaclCryptoProvider();
  return defaultProvider;
}

export function getDefaultProvider(): CryptoProvider {
  if (!defaultProvider) {
    defaultProvider = new NaclCryptoProvider();
  }
  return defaultProvider;
}

export function setDefaultProvider(provider: CryptoProvider): void {
  defaultProvider = provider;
}

export function createProvider(options?: { provider?: CryptoProvider; preferWasm?: boolean }): Promise<CryptoProvider> {
  if (options?.provider) return Promise.resolve(options.provider);
  return resolveProvider(options?.preferWasm);
}
