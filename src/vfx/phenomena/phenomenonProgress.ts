type EventTime = { startMs: number; durationMs: number };

const clamp01 = (value: number) => Math.max(0, Math.min(1, value));

export function eventProgress(event: EventTime | undefined, elapsed: number) {
  return event ? clamp01((elapsed - event.startMs) / event.durationMs) : 0;
}

export function smoothProgress(value: number, start: number, end: number) {
  const t = clamp01((value - start) / (end - start));
  return t * t * (3 - 2 * t);
}

export function sedimentMotion(form: EventTime | undefined, dissolve: (EventTime & { remainingFraction?: number }) | undefined, elapsed: number) {
  // A new dose dissolves the previous bed. Keep it visible during the approach of the gas.
  const forming = dissolve && (!form || form.durationMs <= 1) ? 1 : eventProgress(form, elapsed);
  const dissolving = eventProgress(dissolve, elapsed);
  const settle = smoothProgress(forming, 0.36, 1);
  const remaining = dissolve?.remainingFraction ?? 0;
  const amount = smoothProgress(forming, 0, 0.30) * (1 - smoothProgress(dissolving, 0, 1) * (1 - remaining));
  const lifted = Math.sin(Math.PI * dissolving) * 0.24;
  return { forming, dissolving, settle, amount, haze: amount * (0.55 + 0.44 * (1 - settle) + lifted) };
}
