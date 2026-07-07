import * as nacl from 'tweetnacl';
import type { CryptoProvider, Ed25519Keypair } from '../core/types';
import { ED25519_PUBLIC_KEY_LENGTH, ED25519_SECRET_SEED_LENGTH, validateSecretKey } from '../core/validation';
import { SDKError } from '../core/errors';

interface WasmModule {
  Keypair: {
    generate(): { public_key(): number[]; secret_key(): number[] };
  };
  sign(message: number[], secret_key: number[]): number[];
  verify?(message: number[], signature: number[], public_key: number[]): boolean;
}

let cachedWasmModule: WasmModule | null = null;
let wasmLoadAttempted = false;

async function loadWasmModule(): Promise<WasmModule> {
  if (cachedWasmModule) return cachedWasmModule;
  if (wasmLoadAttempted) throw SDKError.providerNotFound('WASM');
  wasmLoadAttempted = true;
  try {
    const wasmPath = ['..', 'pkg', 'ed25519_tss_wasm'].join('/');
    const mod: any = await (Function('p', 'return import(p)'))(wasmPath);
    if (typeof mod.default === 'function') {
      await mod.default();
    }
    cachedWasmModule = mod;
    return mod;
  } catch {
    throw SDKError.providerNotFound('WASM');
  }
}

function toBytes(arr: number[]): Uint8Array {
  return new Uint8Array(arr);
}

function fromBytes(bytes: Uint8Array): number[] {
  return Array.from(bytes);
}

export class WasmCryptoProvider implements CryptoProvider {
  readonly name = 'wasm';
  private module: WasmModule;

  private constructor(module: WasmModule) {
    this.module = module;
  }

  static async create(): Promise<WasmCryptoProvider> {
    const mod = await loadWasmModule();
    return new WasmCryptoProvider(mod);
  }

  static async tryCreate(): Promise<WasmCryptoProvider | null> {
    try {
      return await WasmCryptoProvider.create();
    } catch {
      return null;
    }
  }

  generateKeypair(): Ed25519Keypair {
    const kp = this.module.Keypair.generate();
    return {
      publicKey: toBytes(kp.public_key()),
      secretKey: toBytes(kp.secret_key()),
    };
  }

  generateKeypairFromSeed(seed: Uint8Array): Ed25519Keypair {
    const actualSeed = seed.length >= ED25519_SECRET_SEED_LENGTH
      ? seed.slice(0, ED25519_SECRET_SEED_LENGTH)
      : seed;
    const naclKp = nacl.sign.keyPair.fromSeed(actualSeed);
    return { publicKey: naclKp.publicKey, secretKey: actualSeed };
  }

  generateKeypairFromSecretKey(secretKey: Uint8Array): Ed25519Keypair {
    validateSecretKey(secretKey);
    const seed = secretKey.length === ED25519_SECRET_SEED_LENGTH
      ? secretKey
      : secretKey.slice(0, ED25519_SECRET_SEED_LENGTH);
    const naclKp = nacl.sign.keyPair.fromSeed(seed);
    return { publicKey: naclKp.publicKey, secretKey: seed };
  }

  sign(message: Uint8Array, secretKey: Uint8Array): Uint8Array {
    const seed = secretKey.length >= ED25519_SECRET_SEED_LENGTH
      ? secretKey.slice(0, ED25519_SECRET_SEED_LENGTH)
      : secretKey;
    return toBytes(this.module.sign(fromBytes(message), fromBytes(seed)));
  }

  verify(message: Uint8Array, signature: Uint8Array, publicKey: Uint8Array): boolean {
    if (publicKey.length !== ED25519_PUBLIC_KEY_LENGTH) return false;
    if (signature.length !== 64) return false;
    if (typeof this.module.verify === 'function') {
      return this.module.verify(fromBytes(message), fromBytes(signature), fromBytes(publicKey));
    }
    return nacl.sign.detached.verify(message, signature, publicKey);
  }
}
