import * as nacl from 'tweetnacl';
import type { CryptoProvider, Ed25519Keypair } from '../core/types';
import { ED25519_PUBLIC_KEY_LENGTH, ED25519_SECRET_SEED_LENGTH, validateSecretKey } from '../core/validation';

function naclSecretToKeypair(secretKey: Uint8Array): Ed25519Keypair {
  const kp = nacl.sign.keyPair.fromSecretKey(secretKey);
  return { publicKey: kp.publicKey, secretKey };
}

function naclSeedToKeypair(seed: Uint8Array): Ed25519Keypair {
  const kp = nacl.sign.keyPair.fromSeed(seed);
  return { publicKey: kp.publicKey, secretKey: kp.secretKey };
}

export class NaclCryptoProvider implements CryptoProvider {
  readonly name = 'tweetnacl';

  generateKeypair(): Ed25519Keypair {
    const kp = nacl.sign.keyPair();
    return { publicKey: kp.publicKey, secretKey: kp.secretKey };
  }

  generateKeypairFromSeed(seed: Uint8Array): Ed25519Keypair {
    if (seed.length !== ED25519_SECRET_SEED_LENGTH) {
      const truncated = seed.slice(0, ED25519_SECRET_SEED_LENGTH);
      return naclSeedToKeypair(truncated);
    }
    return naclSeedToKeypair(seed);
  }

  generateKeypairFromSecretKey(secretKey: Uint8Array): Ed25519Keypair {
    validateSecretKey(secretKey);
    if (secretKey.length === ED25519_SECRET_SEED_LENGTH) {
      return naclSeedToKeypair(secretKey);
    }
    return naclSecretToKeypair(secretKey);
  }

  sign(message: Uint8Array, secretKey: Uint8Array): Uint8Array {
    const fullSecret = secretKey.length === ED25519_SECRET_SEED_LENGTH
      ? nacl.sign.keyPair.fromSeed(secretKey).secretKey
      : secretKey;
    return nacl.sign.detached(message, fullSecret);
  }

  verify(message: Uint8Array, signature: Uint8Array, publicKey: Uint8Array): boolean {
    if (publicKey.length !== ED25519_PUBLIC_KEY_LENGTH) return false;
    if (signature.length !== 64) return false;
    return nacl.sign.detached.verify(message, signature, publicKey);
  }
}
