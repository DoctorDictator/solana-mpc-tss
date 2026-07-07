import { validateThreshold, validateParticipants } from '../core/validation';
import type { ParticipantConfig } from '../core/types';

export interface ThresholdPolicy {
  threshold: number;
  totalParticipants: number;
}

export function validateThresholdPolicy(policy: ThresholdPolicy): void {
  validateThreshold(policy.threshold, policy.totalParticipants);
}

export function meetsThreshold(collectedCount: number, threshold: number): boolean {
  return collectedCount >= threshold;
}

export function minimumParticipantsForThreshold(threshold: number): number {
  return threshold;
}

export function computeQuorumSizes(
  totalParticipants: number,
  threshold: number,
): { signingSetSize: number; requiredSigners: number } {
  validateThreshold(threshold, totalParticipants);
  return {
    signingSetSize: threshold,
    requiredSigners: threshold,
  };
}

export function isValidParticipantSet(
  participants: ParticipantConfig[],
  expectedParticipants: ParticipantConfig[],
): boolean {
  if (participants.length !== expectedParticipants.length) return false;
  const expectedIds = new Set(expectedParticipants.map(p => p.participantId));
  for (const p of participants) {
    if (!expectedIds.has(p.participantId)) return false;
  }
  return true;
}
