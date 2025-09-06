# Requirements Document

## Introduction

The always-on listening feature enables continuous audio transcription and real-time question detection in CueMe2. This feature will add a new "Listen" button that activates a background audio processing pipeline to detect potential questions, display them in a side panel, and only fetch full answers when users click on them. The system is designed to minimize Gemini API usage and costs while providing seamless voice interaction capabilities.

## Requirements

### Requirement 1

**User Story:** As a user, I want to activate always-on listening mode so that I can have my audio continuously transcribed and questions automatically detected without manual intervention.

#### Acceptance Criteria

1. WHEN the user clicks the "Listen" button THEN the system SHALL start continuous audio capture and transcription
2. WHEN always-on listening is active THEN the system SHALL display a visual indicator showing the listening state
3. WHEN the user clicks the "Listen" button again THEN the system SHALL stop the listening mode and return to normal state
4. WHEN listening mode is active THEN the system SHALL continuously process audio in real-time without blocking the UI

### Requirement 2

**User Story:** As a user, I want my speech to be transcribed locally or efficiently so that I can see what the system is hearing without excessive API costs.

#### Acceptance Criteria

1. WHEN audio is captured THEN the system SHALL use local speech-to-text processing or efficient cloud-based ASR
2. WHEN speech is detected THEN the system SHALL chunk audio based on silence detection (>800ms) OR word count (>40 words)
3. WHEN a chunk is processed THEN the system SHALL store the transcript with timestamps in memory
4. WHEN transcription fails THEN the system SHALL handle errors gracefully and continue processing subsequent audio

### Requirement 3

**User Story:** As a user, I want potential questions to be detected automatically so that I don't have to manually identify what might be worth asking.

#### Acceptance Criteria

1. WHEN a transcript is generated THEN the system SHALL analyze it for question patterns using regex detection
2. WHEN question patterns are detected THEN the system SHALL identify Japanese question markers (か, ですか, でしょうか, ませんか, なぜ, どうやって, どこ, いつ) and English question markers (?)
3. WHEN a potential question is identified THEN the system SHALL add it to a question buffer for batch processing
4. WHEN no question patterns are found THEN the system SHALL discard the transcript and continue monitoring

### Requirement 4

**User Story:** As a user, I want detected questions to be refined and displayed clearly so that I can easily understand what questions were captured.

#### Acceptance Criteria

1. WHEN the question buffer contains items THEN the system SHALL batch process them every 30 seconds OR after collecting 3 questions
2. WHEN batch processing occurs THEN the system SHALL send raw questions to Gemini for refinement and rephrasing
3. WHEN Gemini returns refined questions THEN the system SHALL display them in a side panel as clickable items
4. WHEN refinement fails THEN the system SHALL display the raw detected questions as fallback

### Requirement 5

**User Story:** As a user, I want to see detected questions in a side panel so that I can review and select which ones to get full answers for.

#### Acceptance Criteria

1. WHEN refined questions are available THEN the system SHALL display them in a dedicated side panel
2. WHEN new questions are detected THEN the system SHALL show them in a "ghosted" state until refined
3. WHEN questions are refined THEN the system SHALL update them to solid, clickable state
4. WHEN the side panel has multiple questions THEN the system SHALL display them in chronological order with timestamps

### Requirement 6

**User Story:** As a user, I want to click on detected questions to get full answers so that I can get detailed responses only when needed.

#### Acceptance Criteria

1. WHEN the user clicks on a refined question THEN the system SHALL trigger the existing RAG search and answer generation pipeline
2. WHEN an answer is generated THEN the system SHALL display it inline with the question in the side panel
3. WHEN answer generation fails THEN the system SHALL show an error message and allow retry
4. WHEN using RAG mode THEN the system SHALL use the selected QnA collection for context

### Requirement 7

**User Story:** As a system administrator, I want API usage to be controlled and monitored so that costs remain manageable.

#### Acceptance Criteria

1. WHEN batch refinement occurs THEN the system SHALL limit Gemini calls to maximum 1 per 20 seconds
2. WHEN API usage tracking is available THEN the system SHALL log token count and request frequency
3. WHEN usage limits are exceeded THEN the system SHALL show appropriate error messages and stop processing
4. WHEN the system processes questions THEN the system SHALL only send actual question candidates to avoid unnecessary API calls

### Requirement 8

**User Story:** As a user, I want the listening feature to integrate seamlessly with the existing UI so that it doesn't disrupt my current workflow.

#### Acceptance Criteria

1. WHEN the Listen button is added THEN it SHALL be placed in the QueueCommands component alongside existing buttons
2. WHEN the side panel is displayed THEN it SHALL not interfere with existing screenshot queue or chat functionality
3. WHEN listening mode is active THEN existing features SHALL continue to work normally
4. WHEN the user switches between response modes THEN the listening feature SHALL respect the selected mode (plain/QnA)

### Requirement 9

**User Story:** As a user, I want the system to handle audio permissions and errors gracefully so that I have a smooth experience.

#### Acceptance Criteria

1. WHEN the Listen button is first clicked THEN the system SHALL request microphone permissions if not already granted
2. WHEN microphone access is denied THEN the system SHALL show an appropriate error message and disable the feature
3. WHEN audio processing encounters errors THEN the system SHALL log them and continue operation without crashing
4. WHEN the system cannot access audio devices THEN it SHALL provide clear feedback to the user

### Requirement 10

**User Story:** As a user, I want to be able to manage the listening session so that I have control over when and how the feature operates.

#### Acceptance Criteria

1. WHEN listening mode is active THEN the user SHALL be able to pause/resume the session
2. WHEN the user closes the application THEN the listening session SHALL be properly terminated
3. WHEN the user switches views THEN the listening state SHALL be preserved
4. WHEN the side panel becomes full THEN older questions SHALL be automatically removed to maintain performance