import { Connection, clusterApiUrl, Commitment } from '@solana/web3.js';
import type { SolanaSignerConfig, RetryConfig } from '../core/types';

const DEFAULT_RETRY: RetryConfig = { maxRetries: 3, baseDelayMs: 500 };

export function createConnection(config?: SolanaSignerConfig): Connection {
  const endpoint = config?.endpoint ?? clusterApiUrl('devnet');
  const commitment = (config?.commitment ?? 'confirmed') as Commitment;
  return new Connection(endpoint, {
    commitment,
    ...(config?.timeoutMs ? { confirmTransactionInitialTimeout: config.timeoutMs } : {}),
  });
}

export async function withRetry<T>(
  fn: () => Promise<T>,
  retryConfig: RetryConfig = DEFAULT_RETRY,
): Promise<T> {
  let lastError: unknown;
  for (let attempt = 0; attempt <= retryConfig.maxRetries; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastError = err;
      if (attempt < retryConfig.maxRetries) {
        const delay = retryConfig.baseDelayMs * Math.pow(2, attempt);
        await new Promise(resolve => setTimeout(resolve, delay));
      }
    }
  }
  throw lastError;
}
