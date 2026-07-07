export interface MPCKeyMaterial {
  publicKey: Uint8Array;
  secretKey: Uint8Array;
  providerName: string;
}

export interface CreateSignerResult {
  publicKey: Uint8Array;
  sign: (message: Uint8Array) => Promise<Uint8Array>;
  verify: (message: Uint8Array, signature: Uint8Array) => boolean;
}
