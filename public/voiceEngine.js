/**
 * Zero-dependency Web Speech API Voice Engine for Aero ("Talk to Aero").
 * Handles voice recognition (mic) + natural speech synthesis (TTS) across
 * English, Hindi (हिन्दी), and Hinglish.
 */

const LANG_LOCALES = {
  en: 'en-IN',
  hi: 'hi-IN',
  hinglish: 'en-IN'
};

export function stripMarkdownForSpeech(text = '') {
  return String(text)
    .replace(/<[^>]+>/g, ' ')
    .replace(/^#{1,6}\s*/gm, '')
    .replace(/^>\s*/gm, '')
    .replace(/[*_`~]/g, '')
    .replace(/•/g, '. ')
    .replace(/µg\/m³/g, ' micrograms per cubic meter ')
    .replace(/CO₂e?/g, ' C O 2 ')
    .replace(/PM2\.5/g, ' P M 2 point 5 ')
    .replace(/PM10/g, ' P M 10 ')
    .replace(/NO₂/g, ' N O 2 ')
    .replace(/NOₓ/g, ' nitrogen oxides ')
    .replace(/\s+/g, ' ')
    .trim();
}

export class VoiceEngine {
  constructor(callbacks = {}) {
    this.callbacks = callbacks;
    this.language = 'en';
    this.autoSpeak = true;
    this.listening = false;
    this.speaking = false;
    this.recognition = null;

    const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
    this.recognitionSupported = Boolean(SpeechRec);
    this.synthesisSupported = Boolean('speechSynthesis' in window);

    if (SpeechRec) {
      this.recognition = new SpeechRec();
      this.recognition.continuous = false;
      this.recognition.interimResults = true;
      this.recognition.maxAlternatives = 1;

      this.recognition.onstart = () => {
        this.listening = true;
        this.callbacks.onListenStart?.();
      };

      this.recognition.onresult = (event) => {
        let interim = '';
        let finalTranscript = '';
        for (let i = event.resultIndex; i < event.results.length; i++) {
          const piece = event.results[i][0].transcript;
          if (event.results[i].isFinal) finalTranscript += piece;
          else interim += piece;
        }
        if (interim) this.callbacks.onInterim?.(interim);
        if (finalTranscript.trim()) {
          this.callbacks.onTranscript?.(finalTranscript.trim());
        }
      };

      this.recognition.onerror = (event) => {
        this.listening = false;
        this.callbacks.onListenEnd?.();
        if (event.error !== 'aborted' && event.error !== 'no-speech') {
          this.callbacks.onError?.(`Microphone error: ${event.error}`);
        } else if (event.error === 'no-speech') {
          this.callbacks.onError?.('Did not catch that — try speaking closer to the mic.');
        }
      };

      this.recognition.onend = () => {
        this.listening = false;
        this.callbacks.onListenEnd?.();
      };
    }
  }

  setLanguage(lang) {
    this.language = lang || 'en';
    if (this.recognition) {
      this.recognition.lang = LANG_LOCALES[this.language] || 'en-IN';
    }
  }

  toggleListening() {
    if (!this.recognitionSupported) {
      this.callbacks.onError?.('Voice input requires Chrome, Edge, or Safari with microphone access.');
      return false;
    }
    if (this.listening) {
      this.stopListening();
      return false;
    }
    this.stopSpeaking();
    try {
      this.recognition.lang = LANG_LOCALES[this.language] || 'en-IN';
      this.recognition.start();
      return true;
    } catch {
      this.callbacks.onError?.('Could not start microphone — check browser permissions.');
      return false;
    }
  }

  stopListening() {
    if (this.recognition && this.listening) {
      try {
        this.recognition.stop();
      } catch {
        // ignore
      }
    }
    this.listening = false;
    this.callbacks.onListenEnd?.();
  }

  pickVoice(langCode) {
    if (!this.synthesisSupported) return null;
    const voices = window.speechSynthesis.getVoices() || [];
    if (!voices.length) return null;
    const prefix = langCode.split('-')[0].toLowerCase();
    return (
      voices.find((v) => v.lang?.toLowerCase() === langCode.toLowerCase()) ||
      voices.find((v) => v.lang?.toLowerCase().startsWith(prefix)) ||
      voices.find((v) => v.lang?.toLowerCase().startsWith('en')) ||
      voices[0]
    );
  }

  speak(rawText, { maxChars = 420 } = {}) {
    if (!this.synthesisSupported || !this.autoSpeak) return;
    const cleaned = stripMarkdownForSpeech(rawText);
    if (!cleaned) return;

    // Keep spoken response crisp and pleasant
    const spoken = cleaned.length > maxChars ? `${cleaned.slice(0, maxChars).replace(/\s+\S*$/, '')}.` : cleaned;

    this.stopSpeaking();
    try {
      const utter = new SpeechSynthesisUtterance(spoken);
      const locale = LANG_LOCALES[this.language] || 'en-IN';
      utter.lang = locale;
      const voice = this.pickVoice(locale);
      if (voice) utter.voice = voice;
      utter.rate = this.language === 'hi' ? 0.98 : 1.03;
      utter.pitch = 1.04;

      utter.onstart = () => {
        this.speaking = true;
        this.callbacks.onSpeakStart?.();
      };
      utter.onend = () => {
        this.speaking = false;
        this.callbacks.onSpeakEnd?.();
      };
      utter.onerror = () => {
        this.speaking = false;
        this.callbacks.onSpeakEnd?.();
      };

      window.speechSynthesis.speak(utter);
    } catch {
      this.speaking = false;
      this.callbacks.onSpeakEnd?.();
    }
  }

  stopSpeaking() {
    if (this.synthesisSupported) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // ignore
      }
    }
    if (this.speaking) {
      this.speaking = false;
      this.callbacks.onSpeakEnd?.();
    }
  }
}
