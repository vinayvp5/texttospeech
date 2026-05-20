import React from 'react';
import { Database, Cpu, Wifi, WifiOff, AlertCircle } from 'lucide-react';

export default function StatusBar({
  mongodbConnected,
  ollamaConnected,
  fallbackActive,
  currentState,
  activeModel
}) {
  const getStatusText = () => {
    switch (currentState) {
      case 'listening': return 'Listening...';
      case 'thinking': return 'Thinking...';
      case 'speaking': return 'Speaking...';
      case 'idle': return 'Ready';
      default: return 'Idle';
    }
  };

  return (
    <div className="w-full flex flex-col gap-2">
      {/* Fallback storage alert banner */}
      {fallbackActive && (
        <div className="flex items-center gap-2 bg-neuro-error/15 border border-neuro-error/30 text-neuro-error text-xs rounded-lg py-2 px-3 animate-pulse">
          <AlertCircle size={14} className="shrink-0" />
          <span>MongoDB disconnected. Saving conversation history in temporary memory.</span>
        </div>
      )}

      {/* Main Status Bar Panel */}
      <div className="glass-panel w-full rounded-xl py-3 px-4 flex items-center justify-between flex-wrap gap-3">
        {/* State Indicator */}
        <div className="flex items-center gap-3">
          <div className="relative flex h-3 w-3">
            <span className={`animate-ping absolute inline-flex h-full w-full rounded-full opacity-75 ${
              currentState === 'listening' ? 'bg-neuro-success' :
              currentState === 'thinking' ? 'bg-neuro-primary' :
              currentState === 'speaking' ? 'bg-purple-500' : 'bg-gray-500'
            }`} />
            <span className={`relative inline-flex rounded-full h-3 w-3 ${
              currentState === 'listening' ? 'bg-neuro-success' :
              currentState === 'thinking' ? 'bg-neuro-primary' :
              currentState === 'speaking' ? 'bg-purple-500' : 'bg-gray-500'
            }`} />
          </div>
          <span className="text-sm font-semibold tracking-wide text-gray-200">
            {getStatusText()}
          </span>
        </div>

        {/* Database and LLM Indicators */}
        <div className="flex items-center gap-4 text-xs">
          {/* MongoDB Status */}
          <div className="flex items-center gap-2 text-gray-400">
            <Database size={13} className={mongodbConnected ? 'text-neuro-success' : 'text-neuro-error'} />
            <span>MongoDB:</span>
            <span className="flex items-center gap-1">
              <span className={`h-1.5 w-1.5 rounded-full ${mongodbConnected ? 'bg-neuro-success' : 'bg-neuro-error'}`} />
              <span className={mongodbConnected ? 'text-neuro-success' : 'text-neuro-error font-medium'}>
                {mongodbConnected ? 'Connected' : 'Offline'}
              </span>
            </span>
          </div>

          {/* Divider */}
          <div className="h-4 w-px bg-gray-700 hidden sm:block" />

          {/* Ollama Status */}
          <div className="flex items-center gap-2 text-gray-400">
            <Cpu size={13} className={ollamaConnected ? 'text-neuro-success' : 'text-neuro-error'} />
            <span>Ollama:</span>
            <span className="flex items-center gap-1">
              <span className={`h-1.5 w-1.5 rounded-full ${ollamaConnected ? 'bg-neuro-success' : 'bg-neuro-error'}`} />
              <span className={ollamaConnected ? 'text-neuro-success' : 'text-neuro-error font-medium'}>
                {ollamaConnected ? 'Active' : 'Offline'}
              </span>
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
