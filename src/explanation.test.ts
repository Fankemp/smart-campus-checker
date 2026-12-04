import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  buildFallbackExplanation,
  buildPrompt,
  deriveReasonCode,
  MAX_EXPLANATION_LENGTH,
  requestExplanation,
  SYSTEM_INSTRUCTION,
  validateExplanationOutput,
  type ExplanationInput,
} from './explanation';

const baseInput: ExplanationInput = {
  roomLabel: 'Room B-204',
  start: 630,
  end: 690,
  isAvailable: false,
  reasonCode: 'OVERLAP',
};

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

function settle<T>(promise: Promise<T>): Promise<T> {
  return Promise.race([
    promise,
    vi.advanceTimersByTimeAsync(60_000).then(() => {
      throw new Error('requestExplanation did not settle');
    }),
  ]);
}

describe('input contract validation', () => {
  it('accepts a well-formed request', async () => {
    const result = await settle(requestExplanation(baseInput, { delayMs: 0 }));
    expect(result.kind).toBe('ok');
  });

  it('rejects a missing room label', async () => {
    const result = await settle(requestExplanation({ ...baseInput, roomLabel: '   ' }, { delayMs: 0 }));
    expect(result.kind).toBe('error');
  });

  it('rejects a non-integer start', async () => {
    const result = await settle(requestExplanation({ ...baseInput, start: 600.5 }, { delayMs: 0 }));
    expect(result.kind).toBe('error');
  });

  it('rejects minutes outside 0-1440', async () => {
    const result = await settle(requestExplanation({ ...baseInput, end: 1500 }, { delayMs: 0 }));
    expect(result.kind).toBe('error');
  });

  it('rejects an unknown reason code', async () => {
    const result = await settle(
      requestExplanation({ ...baseInput, reasonCode: 'NOT_A_CODE' as ExplanationInput['reasonCode'] }, { delayMs: 0 }),
    );
    expect(result.kind).toBe('error');
  });

  it('rejects a non-boolean availability flag', async () => {
    const result = await settle(
      requestExplanation({ ...baseInput, isAvailable: 'yes' as unknown as boolean }, { delayMs: 0 }),
    );
    expect(result.kind).toBe('error');
  });
});

describe('mock explanation output', () => {
  it('returns a non-empty explanation within the length limit', async () => {
    const result = await settle(requestExplanation(baseInput, { delayMs: 0 }));
    expect(result.kind).toBe('ok');
    if (result.kind === 'ok') {
      expect(result.explanation.length).toBeGreaterThan(0);
      expect(result.explanation.length).toBeLessThanOrEqual(MAX_EXPLANATION_LENGTH);
    }
  });

  it('produces deterministic output for identical inputs', async () => {
    const a = await settle(requestExplanation(baseInput, { delayMs: 0 }));
    const b = await settle(requestExplanation(baseInput, { delayMs: 0 }));
    expect(a).toEqual(b);
  });

  it('mentions the room and slot times for an available slot', async () => {
    const result = await settle(
      requestExplanation({ ...baseInput, isAvailable: true, reasonCode: 'AVAILABLE' }, { delayMs: 0 }),
    );
    if (result.kind === 'ok') {
      expect(result.explanation).toContain('Room B-204');
      expect(result.explanation).toContain('10:30');
      expect(result.explanation).toContain('11:30');
    } else {
      throw new Error('expected ok');
    }
  });

  it('never mutates the input request', async () => {
    const snapshot = JSON.stringify(baseInput);
    await settle(requestExplanation(baseInput, { delayMs: 0 }));
    expect(JSON.stringify(baseInput)).toBe(snapshot);
  });
});

describe('failure handling', () => {
  it('returns a controlled error for a simulated network failure', async () => {
    const result = await settle(requestExplanation(baseInput, { delayMs: 0, simulate: 'network' }));
    expect(result.kind).toBe('error');
    if (result.kind === 'error') expect(result.message).toMatch(/could not be reached/i);
  });

  it('returns a controlled error when the response times out', async () => {
    const result = await settle(
      requestExplanation(baseInput, { delayMs: 0, timeoutMs: 100, simulate: 'timeout' }),
    );
    expect(result.kind).toBe('error');
    if (result.kind === 'error') expect(result.message).toMatch(/too long/i);
  });

  it('returns a controlled error when the mock produces invalid output', async () => {
    const result = await settle(requestExplanation(baseInput, { delayMs: 0, simulate: 'invalid_output' }));
    expect(result.kind).toBe('error');
  });

  it('resolves with the timeout error without hanging forever', async () => {
    const promise = requestExplanation(baseInput, { timeoutMs: 500, simulate: 'timeout' });
    const winner = await Promise.race([
      promise.then((r) => r.kind),
      vi.advanceTimersByTimeAsync(600).then(() => 'pending'),
    ]);
    expect(winner).toBe('error');
  });
});

