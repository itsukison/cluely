# Implementation Plan

- [x] 1. Set up audio processing infrastructure and interfaces
  - Create TypeScript interfaces for audio processing, question detection, and listening state management
  - Define data structures for question buffers, transcription results, and listening session state
  - Set up error handling types and audio permission management interfaces
  - _Requirements: 1.1, 1.4, 9.1, 9.3_

- [x] 2. Implement core audio capture and transcription service
  - Create AudioCaptureService class to handle microphone access and continuous audio recording
  - Implement chunking logic based on silence detection (>800ms) or word count (>40 words)
  - Add local speech-to-text processing using Web Speech API or similar browser-native solution
  - Create transcript storage with timestamps in memory
  - _Requirements: 2.1, 2.2, 2.3, 2.4_

- [x] 3. Build question detection and pattern matching system
  - Implement isLikelyQuestion function with regex patterns for Japanese and English question markers
  - Create QuestionDetectionService to analyze transcripts and identify potential questions
  - Add question buffer management with automatic cleanup and deduplication
  - Write unit tests for question pattern matching accuracy
  - _Requirements: 3.1, 3.2, 3.3, 3.4_

- [x] 4. Create batch processing and Gemini integration for question refinement
  - Implement batch processing logic to collect questions every 30 seconds or after 3 questions
  - Add Gemini API integration for question refinement and rephrasing
  - Create rate limiting mechanism (max 1 call per 20 seconds) and usage tracking
  - Handle API failures gracefully with fallback to raw questions
  - _Requirements: 4.1, 4.2, 4.3, 4.4, 7.1, 7.2, 7.4_

- [x] 5. Build listening state management and session control
  - Create ListeningStateManager to handle start/stop/pause functionality
  - Implement session persistence across view changes and proper cleanup on app close
  - Add visual state indicators and listening mode status tracking
  - Create event system for listening state changes and UI updates
  - _Requirements: 1.1, 1.2, 1.3, 10.1, 10.2, 10.3_

- [x] 6. Implement side panel UI component for question display
  - Create QuestionSidePanel React component with chronological question display
  - Add visual states for ghosted (unrefined) and solid (refined) questions
  - Implement click handlers for question selection and answer generation
  - Add automatic cleanup for older questions to maintain performance
  - _Requirements: 5.1, 5.2, 5.3, 5.4, 10.4_

- [x] 7. Integrate Listen button into QueueCommands component
  - Add Listen button to QueueCommands component alongside existing buttons
  - Implement button state management (active/inactive) with visual indicators
  - Connect button click handlers to ListeningStateManager
  - Ensure proper integration with existing response mode selection (plain/QnA)
  - _Requirements: 8.1, 8.4, 1.1, 1.2, 1.3_

- [x] 8. Connect question answering to existing RAG and chat pipeline
  - Integrate clicked questions with existing answer generation system
  - Ensure compatibility with current response modes (plain Gemini vs QnA collections)
  - Add inline answer display within the side panel
  - Handle usage limit errors and display appropriate notifications
  - _Requirements: 6.1, 6.2, 6.3, 6.4, 7.3_

- [x] 9. Add audio permission handling and error management
  - Implement microphone permission request flow on first Listen button click
  - Create user-friendly error messages for permission denied scenarios
  - Add graceful error handling for audio device access failures
  - Implement audio processing error recovery without application crashes
  - _Requirements: 9.1, 9.2, 9.3, 9.4_

- [x] 10. Integrate listening feature with main application layout
  - Ensure side panel doesn't interfere with existing screenshot queue functionality
  - Maintain compatibility with existing chat interface and morphism styling
  - Add proper responsive behavior for different window sizes
  - Test integration with existing keyboard shortcuts and global events
  - _Requirements: 8.2, 8.3, 1.4_

- [x] 11. Add comprehensive error handling and user feedback
  - Implement toast notifications for listening state changes and errors
  - Add loading states and progress indicators for audio processing
  - Create fallback mechanisms for failed transcription or question detection
  - Add user guidance for optimal microphone usage and positioning
  - _Requirements: 2.4, 4.4, 6.3, 9.2, 9.3, 9.4_

- [x] 12. Write tests and validate audio processing pipeline
  - Create unit tests for question detection regex patterns and accuracy
  - Test audio chunking logic with various speech patterns and silence durations
  - Validate batch processing timing and rate limiting functionality
  - Test integration with existing authentication and usage tracking systems
  - _Requirements: 3.1, 3.2, 2.2, 4.1, 7.1, 7.2_