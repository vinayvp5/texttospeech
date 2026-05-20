import React from 'react';
import { Mic, Loader, Volume2, Square } from 'lucide-react';

export default function VoiceButton({ currentState, onClick, disabled }) {
  const getButtonStyles = () => {
    switch (currentState) {
      case 'listening':
        return {
          bg: 'bg-neuro-success border-neuro-success/30 text-white',
          glow: 'animate-orb-listening',
          icon: <Square size={28} className="animate-pulse" />
        };
      case 'thinking':
        return {
          bg: 'bg-neuro-primary border-neuro-primary/30 text-white',
          glow: 'animate-orb-thinking',
          icon: <Loader size={28} className="animate-spin" />
        };
      case 'speaking':
        return {
          bg: 'bg-purple-600 border-purple-500/30 text-white',
          glow: 'animate-orb-speaking',
          icon: <Volume2 size={28} className="animate-bounce" />
        };
      case 'idle':
      default:
        return {
          bg: 'bg-neuro-card hover:bg-neuro-primary/10 border-neuro-primary/30 hover:border-neuro-primary/60 text-neuro-primary hover:text-white',
          glow: 'hover:shadow-[0_0_25px_5px_rgba(99,102,241,0.25)]',
          icon: <Mic size={28} />
        };
    }
  };

  const styles = getButtonStyles();

  return (
    <div className="flex flex-col items-center gap-3">
      {/* Orb container */}
      <div className="relative flex items-center justify-center">
        {/* Glow Ring underlay */}
        <div className={`absolute rounded-full w-24 h-24 blur-xl opacity-50 transition-all duration-500 ${
          currentState === 'listening' ? 'bg-neuro-success' :
          currentState === 'thinking' ? 'bg-neuro-primary' :
          currentState === 'speaking' ? 'bg-purple-500' : 'bg-transparent'
        }`} />

        {/* Action Button */}
        <button
          onClick={onClick}
          disabled={disabled && currentState !== 'listening' && currentState !== 'speaking'}
          className={`relative z-10 w-20 h-20 rounded-full flex items-center justify-center border-2 transition-all duration-300 focus:outline-none disabled:opacity-50 disabled:cursor-not-allowed ${styles.bg} ${styles.glow}`}
          title={currentState === 'listening' ? 'Click to Stop' : 'Click/Hold Spacebar to Speak'}
        >
          {styles.icon}
        </button>
      </div>

      {/* Real-time label helper */}
      <span className="text-xs text-gray-400 font-medium tracking-wide">
        {currentState === 'listening' ? 'Recording... click or press spacebar to stop' :
         currentState === 'thinking' ? 'NeuroVox is thinking...' :
         currentState === 'speaking' ? 'Speaking...' :
         'Press SPACEBAR or click to talk'}
      </span>

      {/* Speech Audio waves (only shows when speaking) */}
      {currentState === 'speaking' && (
        <div className="flex items-center gap-1.5 h-6 mt-1">
          <div className="wave-bar" />
          <div className="wave-bar" />
          <div className="wave-bar" />
          <div className="wave-bar" />
          <div className="wave-bar" />
        </div>
      )}
    </div>
  );
}
