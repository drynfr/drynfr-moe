// Very Strict Bilingual Profanity, Hate-Speech, SARA, NSFW & Spam/Phishing Filter (ID + EN)
// Defeats leetspeak (4nj1ng, k0nt0l), censor wildcards (f*ck, a*j*ng),
// dotted/spaced evasion (a.n.j.i.n.g, f u c k), repeated letters (fuuuuck, anjiiing),
// and Unicode homoglyphs / diacritics without false-positiving anime/music titles.

const HOMOGLYPH_MAP = {
  // Cyrillic & Greek lookalikes
  а: 'a', в: 'b', с: 'c', е: 'e', н: 'h', і: 'i', ї: 'i', ј: 'j',
  к: 'k', м: 'm', о: 'o', р: 'p', ѕ: 's', т: 't', у: 'y', х: 'x',
  α: 'a', β: 'b', ε: 'e', ι: 'i', κ: 'k', ν: 'n', ο: 'o', ρ: 'p',
  τ: 't', υ: 'u', χ: 'x', ß: 'ss', ø: 'o', æ: 'ae', œ: 'oe', ð: 'd',
  ł: 'l', đ: 'd',
};

const LEET_MAP_I = {
  '0': 'o',
  '1': 'i',
  '!': 'i',
  '|': 'i',
  '2': 'z',
  '3': 'e',
  '4': 'a',
  '@': 'a',
  '5': 's',
  '$': 's',
  '6': 'g',
  '7': 't',
  '+': 't',
  '8': 'b',
  '9': 'g',
};

const LEET_MAP_L = {
  ...LEET_MAP_I,
  '1': 'l',
  '|': 'l',
};

// 1. Link, URL shortener, chat invite, phishing & judol/scam patterns
const LINK_AND_PHISHING_PATTERNS = [
  /\b(?:https?|ftp|ws|wss)\s*:\s*\/\//i,
  /\bwww\.[a-z0-9-]{2,}\.[a-z]{2,}/i,
  /\b(?:bit\.ly|tinyurl\.com|t\.co|goo\.gl|is\.gd|cutt\.ly|rb\.gy|rebrand\.ly|shorturl\.at|s\.id|linktr\.ee|t\.me|telegram\.me|wa\.me|discord\.gg)\s*\/\S+/i,
  /\b[a-z0-9](?:[a-z0-9-]{1,61}[a-z0-9])?\.(?:com|net|org|io|co|id|xyz|top|vip|site|online|click|link|shop|store|club|info|biz|ru|cn|tk|ml|ga|cf|gq|pw|cc|bet|casino|win|porn|sex|xxx)(?:\/[^\s]*)?\b/i,
  /\b(?:slot\s*gacor|slot88|judol|judi\s*online|maxwin|rtp\s*live|rtp\s*slot|situs\s*gacor|bandar\s*togel|togel\s*online|sbobet|zeus88|olympus88|depo\s*pulsa|free\s*nitro|steam\s*gift|crypto\s*giveaway|airdrop\s*claim|seed\s*phrase|verify\s*your\s*wallet)\b/i,
];

