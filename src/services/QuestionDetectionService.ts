import { 
  TranscriptResult, 
  DetectedQuestion, 
  QuestionBuffer,
  AudioProcessingConfig,
  DEFAULT_AUDIO_CONFIG 
} from '../types/listening';

export class QuestionDetectionService {
  private config: AudioProcessingConfig;
  private questionBuffer: QuestionBuffer;
  private processedTranscripts: Set<string> = new Set();

  // Japanese question patterns
  private readonly japaneseQuestionPatterns = [
    /[？?]/, // Question marks
    /ですか[？?。]*$/, // desu ka
    /でしょうか[？?。]*$/, // deshou ka
    /ませんか[？?。]*$/, // masen ka
    /だろうか[？?。]*$/, // darou ka
    /かな[？?。]*$/, // ka na
    /かしら[？?。]*$/, // kashira
    /なぜ/, // naze (why)
    /どうして/, // doushite (why)
    /どうやって/, // douyatte (how)
    /どこ/, // doko (where)
    /いつ/, // itsu (when)
    /だれ/, // dare (who)
    /誰/, // dare (who) - kanji
    /何/, // nani/nan (what)
    /どの/, // dono (which)
    /どんな/, // donna (what kind of)
    /いくら/, // ikura (how much)
    /いくつ/, // ikutsu (how many)
    /どれ/, // dore (which one)
    /どちら/, // dochira (which direction/which one)
    /どっち/, // docchi (which one - casual)
  ];

  // English question patterns
  private readonly englishQuestionPatterns = [
    /\?/, // Question mark
    /^(what|who|when|where|why|how|which|whose|whom)\b/i, // Wh-questions
    /^(is|are|was|were|do|does|did|can|could|will|would|should|shall|may|might|must|have|has|had)\b/i, // Auxiliary verbs
    /^(am i|are you|is he|is she|is it|are we|are they)\b/i, // Common question starters
  ];

  // Patterns that might indicate questions but are less certain
  private readonly uncertainPatterns = [
    /思う[？?。]*$/, // omou (think)
    /考える[？?。]*$/, // kangaeru (think/consider)
    /わからない/, // wakaranai (don't know)
    /知らない/, // shiranai (don't know)
    /^maybe\b/i,
    /^perhaps\b/i,
    /^i wonder\b/i,
    /^do you think\b/i,
  ];

  constructor(config: AudioProcessingConfig = DEFAULT_AUDIO_CONFIG) {
    this.config = config;
    this.questionBuffer = {
      questions: [],
      lastBatchTime: Date.now(),
      pendingRefinement: []
    };
  }

