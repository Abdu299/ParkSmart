export const AI_PROVIDER = 'cloudflare-gemma-4';

const placeFields = [
  'id', 'name', 'address', 'type', 'distanceMeters', 'status', 'statusDetail',
  'isFreeNow', 'payment', 'maxStay', 'feeHours', 'regular', 'electric',
  'chargingSpaces', 'hcSpaces', 'source', 'fetchedAt',
] as const;

function pickFields(value: unknown, fields: readonly string[]) {
  if (!value || typeof value !== 'object') return {};
  const item = value as Record<string, unknown>;
  return Object.fromEntries(fields.filter(key =>
    item[key] === null || ['string', 'number', 'boolean'].includes(typeof item[key])
  ).map(key => [key, item[key]]));
}

// Allow only the fields approved in the dialog for this request. The UI uses
// GPS to rank places locally, so the Worker never needs the device coordinates.
export function approvedAiRequest(packet: Record<string, unknown>) {
  if (!packet.consent || typeof packet.consent !== 'object') return null;
  const consent = packet.consent as Record<string, unknown>;
  if (consent.provider !== AI_PROVIDER || consent.approved !== true ||
      typeof packet.requestId !== 'string' || !packet.requestId ||
      consent.requestId !== packet.requestId) return null;

  const question = typeof packet.question === 'string' ? packet.question.trim().slice(0, 500) : '';
  if (!question) return null;
  const photo = packet.imageDataUrl;
  if (photo != null && (consent.photo !== true || typeof photo !== 'string' ||
      !photo.startsWith('data:image/jpeg;base64,') || photo.length > 4_500_000)) return null;

  return {
    question,
    ...(photo ? { imageDataUrl: photo } : {}),
    ...(!photo && consent.history === true && Array.isArray(packet.history)
      ? { history: packet.history.slice(-8).map(message => pickFields(message, ['role', 'text'])) } : {}),
    ...(!photo && consent.parking === true && Array.isArray(packet.parking)
      ? { parking: packet.parking.slice(0, 8).map(place => pickFields(place, placeFields)) } : {}),
  };
}
