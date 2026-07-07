import { Connection, PublicKey, clusterApiUrl } from '@solana/web3.js';
import { createMPCSigner, MPCKeypair } from '../src/compat/wrappers';
import { createTransferTx } from '../src/solana/tx';
import { Ed25519Signer, createEd25519Signer, verifySignature } from '../src/mpc/signer';
import { createSolanaSigner } from '../src/solana/signer';
import { NACL_TEST_VECTORS } from '../src/crypto/testVectors';
import { getDefaultProvider } from '../src/crypto/provider';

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
    Connection: jest.fn().mockImplementation(() => ({
      getLatestBlockhash: jest.fn().mockResolvedValue({
        blockhash: mockBlockhash,
        lastValidBlockHeight: 100000000
      }),
      getBalance: jest.fn().mockResolvedValue(1000000000),
      sendRawTransaction: jest.fn().mockResolvedValue('sig'),
      sendTransaction: jest.fn().mockResolvedValue(mockBlockhash),
      confirmTransaction: jest.fn().mockResolvedValue({ value: { err: null } }),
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
      signatures: [] as any[],
      feePayer: null as any,
      recentBlockhash: '',
      instructions: [],
    })),
    TransactionInstruction: jest.fn().mockImplementation(() => ({})),
    LAMPORTS_PER_SOL: 1000000000,
  };
});

describe('MPC Signing Library', () => {
  let connection: Connection;

  beforeAll(() => {
    connection = new Connection(clusterApiUrl('devnet'), 'confirmed');
  });

  describe('Ed25519Signer (v2 API)', () => {
    it('should create a signer with random keypair', async () => {
      const signer = await Ed25519Signer.create();
      expect(signer.publicKey).toBeDefined();
      expect(signer.publicKey.length).toBe(32);
    });

    it('should sign and verify messages', async () => {
      const signer = await Ed25519Signer.create();
      const message = new Uint8Array([1, 2, 3, 4, 5]);
      const signature = await signer.sign(message);
      expect(signature.length).toBe(64);
      const isValid = signer.verify(message, signature);
      expect(isValid).toBe(true);
    });

    it('should reject modified messages', async () => {
      const signer = await Ed25519Signer.create();
      const message = new Uint8Array([1, 2, 3, 4, 5]);
      const signature = await signer.sign(message);
      const tampered = new Uint8Array([1, 2, 3, 4, 6]);
      expect(signer.verify(tampered, signature)).toBe(false);
    });

    it('should produce deterministic signatures', async () => {
      const seed = new Uint8Array(32).fill(42);
      const signer1 = await Ed25519Signer.create({ seed });
      const signer2 = await Ed25519Signer.create({ seed });
      const message = new Uint8Array([0x72]);
      const sig1 = await signer1.sign(message);
      const sig2 = await signer2.sign(message);
      expect(sig1).toEqual(sig2);
    });

    it('should pass known tweetnacl test vectors', () => {
      const provider = getDefaultProvider();
      for (const vector of NACL_TEST_VECTORS) {
        const sig = provider.sign(vector.message, vector.seed);
        expect(sig).toEqual(vector.signature);
        const isValid = provider.verify(vector.message, sig, vector.publicKey);
        expect(isValid).toBe(true);
      }
    });
  });

  describe('v2 standalone API', () => {
    it('createEd25519Signer should work', async () => {
      const signer = await createEd25519Signer();
      expect(signer.publicKey.length).toBe(32);
      const msg = new Uint8Array([1, 2, 3]);
      const sig = await signer.sign(msg);
      expect(sig.length).toBe(64);
    });

    it('verifySignature standalone should work', async () => {
      const signer = await createEd25519Signer();
      const msg = new Uint8Array([4, 5, 6]);
      const sig = await signer.sign(msg);
      expect(verifySignature(signer.publicKey, msg, sig)).toBe(true);
      expect(verifySignature(signer.publicKey, new Uint8Array([9, 9, 9]), sig)).toBe(false);
    });

    it('createSolanaSigner should wrap Ed25519Signer', async () => {
      const edSigner = await createEd25519Signer();
      const solSigner = await createSolanaSigner(edSigner);
      expect(solSigner.publicKey.toBytes()).toEqual(edSigner.publicKey);
    });
  });

  describe('MPCSigner (v1 compat)', () => {
    it('should create an MPC signer', async () => {
      const signer = await createMPCSigner();
      expect(signer).toBeDefined();
      expect(signer.publicKey).toBeInstanceOf(PublicKey);
      expect(typeof signer.sign).toBe('function');
    });

    it('should sign data', async () => {
      const signer = await createMPCSigner();
      const message = new Uint8Array([1, 2, 3, 4, 5]);
      const signature = await signer.sign(message);
      expect(signature).toBeInstanceOf(Uint8Array);
      expect(signature.length).toBe(64);
    });
  });

  describe('MPCKeypair', () => {
    it('should create an MPCKeypair from MPCSigner', async () => {
      const signer = await createMPCSigner();
      const keypair = new MPCKeypair(signer);
      expect(keypair.publicKey).toEqual(signer.publicKey);
      expect(keypair.secretKey).toBeInstanceOf(Uint8Array);
      expect(keypair.secretKey.length).toBe(32);
    });

    it('should sign a message', async () => {
      const signer = await createMPCSigner();
      const keypair = new MPCKeypair(signer);
      const message = new Uint8Array([1, 2, 3]);
      const signature = await keypair.sign(message);
      expect(signature).toBeInstanceOf(Uint8Array);
      expect(signature.length).toBe(64);
    });

    it('should sign a transaction', async () => {
      const signer = await createMPCSigner();
      const keypair = new MPCKeypair(signer);
      const tx = await createTransferTx(
        connection,
        keypair.publicKey,
        new PublicKey('11111111111111111111111111111111'),
        1000000
      );
      const signedTx = await keypair.signTransaction(tx);
      expect(signedTx).toBeDefined();
    });

    it('should sign multiple transactions', async () => {
      const signer = await createMPCSigner();
      const keypair = new MPCKeypair(signer);
      const tx1 = await createTransferTx(
        connection, keypair.publicKey,
        new PublicKey('11111111111111111111111111111111'), 1000000
      );
      const tx2 = await createTransferTx(
        connection, keypair.publicKey,
        new PublicKey('11111111111111111111111111111111'), 2000000
      );
      const signedTxs = await keypair.signAllTransactions([tx1, tx2]);
      expect(signedTxs).toHaveLength(2);
    });
  });

  describe('Solana Transactions', () => {
    it('should create a transfer transaction', async () => {
      const fromPubkey = new PublicKey('11111111111111111111111111111111');
      const toPubkey = new PublicKey('11111111111111111111111111111112');
      const tx = await createTransferTx(connection, fromPubkey, toPubkey, 1000000);
      expect(tx).toBeDefined();
    });
  });
});
