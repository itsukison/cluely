import { 
  DetectedQuestion, 
  AudioProcessingConfig, 
  DEFAULT_AUDIO_CONFIG,
  ListeningError 
} from '../types/listening';

export class QuestionRefinementService {
  private config: AudioProcessingConfig;
  private lastApiCall = 0;
  private apiCallCount = 0;
  private isProcessing = false;

  // Event callbacks
  private onRefinedQuestionsCallback?: (questions: DetectedQuestion[]) => void;
  private onErrorCallback?: (error: ListeningError) => void;

  constructor(config: AudioProcessingConfig = DEFAULT_AUDIO_CONFIG) {
    this.config = config;
  }

  /**
   * Processes a batch of questions for refinement using Gemini API
   */
  async refineQuestions(questions: DetectedQuestion[]): Promise<DetectedQuestion[]> {
    if (this.isProcessing) {
      console.warn('Question refinement already in progress, skipping batch');
      return [];
    }

    // Check rate limiting
    const now = Date.now();
    const timeSinceLastCall = now - this.lastApiCall;
    
    if (timeSinceLastCall < (this.config.rateLimitInterval * 1000)) {
      console.warn(`Rate limit active, skipping refinement. Wait ${this.config.rateLimitInterval - Math.floor(timeSinceLastCall / 1000)} more seconds`);
      return [];
    }

    if (questions.length === 0) {
      return [];
    }

    this.isProcessing = true;
    this.lastApiCall = now;
    this.apiCallCount++;

    try {
      // Prepare the prompt for Gemini
      const prompt = this.createRefinementPrompt(questions);
      
      // Call Gemini API through existing electron API
      const response = await this.callGeminiAPI(prompt);
      
      // Parse the response and update questions
      const refinedQuestions = this.parseRefinementResponse(response, questions);
      
      // Notify callback
      if (this.onRefinedQuestionsCallback) {
        this.onRefinedQuestionsCallback(refinedQuestions);
      }

      return refinedQuestions;
    } catch (error: any) {
      this.handleError({
        type: 'API_ERROR',
        message: `Question refinement failed: ${error.message}`,
        timestamp: Date.now(),
        recoverable: true
      });

      // Return questions with fallback refinement
      return this.applyFallbackRefinement(questions);
    } finally {
      this.isProcessing = false;
    }
  }

  /**
   * Creates a prompt for Gemini to refine questions
   */
  private createRefinementPrompt(questions: DetectedQuestion[]): string {
    const questionTexts = questions.map((q, index) => `${index + 1}. ${q.rawText}`).join('\n');
    
    return `以下の文章から質問を抽出し、簡潔で分かりやすい日本語の質問文に書き直してください。
各質問は明確で理解しやすい形に整理し、元の意味を保持してください。
質問でない文章は除外してください。

入力文章:
${questionTexts}

出力形式:
各質問を番号付きリストで返してください。質問でない場合は「質問なし」と返してください。

例:
1. これはどのように動作しますか？
2. なぜこの結果になるのでしょうか？
3. 質問なし

回答:`;
  }

  /**
   * Calls Gemini API through electron IPC
   */
  private async callGeminiAPI(prompt: string): Promise<string> {
    try {
      // Use the existing gemini-chat IPC handler
      const response = await (window as any).electronAPI.invoke('gemini-chat', prompt);
      return response;
    } catch (error: any) {
      // Check if it's a usage limit error
      if (error.message && (
        error.message.includes('Usage limit exceeded') ||
        error.message.includes('Monthly limit') ||
        error.message.includes('Insufficient usage remaining')
      )) {
        throw new Error('Usage limit exceeded for question refinement');
      }
      throw error;
    }
  }

