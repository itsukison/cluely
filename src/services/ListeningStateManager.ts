import { 
  ListeningState, 
  ListeningSession, 
  ListeningEvent, 
  ListeningError,
  DetectedQuestion,
  TranscriptResult,
  AudioProcessingConfig,
  DEFAULT_AUDIO_CONFIG
} from '../types/listening';
import { AudioCaptureService } from './AudioCaptureService';
import { QuestionDetectionService } from './QuestionDetectionService';
import { QuestionRefinementService } from './QuestionRefinementService';

export class ListeningStateManager {
  private state: ListeningState;
  private currentSession: ListeningSession | null = null;
  private config: AudioProcessingConfig;
  
  // Services
  private audioCaptureService: AudioCaptureService;
  private questionDetectionService: QuestionDetectionService;
  private questionRefinementService: QuestionRefinementService;
  
  // Timers
  private refinementTimer: NodeJS.Timeout | null = null;
  private cleanupTimer: NodeJS.Timeout | null = null;
  
  // Event callbacks
  private eventCallbacks: Array<(event: ListeningEvent) => void> = [];

  constructor(config: AudioProcessingConfig = DEFAULT_AUDIO_CONFIG) {
    this.config = config;
    
    // Initialize state
    this.state = {
      isActive: false,
      isProcessing: false,
      hasPermission: false,
      sessionId: '',
      error: undefined
    };

    // Initialize services
    this.audioCaptureService = new AudioCaptureService(config);
    this.questionDetectionService = new QuestionDetectionService(config);
    this.questionRefinementService = new QuestionRefinementService(config);

    this.setupServiceCallbacks();
    this.setupPeriodicTasks();
  }

  /**
   * Sets up callbacks between services
   */
  private setupServiceCallbacks(): void {
    // Audio capture callbacks
    this.audioCaptureService.onTranscript((transcript: TranscriptResult) => {
      this.handleTranscript(transcript);
    });

    this.audioCaptureService.onError((error: ListeningError) => {
      this.handleError(error);
    });

    // Question refinement callbacks
    this.questionRefinementService.onRefinedQuestions((questions: DetectedQuestion[]) => {
      this.handleRefinedQuestions(questions);
    });

    this.questionRefinementService.onError((error: ListeningError) => {
      this.handleError(error);
    });
  }

  /**
   * Sets up periodic tasks for batch processing and cleanup
   */
  private setupPeriodicTasks(): void {
    // Periodic refinement check
    this.refinementTimer = setInterval(() => {
      this.checkForRefinement();
    }, 5000); // Check every 5 seconds

    // Periodic cleanup
    this.cleanupTimer = setInterval(() => {
      this.questionDetectionService.cleanupOldQuestions();
    }, 300000); // Cleanup every 5 minutes
  }