  /**
   * Analyzes a transcript and detects if it contains question patterns
   */
  analyzeTranscript(transcript: TranscriptResult): DetectedQuestion | null {
    // Skip if already processed
    if (this.processedTranscripts.has(transcript.id)) {
      return null;
    }

    this.processedTranscripts.add(transcript.id);

    const text = transcript.text.trim();
    if (!text) {
      return null;
    }

    const questionResult = this.isLikelyQuestion(text);
    
    if (questionResult.isQuestion) {
      const question: DetectedQuestion = {
        id: `question_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
        rawText: text,
        timestamp: transcript.timestamp,
        confidence: questionResult.confidence,
        isRefined: false,
        isAnswered: false
      };

      // Add to buffer
      this.addToBuffer(question);
      return question;
    }

    return null;
  }

  /**
   * Determines if text is likely a question and returns confidence score
   */
  private isLikelyQuestion(text: string): { isQuestion: boolean; confidence: number } {
    let confidence = 0;
    let matchCount = 0;

    // Check Japanese patterns
    for (const pattern of this.japaneseQuestionPatterns) {
      if (pattern.test(text)) {
        matchCount++;
        // Higher confidence for explicit question markers
        if (pattern.source.includes('？') || pattern.source.includes('?')) {
          confidence += 0.9;
        } else if (pattern.source.includes('ですか') || pattern.source.includes('でしょうか')) {
          confidence += 0.8;
        } else if (pattern.source.includes('なぜ') || pattern.source.includes('どう')) {
          confidence += 0.7;
        } else {
          confidence += 0.6;
        }
      }
    }

    // Check English patterns
    for (const pattern of this.englishQuestionPatterns) {
      if (pattern.test(text)) {
        matchCount++;
        if (pattern.source.includes('\\?')) {
          confidence += 0.9;
        } else {
          confidence += 0.7;
        }
      }
    }

    // Check uncertain patterns (lower confidence)
    for (const pattern of this.uncertainPatterns) {
      if (pattern.test(text)) {
        matchCount++;
        confidence += 0.4;
      }
    }

    // Normalize confidence based on match count
    if (matchCount > 0) {
      confidence = Math.min(confidence / matchCount, 1.0);
      
      // Additional heuristics
      // Shorter sentences with question words are more likely to be questions
      if (text.length < 50 && confidence > 0.5) {
        confidence += 0.1;
      }
      
      // Sentences ending with rising intonation indicators
      if (text.endsWith('...') || text.includes('〜')) {
        confidence += 0.1;
      }

      // Minimum confidence threshold
      return {
        isQuestion: confidence >= 0.4,
        confidence: Math.min(confidence, 1.0)
      };
    }

    return { isQuestion: false, confidence: 0 };
  }

  /**
   * Adds a question to the buffer for batch processing
   */
  private addToBuffer(question: DetectedQuestion): void {
    // Check for duplicates (similar text within recent timeframe)
    const isDuplicate = this.questionBuffer.questions.some(existing => {
      const timeDiff = Math.abs(question.timestamp - existing.timestamp);
      const similarity = this.calculateTextSimilarity(question.rawText, existing.rawText);
      return timeDiff < 10000 && similarity > 0.8; // 10 seconds and 80% similarity
    });

    if (!isDuplicate) {
      this.questionBuffer.questions.push(question);
      this.questionBuffer.pendingRefinement.push(question);

      // Maintain buffer size limit
      if (this.questionBuffer.questions.length > this.config.maxQuestionsInPanel) {
        this.questionBuffer.questions.shift(); // Remove oldest
      }
    }
  }

  /**
   * Calculates text similarity between two strings (simple implementation)
   */
  private calculateTextSimilarity(text1: string, text2: string): number {
    const words1 = text1.toLowerCase().split(/\s+/);
    const words2 = text2.toLowerCase().split(/\s+/);
    
    const commonWords = words1.filter(word => words2.includes(word));
    const totalWords = Math.max(words1.length, words2.length);
    
    return totalWords > 0 ? commonWords.length / totalWords : 0;
  }

  /**
   * Gets questions that are ready for batch refinement
   */
  getQuestionsForRefinement(): DetectedQuestion[] {
    const now = Date.now();
    const timeSinceLastBatch = now - this.questionBuffer.lastBatchTime;
    
    // Check if we should process batch based on time or count
    const shouldProcess = 
      timeSinceLastBatch >= (this.config.batchProcessingInterval * 1000) ||
      this.questionBuffer.pendingRefinement.length >= this.config.maxQuestionsPerBatch;

    if (shouldProcess && this.questionBuffer.pendingRefinement.length > 0) {
      const questionsToRefine = [...this.questionBuffer.pendingRefinement];
      this.questionBuffer.pendingRefinement = [];
      this.questionBuffer.lastBatchTime = now;
      return questionsToRefine;
    }

    return [];
  }

  /**
   * Updates questions with refined text
   */
  updateRefinedQuestions(refinedQuestions: Array<{ id: string; refinedText: string }>): void {
    for (const refined of refinedQuestions) {
      const question = this.questionBuffer.questions.find(q => q.id === refined.id);
      if (question) {
        question.refinedText = refined.refinedText;
        question.isRefined = true;
      }
    }
  }

  /**
   * Marks a question as answered
   */
  markQuestionAnswered(questionId: string, answer: string): void {
    const question = this.questionBuffer.questions.find(q => q.id === questionId);
    if (question) {
      question.answer = answer;
      question.isAnswered = true;
    }
  }

  /**
   * Gets all questions in the buffer
   */
  getAllQuestions(): DetectedQuestion[] {
    return [...this.questionBuffer.questions].sort((a, b) => b.timestamp - a.timestamp);
  }

  /**
   * Gets a specific question by ID
   */
  getQuestion(questionId: string): DetectedQuestion | undefined {
    return this.questionBuffer.questions.find(q => q.id === questionId);
  }

  /**
   * Removes old questions to maintain performance
   */
  cleanupOldQuestions(maxAge: number = 3600000): void { // Default 1 hour
    const now = Date.now();
    this.questionBuffer.questions = this.questionBuffer.questions.filter(
      question => (now - question.timestamp) < maxAge
    );

    // Also cleanup processed transcripts set periodically
    if (this.processedTranscripts.size > 1000) {
      this.processedTranscripts.clear();
    }
  }

  /**
   * Clears all questions and resets buffer
   */
  clearBuffer(): void {
    this.questionBuffer = {
      questions: [],
      lastBatchTime: Date.now(),
      pendingRefinement: []
    };
    this.processedTranscripts.clear();
  }

  /**
   * Gets buffer statistics
   */
  getBufferStats(): {
    totalQuestions: number;
    pendingRefinement: number;
    refinedQuestions: number;
    answeredQuestions: number;
  } {
    return {
      totalQuestions: this.questionBuffer.questions.length,
      pendingRefinement: this.questionBuffer.pendingRefinement.length,
      refinedQuestions: this.questionBuffer.questions.filter(q => q.isRefined).length,
      answeredQuestions: this.questionBuffer.questions.filter(q => q.isAnswered).length
    };
  }
}