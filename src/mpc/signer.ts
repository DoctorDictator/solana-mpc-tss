import type { CryptoProvider, Ed25519Keypair, Ed25519SignerOptions } from '../core/types';
import { getDefaultProvider, createProvider } from '../crypto/provider';
import { validatePublicKey, validateSecretKey } from '../core/validation';
import { SDKError, ErrorCode } from '../core/errors';

export class Ed25519Signer {
  public readonly publicKey: Uint8Array;
  private readonly provider: CryptoProvider;
  private readonly secretKey: Uint8Array;

  protected constructor(publicKey: Uint8Array, secretKey: Uint8Array, provider: CryptoProvider) {
    this.publicKey = publicKey;
    this.secretKey = secretKey;
    this.provider = provider;
  }

  static async create(options?: Ed25519SignerOptions): Promise<Ed25519Signer> {
    const provider = await createProvider(options);
    if (options?.secretKey) {
      return Ed25519Signer.fromSecretKey(options.secretKey, provider);
    }
    if (options?.seed) {
      return Ed25519Signer.fromSeed(options.seed, provider);
    }
    const kp = provider.generateKeypair();
    return new Ed25519Signer(kp.publicKey, kp.secretKey, provider);
  }

  static async fromSecretKey(secretKey: Uint8Array, provider?: CryptoProvider): Promise<Ed25519Signer> {
    const p = provider ?? getDefaultProvider();
    validateSecretKey(secretKey);
    const kp = p.generateKeypairFromSecretKey(secretKey);
    return new Ed25519Signer(kp.publicKey, kp.secretKey, p);
  }

  static async fromSeed(seed: Uint8Array, provider?: CryptoProvider): Promise<Ed25519Signer> {
    const p = provider ?? getDefaultProvider();
    const kp = p.generateKeypairFromSeed(seed);
    return new Ed25519Signer(kp.publicKey, kp.secretKey, p);
  }

  async sign(message: Uint8Array): Promise<Uint8Array> {
    try {
      return this.provider.sign(message, this.secretKey);
    } catch (err) {
      throw new SDKError(ErrorCode.SigningFailed, err instanceof Error ? err.message : 'Unknown signing error');
    }
  }

  verify(message: Uint8Array, signature: Uint8Array): boolean {
    return this.provider.verify(message, signature, this.publicKey);
  }

  static verifySignature(
    publicKey: Uint8Array,
    message: Uint8Array,
    signature: Uint8Array,
    provider?: CryptoProvider,
  ): boolean {
    validatePublicKey(publicKey);
    const p = provider ?? getDefaultProvider();
    return p.verify(message, signature, publicKey);
  }

  getSecretKey(): Uint8Array {
    return new Uint8Array(this.secretKey);
  }
}

export async function createEd25519Signer(options?: Ed25519SignerOptions): Promise<Ed25519Signer> {
  return Ed25519Signer.create(options);
}

export function verifySignature(
  publicKey: Uint8Array,
  message: Uint8Array,
  signature: Uint8Array,
  provider?: CryptoProvider,
): boolean {
  return Ed25519Signer.verifySignature(publicKey, message, signature, provider);
}
