const MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000;
const CLOCK_SKEW_MS = 5 * 60 * 1000;

/**
 * Waktu transaksi offline: pakai jam HP jika masuk akal (tidak di masa depan,
 * tidak lebih dari 30 hari lalu), selain itu pakai jam server.
 */
export function resolveTxTime(occurredAt: string | undefined, now = new Date()): Date {
  const time = occurredAt ? Date.parse(occurredAt) : NaN;
  const age = now.getTime() - time;
  if (!(age >= -CLOCK_SKEW_MS && age <= MAX_AGE_MS)) return now;
  return new Date(Math.min(time, now.getTime()));
}
