import { QuestionDetectionService } from '../QuestionDetectionService';
import { TranscriptResult } from '../../types/listening';

describe('QuestionDetectionService', () => {
  let service: QuestionDetectionService;

  beforeEach(() => {
    service = new QuestionDetectionService();
  });

  afterEach(() => {
    service.clearBuffer();
  });

  const createMockTranscript = (text: string, id?: string): TranscriptResult => ({
    id: id || `test_${Date.now()}_${Math.random()}`,
    text,
    timestamp: Date.now(),
    confidence: 1.0,
    isProcessed: false
  });

  describe('Japanese Question Detection', () => {
    test('should detect questions with question marks', () => {
      const transcript = createMockTranscript('これは何ですか？');
      const result = service.analyzeTranscript(transcript);
      
      expect(result).not.toBeNull();
      expect(result?.rawText).toBe('これは何ですか？');
      expect(result?.confidence).toBeGreaterThan(0.5);
    });

    test('should detect questions with ですか ending', () => {
      const transcript = createMockTranscript('今日は暑いですか');
      const result = service.analyzeTranscript(transcript);
      
      expect(result).not.toBeNull();
      expect(result?.confidence).toBeGreaterThan(0.5);
    });

    test('should detect questions with でしょうか ending', () => {
      const transcript = createMockTranscript('明日雨が降るでしょうか');
      const result = service.analyzeTranscript(transcript);
      
      expect(result).not.toBeNull();
      expect(result?.confidence).toBeGreaterThan(0.5);
    });

    test('should detect questions with interrogative words', () => {
      const testCases = [
        'なぜこうなるのか',
        'どうやって解決するのか',
        'どこに行けばいいのか',
        'いつ始まるのか',
        'だれが担当するのか',
        '何を準備すればいいのか'
      ];

      testCases.forEach(text => {
        const transcript = createMockTranscript(text);
        const result = service.analyzeTranscript(transcript);
        
        expect(result).not.toBeNull();
        expect(result?.confidence).toBeGreaterThan(0.4);
      });
    });

    test('should not detect non-questions', () => {
      const testCases = [
        '今日はいい天気です',
        'プロジェクトが完了しました',
        'ありがとうございます',
        'よろしくお願いします'
      ];

      testCases.forEach(text => {
        const transcript = createMockTranscript(text);
        const result = service.analyzeTranscript(transcript);
        
        expect(result).toBeNull();
      });
    });
  });

  describe('English Question Detection', () => {
    test('should detect questions with question marks', () => {
      const transcript = createMockTranscript('What is this?');
      const result = service.analyzeTranscript(transcript);
      
      expect(result).not.toBeNull();
      expect(result?.confidence).toBeGreaterThan(0.5);
    });

    test('should detect wh-questions', () => {
      const testCases = [
        'What time is it',
        'Who is responsible for this',
        'When will it be ready',
        'Where should I go',
        'Why did this happen',
        'How can I fix this'
      ];

      testCases.forEach(text => {
        const transcript = createMockTranscript(text);
        const result = service.analyzeTranscript(transcript);
        
        expect(result).not.toBeNull();
        expect(result?.confidence).toBeGreaterThan(0.5);
      });
    });

    test('should detect yes/no questions', () => {
      const testCases = [
        'Is this correct',
        'Are you ready',
        'Can you help me',
        'Will it work',
        'Should I proceed'
      ];

      testCases.forEach(text => {
        const transcript = createMockTranscript(text);
        const result = service.analyzeTranscript(transcript);
        
        expect(result).not.toBeNull();
        expect(result?.confidence).toBeGreaterThan(0.5);
      });
    });

    test('should not detect non-questions', () => {
      const testCases = [
        'This is a statement',
        'I am working on it',
        'Thank you very much',
        'Please wait a moment'
      ];

      testCases.forEach(text => {
        const transcript = createMockTranscript(text);
        const result = service.analyzeTranscript(transcript);
        
        expect(result).toBeNull();
      });
    });
  });

  describe('Buffer Management', () => {
    test('should add questions to buffer', () => {
      const transcript = createMockTranscript('これは何ですか？');
      service.analyzeTranscript(transcript);
      
      const questions = service.getAllQuestions();
      expect(questions).toHaveLength(1);
      expect(questions[0].rawText).toBe('これは何ですか？');
    });

    test('should prevent duplicate questions', () => {
      const transcript1 = createMockTranscript('これは何ですか？', 'test1');
      const transcript2 = createMockTranscript('これは何ですか？', 'test2');
      
      service.analyzeTranscript(transcript1);
      service.analyzeTranscript(transcript2);
      
      const questions = service.getAllQuestions();
      expect(questions).toHaveLength(1);
    });

    test('should maintain buffer size limit', () => {
      // Create more questions than the limit
      for (let i = 0; i < 25; i++) {
        const transcript = createMockTranscript(`質問${i}ですか？`, `test${i}`);
        service.analyzeTranscript(transcript);
      }
      
      const questions = service.getAllQuestions();
      expect(questions.length).toBeLessThanOrEqual(20); // Default max is 20
    });

    test('should track questions for refinement', () => {
      const transcript = createMockTranscript('これは何ですか？');
      service.analyzeTranscript(transcript);
      
      const questionsForRefinement = service.getQuestionsForRefinement();
      expect(questionsForRefinement).toHaveLength(0); // Should wait for batch conditions
    });

    test('should return questions for refinement when batch size reached', () => {
      // Add 3 questions to trigger batch processing
      for (let i = 0; i < 3; i++) {
        const transcript = createMockTranscript(`質問${i}ですか？`, `test${i}`);
        service.analyzeTranscript(transcript);
      }
      
      const questionsForRefinement = service.getQuestionsForRefinement();
      expect(questionsForRefinement).toHaveLength(3);
    });

    test('should update refined questions', () => {
      const transcript = createMockTranscript('これは何ですか？');
      const question = service.analyzeTranscript(transcript);
      
      expect(question).not.toBeNull();
      expect(question!.isRefined).toBe(false);
      
      service.updateRefinedQuestions([{
        id: question!.id,
        refinedText: 'これは何でしょうか？'
      }]);
      
      const updatedQuestion = service.getQuestion(question!.id);
      expect(updatedQuestion?.isRefined).toBe(true);
      expect(updatedQuestion?.refinedText).toBe('これは何でしょうか？');
    });

    test('should mark questions as answered', () => {
      const transcript = createMockTranscript('これは何ですか？');
      const question = service.analyzeTranscript(transcript);
      
      expect(question).not.toBeNull();
      expect(question!.isAnswered).toBe(false);
      
      service.markQuestionAnswered(question!.id, 'これはテストです。');
      
      const updatedQuestion = service.getQuestion(question!.id);
      expect(updatedQuestion?.isAnswered).toBe(true);
      expect(updatedQuestion?.answer).toBe('これはテストです。');
    });

    test('should clear buffer', () => {
      const transcript = createMockTranscript('これは何ですか？');
      service.analyzeTranscript(transcript);
      
      expect(service.getAllQuestions()).toHaveLength(1);
      
      service.clearBuffer();
      
      expect(service.getAllQuestions()).toHaveLength(0);
    });
  });

  describe('Statistics', () => {
    test('should provide buffer statistics', () => {
      // Add some questions
      const transcript1 = createMockTranscript('質問1ですか？', 'test1');
      const transcript2 = createMockTranscript('質問2ですか？', 'test2');
      
      service.analyzeTranscript(transcript1);
      service.analyzeTranscript(transcript2);
      
      // Refine one question
      const questions = service.getAllQuestions();
      service.updateRefinedQuestions([{
        id: questions[0].id,
        refinedText: '精製された質問1'
      }]);
      
      // Answer one question
      service.markQuestionAnswered(questions[0].id, '回答1');
      
      const stats = service.getBufferStats();
      expect(stats.totalQuestions).toBe(2);
      expect(stats.refinedQuestions).toBe(1);
      expect(stats.answeredQuestions).toBe(1);
    });
  });

  describe('Edge Cases', () => {
    test('should handle empty text', () => {
      const transcript = createMockTranscript('');
      const result = service.analyzeTranscript(transcript);
      
      expect(result).toBeNull();
    });

    test('should handle whitespace-only text', () => {
      const transcript = createMockTranscript('   \n\t  ');
      const result = service.analyzeTranscript(transcript);
      
      expect(result).toBeNull();
    });

    test('should handle mixed language questions', () => {
      const transcript = createMockTranscript('What is これですか？');
      const result = service.analyzeTranscript(transcript);
      
      expect(result).not.toBeNull();
      expect(result?.confidence).toBeGreaterThan(0.5);
    });

    test('should not process same transcript twice', () => {
      const transcript = createMockTranscript('これは何ですか？', 'duplicate-test');
      
      const result1 = service.analyzeTranscript(transcript);
      const result2 = service.analyzeTranscript(transcript);
      
      expect(result1).not.toBeNull();
      expect(result2).toBeNull();
      expect(service.getAllQuestions()).toHaveLength(1);
    });
  });
});