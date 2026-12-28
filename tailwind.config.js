/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        'royal-blue': '#2563EB',
        'teal-accent': '#0D9488',
        'dept-ae': '#3B82F6',
        'dept-wpe': '#F43F5E',
        'dept-ye': '#EAB308',
        'dept-fe': '#14B8A6',
        'pastel-blue': '#E0F2FE',
        'on-pastel-blue': '#0C4A6E',
        'pastel-coral': '#FFE4E6',
        'on-pastel-coral': '#881337',
        'pastel-yellow': '#FEF3C7',
        'on-pastel-yellow': '#78350F',
        'pastel-mint': '#CCFBF1',
        'on-pastel-mint': '#134E4A',
        'pastel-lime': '#ECFCCB',
        'on-pastel-lime': '#365314',
        success: '#15803D',
        warning: '#B45309',
        primary: {
          DEFAULT: '#2563EB',
          hover: '#1D4ED8',
          container: '#DBEAFE',
          'on-container': '#1E3A8A',
        },
        secondary: {
          DEFAULT: '#0D9488',
          container: '#CCFBF1',
          'on-container': '#134E4A',
        },
        error: {
          DEFAULT: '#BA1A1A',
          container: '#FFDAD6',
          'on-container': '#93000A',
        },
      },
      fontFamily: {
        display: ['"Red Hat Text"', 'system-ui', 'sans-serif'],
        headline: ['"Red Hat Text"', 'system-ui', 'sans-serif'],
        title: ['"Red Hat Text"', 'system-ui', 'sans-serif'],
        body: ['"Instrument Sans"', 'system-ui', 'sans-serif'],
        label: ['"Instrument Sans"', 'system-ui', 'sans-serif'],
        mono: ['"Red Hat Mono"', 'ui-monospace', 'monospace'],
      },
      borderRadius: {
        card: '16px',
      },
    },
  },
  plugins: [],
};
