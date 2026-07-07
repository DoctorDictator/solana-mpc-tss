import { Connection, PublicKey, clusterApiUrl, Keypair } from '@solana/web3.js';
import { TSSCli, TSSWallet, TSSSigningService } from '../src/compat/wrappers';
import type { SolanaNetwork, TSSTransactionDetails, PartialSignature, AggregateWallet } from '../src/compat/wrappers';
import {
  createSigningSession,
  createPartialSignature,
  combineSessionSignatures,
  getSessionState,
  removeSession,
} from '../src/tss/session';
import { SessionState } from '../src/core/types';
import { SDKError, ErrorCode } from '../src/core/errors';
import { Ed25519Signer, createEd25519Signer, verifySignature } from '../src/mpc/signer';
import { createSolanaSigner } from '../src/solana/signer';
import { getDefaultProvider } from '../src/crypto/provider';
import {
  enableMockThresholdAdapter,
  isMockThresholdAdapterEnabled,
  clearRegisteredAdapter,
  requireThresholdAdapter,
} from '../src/tss/protocol';

const mockBlockhash = '11111111111111111111111111111111';
jest.mock('@solana/web3.js', () => {
  class MockPublicKey {
    private bytes: Uint8Array;
    constructor(value: string | Uint8Array) {
      if (typeof value === 'string') {
        this.bytes = new Uint8Array(32);
      } else {
        this.bytes = value;
      }
    }
    toBytes(): Uint8Array { return this.bytes; }
    toBase58(): string { return mockBlockhash; }
    equals(other: MockPublicKey): boolean { return false; }
  }
  return {
    PublicKey: MockPublicKey,
    Keypair: {
      generate: jest.fn().mockReturnValue({
        publicKey: new MockPublicKey('11111111111111111111111111111111'),
        secretKey: new Uint8Array(64),
      }),
    },
    Connection: jest.fn().mockImplementation(() => ({
      getLatestBlockhash: jest.fn().mockResolvedValue({ blockhash: mockBlockhash, lastValidBlockHeight: 100000000 }),
      getBalance: jest.fn().mockResolvedValue(2000000000),
      requestAirdrop: jest.fn().mockResolvedValue(mockBlockhash),
      confirmTransaction: jest.fn().mockResolvedValue({ value: { err: null } }),
      sendRawTransaction: jest.fn().mockResolvedValue(mockBlockhash),
      sendTransaction: jest.fn().mockResolvedValue(mockBlockhash),
    })),
    clusterApiUrl: jest.fn().mockReturnValue('https://api.devnet.solana.com'),
    SystemProgram: {
      transfer: jest.fn().mockReturnValue({ programId: new MockPublicKey('11111111111111111111111111111111'), keys: [], data: Buffer.alloc(0) }),
    },
    Transaction: jest.fn().mockImplementation(() => ({
      add: jest.fn().mockReturnThis(),
      serializeMessage: jest.fn().mockReturnValue(new Uint8Array(64)),
      addSignature: jest.fn().mockReturnThis(),
      serialize: jest.fn().mockReturnValue(new Uint8Array(128)),
      signatures: [],
      feePayer: null,
      recentBlockhash: '',
      instructions: [],
    })),
    TransactionInstruction: jest.fn().mockImplementation(() => ({})),
    LAMPORTS_PER_SOL: 1000000000,
  };
});

