// The binding has no billing-plan field. This is a human check, not an API check.
// In particular, do not silently deploy or run inference from an unattended shell.
import { createInterface } from 'node:readline/promises';
import { stdin, stdout } from 'node:process';

let confirmed = false;
if (stdin.isTTY) {
  const rl = createInterface({ input: stdin, output: stdout });
  try {
    console.log('Sjekk at riktig Cloudflare-konto står på Workers Free. Workers Paid kan gi kostnader.');
    confirmed = (await rl.question('Skriv FREE hvis du har kontrollert dette, ellers trykk Enter. ')).trim() === 'FREE';
  } finally {
    rl.close();
  }
}
if (!confirmed) {
  console.error('Stoppet før kontakt med Cloudflare. Gratisplanen er ikke bekreftet.');
  process.exitCode = 1;
}
