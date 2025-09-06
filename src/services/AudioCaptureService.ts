import { 
  AudioChunk, 
  TranscriptResult, 
  AudioProcessingConfig, 
  DEFAULT_AUDIO_CONFIG,
  ListeningError,
  AudioPermissionState 
} from '../types/listening';

export class AudioCaptureService {
  private mediaRecorder: MediaRecorder | null = null;
  private audioStream: MediaStream | null = null;
  private config: AudioProcessingConfig;
  private isRecording = false;
  private currentChunk: Blob[] = [];
  private chunkStartTime = 0;
  private lastSpeechTime = 0;
  private wordCount = 0;
  private recognition: SpeechRecognition | null = null;
  private permissionState: AudioPermissionState = { granted: false, requested: false };

  // Event callbacks
  private onTranscriptCallback?: (transcript: TranscriptResult) => void;
  private onErrorCallback?: (error: ListeningError) => void;
  private onChunkCallback?: (chunk: AudioChunk) => void;

  constructor(config: AudioProcessingConfig = DEFAULT_AUDIO_CONFIG) {
    this.config = config;
    this.setupSpeechRecognition();
  }

  private setupSpeechRecognition(): void {
    // Check if browser supports speech recognition
    const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    
    if (!SpeechRecognition) {
      console.warn('Speech recognition not supported in this browser');
      return;
    }

    this.recognition = new SpeechRecognition();
    this.recognition.continuous = true;
    this.recognition.interimResults = true;
    this.recognition.lang = 'ja-JP'; // Primary language Japanese, can be made configurable

    this.recognition.onresult = (event: SpeechRecognitionEvent) => {
      let finalTranscript = '';
      let interimTranscript = '';

      for (let i = event.resultIndex; i < event.results.length; i++) {
        const transcript = event.results[i][0].transcript;
        if (event.results[i].isFinal) {
          finalTranscript += transcript;
        } else {
          interimTranscript += transcript;
        }
      }

      if (finalTranscript) {
        this.handleTranscript(finalTranscript, event.results[event.resultIndex][0].confidence);
        this.lastSpeechTime = Date.now();
        this.wordCount += finalTranscript.split(' ').length;
      }

      // Check if we should create a new chunk based on silence or word count
      this.checkChunkBoundary();
    };

    this.recognition.onerror = (event: SpeechRecognitionErrorEvent) => {
      this.handleError({
        type: 'TRANSCRIPTION_FAILED',
        message: `Speech recognition error: ${event.error}`,
        timestamp: Date.now(),
        recoverable: event.error !== 'not-allowed'
      });
    };

    this.recognition.onend = () => {
      // Restart recognition if we're still supposed to be recording
      if (this.isRecording && this.recognition) {
        try {
          this.recognition.start();
        } catch (error) {
          console.warn('Failed to restart speech recognition:', error);
        }
      }
    };
  }

