/**
 * AccessOne AI - Clinical Backend API Service
 * Multimodal neural assistive API client connected to FastAPI backend.
 */

import Constants from 'expo-constants';

// Automatically detect dev server host IP when running in Expo Go.
// The FastAPI backend runs on the same PC as Metro, so in development we prefer the
// Metro LAN IP over a hard-coded EXPO_PUBLIC_API_URL (which goes stale whenever the
// PC's Wi-Fi IP changes). Set EXPO_PUBLIC_API_URL_FORCE=1 to always use the env URL
// (e.g. a deployed backend).
const devHost = Constants?.expoConfig?.hostUri?.split(':')[0];
const isLanIp = !!devHost && /^\d{1,3}(\.\d{1,3}){3}$/.test(devHost);
const envUrl = process.env.EXPO_PUBLIC_API_URL;
const forceEnv = process.env.EXPO_PUBLIC_API_URL_FORCE === '1';

export const API_BASE_URL =
  envUrl && (forceEnv || !__DEV__ || !isLanIp)
    ? envUrl
    : `http://${devHost || 'localhost'}:8000/api/v1`;

export interface VisionApiResponse {
  success: boolean;
  mode: string;
  result_text: string;
  confidence: number;
  processing_ms: number;
  title: string;
  category: string;
  warning_text?: string;
  distance?: string;
  lux?: number;
  entities?: Record<string, any>;
  objects_detected?: Array<{ label: string; confidence: number; position: string; box?: number[] }>;
  hazards?: string[];
  limitations?: string;
}

export interface HearingSoundEvent {
  id: string;
  title: string;
  category: 'door' | 'alarm' | 'siren' | 'speech' | 'medical';
  direction: string;
  angleDeg: number;
  db: number;
  confidence: number;
  time: string;
}

export interface HearingTranscribeResponse {
  success: boolean;
  transcript: string;
  is_final: boolean;
  confidence?: number;
  timestamp: string;
  status: string;
  decibels: number;
  is_speech: boolean;
  sound_events: HearingSoundEvent[];
  processing_ms: number;
  session_id?: string;
  language: string;
  error?: string;
}

export interface SignKitRecognition {
  success: boolean;
  status: 'recognized' | 'uncertain' | 'no_hand' | 'unavailable' | 'network_error';
  label: string | null;
  confidence: number;
  hands: number;
  /** Per hand: 21 [x, y] points, normalized 0–1 in the captured image. */
  landmarks: number[][][];
  message?: string;
  processing_ms?: number;
}

export interface WalkGuidance {
  success: boolean;
  level: 'clear' | 'caution' | 'stop';
  /** Short spoken instruction, e.g. "Stop. Steps going down ahead." */
  say: string;
  source: 'ai' | 'detector';
  objects: Array<{ label: string; side: string; in_path: boolean; proximity: number; conf: number }>;
  timings_ms?: Record<string, number>;
}

export interface VoiceToSignResponse {
  success: boolean;
  status: 'recognized' | 'no_speech' | 'error';
  transcript: string;
  /** ISL gloss from Gemini, or null when AI glossing is off/unavailable (app glosses offline). */
  tokens: string[] | null;
  gloss_mode: 'online' | null;
  timings_ms?: Record<string, number>;
  message?: string;
}

export interface VoiceSynthesisRequest {
  text: string;
  speechRate?: number;
  pitch?: number;
  voiceProfile?: 'clinical-neutral' | 'warm-assistant' | 'urgent-alert';
}

export interface SosPayload {
  patientId: string;
  patientName: string;
  category: string;
  latitude: number;
  longitude: number;
  accuracyMeters: number;
  facility: string;
  medicalConditions: string[];
  allergies: string[];
  timestamp: string;
}

export interface SosResponse {
  status: 'dispatched' | 'acknowledged' | 'queued';
  cadIncidentId: string;
  estimatedArrivalMinutes: number;
  unitsAssigned: string[];
}

