import { PublicKey, Transaction, Connection, Keypair, clusterApiUrl, LAMPORTS_PER_SOL } from '@solana/web3.js';
import * as nacl from 'tweetnacl';
import { Ed25519Signer } from '../mpc/signer';
import { SolanaSigner } from '../solana/signer';
import { createConnection } from '../solana/rpc';
import { createTransferTx as v2CreateTransferTx } from '../solana/tx';
import { SDKError, ErrorCode } from '../core/errors';
import { getDefaultProvider } from '../crypto/provider';
import type { CryptoProvider } from '../core/types';
import { requireThresholdAdapter } from '../tss/protocol';
import { hexToBytes, bytesToHex } from '../core/encoding';

export interface MPCSigner {
  publicKey: PublicKey;
  sign(data: Uint8Array): Promise<Uint8Array>;
}

export async function createMPCSigner(preferWasm?: boolean): Promise<MPCSigner> {
  const signer = await Ed25519Signer.create({ preferWasm });
  return {
    publicKey: new PublicKey(signer.publicKey),
    sign: (data: Uint8Array) => signer.sign(data),
  };
}

export async function createMPCSignerFromSecretKey(
  secretKeyBytes: Uint8Array,
  preferWasm?: boolean,
): Promise<MPCSigner> {
  const signer = await Ed25519Signer.fromSecretKey(secretKeyBytes, undefined);
  return {
    publicKey: new PublicKey(signer.publicKey),
    sign: (data: Uint8Array) => signer.sign(data),
  };
}

export class MPCKeypair {
  public publicKey: PublicKey;
  public secretKey: Uint8Array;
  private mpcSigner: MPCSigner;
  private edSigner: Ed25519Signer | null = null;

  constructor(mpcSigner: MPCSigner, edSigner?: Ed25519Signer) {
    this.publicKey = mpcSigner.publicKey;
    this.mpcSigner = mpcSigner;
    this.secretKey = new Uint8Array(32);
    this.edSigner = edSigner ?? null;
  }

  static async create(edSigner: Ed25519Signer): Promise<MPCKeypair> {
    const mpcSigner: MPCSigner = {
      publicKey: new PublicKey(edSigner.publicKey),
      sign: (data: Uint8Array) => edSigner.sign(data),
    };
    return new MPCKeypair(mpcSigner, edSigner);
  }

  async sign(message: Uint8Array): Promise<Uint8Array> {
    return this.mpcSigner.sign(message);
  }

  async signTransaction(tx: Transaction): Promise<Transaction> {
    const msg = tx.serializeMessage();
    const sig = await this.sign(msg);
    tx.addSignature(this.publicKey, Buffer.from(sig));
    return tx;
  }

  async signAllTransactions(txs: Transaction[]): Promise<Transaction[]> {
    return Promise.all(txs.map((tx) => this.signTransaction(tx)));
  }
}

export type SolanaNetwork = 'mainnet-beta' | 'devnet' | 'testnet';

export interface TSSKeypair {
  publicKey: PublicKey;
  secretKey: Uint8Array;
}

export interface PartialSignature {
  signer: PublicKey;
  signature: Uint8Array;
  nonce: Uint8Array;
}

export interface AggregateWallet {
  aggregatedPublicKey: PublicKey;
  participantKeys: PublicKey[];
  threshold: number;
}

export interface AggSignStepOneData {
  secretNonce: Uint8Array;
  publicNonce: Uint8Array;
  participantKey: PublicKey;
}

export interface AggSignStepTwoData {
  partialSignature: Uint8Array;
  publicNonce: Uint8Array;
  participantKey: PublicKey;
}

export interface TSSTransactionDetails {
  amount: number;
  to: PublicKey;
  from: PublicKey;
  network: SolanaNetwork;
  memo?: string;
  recentBlockhash: string;
}

export interface CompleteSignature {
  signature: Uint8Array;
  publicKey: PublicKey;
  transaction: Uint8Array;
}

export class TSSWallet {
  private connection: Connection;
  private network: SolanaNetwork;

  constructor(network: SolanaNetwork = 'devnet') {
    this.network = network;
    this.connection = createConnection({ endpoint: clusterApiUrl(network) });
  }

  async generateKeypair(): Promise<TSSKeypair> {
    const provider = getDefaultProvider();
    const kp = provider.generateKeypair();
    return {
      publicKey: new PublicKey(kp.publicKey),
      secretKey: kp.secretKey,
    };
  }

