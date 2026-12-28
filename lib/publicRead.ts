/**
 * Anonymous, idempotent storefront reads only. Keep the original four-second
 * deadline, reserving the last part for one fresh request if a connection
 * stalls. Supabase returns an aborted fetch as an error in the response.
 */
export async function publicRead<T extends { error: { message: string } | null }>(
  query: (signal: AbortSignal) => PromiseLike<T>,
): Promise<T> {
  const deadline = performance.now() + 4000;
  const signal = AbortSignal.timeout(2600);
  const first = await query(signal);
  if (!signal.aborted || !first.error?.message.includes("TimeoutError")) return first;
  const remaining = Math.floor(deadline - performance.now());
  if (remaining < 250) return first;
  return await query(AbortSignal.timeout(remaining));
}
