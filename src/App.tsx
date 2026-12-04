import { useMemo, useRef, useState } from 'react';
import { Clock, DoorClosed, CheckCircle2, XCircle, CalendarClock, ShieldAlert, Sparkles, LoaderCircle, RefreshCw } from 'lucide-react';
import { evaluateBooking, formatRange, MAX_DURATION, toHHMM, type TimeSlot } from '@/booking';
import {
  buildFallbackExplanation,
  deriveReasonCode,
  requestExplanation,
  type ExplanationFailureSimulation,
  type ExplanationOutput,
} from '@/explanation';

type Result =
  | { kind: 'available' }
  | { kind: 'unavailable'; reasons: string[] };

type ExplanationState =
  | { kind: 'idle' }
  | { kind: 'loading' }
  | { kind: 'done'; text: string }
  | { kind: 'failed'; detail: string; summary: string };

function isIntegerInput(value: string): boolean {
  return /^-?\d+$/.test(value.trim()) && value.trim().length <= 5;
}

const NOW = 540;
const EXISTING_BOOKINGS: TimeSlot[] = [{ start: 600, end: 660 }];
const ROOM_NAME = 'Room B-204';

const SIMULATION_OPTIONS: Array<{ value: ExplanationFailureSimulation; label: string }> = [
  { value: 'none', label: 'Normal' },
  { value: 'network', label: 'Network error' },
  { value: 'timeout', label: 'Timeout' },
  { value: 'invalid_output', label: 'Invalid output' },
];



