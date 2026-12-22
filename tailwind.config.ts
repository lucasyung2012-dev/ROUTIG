import type { Config } from 'tailwindcss';

// As cores vêm dos tokens CSS de src/styles/index.css, assim os três temas
// (claro, escuro, automático) trocam tudo sem duplicar classes.
const token = (name: string) => `rgb(var(--${name}) / <alpha-value>)`;

export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  darkMode: ['class', '[data-theme="dark"]'],
  theme: {
    extend: {
      colors: {
        bg: token('bg'),
        surface: token('surface'),
        'surface-2': token('surface-2'),
        'surface-3': token('surface-3'),
        line: token('line'),
        fg: token('fg'),
        muted: token('muted'),
        subtle: token('subtle'),
        accent: token('accent'),
        'accent-fg': token('accent-fg'),
        violet: token('violet'),
        teal: token('teal'),
        amber: token('amber'),
        rose: token('rose'),
        blue: token('blue'),
        danger: token('danger'),
        success: token('success'),
        warning: token('warning'),
      },
      fontFamily: {
        sans: ['"Inter Variable"', 'Inter', 'system-ui', '-apple-system', 'Segoe UI', 'Roboto', 'sans-serif'],
      },
      borderRadius: {
        xl: '0.875rem',
        '2xl': '1.125rem',
        '3xl': '1.5rem',
      },
      boxShadow: {
        soft: '0 1px 2px rgb(var(--shadow) / 0.06), 0 8px 24px -12px rgb(var(--shadow) / 0.18)',
        lift: '0 2px 4px rgb(var(--shadow) / 0.08), 0 18px 40px -18px rgb(var(--shadow) / 0.35)',
        glow: '0 0 0 1px rgb(var(--accent) / 0.35), 0 10px 30px -10px rgb(var(--accent) / 0.55)',
      },
      keyframes: {
        'fade-up': { from: { opacity: '0', transform: 'translateY(6px)' }, to: { opacity: '1', transform: 'none' } },
        'scale-in': { from: { opacity: '0', transform: 'scale(0.97)' }, to: { opacity: '1', transform: 'none' } },
        fade: { from: { opacity: '0' }, to: { opacity: '1' } },
        'sheet-in': { from: { opacity: '0', transform: 'translateY(var(--sheet-from, 14px)) scale(0.98)' }, '60%': { opacity: '1' }, to: { opacity: '1', transform: 'none' } },
        pop: { '0%': { opacity: '0', transform: 'scale(0.6)' }, '65%': { opacity: '1', transform: 'scale(1.08)' }, '100%': { opacity: '1', transform: 'none' } },
        hop: { '0%, 100%': { transform: 'none' }, '35%': { transform: 'translateY(-7px) scale(1.12)' }, '70%': { transform: 'translateY(1px) scale(0.97)' } },
        float: { '0%, 100%': { transform: 'translateY(0)' }, '50%': { transform: 'translateY(-6px)' } },
        drift: { from: { transform: 'translateX(-18%)' }, to: { transform: 'translateX(118%)' } },
        twinkle: { '0%, 100%': { opacity: '0.25' }, '50%': { opacity: '1' } },
        flame: { '0%, 100%': { transform: 'scale(1) rotate(-2deg)' }, '50%': { transform: 'scale(1.08, 1.14) rotate(3deg)' } },
        halo: { '0%': { boxShadow: '0 0 0 0 rgb(238 75 122 / 0.45)' }, '100%': { boxShadow: '0 0 0 16px rgb(238 75 122 / 0)' } },
        confetti: { '0%': { transform: 'translate(0, 0) rotate(0) scale(0.4)', opacity: '1' }, '100%': { transform: 'translate(var(--dx), var(--dy)) rotate(var(--rot)) scale(1)', opacity: '0' } },
        reveal: { from: { clipPath: 'circle(0% at 50% 60%)' }, to: { clipPath: 'circle(150% at 50% 60%)' } },
        spinslow: { to: { transform: 'rotate(360deg)' } },
        shimmer: { from: { backgroundPosition: '-200% 0' }, to: { backgroundPosition: '200% 0' } },
        'draw-route': { from: { strokeDashoffset: '1' }, to: { strokeDashoffset: '0' } },
      },
      animation: {
        'fade-up': 'fade-up 280ms cubic-bezier(.2,.7,.2,1) both',
        'scale-in': 'scale-in 200ms cubic-bezier(.2,.7,.2,1) both',
        fade: 'fade 200ms ease-out both',
        sheet: 'sheet-in 420ms cubic-bezier(.2,1.2,.3,1) both',
        pop: 'pop 420ms cubic-bezier(.2,.8,.2,1) both',
        hop: 'hop 460ms ease-out',
        float: 'float 4s ease-in-out infinite',
        drift: 'drift 48s linear infinite',
        twinkle: 'twinkle 2.6s ease-in-out infinite',
        flame: 'flame 1.4s ease-in-out infinite',
        halo: 'halo 1.7s ease-out infinite',
        confetti: 'confetti 1.3s cubic-bezier(.1,.7,.3,1) both',
        reveal: 'reveal 620ms cubic-bezier(.5,0,.2,1) both',
        spinslow: 'spinslow 40s linear infinite',
        shimmer: 'shimmer 1.6s linear infinite',
        'draw-route': 'draw-route 1.4s cubic-bezier(.6,.1,.2,1) both',
      },
    },
  },
  plugins: [],
} satisfies Config;
