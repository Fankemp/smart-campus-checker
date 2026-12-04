import { describe, expect, it } from 'vitest';
import { canBook, evaluateBooking, formatRange, toHHMM } from './booking';

const makeFixture = (overrides: Partial<Parameters<typeof canBook>[0]> = {}) => ({
  now: 540,
  blocked: false,
  bookings: [{ start: 600, end: 660 }],
  ...overrides,
});

describe('canBook', () => {
  describe('AC1: invalid time window is rejected', () => {
    it('T02 rejects a slot that starts at the current time', () => {
      expect(canBook({ start: 540, end: 570, ...makeFixture() })).toBe(false);
    });

    it('T03 rejects a zero-duration slot', () => {
      expect(canBook({ start: 720, end: 720, ...makeFixture() })).toBe(false);
    });

    it('T04 rejects a reversed slot', () => {
      expect(canBook({ start: 750, end: 720, ...makeFixture() })).toBe(false);
    });

    it('T05 rejects a slot that ends past the end of the day', () => {
      expect(canBook({ start: 1380, end: 1441, ...makeFixture() })).toBe(false);
    });
  });

  describe('AC2: maximum duration of 120 minutes', () => {
    it('T06 accepts a slot of exactly 120 minutes', () => {
      expect(canBook({ start: 720, end: 840, ...makeFixture() })).toBe(true);
    });

    it('T07 rejects a slot of 121 minutes', () => {
      expect(canBook({ start: 720, end: 841, ...makeFixture() })).toBe(false);
    });
  });

  describe('AC3: blocked room', () => {
    it('T13 rejects a free slot when the room is blocked', () => {
      expect(canBook({ start: 660, end: 720, ...makeFixture({ blocked: true }) })).toBe(false);
    });
  });

  describe('AC4: overlap with existing bookings', () => {
    it('T01 accepts a slot that touches an existing booking at its end', () => {
      expect(canBook({ start: 660, end: 720, ...makeFixture() })).toBe(true);
    });

    it('T08 accepts a slot that touches an existing booking at its start', () => {
      expect(canBook({ start: 570, end: 600, ...makeFixture() })).toBe(true);
    });

    it('T09 rejects a slot that starts inside a booking and runs past its end', () => {
      expect(canBook({ start: 630, end: 690, ...makeFixture() })).toBe(false);
    });

    it('T10 rejects a slot that contains a booking', () => {
      expect(canBook({ start: 570, end: 690, ...makeFixture() })).toBe(false);
    });

    it('T11 rejects a slot that sits inside a booking', () => {
      expect(canBook({ start: 615, end: 645, ...makeFixture() })).toBe(false);
    });

    it('T12 rejects a slot identical to a booking', () => {
      expect(canBook({ start: 600, end: 660, ...makeFixture() })).toBe(false);
    });

    it('T14 accepts a slot when there are no bookings', () => {
      expect(canBook({ start: 630, end: 690, ...makeFixture({ bookings: [] }) })).toBe(true);
    });
  });

  describe('AC5: bookings are not modified', () => {
    it('T15 leaves bookings unchanged after an Available and an Unavailable decision', () => {
      const bookings = [
        { start: 700, end: 760 },
        { start: 600, end: 660 },
      ];
      const snapshot = JSON.stringify(bookings);

      const available = canBook({ start: 660, end: 700, ...makeFixture({ bookings }) });
      const unavailable = canBook({ start: 630, end: 690, ...makeFixture({ bookings }) });

      expect(available).toBe(true);
      expect(unavailable).toBe(false);
      expect(JSON.stringify(bookings)).toBe(snapshot);
    });

    it('T16 returns the same exact decision when called repeatedly with the same bookings', () => {
      const bookings = [{ start: 600, end: 660 }];

      const first = canBook({ start: 630, end: 690, ...makeFixture({ bookings }) });
      const second = canBook({ start: 630, end: 690, ...makeFixture({ bookings }) });
      const firstAvailable = canBook({ start: 660, end: 720, ...makeFixture({ bookings }) });
      const secondAvailable = canBook({ start: 660, end: 720, ...makeFixture({ bookings }) });

      expect(first).toBe(false);
      expect(second).toBe(false);
      expect(firstAvailable).toBe(true);
      expect(secondAvailable).toBe(true);
      expect(JSON.stringify(bookings)).toBe(JSON.stringify([{ start: 600, end: 660 }]));
    });
  });

  describe('justified additional cases', () => {
    it('T17 accepts a slot that exactly fills the gap between two bookings', () => {
      const bookings = [
        { start: 600, end: 660 },
        { start: 720, end: 780 },
      ];
      expect(canBook({ start: 660, end: 720, ...makeFixture({ bookings }) })).toBe(true);
    });

    it('T18 accepts a slot ending exactly at the end of the day', () => {
      expect(canBook({ start: 1380, end: 1440, ...makeFixture() })).toBe(true);
    });

    it('T19 rejects a slot that overlaps a booking that is not first in the list', () => {
      const bookings = [
        { start: 700, end: 760 },
        { start: 600, end: 660 },
      ];
      expect(canBook({ start: 630, end: 690, ...makeFixture({ bookings }) })).toBe(false);
    });
  });
});

