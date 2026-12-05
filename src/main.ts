import './styles.css';
import { renderBinary } from './ui/binary.js';
import { renderDecimal } from './ui/decimal.js';
import { renderOctal } from './ui/octal.js';
import { renderHex } from './ui/hex.js';
import { renderStudio } from './ui/studio.js';
import { clear } from './ui/shared.js';

const root = document.getElementById('module-root')!;
const nav = document.getElementById('module-nav')!;
const themeToggle = document.getElementById('theme-toggle')!;

const modules: Record<string, (r: HTMLElement) => void> = {
  binary: renderBinary,
  decimal: renderDecimal,
  octal: renderOctal,
  hex: renderHex,
  studio: renderStudio,
};

const accents: Record<string, string> = {
  binary: 'var(--binary)', decimal: 'var(--decimal)',
  octal: 'var(--octal)', hex: 'var(--hex)', studio: 'var(--studio)',
};

function show(name: string): void {
  clear(root);
  modules[name](root);
  nav.querySelectorAll('.nav-btn').forEach((b) => {
    b.classList.toggle('active', (b as HTMLElement).dataset.module === name);
  });
  document.documentElement.style.setProperty('--accent', accents[name] ?? 'var(--binary)');
  window.scrollTo({ top: 0 });
}

nav.querySelectorAll('.nav-btn').forEach((b) => {
  b.addEventListener('click', () => show((b as HTMLElement).dataset.module!));
});

themeToggle.addEventListener('click', () => {
  const html = document.documentElement;
  const next = html.dataset.theme === 'dark' ? 'light' : 'dark';
  html.dataset.theme = next;
  try { localStorage.setItem('numera-theme', next); } catch { /* private browsing */ }
});

show('binary');
