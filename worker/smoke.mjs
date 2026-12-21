// Optional live test. Only public traffic signs from the bundled guide are sent.
import { readFile } from 'node:fs/promises';
import Jimp from 'jimp-compact';

const origin = process.argv[2] || process.env.EXPO_PUBLIC_PARKSMART_AI_URL;
if (!origin) throw new Error('Oppgi Worker-adressen eller sett EXPO_PUBLIC_PARKSMART_AI_URL i .env.');
const endpoint = new URL('/v2/ask', origin);
if (endpoint.protocol !== 'https:' || endpoint.username || endpoint.password) throw new Error('Bruk en HTTPS-adresse uten innloggingsinformasjon.');
const provider = 'cloudflare-gemma-4';

async function ask(input) {
  const res = await fetch(endpoint, {
    method: 'POST', redirect: 'error', signal: AbortSignal.timeout(30_000),
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ provider, input })
  });
  const data = await res.json();
  if (!res.ok || !data?.answer?.trim()) throw new Error(data?.error || 'Ingen gyldig respons.');
  return data;
}

const html = await readFile(new URL('../assets/design/parksmart.html', import.meta.url), 'utf8');
const signs = JSON.parse(html.match(/const SIGN_GUIDE=(\[.*?\]);<\/script>/s)[1]);
const check = await fetch(endpoint, { redirect: 'error', signal: AbortSignal.timeout(10_000) });
if (!check.ok || (await check.json()).provider !== provider) throw new Error('Serveren bekreftet ikke Gemma 4. Ikke noe innhold sendt.');
console.log('Teksttest', (await ask({ question: 'Hva betyr makstid på et parkeringsskilt?' })).answer);
for (const code of ['370', '372', '552']) {
  const sign = signs.find(item => item.code === code);
  const picture = await Jimp.read(Buffer.from(sign.image.split(',')[1], 'base64'));
  const jpeg = await picture.background(0xffffffff).resize(320, 320).quality(90).getBufferAsync(Jimp.MIME_JPEG);
  const result = await ask({
    question: 'Hvilket norsk hovedskilt viser bildet? Oppgi skiltets navn og forklar kort hva det betyr.',
    imageDataUrl: 'data:image/jpeg;base64,' + jpeg.toString('base64')
  });
  const correct = result.signCode === code && result.parkingIds?.length === 0;
  console.log(correct ? 'OK' : 'Kontroller', code, sign.title, '– fikk', result.signCode || 'ukjent nummer', result.answer);
  if (!correct) process.exitCode = 1;
}
