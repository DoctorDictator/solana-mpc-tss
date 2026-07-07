export enum SessionState {
  Created = 'created',
  AwaitingNonces = 'awaiting_nonces',
  Ready = 'ready',
  Signing = 'signing',
  Completed = 'completed',
  Expired = 'expired',
  Failed = 'failed',
}

export interface SigningSessionConfig {
  sessionId: string;
  participants: ParticipantConfig[];
  threshold: number;
  messageDigest: Uint8Array;
  ttlMs?: number;
}

export interface ParticipantConfig {
  participantId: string;
  publicKey: Uint8Array;
}

export interface NonceCommitment {
  participantId: string;
  publicNonce: Uint8Array;
}

export interface PartialSignatureOutput {
  participantId: string;
  signature: Uint8Array;
}

export interface CompletedSession {
  sessionId: string;
  signature: Uint8Array;
  publicKey: Uint8Array;
}

export interface Ed25519Keypair {
  publicKey: Uint8Array;
  secretKey: Uint8Array;
}

export interface Ed25519SignerOptions {
  provider?: CryptoProvider;
  secretKey?: Uint8Array;
  seed?: Uint8Array;
  preferWasm?: boolean;
}

export interface CryptoProvider {
  readonly name: string;
  generateKeypair(): Ed25519Keypair;
  generateKeypairFromSeed(seed: Uint8Array): Ed25519Keypair;
  generateKeypairFromSecretKey(secretKey: Uint8Array): Ed25519Keypair;
  sign(message: Uint8Array, secretKey: Uint8Array): Uint8Array;
  verify(message: Uint8Array, signature: Uint8Array, publicKey: Uint8Array): boolean;
}

export interface ThresholdProtocolAdapter {
  readonly name: string;
  readonly protocol: string;
  isAvailable(): boolean;
  initializeSession(config: SigningSessionConfig): Promise<ProtocolSessionContext>;
  generateNonce(participantId: string, secretKey: Uint8Array): Promise<{ secretNonce: Uint8Array; publicNonce: Uint8Array }>;
  createPartialSignature(params: PartialSignParams): Promise<Uint8Array>;
  combineSignatures(params: CombineParams): Promise<Uint8Array>;
  verifyPartial(params: VerifyPartialParams): Promise<boolean>;
}

export interface ProtocolSessionContext {
  sessionId: string;
  aggregatedPublicKey: Uint8Array;
  participantIds: string[];
  threshold: number;
}

export interface PartialSignParams {
  sessionId: string;
  participantId: string;
  messageDigest: Uint8Array;
  secretKey: Uint8Array;
  secretNonce: Uint8Array;
  aggregatedNonce: Uint8Array;
  participants: ParticipantConfig[];
}

export interface CombineParams {
  sessionId: string;
  partialSignatures: Map<string, Uint8Array>;
  participants: ParticipantConfig[];
  threshold: number;
}

export interface VerifyPartialParams {
  participantId: string;
  messageDigest: Uint8Array;
  partialSignature: Uint8Array;
  publicNonce: Uint8Array;
  participantPublicKey: Uint8Array;
  aggregatedPublicKey: Uint8Array;
}

export interface SolanaSignerConfig {
  endpoint?: string;
  commitment?: string;
  timeoutMs?: number;
  retryConfig?: RetryConfig;
  connection?: any;
}

export interface RetryConfig {
  maxRetries: number;
  baseDelayMs: number;
}
