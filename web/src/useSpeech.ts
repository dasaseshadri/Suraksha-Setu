// Listen (SPEC 7B): browser speechSynthesis, preferring local voices for the selected language.
import { useCallback, useEffect, useState } from 'react';

function pickVoice(voices: SpeechSynthesisVoice[], bcp47: string) {
  const base = bcp47.split('-')[0]!.toLowerCase();
  const matches = voices.filter((v) => v.lang.toLowerCase().replace('_', '-').startsWith(base));
  return matches.find((v) => v.localService && v.lang.toLowerCase() === bcp47.toLowerCase()) ?? matches.find((v) => v.localService) ?? matches[0] ?? null;
}

export function useSpeech(bcp47: string) {
  const supported = typeof window !== 'undefined' && 'speechSynthesis' in window;
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>(() => (supported ? speechSynthesis.getVoices() : []));
  const [speakingId, setSpeakingId] = useState<string | null>(null);

  useEffect(() => {
    if (!supported) return;
    const load = () => setVoices(speechSynthesis.getVoices());
    speechSynthesis.addEventListener('voiceschanged', load);
    load();
    return () => speechSynthesis.removeEventListener('voiceschanged', load);
  }, [supported]);

  useEffect(() => () => {
    if (supported) speechSynthesis.cancel();
  }, [supported]);

  const voice = pickVoice(voices, bcp47);

  const stop = useCallback(() => {
    if (supported) speechSynthesis.cancel();
    setSpeakingId(null);
  }, [supported]);

  const speak = useCallback(
    (id: string, texts: string[], rate = 1) => {
      if (!supported || !voice) return;
      speechSynthesis.cancel();
      setSpeakingId(id);
      texts.forEach((text, i) => {
        const u = new SpeechSynthesisUtterance(text);
        u.lang = bcp47;
        u.voice = voice;
        u.rate = rate;
        if (i === texts.length - 1) {
          u.onend = () => setSpeakingId(null);
          u.onerror = () => setSpeakingId(null);
        }
        speechSynthesis.speak(u);
      });
    },
    [bcp47, supported, voice],
  );

  return { available: supported && Boolean(voice), networkVoice: voice ? !voice.localService : false, speakingId, speak, stop };
}