// 2. Censor-wildcard regexes (catches f*ck, f**k, sh*t, b*tch, a*j*ng, k*nt*l, m*m*k, ng*nt*t, b*ngs*t, g*bl*k, j*nc*k)
const CENSOR_SYM = `[\\*#_~^\\-\\.\\?@!xX]`;
const WILDCARD_PATTERNS = [
  new RegExp(`\\bf(?:${CENSOR_SYM}|[u4@v])+c?k+(?:er|ing|s)?\\b`, 'i'),
  new RegExp(`\\bs[h#]?(?:${CENSOR_SYM})+t+(?:ty|s)?\\b`, 'i'),
  new RegExp(`\\bb(?:${CENSOR_SYM})+t?ch(?:es)?\\b`, 'i'),
  new RegExp(`\\bc(?:${CENSOR_SYM})+nt(?:s)?\\b`, 'i'),
  new RegExp(`\\bd(?:${CENSOR_SYM})+ck(?:s|head)?\\b`, 'i'),
  new RegExp(`\\bp(?:${CENSOR_SYM})+ssy\\b`, 'i'),
  new RegExp(`\\bn(?:${CENSOR_SYM})+gg(?:a|er|s|3r|4)?\\b`, 'i'),
  new RegExp(`\\b[a4@](?:${CENSOR_SYM}|n)+j(?:${CENSOR_SYM}|[i1!e3])+n?g\\b`, 'i'),
  new RegExp(`\\bk(?:${CENSOR_SYM}|[o0])+n(?:${CENSOR_SYM}|t)+(?:${CENSOR_SYM}|[o0])*[l1]\\b`, 'i'),
  new RegExp(`\\bm(?:${CENSOR_SYM}|[e3])+m(?:${CENSOR_SYM}|[e3])+k\\b`, 'i'),
  new RegExp(`\\bng(?:${CENSOR_SYM}|[e3])+n?t(?:${CENSOR_SYM}|[o0])+[td]\\b`, 'i'),
  new RegExp(`\\bb(?:${CENSOR_SYM}|[a4@])+n?gs(?:${CENSOR_SYM}|[a4@])+t\\b`, 'i'),
  new RegExp(`\\bb(?:${CENSOR_SYM}|[a4@])+j(?:${CENSOR_SYM}|[i1!])+ng(?:${CENSOR_SYM}|[a4@])*n\\b`, 'i'),
  new RegExp(`\\bg(?:${CENSOR_SYM}|[o0])+bl(?:${CENSOR_SYM}|[o0])+[kg]\\b`, 'i'),
  new RegExp(`\\bt(?:${CENSOR_SYM}|[o0])+l(?:${CENSOR_SYM}|[o0])+l\\b`, 'i'),
  new RegExp(`\\bj(?:${CENSOR_SYM}|[a4@])+nc(?:${CENSOR_SYM}|[o0u])+k\\b`, 'i'),
  new RegExp(`\\bl(?:${CENSOR_SYM}|[o0])+nt(?:${CENSOR_SYM}|[e3])+\\b`, 'i'),
];

// 3. Unambiguous roots: safe to match across collapsed / stripped text (no collision with normal EN/ID/Anime words)
const UNAMBIGUOUS_COLLAPSED_ROOTS = [
  // Indonesian profanity, vulgarity & slurs
  'anjing',
  'anjrit',
  'anjir',
  'anjeng',
  'anying',
  'bangsat',
  'bajingan',
  'keparat',
  'brengsek',
  'bedebah',
  'kampret',
  'goblok',
  'goblog',
  'tolol',
  'kontol',
  'memek',
  'ngentot',
  'ngentod',
  'ngewe',
  'pepek',
  'pukimak',
  'cukimai',
  'pantek',
  'jembut',
  'kelentit',
  'colmek',
  'bokep',
  'sangean',
  'pelacur',
  'jablay',
  'sundal',
  'jancok',
  'jancuk',
  'dancok',
  'dancuk',
  'matamu',
  'ndasmu',
  'lambemu',
  'cocotmu',
  'bacot',
  'bencong',
  'jawir',
  // SARA / Hate combinations (collapsed)
  'cinababi',
  'cinabangsat',
  'usircina',
  'dasarcina',
  'pribumitolol',
  'dasarkafir',
  'kafirlaknat',
  'kafirharbi',
  'islamsesat',
  'kristensesat',
  'yahudilaknat',
  'bunuhdiri',
  'matiajalu',
  'matiajalo',
  // English profanity, slurs & NSFW
  'motherfucker',
  'fucker',
  'fucking',
  'fuck',
  'bullshit',
  'horseshit',
  'dipshit',
  'shithead',
  'bitch',
  'biatch',
  'bastard',
  'asshole',
  'arsehole',
  'dumbass',
  'jackass',
  'dickhead',
  'cocksucker',
  'whore',
  'nigger',
  'nigga',
  'faggot',
  'tranny',
  'retard',
  'blowjob',
  'handjob',
  'deepthroat',
  'creampie',
  'bukkake',
  'gangbang',
  'pornhub',
  'xvideos',
  'xnxx',
  'xhamster',
  'redtube',
  'youporn',
  'onlyfans',
  'nhentai',
  'rule34',
  'masturbat',
  'pedophil',
  'paedophil',
  'childporn',
  'killyourself',
  'killurself',
];

