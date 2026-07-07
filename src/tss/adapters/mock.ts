import * as nacl from 'tweetnacl';
import type {
  ThresholdProtocolAdapter,
  SigningSessionConfig,
  ProtocolSessionContext,
  PartialSignParams,
  CombineParams,
  VerifyPartialParams,
} from '../../core/types';
import { getDefaultProvider } from '../../crypto/provider';
import { concatBytes } from '../../core/encoding';

export const MOCK_PROTOCOL_NAME = 'mock-singlekey-simulation';

export class MockThresholdAdapter implements ThresholdProtocolAdapter {
  readonly name = 'MockThresholdAdapter';
  readonly protocol = MOCK_PROTOCOL_NAME;
  private available = true;

  static create(): MockThresholdAdapter {
    return new MockThresholdAdapter();
  }

  isAvailable(): boolean {
    return this.available;
  }

  setAvailable(available: boolean): void {
    this.available = available;
  }

  async initializeSession(config: SigningSessionConfig): Promise<ProtocolSessionContext> {
    const publicKeys = config.participants.map(p => p.publicKey);
    const aggregatedKey = this.xorAggregate(publicKeys);
    return {
      sessionId: config.sessionId,
      aggregatedPublicKey: aggregatedKey,
      participantIds: config.participants.map(p => p.participantId),
      threshold: config.threshold,
    };
  }

  async generateNonce(
    _participantId: string,
    _secretKey: Uint8Array,
  ): Promise<{ secretNonce: Uint8Array; publicNonce: Uint8Array }> {
    const kp = nacl.sign.keyPair();
    return {
      secretNonce: kp.secretKey.slice(0, 32),
      publicNonce: kp.publicKey,
    };
  }

  async createPartialSignature(params: PartialSignParams): Promise<Uint8Array> {
    const provider = getDefaultProvider();
    return provider.sign(params.messageDigest, params.secretKey);
  }

  async combineSignatures(params: CombineParams): Promise<Uint8Array> {
    const sigs = Array.from(params.partialSignatures.values());
    if (sigs.length < params.threshold) {
      throw new Error(`Insufficient partial signatures: need ${params.threshold}, got ${sigs.length}`);
    }
    return this.xorAggregate(sigs);
  }

  async verifyPartial(params: VerifyPartialParams): Promise<boolean> {
    const provider = getDefaultProvider();
    return provider.verify(params.messageDigest, params.partialSignature, params.participantPublicKey);
  }

  private xorAggregate(arrays: Uint8Array[]): Uint8Array {
    const result = new Uint8Array(arrays[0].length);
    for (const arr of arrays) {
      for (let i = 0; i < result.length; i++) {
        result[i] ^= arr[i];
      }
    }
    return result;
  }
}
