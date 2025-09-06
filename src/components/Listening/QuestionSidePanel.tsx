import React, { useState, useEffect, useRef } from 'react';
import { 
  MessageSquare, 
  Clock, 
  ChevronDown, 
  ChevronUp, 
  Loader2, 
  AlertCircle,
  CheckCircle,
  X
} from 'lucide-react';
import { DetectedQuestion } from '../../types/listening';

interface ResponseMode {
  type: "plain" | "qna";
  collectionId?: string;
  collectionName?: string;
}

interface QuestionSidePanelProps {
  questions: DetectedQuestion[];
  isVisible: boolean;
  onQuestionClick: (questionId: string) => Promise<void>;
  onClose: () => void;
  responseMode?: ResponseMode;
  isLoading?: boolean;
  className?: string;
}

interface QuestionItemProps {
  question: DetectedQuestion;
  onQuestionClick: (questionId: string) => Promise<void>;
  isExpanded: boolean;
  onToggleExpand: () => void;
}

const QuestionItem: React.FC<QuestionItemProps> = ({
  question,
  onQuestionClick,
  isExpanded,
  onToggleExpand
}) => {
  const [isGeneratingAnswer, setIsGeneratingAnswer] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleQuestionClick = async () => {
    if (question.isAnswered || isGeneratingAnswer) {
      onToggleExpand();
      return;
    }

    setIsGeneratingAnswer(true);
    setError(null);

    try {
      await onQuestionClick(question.id);
    } catch (err: any) {
      setError(err.message || 'Failed to generate answer');
    } finally {
      setIsGeneratingAnswer(false);
    }
  };

  const formatTimestamp = (timestamp: number): string => {
    const date = new Date(timestamp);
    return date.toLocaleTimeString('ja-JP', { 
      hour: '2-digit', 
      minute: '2-digit',
      second: '2-digit'
    });
  };

  const getQuestionText = (): string => {
    return question.refinedText || question.rawText;
  };

  const getQuestionState = (): 'ghosted' | 'refined' | 'answered' => {
    if (question.isAnswered) return 'answered';
    if (question.isRefined) return 'refined';
    return 'ghosted';
  };

  const state = getQuestionState();

  return (
    <div className={`mb-3 transition-all duration-200 ${
      state === 'ghosted' ? 'opacity-50' : 'opacity-100'
    }`}>
      {/* Question Header */}
      <div
        className={`morphism-dropdown p-3 cursor-pointer transition-all duration-200 ${
          state === 'answered' 
            ? 'border-emerald-500/30 bg-emerald-500/5' 
            : state === 'refined'
            ? 'hover:bg-white/10 border-white/20'
            : 'border-white/10'
        }`}
        onClick={handleQuestionClick}
      >
        <div className="flex items-start justify-between gap-2">
          <div className="flex-1 min-w-0">
            {/* Question Text */}
            <div className={`text-xs mb-1 ${
              state === 'ghosted' ? 'text-white/50' : 'text-white/90'
            }`}>
              {getQuestionText()}
            </div>
            
            {/* Metadata */}
            <div className="flex items-center gap-2 text-[10px] text-white/40">
              <Clock className="w-3 h-3" />
              <span>{formatTimestamp(question.timestamp)}</span>
              
              {question.confidence && (
                <>
                  <span>•</span>
                  <span>{Math.round(question.confidence * 100)}%</span>
                </>
              )}
              
              {state === 'ghosted' && (
                <>
                  <span>•</span>
                  <span className="text-yellow-400">処理中...</span>
                </>
              )}
            </div>
          </div>

          {/* Status Icon */}
          <div className="flex items-center gap-1">
            {isGeneratingAnswer && (
              <Loader2 className="w-4 h-4 text-blue-400 animate-spin" />
            )}
            
            {error && (
              <AlertCircle className="w-4 h-4 text-red-400" />
            )}
            
            {question.isAnswered && (
              <CheckCircle className="w-4 h-4 text-emerald-400" />
            )}
            
            {(question.isAnswered || isExpanded) && (
              isExpanded ? 
                <ChevronUp className="w-4 h-4 text-white/60" /> :
                <ChevronDown className="w-4 h-4 text-white/60" />
            )}
          </div>
        </div>
      </div>

      {/* Answer Section */}
      {isExpanded && (question.answer || error) && (
        <div className="mt-1 morphism-dropdown p-3 border-t border-white/10">
          {error ? (
            <div className="text-xs text-red-400 flex items-center gap-2">
              <AlertCircle className="w-3 h-3" />
              <span>{error}</span>
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  setError(null);
                  handleQuestionClick();
                }}
                className="ml-auto text-blue-400 hover:text-blue-300 underline"
              >
                再試行
              </button>
            </div>
          ) : question.answer && (
            <div className="text-xs text-white/80 leading-relaxed">
              {question.answer}
            </div>
          )}
        </div>
      )}
    </div>
  );
};

