# Solana MPC/TSS SDK

[![npm version](https://badge.fury.io/js/solana-mpc-tss-lib.svg)](https://badge.fury.io/js/solana-mpc-tss-lib)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.7-blue.svg)](https://www.typescriptlang.org/)
[![Tests](https://img.shields.io/badge/Tests-41%20passing-green.svg)](#testing)

Production-quality TypeScript SDK for **single-key Ed25519 signing on Solana**, with an extensible threshold signature (TSS) protocol abstraction. This is **not** a real threshold cryptography library — it provides a clean foundation that can host a vetted FROST or TSS implementation when one is plugged in.

> **Cryptographically honest**: single-key Ed25519 is the production default. Threshold/TSS behavior is exposed through an explicit `ThresholdProtocolAdapter` interface that throws `UnsupportedThresholdProtocolError` until an adapter is registered. A `MockThresholdAdapter` is provided for development/demo use only.

---

## Features

- **Ed25519 signing** — deterministic, verifiable, tested against known vectors
- **Dual provider** — WASM (via `ed25519-dalek`) with automatic `tweetnacl` fallback
- **Session-based signing** — typed sessions with participants, thresholds, nonce commitments, state transitions, and expiry
- **Solana integration** — `createTransferTx`, `buildTransferMessage` with memo/fee payer/blockhash injection, configurable RPC
- **v1 compat layer** — `TSSCli`, `TSSWallet`, `TSSSigningService`, `MPCKeypair`, `createMPCSigner` all preserved
- **v2 API** — `createEd25519Signer()`, `createSolanaSigner()`, `createSigningSession()`, `verifySignature()`
- **Dual ESM/CJS** — `import` and `require` both supported
- **Typed errors** — `SDKError` with 20+ `ErrorCode` variants, not generic strings

---

## Installation

```bash
npm install solana-mpc-tss-lib
```

Requires Node >= 16 and `@solana/web3.js` >= 1.95 (peer dependency).

---

## Quick Start

### Single-key signing (production — real Ed25519)

```typescript
import { createEd25519Signer, verifySignature } from 'solana-mpc-tss-lib';

// Random keypair
const signer = await createEd25519Signer();
const message = new Uint8Array([1, 2, 3, 4, 5]);
const signature = await signer.sign(message);

// Verify
const ok = verifySignature(signer.publicKey, message, signature); // true
```

### From a seed (deterministic)

```typescript
const seed = new Uint8Array(32).fill(42);
const signer = await createEd25519Signer({ seed });
```

### Sign a Solana transaction

```typescript
import { Connection, clusterApiUrl, PublicKey } from '@solana/web3.js';
import { createEd25519Signer, createSolanaSigner, createTransferTx } from 'solana-mpc-tss-lib';

const connection = new Connection(clusterApiUrl('devnet'));
const edSigner = await createEd25519Signer();
const solSigner = await createSolanaSigner(edSigner);

const tx = await createTransferTx(
  connection,
  solSigner.publicKey,
  new PublicKey('recipient-address'),
  1000000 // 0.001 SOL
);

const signed = await solSigner.signTransaction(tx);
const txid = await connection.sendRawTransaction(signed.serialize());
```

### v1 compat (original API still works)

```typescript
import { createMPCSigner, MPCKeypair, TSSCli } from 'solana-mpc-tss-lib';

// MPC signer
const signer = await createMPCSigner();
const keypair = new MPCKeypair(signer);

// TSS CLI (compat)
const cli = new TSSCli('devnet');
const { publicKey, secretKey } = await cli.generate();
```

---

## v2 API Reference

### `createEd25519Signer(options?)`

Creates an Ed25519 signer. Options can include `secretKey` (32 or 64 bytes), `seed` (32 bytes), `provider`, or `preferWasm`.

```typescript
const signer = await createEd25519Signer();
const signer = await createEd25519Signer({ seed: mySeed });
const signer = await createEd25519Signer({ secretKey: myKey });
```

### `createSolanaSigner(edSigner)`

Wraps an `Ed25519Signer` as a Solana `Signer`-compatible object.

```typescript
const solSigner = await createSolanaSigner(edSigner);
await solSigner.signTransaction(tx);
await solSigner.signAllTransactions([tx1, tx2]);
```

### `verifySignature(publicKey, message, signature, provider?)`

Standalone verification. Throws on invalid public key length.

```typescript
const ok = verifySignature(pubkey, message, sig); // boolean
```

### `createSigningSession(config)`

Creates a TSS signing session. Returns the session ID.

```typescript
const sessionId = await createSigningSession({
  sessionId: 'my-session',
  participants: [
    { participantId: 'alice', publicKey: alicePub },
    { participantId: 'bob', publicKey: bobPub },
  ],
  threshold: 2,
  messageDigest: message,
});
```

### `createPartialSignature(sessionId, participantId, signFn)`

Creates a partial signature within a session.

```typescript
const sig = await createPartialSignature(sessionId, 'alice', msg => signer.sign(msg));
```

### `combineSessionSignatures(sessionId, partials)`

Combines partial signatures into a completed session.

```typescript
const result = combineSessionSignatures(sessionId, [
  { participantId: 'alice', signature: sig1 },
  { participantId: 'bob', signature: sig2 },
]);
// result.signature, result.publicKey
```

---

## Threshold Protocol Safety

The SDK ships **without** a default threshold protocol. Calling `aggregateSignStepOne` or `aggregateSignStepTwo` on the compat layer without configuration throws:

```
SDKError [UNSUPPORTED_THRESHOLD_PROTOCOL]: No threshold protocol adapter configured.
```

### Enable mock adapter (development only)

```typescript
import { enableMockThresholdAdapter, clearRegisteredAdapter } from 'solana-mpc-tss-lib';

enableMockThresholdAdapter(); // Now TSS methods work with simulated threshold
```

### Register a real adapter (future)

```typescript
import { registerThresholdProtocolAdapter } from 'solana-mpc-tss-lib';

registerThresholdProtocolAdapter(new FROSTAdapter());
```

### Verify mock is not active

```typescript
import { isMockThresholdAdapterEnabled } from 'solana-mpc-tss-lib';

if (isMockThresholdAdapterEnabled()) {
  console.warn('Mock threshold adapter is active — NOT for production use');
}
```

---

## Session State Machine

```
Created → AwaitingNonces → Ready → Signing → Completed
  │                          │                 │
  └── Expired (TTL)          └── Expired       └── Expired
```

- **Created**: config validated, `createSigningSession` returns
- **AwaitingNonces**: waiting for nonce commitments from all participants
- **Ready**: all nonces received, ready to sign
- **Signing**: partial signatures being collected
- **Completed**: signatures combined, final signature available
- **Expired**: TTL exceeded at any stage

---

## Crypto Providers

| Provider | Source | Deterministic | Standard-compatible |
|----------|--------|--------------|-------------------|
| `NaclCryptoProvider` | `tweetnacl` | Yes | No (non-standard Ed25519) |
| `WasmCryptoProvider` | `ed25519-dalek` (Rust) | Yes | Yes (RFC 8032) |

The provider is auto-selected at runtime: WASM if available, tweetnacl fallback otherwise. You can also set explicitly:

```typescript
import { setDefaultProvider, NaclCryptoProvider } from 'solana-mpc-tss-lib';

setDefaultProvider(new NaclCryptoProvider());
```

---

## Architecture

```
src/
  index.ts              → barrel export (v1 + v2)
  core/                 → types, errors, validation, encoding
  crypto/               → provider interface, nacl, wasm, test vectors
  mpc/                  → Ed25519Signer, key material
  tss/                  → session model, protocol adapter, mock adapter
    adapters/mock.ts    → MockThresholdAdapter (demo only)
  solana/               → tx helpers, RPC config, SolanaSigner
  compat/               → v1 backward-compatible wrappers
```

---

## Testing

```bash
npm test                    # 41 tests (v2 + v1 compat + session + security)
npm run test:watch          # Watch mode
npm run typecheck           # TypeScript validation
npm run lint                # TypeScript validation (strict)

# Devnet smoke tests (optional)
$env:SOLANA_MPC_SMOKE_TEST="true"; npx jest smoke
```

---

## Build

```bash
npm run build       # CJS + ESM + .d.ts → dist/
npm run dev         # Watch mode
npm run wasm:build  # Build WASM via wasm-pack (requires Rust)
```

Outputs:
- `dist/index.js` — ESM
- `dist/index.cjs` — CommonJS
- `dist/index.d.ts` / `dist/index.d.cts` — type declarations

---

## Project Status

This is a **Core SDK** — not a server platform or admin UI. It provides:

- ✅ Production-grade single-key Ed25519 signing
- ✅ Deterministic, verifiable, test-vector-covered crypto
- ✅ Extensible threshold protocol abstraction (FROST/TSS adapter future)
- ✅ Session-based signing with typed state machines
- ✅ Solana transaction construction with configurable RPC
- ✅ Backward-compatible v1 API surface
- ❌ No real threshold cryptography (requires vetted adapter)
- ❌ No server infrastructure (client-side SDK only)

---

## License

MIT
