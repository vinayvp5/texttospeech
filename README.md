# NeuroVox: Production-Ready AI Voice Assistant

NeuroVox is a state-of-the-art, glassmorphism dark-themed AI Voice Assistant powered by FastAPI, React, MongoDB (Cluster0 or local), and Ollama.

## Features

- **Voice Interface**: Click-to-talk or spacebar-triggered microphone speech recording (WAV) directly in the browser, processed via Google Web Speech API (transcribed back via SpeechRecognition).
- **Offline & Fallback TTS**: Responses are spoken aloud via `pyttsx3` with offline support and queue management to prevent overlap.
- **Local LLM**: Integrated with Ollama (defaults to `llama3.2` running on port `11434`).
- **Persistent Chat History**: Saves conversations in MongoDB (supports remote connection strings, e.g., Cluster0) with auto-indexing and an automatic in-memory fallback.
- **Interactive UI**: Futuristic dark glassmorphism dashboard with an animated pulsing orb reacting to voice assistant states (Listening, Thinking, Speaking).

---

## Architecture & File Structure

```
NeuroVox/
├── backend/
│   ├── main.py         (FastAPI app, CORS, all routes, WebSocket connection)
│   ├── llm.py          (Ollama local API integration & streaming client)
│   ├── stt.py          (Microphone speech-to-text & WAV file transcription)
│   ├── tts.py          (Thread-safe pyttsx3 speech queue system)
│   ├── database.py     (MongoDB operations with automatic in-memory fallback)
│   └── requirements.txt
├── frontend/
│   ├── src/
│   │   ├── App.jsx
│   │   ├── components/
│   │   │   ├── VoiceButton.jsx   (animated mic button with color state pulsing)
│   │   │   ├── ChatHistory.jsx   (conversational bubble feeds, fade-in, copy on click)
│   │   │   ├── StatusBar.jsx     (database, LLM status and active states)
│   │   │   └── ModelSelector.jsx (dropdown to switch LLM models)
│   │   └── index.css
│   ├── package.json
│   ├── postcss.config.js
│   ├── tailwind.config.js
│   └── vite.config.js
├── .env.example
├── start.sh
└── README.md
```

---

## Prerequisites

1. **Python 3.8+** must be installed on your machine.
2. **Node.js 18+** & **npm** must be installed.
3. **Ollama**:
   - Install Ollama from [ollama.com](https://ollama.com).
   - Ensure the service is running locally on port `11434`.
   - Download the default model (`llama3.2`) by running:
     ```bash
     ollama run llama3.2
     ```
4. **MongoDB**:
   - Ensure you have a running MongoDB instance (either local at `mongodb://localhost:27017` or a MongoDB Atlas Cluster0 URI).
   - Note: If MongoDB is offline, NeuroVox will automatically fall back to secure in-memory storage so the app remains fully functional.

---

## Installation & Setup

### 1. Environment Configurations
Rename `.env.example` to `.env` in the root folder and update variables:
```bash
cp .env.example .env
```
Ensure you set your Cluster0 connection URI in `MONGODB_URI` if connecting to MongoDB Atlas:
```env
MONGODB_URI=mongodb+srv://<username>:<password>@cluster0.xxxx.mongodb.net/?retryWrites=true&w=majority
```

### 2. Install & Run (Automated)
You can run the helper startup script to install dependencies and run both servers:
```bash
chmod +x start.sh
./start.sh
```

### 3. Install & Run (Manual)

#### Running the Backend
```bash
cd backend
python -m venv venv
source venv/bin/activate  # On Windows: venv\Scripts\activate
pip install -r requirements.txt
python -m uvicorn main:app --reload --port 8000
```

#### Running the Frontend
```bash
cd frontend
npm install
npm run dev
```

---

## Usage Guide

- **Access the Web App**: Open [http://localhost:5173](http://localhost:5173) in your browser.
- **Select LLM Model**: Use the top bar dropdown to switch between models (`llama3.2`, `mistral`, `phi3`).
- **Interactive Speech**:
  - Click the **Mic Button** or hold/tap the **Spacebar** key.
  - Speak into your microphone.
  - Click again or let go to stop recording.
  - The voice assistant will transcribe your message, query Ollama, reply in the chat screen, and speak the answer aloud.
- **Database Status**: The top bar indicators show green for connected and red for disconnected.
