import { AI_PROVIDER, type approvedAiRequest } from './aiRequest';

type Approved = NonNullable<ReturnType<typeof approvedAiRequest>>;
const unavailable = 'AI er ikke tilgjengelig nå. Du kan fortsatt bruke kartet og skiltguiden.';

export function createAiClient(origin?: string) {
  // Per active app instance. Neither the local key nor the account ID leaves the device.
  const attempts = new Map<string, number[]>();
  return async (input: Approved, uid: string | undefined, signal: AbortSignal) => {
    if (!origin?.trim()) throw new Error(unavailable);
    let url: URL;
    try {
      url = new URL('/v2/ask', origin.trim());
    } catch {
      throw new Error(unavailable);
    }
    if (url.protocol !== 'https:' || url.username || url.password) {
      throw new Error(unavailable);
    }
    const key = uid ? 'account:' + uid : 'guest';
    const cutoff = Date.now() - 60_000;
    for (const [user, times] of attempts) {
      if (times[times.length - 1] <= cutoff) attempts.delete(user);
    }
    const recent = (attempts.get(key) || []).filter(time => time > cutoff);
    if (recent.length >= 5) throw new Error('Du har stilt mange spørsmål. Vent ett minutt og prøv igjen.');
    attempts.set(key, [...recent, Date.now()]);

    // The original Worker accepted questions on every path. Verify the provider
    // before sending personal content, even if an older deployment was restored.
    const check = await fetch(url.href, { method: 'GET', signal, redirect: 'error' });
    if (!check.ok || (await check.json().catch(() => null))?.provider !== AI_PROVIDER ||
        signal.aborted) throw new Error(unavailable);

    const response = await fetch(url.href, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      redirect: 'error',
      signal,
      body: JSON.stringify({ provider: AI_PROVIDER, input }),
    });
    const result = await response.json().catch(() => null);
    if (!response.ok) throw new Error(typeof result?.error === 'string' ? result.error : unavailable);
    if (typeof result?.answer !== 'string' || !result.answer.trim()) throw new Error(unavailable);
    return {
      answer: result.answer,
      parkingIds: Array.isArray(result.parkingIds)
        ? result.parkingIds.filter((id: unknown): id is string => typeof id === 'string').slice(0, 3) : [],
      signCode: typeof result.signCode === 'string' ? result.signCode : '',
      confidence: result.confidence === 'high' || result.confidence === 'medium' ? result.confidence : 'low',
    };
  };
}
