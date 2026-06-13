import { describe, it, expect } from 'vitest';
import { mapDiditStatus } from './status';

describe('mapDiditStatus', () => {
  it('maps Approved to approved', () => {
    expect(mapDiditStatus('Approved')).toBe('approved');
  });
  it('maps Declined, Expired, Kyc Expired to rejected', () => {
    expect(mapDiditStatus('Declined')).toBe('rejected');
    expect(mapDiditStatus('Expired')).toBe('rejected');
    expect(mapDiditStatus('Kyc Expired')).toBe('rejected');
  });
  it('maps In Review to in_review', () => {
    expect(mapDiditStatus('In Review')).toBe('in_review');
  });
  it('maps Not Started, In Progress, Awaiting User, Resubmitted, Abandoned to pending', () => {
    for (const s of ['Not Started', 'In Progress', 'Awaiting User', 'Resubmitted', 'Abandoned']) {
      expect(mapDiditStatus(s)).toBe('pending');
    }
  });
  it('maps unknown status to pending', () => {
    expect(mapDiditStatus('SomeUnknownStatus')).toBe('pending');
  });
});
