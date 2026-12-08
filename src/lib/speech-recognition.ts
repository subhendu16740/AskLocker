// Speech → text in the phone app: the phone's own recogniser, through
// expo-speech-recognition (Google's speech service on Android, the same one
// the keyboard's microphone key uses). It behaves like the web version
// (speech-recognition.web.ts): one recognition at a time, `continuous` off so
// it stops by itself when the person pauses, interim words while they speak,
// and Cancel throws away what was heard.
//
// The microphone permission is asked the first time someone taps the mic.
// Metro resolves speech-recognition.web.ts over this file for web.

import { ExpoSpeechRecognitionModule } from 'expo-speech-recognition';
import type { ListenHandlers, SpeechErrorCode } from './speech-recognition-types';

type Subscription = { remove: () => void };

/** The listeners of the recognition under way, removed when it ends. */
let subscriptions: Subscription[] = [];
/** Marks the current recognition as cancelled, so nothing it heard is used. */
let cancelCurrent: (() => void) | null = null;
let active = false;

export function recognitionSupported(): boolean {
  try {
    return ExpoSpeechRecognitionModule.isRecognitionAvailable();
  } catch {
    return false;
  }
}

function mapError(code: string): SpeechErrorCode {
  switch (code) {
    case 'no-speech':
    case 'speech-timeout': return 'no-speech';
    case 'not-allowed':
    case 'service-not-allowed': return 'not-allowed';
    case 'network': return 'network';
    case 'aborted': return 'aborted';
    default: return 'unknown';
  }
}

function clearListeners(): void {
  for (const s of subscriptions) s.remove();
  subscriptions = [];
}

export function listen(lang: string, h: ListenHandlers): void {
  stopListening();
  clearListeners();

  let finalText = '';
  let interim = '';
  let failed = false;
  let cancelled = false;
  let ended = false;

  const finish = () => {
    if (ended) return;
    ended = true;
    active = false;
    cancelCurrent = null;
    clearListeners();
    // Cancelled: the screen has already gone back to ready, and a new
    // question may be listening by now, so nothing from this one is used.
    if (cancelled) return;
    const text = (finalText || interim).trim();
    if (!failed && text) h.onFinal(text);
    h.onEnd?.();
  };

  subscriptions = [
    ExpoSpeechRecognitionModule.addListener('result', (e) => {
      if (cancelled) return;
      const said = e.results[0]?.transcript ?? '';
      if (e.isFinal) {
        finalText = said;
        interim = '';
      } else {
        interim = said;
      }
      h.onInterim?.((finalText || interim).trim());
    }),
    ExpoSpeechRecognitionModule.addListener('error', (e) => {
      if (cancelled) return;
      const code = mapError(e.error);
      if (code === 'aborted') return; // we stopped it ourselves
      failed = true;
      h.onError(code, e.message || e.error || 'unknown');
    }),
    ExpoSpeechRecognitionModule.addListener('end', finish),
  ];

  active = true;
  cancelCurrent = () => { cancelled = true; };

  ExpoSpeechRecognitionModule.requestPermissionsAsync()
    .then((permission) => {
      if (cancelled || ended) return;
      if (!permission.granted) {
        failed = true;
        h.onError('not-allowed', 'Microphone permission was not given');
        finish();
        return;
      }
      ExpoSpeechRecognitionModule.start({
        lang,
        interimResults: true,
        continuous: false,
        maxAlternatives: 1,
      });
    })
    .catch((err: unknown) => {
      if (cancelled || ended) return;
      failed = true;
      h.onError('unknown', err instanceof Error ? err.message : String(err));
      finish();
    });
}

export function stopListening(): void {
  if (!active) return;
  try {
    // stop() lets a final result through; abort() (cancelListening)
    // discards it. This one is for leaving the screen or turning voice off.
    ExpoSpeechRecognitionModule.stop();
  } catch {
    // already stopped
  }
}

/**
 * Stops listening and throws away what was heard: nothing is asked. For a
 * person who said something they did not mean to (the mic shows Cancel
 * while it listens).
 */
export function cancelListening(): void {
  if (!active) return;
  cancelCurrent?.();
  cancelCurrent = null;
  active = false;
  clearListeners();
  try {
    ExpoSpeechRecognitionModule.abort();
  } catch {
    // already stopped
  }
}
