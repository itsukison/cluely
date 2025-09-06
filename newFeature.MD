🎯 Goal
Enable always-on listening that:

Continuously transcribes audio.

Detects potential questions in real time.

Displays them concisely in a side panel.

Only fetches full answers when the user clicks.

Keeps Gemini usage (and cost) under control.

🛠 Implementation Plan
1. Audio Pipeline Setup
Libs: node-record-lpcm16 (or electron mic APIs) → feed into:

Local VAD: Silero VAD (via ONNX runtime) or WebRTC VAD npm package.

Chunking logic:

Start new chunk when silence >800ms OR chunk >40 words.

Save chunk as buffer → send to ASR.

2. Speech-to-Text (ASR)
Option A: Local Whisper (tiny/small models) via whisper.cpp + bindings → good balance of cost & speed.

Option B: Gemini Speech API → lower infra but higher API cost.

Store transcripts in memory with timestamps.

3. Question Detection (Cheap Pass)
Add a small isLikelyQuestion(text) helper:

function isLikelyQuestion(text: string): boolean {
  return /(\?|か|ですか|でしょうか|ませんか|なぜ|どうやって|どこ|いつ)/.test(text);
}
If true → push into a question buffer.

4. Batch Refinement (Gemini Call)
Every N seconds (e.g. 30s) or after X collected questions (e.g. 3):

Send them in one Gemini call:

{
  "prompt": "以下の文章から質問を抽出し、簡潔で分かりやすい日本語の質問文に書き直してください。\n\n" +
            rawQuestions.join("\n")
}
Response: array of rephrased Qs.

Insert them into side panel state.

5. UI Integration (Electron + React/Vue)
Side panel (<QuestionList />) displays:

Live incoming (raw → ghosted).

Rephrased (Gemini → solid, clickable).

Click event → trigger fetchAnswer(q) pipeline:

RAG search on user QnA files.

Gemini final answer generation.

Display inline.

6. Cost Safeguards
Cap Gemini refinement calls:

Max 1 per 20s.

Batch only real “question candidates.”

Track API usage (log token count & requests).

7. Roadmap / Milestones
✅ Integrate VAD + chunker.

✅ Pipe chunks → Whisper transcription.

✅ Build question buffer with regex detection.

✅ Implement batch Gemini rephrase → side panel.

✅ Click → RAG answer flow.

🚀 Polish UI (highlight new Qs, debounce duplicates, context merge).