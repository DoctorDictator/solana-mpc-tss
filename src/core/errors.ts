export enum ErrorCode {
  InvalidKeyLength = 'INVALID_KEY_LENGTH',
  InvalidPublicKey = 'INVALID_PUBLIC_KEY',
  InvalidNonce = 'INVALID_NONCE',
  InvalidSignature = 'INVALID_SIGNATURE',
  DuplicateParticipant = 'DUPLICATE_PARTICIPANT',
  DuplicateSession = 'DUPLICATE_SESSION',
  DuplicateNonce = 'DUPLICATE_NONCE',
  ThresholdOutOfBounds = 'THRESHOLD_OUT_OF_BOUNDS',
  SessionNotFound = 'SESSION_NOT_FOUND',
  SessionExpired = 'SESSION_EXPIRED',
  SessionInvalidState = 'SESSION_INVALID_STATE',
  MessageMismatch = 'MESSAGE_MISMATCH',
  InsufficientPartials = 'INSUFFICIENT_PARTIALS',
  WrongParticipant = 'WRONG_PARTICIPANT',
  UnsupportedThresholdProtocol = 'UNSUPPORTED_THRESHOLD_PROTOCOL',
  InvalidSeed = 'INVALID_SEED',
  InvalidSessionId = 'INVALID_SESSION_ID',
  InvalidMessageDigest = 'INVALID_MESSAGE_DIGEST',
  SigningFailed = 'SIGNING_FAILED',
  VerificationFailed = 'VERIFICATION_FAILED',
  ProviderNotFound = 'PROVIDER_NOT_FOUND',
  InternalError = 'INTERNAL_ERROR',
}

export class SDKError extends Error {
  public readonly code: ErrorCode;

  constructor(code: ErrorCode, message?: string) {
    super(message ?? code);
    this.name = 'SDKError';
    this.code = code;
  }

  static invalidKeyLength(expected: number, actual: number): SDKError {
    return new SDKError(ErrorCode.InvalidKeyLength, `Expected key of length ${expected}, got ${actual}`);
  }

  static invalidPublicKey(detail?: string): SDKError {
    return new SDKError(ErrorCode.InvalidPublicKey, detail ?? 'Public key is invalid');
  }

  static invalidNonce(detail?: string): SDKError {
    return new SDKError(ErrorCode.InvalidNonce, detail ?? 'Nonce is invalid');
  }

  static duplicateParticipant(id: string): SDKError {
    return new SDKError(ErrorCode.DuplicateParticipant, `Duplicate participant: ${id}`);
  }

  static thresholdOutOfBounds(threshold: number, participantCount: number): SDKError {
    return new SDKError(ErrorCode.ThresholdOutOfBounds, `Threshold ${threshold} is not in [1, ${participantCount}]`);
  }

  static sessionNotFound(id: string): SDKError {
    return new SDKError(ErrorCode.SessionNotFound, `Session not found: ${id}`);
  }

  static sessionExpired(id: string): SDKError {
    return new SDKError(ErrorCode.SessionExpired, `Session expired: ${id}`);
  }

  static sessionInvalidState(id: string, expected: string, actual: string): SDKError {
    return new SDKError(ErrorCode.SessionInvalidState, `Session ${id} expected state ${expected}, got ${actual}`);
  }

  static messageMismatch(): SDKError {
    return new SDKError(ErrorCode.MessageMismatch, 'Message digest does not match session');
  }

  static insufficientPartials(threshold: number, actual: number): SDKError {
    return new SDKError(ErrorCode.InsufficientPartials, `Need ${threshold} partial signatures, got ${actual}`);
  }

  static wrongParticipant(id: string): SDKError {
    return new SDKError(ErrorCode.WrongParticipant, `Participant ${id} is not in this session`);
  }

  static unsupportedThresholdProtocol(protocol?: string): SDKError {
    return new SDKError(ErrorCode.UnsupportedThresholdProtocol, protocol ? `Protocol not supported: ${protocol}` : 'No threshold protocol adapter configured');
  }

  static invalidSeed(detail?: string): SDKError {
    return new SDKError(ErrorCode.InvalidSeed, detail ?? 'Invalid seed');
  }

  static verificationFailed(detail?: string): SDKError {
    return new SDKError(ErrorCode.VerificationFailed, detail ?? 'Signature verification failed');
  }

  static providerNotFound(name?: string): SDKError {
    return new SDKError(ErrorCode.ProviderNotFound, name ? `Provider not found: ${name}` : 'No crypto provider available');
  }
}

export function isSDKError(error: unknown): error is SDKError {
  return error instanceof SDKError;
}
