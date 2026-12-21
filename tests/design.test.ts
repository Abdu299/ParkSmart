import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { isAllowedExternalLink } from '../src/design/externalLinks';
const source=readFileSync(new URL('../assets/design/reference.html',import.meta.url),'utf8');
const output=readFileSync(new URL('../assets/design/parksmart.html',import.meta.url),'utf8');
function signs(html:string){return [...html.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/g)].map(m=>m[1]).find(s=>s.startsWith('const SIGN_GUIDE='));}
test('All original sign images, text, sources and 298 signs are preserved byte for byte',()=>{
 assert.equal(signs(output),signs(source));const data=JSON.parse(signs(output)!.slice('const SIGN_GUIDE='.length).replace(/;\s*$/,''));assert.equal(data.length,298);
});
test('Every original page is retained with profile login and a working AI chat shell',()=>{
 const home=output.match(/<section id="home"[\s\S]*?<\/section>/)?.[0]||'';
 for(const id of [...source.matchAll(/<section id="([^"]+)"/g)].map(m=>m[1]))assert.ok(output.includes(`<section id="${id}"`),id);
 assert.ok(output.includes('Spør om parkering …'));assert.ok(output.includes('submitAiQuestion(event)'));assert.ok(output.includes('ai-keyboard-open'));assert.ok(output.includes('visualViewport'));assert.ok(output.includes('Logg inn for å lagre favoritter og parkeringsvalg.'));
 assert.ok(output.includes('requestHomeLocation()'));assert.ok(!output.includes('<span id="homearea">Oslo sentrum</span>'));
 assert.ok(output.includes("parkingMap.hasLayer(parkingMap._popup)"));
 assert.ok(output.includes("parkingMap.on('popupclose'"));
 assert.ok(output.includes('GRATIS NÅ'));assert.ok(output.includes('parking-free-now'));
 assert.ok(output.includes('submitAuthLogin(event)'));assert.ok(output.includes('submitAuthRegistration(event)'));
 assert.ok(output.includes('toggleAuthPassword'));assert.ok(output.includes('Glemt passord?'));
 assert.ok(!output.includes('Innlogging kommer i en senere versjon.'));
 assert.ok(output.includes('Favorittplasser'));assert.ok(output.includes('Ingen favorittplasser funnet'));
 assert.ok(output.includes("setParkSmartTheme('system')"));assert.ok(output.includes("setProfileVehicle('MC')"));
 assert.ok(output.includes('resetSignedInPassword()'));
 assert.ok(output.includes('Slett konto'));
 assert.match(output, /<button id="deleteAccountButton" (?![^>]*disabled)[^>]*aria-controls="deleteAccountDialog"/);
 assert.ok(output.includes('id="deleteAccountPassword" type="password" autocomplete="current-password"'));
 assert.ok(output.includes('id="cancelDeleteAccount"'));assert.ok(output.includes('Slett permanent'));
 assert.ok(output.includes('favoriteButton(p.id'));assert.ok(output.includes('toggleFavorite'));
 assert.ok(output.includes('<section id="favorites"'));assert.ok(output.includes('openFavoritesPage()'));
 assert.ok(output.includes('favoriteSearch'));assert.ok(output.includes('favoriteAreaFilters'));
 assert.ok(output.includes('toggleFavoriteArea'));assert.ok(output.includes('favoriteBrowseList'));
 assert.ok(output.includes('favorite-trash'));assert.ok(output.includes('requestFavoriteDelete'));
 assert.ok(output.includes('Vil du faktisk slette'));assert.ok(output.includes('parksmart-favorites:'));
 assert.ok(output.includes('data-tab="scan"'));assert.ok(output.includes('<span>Skann skilt</span>'));assert.ok(output.includes('openScanTab()'));
 assert.ok(output.indexOf('data-tab="scan"') < output.indexOf('data-tab="ai"'));
 assert.ok(output.includes('scanAiPending'));assert.ok(output.includes('analyzeSignPhotoWithAi'));
 assert.ok(output.includes("target: 'ai'"));assert.ok(output.includes('Forklar dette parkeringsskiltet'));
 assert.ok(output.includes('ai-message-photo'));assert.ok(output.includes('ai-sign-guide-card'));
 assert.ok(output.includes('findGuideSign'));assert.ok(output.includes('openGuideSign(sign.id)'));
 assert.ok(output.includes('packet.signCode'));assert.ok(output.includes("descriptionCode"));
 assert.ok(output.includes("sign ? openGuideSign(sign.id) : go('guide')"));
 assert.ok(output.includes('const parking = signOnly ? [] : relevantParking(question)'));
 assert.ok(output.includes('hideAiPhotoPreview()'));assert.ok(output.includes('input().blur()'));
 assert.ok(!output.includes("setBusy(false);\n    input()?.focus({ preventScroll: true });"));
 assert.ok(output.includes("['Grønland', 59.9127, 10.7600"));
 assert.ok(output.includes('requestedArea(question)'));assert.ok(output.includes('area?.center || appPerson'));
 assert.ok(output.includes("' til ' + area.name"));
 assert.ok(!output.includes('<span style="margin-left:auto">🎙</span>'));
 assert.ok(!output.includes('<span class="symbol">🔎</span>'));
 assert.ok(!output.includes('<div class="photo" style="height:55px;width:75px"></div>'));
 assert.ok(output.includes('class="scroll home-v3"'));assert.ok(output.includes('class="home-v3-services"'));
 assert.ok(output.includes('class="vehicle home-v3-vehicles"'));assert.ok(output.includes('Parkering etter kl. 20'));
 assert.ok(!home.includes('🚘'));assert.ok(!home.includes('🏍'));assert.ok(!home.includes('🚲'));
 assert.ok(!output.includes('🚘 Bil'));assert.ok(!output.includes('🏍 MC'));
 assert.ok(output.includes('class="profile-vehicle-icon"'));
 assert.ok(!output.includes('<span>🛴</span>Elsparkesykkel'));
 assert.ok(!output.includes('<option>Elsparkesykkel</option>'));
 assert.ok(output.includes("type:'bikeRefresh'"));
 assert.ok(output.includes("packet.type === 'bikeData'"));
 assert.ok(output.includes('SYKLER Å HENTE'));
 assert.ok(output.includes('LEDIGE LÅSER'));
});

test('The signed-in profile keeps account controls without unfinished personal details', () => {
 const profile = output.match(/<div id="authSignedIn"[\s\S]*?id="authProfileStatus"/)?.[0] ?? '';
 assert.match(profile, /id="authUserEmail"/);
 assert.match(profile, /Endre passord/);
 assert.match(profile, /Slett konto/);
 assert.match(profile, /Logg ut/);
 assert.doesNotMatch(profile, /Personlige opplysninger|Kommer snart|profile-action-soon/i);
});

test('Profile links open the correct public privacy and support pages in order', () => {
 const group = output.match(/<div class="auth-card profile-info"[^>]*>([\s\S]*?)<\/div>/)?.[1] ?? '';
 const links = [...group.matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a>/g)];
 assert.doesNotMatch(group, /Kommer snart|disabled|profile-action-soon/);
 const destinations = links.map(([, attributes, body]) => {
  const href = attributes.match(/href="([^"]+)"/)?.[1];
  assert.ok(href && isAllowedExternalLink(new URL(href)));
  assert.match(attributes, /target="_blank"/);
  assert.match(attributes, /rel="noopener noreferrer"/);
  return [body.match(/<strong>(.*?)<\/strong>/)?.[1], href];
 });
 assert.deepEqual(destinations, [
  ['Personvern', 'https://smarkpark-phi.vercel.app/vilkar-og-personvern'],
  ['Hjelp og kundeservice', 'https://smarkpark-phi.vercel.app/hjelp'],
 ]);
});

