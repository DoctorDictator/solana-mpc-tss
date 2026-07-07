/**
 * Smoke tests that run against devnet when SOLANA_MPC_SMOKE_TEST=true.
 * Not run by default — only for optional devnet verification.
 */

const shouldRun = process.env.SOLANA_MPC_SMOKE_TEST === 'true' || process.env.CI_SMOKE_TEST === 'true';

const itIf = shouldRun ? it : it.skip;

describe('Smoke Tests (devnet)', () => {
  itIf('should create an Ed25519 signer and verify locally', async () => {
    const { createEd25519Signer, verifySignature } = await import('../src/mpc/signer');
    const signer = await createEd25519Signer();
    const msg = new Uint8Array([1, 2, 3, 4, 5]);
    const sig = await signer.sign(msg);
    expect(verifySignature(signer.publicKey, msg, sig)).toBe(true);
  });

  itIf('should create a Solana signer and build a transfer message', async () => {
    const { Connection, clusterApiUrl, PublicKey } = await import('@solana/web3.js');
    const { createEd25519Signer } = await import('../src/mpc/signer');
    const { createSolanaSigner } = await import('../src/solana/signer');
    const { buildTransferMessage } = await import('../src/solana/tx');

    const edSigner = await createEd25519Signer();
    const solSigner = await createSolanaSigner(edSigner);
    const connection = new Connection(clusterApiUrl('devnet'), 'confirmed');
    const to = PublicKey.unique();

    const result = await buildTransferMessage(connection, {
      from: solSigner.publicKey,
      to,
      lamports: 1000,
      memo: 'smoke test',
    });
    expect(result.transaction).toBeDefined();
    expect(result.blockhash).toBeDefined();
  });
});