function App() {
  const [startInput, setStartInput] = useState('');
  const [endInput, setEndInput] = useState('');
  const [blocked, setBlocked] = useState(false);
  const [result, setResult] = useState<Result | null>(null);
  const [explanation, setExplanation] = useState<ExplanationState>({ kind: 'idle' });
  const [simulation, setSimulation] = useState<ExplanationFailureSimulation>('none');
  const requestSeq = useRef(0);

  const inputError = useMemo(() => {
    if (startInput.trim() === '' && endInput.trim() === '') return null;
    if (startInput.trim() !== '' && !isIntegerInput(startInput)) {
      return 'Start must be a whole number of at most 5 digits.';
    }
    if (endInput.trim() !== '' && !isIntegerInput(endInput)) {
      return 'End must be a whole number of at most 5 digits.';
    }
    return null;
  }, [startInput, endInput]);

  const startPreview = useMemo(() => {
    const n = Number(startInput);
    return startInput !== '' && isIntegerInput(startInput) && n >= 0 && n <= 1440 ? toHHMM(n) : null;
  }, [startInput]);

  const endPreview = useMemo(() => {
    const n = Number(endInput);
    return endInput !== '' && isIntegerInput(endInput) && n >= 0 && n <= 1440 ? toHHMM(n) : null;
  }, [endInput]);

  function clearTransientState() {
    // Invalidate any in-flight explanation request whenever the checked result goes away.
    requestSeq.current += 1;
    setResult(null);
    setExplanation({ kind: 'idle' });
  }

  function handleCheck() {
    requestSeq.current += 1;
    const startValid = isIntegerInput(startInput);
    const endValid = isIntegerInput(endInput);

    if (!startValid || !endValid) {
      const reasons: string[] = [];
      if (!startValid) reasons.push('Start must be a whole number of at most 5 digits.');
      if (!endValid) reasons.push('End must be a whole number of at most 5 digits.');
      setResult({ kind: 'unavailable', reasons });
      setExplanation({ kind: 'idle' });
      return;
    }

    const evaluation = evaluateBooking({
      start: Number(startInput),
      end: Number(endInput),
      now: NOW,
      blocked,
      bookings: EXISTING_BOOKINGS,
    });
    setResult(evaluation.allowed ? { kind: 'available' } : { kind: 'unavailable', reasons: evaluation.reasons });
    setExplanation({ kind: 'idle' });
  }

  function handleReset() {
    setStartInput('');
    setEndInput('');
    setBlocked(false);
    clearTransientState();
  }

  async function handleExplain() {
    if (result === null || explanation.kind === 'loading') return;
    setExplanation({ kind: 'loading' });
    const requestId = requestSeq.current;
    const isAvailable = result.kind === 'available';
    const output: ExplanationOutput = await requestExplanation(
      {
        roomLabel: ROOM_NAME,
        start: Number(startInput),
        end: Number(endInput),
        isAvailable,
        reasonCode: deriveReasonCode(isAvailable ? [] : result.reasons),
      },
      { simulate: simulation },
    );
    if (requestId !== requestSeq.current) return;
    if (output.kind === 'ok') {
      setExplanation({ kind: 'done', text: output.explanation });
    } else {
      const summary = buildFallbackExplanation(
        isAvailable ? [] : result.reasons,
        isAvailable,
      );
      setExplanation({ kind: 'failed', detail: output.message, summary });
    }
  }

  return (
    <div className="min-h-screen bg-gradient-to-b from-slate-100 to-slate-200 text-slate-900">
      <div className="mx-auto flex min-h-screen max-w-3xl flex-col px-4 py-8 sm:py-12">
        <header className="mb-6 flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-slate-900 text-white shadow-sm">
            <DoorClosed className="h-6 w-6" />
          </div>
          <div>
            <h1 className="text-xl font-semibold leading-tight sm:text-2xl">
              Smart Campus Room Availability Checker
            </h1>
            <p className="text-sm text-slate-500">Prototype · {ROOM_NAME} · check-only (no booking is created)</p>
          </div>
        </header>

        <section className="mb-5 grid grid-cols-1 gap-3 sm:grid-cols-3">
          <InfoCard icon={<CalendarClock className="h-5 w-5" />} label="Current time" value={`${toHHMM(NOW)} (${NOW})`} />
          <InfoCard
            icon={<Clock className="h-5 w-5" />}
            label="Existing bookings"
            value={EXISTING_BOOKINGS.map((b) => `${toHHMM(b.start)}–${toHHMM(b.end)}`).join(', ')}
          />
          <InfoCard icon={<ShieldAlert className="h-5 w-5" />} label="Max duration" value={`${MAX_DURATION} min`} />
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
          <h2 className="mb-4 text-base font-semibold text-slate-800">Check a time slot</h2>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <NumberField
              label="Start (minutes after midnight)"
              value={startInput}
              onChange={(v) => {
              setStartInput(v);
              clearTransientState();
            }}
              hint={startPreview ? `= ${startPreview}` : 'e.g. 600'}
            />
            <NumberField
              label="End (minutes after midnight)"
              value={endInput}
              onChange={(v) => {
              setEndInput(v);
              clearTransientState();
            }}
              hint={endPreview ? `= ${endPreview}` : 'e.g. 720'}
            />
          </div>

          <label className="mt-4 flex cursor-pointer items-center gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3 select-none">
            <input
              type="checkbox"
              checked={blocked}
              onChange={(e) => {
                setBlocked(e.target.checked);
                clearTransientState();
              }}
              className="h-5 w-5 rounded border-slate-400 text-slate-900 accent-slate-900"
            />
            <span className="text-sm text-slate-700">Room is blocked (simulate blocked room)</span>
          </label>

          <div className="mt-5 flex flex-col gap-3 sm:flex-row">
            <button
              type="button"
              onClick={handleCheck}
              className="flex-1 rounded-xl bg-slate-900 px-4 py-3 text-base font-medium text-white shadow-sm transition hover:bg-slate-800 active:scale-[0.99]"
            >
              Check availability
            </button>
            <button
              type="button"
              onClick={handleReset}
              className="rounded-xl border border-slate-300 bg-white px-4 py-3 text-base font-medium text-slate-700 transition hover:bg-slate-50 active:scale-[0.99]"
            >
              Reset
            </button>
          </div>
        </section>

        <section className="mt-5">
          {inputError !== null && (
            <p className="mb-3 rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm font-medium text-amber-900" role="alert">
              {inputError}
            </p>
          )}
          {result === null ? (
            <p className="rounded-xl border border-dashed border-slate-300 bg-white/60 p-4 text-sm text-slate-500">
              Enter a start and end time, then tap “Check availability” to see the result.
            </p>
          ) : (
            <>
              {result.kind === 'available' ? (
                <ResultBanner
                  tone="success"
                  icon={<CheckCircle2 className="h-6 w-6" />}
                  title="Available"
                  lines={[`Slot ${formatRange(Number(startInput), Number(endInput))} is available for booking.`]}
                />
              ) : (
                <ResultBanner
                  tone="error"
                  icon={<XCircle className="h-6 w-6" />}
                  title="Unavailable"
                  lines={result.reasons}
                />
              )}
              <ExplanationPanel
                state={explanation}
                onExplain={handleExplain}
              />
              <label className="mt-3 flex flex-col gap-1 rounded-xl border border-dashed border-slate-300 bg-white/60 p-3 sm:flex-row sm:items-center sm:gap-3">
                <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Mock adapter test mode
                </span>
                <span className="text-xs text-slate-500 sm:flex-1">Only affects the explanation, never the availability result.</span>
                <select
                  value={simulation}
                  onChange={(e) => {
                    setSimulation(e.target.value as ExplanationFailureSimulation);
                    setExplanation({ kind: 'idle' });
                  }}
                  className="rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-sm text-slate-800 shadow-sm outline-none transition focus:border-slate-900 focus:ring-2 focus:ring-slate-900/10"
                >
                  {SIMULATION_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </label>
            </>
          )}
        </section>

        <footer className="mt-auto pt-8 text-xs text-slate-400">
          Fictional prototype data. This tool only checks availability — it never creates, confirms, or modifies a booking.
        </footer>
      </div>
    </div>
  );
}

function ExplanationPanel({
  state,
  onExplain,
}: {
  state: ExplanationState;
  onExplain: () => void;
}) {
  if (state.kind === 'idle') {
    return (
      <button
        type="button"
        onClick={onExplain}
        className="mt-3 inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 shadow-sm transition hover:bg-slate-50 active:scale-[0.99]"
      >
        <Sparkles className="h-4 w-4 text-slate-500" />
        Explain this result
      </button>
    );
  }

  if (state.kind === 'loading') {
    return (
      <div className="mt-3 flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm text-slate-600" role="status">
        <LoaderCircle className="h-4 w-4 animate-spin text-slate-500" />
        Preparing explanation…
      </div>
    );
  }

  const failed = state.kind === 'failed';
  return (
    <div
      className={`mt-3 rounded-xl border p-4 ${
        failed ? 'border-slate-300 bg-slate-100 text-slate-800' : 'border-sky-200 bg-sky-50 text-sky-900'
      }`}
    >
      <div className="flex items-start gap-2.5">
        <Sparkles className={`mt-0.5 h-4 w-4 shrink-0 ${failed ? 'text-slate-500' : 'text-sky-600'}`} />
        <div className="min-w-0">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
            {failed
              ? 'AI explanation unavailable — summary from the official checker'
              : 'Generated explanation (mock AI) — the decision above is the official result'}
          </p>
          <p className="mt-1.5 text-sm leading-relaxed">{failed ? state.summary : state.text}</p>
          {failed && (
            <p className="mt-1 text-xs text-slate-500">{state.detail}</p>
          )}
          {failed && (
            <button
              type="button"
              onClick={onExplain}
              className="mt-2 inline-flex items-center gap-1.5 text-sm font-medium text-slate-700 underline decoration-slate-400 underline-offset-2 transition hover:text-slate-900"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Try again
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

function InfoCard({ icon, label, value }: { icon: React.ReactNode; label: string; value: string }) {
  return (
    <div className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
      <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-slate-100 text-slate-700">{icon}</div>
      <div className="min-w-0">
        <div className="text-xs font-medium uppercase tracking-wide text-slate-500">{label}</div>
        <div className="truncate text-sm font-semibold text-slate-800">{value}</div>
      </div>
    </div>
  );
}

function NumberField({
  label,
  value,
  onChange,
  hint,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  hint: string;
}) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-sm font-medium text-slate-700">{label}</span>
      <div className="flex items-center gap-2">
        <input
          type="text"
          inputMode="numeric"
          pattern="[0-9]*"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder="0–1440"
          className="w-full rounded-xl border border-slate-300 bg-white px-3 py-3 text-base text-slate-900 shadow-sm outline-none transition focus:border-slate-900 focus:ring-2 focus:ring-slate-900/10"
        />
        <span className="min-w-[64px] text-right text-sm font-medium text-slate-500">{hint}</span>
      </div>
    </label>
  );
}

function ResultBanner({
  tone,
  icon,
  title,
  lines,
}: {
  tone: 'success' | 'error';
  icon: React.ReactNode;
  title: string;
  lines: string[];
}) {
  const styles =
    tone === 'success'
      ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
      : 'border-rose-200 bg-rose-50 text-rose-900';
  const iconColor = tone === 'success' ? 'text-emerald-600' : 'text-rose-600';
  return (
    <div className={`rounded-2xl border p-5 shadow-sm ${styles}`} role="status">
      <div className="flex items-center gap-3">
        <span className={iconColor}>{icon}</span>
        <h3 className="text-lg font-semibold">{title}</h3>
      </div>
      <ul className="mt-3 space-y-1.5 pl-1 text-sm">
        {lines.map((line, i) => (
          <li key={i} className="leading-relaxed">
            {line}
          </li>
        ))}
      </ul>
    </div>
  );
}

export default App;
