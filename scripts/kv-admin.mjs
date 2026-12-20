#!/usr/bin/env node
// Quick CLI Helper to update Cloudflare KV keys ("media" & "favorites") in MOE_KV
// Works with both --local (Wrangler local dev) and --remote (production Cloudflare KV).
//
// Usage:
//   npm run kv:media -- --id 2kp67GHIIXQ --mode mv --vol 25 [--title "Custom Title"] [--remote]
//   npm run kv:favorites -- 108465 154587 130003 9253 107871 [--remote]
//   npm run kv:seed:local

import { spawnSync } from 'node:child_process';
import { readFileSync, unlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const YOUTUBE_ID_RE = /^[a-zA-Z0-9_-]{11}$/;
const DEFAULT_FAVS = [108465, 20954, 5081, 9253, 107871];
const DEFAULT_MEDIA = {
  mode: 'mv',
  youtubeId: '2kp67GHIIXQ',
  defaultVolume: 25,
};
const DEFAULT_BADGES = [
  {
    label: 'New Friends',
    image: 'https://i.postimg.cc/bwVj7PXN/newfriends-badge.png',
    url: 'https://anilist.co/activity/360585462',
  },
  {
    label: 'Intimate Friends',
    image: 'https://i.postimg.cc/G2kVmwfD/intimatefriends-badge.png',
    url: 'https://anilist.co/activity/360585462',
  },
  {
    label: 'Best Friends',
    image: 'https://i.postimg.cc/yNTpMX3h/bestfriends-badge.png',
    url: 'https://anilist.co/activity/360585462',
  },
];

function runWrangler(args) {
  const isWin = process.platform === 'win32';
  const res = spawnSync(isWin ? 'npx.cmd' : 'npx', ['wrangler', ...args], {
    stdio: 'inherit',
    shell: isWin,
  });
  if (res.status !== 0) {
    process.exit(res.status || 1);
  }
}

function putKvKey(key, jsonValue, isRemote) {
  const locFlag = isRemote ? '--remote' : '--local';
  const tempFile = join(tmpdir(), `moe-kv-${key}-${process.pid}.json`);
  console.log(`\n[kv-admin] Writing key "${key}" (${isRemote ? 'REMOTE' : 'LOCAL'}):`);
  console.log(jsonValue);
  writeFileSync(tempFile, jsonValue, 'utf8');
  try {
    runWrangler(['kv', 'key', 'put', '--binding=MOE_KV', locFlag, key, `--path=${tempFile}`]);
  } finally {
    try {
      unlinkSync(tempFile);
    } catch {}
  }
}

function parseFlags(argv) {
  const flags = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--remote') {
      flags.remote = true;
    } else if (arg === '--local') {
      flags.remote = false;
    } else if (arg.startsWith('--')) {
      const key = arg.slice(2);
      const next = argv[i + 1];
      if (next !== undefined && !next.startsWith('--')) {
        flags[key] = next;
        i++;
      } else {
        flags[key] = true;
      }
    } else {
      flags._.push(arg);
    }
  }
  return flags;
}

const [subcmd, ...rest] = process.argv.slice(2);
const opts = parseFlags(rest);
const isRemote = Boolean(opts.remote);

if (subcmd === 'media') {
  const youtubeId = String(opts.id || opts.youtubeId || DEFAULT_MEDIA.youtubeId).trim();
  const mode = String(opts.mode || DEFAULT_MEDIA.mode).trim().toLowerCase();
  const vol = opts.vol !== undefined ? Number(opts.vol) : DEFAULT_MEDIA.defaultVolume;

  if (!YOUTUBE_ID_RE.test(youtubeId)) {
    console.error(`[kv-admin] Invalid YouTube ID "${youtubeId}". Expected 11 chars matching /^[a-zA-Z0-9_-]{11}$/.`);
    process.exit(1);
  }
  if (mode !== 'mv' && mode !== 'audio') {
    console.error(`[kv-admin] Invalid mode "${mode}". Must be "mv" or "audio".`);
    process.exit(1);
  }
  if (!Number.isFinite(vol) || vol < 0 || vol > 100) {
    console.error(`[kv-admin] Invalid volume "${opts.vol}". Must be 0..100.`);
    process.exit(1);
  }

  const payload = {
    mode,
    youtubeId,
    defaultVolume: Math.round(vol),
  };
  if (typeof opts.title === 'string' && opts.title.trim()) {
    payload.title = opts.title.trim().slice(0, 140);
  }

  putKvKey('media', JSON.stringify(payload), isRemote);
} else if (subcmd === 'favorites') {
  const rawIds = opts._.length > 0
    ? opts._.flatMap((s) => String(s).split(','))
    : String(opts.ids || '').split(',').filter(Boolean);

  if (rawIds.length === 0) {
    console.error('[kv-admin] Provide at least 1 AniList Anime ID, e.g.: npm run kv:favorites -- 108465 154587 130003');
    process.exit(1);
  }

  const ids = [];
  const seen = new Set();
  for (const item of rawIds) {
    const n = Number(item.trim());
    if (!Number.isInteger(n) || n <= 0 || n > 9_999_999) {
      console.error(`[kv-admin] Invalid AniList Anime ID: "${item}".`);
      process.exit(1);
    }
    if (!seen.has(n)) {
      seen.add(n);
      ids.push(n);
    }
  }

  if (ids.length > 25) {
    console.error('[kv-admin] Maximum 25 favorite IDs supported.');
    process.exit(1);
  }

  putKvKey('favorites', JSON.stringify(ids), isRemote);
} else if (subcmd === 'badges') {
  if (!opts.file) {
    console.error('[kv-admin] Provide a JSON file: npm run kv:badges -- --file path/to/badges.json [--remote]');
    process.exit(1);
  }
  const parsed = JSON.parse(readFileSync(String(opts.file), 'utf8'));
  if (!Array.isArray(parsed) || parsed.length === 0 || parsed.length > 24) {
    console.error('[kv-admin] badges JSON must be an array of 1..24 items.');
    process.exit(1);
  }
  const clean = parsed.map((b, i) => {
    const label = String(b?.label || '').trim().slice(0, 40);
    const image = String(b?.image || '').trim();
    const url = String(b?.url || 'https://anilist.co/user/drynfr').trim();
    if (!label || !image.startsWith('https://') || !url.startsWith('https://')) {
      console.error(`[kv-admin] Invalid badge at index ${i}: requires label + https:// image & url.`);
      process.exit(1);
    }
    return { label, image, url };
  });
  putKvKey('badges', JSON.stringify(clean), isRemote);
} else if (subcmd === 'seed-local') {
  console.log('[kv-admin] Applying local D1 schema & seeding default MOE_KV keys...');
  runWrangler(['d1', 'execute', 'MOE_DB', '--local', '--file=migrations/0001_guestbook.sql']);
  putKvKey('media', JSON.stringify(DEFAULT_MEDIA), false);
  putKvKey('favorites', JSON.stringify(DEFAULT_FAVS), false);
  putKvKey('badges', JSON.stringify(DEFAULT_BADGES), false);
  console.log('\n[kv-admin] Local D1 + KV ready.');
} else {
  console.log(`Usage:
  npm run kv:media -- --id <11charYoutubeId> [--mode mv|audio] [--vol 0..100] [--title "..."] [--remote]
  npm run kv:favorites -- <id1> <id2> ... [--remote]
  npm run kv:badges -- --file <badges.json> [--remote]
  npm run kv:seed:local`);
  process.exit(subcmd ? 1 : 0);
}
