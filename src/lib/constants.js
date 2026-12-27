export const GAME_MODES = {
  STATELE: 'statele',
  DISTRICTLE: 'districtle',
  CITYLE: 'cityle',
  TAMILNADLE: 'tamilnadle',
};

export const MODE_LIST = [
  GAME_MODES.STATELE,
  GAME_MODES.DISTRICTLE,
  GAME_MODES.CITYLE,
  GAME_MODES.TAMILNADLE,
];

export const TAMILNADU_STATE_ID = 'in-tn';

export const MODE_META = {
  [GAME_MODES.STATELE]: {
    id: GAME_MODES.STATELE,
    label: 'Statele',
    shortLabel: 'State',
    pluralLabel: 'States & UTs',
    placeholder: 'Search a state or union territory…',
    description: 'Identify the hidden Indian state or union territory.',
  },
  [GAME_MODES.DISTRICTLE]: {
    id: GAME_MODES.DISTRICTLE,
    label: 'Districtle',
    shortLabel: 'District',
    pluralLabel: 'Districts',
    placeholder: 'Search a district in this state…',
    description: 'Identify the hidden district inside the selected state.',
  },
  [GAME_MODES.CITYLE]: {
    id: GAME_MODES.CITYLE,
    label: 'Cityle',
    shortLabel: 'City',
    pluralLabel: 'Cities',
    placeholder: 'Search a city in this state…',
    description: 'Identify the hidden city inside the selected state.',
  },
  [GAME_MODES.TAMILNADLE]: {
    id: GAME_MODES.TAMILNADLE,
    label: 'Tamilnadle',
    shortLabel: 'District',
    pluralLabel: 'Tamil Nadu Districts',
    placeholder: 'Search a Tamil Nadu district…',
    description: 'Identify the hidden district in Tamil Nadu within 7 guesses.',
  },
};

export const PLAY_TYPES = {
  DAILY: 'daily',
  PRACTICE: 'practice',
};

export const DEFAULT_MAX_GUESSES = 7;
export const STATELE_MAX_GUESSES = DEFAULT_MAX_GUESSES;
export const TAMILNADLE_MAX_GUESSES = DEFAULT_MAX_GUESSES;

export const MAX_GUESSES_BY_MODE = {
  [GAME_MODES.STATELE]: DEFAULT_MAX_GUESSES,
  [GAME_MODES.DISTRICTLE]: DEFAULT_MAX_GUESSES,
  [GAME_MODES.CITYLE]: DEFAULT_MAX_GUESSES,
  [GAME_MODES.TAMILNADLE]: DEFAULT_MAX_GUESSES,
};

// Versioned puzzle rule identifier — bump only when intentionally changing schedule rules
export const PUZZLE_RULE_VERSION = 'v1';
// Dataset version must stay aligned with src/data/data-meta.json
export const DATASET_VERSION = '2026.1';
// Day #1 epoch in IST (YYYY-MM-DD)
export const DAILY_EPOCH_IST = '2026-01-01';

// Earthy sandalwood-to-dark-brown proximity scale. Green is strictly reserved for exact match.
export const PROXIMITY_LEVELS = [
  {
    id: 'very_cold',
    rank: 0,
    label: 'Very cold',
    shortLabel: 'Very cold',
    emoji: '⬜',
    lightColor: '#F1E5CD',
    darkColor: '#D6C4A4',
    textLight: '#5C442E',
    textDark: '#3A2818',
  },
  {
    id: 'cold',
    rank: 1,
    label: 'Cold',
    shortLabel: 'Cold',
    emoji: '🟨',
    lightColor: '#E5CCA5',
    darkColor: '#C2A074',
    textLight: '#492718',
    textDark: '#2E1A0E',
  },
  {
    id: 'slightly_warm',
    rank: 2,
    label: 'Slightly warm',
    shortLabel: 'Slight',
    emoji: '🟧',
    lightColor: '#CDA475',
    darkColor: '#A97848',
    textLight: '#3B2012',
    textDark: '#FAF8F3',
  },
  {
    id: 'warm',
    rank: 3,
    label: 'Warm',
    shortLabel: 'Warm',
    emoji: '🟫',
    lightColor: '#AD794B',
    darkColor: '#8B562E',
    textLight: '#FAF8F3',
    textDark: '#FAF8F3',
  },
  {
    id: 'hot',
    rank: 4,
    label: 'Hot',
    shortLabel: 'Hot',
    emoji: '🟫',
    lightColor: '#80502F',
    darkColor: '#6B3A1D',
    textLight: '#FAF8F3',
    textDark: '#FAF8F3',
  },
  {
    id: 'very_hot',
    rank: 5,
    label: 'Very hot',
    shortLabel: 'Very hot',
    emoji: '⬛',
    lightColor: '#492718',
    darkColor: '#3C1B0D',
    textLight: '#FAF8F3',
    textDark: '#FAF8F3',
  },
  {
    id: 'correct',
    rank: 6,
    label: 'Correct',
    shortLabel: 'Correct',
    emoji: '🟩',
    lightColor: '#56835B',
    darkColor: '#5B9A63',
    textLight: '#FFFFFF',
    textDark: '#FFFFFF',
  },
];

export const PROXIMITY_BY_ID = Object.fromEntries(PROXIMITY_LEVELS.map((l) => [l.id, l]));

export const UNGUESSED_COLOR = {
  light: '#E5E5E5',
  dark: '#4A4540',
};

/**
 * Fixed upper-bound distance thresholds (kilometres) per mode.
 * Distances are purely internal and MUST NEVER be exposed in the UI.
 * Calibrated from pairwise Indian geographic distributions.
 */
export const DISTANCE_THRESHOLDS_KM = {
  [GAME_MODES.STATELE]: {
    very_hot: 350,
    hot: 650,
    warm: 1000,
    slightly_warm: 1400,
    cold: 1900,
  },
  [GAME_MODES.DISTRICTLE]: {
    very_hot: 120,
    hot: 280,
    warm: 550,
    slightly_warm: 950,
    cold: 1450,
  },
  [GAME_MODES.CITYLE]: {
    very_hot: 80,
    hot: 220,
    warm: 450,
    slightly_warm: 850,
    cold: 1350,
  },
  // Calibrated fallback for Tamil Nadu (~580 km north-south diameter)
  [GAME_MODES.TAMILNADLE]: {
    very_hot: 70,
    hot: 151,
    warm: 255,
    slightly_warm: 371,
    cold: 476,
  },
};

export const DISTRIBUTION_BUCKETS = [
  { id: '1-2', label: '1–2', min: 1, max: 2 },
  { id: '3-4', label: '3–4', min: 3, max: 4 },
  { id: '5-6', label: '5–6', min: 5, max: 6 },
  { id: '7-10', label: '7–10', min: 7, max: 10 },
  { id: '11-15', label: '11–15', min: 11, max: 15 },
  { id: '16+', label: '16+', min: 16, max: Infinity },
];
