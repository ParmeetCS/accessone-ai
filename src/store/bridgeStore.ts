import { create } from 'zustand';
import * as Speech from 'expo-speech';
import * as Haptics from '../utils/haptics';
import { useUserStore } from './userStore';
import { speechRecognitionService } from '../services/speechRecognitionService';

export type BridgeMode = 'two-way-chat' | 'voice-to-sign' | 'sign-to-voice' | 'text-to-sign';

export interface BridgeMessage {
  id: string;
  sender: 'doctor' | 'user';
  senderName: string;
  senderRole: string;
  text: string;
  timestamp: string;
  isSpokenToRoom?: boolean;
  confidence?: number;
}

const INITIAL_MESSAGES: BridgeMessage[] = [
  {
    id: 'b-1',
    sender: 'doctor',
    senderName: 'Dr. Patel',
    senderRole: 'Clinical Pharmacist',
    text: 'Please take one tablet twice daily with food. Do you have any questions about potential drowsiness or allergies?',
    timestamp: '10:14 AM',
    isSpokenToRoom: false,
  },
  {
    id: 'b-2',
    sender: 'user',
    senderName: 'Sarah (You)',
    senderRole: 'Patient Voice Synthesis',
    text: 'Will this medication interact with my daily allergy antihistamines? Also, can I pick up the refill on Tuesday afternoon?',
    timestamp: '10:15 AM',
    isSpokenToRoom: true,
  },
];

const QUICK_PHRASES = [
  'Yes, I understand clearly.',
  'Could you please speak a bit slower?',
  'Can you please write it down?',
  'For how many days should I continue this dosage?',
  'Does this cause drowsiness?',
  'I need to verify my insurance copay.',
];

interface BridgeState {
  // Mode selection
  bridgeMode: BridgeMode;
  setBridgeMode: (mode: BridgeMode) => void;

  messages: BridgeMessage[];
  quickPhrases: string[];
  isPartnerListening: boolean;
  isUserVoiceRecording: boolean;
  isCounterFlipped: boolean;
  showAslDrawer: boolean;
  typedVoiceText: string;
  bridgeSpeed: number;

  // Review & Approval state for speech recognition
  pendingTranscript: string | null;
  pendingConfidence: number | null;
  pendingSender: 'doctor' | 'user';
  isReviewingTranscript: boolean;

  // Actions
  setBridgeSpeed: (speed: number) => void;
  togglePartnerListening: () => Promise<void>;
  startUserVoiceInput: () => Promise<void>;
  stopUserVoiceInput: () => Promise<void>;
  toggleCounterFlipped: () => void;
  toggleAslDrawer: () => void;
  setTypedVoiceText: (text: string) => void;
  setPendingTranscript: (text: string) => void;
  approvePendingTranscript: () => Promise<void>;
  discardPendingTranscript: () => void;
  speakAloudText: (textToSpeak: string, isFromUser?: boolean) => Promise<void>;
  quickSpeakPill: (phrase: string) => Promise<void>;
  replayMessageAudio: (msg: BridgeMessage) => Promise<void>;

}

