import type { Locale } from '@/domain/types';

// Long-form page text. Kept out of the dictionaries so it is only sent on these pages.

export interface Section { h: string; p?: string[]; list?: string[] }
interface Page { title: string; intro: string; sections: Section[] }

export const PRIVACY: Record<Locale, Page> = {
  en: {
    title: 'Privacy',
    intro: 'VIA works without an account, without tracking and without ads. This page lists everything that leaves your device and why.',
    sections: [
      { h: 'Stored on your device', p: ['Recent places, saved trips, saved places, favourite stops, your options and your language choice. Saved items live in your browser’s storage; the language choice is a cookie named via-lang. None of this is sent anywhere unless you sign in and sync. You can remove it on the Saved page or by clearing this site’s data.'] },
      { h: 'Sent to VIA’s server to answer you', list: [
        'What you type in a place field, to suggest places.',
        'The coordinates of the places you choose, the time and your options, to plan a journey.',
        'Your location, only when you tap “My location” or “Show departures near me”. It is used for that one request.',
      ], p: ['VIA’s server passes these to Digitransit and returns the answer. It does not store them. Server logs record the kind of request, how long it took and any error, without your search text, places or IP address. To stop abuse, the server counts requests per visitor using a salted hash of the IP address, which it forgets within a minute.'] },
      { h: 'Services your browser contacts directly', list: [
        'OpenFreeMap, for map tiles. It sees your IP address and the map area you look at.',
        'HSL’s live vehicle feed (mqtt.hsl.fi), only while live vehicles are shown on the map for a Helsinki-region route.',
        'Operator websites, only when you open a ticket or alert link.',
      ] },
      { h: 'Accounts (optional)', p: ['If you sign in, your email address and the items you choose to sync are stored with Supabase, protected so that only you can read them. You can delete synced data on the Account page at any time; items on this device stay until you remove them.'] },
      { h: 'No tracking', p: ['VIA has no analytics, no advertising and no tracking cookies, so it asks for no consent. If measurement is ever added, it will stay off until you agree to it.'] },
    ],
  },
  fi: {
    title: 'Tietosuoja',
    intro: 'VIA toimii ilman tiliä, ilman seurantaa ja ilman mainoksia. Tällä sivulla kerrotaan kaikki, mikä lähtee laitteeltasi, ja miksi.',
    sections: [
      { h: 'Tallennetaan laitteellesi', p: ['Viimeisimmät paikat, tallennetut matkat, tallennetut paikat, suosikkipysäkit, asetuksesi ja kielivalintasi. Tallennetut kohteet ovat selaimesi tallennustilassa; kielivalinta on eväste nimeltä via-lang. Mitään näistä ei lähetetä minnekään, ellet kirjaudu ja synkronoi. Voit poistaa ne Tallennetut-sivulla tai tyhjentämällä tämän sivuston tiedot.'] },
      { h: 'Lähetetään VIAn palvelimelle vastausta varten', list: [
        'Paikkakenttään kirjoittamasi teksti, jotta voimme ehdottaa paikkoja.',
        'Valitsemiesi paikkojen koordinaatit, aika ja asetuksesi reitin hakemiseksi.',
        'Sijaintisi vain, kun napautat ”Oma sijainti” tai ”Näytä lähdöt lähelläni”. Sitä käytetään vain siihen pyyntöön.',
      ], p: ['VIAn palvelin välittää nämä Digitransitille ja palauttaa vastauksen. Se ei tallenna niitä. Palvelimen lokeihin kirjataan pyynnön tyyppi, kesto ja mahdollinen virhe ilman hakutekstiä, paikkoja tai IP-osoitetta. Väärinkäytösten estämiseksi palvelin laskee pyyntöjä IP-osoitteen suolatun tiivisteen avulla ja unohtaa sen minuutin kuluessa.'] },
      { h: 'Palvelut, joihin selaimesi ottaa suoraan yhteyttä', list: [
        'OpenFreeMap karttakuvia varten. Se näkee IP-osoitteesi ja katsomasi kartta-alueen.',
        'HSL:n ajoneuvojen sijaintipalvelu (mqtt.hsl.fi) vain, kun kartalla näytetään pääkaupunkiseudun reitin ajoneuvoja.',
        'Liikennöitsijöiden sivustot vain, kun avaat lippu- tai häiriölinkin.',
      ] },
      { h: 'Tili (vapaaehtoinen)', p: ['Jos kirjaudut, sähköpostiosoitteesi ja synkronoitavaksi valitsemasi kohteet tallennetaan Supabaseen niin, että vain sinä voit lukea ne. Voit poistaa synkronoidut tiedot Tili-sivulla milloin tahansa; tämän laitteen kohteet säilyvät, kunnes poistat ne.'] },
      { h: 'Ei seurantaa', p: ['VIAssa ei ole analytiikkaa, mainontaa eikä seurantaevästeitä, joten se ei pyydä suostumusta. Jos mittausta joskus lisätään, se on pois päältä, kunnes hyväksyt sen.'] },
    ],
  },
  sv: {
    title: 'Integritet',
    intro: 'VIA fungerar utan konto, utan spårning och utan annonser. Här står allt som lämnar din enhet och varför.',
    sections: [
      { h: 'Sparas på din enhet', p: ['Senaste platser, sparade resor, sparade platser, favorithållplatser, dina inställningar och ditt språkval. Sparade objekt finns i webbläsarens lagring; språkvalet är en kaka som heter via-lang. Inget av detta skickas någonstans om du inte loggar in och synkroniserar. Du kan ta bort det på sidan Sparat eller genom att rensa webbplatsens data.'] },
      { h: 'Skickas till VIAs server för att ge dig svar', list: [
        'Det du skriver i ett platsfält, för att föreslå platser.',
        'Koordinaterna för de platser du väljer, tiden och dina inställningar, för att planera en resa.',
        'Din position, bara när du trycker på ”Min position” eller ”Visa avgångar nära mig”. Den används bara för den förfrågan.',
      ], p: ['VIAs server skickar detta vidare till Digitransit och returnerar svaret. Den sparar det inte. Serverloggarna registrerar typ av förfrågan, hur lång tid den tog och eventuella fel, utan söktext, platser eller IP-adress. För att stoppa missbruk räknar servern förfrågningar med en saltad hash av IP-adressen, som glöms inom en minut.'] },
      { h: 'Tjänster som din webbläsare kontaktar direkt', list: [
        'OpenFreeMap, för kartbilder. Den ser din IP-adress och kartområdet du tittar på.',
        'HSL:s fordonspositioner (mqtt.hsl.fi), bara när fordon visas på kartan för en rutt i huvudstadsregionen.',
        'Trafikföretagens webbplatser, bara när du öppnar en biljett- eller störningslänk.',
      ] },
      { h: 'Konto (frivilligt)', p: ['Om du loggar in sparas din e-postadress och de objekt du väljer att synkronisera hos Supabase, skyddade så att bara du kan läsa dem. Du kan radera synkroniserade data på sidan Konto när som helst; objekt på den här enheten finns kvar tills du tar bort dem.'] },
      { h: 'Ingen spårning', p: ['VIA har ingen analys, ingen reklam och inga spårningskakor, och ber därför inte om samtycke. Om mätning någon gång läggs till är den avstängd tills du godkänner den.'] },
    ],
  },
};

