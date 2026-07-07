import { PublicKey, Transaction, VersionedTransaction } from '@solana/web3.js';
import { Ed25519Signer } from '../mpc/signer';
import { SDKError, ErrorCode } from '../core/errors';

export class SolanaSigner {
  public readonly publicKey: PublicKey;
  private readonly edSigner: Ed25519Signer;

  constructor(edSigner: Ed25519Signer) {
    this.publicKey = new PublicKey(edSigner.publicKey);
    this.edSigner = edSigner;
  }

  static async create(edSigner: Ed25519Signer): Promise<SolanaSigner> {
    return new SolanaSigner(edSigner);
  }

  async sign(message: Uint8Array): Promise<Uint8Array> {
    return this.edSigner.sign(message);
  }

  async signTransaction<T extends Transaction | VersionedTransaction>(tx: T): Promise<T> {
    if (tx instanceof Transaction) {
      const msg = tx.serializeMessage();
      const sig = await this.edSigner.sign(msg);
      tx.addSignature(this.publicKey, Buffer.from(sig));
      return tx;
    }
    if (isVersionedTransaction(tx)) {
      const msg = tx.message.serialize();
      const sig = await this.edSigner.sign(msg);
      tx.addSignature(this.publicKey, Buffer.from(sig));
      return tx;
    }
    throw new SDKError(ErrorCode.InternalError, 'Unsupported transaction type');
  }

  async signAllTransactions<T extends Transaction | VersionedTransaction>(txs: T[]): Promise<T[]> {
    return Promise.all(txs.map(tx => this.signTransaction(tx)));
  }
}

export async function createSolanaSigner(edSigner: Ed25519Signer): Promise<SolanaSigner> {
  return new SolanaSigner(edSigner);
}

function isVersionedTransaction(tx: unknown): tx is VersionedTransaction {
  return (
    typeof tx === 'object' &&
    tx !== null &&
    'message' in tx &&
    'signatures' in tx &&
    typeof (tx as any).addSignature === 'function'
  );
}