test('Only the two exact ParkSmart pages are added to the external link allowlist', () => {
 for (const url of [
  'http://smarkpark-phi.vercel.app/hjelp',
  'https://smarkpark-phi.vercel.app/other',
  'https://smarkpark-phi.vercel.app/hjelp?redirect=elsewhere',
  'https://smarkpark-phi.vercel.app.example.com/hjelp',
  'https://other.vercel.app/hjelp',
 ]) assert.equal(isAllowedExternalLink(new URL(url)), false, url);
 assert.ok(isAllowedExternalLink(new URL('https://www.oslo.kommune.no/parkering/')));
});

test('Only confirmed account deletion removes local favorites, even after sign-out', () => {
 const storage = new Map([['parksmart-favorites:first', '[]'], ['parksmart-favorites:second', '[]']]);
 const window = {
  localStorage: {
   getItem: (key: string) => storage.get(key),
   removeItem: (key: string) => storage.delete(key),
  },
  ParkSmartNative: { receive: (_packet: unknown) => {} },
 };
 const document = {
  getElementById: (id: string) => ['favoriteSearch', 'favoriteDeleteText'].includes(id) ? {} : null,
  querySelectorAll: () => [],
 };
 runInNewContext(readFileSync(new URL('../src/design/favorites.js', import.meta.url), 'utf8'), {
  window, document, PARKING_DATA: [],
 });
 const receive = window.ParkSmartNative.receive;
 receive({ type: 'authState', user: { uid: 'first' } });
 receive({ type: 'authError', message: 'Feil passord.' });
 receive({ type: 'authState', user: null });
 assert.equal(storage.size, 2);
 receive({ type: 'authState', user: { uid: 'second' } });
 receive({ type: 'authDeleted', uid: 'first' });
 assert.deepEqual([...storage.keys()], ['parksmart-favorites:second']);
});