describe('evaluateBooking', () => {
  it('returns no reasons for an allowed slot', () => {
    expect(evaluateBooking({ start: 660, end: 720, ...makeFixture() })).toEqual({ allowed: true, reasons: [] });
  });

  it('lists each violated range, time, and duration rule', () => {
    expect(evaluateBooking({ start: -5, end: 1500, ...makeFixture({ bookings: [] }) })).toEqual({
      allowed: false,
      reasons: [
        'Start must be between 0 and 1440 (minutes after midnight).',
        'End must be between 0 and 1440 (minutes after midnight).',
        'Start must be after the current time (540 = 09:00).',
        'Requested 1505 minutes; maximum duration is 120 minutes.',
      ],
    });
  });

  it('reports a blocked room and the overlapping booking range', () => {
    expect(evaluateBooking({ start: 630, end: 690, ...makeFixture({ blocked: true }) })).toEqual({
      allowed: false,
      reasons: [
        'Room is blocked and cannot be booked.',
        'Overlaps an existing booking 600-660 (10:00\u201311:00).',
      ],
    });
  });

  it('reports only the ordering problem for a reversed slot', () => {
    expect(evaluateBooking({ start: 700, end: 650, ...makeFixture() })).toEqual({
      allowed: false,
      reasons: ['End must be after start.'],
    });
  });

  it('agrees with canBook for the same inputs', () => {
    const cases = [
      { start: 660, end: 720 },
      { start: 630, end: 690 },
      { start: 720, end: 841 },
      { start: 540, end: 570 },
    ];
    for (const c of cases) {
      const request = { ...c, ...makeFixture() };
      expect(canBook(request)).toBe(evaluateBooking(request).allowed);
    }
  });
});

describe('regression: booking rules by requirement', () => {
  const frozenBookings = Object.freeze([Object.freeze({ start: 600, end: 660 })]);

  it('AC1 rejects a start one minute before the current time', () => {
    expect(canBook({ start: 539, end: 569, ...makeFixture() })).toBe(false);
  });

  it('AC1 rejects a reversed interval even when both times are after now', () => {
    expect(canBook({ start: 800, end: 760, ...makeFixture() })).toBe(false);
  });

  it('AC2 rejects a 121-minute slot even when the room is otherwise free', () => {
    expect(canBook({ start: 1000, end: 1121, ...makeFixture({ bookings: [] }) })).toBe(false);
  });

  it('AC3 rejects a free slot in a blocked room even with no bookings', () => {
    expect(canBook({ start: 700, end: 760, ...makeFixture({ blocked: true, bookings: [] }) })).toBe(false);
  });

  it('AC4 rejects a slot that starts inside a booking and ends after it', () => {
    expect(canBook({ start: 650, end: 700, ...makeFixture() })).toBe(false);
  });

  it('AC4 accepts a slot that begins exactly when a booking ends', () => {
    expect(canBook({ start: 660, end: 720, ...makeFixture() })).toBe(true);
  });

  it('AC4 accepts a slot that ends exactly when a booking begins', () => {
    expect(canBook({ start: 570, end: 600, ...makeFixture() })).toBe(true);
  });

  it('AC5 keeps frozen fixtures usable and returns the same decisions', () => {
    expect(canBook({ start: 630, end: 690, ...makeFixture({ bookings: frozenBookings }) })).toBe(false);
    expect(canBook({ start: 660, end: 720, ...makeFixture({ bookings: frozenBookings }) })).toBe(true);
    expect(frozenBookings).toEqual([{ start: 600, end: 660 }]);
  });
});

