import React, { useEffect, useRef, useState } from 'react';
import { Copy, Check, MessageSquare, Bot, User } from 'lucide-react';

export default function ChatHistory({ history, isTyping }) {
  const containerRef = useRef(null);
  const [copiedId, setCopiedId] = useState(null);

  // Auto-scroll to the bottom of the log when new messages arrive
  useEffect(() => {
    if (containerRef.current) {
      containerRef.current.scrollTop = containerRef.current.scrollHeight;
    }
  }, [history, isTyping]);

  const handleCopy = (text, id) => {
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  const formatTime = (isoString) => {
    if (!isoString) return '';
    try {
      const date = new Date(isoString);
      return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    } catch {
      return '';
    }
  };

  return (
    <div className="flex-1 w-full flex flex-col min-h-0 bg-neuro-bg/50 rounded-2xl border border-neuro-primary/10 overflow-hidden">
      {/* Messages Scroll Area */}
      <div 
        ref={containerRef}
        className="flex-1 overflow-y-auto p-4 space-y-4 scroll-smooth"
      >
        {history.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-center p-6 text-gray-500">
            <div className="w-12 h-12 rounded-full border border-gray-700 flex items-center justify-center mb-3 bg-neuro-card">
              <MessageSquare size={20} className="text-gray-400" />
            </div>
            <p className="text-sm font-medium text-gray-400">No messages yet</p>
            <p className="text-xs text-gray-500 mt-1 max-w-[240px]">
              Tap the microphone to speak, or use the Spacebar to interact.
            </p>
          </div>
        ) : (
          history.map((msg, index) => {
            const isUser = msg.role === 'user';
            const msgId = msg.timestamp + index;
            const isCopied = copiedId === msgId;

            return (
              <div
                key={msgId}
                className={`flex gap-3 max-w-[85%] sm:max-w-[75%] ${
                  isUser ? 'ml-auto flex-row-reverse' : 'mr-auto'
                } animate-[fadeIn_0.3s_ease-out]`}
              >
                {/* Avatar */}
                <div className={`w-8 h-8 rounded-full shrink-0 flex items-center justify-center border ${
                  isUser 
                    ? 'bg-neuro-primary/20 border-neuro-primary/45 text-neuro-primary' 
                    : 'bg-purple-950/40 border-purple-500/30 text-purple-400'
                }`}>
                  {isUser ? <User size={14} /> : <Bot size={14} />}
                </div>

                {/* Message Bubble */}
                <div className="group relative flex flex-col gap-1">
                  <div
                    onClick={() => handleCopy(msg.content, msgId)}
                    className={`cursor-pointer select-text py-2.5 px-4 rounded-2xl relative shadow-md transition-all duration-200 border text-sm ${
                      isUser
                        ? 'bg-neuro-primary text-white rounded-tr-none border-neuro-primary/20 hover:brightness-110'
                        : 'bg-neuro-card text-gray-100 rounded-tl-none border-neuro-primary/10 hover:bg-opacity-80'
                    }`}
                    title="Click to copy message content"
                  >
                    <p className="whitespace-pre-line leading-relaxed break-words">
                      {msg.content}
                    </p>

                    {/* Copy indicator overlay on hover */}
                    <div className="absolute top-1.5 right-1.5 opacity-0 group-hover:opacity-100 transition-opacity duration-200 bg-black/60 p-1 rounded">
                      {isCopied ? (
                        <Check size={10} className="text-neuro-success" />
                      ) : (
                        <Copy size={10} className="text-gray-400" />
                      )}
                    </div>
                  </div>

                  {/* Timestamp visible on hover */}
                  <div className={`text-[10px] text-gray-500 px-1 transition-opacity duration-200 opacity-0 group-hover:opacity-100 flex items-center gap-1.5 ${
                    isUser ? 'justify-end' : 'justify-start'
                  }`}>
                    <span>{formatTime(msg.timestamp)}</span>
                    {!isUser && msg.model_used && (
                      <span className="bg-purple-950 text-purple-400 px-1.5 py-0.2 rounded border border-purple-900/30 text-[8px]">
                        {msg.model_used}
                      </span>
                    )}
                  </div>
                </div>
              </div>
            );
          })
        )}

        {/* Thinking Indicator */}
        {isTyping && (
          <div className="flex gap-3 max-w-[75%] mr-auto animate-pulse">
            <div className="w-8 h-8 rounded-full shrink-0 flex items-center justify-center border bg-purple-950/40 border-purple-500/30 text-purple-400">
              <Bot size={14} />
            </div>
            <div className="bg-neuro-card text-gray-100 py-3.5 px-5 rounded-2xl rounded-tl-none border border-neuro-primary/10 flex items-center gap-1.5">
              <div className="w-2 h-2 rounded-full bg-neuro-primary animate-bounce" style={{ animationDelay: '0ms' }} />
              <div className="w-2 h-2 rounded-full bg-neuro-primary animate-bounce" style={{ animationDelay: '150ms' }} />
              <div className="w-2 h-2 rounded-full bg-neuro-primary animate-bounce" style={{ animationDelay: '300ms' }} />
            </div>
          </div>
        )}
      </div>

      {/* Fade CSS animation helper */}
      <style>{`
        @keyframes fadeIn {
          from { opacity: 0; transform: translateY(8px); }
          to { opacity: 1; transform: translateY(0); }
        }
      `}</style>
    </div>
  );
}