describe('output contract validation', () => {
  it('accepts a valid explanation', () => {
    const result = validateExplanationOutput('The room is busy then.', false);
    expect(result).toEqual({ kind: 'ok', explanation: 'The room is busy then.' });
  });

  it('rejects empty output', () => {
    expect(validateExplanationOutput('   ', false).kind).toBe('error');
  });

  it('rejects non-string output', () => {
    expect(validateExplanationOutput(42, false).kind).toBe('error');
  });

  it('rejects output longer than 300 characters', () => {
    const long = 'x'.repeat(MAX_EXPLANATION_LENGTH + 1);
    expect(validateExplanationOutput(long, false).kind).toBe('error');
  });

  it('rejects output with more than two sentences', () => {
    expect(validateExplanationOutput('One. Two. Three.', false).kind).toBe('error');
  });

  it('rejects an explanation that contradicts an available decision', () => {
    expect(validateExplanationOutput('This slot cannot be booked.', true).kind).toBe('error');
  });

  it('rejects an explanation that contradicts an unavailable decision', () => {
    expect(validateExplanationOutput('This slot is available for booking.', false).kind).toBe('error');
  });
});

describe('reason code derivation from checker reasons', () => {
  it('maps no reasons to AVAILABLE', () => {
    expect(deriveReasonCode([])).toBe('AVAILABLE');
  });

  it('maps overlap reasons to OVERLAP', () => {
    expect(deriveReasonCode(['Overlaps an existing booking 600-660 (10:00–11:00).'])).toBe('OVERLAP');
  });

  it('maps the new duration message (issue #1) to TOO_LONG', () => {
    expect(deriveReasonCode(['Requested 121 minutes; maximum duration is 120 minutes.'])).toBe('TOO_LONG');
  });

  it('maps blocked-room reasons to BLOCKED', () => {
    expect(deriveReasonCode(['Room is blocked and cannot be booked.'])).toBe('BLOCKED');
  });

  it('maps current-time reasons to PAST_TIME', () => {
    expect(deriveReasonCode(['Start must be after the current time (540 = 09:00).'])).toBe('PAST_TIME');
  });

  it('maps duration reasons to TOO_LONG', () => {
    expect(deriveReasonCode(['Maximum duration is 120 minutes.'])).toBe('TOO_LONG');
  });

  it('maps range reasons to INVALID_RANGE', () => {
    expect(deriveReasonCode(['Start must be between 0 and 1440 (minutes after midnight).'])).toBe('INVALID_RANGE');
  });

  it('maps ordering reasons to INVALID_RANGE', () => {
    expect(deriveReasonCode(['End must be after start.'])).toBe('INVALID_RANGE');
  });

  it('maps non-integer reasons to NOT_WHOLE_NUMBER', () => {
    expect(deriveReasonCode(['Start must be a whole number of minutes.'])).toBe('NOT_WHOLE_NUMBER');
  });
});

describe('prompt building and system instruction', () => {
  it('keeps a short, non-empty system instruction', () => {
    expect(SYSTEM_INSTRUCTION.length).toBeGreaterThan(0);
    expect(SYSTEM_INSTRUCTION.length).toBeLessThanOrEqual(200);
    expect(SYSTEM_INSTRUCTION).toMatch(/never re-evaluate/i);
  });

  it('builds a prompt containing the room, slot, decision and reason code', () => {
    const prompt = buildPrompt(baseInput);
    expect(prompt).toContain('Room B-204');
    expect(prompt).toContain('10:30');
    expect(prompt).toContain('11:30');
    expect(prompt).toContain('not available');
    expect(prompt).toContain('OVERLAP');
  });

  it('builds a prompt that does not call any network', () => {
    expect(typeof buildPrompt(baseInput)).toBe('string');
  });
});

describe('deterministic fallback text', () => {
  it('summarises the checker reasons verbatim for a rejected slot', () => {
    const text = buildFallbackExplanation(
      ['Room is blocked and cannot be booked.', 'Overlaps an existing booking 600-660 (10:00–11:00).'],
      false,
    );
    expect(text).toContain('Room is blocked and cannot be booked');
    expect(text).toContain('Overlaps an existing booking 600-660 (10:00–11:00)');
  });

  it('confirms availability when there are no reasons', () => {
    expect(buildFallbackExplanation([], true)).toMatch(/available/i);
  });

  it('stays within the length limit for long reason lists', () => {
    const reasons = Array.from({ length: 6 }, (_, i) => `Rule ${i + 1} was violated by this request.`);
    expect(buildFallbackExplanation(reasons, false).length).toBeLessThanOrEqual(MAX_EXPLANATION_LENGTH);
  });
});
