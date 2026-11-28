import type { APIRoute } from 'astro';
import { markPaths, markViewBox } from '../components/site-mark';
import { theme } from '../design-system/index.mjs';

export const GET: APIRoute = () => {
  const paths = Object.values(markPaths).map(d => `<path d="${d}"/>`).join('');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${markViewBox}" fill="${theme.seed}">${paths}</svg>`;
  return new Response(svg, { headers: { 'Content-Type': 'image/svg+xml; charset=utf-8' } });
};
