export interface MediaConfig {
  mode: 'mv' | 'audio';
  youtubeId: string;
  title: string;
  defaultVolume: number;
}

export interface AnimeItem {
  id: number;
  title: string;
  cover: string;
  year: number | null;
  episodes: number | null;
  progress: number;
  score: number;
  siteUrl: string;
  accent?: string;
}

export interface GuestbookEntry {
  id: string;
  name: string;
  message: string;
  createdAt: string;
  notified?: boolean;
}

export interface ActivityItem {
  id: number;
  status: string;
  progress: string | null;
  createdAt: number;
  siteUrl: string;
  title: string;
  cover: string;
}

export const ANILIST_USER = 'drynfr';
export const ANILIST_USER_ID = 5307703;

// Curated Favorites Anime IDs (overridable dynamically in Cloudflare KV)
export const CURATED_FAVORITE_IDS = [
  108465, // Mushoku Tensei: Jobless Reincarnation
  20954,  // Koe no Katachi (A Silent Voice)
  5081,   // Bakemonogatari
  9253,   // Steins;Gate
  107871, // Princess Connect! Re:Dive
];

export const DEFAULT_MEDIA_CONFIG: MediaConfig = {
  mode: 'mv',
  youtubeId: '2kp67GHIIXQ',
  title: 'Featured Track — Dynamic YouTube',
  defaultVolume: 25,
};

export const FALLBACK_STATS = {
  count: 746,
  episodesWatched: 6727,
  meanScore: 77,
  watchingCount: 64,
};

export const FALLBACK_ACTIVITIES: ActivityItem[] = [
  {
    id: 1,
    status: 'plans to watch',
    progress: null,
    createdAt: Math.floor(Date.now() / 1000) - 4 * 3600,
    siteUrl: 'https://anilist.co/user/drynfr',
    title: 'Mado (2027)',
    cover: '',
  },
  {
    id: 2,
    status: 'watched episode',
    progress: '1 - 10',
    createdAt: Math.floor(Date.now() / 1000) - 5 * 3600,
    siteUrl: 'https://anilist.co/user/drynfr',
    title: 'Mezametara Saikyou Soubi to Uchuusen-mochi datta node...',
    cover: '',
  },
  {
    id: 3,
    status: 'plans to watch',
    progress: null,
    createdAt: Math.floor(Date.now() / 1000) - 6 * 3600,
    siteUrl: 'https://anilist.co/user/drynfr',
    title: 'Sword Art Online: Integral Domain',
    cover: '',
  },
  {
    id: 4,
    status: 'plans to watch',
    progress: null,
    createdAt: Math.floor(Date.now() / 1000) - 6 * 3600,
    siteUrl: 'https://anilist.co/user/drynfr',
    title: 'Dandadan Movie',
    cover: '',
  },
  {
    id: 5,
    status: 'plans to watch',
    progress: null,
    createdAt: Math.floor(Date.now() / 1000) - 6 * 3600,
    siteUrl: 'https://anilist.co/user/drynfr',
    title: 'World Trigger: 1st SEASON',
    cover: '',
  },
];

export const FALLBACK_FAVORITES: AnimeItem[] = [
  {
    id: 108465,
    title: 'Mushoku Tensei',
    cover: '',
    year: 2021,
    episodes: 11,
    progress: 11,
    score: 10,
    siteUrl: 'https://anilist.co/anime/108465',
    accent: '#3b1d6e',
  },
  {
    id: 20954,
    title: 'A Silent Voice',
    cover: '',
    year: 2016,
    episodes: 1,
    progress: 1,
    score: 10,
    siteUrl: 'https://anilist.co/anime/20954',
    accent: '#1e2d56',
  },
  {
    id: 5081,
    title: 'Bakemonogatari',
    cover: '',
    year: 2009,
    episodes: 15,
    progress: 15,
    score: 10,
    siteUrl: 'https://anilist.co/anime/5081',
    accent: '#5c1635',
  },
  {
    id: 9253,
    title: 'Steins;Gate',
    cover: '',
    year: 2011,
    episodes: 24,
    progress: 24,
    score: 10,
    siteUrl: 'https://anilist.co/anime/9253',
    accent: '#0f2928',
  },
  {
    id: 107871,
    title: 'Princess Connect! Re:Dive',
    cover: '',
    year: 2020,
    episodes: 13,
    progress: 13,
    score: 9,
    siteUrl: 'https://anilist.co/anime/107871',
    accent: '#2c124d',
  },
];

export const FALLBACK_ONGOING: AnimeItem[] = [
  {
    id: 163134,
    title: 'Re:ZERO Season 3',
    cover: '',
    year: 2024,
    episodes: 16,
    progress: 11,
    score: 8.5,
    siteUrl: 'https://anilist.co/anime/163134',
    accent: '#27274a',
  },
  {
    id: 171018,
    title: 'DAN DA DAN',
    cover: '',
    year: 2024,
    episodes: 12,
    progress: 10,
    score: 9,
    siteUrl: 'https://anilist.co/anime/171018',
    accent: '#3d1c3a',
  },
  {
    id: 170942,
    title: 'Blue Box',
    cover: '',
    year: 2024,
    episodes: 25,
    progress: 14,
    score: 8,
    siteUrl: 'https://anilist.co/anime/170942',
    accent: '#16354d',
  },
];

export const FALLBACK_WATCHING: AnimeItem[] = [
  {
    id: 108465,
    title: 'Mushoku Tensei',
    cover: '',
    year: 2021,
    episodes: 23,
    progress: 18,
    score: 9,
    siteUrl: 'https://anilist.co/anime/108465',
    accent: '#312e81',
  },
  {
    id: 153518,
    title: 'Delicious in Dungeon',
    cover: '',
    year: 2024,
    episodes: 24,
    progress: 14,
    score: 8.5,
    siteUrl: 'https://anilist.co/anime/153518',
    accent: '#064e3b',
  },
];

export const INITIAL_GUESTBOOK: GuestbookEntry[] = [
  {
    id: 'seed-1',
    name: 'Kurogane',
    message: 'Love the Kyaru theme. Try watching Ping Pong the Animation when you have time!',
    createdAt: '2026-12-20T14:20:00Z',
  },
  {
    id: 'seed-2',
    name: 'Sora_JP',
    message: '3:12 by TAKU INOUE & Suisei is still on my playlist too.',
    createdAt: '2026-12-19T09:15:00Z',
  },
  {
    id: 'seed-3',
    name: 'Rei',
    message: 'Fellow Endfield player, sent you a friend request on Asia server.',
    createdAt: '2026-12-17T18:40:00Z',
  },
];