  async getBalance(publicKey: PublicKey): Promise<number> {
    const balance = await this.connection.getBalance(publicKey);
    return balance / LAMPORTS_PER_SOL;
  }

  async requestAirdrop(publicKey: PublicKey, amount: number): Promise<string> {
    const sig = await this.connection.requestAirdrop(publicKey, amount * LAMPORTS_PER_SOL);
    await this.connection.confirmTransaction(sig);
    return sig;
  }

  aggregateKeys(participantKeys: PublicKey[], threshold?: number): AggregateWallet {
    const t = threshold ?? participantKeys.length;
    const aggregated = this.combinePublicKeys(participantKeys);
    return {
      aggregatedPublicKey: aggregated,
      participantKeys,
      threshold: t,
    };
  }

  async getRecentBlockhash(): Promise<string> {
    const { blockhash } = await this.connection.getLatestBlockhash();
    return blockhash;
  }

  switchNetwork(network: SolanaNetwork): void {
    this.network = network;
    this.connection = createConnection({ endpoint: clusterApiUrl(network) });
  }

  getCurrentNetwork(): SolanaNetwork {
    return this.network;
  }

  getConnection(): Connection {
    return this.connection;
  }

  private combinePublicKeys(keys: PublicKey[]): PublicKey {
    const bytes = keys.map(k => k.toBytes());
    const result = new Uint8Array(32);
    for (const b of bytes) {
      for (let i = 0; i < 32; i++) {
        result[i] ^= b[i];
      }
    }
    return new PublicKey(result);
  }

  static validatePublicKey(keyString: string): PublicKey {
    return new PublicKey(keyString);
  }

  static formatBalance(lamports: number): string {
    return `${(lamports / LAMPORTS_PER_SOL).toFixed(9)} SOL`;
  }
}

export class TSSSigningService {
  private connection: Connection;

  constructor(connection: Connection) {
    this.connection = connection;
  }

  async sendSingle(
    fromSecretKey: Uint8Array,
    to: PublicKey,
    amount: number,
    memo?: string,
  ): Promise<string> {
    const signer = await Ed25519Signer.fromSecretKey(fromSecretKey);
    const solSigner = new SolanaSigner(signer);
    const tx = await v2CreateTransferTx(
      this.connection,
      solSigner.publicKey,
      to,
      amount * LAMPORTS_PER_SOL,
    );
    const signed = await solSigner.signTransaction(tx);
    return this.connection.sendRawTransaction(signed.serialize());
  }

  async aggregateSignStepOne(
    participantSecretKey: Uint8Array,
    transactionDetails: TSSTransactionDetails,
  ): Promise<AggSignStepOneData> {
    const adapter = requireThresholdAdapter();
    const kp = nacl.sign.keyPair.fromSeed(
      participantSecretKey.length === 32 ? participantSecretKey : participantSecretKey.slice(0, 32),
    );
    const nonceResult = await adapter.generateNonce('participant-1', participantSecretKey);
    return {
      secretNonce: nonceResult.secretNonce,
      publicNonce: nonceResult.publicNonce,
      participantKey: new PublicKey(kp.publicKey),
    };
  }

  async aggregateSignStepTwo(
    stepOneData: AggSignStepOneData,
    participantSecretKey: Uint8Array,
    transactionDetails: TSSTransactionDetails,
    allPublicNonces: Uint8Array[],
  ): Promise<AggSignStepTwoData> {
    const adapter = requireThresholdAdapter();
    const message = Buffer.from(JSON.stringify({
      to: transactionDetails.to.toBase58(),
      amount: transactionDetails.amount,
      memo: transactionDetails.memo,
      recentBlockhash: transactionDetails.recentBlockhash,
    }));
    const aggregatedNonce = allPublicNonces.reduce((acc, n) => {
      for (let i = 0; i < acc.length; i++) acc[i] ^= n[i];
      return acc;
    }, new Uint8Array(allPublicNonces[0].length));
    const partialSig = await adapter.createPartialSignature({
      sessionId: 'compat-step2',
      participantId: 'participant-1',
      messageDigest: message,
      secretKey: participantSecretKey,
      secretNonce: stepOneData.secretNonce,
      aggregatedNonce,
      participants: [],
    });
    return {
      partialSignature: partialSig,
      publicNonce: stepOneData.publicNonce,
      participantKey: stepOneData.participantKey,
    };
  }

