import type { FarmWorkOperation } from './marketplace';
import type { EquipmentCategory } from './types';

export interface VoiceDiscoveryResult {
  transcript: string;
  operation: FarmWorkOperation | null;
  category: EquipmentCategory | null;
  locationPresetId: string | null;
  maxBudgetInr: number | null;
  matchedTokens: string[];
  confidence: 'high' | 'medium' | 'low';
}

const OPERATION_RULES: readonly {
  operation: FarmWorkOperation;
  defaultCategory: EquipmentCategory;
  keywords: readonly string[];
}[] = [
  {
    operation: 'rotavation',
    defaultCategory: 'rotavator',
    keywords: [
      'rotavator',
      'rotavation',
      'रोटावेटर',
      'रोटावेशन',
      'रोटाव्हेटर',
      'रोटाव्हेशन',
      'રોટાવેટર',
      'રોટાવેશન',
    ],
  },
  {
    operation: 'ploughing',
    defaultCategory: 'plough',
    keywords: [
      'plough',
      'ploughing',
      'plow',
      'cultivator',
      'हल',
      'जुताई',
      'नांगर',
      'नांगरणी',
      'कल्टीव्हेटर',
      'હળ',
      'ખેડાણ',
      'કલ્ટીવેટર',
    ],
  },
  {
    operation: 'sowing',
    defaultCategory: 'seed_drill',
    keywords: [
      'seed drill',
      'sowing',
      'seeder',
      'बुवाई',
      'सीड ड्रिल',
      'पेरणी',
      'पेरणी यंत्र',
      'વાવણી',
      'સીડ ડ્રિલ',
      'ઓરણી',
    ],
  },
  {
    operation: 'spraying',
    defaultCategory: 'sprayer',
    keywords: [
      'sprayer',
      'spraying',
      'spray',
      'छिड़काव',
      'स्प्रेयर',
      'फवारणी',
      'फवारणी पंप',
      'દવા',
      'છંટકાવ',
      'સ્પ્રેયર',
    ],
  },
  {
    operation: 'harvesting',
    defaultCategory: 'harvester',
    keywords: [
      'harvester',
      'harvesting',
      'thresher',
      'groundnut',
      'कटाई',
      'हार्वेस्टर',
      'कापणी',
      'मळणी',
      'थ्रेशर',
      'લણણી',
      'મગફળી',
      'હાર્વેસ્ટર',
      'થ્રેશર',
    ],
  },
  {
    operation: 'haulage',
    defaultCategory: 'tractor',
    keywords: [
      'tractor',
      'trailer',
      'trolley',
      'haulage',
      'ट्रैक्टर',
      'ढुलाई',
      'ट्रॅक्टर',
      'ट्रॉली',
      'वाहतूक',
      'ટ્રેક્ટર',
      'ટ્રોલી',
      'પરિવહન',
    ],
  },
  {
    operation: 'leveling',
    defaultCategory: 'laser_leveler',
    keywords: [
      'leveler',
      'leveling',
      'laser',
      'लेवलर',
      'लेवलिंग',
      'सपाटीकरण',
      'लेझर लेव्हलर',
      'લેવલર',
      'લેવલિંગ',
    ],
  },
] as const;

const LOCATION_RULES: readonly {
  presetId: string;
  keywords: readonly string[];
}[] = [
  { presetId: 'ribda', keywords: ['ribda', 'रीबड़ा', 'रिबडा', 'રીબડા'] },
  { presetId: 'shapar', keywords: ['shapar', 'शापर', 'શાપર'] },
  { presetId: 'gondal', keywords: ['gondal', 'गोंडल', 'ગોંડલ', 'ગોંદલ'] },
  { presetId: 'rajkot', keywords: ['rajkot', 'राजकोट', 'રાજકોટ'] },
  { presetId: 'jasdan', keywords: ['jasdan', 'जसदण', 'જસદણ'] },
  { presetId: 'atkot', keywords: ['atkot', 'आटकोट', 'આટકોટ'] },
  { presetId: 'kalol', keywords: ['kalol', 'कलोल', 'કલોલ'] },
] as const;

export const VOICE_SAMPLE_PHRASES: readonly {
  id: 'rotavation' | 'tractor' | 'seed_drill' | 'harvest';
  phrase: string;
}[] = [
  { id: 'rotavation', phrase: 'Rotavator under 1000 near Ribda' },
  { id: 'tractor', phrase: 'गोंडल में 900 रुपये से कम ट्रैक्टर चाहिए' },
  { id: 'seed_drill', phrase: 'शापर जवळ पेरणी यंत्र पाहिजे' },
  { id: 'harvest', phrase: 'Harvester near Gondal under 1200' },
] as const;

function extractBudgetInr(normalized: string): number | null {
  // Matches: "under 1000", "below 900", "₹850", "rs 1200", "1000 रुपये से कम", "900 च्या आत"
  const patterns = [
    /(?:under|below|max|within|upto|up to|budget|rs\.?|inr|₹)\s*([0-9]{3,5})/i,
    /([0-9]{3,5})\s*(?:रुपये|रूपये|रु\.?|rs\.?|inr|₹|च्या आत|से कम|अंदर|per hour|\/hr|hr)/i,
  ];
  for (const regex of patterns) {
    const match = normalized.match(regex);
    if (match?.[1]) {
      const value = Number.parseInt(match[1], 10);
      if (Number.isFinite(value) && value >= 200 && value <= 25000) {
        return value;
      }
    }
  }
  return null;
}

export function parseVoiceDiscoveryQuery(transcript: string): VoiceDiscoveryResult {
  const normalized = transcript.trim().toLowerCase();
  const matchedTokens: string[] = [];

  let operation: FarmWorkOperation | null = null;
  let category: EquipmentCategory | null = null;
  let locationPresetId: string | null = null;

  for (const rule of OPERATION_RULES) {
    const hit = rule.keywords.find((kw) => normalized.includes(kw.toLowerCase()));
    if (hit) {
      operation = rule.operation;
      category = rule.defaultCategory;
      matchedTokens.push(hit);
      break;
    }
  }

  for (const loc of LOCATION_RULES) {
    const hit = loc.keywords.find((kw) => normalized.includes(kw.toLowerCase()));
    if (hit) {
      locationPresetId = loc.presetId;
      matchedTokens.push(hit);
      break;
    }
  }

  const maxBudgetInr = extractBudgetInr(normalized);
  if (maxBudgetInr) {
    matchedTokens.push(`≤₹${maxBudgetInr}`);
  }

  const hits = [operation, locationPresetId, maxBudgetInr].filter(Boolean).length;
  const confidence: VoiceDiscoveryResult['confidence'] =
    hits >= 2 ? 'high' : hits === 1 ? 'medium' : 'low';

  return {
    transcript,
    operation,
    category,
    locationPresetId,
    maxBudgetInr,
    matchedTokens,
    confidence,
  };
}
