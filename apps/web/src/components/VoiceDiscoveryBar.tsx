'use client';

import { useEffect, useRef, useState } from 'react';
import {
  VOICE_SAMPLE_PHRASES,
  parseVoiceDiscoveryQuery,
  t,
  type EquipmentCategory,
  type FarmWorkOperation,
  type PreferredLanguage,
  type VoiceDiscoveryResult,
} from '@khetrio/shared';
import { colors } from '@khetrio/ui-tokens';

interface SpeechRecognitionInstance {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: ((event: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

interface VoiceDiscoveryBarProps {
  lang: PreferredLanguage;
  onApply: (parsed: {
    operation: FarmWorkOperation | null;
    category: EquipmentCategory | null;
    locationPresetId: string | null;
    maxBudgetInr?: number | null;
  }) => void;
}

export function VoiceDiscoveryBar({ lang, onApply }: VoiceDiscoveryBarProps) {
  const [transcript, setTranscript] = useState('');
  const [listening, setListening] = useState(false);
  const [parsed, setParsed] = useState<VoiceDiscoveryResult | null>(null);
  const [voiceMessage, setVoiceMessage] = useState<string | null>(null);
  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);

  const sampleLabelKeys = {
    rotavation: 'voiceSampleRotavation',
    tractor: 'voiceSampleTractor',
    seed_drill: 'voiceSampleSeedDrill',
    harvest: 'voiceSampleHarvest',
  } as const;

  const runParse = (text: string) => {
    setTranscript(text);
    setVoiceMessage(null);
    const result = parseVoiceDiscoveryQuery(text);
    setParsed(result);
    if (result.operation || result.category || result.locationPresetId || result.maxBudgetInr) {
      onApply({
        operation: result.operation,
        category: result.category,
        locationPresetId: result.locationPresetId,
        maxBudgetInr: result.maxBudgetInr,
      });
    } else {
      setVoiceMessage(t(lang, 'voiceNoMatch'));
    }
  };

  const handleMicClick = () => {
    if (recognitionRef.current) {
      recognitionRef.current.stop();
      return;
    }
    const win = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionInstance;
      webkitSpeechRecognition?: new () => SpeechRecognitionInstance;
    };
    const SpeechRec = win.SpeechRecognition ?? win.webkitSpeechRecognition;

    if (!SpeechRec) {
      setVoiceMessage(t(lang, 'voiceMicUnavailable'));
      return;
    }

    const recognition = new SpeechRec();
    recognition.lang =
      lang === 'mr' ? 'mr-IN' : lang === 'hi' ? 'hi-IN' : lang === 'gu' ? 'gu-IN' : 'en-IN';
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;

    setListening(true);
    recognition.onresult = (event) => {
      const spoken = event.results[0]?.[0]?.transcript ?? '';
      if (spoken) runParse(spoken);
      else setVoiceMessage(t(lang, 'voiceNoMatch'));
    };
    recognition.onerror = (event) => {
      setListening(false);
      recognitionRef.current = null;
      setVoiceMessage(
        event.error === 'not-allowed' || event.error === 'service-not-allowed'
          ? t(lang, 'voiceMicPermission')
          : t(lang, 'voiceMicError')
      );
    };
    recognition.onend = () => {
      setListening(false);
      recognitionRef.current = null;
    };
    recognitionRef.current = recognition;
    setVoiceMessage(null);
    try {
      recognition.start();
    } catch {
      recognitionRef.current = null;
      setListening(false);
      setVoiceMessage(t(lang, 'voiceMicError'));
    }
  };

  useEffect(() => () => recognitionRef.current?.stop(), []);

  const detectedParts: string[] = [];
  if (parsed?.operation) detectedParts.push(`Task: ${parsed.operation}`);
  if (parsed?.category) detectedParts.push(`Machine: ${parsed.category.replace(/_/g, ' ')}`);
  if (parsed?.locationPresetId) detectedParts.push(`Village: ${parsed.locationPresetId}`);
  if (parsed?.maxBudgetInr) detectedParts.push(`Max ₹${parsed.maxBudgetInr}/hr`);

  return (
    <section
      className="rounded-xl border p-5 space-y-4"
      style={{ backgroundColor: colors.ivory100, borderColor: colors.gold500 }}
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-bold" style={{ color: colors.forest900 }}>
            {t(lang, 'voiceSearchTitle')}
          </h2>
          <p className="text-xs mt-0.5" style={{ color: colors.sage600 }}>
            English · हिन्दी · मराठी · ગુજરાતી — try &ldquo;Rotavator under 1100 near Baramati&rdquo;
          </p>
        </div>
        <button
          type="button"
          onClick={handleMicClick}
          aria-pressed={listening}
          className="min-h-[46px] rounded-lg px-5 py-2.5 text-sm sm:text-base font-bold transition-opacity hover:opacity-95"
          style={{
            backgroundColor: listening ? colors.gold500 : colors.forest700,
            color: listening ? colors.ink900 : colors.ivory50,
          }}
        >
          {listening ? t(lang, 'voiceMicListening') : t(lang, 'voiceMicStart')}
        </button>
      </div>

      <div className="flex flex-wrap gap-2">
        <input
          type="text"
          value={transcript}
          onChange={(e) => setTranscript(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && transcript.trim()) {
              e.preventDefault();
              runParse(transcript);
            }
          }}
          placeholder="Rotavator under 1100 near Baramati / निफाड जवळ स्प्रेयर / इंदौर के पास सीड ड्रिल"
          aria-label={t(lang, 'voiceSearchTitle')}
          className="min-h-[44px] flex-1 min-w-[220px] rounded-lg border px-3.5 py-2 text-base"
          style={{ backgroundColor: colors.ivory50, borderColor: colors.sage600 }}
        />
        <button
          type="button"
          onClick={() => runParse(transcript)}
          className="min-h-[44px] rounded-lg border px-4 py-2 text-sm sm:text-base font-bold"
          style={{
            backgroundColor: colors.ivory50,
            borderColor: colors.forest700,
            color: colors.forest900,
          }}
        >
          {t(lang, 'voiceApplyFilters')}
        </button>
      </div>

      <div className="flex flex-wrap gap-2">
        {VOICE_SAMPLE_PHRASES.map((sample) => (
          <button
            key={sample.id}
            type="button"
            onClick={() => runParse(sample.phrase)}
            className="min-h-[40px] rounded-lg border px-3 py-1.5 text-sm font-semibold transition-colors hover:opacity-90"
            style={{
              backgroundColor: colors.gold100,
              borderColor: colors.gold500,
              color: colors.ink900,
            }}
          >
            {t(lang, sampleLabelKeys[sample.id])}
          </button>
        ))}
      </div>

      {voiceMessage && (
        <p role="status" className="text-sm font-medium" style={{ color: colors.ink900 }}>
          {voiceMessage}
        </p>
      )}

      {parsed && (
        <div
          className="rounded-lg border px-3.5 py-2.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm"
          style={{ backgroundColor: colors.ivory50, borderColor: colors.sage200 }}
        >
          <span className="font-bold" style={{ color: colors.forest900 }}>
            {t(lang, 'voiceDetectedLabel')}:
          </span>
          {detectedParts.length > 0 ? (
            <span className="font-semibold tabular-nums" style={{ color: colors.statusSuccess }}>
              {detectedParts.join(' · ')}
            </span>
          ) : (
            <span style={{ color: colors.sage600 }}>{t(lang, 'voiceNoMatch')}</span>
          )}
        </div>
      )}
    </section>
  );
}