  async requestPermission(): Promise<boolean> {
    if (this.permissionState.granted) {
      return true;
    }

    this.permissionState.requested = true;

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      this.permissionState.granted = true;
      this.permissionState.error = undefined;
      
      // Stop the test stream
      stream.getTracks().forEach(track => track.stop());
      
      return true;
    } catch (error: any) {
      this.permissionState.granted = false;
      this.permissionState.error = error.message;
      
      this.handleError({
        type: 'PERMISSION_DENIED',
        message: `Microphone permission denied: ${error.message}`,
        timestamp: Date.now(),
        recoverable: false
      });
      
      return false;
    }
  }

  async startCapture(): Promise<boolean> {
    if (this.isRecording) {
      return true;
    }

    // Request permission first
    const hasPermission = await this.requestPermission();
    if (!hasPermission) {
      return false;
    }

    try {
      // Get audio stream
      this.audioStream = await navigator.mediaDevices.getUserMedia({ 
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true
        }
      });

      // Set up MediaRecorder for audio chunks
      this.mediaRecorder = new MediaRecorder(this.audioStream, {
        mimeType: 'audio/webm;codecs=opus'
      });

      this.mediaRecorder.ondataavailable = (event: BlobEvent) => {
        if (event.data.size > 0) {
          this.currentChunk.push(event.data);
        }
      };

      this.mediaRecorder.onstop = () => {
        this.processCurrentChunk();
      };

      // Start recording
      this.mediaRecorder.start(1000); // Collect data every second
      this.isRecording = true;
      this.chunkStartTime = Date.now();
      this.lastSpeechTime = Date.now();
      this.wordCount = 0;

      // Start speech recognition
      if (this.recognition) {
        this.recognition.start();
      }

      return true;
    } catch (error: any) {
      this.handleError({
        type: 'AUDIO_CAPTURE_FAILED',
        message: `Failed to start audio capture: ${error.message}`,
        timestamp: Date.now(),
        recoverable: true
      });
      return false;
    }
  }

  stopCapture(): void {
    if (!this.isRecording) {
      return;
    }

    this.isRecording = false;

    // Stop MediaRecorder
    if (this.mediaRecorder && this.mediaRecorder.state !== 'inactive') {
      this.mediaRecorder.stop();
    }

    // Stop speech recognition
    if (this.recognition) {
      this.recognition.stop();
    }

    // Stop audio stream
    if (this.audioStream) {
      this.audioStream.getTracks().forEach(track => track.stop());
      this.audioStream = null;
    }

    // Process any remaining chunk
    this.processCurrentChunk();
  }

  private checkChunkBoundary(): void {
    const now = Date.now();
    const silenceDuration = now - this.lastSpeechTime;
    
    // Create new chunk if silence threshold exceeded or word limit reached
    if (silenceDuration > this.config.chunkSilenceThreshold || 
        this.wordCount >= this.config.chunkWordLimit) {
      this.createNewChunk();
    }
  }

  private createNewChunk(): void {
    if (this.mediaRecorder && this.mediaRecorder.state === 'recording') {
      this.mediaRecorder.stop();
      // MediaRecorder will trigger onstop which calls processCurrentChunk
      
      // Restart recording for next chunk
      setTimeout(() => {
        if (this.isRecording && this.mediaRecorder) {
          this.mediaRecorder.start(1000);
          this.chunkStartTime = Date.now();
          this.wordCount = 0;
        }
      }, 100);
    }
  }

  private processCurrentChunk(): void {
    if (this.currentChunk.length === 0) {
      return;
    }

    const chunkBlob = new Blob(this.currentChunk, { type: 'audio/webm;codecs=opus' });
    const chunk: AudioChunk = {
      id: `chunk_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
      data: chunkBlob,
      timestamp: this.chunkStartTime,
      duration: Date.now() - this.chunkStartTime,
      silenceDuration: Date.now() - this.lastSpeechTime,
      wordCount: this.wordCount
    };

    // Clear current chunk
    this.currentChunk = [];

    // Notify callback
    if (this.onChunkCallback) {
      this.onChunkCallback(chunk);
    }
  }

  private handleTranscript(text: string, confidence: number = 1.0): void {
    const transcript: TranscriptResult = {
      id: `transcript_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
      text: text.trim(),
      timestamp: Date.now(),
      confidence,
      isProcessed: false
    };

    if (this.onTranscriptCallback) {
      this.onTranscriptCallback(transcript);
    }
  }

  private handleError(error: ListeningError): void {
    console.error('AudioCaptureService error:', error);
    if (this.onErrorCallback) {
      this.onErrorCallback(error);
    }
  }

  // Event subscription methods
  onTranscript(callback: (transcript: TranscriptResult) => void): void {
    this.onTranscriptCallback = callback;
  }

  onError(callback: (error: ListeningError) => void): void {
    this.onErrorCallback = callback;
  }

  onChunk(callback: (chunk: AudioChunk) => void): void {
    this.onChunkCallback = callback;
  }

  // Getters
  get isActive(): boolean {
    return this.isRecording;
  }

  get hasPermission(): boolean {
    return this.permissionState.granted;
  }

  get permissionError(): string | undefined {
    return this.permissionState.error;
  }

  // Cleanup
  destroy(): void {
    this.stopCapture();
    this.onTranscriptCallback = undefined;
    this.onErrorCallback = undefined;
    this.onChunkCallback = undefined;
  }
}