export const useBridgeStore = create<BridgeState>((set, get) => ({
  bridgeMode: 'two-way-chat',
  messages: INITIAL_MESSAGES,
  quickPhrases: QUICK_PHRASES,
  isPartnerListening: false,
  isUserVoiceRecording: false,
  isCounterFlipped: false,
  showAslDrawer: false,
  typedVoiceText: '',
  bridgeSpeed: 1.0,

  pendingTranscript: null,
  pendingConfidence: null,
  pendingSender: 'doctor',
  isReviewingTranscript: false,

  setBridgeMode: (mode) => {
    try {
      Haptics.selectionAsync();
    } catch {}
    set({ bridgeMode: mode });
  },

  setBridgeSpeed: (speed) => {
    try {
      Haptics.selectionAsync();
    } catch {}
    set({ bridgeSpeed: speed });
  },

  togglePartnerListening: async () => {
    const isCurrentlyListening = get().isPartnerListening;

    if (!isCurrentlyListening) {
      try {
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      } catch {}

      const userLang = useUserStore.getState().language || 'en-US';
      const started = await speechRecognitionService.startListening({
      owner: 'bridge',
        language: userLang,
        continuous: false,
      });

      if (started) {
        set({ isPartnerListening: true, pendingSender: 'doctor' });
      }
    } else {
      try {
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
      } catch {}

      set({ isPartnerListening: false });
      const res = await speechRecognitionService.stopListening();

      if (res && res.transcript && res.transcript.trim()) {
        set({
          pendingTranscript: res.transcript.trim(),
          pendingConfidence: res.confidence || 92,
          pendingSender: 'doctor',
          isReviewingTranscript: true,
        });
      } else {
        // Never fabricate clinical statements: tell the user nothing was captured.
        set({
          pendingTranscript: null,
          isReviewingTranscript: false,
        });
        try {
          Speech.speak('No clear speech was detected. Please ask the provider to speak again, closer to the phone.', {
            rate: get().bridgeSpeed,
          });
        } catch {}
      }
    }
  },

  startUserVoiceInput: async () => {
    try {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    } catch {}

    const userLang = useUserStore.getState().language || 'en-US';
    const started = await speechRecognitionService.startListening({
      owner: 'bridge',
      language: userLang,
      continuous: false,
    });

    if (started) {
      set({ isUserVoiceRecording: true, pendingSender: 'user' });
    }
  },

  stopUserVoiceInput: async () => {
    try {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy);
    } catch {}

    set({ isUserVoiceRecording: false });
    const res = await speechRecognitionService.stopListening();

    if (res && res.transcript && res.transcript.trim()) {
      set({
        pendingTranscript: res.transcript.trim(),
        pendingConfidence: res.confidence || 94,
        pendingSender: 'user',
        isReviewingTranscript: true,
      });
    }
  },

  setPendingTranscript: (text) => set({ pendingTranscript: text }),

  approvePendingTranscript: async () => {
    const { pendingTranscript, pendingSender, pendingConfidence } = get();
    if (!pendingTranscript || !pendingTranscript.trim()) {
      set({ isReviewingTranscript: false, pendingTranscript: null });
      return;
    }

    const isUser = pendingSender === 'user';
    const newMsg: BridgeMessage = {
      id: `b-${Date.now()}`,
      sender: pendingSender,
      senderName: isUser ? 'Sarah (You)' : 'Dr. Patel',
      senderRole: isUser ? 'Patient Voice' : 'Clinical Pharmacist',
      text: pendingTranscript.trim(),
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      isSpokenToRoom: isUser,
      confidence: pendingConfidence || undefined,
    };

    set((state) => ({
      messages: [...state.messages, newMsg],
      isReviewingTranscript: false,
      pendingTranscript: null,
      pendingConfidence: null,
    }));

    try {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    } catch {}

    if (isUser) {
      get().speakAloudText(newMsg.text, false);
    }
  },

  discardPendingTranscript: () => {
    try {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    } catch {}
    set({
      isReviewingTranscript: false,
      pendingTranscript: null,
      pendingConfidence: null,
    });
  },

  toggleCounterFlipped: () => {
    try {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    } catch {}
    set((state) => ({ isCounterFlipped: !state.isCounterFlipped }));
  },

  toggleAslDrawer: () => {
    try {
      Haptics.selectionAsync();
    } catch {}
    set((state) => ({ showAslDrawer: !state.showAslDrawer }));
  },

  setTypedVoiceText: (text) => set({ typedVoiceText: text }),

  speakAloudText: async (textToSpeak, isFromUser = true) => {
    if (!textToSpeak.trim()) return;

    const currentSpeed = get().bridgeSpeed || useUserStore.getState().speechRate || 1.0;

    try {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy);
    } catch {}

    if (isFromUser) {
      const newMsg: BridgeMessage = {
        id: `b-${Date.now()}`,
        sender: 'user',
        senderName: 'Sarah (You)',
        senderRole: 'Patient Voice Synthesis',
        text: textToSpeak.trim(),
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        isSpokenToRoom: true,
      };
      set((state) => ({
        messages: [...state.messages, newMsg],
        typedVoiceText: '',
      }));
    }

    try {
      Speech.speak(textToSpeak, {
        rate: currentSpeed,
        pitch: 1.0,
        language: 'en-US',
      });
    } catch {}
  },

  quickSpeakPill: async (phrase) => {
    await get().speakAloudText(phrase, true);
  },

  replayMessageAudio: async (msg) => {
    try {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      Speech.speak(msg.text, {
        rate: get().bridgeSpeed,
        pitch: 1.0,
      });
    } catch {}
  },

}));