// 4. Token-level blocked words (matched on word boundaries + reassembled spaced/dotted runs like "a.s.u" or "s h i t",
//    so words like "Asuna", "Kasumi", "Shiina", "Classic", "Title", "Saitama" NEVER false-positive)
const BLOCKED_TOKENS = new Set([
  // Indonesian short/abbreviated swear & NSFW tokens
  'asu',
  'asw',
  'ajg',
  'anj',
  'anjay',
  'bgst',
  'bgsd',
  'kntl',
  'mmk',
  'ngntd',
  'ngtd',
  'jmbt',
  'jnck',
  'cuk',
  'cok',
  'coeg',
  'tai',
  'tahi',
  'babi',
  'monyet',
  'bego',
  'begok',
  'geblek',
  'idiot',
  'dungu',
  'sinting',
  'sarap',
  'cacat',
  'autis',
  'banci',
  'lonte',
  'perek',
  'puki',
  'kimak',
  'toket',
  'tetek',
  'pentil',
  'itil',
  'titit',
  'tytyd',
  'coli',
  'sange',
  'openbo',
  'vcs',
  'sialan',
  'setan',
  'iblis',
  'laknat',
  // English short profanity, slurs & NSFW tokens
  'fck',
  'fuk',
  'fuq',
  'sht',
  'shit',
  'cunt',
  'slut',
  'skank',
  'twat',
  'wanker',
  'prick',
  'pussy',
  'dick',
  'cock',
  'ass',
  'arse',
  'cum',
  'jizz',
  'tits',
  'boob',
  'boobs',
  'dildo',
  'penis',
  'vagina',
  'orgasm',
  'porn',
  'porno',
  'hentai',
  'nsfw',
  'nude',
  'nudes',
  'sex',
  'anal',
  'rape',
  'rapist',
  'incest',
  'bdsm',
  'milf',
  'fag',
  'dyke',
  'chink',
  'gook',
  'spic',
  'kike',
  'kys',
  'stfu',
  'gtfo',
]);

// Multi-word toxic / SARA / NSFW phrases matched on normalized space-separated tokens
const BLOCKED_PHRASES = [
  'open bo',
  'pap tt',
  'pap toket',
  'pap bugil',
  'kill yourself',
  'go die',
  'son of a bitch',
  'piece of shit',
  'suck my dick',
  'eat shit',
  'fuck off',
  'fuck you',
  'cina lo',
  'cina lu',
  'dasar kafir',
  'dasar autis',
  'dasar cacat',
  'anak haram',
  'anak pelacur',
  'anak lonte',
];

function foldUnicodeAndHomoglyphs(input) {
  const decomposed = String(input || '')
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .toLowerCase();

  let out = '';
  for (const ch of decomposed) {
    out += HOMOGLYPH_MAP[ch] || ch;
  }
  return out;
}

/**
 * Joins spaced or symbol-separated single-character evasion sequences:
 * e.g. "a.n.j.i.n.g" -> "anjing", "f u c k" -> "fuck", "4 - n - j - 1 - n - g" -> "4nj1ng"
 */
function reassembleSeparatedRuns(text) {
  // Collapse dot/dash/underscore/star separators directly between single chars first: a.n.j.i.n.g -> anjing
  let out = text.replace(
    /\b([a-z0-9])(?:[._\-*+|/~,:;]+([a-z0-9])){2,}\b/gi,
    (match) => match.replace(/[^a-z0-9]/gi, '')
  );

  // Collapse space-separated single-char sequences (>= 3 single chars in a row): "f u c k" -> "fuck", "a s u" -> "asu"
  out = out.replace(
    /(?:^|\s)([a-z0-9](?:\s+[a-z0-9]){2,})(?=$|\s)/gi,
    (match, group) => {
      const leading = match.startsWith(' ') ? ' ' : '';
      return leading + group.replace(/\s+/g, '');
    }
  );

  return out;
}