  /**
   * Parses Gemini's response and maps it back to questions
   */
  private parseRefinementResponse(response: string, originalQuestions: DetectedQuestion[]): DetectedQuestion[] {
    const refinedQuestions: DetectedQuestion[] = [];
    
    try {
      // Split response into lines and extract numbered items
      const lines = response.split('\n').filter(line => line.trim());
      const numberedItems: string[] = [];
      
      for (const line of lines) {
        const match = line.match(/^\d+\.\s*(.+)$/);
        if (match) {
          const content = match[1].trim();
          if (content && content !== '質問なし' && content.toLowerCase() !== 'no question') {
            numberedItems.push(content);
          } else {
            numberedItems.push(''); // Placeholder for non-questions
          }
        }
      }

      // Map refined questions back to original questions
      for (let i = 0; i < originalQuestions.length && i < numberedItems.length; i++) {
        const originalQuestion = originalQuestions[i];
        const refinedText = numberedItems[i];
        
        if (refinedText) {
          // Create refined question
          const refinedQuestion: DetectedQuestion = {
            ...originalQuestion,
            refinedText: refinedText,
            isRefined: true
          };
          refinedQuestions.push(refinedQuestion);
        }
        // If refinedText is empty, the question was filtered out as not being a real question
      }

    } catch (error) {
      console.warn('Failed to parse refinement response, using fallback:', error);
      return this.applyFallbackRefinement(originalQuestions);
    }

    return refinedQuestions;
  }

  /**
   * Applies basic fallback refinement when API fails
   */
  private applyFallbackRefinement(questions: DetectedQuestion[]): DetectedQuestion[] {
    return questions.map(question => ({
      ...question,
      refinedText: this.basicQuestionCleanup(question.rawText),
      isRefined: true
    }));
  }

  /**
   * Basic text cleanup for fallback refinement
   */
  private basicQuestionCleanup(text: string): string {
    let cleaned = text.trim();
    
    // Remove common speech recognition artifacts
    cleaned = cleaned.replace(/\s+/g, ' '); // Multiple spaces
    cleaned = cleaned.replace(/[。、]+$/, ''); // Trailing punctuation
    
    // Ensure question ends appropriately
    if (!cleaned.match(/[？?]$/)) {
      // Add question mark if it looks like a question but doesn't have one
      if (cleaned.match(/(ですか|でしょうか|ませんか|なぜ|どう|何|いつ|どこ|だれ|誰)/) ||
          cleaned.match(/^(what|who|when|where|why|how|which)/i)) {
        cleaned += '？';
      }
    }
    
    // Capitalize first letter for English questions
    if (cleaned.match(/^[a-z]/)) {
      cleaned = cleaned.charAt(0).toUpperCase() + cleaned.slice(1);
    }
    
    return cleaned;
  }

  /**
   * Checks if refinement is currently possible (not rate limited)
   */
  canRefineNow(): boolean {
    const now = Date.now();
    const timeSinceLastCall = now - this.lastApiCall;
    return !this.isProcessing && timeSinceLastCall >= (this.config.rateLimitInterval * 1000);
  }

  /**
   * Gets time until next refinement is allowed
   */
  getTimeUntilNextRefinement(): number {
    const now = Date.now();
    const timeSinceLastCall = now - this.lastApiCall;
    const waitTime = (this.config.rateLimitInterval * 1000) - timeSinceLastCall;
    return Math.max(0, waitTime);
  }

  /**
   * Gets refinement statistics
   */
  getStats(): {
    totalApiCalls: number;
    lastCallTime: number;
    isProcessing: boolean;
    canRefineNow: boolean;
    nextRefinementIn: number;
  } {
    return {
      totalApiCalls: this.apiCallCount,
      lastCallTime: this.lastApiCall,
      isProcessing: this.isProcessing,
      canRefineNow: this.canRefineNow(),
      nextRefinementIn: this.getTimeUntilNextRefinement()
    };
  }

  /**
   * Handles errors during refinement
   */
  private handleError(error: ListeningError): void {
    console.error('QuestionRefinementService error:', error);
    if (this.onErrorCallback) {
      this.onErrorCallback(error);
    }
  }

  /**
   * Event subscription methods
   */
  onRefinedQuestions(callback: (questions: DetectedQuestion[]) => void): void {
    this.onRefinedQuestionsCallback = callback;
  }

  onError(callback: (error: ListeningError) => void): void {
    this.onErrorCallback = callback;
  }

  /**
   * Resets the service state
   */
  reset(): void {
    this.lastApiCall = 0;
    this.apiCallCount = 0;
    this.isProcessing = false;
  }

  /**
   * Cleanup
   */
  destroy(): void {
    this.onRefinedQuestionsCallback = undefined;
    this.onErrorCallback = undefined;
  }
}