describe('TSS Functionality', () => {
  let cli: TSSCli;
  let wallet: TSSWallet;
  let signingService: TSSSigningService;
  let connection: Connection;

  beforeAll(() => {
    connection = new Connection(clusterApiUrl('devnet'), 'confirmed');
    cli = new TSSCli('devnet');
    wallet = new TSSWallet('devnet');
    signingService = new TSSSigningService(connection);
    enableMockThresholdAdapter();
  });

  afterAll(() => {
    clearRegisteredAdapter();
  });

  afterEach(() => {
    cli.switchNetwork('devnet');
  });

  describe('TSSCli - Core Functions', () => {
    it('should generate a keypair', async () => {
      const result = await cli.generate();
      expect(result).toBeDefined();
      expect(result.publicKey).toBeDefined();
      expect(result.secretKey).toBeDefined();
      expect(typeof result.publicKey).toBe('string');
      expect(typeof result.secretKey).toBe('string');
    });

    it('should check balance', async () => {
      const balance = await cli.balance('11111111111111111111111111111111');
      expect(typeof balance).toBe('number');
      expect(balance).toBe(2);
    });

    it('should aggregate multiple keys', () => {
      const keys = ['11111111111111111111111111111111', '11111111111111111111111111111112', '11111111111111111111111111111113'];
      const result = cli.aggregateKeys(keys, 2);
      expect(result.aggregatedPublicKey).toBeDefined();
      expect(result.participantKeys).toHaveLength(3);
      expect(result.threshold).toBe(2);
    });

    it('should get recent blockhash', async () => {
      const blockhash = await cli.recentBlockHash();
      expect(blockhash).toBe(mockBlockhash);
    });

    it('should switch networks', () => {
      expect(cli.getCurrentNetwork()).toBe('devnet');
      cli.switchNetwork('testnet');
      expect(cli.getCurrentNetwork()).toBe('testnet');
      cli.switchNetwork('devnet');
    });

    it('should request airdrop', async () => {
      const sig = await cli.airdrop('11111111111111111111111111111111', 1);
      expect(typeof sig).toBe('string');
    });
  });

  describe('TSSWallet - Wallet Management', () => {
    it('should generate TSS keypairs', async () => {
      const kp = await wallet.generateKeypair();
      expect(kp.publicKey).toBeInstanceOf(PublicKey);
      expect(kp.secretKey).toBeInstanceOf(Uint8Array);
    });

    it('should format balance', () => {
      expect(TSSWallet.formatBalance(1000000000)).toBe('1.000000000 SOL');
    });

    it('should aggregate keys', () => {
      const keys = [new PublicKey('11111111111111111111111111111111'), new PublicKey('11111111111111111111111111111112')];
      const result = wallet.aggregateKeys(keys, 2);
      expect(result.aggregatedPublicKey).toBeInstanceOf(PublicKey);
      expect(result.participantKeys).toHaveLength(2);
      expect(result.threshold).toBe(2);
    });
  });

  describe('TSSSigningService', () => {
    let participantSecret: Uint8Array;
    let testTransaction: TSSTransactionDetails;

    beforeEach(() => {
      participantSecret = new Uint8Array(64).fill(42);
      testTransaction = {
        amount: 1000000, to: new PublicKey('11111111111111111111111111111111'),
        from: new PublicKey('11111111111111111111111111111111'),
        network: 'devnet' as SolanaNetwork, memo: 'Test', recentBlockhash: mockBlockhash,
      };
    });

    it('should perform step one', async () => {
      const result = await signingService.aggregateSignStepOne(participantSecret, testTransaction);
      expect(result.secretNonce).toBeInstanceOf(Uint8Array);
      expect(result.publicNonce).toBeInstanceOf(Uint8Array);
      expect(result.participantKey).toBeInstanceOf(PublicKey);
    });

    it('should perform step two', async () => {
      const step1 = await signingService.aggregateSignStepOne(participantSecret, testTransaction);
      const step2 = await signingService.aggregateSignStepTwo(step1, participantSecret, testTransaction, [step1.publicNonce]);
      expect(step2.partialSignature).toBeInstanceOf(Uint8Array);
    });

    it('should verify partial signatures', () => {
      const testSig: PartialSignature = {
        signer: new PublicKey('11111111111111111111111111111111'),
        signature: new Uint8Array(64), nonce: new Uint8Array(32),
      };
      expect(typeof signingService.verifyPartialSignature(testSig, new Uint8Array([1, 2, 3]))).toBe('boolean');
    });

    it('should handle insufficient signatures', async () => {
      const aggWallet: AggregateWallet = {
        aggregatedPublicKey: new PublicKey('11111111111111111111111111111111'),
        participantKeys: [new PublicKey('11111111111111111111111111111111')], threshold: 2,
      };
      const partials: PartialSignature[] = [{ signer: new PublicKey('11111111111111111111111111111111'), signature: new Uint8Array(64), nonce: new Uint8Array(32) }];
      await expect(signingService.aggregateSignaturesAndBroadcast(partials, testTransaction, aggWallet)).rejects.toThrow();
    });
  });

  describe('v2 API - standalone functions', () => {
    it('createEd25519Signer should create a signer', async () => {
      const signer = await createEd25519Signer();
      expect(signer.publicKey).toBeDefined();
      expect(signer.publicKey.length).toBe(32);
    });

    it('createEd25519Signer from seed', async () => {
      const seed = new Uint8Array(32).fill(99);
      const signer = await createEd25519Signer({ seed });
      const signer2 = await createEd25519Signer({ seed });
      const msg = new Uint8Array([1, 2, 3]);
      const sig1 = await signer.sign(msg);
      const sig2 = await signer2.sign(msg);
      expect(sig1).toEqual(sig2);
    });

    it('verifySignature standalone function', async () => {
      const signer = await createEd25519Signer();
      const msg = new Uint8Array([4, 5, 6]);
      const sig = await signer.sign(msg);
      expect(verifySignature(signer.publicKey, msg, sig)).toBe(true);
      expect(verifySignature(signer.publicKey, new Uint8Array([9, 9, 9]), sig)).toBe(false);
    });

    it('createSolanaSigner should wrap Ed25519Signer', async () => {
      const signer = await createEd25519Signer();
      const solSigner = await createSolanaSigner(signer);
      expect(solSigner.publicKey).toBeDefined();
      expect(solSigner.publicKey.toBytes()).toEqual(signer.publicKey);
    });
  });

  describe('Mock adapter safety', () => {
    it('requireThresholdAdapter throws when no adapter configured', () => {
      clearRegisteredAdapter();
      expect(() => requireThresholdAdapter()).toThrow(SDKError);
      enableMockThresholdAdapter();
    });

    it('requireThresholdAdapter works after enableMockThresholdAdapter', () => {
      enableMockThresholdAdapter();
      const adapter = requireThresholdAdapter();
      expect(adapter.isAvailable()).toBe(true);
      expect(adapter.protocol).toContain('mock');
    });

    it('TSSSigningService throws if no adapter configured', async () => {
      clearRegisteredAdapter();
      const localService = new TSSSigningService(connection);
      const sk = new Uint8Array(64).fill(1);
      const td: TSSTransactionDetails = {
        amount: 1000, to: new PublicKey('11111111111111111111111111111111'),
        from: new PublicKey('11111111111111111111111111111111'),
        network: 'devnet', recentBlockhash: mockBlockhash,
      };
      await expect(localService.aggregateSignStepOne(sk, td)).rejects.toThrow(SDKError);
      enableMockThresholdAdapter();
    });
  });

  describe('CLI Integration', () => {
    it('should print help', () => {
      const help = TSSCli.printHelp();
      expect(help).toContain('Solana TSS CLI');
      expect(help).toContain('generate');
    });

    it('should format balance', () => {
      expect(TSSCli.formatBalance(1.5)).toBe('1.500000000 SOL');
    });
  });

  describe('v2 Session Management', () => {
    it('should create a signing session', async () => {
      const sid = await createSigningSession({
        sessionId: 'test-session-1',
        participants: [
          { participantId: 'alice', publicKey: new Uint8Array(32).fill(1) },
          { participantId: 'bob', publicKey: new Uint8Array(32).fill(2) },
        ],
        threshold: 2,
        messageDigest: new Uint8Array([1, 2, 3, 4]),
      });
      expect(sid).toBe('test-session-1');
      expect(getSessionState(sid)).toBe(SessionState.AwaitingNonces);
    });

    it('should reject duplicate participants', async () => {
      await expect(createSigningSession({
        sessionId: 'test-dup',
        participants: [
          { participantId: 'alice', publicKey: new Uint8Array(32).fill(1) },
          { participantId: 'alice', publicKey: new Uint8Array(32).fill(2) },
        ],
        threshold: 2, messageDigest: new Uint8Array([1, 2, 3]),
      })).rejects.toThrow(SDKError);
    });

    it('should reject invalid threshold', async () => {
      await expect(createSigningSession({
        sessionId: 'test-thr',
        participants: [{ participantId: 'alice', publicKey: new Uint8Array(32).fill(1) }],
        threshold: 5, messageDigest: new Uint8Array([1, 2, 3]),
      })).rejects.toThrow(SDKError);
    });

    it('should accept nonce commitments and combine signatures', async () => {
      const sid = await createSigningSession({
        sessionId: 'test-combine',
        participants: [
          { participantId: 'a', publicKey: new Uint8Array(32).fill(1) },
          { participantId: 'b', publicKey: new Uint8Array(32).fill(2) },
        ],
        threshold: 2, messageDigest: new Uint8Array([1, 2, 3]),
      });
      const signer = await Ed25519Signer.create();
      const s1 = await createPartialSignature(sid, 'a', m => signer.sign(m));
      const s2 = await createPartialSignature(sid, 'b', m => signer.sign(m));
      const result = combineSessionSignatures(sid, [
        { participantId: 'a', signature: s1 },
        { participantId: 'b', signature: s2 },
      ]);
      expect(result.signature.length).toBe(64);
      removeSession(sid);
    });
  });
});
