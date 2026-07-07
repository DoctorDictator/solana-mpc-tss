import { SDKError, ErrorCode } from './errors';
import type { ParticipantConfig } from './types';

export const ED25519_PUBLIC_KEY_LENGTH = 32;
export const ED25519_SECRET_SEED_LENGTH = 32;
export const ED25519_EXPANDED_SECRET_LENGTH = 64;
export const ED25519_SIGNATURE_LENGTH = 64;
export const ED25519_NONCE_LENGTH = 32;

export function validatePublicKey(key: Uint8Array): void {
  if (key.length !== ED25519_PUBLIC_KEY_LENGTH) {
    throw SDKError.invalidPublicKey(`Expected ${ED25519_PUBLIC_KEY_LENGTH} bytes, got ${key.length}`);
  }
}

export function validateSecretKey(key: Uint8Array): void {
  if (key.length !== ED25519_SECRET_SEED_LENGTH && key.length !== ED25519_EXPANDED_SECRET_LENGTH) {
    throw SDKError.invalidKeyLength(ED25519_SECRET_SEED_LENGTH, key.length);
  }
}

export function validateSeed(seed: Uint8Array): void {
  if (seed.length !== ED25519_SECRET_SEED_LENGTH) {
    throw SDKError.invalidSeed(`Expected ${ED25519_SECRET_SEED_LENGTH} bytes, got ${seed.length}`);
  }
}

export function validateNonce(nonce: Uint8Array): void {
  if (nonce.length !== ED25519_NONCE_LENGTH) {
    throw SDKError.invalidNonce(`Expected ${ED25519_NONCE_LENGTH} bytes, got ${nonce.length}`);
  }
}

export function validateSignature(sig: Uint8Array): void {
  if (sig.length !== ED25519_SIGNATURE_LENGTH) {
    throw SDKError.invalidKeyLength(ED25519_SIGNATURE_LENGTH, sig.length);
  }
}

export function validateThreshold(threshold: number, participantCount: number): void {
  if (!Number.isInteger(threshold) || threshold < 1 || threshold > participantCount) {
    throw SDKError.thresholdOutOfBounds(threshold, participantCount);
  }
}

export function validateParticipants(participants: ParticipantConfig[]): void {
  const seen = new Set<string>();
  for (const p of participants) {
    validatePublicKey(p.publicKey);
    if (seen.has(p.participantId)) {
      throw SDKError.duplicateParticipant(p.participantId);
    }
    seen.add(p.participantId);
  }
}

export function validateSigningSessionConfig(
  sessionId: string,
  participants: ParticipantConfig[],
  threshold: number,
  messageDigest: Uint8Array,
): void {
  if (!sessionId || sessionId.trim().length === 0) {
    throw new SDKError(ErrorCode.InvalidSessionId, 'Session ID must be a non-empty string');
  }
  if (messageDigest.length === 0) {
    throw new SDKError(ErrorCode.InvalidMessageDigest, 'Message digest must not be empty');
  }
  validateParticipants(participants);
  validateThreshold(threshold, participants.length);
}