  async aggregateSignaturesAndBroadcast(
    partialSignatures: PartialSignature[],
    transactionDetails: TSSTransactionDetails,
    aggregateWallet: AggregateWallet,
  ): Promise<string> {
    if (partialSignatures.length < aggregateWallet.threshold) {
      throw new Error(
        `Insufficient signatures: need ${aggregateWallet.threshold}, got ${partialSignatures.length}`,
      );
    }
    const sigs = partialSignatures.map(ps => ps.signature);
    const aggregated = sigs.reduce((acc, s) => {
      for (let i = 0; i < acc.length; i++) acc[i] ^= s[i];
      return acc;
    }, new Uint8Array(sigs[0].length));
    const from = aggregateWallet.aggregatedPublicKey;
    const to = transactionDetails.to;
    const lamports = transactionDetails.amount * LAMPORTS_PER_SOL;
    const tx = new Transaction({
      recentBlockhash: transactionDetails.recentBlockhash,
      feePayer: from,
    });
    const { SystemProgram } = require('@solana/web3.js');
    tx.add(SystemProgram.transfer({ fromPubkey: from, toPubkey: to, lamports }));
    if (transactionDetails.memo) {
      const { TransactionInstruction } = require('@solana/web3.js');
      tx.add(new TransactionInstruction({
        keys: [],
        programId: new PublicKey('MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr'),
        data: Buffer.from(transactionDetails.memo, 'utf8'),
      }));
    }
    tx.addSignature(from, Buffer.from(aggregated));
    return this.connection.sendRawTransaction(tx.serialize());
  }

  verifyPartialSignature(signature: PartialSignature, message: Uint8Array): boolean {
    const provider = getDefaultProvider();
    return provider.verify(message, signature.signature, signature.signer.toBytes());
  }

  private async createTransactionFromDetails(
    details: TSSTransactionDetails,
  ): Promise<Transaction> {
    const from = details.from;
    const to = details.to;
    const lamports = details.amount * LAMPORTS_PER_SOL;
    const tx = new Transaction({
      recentBlockhash: details.recentBlockhash,
      feePayer: from,
    });
    const { SystemProgram, TransactionInstruction } = require('@solana/web3.js');
    tx.add(SystemProgram.transfer({ fromPubkey: from, toPubkey: to, lamports }));
    if (details.memo) {
      tx.add(new TransactionInstruction({
        keys: [],
        programId: new PublicKey('MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr'),
        data: Buffer.from(details.memo, 'utf8'),
      }));
    }
    return tx;
  }
}

export class TSSCli {
  private wallet: TSSWallet;
  private signingService: TSSSigningService;

  constructor(network: SolanaNetwork = 'devnet') {
    this.wallet = new TSSWallet(network);
    this.signingService = new TSSSigningService(this.wallet.getConnection());
  }

  async generate(): Promise<{ publicKey: string; secretKey: string }> {
    const kp = await this.wallet.generateKeypair();
    return {
      publicKey: kp.publicKey.toBase58(),
      secretKey: bytesToHex(kp.secretKey),
    };
  }

  async balance(address: string): Promise<number> {
    const pk = TSSWallet.validatePublicKey(address);
    return this.wallet.getBalance(pk);
  }

  async airdrop(address: string, amount: number): Promise<string> {
    const pk = TSSWallet.validatePublicKey(address);
    return this.wallet.requestAirdrop(pk, amount);
  }

  async sendSingle(fromSecretHex: string, to: string, amount: number, memo?: string): Promise<string> {
    const fromSk = hexToBytes(fromSecretHex);
    const toPk = new PublicKey(to);
    const lamports = amount * LAMPORTS_PER_SOL;
    const fromKp = nacl.sign.keyPair.fromSeed(
      fromSk.length === 32 ? fromSk : fromSk.slice(0, 32),
    );
    const fromPk = new PublicKey(fromKp.publicKey);
    const signer = await Ed25519Signer.fromSecretKey(fromSk);
    const solSigner = new SolanaSigner(signer);
    const tx = await v2CreateTransferTx(this.wallet.getConnection(), fromPk, toPk, lamports);
    const signed = await solSigner.signTransaction(tx);
    return this.wallet.getConnection().sendRawTransaction(signed.serialize());
  }

  aggregateKeys(keyStrings: string[], threshold?: number): AggregateWallet {
    const keys = keyStrings.map(k => new PublicKey(k));
    return this.wallet.aggregateKeys(keys, threshold);
  }

