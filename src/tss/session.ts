import type {
  SigningSessionConfig,
  ParticipantConfig,
  NonceCommitment,
  PartialSignatureOutput,
  CompletedSession,
  ThresholdProtocolAdapter,
  ProtocolSessionContext,
} from '../core/types';
import { SessionState } from '../core/types';
import { validateSigningSessionConfig, validateNonce, validateSignature } from '../core/validation';
import { SDKError, ErrorCode } from '../core/errors';
import { bytesEqual } from '../core/encoding';

interface InternalSession {
  config: SigningSessionConfig;
  state: SessionState;
  context: ProtocolSessionContext | null;
  nonceCommitments: Map<string, Uint8Array>;
  partialSignatures: Map<string, Uint8Array>;
  combinedSignature: Uint8Array | null;
  createdAt: number;
  expiresAt: number | null;
}

class SessionStore {
  private sessions = new Map<string, InternalSession>();

  create(config: SigningSessionConfig): InternalSession {
    validateSigningSessionConfig(config.sessionId, config.participants, config.threshold, config.messageDigest);
    if (this.sessions.has(config.sessionId)) {
      throw new SDKError(ErrorCode.DuplicateSession, `Session already exists: ${config.sessionId}`);
    }
    const now = Date.now();
    const session: InternalSession = {
      config,
      state: SessionState.Created,
      context: null,
      nonceCommitments: new Map(),
      partialSignatures: new Map(),
      combinedSignature: null,
      createdAt: now,
      expiresAt: config.ttlMs ? now + config.ttlMs : null,
    };
    this.sessions.set(config.sessionId, session);
    return session;
  }

  get(sessionId: string): InternalSession {
    const session = this.sessions.get(sessionId);
    if (!session) throw SDKError.sessionNotFound(sessionId);
    this.checkExpiry(session);
    return session;
  }

  updateState(sessionId: string, newState: SessionState): void {
    const session = this.get(sessionId);
    this.checkExpiry(session);
    session.state = newState;
  }

  setContext(sessionId: string, context: ProtocolSessionContext): void {
    const session = this.get(sessionId);
    session.context = context;
  }

  addNonceCommitment(sessionId: string, participantId: string, publicNonce: Uint8Array): void {
    const session = this.get(sessionId);
    validateNonce(publicNonce);
    if (!session.config.participants.some(p => p.participantId === participantId)) {
      throw SDKError.wrongParticipant(participantId);
    }
    if (session.nonceCommitments.has(participantId)) {
      throw new SDKError(ErrorCode.DuplicateNonce, `Nonce already received from participant: ${participantId}`);
    }
    session.nonceCommitments.set(participantId, publicNonce);
  }

  addPartialSignature(sessionId: string, participantId: string, signature: Uint8Array): void {
    const session = this.get(sessionId);
    validateSignature(signature);
    if (!session.config.participants.some(p => p.participantId === participantId)) {
      throw SDKError.wrongParticipant(participantId);
    }
    session.partialSignatures.set(participantId, signature);
  }

  checkExpiry(session: InternalSession): void {
    if (session.expiresAt && Date.now() > session.expiresAt) {
      session.state = SessionState.Expired;
      throw SDKError.sessionExpired(session.config.sessionId);
    }
  }

  remove(sessionId: string): void {
    this.sessions.delete(sessionId);
  }
}

export const sessionStore = new SessionStore();

export async function createSigningSession(
  config: SigningSessionConfig,
  adapter?: ThresholdProtocolAdapter,
): Promise<string> {
  const session = sessionStore.create(config);
  if (adapter) {
    if (!adapter.isAvailable()) {
      throw SDKError.unsupportedThresholdProtocol(adapter.name);
    }
    const context = await adapter.initializeSession(config);
    sessionStore.setContext(config.sessionId, context);
  }
  sessionStore.updateState(config.sessionId, SessionState.AwaitingNonces);
  return config.sessionId;
}

export function addNonceCommitment(
  sessionId: string,
  participantId: string,
  commitment: NonceCommitment,
): void {
  sessionStore.addNonceCommitment(sessionId, participantId, commitment.publicNonce);
}

export function areAllNoncesReceived(sessionId: string): boolean {
  const session = sessionStore.get(sessionId);
  return session.nonceCommitments.size >= session.config.participants.length;
}

export async function createPartialSignature(
  sessionId: string,
  participantId: string,
  signFn: (message: Uint8Array) => Promise<Uint8Array>,
): Promise<Uint8Array> {
  const session = sessionStore.get(sessionId);
  if (session.state !== SessionState.AwaitingNonces && session.state !== SessionState.Ready) {
    throw SDKError.sessionInvalidState(sessionId, 'awaiting_nonces|ready', session.state);
  }
  if (!session.config.participants.some(p => p.participantId === participantId)) {
    throw SDKError.wrongParticipant(participantId);
  }
  const sig = await signFn(session.config.messageDigest);
  sessionStore.addPartialSignature(sessionId, participantId, sig);
  return sig;
}

export function combineSessionSignatures(
  sessionId: string,
  partials: PartialSignatureOutput[],
): CompletedSession {
  const session = sessionStore.get(sessionId);
  if (partials.length < session.config.threshold) {
    throw SDKError.insufficientPartials(session.config.threshold, partials.length);
  }
  for (const p of partials) {
    if (!session.config.participants.some(pp => pp.participantId === p.participantId)) {
      throw SDKError.wrongParticipant(p.participantId);
    }
  }
  const participantIds = session.config.participants.map(p => p.participantId);
  if (session.context) {
    throw SDKError.unsupportedThresholdProtocol(
      'Protocol adapter combine not yet implemented; use basic combine',
    );
  }
  const firstSig = partials[0].signature;
  for (let i = 1; i < partials.length; i++) {
    if (!bytesEqual(partials[i].signature, firstSig)) {
      throw new SDKError(ErrorCode.MessageMismatch, 'Partial signatures do not match in single-key mode');
    }
  }
  session.combinedSignature = firstSig;
  session.state = SessionState.Completed;
  return {
    sessionId,
    signature: firstSig,
    publicKey: session.config.participants[0].publicKey,
  };
}

export function getSessionState(sessionId: string): SessionState {
  return sessionStore.get(sessionId).state;
}

export function removeSession(sessionId: string): void {
  sessionStore.remove(sessionId);
}

export function expireSession(sessionId: string): void {
  const session = sessionStore.get(sessionId);
  session.state = SessionState.Expired;
}