export const SOURCES: { name: string; use: Record<Locale, string>; licence: string; url: string }[] = [
  { name: 'Digitransit', use: { en: 'Routes, timetables, live times, stops, fares, alerts and place search', fi: 'Reitit, aikataulut, reaaliaikaiset ajat, pysäkit, hinnat, häiriöt ja paikkahaku', sv: 'Rutter, tidtabeller, realtid, hållplatser, priser, störningar och platssökning' }, licence: 'CC BY 4.0', url: 'https://digitransit.fi/en/developers/' },
  { name: 'OpenStreetMap', use: { en: 'Streets, paths and places (through Digitransit and the map)', fi: 'Kadut, polut ja paikat (Digitransitin ja kartan kautta)', sv: 'Gator, stigar och platser (via Digitransit och kartan)' }, licence: 'ODbL', url: 'https://www.openstreetmap.org/copyright' },
  { name: 'OpenFreeMap · OpenMapTiles', use: { en: 'Map tiles', fi: 'Karttakuvat', sv: 'Kartbilder' }, licence: 'OpenMapTiles / ODbL', url: 'https://openfreemap.org' },
  { name: 'HSL', use: { en: 'Live vehicle positions in the Helsinki region', fi: 'Ajoneuvojen sijainnit pääkaupunkiseudulla', sv: 'Fordonspositioner i huvudstadsregionen' }, licence: 'CC BY 4.0', url: 'https://www.hsl.fi/en/hsl/open-data' },
  { name: 'Föli', use: { en: 'Live vehicle positions in the Turku region', fi: 'Ajoneuvojen sijainnit Turun seudulla', sv: 'Fordonspositioner i Åboregionen' }, licence: 'CC BY 4.0', url: 'https://data.foli.fi/doc/index' },
];
