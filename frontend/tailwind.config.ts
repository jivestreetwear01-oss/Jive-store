import type { Config } from 'tailwindcss';

const config: Config = {
  content: ['./src/**/*.{ts,tsx}'],
  theme: {
    container: { center: true, padding: { DEFAULT: '1rem', md: '2rem', xl: '3rem' }, screens: { '2xl': '1600px' } },
    extend: {
      colors: {
        ink: '#0a0a0a',
        coal: '#161616',
        graphite: '#2b2b2d',
        ash: '#8a8a86',
        fog: '#d9d7d0',
        mist: '#ebe9e3',
        bone: '#f5f4f0',
      },
      fontFamily: {
        sans: ['var(--font-sans)', 'Helvetica Neue', 'Arial', 'sans-serif'],
        display: ['var(--font-display)', 'Impact', 'Arial Narrow', 'sans-serif'],
      },
      letterSpacing: { label: '0.18em' },
      keyframes: {
        marquee: { from: { transform: 'translateX(0)' }, to: { transform: 'translateX(-50%)' } },
        shimmer: { from: { backgroundPosition: '200% 0' }, to: { backgroundPosition: '-200% 0' } },
      },
      animation: { marquee: 'marquee 40s linear infinite', shimmer: 'shimmer 1.6s linear infinite' },
    },
  },
  plugins: [],
};

export default config;
