// v2 API exports
export {
  Ed25519Signer,
  createEd25519Signer,
  verifySignature,
} from './mpc/signer';
export {
  SolanaSigner,
  createSolanaSigner,
} from './solana/signer';
export {
  createTransferTx,
  buildTransferMessage,
  lamportsToSol,
  solToLamports,
} from './solana/tx';
export type { TransferConfig, SolanaTxResult } from './solana/tx';
export {
  createConnection,
  withRetry,
} from './solana/rpc';
export {
  createSigningSession,
  addNonceCommitment,
  areAllNoncesReceived,
  createPartialSignature,
  combineSessionSignatures,
  getSessionState,
  removeSession,
  expireSession,
} from './tss/session';
export {
  registerThresholdProtocolAdapter,
  getRegisteredAdapter,
  clearRegisteredAdapter,
  enableMockThresholdAdapter,
  isMockThresholdAdapterEnabled,
  requireThresholdAdapter,
} from './tss/protocol';
export { validateThresholdPolicy, meetsThreshold } from './tss/threshold';
export {
  MockThresholdAdapter,
} from './tss/adapters/mock';
export {
  resolveProvider,
  getDefaultProvider,
  setDefaultProvider,
} from './crypto/provider';
export {
  NaclCryptoProvider,
} from './crypto/naclProvider';
export {
  WasmCryptoProvider,
} from './crypto/wasmProvider';
export { KNOWN_TEST_VECTORS } from './crypto/testVectors';
export type { Ed25519TestVector } from './crypto/testVectors';

// Core types & errors - re-exported here for convenience
export {
  SessionState,
} from './core/types';
export type {
  SigningSessionConfig,
  ParticipantConfig,
  NonceCommitment,
  PartialSignatureOutput,
  CompletedSession,
  Ed25519Keypair,
  Ed25519SignerOptions,
  CryptoProvider,
  ThresholdProtocolAdapter,
  ProtocolSessionContext,
  PartialSignParams,
  CombineParams,
  VerifyPartialParams,
} from './core/types';
export {
  SDKError,
  ErrorCode,
  isSDKError,
} from './core/errors';
export {
  validatePublicKey,
  validateSecretKey,
  validateSeed,
  validateNonce,
  validateSignature,
  validateThreshold,
  validateParticipants,
  validateSigningSessionConfig,
} from './core/validation';
export {
  bytesToHex,
  hexToBytes,
  base58Encode,
  base58Decode,
  concatBytes,
  bytesEqual,
} from './core/encoding';

// v1 compat exports
export {
  createMPCSigner,
  createMPCSignerFromSecretKey,
  MPCKeypair,
  TSSWallet,
  TSSSigningService,
  TSSCli,
} from './compat/wrappers';
export type {
  MPCSigner,
  SolanaNetwork,
  TSSKeypair,
  PartialSignature,
  AggregateWallet,
  AggSignStepOneData,
  AggSignStepTwoData,
  TSSTransactionDetails,
  CompleteSignature,
} from './compat/wrappers';

// Re-exported from Solana SDK for convenience
export { PublicKey, Connection, clusterApiUrl } from '@solana/web3.js';