const QuestionSidePanel: React.FC<QuestionSidePanelProps> = ({
  questions,
  isVisible,
  onQuestionClick,
  onClose,
  responseMode,
  isLoading = false,
  className = ''
}) => {
  const [expandedQuestions, setExpandedQuestions] = useState<Set<string>>(new Set());
  const panelRef = useRef<HTMLDivElement>(null);

  // Auto-expand answered questions
  useEffect(() => {
    const answeredQuestions = questions
      .filter(q => q.isAnswered && !expandedQuestions.has(q.id))
      .map(q => q.id);
    
    if (answeredQuestions.length > 0) {
      setExpandedQuestions(prev => new Set([...prev, ...answeredQuestions]));
    }
  }, [questions]);

  const handleToggleExpand = (questionId: string) => {
    setExpandedQuestions(prev => {
      const newSet = new Set(prev);
      if (newSet.has(questionId)) {
        newSet.delete(questionId);
      } else {
        newSet.add(questionId);
      }
      return newSet;
    });
  };

  const getStats = () => {
    const total = questions.length;
    const refined = questions.filter(q => q.isRefined).length;
    const answered = questions.filter(q => q.isAnswered).length;
    const pending = questions.filter(q => !q.isRefined).length;
    
    return { total, refined, answered, pending };
  };

  const stats = getStats();

  if (!isVisible) {
    return null;
  }

  return (
    <div 
      ref={panelRef}
      className={`mt-4 w-full max-w-md liquid-glass chat-container p-4 relative ${className}`}
    >
      {/* Header */}
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-2">
          <MessageSquare className="w-4 h-4 text-emerald-400" />
          <span className="text-sm font-medium text-white/90">
            検出された質問
          </span>
          {stats.total > 0 && (
            <span className="text-xs text-white/60">
              ({stats.total})
            </span>
          )}
        </div>
        
        <button
          onClick={onClose}
          className="w-6 h-6 rounded-full morphism-button flex items-center justify-center"
          type="button"
          title="閉じる"
        >
          <X className="w-3 h-3 text-white" />
        </button>
      </div>

      {/* Stats Bar */}
      {stats.total > 0 && (
        <div className="mb-3 text-[10px] text-white/50 flex items-center gap-3">
          <span>精製済み: {stats.refined}</span>
          <span>回答済み: {stats.answered}</span>
          {stats.pending > 0 && (
            <span className="text-yellow-400">処理中: {stats.pending}</span>
          )}
        </div>
      )}

      {/* Response Mode Indicator */}
      {responseMode && (
        <div className="mb-3 text-[10px] text-white/40 flex items-center gap-2">
          <span>回答モード:</span>
          <span className="text-white/60">
            {responseMode.type === 'qna' 
              ? `QnA (${responseMode.collectionName || 'Unknown'})` 
              : 'プレーン'
            }
          </span>
        </div>
      )}

      {/* Questions List */}
      <div className="max-h-96 overflow-y-auto">
        {isLoading && questions.length === 0 ? (
          <div className="text-center py-8">
            <Loader2 className="w-6 h-6 text-white/60 animate-spin mx-auto mb-2" />
            <p className="text-xs text-white/60">音声を処理中...</p>
          </div>
        ) : questions.length === 0 ? (
          <div className="text-center py-8">
            <MessageSquare className="w-8 h-8 text-white/30 mx-auto mb-2" />
            <p className="text-xs text-white/60">
              質問が検出されていません
            </p>
            <p className="text-[10px] text-white/40 mt-1">
              音声で質問をしてみてください
            </p>
          </div>
        ) : (
          <div>
            {questions.map((question) => (
              <QuestionItem
                key={question.id}
                question={question}
                onQuestionClick={onQuestionClick}
                isExpanded={expandedQuestions.has(question.id)}
                onToggleExpand={() => handleToggleExpand(question.id)}
              />
            ))}
          </div>
        )}
      </div>

      {/* Footer */}
      {questions.length > 0 && (
        <div className="mt-3 pt-3 border-t border-white/10">
          <div className="text-[10px] text-white/40 text-center">
            質問をクリックして回答を取得
          </div>
        </div>
      )}
    </div>
  );
};

export default QuestionSidePanel;