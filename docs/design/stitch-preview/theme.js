// Made by build.mjs from the Stitch export. Colours, type, spacing, radii and motion for every screen.
/** @type {import('tailwindcss').Config} */
globalThis.tailwind = globalThis.tailwind || {};
globalThis.tailwind.config = {
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        'accent': '#E08E26',
        'success': '#146C43',
        'warning': '#CD7F14',
        'light-primary': '#005230',
        'light-on-primary': '#FFFFFF',
        'light-primary-container': '#146C43',
        'light-on-primary-container': '#98EAB7',
        'light-secondary': '#895100',
        'light-on-secondary': '#FFFFFF',
        'light-secondary-container': '#FDA63D',
        'light-on-secondary-container': '#6B3F00',
        'light-tertiary': '#782E35',
        'light-on-tertiary': '#FFFFFF',
        'light-tertiary-container': '#96454B',
        'light-on-tertiary-container': '#FFCCCD',
        'light-error': '#BA1A1A',
        'light-on-error': '#FFFFFF',
        'light-error-container': '#FFDAD6',
        'light-on-error-container': '#93000A',
        'light-background': '#F8FAF8',
        'light-on-background': '#191C1B',
        'light-surface': '#F8FAF8',
        'light-surface-dim': '#D8DAD9',
        'light-surface-bright': '#F8FAF8',
        'light-surface-container-lowest': '#FFFFFF',
        'light-surface-container-low': '#F2F4F2',
        'light-surface-container': '#ECEEEC',
        'light-surface-container-high': '#E6E9E7',
        'light-surface-container-highest': '#E1E3E1',
        'light-on-surface': '#191C1B',
        'light-surface-variant': '#DBE5DB',
        'light-on-surface-variant': '#3F4941',
        'light-outline': '#6F7A71',
        'light-outline-variant': '#BFC9BF',
        'light-inverse-surface': '#2E3130',
        'light-inverse-on-surface': '#EFF1EF',
        'light-inverse-primary': '#86D8A5',
        'dark-primary': '#86D8A5',
        'dark-on-primary': '#00391F',
        'dark-primary-container': '#146C43',
        'dark-on-primary-container': '#98EAB7',
        'dark-secondary': '#FFB86C',
        'dark-on-secondary': '#492900',
        'dark-secondary-container': '#CD7F14',
        'dark-on-secondary-container': '#2C1700',
        'dark-tertiary': '#FFB3B5',
        'dark-on-tertiary': '#5B1820',
        'dark-tertiary-container': '#96454B',
        'dark-on-tertiary-container': '#FFCCCD',
        'dark-error': '#FFB4AB',
        'dark-on-error': '#690005',
        'dark-error-container': '#93000A',
        'dark-on-error-container': '#FFDAD6',
        'dark-background': '#111413',
        'dark-on-background': '#E1E3E1',
        'dark-surface': '#111413',
        'dark-surface-dim': '#111413',
        'dark-surface-bright': '#363A39',
        'dark-surface-container-lowest': '#0B0F0E',
        'dark-surface-container-low': '#191C1B',
        'dark-surface-container': '#1D201F',
        'dark-surface-container-high': '#272B2A',
        'dark-surface-container-highest': '#323534',
        'dark-on-surface': '#E1E3E1',
        'dark-surface-variant': '#3F4941',
        'dark-on-surface-variant': '#BFC9BF',
        'dark-outline': '#89938A',
        'dark-outline-variant': '#3F4941',
        'dark-inverse-surface': '#E1E3E1',
        'dark-inverse-on-surface': '#2E3130',
        'dark-inverse-primary': '#146C43',
      },
      borderRadius: {
        'sm': '8px',
        'DEFAULT': '12px',
        'md': '12px',
        'lg': '16px',
        'xl': '20px',
        'full': '9999px',
      },
      spacing: {
        'gutter-xs': '4px',
        'gutter-sm': '8px',
        'gutter-md': '12px',
        'gutter-lg': '16px',
        'gutter-xl': '24px',
        'section': '32px',
        'page-margin': '24px',
      },
      fontFamily: {
        'display': ['"Fraunces"', '"Noto Sans Devanagari"', 'sans-serif'],
        'headline': ['"Fraunces"', '"Noto Sans Devanagari"', 'sans-serif'],
        'title': ['"DM Sans"', '"Noto Sans Devanagari"', 'sans-serif'],
        'body': ['"DM Sans"', '"Noto Sans Devanagari"', 'sans-serif'],
        'label': ['"DM Sans"', '"Noto Sans Devanagari"', 'sans-serif'],
        'mono': ['"IBM Plex Mono"', '"Noto Sans Devanagari"', 'monospace'],
      },
      fontSize: {
        'display-lg': ['40px', { lineHeight: '46px', letterSpacing: '-0.5px', fontWeight: '600' }],
        'display-lg-mobile': ['30px', { lineHeight: '36px', letterSpacing: '-0.25px', fontWeight: '600' }],
        'headline-lg': ['34px', { lineHeight: '40px', letterSpacing: '-0.25px', fontWeight: '600' }],
        'headline-lg-mobile': ['24px', { lineHeight: '30px', letterSpacing: '0px', fontWeight: '600' }],
        'headline-md': ['24px', { lineHeight: '30px', letterSpacing: '0px', fontWeight: '600' }],
        'headline-sm': ['20px', { lineHeight: '26px', letterSpacing: '0px', fontWeight: '600' }],
        'title-lg': ['18px', { lineHeight: '24px', letterSpacing: '0px', fontWeight: '600' }],
        'title-md': ['16px', { lineHeight: '22px', letterSpacing: '0px', fontWeight: '600' }],
        'body-lg': ['16px', { lineHeight: '24px', letterSpacing: '0px', fontWeight: '400' }],
        'body-md': ['14px', { lineHeight: '20px', letterSpacing: '0px', fontWeight: '400' }],
        'body-sm': ['12px', { lineHeight: '16px', letterSpacing: '0.1px', fontWeight: '400' }],
        'label-lg': ['14px', { lineHeight: '20px', letterSpacing: '0.1px', fontWeight: '600' }],
        'label-md': ['12px', { lineHeight: '16px', letterSpacing: '0.2px', fontWeight: '600' }],
        'label-sm': ['12px', { lineHeight: '14px', letterSpacing: '0.2px', fontWeight: '500' }],
        'mono-lg': ['20px', { lineHeight: '26px', letterSpacing: '-0.2px', fontWeight: '600' }],
        'mono-md': ['14px', { lineHeight: '20px', letterSpacing: '0px', fontWeight: '500' }],
      },
      transitionDuration: {
        'state-change': '120ms',
        'surface-enter': '240ms',
        'surface-exit': '160ms',
      },
      transitionDelay: {
        'state-change': '0ms',
        'surface-enter': '0ms',
        'surface-exit': '0ms',
      },
      transitionTimingFunction: {
        'state-change': 'ease-out',
        'surface-enter': 'cubic-bezier(0.2, 0, 0, 1)',
        'surface-exit': 'cubic-bezier(0.3, 0, 1, 1)',
      },
    },
  },
};
if (typeof module !== 'undefined') module.exports = globalThis.tailwind.config;

// Not in the Stitch design system: added by build.mjs because screens use them.
globalThis.PANGAT_ADDED = {
  "spacing": {
    "gutter-2xl": "48px"
  },
  "fontSize": {
    "display-md": [
      "34px",
      {
        "lineHeight": "40px",
        "letterSpacing": "-0.25px",
        "fontWeight": "600"
      }
    ],
    "title-sm": [
      "14px",
      {
        "lineHeight": "20px",
        "letterSpacing": "0px",
        "fontWeight": "600"
      }
    ],
    "mono-sm": [
      "12px",
      {
        "lineHeight": "16px",
        "letterSpacing": "0px",
        "fontWeight": "500"
      }
    ]
  }
};
for (const k in PANGAT_ADDED) Object.assign(globalThis.tailwind.config.theme.extend[k], PANGAT_ADDED[k]);