function applyLeetMap(str, map) {
  let out = '';
  for (const ch of str) {
    out += map[ch] || ch;
  }
  return out;
}

function squashRepeats(str, maxRepeat = 1) {
  if (maxRepeat === 1) {
    return str.replace(/([a-z])\1+/g, '$1');
  }
  return str.replace(/([a-z])\1{2,}/g, '$1$1');
}

/**
 * Inspects a field (name or message) for profanity, hate speech, SARA, NSFW, or link/phishing spam.
 * Returns { clean: true } or { clean: false, category: 'link_spam' | 'profanity', reason: string }.
 */
export function checkContentSafety(rawText) {
  const raw = String(rawText || '');
  if (!raw.trim()) return { clean: true };

  const folded = foldUnicodeAndHomoglyphs(raw);

  // Pass 1: Link / Phishing / Judol / Scam blocker
  for (const pattern of LINK_AND_PHISHING_PATTERNS) {
    if (pattern.test(raw) || pattern.test(folded)) {
      return {
        clean: false,
        category: 'link_spam',
        reason: 'Links, URLs, and promotional/spam content are not allowed.',
      };
    }
  }

  // Pass 2: Censor-wildcard regex check (f*ck, a*j*ng, k*nt*l, sh*t, etc.)
  for (const re of WILDCARD_PATTERNS) {
    if (re.test(folded)) {
      return {
        clean: false,
        category: 'profanity',
        reason: 'Message contains blocked language.',
      };
    }
  }

  // Pass 3: Reassemble separated letter runs ("a.n.j.i.n.g", "f u c k") and evaluate under both leet maps ('1'->'i' and '1'->'l')
  const reassembled = reassembleSeparatedRuns(folded);

  for (const leetMap of [LEET_MAP_I, LEET_MAP_L]) {
    const deLeeted = applyLeetMap(reassembled, leetMap);

    // Tokenize into alphanumeric words
    const tokens = deLeeted.replace(/[^a-z0-9]+/g, ' ').trim().split(/\s+/).filter(Boolean);
    const normalizedSentence = tokens.join(' ');
    const squashedSentence1 = squashRepeats(normalizedSentence, 1);

    // 3a. Multi-word phrase check
    for (const phrase of BLOCKED_PHRASES) {
      if (
        normalizedSentence.includes(phrase) ||
        squashedSentence1.includes(squashRepeats(phrase, 1))
      ) {
        return {
          clean: false,
          category: 'profanity',
          reason: 'Message contains blocked language.',
        };
      }
    }

    // 3b. Token check (exact, max-2 repeat squash, max-1 repeat squash)
    for (const tok of tokens) {
      const sq2 = squashRepeats(tok, 2);
      const sq1 = squashRepeats(tok, 1);
      if (BLOCKED_TOKENS.has(tok) || BLOCKED_TOKENS.has(sq2) || BLOCKED_TOKENS.has(sq1)) {
        return {
          clean: false,
          category: 'profanity',
          reason: 'Message contains blocked language.',
        };
      }
    }

    // 3c. Full stripped alphanumeric stream check (defeats "4.n_j-1*n+g", "f u*c_k", "b4n9s4t", "k0nt0l" anywhere)
    const collapsedRaw = applyLeetMap(folded, leetMap).replace(/[^a-z]/g, '');
    const collapsedSq2 = squashRepeats(collapsedRaw, 2);
    const collapsedSq1 = squashRepeats(collapsedRaw, 1);

    for (const root of UNAMBIGUOUS_COLLAPSED_ROOTS) {
      const rootSq1 = squashRepeats(root, 1);
      if (
        collapsedRaw.includes(root) ||
        collapsedSq2.includes(root) ||
        collapsedSq1.includes(rootSq1)
      ) {
        return {
          clean: false,
          category: 'profanity',
          reason: 'Message contains blocked language.',
        };
      }
    }
  }

  return { clean: true };
}