describe('toHHMM and formatRange', () => {
  it('formats minutes after midnight as clock times', () => {
    expect(toHHMM(0)).toBe('00:00');
    expect(toHHMM(615)).toBe('10:15');
    expect(toHHMM(1440)).toBe('24:00');
  });

  it('formats a range with minutes and clock times', () => {
    expect(formatRange(600, 660)).toBe('600-660 (10:00\u201311:00)');
  });
});

describe('regression: non-integer minutes', () => {
  const noBookings = { now: 540, blocked: false, bookings: [] };

  it('rejects fractional start and end minutes', () => {
    expect(canBook({ start: 600.5, end: 660.5, ...noBookings })).toBe(false);
  });

  it('rejects a NaN start', () => {
    expect(canBook({ start: NaN, end: 660, ...noBookings })).toBe(false);
  });

  it('rejects a NaN end', () => {
    expect(canBook({ start: 600, end: NaN, ...noBookings })).toBe(false);
  });

  it('rejects an Infinity end', () => {
    expect(canBook({ start: 600, end: Infinity, ...noBookings })).toBe(false);
  });
});

// Issue #2: regression tests for the duration feedback (fictional fixture only).
describe('regression: duration feedback (issue #1, #2)', () => {
  const fixture = () => makeFixture();

  it('121 minutes: rejected and the reason names the requested length and the limit', () => {
    expect(evaluateBooking({ start: 720, end: 841, ...fixture() })).toEqual({
      allowed: false,
      reasons: ['Requested 121 minutes; maximum duration is 120 minutes.'],
    });
  });

  it('120 minutes: allowed with no reasons', () => {
    expect(evaluateBooking({ start: 720, end: 840, ...fixture() })).toEqual({ allowed: true, reasons: [] });
  });

  it('0 minutes: rejected as an ordering problem, without a duration message', () => {
    expect(evaluateBooking({ start: 720, end: 720, ...fixture() })).toEqual({
      allowed: false,
      reasons: ['End must be after start.'],
    });
  });

  it('overlap keeps its decision and message', () => {
    expect(evaluateBooking({ start: 630, end: 690, ...fixture() }).reasons).toEqual([
      'Overlaps an existing booking 600-660 (10:00–11:00).',
    ]);
  });

  it('blocked room keeps its decision and message', () => {
    expect(evaluateBooking({ start: 660, end: 720, ...makeFixture({ blocked: true }) }).reasons).toEqual([
      'Room is blocked and cannot be booked.',
    ]);
  });

  it('slot starting when the booking ends is allowed', () => {
    expect(canBook({ start: 660, end: 720, ...fixture() })).toBe(true);
  });

  it('slot ending when the booking starts is allowed', () => {
    expect(canBook({ start: 541, end: 600, ...fixture() })).toBe(true);
  });

  it('does not change the existing bookings', () => {
    const input = { start: 720, end: 841, ...fixture() };
    const before = structuredClone(input.bookings);
    evaluateBooking(input);
    expect(input.bookings).toEqual(before);
  });
});
