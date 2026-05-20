import React, { useState, useEffect, useRef } from 'react';
import { Bot, RefreshCw, Trash2, Mic, AlertTriangle, Radio } from 'lucide-react';
import ModelSelector from './components/ModelSelector';
import ChatHistory from './components/ChatHistory';
import StatusBar from './components/StatusBar';
import VoiceButton from './components/VoiceButton';

const BACKEND_URL = import.meta.env.VITE_API_URL || 'http://localhost:8000';
const WS_URL = BACKEND_URL.replace(/^http/, 'ws');

export default function App() {
  const [session_id, setSessionId] = useState('');
  const [activeModel, setActiveModel] = useState('qwen2.5:0.5b');
  const [currentState, setCurrentState] = useState('idle'); // idle, listening, thinking, speaking
  const [history, setHistory] = useState([]);
  const [isTyping, setIsTyping] = useState(false);

  // Health and fallback status
  const [mongodbConnected, setMongodbConnected] = useState(true);
  const [ollamaConnected, setOllamaConnected] = useState(true);
  const [fallbackActive, setFallbackActive] = useState(false);

  // Toast notifications state
  const [toast, setToast] = useState(null);

  // Wake word states and refs
  const [wakeWordEnabled, setWakeWordEnabled] = useState(() => localStorage.getItem('neurovox_wake_word_enabled') === 'true');
  const wakeRecognitionRef = useRef(null);
  const wakeWordTriggeredRef = useRef(false);

  // Audio recording references
  const audioContextRef = useRef(null);
  const scriptProcessorRef = useRef(null);
  const mediaStreamSourceRef = useRef(null);
  const audioBuffersRef = useRef([]);
  const streamRef = useRef(null);

  // WebSocket reference
  const wsRef = useRef(null);

  // 1. Initialize session and fetch history
  useEffect(() => {
    let savedSession = localStorage.getItem('neurovox_session_id');
    if (!savedSession) {
      savedSession = 'session_' + Math.random().toString(36).substring(2, 15);
      localStorage.setItem('neurovox_session_id', savedSession);
    }
    setSessionId(savedSession);
    fetchHistory(savedSession);
    checkHealth();

    // Set up health check polling (every 10s)
    const healthInterval = setInterval(checkHealth, 10000);
    return () => clearInterval(healthInterval);
  }, []);

  // 2. Spacebar keyboard shortcut to toggle voice recording
  useEffect(() => {
    const handleKeyDown = (e) => {
      // Ignore spacebar if user is typing in form inputs (though this app has no standard inputs, it's a good practice)
      if (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT' || e.target.tagName === 'TEXTAREA') {
        return;
      }
      if (e.code === 'Space') {
        e.preventDefault(); // Prevent page scrolling
        toggleVoiceInteraction();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [currentState, session_id, activeModel]);

  // Sci-Fi wake-up chime using Web Audio API
  const playWakeChime = () => {
    try {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      const ctx = new AudioContext();
      const now = ctx.currentTime;
      
      // Beep 1
      const osc1 = ctx.createOscillator();
      const gain1 = ctx.createGain();
      osc1.type = 'sine';
      osc1.frequency.setValueAtTime(587.33, now); // D5
      gain1.gain.setValueAtTime(0, now);
      gain1.gain.linearRampToValueAtTime(0.06, now + 0.02);
      gain1.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
      osc1.connect(gain1);
      gain1.connect(ctx.destination);
      osc1.start(now);
      osc1.stop(now + 0.12);
      
      // Beep 2
      const osc2 = ctx.createOscillator();
      const gain2 = ctx.createGain();
      osc2.type = 'sine';
      osc2.frequency.setValueAtTime(783.99, now + 0.08); // G5
      gain2.gain.setValueAtTime(0, now + 0.08);
      gain2.gain.linearRampToValueAtTime(0.06, now + 0.1);
      gain2.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
      osc2.connect(gain2);
      gain2.connect(ctx.destination);
      osc2.start(now + 0.08);
      osc2.stop(now + 0.22);
    } catch (e) {
      console.warn("Chime failed to play:", e);
    }
  };

  // Wake Word Detection lifecycle
  useEffect(() => {
    localStorage.setItem('neurovox_wake_word_enabled', wakeWordEnabled);

    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) {
      if (wakeWordEnabled) {
        showToast("Wake word detection is not supported in this browser. Use Chrome, Edge, or Safari.", "error");
        setWakeWordEnabled(false);
      }
      return;
    }

    if (wakeWordEnabled && currentState === 'idle') {
      console.log("Starting background wake word recognition...");
      const recognition = new SpeechRecognition();
      recognition.continuous = true;
      recognition.interimResults = true;
      recognition.lang = 'en-US';

      recognition.onresult = (event) => {
        for (let i = event.resultIndex; i < event.results.length; ++i) {
          const transcript = event.results[i][0].transcript.toLowerCase();
          console.log("Wake word transcript:", transcript);
          
          if (transcript.includes("hey vinay") || transcript.includes("hay vinay") || transcript.includes("ay vinay") || transcript.includes("hey vinai")) {
            console.log("Wake word matched!");
            
            // Set trigger flag so onend handler knows to boot up startVoiceRecording()
            wakeWordTriggeredRef.current = true;
            
            // Abort immediately to prevent resource sharing conflict or double-trigger
            recognition.abort();
            wakeRecognitionRef.current = null;
            
            playWakeChime();
            showToast("Wake word detected! Listening...", "success");
            break;
          }
        }
      };

      recognition.onerror = (e) => {
        // 'no-speech' and 'aborted' are benign and part of normal continuous listening behavior
        if (e.error === 'no-speech' || e.error === 'aborted') {
          console.log(`Wake recognition state: ${e.error}`);
          return;
        }

        console.error("Wake recognition error:", e.error, e);
        if (e.error === 'not-allowed') {
          showToast("Microphone permission denied for wake word.", "error");
          setWakeWordEnabled(false);
        }
      };

      recognition.onend = () => {
        console.log("Wake recognition ended.");
        
        // If it ended because the wake word was matched:
        if (wakeWordTriggeredRef.current) {
          wakeWordTriggeredRef.current = false;
          // Add a short 200ms delay to let browser cleanly release hardware
          setTimeout(() => {
            startVoiceRecording();
          }, 200);
          return;
        }

        // Restart only if we are still enabled and idle.
        // We use a 300ms timeout to avoid starting while the engine is still cleaning up.
        if (wakeWordEnabled && currentState === 'idle' && wakeRecognitionRef.current === recognition) {
          setTimeout(() => {
            if (wakeWordEnabled && currentState === 'idle' && wakeRecognitionRef.current === recognition) {
              try {
                recognition.start();
              } catch (err) {
                console.warn("Failed to restart wake recognition:", err);
              }
            }
          }, 300);
        }
      };

      wakeRecognitionRef.current = recognition;
      try {
        recognition.start();
      } catch (err) {
        console.error("Failed to start wake recognition:", err);
      }
    } else {
      if (wakeRecognitionRef.current) {
        console.log("Stopping background wake word recognition...");
        const rec = wakeRecognitionRef.current;
        wakeRecognitionRef.current = null;
        try {
          rec.abort();
        } catch (e) {
          // ignore
        }
      }
    }

    return () => {
      if (wakeRecognitionRef.current) {
        const rec = wakeRecognitionRef.current;
        wakeRecognitionRef.current = null;
        try {
          rec.abort();
        } catch (e) {
          // ignore
        }
      }
    };
  }, [wakeWordEnabled, currentState]);

  // Play response aloud using browser SpeechSynthesis
  const speakText = (text) => {
    if (!window.speechSynthesis) {
      console.warn("Speech synthesis not supported in this browser.");
      return;
    }

    // Cancel any ongoing speech
    window.speechSynthesis.cancel();

    // Clean up text (remove markdown asterisks, hashes, backticks)
    const cleanText = text.replace(/[*_`#]/g, '').trim();
    if (!cleanText) return;

    const utterance = new SpeechSynthesisUtterance(cleanText);
    utterance.rate = 1.0;
    utterance.pitch = 1.0;

    // Pick a high-quality English voice if available
    const voices = window.speechSynthesis.getVoices();
    const selectedVoice = voices.find(voice => 
      voice.lang.startsWith('en') && 
      (voice.name.includes('Google') || voice.name.includes('Natural') || voice.name.includes('Aria') || voice.name.includes('Zira') || voice.name.includes('David'))
    ) || voices.find(voice => voice.lang.startsWith('en')) || voices[0];

    if (selectedVoice) {
      utterance.voice = selectedVoice;
    }

    utterance.onstart = () => {
      setCurrentState('speaking');
    };

    utterance.onend = () => {
      setCurrentState('idle');
    };

    utterance.onerror = (e) => {
      console.error("SpeechSynthesis error:", e);
      setCurrentState('idle');
    };

    window.speechSynthesis.speak(utterance);
  };

  // Connect or disconnect WebSockets as needed
  const connectWebSocket = () => {
    return new Promise((resolve, reject) => {
      if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
        resolve(wsRef.current);
        return;
      }

      const ws = new WebSocket(`${WS_URL}/ws/voice`);
      wsRef.current = ws;

      ws.onopen = () => {
        console.log('WebSocket connected');
        resolve(ws);
      };

      ws.onmessage = (event) => {
        const data = JSON.parse(event.data);
        console.log('WS Message:', data);

        if (data.type === 'transcription') {
          // We got transcription from backend, now let's query LLM via WebSocket
          const userMsg = {
            session_id: session_id,
            message: data.text,
            model: activeModel
          };
          // Optimistically append user message to local feed
          setHistory(prev => [...prev, {
            role: 'user',
            content: data.text,
            timestamp: new Date().toISOString(),
            model_used: activeModel
          }]);
          
          setCurrentState('thinking');
          ws.send(JSON.stringify(userMsg));
        } else if (data.type === 'stream_start') {
          setIsTyping(true);
          // Add a temporary AI bubble to update in chunks
          setHistory(prev => [...prev, {
            role: 'assistant',
            content: '',
            timestamp: new Date().toISOString(),
            model_used: activeModel
          }]);
        } else if (data.type === 'stream_chunk') {
          setHistory(prev => {
            const updated = [...prev];
            const last = updated[updated.length - 1];
            if (last && last.role === 'assistant') {
              last.content += data.text;
            }
            return updated;
          });
        } else if (data.type === 'stream_end') {
          setIsTyping(false);
          // Update full text and timestamp
          setHistory(prev => {
            const updated = [...prev];
            const last = updated[updated.length - 1];
            if (last && last.role === 'assistant') {
              last.content = data.full_text;
              last.timestamp = data.timestamp;
            }
            return updated;
          });
          
          // Speak using browser SpeechSynthesis
          speakText(data.full_text);

        } else if (data.type === 'error') {
          setIsTyping(false);
          setCurrentState('idle');
          showToast(data.message, 'error');
        }
      };

      ws.onerror = (err) => {
        console.error('WebSocket Error:', err);
        showToast('WebSocket error occurred. Falling back to REST API.', 'error');
        reject(err);
      };

      ws.onclose = () => {
        console.log('WebSocket closed');
      };
    });
  };

  const showToast = (message, type = 'error') => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 5000);
  };

  const checkHealth = async () => {
    try {
      const response = await fetch(`${BACKEND_URL}/api/health`);
      if (!response.ok) throw new Error('Health check failed');
      const data = await response.json();
      setMongodbConnected(data.mongodb);
      setOllamaConnected(data.ollama);
      setFallbackActive(data.fallback_mode);
      
      if (!data.ollama) {
        showToast("Ollama is offline. Please launch Ollama to enable responses.", "error");
      }
    } catch (err) {
      setMongodbConnected(false);
      setOllamaConnected(false);
      setFallbackActive(true);
      showToast("Cannot connect to backend server. Verify it is running on port 8000.", "error");
    }
  };

  const fetchHistory = async (sid) => {
    try {
      const response = await fetch(`${BACKEND_URL}/api/history/${sid}`);
      if (response.ok) {
        const data = await response.json();
        setHistory(data.history || []);
      }
    } catch (err) {
      console.error("Failed to load history:", err);
    }
  };

  const handleNewConversation = async () => {
    // Generate new session ID
    const newSid = 'session_' + Math.random().toString(36).substring(2, 15);
    localStorage.setItem('neurovox_session_id', newSid);
    setSessionId(newSid);
    setHistory([]);
    setCurrentState('idle');
    showToast("Started new conversation session", "success");
  };

  const handleClearHistory = async () => {
    if (!session_id) return;
    try {
      const response = await fetch(`${BACKEND_URL}/api/history/${session_id}`, {
        method: 'DELETE'
      });
      if (response.ok) {
        setHistory([]);
        showToast("Conversation history cleared", "success");
      } else {
        showToast("Failed to clear database logs.", "error");
      }
    } catch (err) {
      showToast("Error clearing history.", "error");
    }
  };

  // WAV file formatting helper functions
  const writeUTFBytes = (view, offset, string) => {
    for (let i = 0; i < string.length; i++) {
      view.setUint8(offset + i, string.charCodeAt(i));
    }
  };

  const floatTo16BitPCM = (output, offset, input) => {
    for (let i = 0; i < input.length; i++, offset += 2) {
      const s = Math.max(-1, Math.min(1, input[i]));
      output.setInt16(offset, s < 0 ? s * 0x8000 : s * 0x7FFF, true);
    }
  };

  const encodeWAV = (samples, sampleRate) => {
    const buffer = new ArrayBuffer(44 + samples.length * 2);
    const view = new DataView(buffer);

    writeUTFBytes(view, 0, 'RIFF');
    view.setUint32(4, 36 + samples.length * 2, true);
    writeUTFBytes(view, 8, 'WAVE');
    writeUTFBytes(view, 12, 'fmt ');
    view.setUint32(16, 16, true);
    view.setUint16(20, 1, true);
    view.setUint16(22, 1, true); // mono
    view.setUint32(24, sampleRate, true);
    view.setUint32(28, sampleRate * 2, true);
    view.setUint16(32, 2, true);
    view.setUint16(34, 16, true);
    writeUTFBytes(view, 36, 'data');
    view.setUint32(40, samples.length * 2, true);

    floatTo16BitPCM(view, 44, samples);
    return new Blob([view], { type: 'audio/wav' });
  };

  const startVoiceRecording = async () => {
    audioBuffersRef.current = [];
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      audioContextRef.current = new AudioContext({ sampleRate: 16000 });
      
      mediaStreamSourceRef.current = audioContextRef.current.createMediaStreamSource(stream);
      scriptProcessorRef.current = audioContextRef.current.createScriptProcessor(4096, 1, 1);
      
      scriptProcessorRef.current.onaudioprocess = (e) => {
        const input = e.inputBuffer.getChannelData(0);
        audioBuffersRef.current.push(new Float32Array(input));
      };

      mediaStreamSourceRef.current.connect(scriptProcessorRef.current);
      scriptProcessorRef.current.connect(audioContextRef.current.destination);
      
      setCurrentState('listening');
    } catch (err) {
      console.error("Microphone access failed:", err);
      showToast("Microphone permission denied. Enable microphone access in settings.", "error");
    }
  };

  const stopVoiceRecording = async () => {
    if (scriptProcessorRef.current) {
      scriptProcessorRef.current.disconnect();
      scriptProcessorRef.current.onaudioprocess = null;
    }
    if (mediaStreamSourceRef.current) {
      mediaStreamSourceRef.current.disconnect();
    }
    if (audioContextRef.current) {
      audioContextRef.current.close();
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(track => track.stop());
    }

    // Flatten buffers
    const buffers = audioBuffersRef.current;
    if (buffers.length === 0) {
      setCurrentState('idle');
      return;
    }

    let totalLength = 0;
    for (let i = 0; i < buffers.length; i++) {
      totalLength += buffers[i].length;
    }

    const flatBuffer = new Float32Array(totalLength);
    let offset = 0;
    for (let i = 0; i < buffers.length; i++) {
      flatBuffer.set(buffers[i], offset);
      offset += buffers[i].length;
    }

    // Encode to WAV (16000Hz sample rate)
    const wavBlob = encodeWAV(flatBuffer, 16000);
    
    // Send audio payload to backend
    processVoiceAudio(wavBlob);
  };

  const processVoiceAudio = async (blob) => {
    setCurrentState('thinking');
    
    try {
      // 1. Upload audio WAV file to get transcription
      const formData = new FormData();
      formData.append('file', blob, 'voice.wav');
      
      const response = await fetch(`${BACKEND_URL}/api/voice`, {
        method: 'POST',
        body: formData
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.detail || "Didn't catch that, try again");
      }

      const voiceData = await response.json();
      const transcribedText = voiceData.text;

      if (!transcribedText) {
        throw new Error("Didn't catch that, try again");
      }

      // Add user message to history
      setHistory(prev => [...prev, {
        role: 'user',
        content: transcribedText,
        timestamp: new Date().toISOString(),
        model_used: activeModel
      }]);

      // 2. Stream LLM chat response using WebSocket if possible, fallback to REST
      try {
        const ws = await connectWebSocket();
        // Send chat prompt over websocket
        ws.send(JSON.stringify({
          session_id: session_id,
          message: transcribedText,
          model: activeModel
        }));
      } catch (wsErr) {
        console.warn("WebSocket stream failed, falling back to REST POST:", wsErr);
        
        // Fallback REST POST chat request
        const chatResponse = await fetch(`${BACKEND_URL}/api/chat`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            session_id: session_id,
            message: transcribedText,
            model: activeModel
          })
        });

        if (!chatResponse.ok) {
          const chatErr = await chatResponse.json();
          throw new Error(chatErr.detail || "Ollama error");
        }

        const chatData = await chatResponse.json();
        
        setHistory(prev => [...prev, {
          role: 'assistant',
          content: chatData.response,
          timestamp: chatData.timestamp,
          model_used: activeModel
        }]);

        // Speak using browser SpeechSynthesis
        speakText(chatData.response);
      }

    } catch (err) {
      showToast(err.message, 'error');
      setCurrentState('idle');
    }
  };

  const toggleVoiceInteraction = () => {
    if (currentState === 'speaking') {
      if (window.speechSynthesis) {
        window.speechSynthesis.cancel();
      }
      setCurrentState('idle');
    } else if (currentState === 'listening') {
      stopVoiceRecording();
    } else if (currentState === 'idle') {
      startVoiceRecording();
    }
  };

  return (
    <div className="flex flex-col min-h-screen w-full select-none relative">
      {/* Toast Alert overlay */}
      {toast && (
        <div className="fixed top-4 left-1/2 -translate-x-1/2 z-50 animate-bounce">
          <div className={`flex items-center gap-2 border shadow-2xl py-2.5 px-4 rounded-xl text-xs font-semibold ${
            toast.type === 'success' 
              ? 'bg-neuro-success/20 border-neuro-success/40 text-neuro-success' 
              : 'bg-neuro-error/20 border-neuro-error/40 text-neuro-error'
          }`}>
            <AlertTriangle size={14} className="shrink-0" />
            <span>{toast.message}</span>
          </div>
        </div>
      )}

      {/* Main Glassmorphic Panel Wrapper */}
      <main className="flex-1 flex flex-col justify-between max-w-4xl w-full mx-auto p-4 sm:p-6 md:py-8 gap-4 min-h-0">
        
        {/* Navigation / Header */}
        <header className="glass-panel w-full rounded-2xl p-4 flex items-center justify-between shadow-lg">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-neuro-primary to-purple-600 flex items-center justify-center text-white shadow-[0_0_15px_rgba(99,102,241,0.4)]">
              <Bot size={22} />
            </div>
            <div>
              <h1 className="text-base font-bold tracking-tight text-white leading-none">NeuroVox</h1>
              <span className="text-[10px] text-neuro-primary font-semibold tracking-wider uppercase">Voice AI Assistant</span>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-3">
            <ModelSelector 
              activeModel={activeModel} 
              onChange={setActiveModel} 
              disabled={currentState !== 'idle'} 
            />
            
            <button
              onClick={handleNewConversation}
              className="p-2 rounded-lg bg-gray-800/40 hover:bg-gray-800 border border-gray-700/50 hover:border-gray-600 text-gray-300 hover:text-white transition-all"
              title="New Conversation"
            >
              <RefreshCw size={14} />
            </button>

            <button
              onClick={handleClearHistory}
              className="p-2 rounded-lg bg-neuro-error/10 hover:bg-neuro-error/20 border border-neuro-error/20 hover:border-neuro-error/45 text-neuro-error transition-all"
              title="Clear database records"
            >
              <Trash2 size={14} />
            </button>
          </div>
        </header>

        {/* Conversation history bubble field */}
        <ChatHistory history={history} isTyping={isTyping} />

        {/* Action center panel */}
        <section className="glass-panel w-full rounded-2xl p-6 flex flex-col items-center justify-center gap-4 relative shadow-lg">
          
          {/* Large Voice trigger orb */}
          <VoiceButton 
            currentState={currentState} 
            onClick={toggleVoiceInteraction} 
            disabled={!ollamaConnected} 
          />

          {/* Wake Word Toggle Switch */}
          <div className="flex flex-col items-center gap-1.5 mt-2 border-t border-gray-800/40 w-full pt-4">
            <label className="relative inline-flex items-center cursor-pointer select-none">
              <input 
                type="checkbox" 
                className="sr-only peer"
                checked={wakeWordEnabled}
                onChange={(e) => setWakeWordEnabled(e.target.checked)}
              />
              <div className="w-11 h-6 bg-gray-800/60 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-gray-400 peer-checked:after:bg-neuro-primary after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-neuro-primary/20 border border-gray-700/60 peer-checked:border-neuro-primary/45"></div>
              <span className="ml-3 text-xs font-semibold text-gray-300 hover:text-white transition-colors flex items-center gap-1.5">
                <Radio className={`w-3.5 h-3.5 ${wakeWordEnabled && currentState === 'idle' ? 'text-neuro-primary animate-pulse' : 'text-gray-500'}`} />
                Wake Word Detection: "Hey Vinay"
              </span>
            </label>
            {wakeWordEnabled && currentState === 'idle' && (
              <span className="text-[10px] text-neuro-primary font-medium tracking-wide animate-pulse flex items-center gap-1">
                <span className="w-1 h-1 rounded-full bg-neuro-primary"></span>
                Continuous Listening Active
              </span>
            )}
          </div>

        </section>

        {/* Global systems health bar status */}
        <StatusBar
          mongodbConnected={mongodbConnected}
          ollamaConnected={ollamaConnected}
          fallbackActive={fallbackActive}
          currentState={currentState}
          activeModel={activeModel}
        />

      </main>
    </div>
  );
}
