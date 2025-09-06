import { useState, useEffect, useRef, useCallback } from 'react';
import { 
  ListeningState, 
  DetectedQuestion, 
  ListeningEvent,
  ListeningError 
} from '../types/listening';
import { ListeningStateManager } from '../services/ListeningStateManager';

interface ResponseMode {
  type: "plain" | "qna";
  collectionId?: string;
  collectionName?: string;
}

interface UseListeningOptions {
  responseMode?: ResponseMode;
  onError?: (error: string) => void;
  onUsageLimitExceeded?: () => void;
}

export const useListening = (options: UseListeningOptions = {}) => {
  const [listeningState, setListeningState] = useState<ListeningState>({
    isActive: false,
    isProcessing: false,
    hasPermission: false,
    sessionId: '',
    error: undefined
  });
  
  const [questions, setQuestions] = useState<DetectedQuestion[]>([]);
  const [isVisible, setIsVisible] = useState(false);
  
  const stateManagerRef = useRef<ListeningStateManager | null>(null);
  const unsubscribeRef = useRef<(() => void) | null>(null);

  // Initialize state manager
  useEffect(() => {
    if (!stateManagerRef.current) {
      stateManagerRef.current = new ListeningStateManager();
      
      // Subscribe to events
      unsubscribeRef.current = stateManagerRef.current.onEvent(handleListeningEvent);
    }

    return () => {
      if (unsubscribeRef.current) {
        unsubscribeRef.current();
      }
      if (stateManagerRef.current) {
        stateManagerRef.current.destroy();
        stateManagerRef.current = null;
      }
    };
  }, []);

  // Handle listening events
  const handleListeningEvent = useCallback((event: ListeningEvent) => {
    switch (event.type) {
      case 'LISTENING_STARTED':
        setListeningState(prev => ({ ...prev, isActive: true, isProcessing: false }));
        setIsVisible(true);
        break;
        
      case 'LISTENING_STOPPED':
        setListeningState(prev => ({ ...prev, isActive: false, isProcessing: false }));
        break;
        
      case 'QUESTION_DETECTED':
        setQuestions(prev => {
          // Add new question and sort by timestamp (newest first)
          const updated = [event.question, ...prev];
          return updated.sort((a, b) => b.timestamp - a.timestamp);
        });
        break;
        
      case 'QUESTIONS_REFINED':
        setQuestions(prev => {
          const updated = [...prev];
          event.questions.forEach(refinedQ => {
            const index = updated.findIndex(q => q.id === refinedQ.id);
            if (index !== -1) {
              updated[index] = { ...updated[index], ...refinedQ };
            }
          });
          return updated;
        });
        break;
        
      case 'ANSWER_GENERATED':
        setQuestions(prev => {
          const updated = [...prev];
          const index = updated.findIndex(q => q.id === event.questionId);
          if (index !== -1) {
            updated[index] = { 
              ...updated[index], 
              answer: event.answer, 
              isAnswered: true 
            };
          }
          return updated;
        });
        break;
        
      case 'ERROR_OCCURRED':
        handleListeningError(event.error);
        break;
    }
  }, [options.onError, options.onUsageLimitExceeded]);

  // Handle listening errors
  const handleListeningError = useCallback((error: ListeningError) => {
    setListeningState(prev => ({ ...prev, error: error.message }));
    
    if (options.onError) {
      options.onError(error.message);
    }
    
    console.error('Listening error:', error);
  }, [options.onError]);

  // Toggle listening state
  const toggleListening = useCallback(async () => {
    if (!stateManagerRef.current) return false;

    setListeningState(prev => ({ ...prev, isProcessing: true }));
    
    try {
      const success = await stateManagerRef.current.toggleListening();
      
      if (!success && !listeningState.isActive) {
        // Failed to start
        setListeningState(prev => ({ 
          ...prev, 
          isProcessing: false,
          error: 'Failed to start listening. Please check microphone permissions.'
        }));
      }
      
      return success;
    } catch (error: any) {
      setListeningState(prev => ({ 
        ...prev, 
        isProcessing: false,
        error: error.message 
      }));
      return false;
    }
  }, [listeningState.isActive]);

  // Generate answer for a question
  const generateAnswer = useCallback(async (questionId: string): Promise<void> => {
    if (!stateManagerRef.current) {
      throw new Error('Listening service not initialized');
    }

    try {
      await stateManagerRef.current.generateAnswer(questionId, options.responseMode);
    } catch (error: any) {
      // Check for usage limit errors
      if (error.message && (
        error.message.includes('Usage limit exceeded') ||
        error.message.includes('Monthly limit') ||
        error.message.includes('Insufficient usage remaining')
      )) {
        if (options.onUsageLimitExceeded) {
          options.onUsageLimitExceeded();
        }
        throw new Error('Usage limit exceeded');
      }
      throw error;
    }
  }, [options.responseMode, options.onUsageLimitExceeded]);

  // Clear all questions
  const clearQuestions = useCallback(() => {
    if (stateManagerRef.current) {
      stateManagerRef.current.clearQuestions();
    }
    setQuestions([]);
  }, []);

  // Close side panel
  const closeSidePanel = useCallback(() => {
    setIsVisible(false);
  }, []);

  // Show side panel
  const showSidePanel = useCallback(() => {
    setIsVisible(true);
  }, []);

  // Get listening statistics
  const getStats = useCallback(() => {
    if (!stateManagerRef.current) {
      return null;
    }
    return stateManagerRef.current.getStats();
  }, []);

  // Update state when state manager state changes
  useEffect(() => {
    if (stateManagerRef.current) {
      const currentState = stateManagerRef.current.getState();
      setListeningState(currentState);
    }
  }, []);

  // Update questions when state manager questions change
  useEffect(() => {
    if (stateManagerRef.current) {
      const currentQuestions = stateManagerRef.current.getAllQuestions();
      setQuestions(currentQuestions);
    }
  }, []);

  return {
    // State
    listeningState,
    questions,
    isVisible,
    
    // Actions
    toggleListening,
    generateAnswer,
    clearQuestions,
    closeSidePanel,
    showSidePanel,
    
    // Utilities
    getStats,
    
    // Computed values
    isListening: listeningState.isActive,
    hasQuestions: questions.length > 0,
    hasPermission: listeningState.hasPermission,
    error: listeningState.error
  };
};