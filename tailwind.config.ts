import type { Config } from 'tailwindcss';

const config: Config = {
  content: [
    './src/pages/**/*.{js,ts,jsx,tsx,mdx}',
    './src/components/**/*.{js,ts,jsx,tsx,mdx}',
    './src/app/**/*.{js,ts,jsx,tsx,mdx}',
  ],
  theme: {
    extend: {
      colors: {
        rg: {
          blush: 'var(--rg-blush)',
          surface: 'var(--rg-surface)',
          rosewood: 'var(--rg-rosewood)',
          muted: 'var(--rg-muted)',
          'muted-blush': 'var(--rg-muted-blush)',
          border: 'var(--rg-border)',
          accent: 'var(--rg-accent)',
          primary: 'var(--rg-primary)',
          'primary-hover': 'var(--rg-primary-hover)',
          tile: 'var(--rg-tile)',
          'hero-from': 'var(--rg-hero-from)',
          'hero-to': 'var(--rg-hero-to)',
          'footer-link': 'var(--rg-footer-link)',
          'shine-light': 'var(--rg-shine-light)',
          'shine-deep': 'var(--rg-shine-deep)',
          wa: 'var(--rg-wa)',
          'wa-hover': 'var(--rg-wa-hover)',
          badge: 'var(--rg-badge)',
        },
      },
      fontFamily: {
        sans: ['var(--font-poppins)', 'system-ui', '-apple-system', 'sans-serif'],
        heading: ['var(--font-playfair)', 'Georgia', 'serif'],
      },
    },
  },
  plugins: [],
};

export default config;