  async aggregateSignStepOne(
    participantSecretHex: string,
    to: string,
    amount: number,
    memo?: string,
    recentBlockhash?: string,
  ): Promise<{
    secretNonce: string;
    publicNonce: string;
    participantKey: string;
  }> {
    const secretBytes = hexToBytes(participantSecretHex);
    const bh = recentBlockhash ?? await this.wallet.getRecentBlockhash();
    const details: TSSTransactionDetails = {
      amount,
      to: new PublicKey(to),
      from: new PublicKey(Array(32).fill(0)),
      network: this.wallet.getCurrentNetwork(),
      memo,
      recentBlockhash: bh,
    };
    const result = await this.signingService.aggregateSignStepOne(secretBytes, details);
    return {
      secretNonce: bytesToHex(result.secretNonce),
      publicNonce: bytesToHex(result.publicNonce),
      participantKey: result.participantKey.toBase58(),
    };
  }

  async recentBlockHash(): Promise<string> {
    return this.wallet.getRecentBlockhash();
  }

  async aggregateSignStepTwo(
    stepOneDataJson: string,
    participantSecretHex: string,
    to: string,
    amount: number,
    allPublicNoncesHex: string[],
    memo?: string,
    recentBlockhash?: string,
  ): Promise<{
    partialSignature: string;
    publicNonce: string;
    participantKey: string;
  }> {
    const parsed = JSON.parse(stepOneDataJson);
    const stepOne: AggSignStepOneData = {
      secretNonce: hexToBytes(parsed.secretNonce),
      publicNonce: hexToBytes(parsed.publicNonce),
      participantKey: new PublicKey(parsed.participantKey),
    };
    const secretBytes = hexToBytes(participantSecretHex);
    const bh = recentBlockhash ?? await this.wallet.getRecentBlockhash();
    const nonces = allPublicNoncesHex.map(h => hexToBytes(h));
    const details: TSSTransactionDetails = {
      amount,
      to: new PublicKey(to),
      from: new PublicKey(Array(32).fill(0)),
      network: this.wallet.getCurrentNetwork(),
      memo,
      recentBlockhash: bh,
    };
    const result = await this.signingService.aggregateSignStepTwo(
      stepOne,
      secretBytes,
      details,
      nonces,
    );
    return {
      partialSignature: bytesToHex(result.partialSignature),
      publicNonce: bytesToHex(result.publicNonce),
      participantKey: result.participantKey.toBase58(),
    };
  }

  async aggregateSignaturesAndBroadcast(
    partialSignaturesJson: string,
    transactionDetailsJson: string,
    aggregateWalletJson: string,
  ): Promise<string> {
    const partials: PartialSignature[] = JSON.parse(partialSignaturesJson).map(
      (p: any) => ({
        signer: new PublicKey(p.signer),
        signature: hexToBytes(p.signature),
        nonce: hexToBytes(p.nonce),
      }),
    );
    const txDetails: TSSTransactionDetails = JSON.parse(transactionDetailsJson);
    txDetails.to = new PublicKey(txDetails.to);
    txDetails.from = new PublicKey(txDetails.from);
    const aggWallet: AggregateWallet = JSON.parse(aggregateWalletJson);
    aggWallet.aggregatedPublicKey = new PublicKey(aggWallet.aggregatedPublicKey);
    aggWallet.participantKeys = aggWallet.participantKeys.map(k => new PublicKey(k));
    return this.signingService.aggregateSignaturesAndBroadcast(
      partials,
      txDetails,
      aggWallet,
    );
  }

  switchNetwork(network: SolanaNetwork): void {
    this.wallet.switchNetwork(network);
    this.signingService = new TSSSigningService(this.wallet.getConnection());
  }

  getCurrentNetwork(): SolanaNetwork {
    return this.wallet.getCurrentNetwork();
  }

  static formatBalance(balance: number): string {
    return `${balance.toFixed(9)} SOL`;
  }

  static printHelp(): string {
    return [
      'TSSCli - Solana TSS CLI',
      'Commands:',
      '  generate                          Generate a new keypair',
      '  balance <address>                 Get SOL balance',
      '  airdrop <address> <amount>        Request airdrop',
      '  sendSingle <from> <to> <amount>   Send single-key transaction',
      '  aggregateKeys <keys...>           Aggregate public keys',
      '  aggregateSignStepOne ...          Step 1 of TSS signing',
      '  aggregateSignStepTwo ...          Step 2 of TSS signing',
      '  aggregateSignatures ...           Combine and broadcast',
      '  switchNetwork <network>           Switch Solana network',
      '  help                              Show this help',
    ].join('\n');
  }
}