  /**
   * Starts the listening session
   */
  async startListening(): Promise<boolean> {
    if (this.state.isActive) {
      console.warn('Listening session already active');
      return true;
    }

    try {
      this.setState({ isProcessing: true, error: undefined });

      // Start audio capture
      const success = await this.audioCaptureService.startCapture();
      
      if (success) {
        // Create new session
        this.currentSession = {
          id: `session_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
          startTime: Date.now(),
          totalQuestions: 0,
          totalTranscripts: 0,
          apiCallsUsed: 0
        };

        this.setState({
          isActive: true,
          isProcessing: false,
          hasPermission: true,
          sessionId: this.currentSession.id,
          startTime: this.currentSession.startTime
        });

        this.emitEvent({
          type: 'LISTENING_STARTED',
          sessionId: this.currentSession.id
        });

        return true;
      } else {
        this.setState({
          isProcessing: false,
          hasPermission: false,
          error: this.audioCaptureService.permissionError || 'Failed to start audio capture'
        });
        return false;
      }
    } catch (error: any) {
      this.handleError({
        type: 'UNKNOWN',
        message: `Failed to start listening: ${error.message}`,
        timestamp: Date.now(),
        recoverable: true
      });
      return false;
    }
  }

  /**
   * Stops the listening session
   */
  stopListening(): void {
    if (!this.state.isActive) {
      return;
    }

    try {
      // Stop audio capture
      this.audioCaptureService.stopCapture();

      // Finalize session
      if (this.currentSession) {
        this.currentSession.endTime = Date.now();
        
        this.emitEvent({
          type: 'LISTENING_STOPPED',
          sessionId: this.currentSession.id
        });
      }

      this.setState({
        isActive: false,
        isProcessing: false,
        sessionId: '',
        startTime: undefined
      });

      this.currentSession = null;
    } catch (error: any) {
      this.handleError({
        type: 'UNKNOWN',
        message: `Error stopping listening: ${error.message}`,
        timestamp: Date.now(),
        recoverable: false
      });
    }
  }

  /**
   * Toggles listening state
   */
  async toggleListening(): Promise<boolean> {
    if (this.state.isActive) {
      this.stopListening();
      return false;
    } else {
      return await this.startListening();
    }
  }

  /**
   * Pauses listening (stops capture but maintains session)
   */
  pauseListening(): void {
    if (this.state.isActive) {
      this.audioCaptureService.stopCapture();
      this.setState({ isProcessing: true }); // Show as paused
    }
  }

  /**
   * Resumes listening
   */
  async resumeListening(): Promise<boolean> {
    if (this.state.isActive && this.state.isProcessing) {
      const success = await this.audioCaptureService.startCapture();
      if (success) {
        this.setState({ isProcessing: false });
        return true;
      }
    }
    return false;
  }

  /**
   * Handles transcript from audio capture
   */
  private handleTranscript(transcript: TranscriptResult): void {
    if (this.currentSession) {
      this.currentSession.totalTranscripts++;
    }

    this.emitEvent({
      type: 'TRANSCRIPT_GENERATED',
      transcript
    });

    // Analyze for questions
    const question = this.questionDetectionService.analyzeTranscript(transcript);
    if (question) {
      if (this.currentSession) {
        this.currentSession.totalQuestions++;
      }

      this.emitEvent({
        type: 'QUESTION_DETECTED',
        question
      });
    }
  }

  /**
   * Checks if questions are ready for refinement
   */
  private async checkForRefinement(): Promise<void> {
    if (!this.state.isActive || !this.questionRefinementService.canRefineNow()) {
      return;
    }

    const questionsToRefine = this.questionDetectionService.getQuestionsForRefinement();
    if (questionsToRefine.length > 0) {
      try {
        await this.questionRefinementService.refineQuestions(questionsToRefine);
        
        if (this.currentSession) {
          this.currentSession.apiCallsUsed++;
        }
      } catch (error) {
        // Error handling is done in the refinement service
        console.warn('Refinement failed, questions will remain unrefined');
      }
    }
  }

  /**
   * Handles refined questions from refinement service
   */
  private handleRefinedQuestions(questions: DetectedQuestion[]): void {
    // Update questions in detection service
    const refinedData = questions.map(q => ({
      id: q.id,
      refinedText: q.refinedText || q.rawText
    }));
    
    this.questionDetectionService.updateRefinedQuestions(refinedData);

    this.emitEvent({
      type: 'QUESTIONS_REFINED',
      questions
    });
  }

  /**
   * Generates answer for a specific question
   */
  async generateAnswer(questionId: string, responseMode?: { type: 'plain' | 'qna'; collectionId?: string }): Promise<string> {
    const question = this.questionDetectionService.getQuestion(questionId);
    if (!question) {
      throw new Error('Question not found');
    }

    try {
      const questionText = question.refinedText || question.rawText;
      let answer: string;

      if (responseMode?.type === 'qna' && responseMode.collectionId) {
        // Use RAG-enabled chat
        const result = await (window as any).electronAPI.invoke(
          'gemini-chat-rag',
          questionText,
          responseMode.collectionId
        );
        answer = result.response;
      } else {
        // Use plain Gemini chat
        answer = await (window as any).electronAPI.invoke('gemini-chat', questionText);
      }

      // Mark question as answered
      this.questionDetectionService.markQuestionAnswered(questionId, answer);

      this.emitEvent({
        type: 'ANSWER_GENERATED',
        questionId,
        answer
      });

      return answer;
    } catch (error: any) {
      throw new Error(`Failed to generate answer: ${error.message}`);
    }
  }

  /**
   * Handles errors from services
   */
  private handleError(error: ListeningError): void {
    this.setState({ error: error.message });
    
    this.emitEvent({
      type: 'ERROR_OCCURRED',
      error
    });

    // Handle critical errors by stopping listening
    if (!error.recoverable) {
      this.stopListening();
    }
  }

  /**
   * Updates the internal state
   */
  private setState(updates: Partial<ListeningState>): void {
    this.state = { ...this.state, ...updates };
  }

  /**
   * Emits an event to all subscribers
   */
  private emitEvent(event: ListeningEvent): void {
    this.eventCallbacks.forEach(callback => {
      try {
        callback(event);
      } catch (error) {
        console.error('Error in event callback:', error);
      }
    });
  }

  /**
   * Subscribes to listening events
   */
  onEvent(callback: (event: ListeningEvent) => void): () => void {
    this.eventCallbacks.push(callback);
    
    // Return unsubscribe function
    return () => {
      const index = this.eventCallbacks.indexOf(callback);
      if (index > -1) {
        this.eventCallbacks.splice(index, 1);
      }
    };
  }

  /**
   * Gets current listening state
   */
  getState(): ListeningState {
    return { ...this.state };
  }

  /**
   * Gets current session info
   */
  getCurrentSession(): ListeningSession | null {
    return this.currentSession ? { ...this.currentSession } : null;
  }

  /**
   * Gets all detected questions
   */
  getAllQuestions(): DetectedQuestion[] {
    return this.questionDetectionService.getAllQuestions();
  }

  /**
   * Gets buffer statistics
   */
  getStats(): {
    session: ListeningSession | null;
    bufferStats: any;
    refinementStats: any;
    audioActive: boolean;
  } {
    return {
      session: this.getCurrentSession(),
      bufferStats: this.questionDetectionService.getBufferStats(),
      refinementStats: this.questionRefinementService.getStats(),
      audioActive: this.audioCaptureService.isActive
    };
  }

  /**
   * Clears all questions and resets buffers
   */
  clearQuestions(): void {
    this.questionDetectionService.clearBuffer();
  }

  /**
   * Cleanup and destroy
   */
  destroy(): void {
    this.stopListening();
    
    // Clear timers
    if (this.refinementTimer) {
      clearInterval(this.refinementTimer);
    }
    if (this.cleanupTimer) {
      clearInterval(this.cleanupTimer);
    }

    // Destroy services
    this.audioCaptureService.destroy();
    this.questionRefinementService.destroy();

    // Clear callbacks
    this.eventCallbacks = [];
  }
}