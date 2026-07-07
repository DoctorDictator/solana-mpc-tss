import {
  Connection,
  PublicKey,
  SystemProgram,
  Transaction,
  TransactionInstruction,
  LAMPORTS_PER_SOL,
} from '@solana/web3.js';

export interface TransferConfig {
  from: PublicKey;
  to: PublicKey;
  lamports: number;
  memo?: string;
  feePayer?: PublicKey;
  blockhash?: string;
}

export interface SolanaTxResult {
  transaction: Transaction;
  blockhash: string;
  lastValidBlockHeight: number;
}

export async function createTransferTx(
  connection: Connection,
  from: PublicKey,
  to: PublicKey,
  lamports: number,
): Promise<Transaction> {
  const { blockhash } = await connection.getLatestBlockhash();
  const tx = new Transaction({ recentBlockhash: blockhash, feePayer: from }).add(
    SystemProgram.transfer({ fromPubkey: from, toPubkey: to, lamports }),
  );
  return tx;
}

export async function buildTransferMessage(
  connection: Connection,
  config: TransferConfig,
): Promise<SolanaTxResult> {
  const { blockhash, lastValidBlockHeight } = config.blockhash
    ? { blockhash: config.blockhash, lastValidBlockHeight: 0 }
    : await connection.getLatestBlockhash();

  const feePayer = config.feePayer ?? config.from;
  const tx = new Transaction({ recentBlockhash: blockhash, feePayer });

  tx.add(SystemProgram.transfer({
    fromPubkey: config.from,
    toPubkey: config.to,
    lamports: config.lamports,
  }));

  if (config.memo) {
    const memoBytes = Buffer.from(config.memo, 'utf8');
    tx.add(new TransactionInstruction({
      keys: [],
      programId: new PublicKey('MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr'),
      data: memoBytes,
    }));
  }

  return { transaction: tx, blockhash, lastValidBlockHeight };
}

export function lamportsToSol(lamports: number): number {
  return lamports / LAMPORTS_PER_SOL;
}

export function solToLamports(sol: number): number {
  return Math.round(sol * LAMPORTS_PER_SOL);
}
