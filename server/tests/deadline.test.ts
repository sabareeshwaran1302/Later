import { describe, expect, it } from 'vitest';
import { detectDeadline } from '../src/services/deadline';

describe('detectDeadline', () => {
  it('reads day first numeric dates near deadline words', () => {
    expect(detectDeadline('Last date: 15/01/2027')).toBe('2027-01-15');
    expect(detectDeadline('Last date for registration: 05-01-2027')).toBe('2027-01-05');
    expect(detectDeadline('Closing date 5.2.2027')).toBe('2027-02-05');
  });
});
