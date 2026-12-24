/**
 * The learner's NATIVE language: which of the platform's fifteen languages a
 * highlighted word is translated INTO.
 *
 * It is a profile field on app 13 (`native_language`, '' = not chosen). New
 * accounts get a default from where they registered: the country of the
 * visitor's IP address (Cloudflare's public trace endpoint answers `loc=JO`
 * with CORS open), falling back to the browser's time zone, which needs no
 * network at all. Existing accounts keep '' until the user picks a language on
 * the Profile page - nothing here ever writes to an existing profile.
 *
 * Plain module: no Vue, no DOM beyond `fetch` and `Intl`.
 */
import { LOCALES } from '@/i18n/locales';

export const NATIVE_LANGUAGE_IDS: string[] = LOCALES.map((l) => l.id);

/** ISO 3166 alpha-2 country -> one of the platform languages. */
const COUNTRY_LANGUAGE: Record<string, string> = {};
const add = (lang: string, countries: string) =>
    countries.split(' ').forEach((c) => { COUNTRY_LANGUAGE[c] = lang; });

add('ar', 'JO SA AE KW QA BH OM YE IQ SY LB PS EG LY TN DZ MA SD MR SO DJ KM');
add('en', 'US GB IE AU NZ CA JM TT BS BB BZ GY NG GH KE UG ZA ZW ZM BW MW LR SL GM PH SG MT FJ PG');
add('zh', 'CN TW HK MO');
add('ru', 'RU BY KZ KG');
add('tr', 'TR CY');
add('ja', 'JP');
add('ko', 'KR KP');
add('fr', 'FR BE LU MC SN CI ML BF NE TD GN CM GA CG CD BJ TG MG HT RE GP MQ GF NC PF');
add('de', 'DE AT CH LI');
add('es', 'ES MX AR CO PE VE CL EC GT CU BO DO HN PY SV NI CR PA UY PR GQ');
add('pt', 'PT BR AO MZ CV GW ST TL');
add('hi', 'IN');
add('ms', 'MY BN ID');
add('th', 'TH');
add('pl', 'PL');

/** Time zone -> country, for the common zones of every country above. */
const ZONE_COUNTRY: Record<string, string> = {
    'Asia/Amman': 'JO', 'Asia/Riyadh': 'SA', 'Asia/Dubai': 'AE', 'Asia/Kuwait': 'KW',
    'Asia/Qatar': 'QA', 'Asia/Bahrain': 'BH', 'Asia/Muscat': 'OM', 'Asia/Aden': 'YE',
    'Asia/Baghdad': 'IQ', 'Asia/Damascus': 'SY', 'Asia/Beirut': 'LB', 'Asia/Gaza': 'PS',
    'Asia/Hebron': 'PS', 'Africa/Cairo': 'EG', 'Africa/Tripoli': 'LY', 'Africa/Tunis': 'TN',
    'Africa/Algiers': 'DZ', 'Africa/Casablanca': 'MA', 'Africa/Khartoum': 'SD',
    'Asia/Shanghai': 'CN', 'Asia/Urumqi': 'CN', 'Asia/Taipei': 'TW', 'Asia/Hong_Kong': 'HK',
    'Europe/Moscow': 'RU', 'Europe/Minsk': 'BY', 'Asia/Almaty': 'KZ', 'Europe/Istanbul': 'TR',
    'Asia/Tokyo': 'JP', 'Asia/Seoul': 'KR', 'Europe/Paris': 'FR', 'Europe/Brussels': 'BE',
    'Europe/Berlin': 'DE', 'Europe/Vienna': 'AT', 'Europe/Zurich': 'CH', 'Europe/Madrid': 'ES',
    'America/Mexico_City': 'MX', 'America/Argentina/Buenos_Aires': 'AR', 'America/Bogota': 'CO',
    'America/Lima': 'PE', 'America/Santiago': 'CL', 'America/Caracas': 'VE', 'Europe/Lisbon': 'PT',
    'America/Sao_Paulo': 'BR', 'Asia/Kolkata': 'IN', 'Asia/Calcutta': 'IN',
    'Asia/Kuala_Lumpur': 'MY', 'Asia/Jakarta': 'ID', 'Asia/Bangkok': 'TH', 'Europe/Warsaw': 'PL',
    'Europe/London': 'GB', 'Europe/Dublin': 'IE', 'Australia/Sydney': 'AU',
    'Australia/Melbourne': 'AU', 'Pacific/Auckland': 'NZ', 'Asia/Singapore': 'SG',
    'Asia/Manila': 'PH', 'Africa/Lagos': 'NG', 'Africa/Nairobi': 'KE', 'Africa/Johannesburg': 'ZA',
};

export function languageForCountry(country: string | null | undefined): string {
    return COUNTRY_LANGUAGE[String(country || '').toUpperCase()] || '';
}

export function countryFromTimeZone(zone?: string): string {
    let tz = zone;
    if (!tz) {
        try { tz = Intl.DateTimeFormat().resolvedOptions().timeZone; } catch { tz = ''; }
    }
    if (!tz) return '';
    if (ZONE_COUNTRY[tz]) return ZONE_COUNTRY[tz];
    if (tz.startsWith('America/')) return tz.includes('Sao_Paulo') ? 'BR' : 'US';
    if (tz.startsWith('Australia/')) return 'AU';
    return '';
}

/** Country of the visitor's IP, or '' (blocked, offline, slow). */
export async function countryFromIp(timeoutMs = 3500): Promise<string> {
    if (typeof fetch !== 'function') return '';
    const ctrl = typeof AbortController === 'function' ? new AbortController() : null;
    const timer = setTimeout(() => ctrl?.abort(), timeoutMs);
    try {
        const r = await fetch('https://www.cloudflare.com/cdn-cgi/trace', {
            signal: ctrl?.signal, cache: 'no-store', credentials: 'omit',
        });
        if (!r.ok) return '';
        const m = /(?:^|\n)loc=([A-Z]{2})/.exec(await r.text());
        return m ? m[1] : '';
    } catch {
        return '';
    } finally {
        clearTimeout(timer);
    }
}

/** The default native language for a NEW account ('' when nothing is known). */
export async function detectNativeLanguage(): Promise<string> {
    const lang = languageForCountry(await countryFromIp());
    if (lang) return lang;
    return languageForCountry(countryFromTimeZone());
}
