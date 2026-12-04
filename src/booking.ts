export type TimeSlot = { start: number; end: number };

export type BookingRequest = TimeSlot & {
  now: number;
  blocked: boolean;
  bookings: ReadonlyArray<TimeSlot>;
};

export type BookingEvaluation = { allowed: boolean; reasons: string[] };

export const MAX_DURATION = 120;

export function overlaps(aStart: number, aEnd: number, bStart: number, bEnd: number): boolean {
  return aStart < bEnd && aEnd > bStart;
}

export function toHHMM(total: number): string {
  const safe = Math.max(0, Math.min(1440, Math.round(total)));
  if (safe === 1440) return '24:00';
  const h = Math.floor(safe / 60) % 24;
  const m = safe % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function formatRange(a: number, b: number): string {
  return `${a}-${b} (${toHHMM(a)}–${toHHMM(b)})`;
}

export function evaluateBooking({ start, end, now, blocked, bookings }: BookingRequest): BookingEvaluation {
  const reasons: string[] = [];

  if (!Number.isInteger(start)) {
    reasons.push('Start must be a whole number of minutes.');
  }
  if (!Number.isInteger(end)) {
    reasons.push('End must be a whole number of minutes.');
  }
  if (start < 0 || start > 1440) {
    reasons.push('Start must be between 0 and 1440 (minutes after midnight).');
  }
  if (end < 0 || end > 1440) {
    reasons.push('End must be between 0 and 1440 (minutes after midnight).');
  }
  if (!(end > start)) {
    reasons.push('End must be after start.');
  }
  if (!(start > now)) {
    reasons.push(`Start must be after the current time (${now} = ${toHHMM(now)}).`);
  }
  if (end > start && end - start > MAX_DURATION) {
    // Name the requested length so the student sees by how much the slot is too long (issue #1).
    // Keep the phrase "maximum duration": deriveReasonCode() maps it to TOO_LONG.
    reasons.push(`Requested ${end - start} minutes; maximum duration is ${MAX_DURATION} minutes.`);
  }
  if (blocked) {
    reasons.push('Room is blocked and cannot be booked.');
  }
  if (end > start) {
    for (const b of bookings) {
      if (overlaps(start, end, b.start, b.end)) {
        reasons.push(`Overlaps an existing booking ${formatRange(b.start, b.end)}.`);
      }
    }
  }

  return { allowed: reasons.length === 0, reasons };
}

export function canBook(request: BookingRequest): boolean {
  return evaluateBooking(request).allowed;
}