export const api = {
  healthCheck: async (): Promise<{ status: string; version: string; neuralEngine: string }> => {
    try {
      const res = await fetch(`${API_BASE_URL.replace('/api/v1', '')}/health`);
      if (res.ok) {
        return await res.json();
      }
      return { status: 'offline', version: '4.2.0', neuralEngine: 'On-Device CoreML/NNAPI' };
    } catch (e) {
      return { status: 'offline', version: '4.2.0', neuralEngine: 'Fallback Local' };
    }
  },

  vision: {
    /**
     * POST /api/v1/vision
     * Sends captured or uploaded image to backend for OCR, Scene Description, or Object Identification.
     * Routes internally: ocr→Windows WinRT, describe→Gemini 1.5 Flash, objects→YOLO.
     */
    analyze: async (payload: {
      image: string;
      mode: 'ocr' | 'describe' | 'objects' | 'barcode' | 'scene';
      language?: string;
    }): Promise<VisionApiResponse> => {
      const startTime = Date.now();
      try {
        const controller = new AbortController();
        // OCR can be slow on complex documents; Gemini is fast (~2-5s)
        const timeoutMs = payload.mode === 'ocr' || payload.mode === 'barcode' ? 30000 : 20000;
        const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

        const res = await fetch(`${API_BASE_URL}/vision`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            image: payload.image,
            mode: payload.mode,
            language: payload.language || 'en-US',
          }),
          signal: controller.signal,
        });

        clearTimeout(timeoutId);

        if (!res.ok) {
          const errBody = await res.text();
          throw new Error(`Server status ${res.status}: ${errBody}`);
        }

        const data: VisionApiResponse = await res.json();
        return data;
      } catch (error: any) {
        const isTimeout = error.name === 'AbortError';
        console.warn('[Vision API] Backend request failed:', error.message);
        const duration = Date.now() - startTime;
        return {
          success: false,
          mode: payload.mode,
          result_text: isTimeout
            ? `Analysis timed out. The image may be too complex or the backend is busy. Try again or use a clearer photo.`
            : `Vision service unreachable (${error.message}). Ensure the backend is running at ${API_BASE_URL}.`,
          confidence: 0,
          processing_ms: duration,
          title: isTimeout ? 'Analysis Timed Out' : 'Vision Service Unavailable',
          category: 'Network / Offline Mode',
          warning_text: isTimeout
            ? 'OCR timed out. Try a photo with less text or better lighting.'
            : 'Unable to connect to the AI vision backend. Verify network connection and backend status.',
          distance: 'Not Available',
          lux: 400,
        };
      }
    },

    /**
     * POST /api/v1/vision/walk
     * Walking mode: one short clear/caution/stop instruction per frame. Null when unreachable.
     */
    walk: async (image: string): Promise<WalkGuidance | null> => {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 6000);
      try {
        const res = await fetch(`${API_BASE_URL}/vision/walk`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ image }),
          signal: controller.signal,
        });
        if (!res.ok) return null;
        return (await res.json()) as WalkGuidance;
      } catch {
        return null;
      } finally {
        clearTimeout(timeoutId);
      }
    },

    /**
     * POST /api/v1/vision/describe
     * Dedicated endpoint: AI-powered scene description for visually impaired users.
     * Uses Gemini 1.5 Flash multimodal (if GEMINI_API_KEY set on backend), YOLO fallback.
     */
    describe: async (payload: {
      image: string;
      language?: string;
    }): Promise<VisionApiResponse> => {
      const startTime = Date.now();
      try {
        const controller = new AbortController();
        // Short descriptions return in ~1-3 s; give headroom for slow networks.
        const timeoutId = setTimeout(() => controller.abort(), 20000);

        const res = await fetch(`${API_BASE_URL}/vision/describe`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ image: payload.image, language: payload.language || 'en-US' }),
          signal: controller.signal,
        });

        clearTimeout(timeoutId);

        if (!res.ok) {
          // Fall back to main /vision endpoint with mode=describe
          return api.vision.analyze({ image: payload.image, mode: 'describe', language: payload.language });
        }

        return await res.json() as VisionApiResponse;
      } catch (error: any) {
        if (error?.name === 'AbortError') {
          // Don't double the wait by retrying a request that already timed out.
          return {
            success: false,
            mode: 'describe',
            result_text: 'Scene description timed out. Please try again.',
            confidence: 0,
            processing_ms: Date.now() - startTime,
            title: 'Analysis Timed Out',
            category: 'Network / Offline Mode',
          };
        }
        // Fall back to main endpoint on other errors
        return api.vision.analyze({ image: payload.image, mode: 'describe', language: payload.language });
      }
    },
  },

  hearing: {
    /**
     * POST /api/v1/hearing/transcribe
     * Sends recorded audio payload to backend for genuine speech-to-text recognition
     * and spectral environmental sound event detection (fire alarm, siren, door knock, etc.).
     */
    transcribe: async (payload: {
      audio: string;
      format?: string;
      language?: string;
      sessionId?: string;
      isFinal?: boolean;
    }): Promise<HearingTranscribeResponse> => {
      const startTime = Date.now();
      try {
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 30000); // 30s timeout for audio transcription

        const res = await fetch(`${API_BASE_URL}/hearing/transcribe`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            audio: payload.audio,
            format: payload.format || 'm4a',
            language: payload.language || 'en-US',
            session_id: payload.sessionId,
            is_final: payload.isFinal !== undefined ? payload.isFinal : true,
          }),
          signal: controller.signal,
        });

        clearTimeout(timeoutId);

        if (!res.ok) {
          const errBody = await res.text();
          throw new Error(`Server status ${res.status}: ${errBody}`);
        }

        const data: HearingTranscribeResponse = await res.json();
        return data;
      } catch (error: any) {
        console.warn('[Hearing API] Transcribe request error:', error.message);
        const duration = Date.now() - startTime;
        return {
          success: false,
          transcript: '',
          is_final: payload.isFinal !== undefined ? payload.isFinal : true,
          confidence: undefined,
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          status: 'network_failure',
          decibels: 36,
          is_speech: false,
          sound_events: [],
          processing_ms: duration,
          session_id: payload.sessionId,
          language: payload.language || 'en-US',
          error: error.message || 'Network unreachable',
        };
      }
    },

    streamAudioChunk: async (chunkBase64: string) => {
      return { transcriptChunk: '', decibels: 38, isSpeech: true };
    },
  },

  bridge: {
    /**
     * POST /api/v1/bridge/voice-to-sign
     * One spoken phrase -> transcript + ISL gloss in a single round trip.
     */
    voiceToSign: async (payload: { audio: string; format?: string; language?: string; aiGloss: boolean }): Promise<VoiceToSignResponse> => {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 15000);
      try {
        const res = await fetch(`${API_BASE_URL}/bridge/voice-to-sign`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            audio: payload.audio,
            format: payload.format || 'm4a',
            language: payload.language || 'en-US',
            ai_gloss: payload.aiGloss,
          }),
          signal: controller.signal,
        });
        if (!res.ok) throw new Error(`Server returned status ${res.status}`);
        return await res.json();
      } catch (err: any) {
        return {
          success: false,
          status: 'error',
          transcript: '',
          tokens: null,
          gloss_mode: null,
          message: err?.name === 'AbortError'
            ? 'Speech service timed out.'
            : `Speech service unreachable at ${API_BASE_URL} (${err?.message || 'network error'}).`,
        };
      } finally {
        clearTimeout(timeoutId);
      }
    },

    /**
     * POST /api/v1/bridge/sign-to-text
     * Sign Kit recognizer: MediaPipe hand landmarks + KNN over real ISL reference poses
     * (letters A–Z, numbers 0–9). Translation to gloss lives in src/signkit/translator.ts.
     */
    signToText: async (payload: { image: string; mode?: 'auto' | 'letters' | 'numbers' }): Promise<SignKitRecognition> => {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 15000);
      try {
        const res = await fetch(`${API_BASE_URL}/bridge/sign-to-text`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ image: payload.image, mode: payload.mode || 'auto' }),
          signal: controller.signal,
        });
        if (!res.ok) throw new Error(`Server returned status ${res.status}`);
        return await res.json();
      } catch (err: any) {
        return {
          success: false,
          status: 'network_error',
          label: null,
          confidence: 0,
          hands: 0,
          landmarks: [],
          message: `Sign recognition server unreachable at ${API_BASE_URL} (${err?.message || 'network error'}).`,
        };
      } finally {
        clearTimeout(timeoutId);
      }
    },

    synthesizeSpeech: async (req: VoiceSynthesisRequest): Promise<{ audioUrl?: string }> => {
      return { audioUrl: undefined }; // Local TTS via expo-speech
    },

    sendChatMessage: async (message: string, recipient: string) => {
      await new Promise((r) => setTimeout(r, 400));
      return { success: true, messageId: `msg-${Date.now()}` };
    },
  },

  safety: {
    dispatchEmergencyPayload: async (payload: SosPayload): Promise<SosResponse> => {
      await new Promise((r) => setTimeout(r, 500));
      return {
        status: 'dispatched',
        cadIncidentId: `CAD-SF-${Math.floor(100000 + Math.random() * 900000)}`,
        estimatedArrivalMinutes: 4,
        unitsAssigned: ['Medic Unit 14', 'St. Jude Security Lead'],
      };
    },
  },
};
