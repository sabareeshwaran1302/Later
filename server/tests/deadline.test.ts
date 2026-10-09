import { describe, expect, it } from 'vitest';
import { detectDeadline } from '../src/services/deadline';

describe('detectDeadline', () => {
  it('reads day first numeric dates near deadline words', () => {
    expect(detectDeadline('Last date: 15/01/2027')).toBe('2027-01-15');
    expect(detectDeadline('Last date for registration: 05-01-2027')).toBe('2027-01-05');
    expect(detectDeadline('Closing date 5.2.2027')).toBe('2027-02-05');
  });

  it('reads month names and ISO dates', () => {
    expect(detectDeadline('Apply by 20 Jan 2027')).toBe('2027-01-20');
    expect(detectDeadline('Applications close on January 5, 2027')).toBe('2027-01-05');
    expect(detectDeadline('Deadline: 2027-02-28')).toBe('2027-02-28');
    expect(detectDeadline('Last date: 15th March, 2027')).toBe('2027-03-15');
  });

  it('handles two digit years', () => {
    expect(detectDeadline('Last date 15/01/27')).toBe('2027-01-15');
  });

  it('ignores a date without deadline wording', () => {
    expect(detectDeadline('Results announced on 15 Jan 2027')).toBeNull();
  });

  it('rejects impossible dates', () => {
    expect(detectDeadline('Last date: 31/02/2027')).toBeNull();
    expect(detectDeadline('Deadline 2027-13-40')).toBeNull();
  });

  it('checks the next text when the first has no match', () => {
    expect(detectDeadline('Second year CSE', 'Last day to apply: 10/02/2027')).toBe('2027-02-10');
  });
});
