import defaultTheme from 'tailwindcss/defaultTheme'

// Semantic color tokens; each reads a CSS variable from src/index.css that flips with the `dark` class.
const token = (name) => `rgb(var(--${name}) / <alpha-value>)`

/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  // A phone keeps :hover on the last button tapped, so hover styles are for a mouse only.
  future: { hoverOnlyWhenSupported: true },
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['"Heebo Variable"', ...defaultTheme.fontFamily.sans],
      },
      colors: {
        canvas: token('canvas'),
        surface: { DEFAULT: token('surface'), muted: token('surface-muted') },
        line: token('line'),
        fg: { DEFAULT: token('fg'), muted: token('fg-muted') },
        accent: {
          DEFAULT: token('accent'),
          soft: token('accent-soft'),
          text: token('accent-text'),
        },
        success: {
          DEFAULT: token('success'),
          soft: token('success-soft'),
          text: token('success-text'),
        },
        danger: {
          DEFAULT: token('danger'),
          soft: token('danger-soft'),
          text: token('danger-text'),
        },
        warning: {
          DEFAULT: token('warning'),
          soft: token('warning-soft'),
          text: token('warning-text'),
        },
      },
    },
  },
  plugins: [],
}
