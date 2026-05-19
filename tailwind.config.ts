import type { Config } from 'tailwindcss'

const config: Config = {
  content: [
    './src/pages/**/*.{js,ts,jsx,tsx,mdx}',
    './src/components/**/*.{js,ts,jsx,tsx,mdx}',
    './src/app/**/*.{js,ts,jsx,tsx,mdx}',
    './config/**/*.{js,ts,tsx}',
  ],
  theme: {
    extend: {
      colors: {
        // Base palette — dark blue-purple
        void: {
          50:  '#f0eeff',
          100: '#e4e0ff',
          200: '#cdc5ff',
          300: '#ae9fff',
          400: '#9272ff',
          500: '#7c4dff',
          600: '#6e35f7',
          700: '#5e21e3',
          800: '#4e1abf',
          900: '#3e1499',
          950: '#0d0b1e',
        },
      },
      animation: {
        'page-enter': 'pageEnter 0.45s cubic-bezier(0.16, 1, 0.3, 1) forwards',
        'fade-in':    'fadeIn 0.3s ease-out forwards',
      },
      keyframes: {
        pageEnter: {
          '0%':   { opacity: '0', transform: 'scale(1.04)' },
          '100%': { opacity: '1', transform: 'scale(1)' },
        },
        fadeIn: {
          '0%':   { opacity: '0' },
          '100%': { opacity: '1' },
        },
      },
      typography: ({ theme }: { theme: (path: string) => string }) => ({
        invert: {
          css: {
            '--tw-prose-body':        theme('colors.slate.200'),
            '--tw-prose-headings':    theme('colors.white'),
            '--tw-prose-lead':        theme('colors.slate.300'),
            '--tw-prose-links':       theme('colors.violet.400'),
            '--tw-prose-bold':        theme('colors.white'),
            '--tw-prose-counters':    theme('colors.slate.400'),
            '--tw-prose-bullets':     theme('colors.slate.500'),
            '--tw-prose-hr':          'rgba(255,255,255,0.08)',
            '--tw-prose-quotes':      theme('colors.slate.200'),
            '--tw-prose-quote-borders': theme('colors.violet.600'),
            '--tw-prose-captions':    theme('colors.slate.400'),
            '--tw-prose-code':        theme('colors.violet.300'),
            '--tw-prose-pre-code':    theme('colors.slate.200'),
            '--tw-prose-pre-bg':      'rgba(0,0,0,0.35)',
            '--tw-prose-th-borders':  'rgba(255,255,255,0.1)',
            '--tw-prose-td-borders':  'rgba(255,255,255,0.06)',
          },
        },
      }),
    },
  },
  plugins: [
    require('@tailwindcss/typography'),
  ],
}

export default config
