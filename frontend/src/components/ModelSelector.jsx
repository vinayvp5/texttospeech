import React from 'react';
import { Cpu } from 'lucide-react';

export default function ModelSelector({ activeModel, onChange, disabled }) {
  const models = [
    { id: 'qwen2.5:0.5b', name: 'Qwen 2.5 (0.5B)' },
    { id: 'llama3.2', name: 'Llama 3.2 (3B)' },
    { id: 'mistral', name: 'Mistral (7B)' },
    { id: 'phi3', name: 'Phi 3 (3.8B)' }
  ];

  return (
    <div className="flex items-center gap-2">
      <span className="text-xs text-gray-400 font-medium hidden sm:inline">Active Engine:</span>
      <div className="relative">
        <select
          value={activeModel}
          onChange={(e) => onChange(e.target.value)}
          disabled={disabled}
          className="appearance-none glass-input text-xs text-gray-200 py-2 pl-8 pr-8 rounded-lg cursor-pointer bg-neuro-card hover:border-neuro-primary/50 transition-all duration-300 disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {models.map((model) => (
            <option key={model.id} value={model.id} className="bg-neuro-bg text-gray-200">
              {model.name}
            </option>
          ))}
        </select>
        <div className="absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none text-neuro-primary">
          <Cpu size={14} />
        </div>
        <div className="absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none text-gray-400">
          <svg className="w-3 h-3 fill-current" viewBox="0 0 20 20">
            <path d="M5.293 7.293a1 1 0 011.414 0L10 10.586l3.293-3.293a1 1 0 111.414 1.414l-4 4a1 1 0 01-1.414 0l-4-4a1 1 0 010-1.414z" />
          </svg>
        </div>
      </div>
    </div>
  );
}
