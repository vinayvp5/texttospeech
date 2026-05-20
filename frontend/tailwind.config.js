/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        neuro: {
          bg: "#0a0a1a",
          card: "#1a1a3e",
          primary: "#6366f1",
          success: "#10b981",
          error: "#ef4444",
        }
      },
      fontFamily: {
        sans: ["Inter", "system-ui", "-apple-system", "sans-serif"],
      },
      animation: {
        'pulse-slow': 'pulse 3s cubic-bezier(0.4, 0, 0.6, 1) infinite',
        'orb-listening': 'orbListening 1.5s ease-in-out infinite alternate',
        'orb-thinking': 'orbThinking 2s ease-in-out infinite',
        'orb-speaking': 'orbSpeaking 0.8s ease-in-out infinite alternate',
      },
      keyframes: {
        orbListening: {
          '0%': { transform: 'scale(1)', boxShadow: '0 0 20px 5px rgba(16, 185, 129, 0.4)' },
          '100%': { transform: 'scale(1.15)', boxShadow: '0 0 40px 20px rgba(16, 185, 129, 0.8)' },
        },
        orbThinking: {
          '0%, 100%': { transform: 'scale(1.05) rotate(0deg)', boxShadow: '0 0 25px 8px rgba(99, 102, 241, 0.5)' },
          '50%': { transform: 'scale(0.95) rotate(180deg)', boxShadow: '0 0 35px 15px rgba(99, 102, 241, 0.8)' },
        },
        orbSpeaking: {
          '0%': { transform: 'scale(1)', boxShadow: '0 0 20px 5px rgba(147, 51, 234, 0.4)' },
          '100%': { transform: 'scale(1.2)', boxShadow: '0 0 45px 22px rgba(147, 51, 234, 0.85)' },
        }
      }
    },
  },
  plugins: [],
}
