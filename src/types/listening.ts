// Types and interfaces for always-on listening feature

export interface TranscriptResult {
  id: string;
  text: string;
  timestamp: number;
  confidence?: number;
  isProcessed: boolean;
}

export interface DetectedQuestion {
  id: string;
  rawText: string;
  refinedText?: string;
  timestamp: number;
  confidence: number;
  isRefined: boolean;
  answer?: string;
  isAnswered: boolean;
}

export interface ListeningState {
  isActive: boolean;
  isProcessing: boolean;
  hasPermission: boolean;
  error?: string;
  sessionId: string;
  startTime?: number;
}

export interface AudioChunk {
  id: string;
  data: Blob;
  timestamp: number;
  duration: number;
  silenceDuration?: number;
  wordCount?: number;
}

export interface QuestionBuffer {
  questions: DetectedQuestion[];
  lastBatchTime: number;
  pendingRefinement: DetectedQuestion[];
}

export interface ListeningSession {
  id: string;
  startTime: number;
  endTime?: number;
  totalQuestions: number;
  totalTranscripts: number;
  apiCallsUsed: number;
}

export interface AudioProcessingConfig {
  chunkSilenceThreshold: number; // milliseconds
  chunkWordLimit: number;
  batchProcessingInterval: number; // seconds
  maxQuestionsPerBatch: number;
  rateLimitInterval: number; // seconds
  maxQuestionsInPanel: number;
}

export interface AudioPermissionState {
  granted: boolean;
  requested: boolean;
  error?: string;
}

export interface ListeningError {
  type: 'PERMISSION_DENIED' | 'AUDIO_CAPTURE_FAILED' | 'TRANSCRIPTION_FAILED' | 'API_ERROR' | 'UNKNOWN';
  message: string;
  timestamp: number;
  recoverable: boolean;
}

// Event types for listening system
export type ListeningEvent = 
  | { type: 'LISTENING_STARTED'; sessionId: string }
  | { type: 'LISTENING_STOPPED'; sessionId: string }
  | { type: 'TRANSCRIPT_GENERATED'; transcript: TranscriptResult }
  | { type: 'QUESTION_DETECTED'; question: DetectedQuestion }
  | { type: 'QUESTIONS_REFINED'; questions: DetectedQuestion[] }
  | { type: 'ANSWER_GENERATED'; questionId: string; answer: string }
  | { type: 'ERROR_OCCURRED'; error: ListeningError };

// Default configuration
export const DEFAULT_AUDIO_CONFIG: AudioProcessingConfig = {
  chunkSilenceThreshold: 800, // 800ms
  chunkWordLimit: 40,
  batchProcessingInterval: 30, // 30 seconds
  maxQuestionsPerBatch: 3,
  rateLimitInterval: 20, // 20 seconds
  maxQuestionsInPanel: 20
};