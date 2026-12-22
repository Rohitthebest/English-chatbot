<<<<<<< HEAD
# FluentFree — AI English Speaking & Learning Chatbot

A full-stack, 100% free AI English speaking partner built with **React + TypeScript + Tailwind CSS** and **Python FastAPI + SQLite**, powered exclusively by free and local AI models (**Ollama**, **Google Gemini Free Tier**, and **Hugging Face Free Inference**) and free speech engines (**Web Speech API**, **SpeechSynthesis**, optional **local Whisper**, and optional **Piper TTS**).

No paid OpenAI, Anthropic, or subscription APIs are required or supported.

---

## Features

- **AI English Tutor Chat**: Friendly tutor (*Alex*) that adapts to **Beginner**, **Intermediate**, and **Advanced** levels, keeps replies simple, and asks **one question at a time**.
- **Instant Grammar Correction**: Every reply analyzes your sentence, highlights mistakes with simple explanations, and shows a corrected version.
- **Natural Alternatives & Vocabulary**: Suggests native-sounding phrases and useful vocabulary words you can save to your personal Word Bank.
- **Real-Time Voice Conversation Mode**: Dedicated Voice Call dialog supporting hands-free turn-based speaking and listening.
- **Free Speech-to-Text (STT)**:
  - **Browser Web Speech API** (instant, works out of the box in Chrome / Edge).
  - **Optional Local Whisper** (`faster-whisper` on backend `/api/speech/transcribe`).
- **Free Text-to-Speech (TTS)**:
  - **Browser SpeechSynthesis API** with voice selector, speaking-speed slider (`0.6x`–`1.5x`), and auto-speak toggle.
  - **Optional Local Piper TTS** neural voice engine on backend (`/api/speech/synthesize`).
- **Pronunciation Practice Lab**: Curated drills by level + custom sentences with word-by-word accuracy scoring.
- **Daily English Speaking Challenges**: Practical real-life roleplays with streak tracking.
- **Conversation History & Progress Dashboard**: Persisted in SQLite (with optional PostgreSQL support via `DATABASE_URL`).
- **Automatic Free-Provider Fallback**: If one provider hits rate limits (HTTP 429) or Ollama isn't running, the backend automatically falls back to the next configured free provider in `PROVIDER_FALLBACK_ORDER`.

---

## Project Structure

```text
English-Speaking-chatboat/
├── .env.example              # Safe environment configuration template
├── start-windows.ps1         # One-command Windows launcher
├── backend/
│   ├── requirements.txt      # Core FastAPI + SQLAlchemy + httpx + pytest deps
│   ├── requirements-speech.txt # Optional faster-whisper / psycopg deps
│   ├── app/
│   │   ├── main.py           # FastAPI app & CORS
│   │   ├── config.py         # Environment settings
│   │   ├── database.py       # SQLite / PostgreSQL engine
│   │   ├── models.py         # ORM models
│   │   ├── schemas.py        # Pydantic contracts
│   │   ├── routers/          # chat, providers, speech, practice, progress
│   │   └── services/         # AI fallback manager, tutor prompts, speech, pronunciation, challenges
│   └── tests/                # Automated pytest suite
└── frontend/
    ├── src/
    │   ├── api/client.ts     # Typed REST API client
    │   ├── hooks/            # SpeechRecognition + SpeechSynthesis hooks
    │   └── components/       # Chat, VoiceModal, Pronunciation, Challenges, Vocabulary, Dashboard, Settings
    └── vite.config.ts        # Proxies /api to http://127.0.0.1:8000
```

---

## Windows Setup Instructions

### Prerequisites

- **Python 3.11+** (tested on Python 3.14)
- **Node.js 20+** and **npm**
- **Google Chrome** or **Microsoft Edge** (recommended for built-in Web Speech API & SpeechSynthesis)
- At least **one** free AI provider configured (see below)

### 1. Configure Environment Variables

Copy `.env.example` to `.env` in the project root:

```powershell
Copy-Item .env.example .env
```

Edit `.env` to configure one or more free providers. **API keys are stored only in `.env` on the backend and are never exposed to frontend code.**

#### Option A: Ollama (100% Local & Unlimited — Recommended)
1. Download and install Ollama for Windows from [ollama.com](https://ollama.com).
2. Pull a free model in PowerShell:
   ```powershell
   ollama pull qwen2.5:7b
   # Or smaller/faster alternatives:
   # ollama pull llama3.2:3b
   # ollama pull gemma2:2b
   ```
3. Ensure Ollama is running (`ollama serve` or the Windows tray app).

#### Option B: Google Gemini Free Tier
1. Create a free API key in [Google AI Studio](https://aistudio.google.com/apikey).
2. Set `GEMINI_API_KEY=your_key_here` in `.env`.

#### Option C: Hugging Face Free Inference
1. Create a free access token with Inference permission at [huggingface.co/settings/tokens](https://huggingface.co/settings/tokens).
2. Set `HF_API_TOKEN=your_token_here` in `.env`.

### 2. Install Backend Dependencies

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
```

*(Optional)* To enable offline backend Whisper speech-to-text or PostgreSQL:
```powershell
pip install -r requirements-speech.txt
```
Then set `ENABLE_LOCAL_WHISPER=true` in `.env`.

*(Optional)* To enable local **Piper TTS**:
1. Download the Windows Piper release and an English `.onnx` + `.onnx.json` voice model (e.g., `en_US-lessac-medium.onnx`).
2. Set `PIPER_EXECUTABLE` and `PIPER_MODEL_PATH` in `.env`.

### 3. Install Frontend Dependencies

```powershell
cd ..\frontend
npm install
```

### 4. Run the Application

**Quick Launch (Windows PowerShell from project root):**
```powershell
.\start-windows.ps1
```

**Or run manually in two terminals:**

Terminal 1 (Backend):
```powershell
cd backend
.\.venv\Scripts\python.exe -m uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

Terminal 2 (Frontend):
```powershell
cd frontend
npm run dev
```

Open **http://localhost:5173** in Chrome or Edge.

---

## Running Automated Tests & Build Checks

**Backend tests (`pytest`):**
```powershell
cd backend
.\.venv\Scripts\python.exe -m pytest -v
```

**Frontend TypeScript check & production build:**
```powershell
cd frontend
npm run build
```

---

## Security & Free-Tier Guarantees

- **Zero Paid APIs**: Only Ollama, Google Gemini Free Tier, and Hugging Face Free Inference are implemented.
- **No Frontend Secrets**: `GEMINI_API_KEY` and `HF_API_TOKEN` are never bundled into or returned to the React frontend. `/api/providers/status` only exposes boolean availability flags.
- **Automatic Fallback**: When `auto` mode or fallback is enabled, quota errors (HTTP 429), timeouts, or offline local servers automatically fall back along `PROVIDER_FALLBACK_ORDER`.
=======
# English-chatbot
An AI-powered English Speaking Chatbot is an interactive application designed to help users improve their English communication, speaking, listening, vocabulary, grammar, and pronunciation skills.
>>>>>>> 35cdbac6697e064395a192be1d521992c908cef6
