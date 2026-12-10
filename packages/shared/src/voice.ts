import type { FarmWorkOperation } from './marketplace';
import type { EquipmentCategory } from './types';

export interface VoiceDiscoveryResult {
  transcript: string;
  operation: FarmWorkOperation | null;
  category: EquipmentCategory | null;
  locationPresetId: string | null;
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
    keywords: ['rotavator', 'rotavation', 'રોટાવેટર', 'રોટાવેશન', 'रोटावेटर', 'रोटावेशन'],
  },
  {
    operation: 'ploughing',
    defaultCategory: 'plough',
    keywords: ['plough', 'ploughing', 'cultivator', 'હળ', 'ખેડાણ', 'કલ્ટીવેટર', 'हल', 'जुताई'],
  },
  {
    operation: 'sowing',
    defaultCategory: 'seed_drill',
    keywords: ['seed drill', 'sowing', 'વાવણી', 'સીડ ડ્રિલ', 'ઓરણી', 'बुवाई', 'सीड ड्रिल'],
  },
  {
    operation: 'spraying',
    defaultCategory: 'sprayer',
    keywords: ['sprayer', 'spraying', 'spray', 'દવા', 'છંટકાવ', 'સ્પ્રેયર', 'छिड़काव', 'स्प्रेयर'],
  },
  {
    operation: 'harvesting',
    defaultCategory: 'harvester',
    keywords: [
      'harvester',
      'harvesting',
      'thresher',
      'groundnut',
      'લણણી',
      'મગફળી',
      'હાર્વેસ્ટર',
      'થ્રેશર',
      'कटाई',
      'हार्वेस्टर',
    ],
  },
  {
    operation: 'haulage',
    defaultCategory: 'tractor',
    keywords: ['tractor', 'trailer', 'haulage', 'ટ્રેક્ટર', 'ટ્રોલી', 'પરિવહન', 'ट्रैक्टर', 'ढुलाई'],
  },
  {
    operation: 'leveling',
    defaultCategory: 'laser_leveler',
    keywords: ['leveler', 'leveling', 'laser', 'લેવલર', 'લેવલિંગ', 'लेवलर', 'लेवलिंग'],
  },
] as const;

const LOCATION_RULES: readonly {
  presetId: string;
  keywords: readonly string[];
}[] = [
  { presetId: 'ribda', keywords: ['ribda', 'રીબડા', 'रीबड़ा'] },
  { presetId: 'shapar', keywords: ['shapar', 'શાપર', 'शापर'] },
  { presetId: 'gondal', keywords: ['gondal', 'ગોંડલ', 'ગોંદલ', 'गोंडल'] },
  { presetId: 'rajkot', keywords: ['rajkot', 'રાજકોટ', 'राजकोट'] },
  { presetId: 'jasdan', keywords: ['jasdan', 'જસદણ', 'जसदण'] },
  { presetId: 'atkot', keywords: ['atkot', 'આટકોટ', 'आटकोट'] },
  { presetId: 'kalol', keywords: ['kalol', 'કલોલ', 'कलोल'] },
] as const;

export const VOICE_SAMPLE_PHRASES: readonly {
  label: string;
  phrase: string;
}[] = [
  { label: 'GU: રીબડા રોટાવેટર', phrase: 'રીબડા પાસે રોટાવેટર જોઈએ' },
  { label: 'HI: गोंडल ट्रैक्टर', phrase: 'गोंडल में ट्रैक्टर चाहिए' },
  { label: 'EN: Shapar Seed Drill', phrase: 'Seed drill near Shapar' },
  { label: 'GU: મગફળી લણણી', phrase: 'ગોંડલ મગફળી લણણી હાર્વેસ્ટર' },
] as const;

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

  const confidence: VoiceDiscoveryResult['confidence'] =
    operation && locationPresetId ? 'high' : operation || locationPresetId ? 'medium' : 'low';

  return {
    transcript,
    operation,
    category,
    locationPresetId,
    matchedTokens,
    confidence,
  };
}

