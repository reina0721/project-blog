import design from '../../config/design.ts';
import { theme, typography } from '../index.mjs';

const { palette, fontSizePx } = design.article.diagram;
const seed = palette === 'theme' ? theme.seed : palette;

// Mermaid 在生成 SVG 时就需要计算颜色。
function mix(foreground, background, weight) {
  const channels = hex => {
    const rgb = hex.slice(1);
    const expanded = rgb.length === 3 ? [...rgb].map(c => c + c).join('') : rgb;
    if (!/^[\da-f]{6}$/i.test(expanded)) throw new Error(`Expected a hex theme color, received ${hex}`);
    return expanded.match(/../g).map(pair => parseInt(pair, 16));
  };
  const base = channels(background);
  return '#' + channels(foreground).map((channel, i) =>
    Math.round(channel * weight + base[i] * (1 - weight)).toString(16).padStart(2, '0')
  ).join('');
}

const accent = mix(seed, theme.accentShade, theme.accentSeedPercent / 100);
const tint = amount => mix(seed, theme.surface, amount);
const roles = {
  infrastructure: { fill: tint(.1), stroke: tint(.8), text: theme.ink, width: 1.25 },
  runtime: { fill: tint(.2), stroke: mix(accent, seed, .35), text: theme.ink, width: 1.5 },
  interaction: { fill: tint(.42), stroke: accent, text: theme.ink, width: 1.75 },
  cognition: { fill: accent, stroke: theme.accentShade, text: theme.surface, width: 2 },
};

export const mermaidTheme = {
  theme: 'base',
  look: 'classic',
  layout: 'dagre',
  htmlLabels: false,
  themeVariables: {
    background: theme.surface,
    fontFamily: typography.sans,
    fontSize: `${fontSizePx}px`,
    primaryColor: tint(.12),
    primaryBorderColor: seed,
    primaryTextColor: theme.ink,
    secondaryColor: tint(.28),
    tertiaryColor: theme.paper,
    lineColor: theme.muted,
    edgeLabelBackground: theme.surface,
  },
  flowchart: {
    useMaxWidth: false, diagramPadding: 16, padding: 14, nodeSpacing: 22,
    rankSpacing: 36, wrappingWidth: 310, curve: 'linear',
  },
  themeCSS: `
    .node rect.label-container { rx: 7px; ry: 7px; }
    .node text > tspan:first-child > tspan { font-weight: 700; }
    .edge-thickness-normal { stroke-width: 1.25px; }
    .edge-thickness-thick { stroke-width: 2.5px; stroke: ${accent}; }
    ${Object.entries(roles).map(([name, role]) => `
      .node.${name} rect { fill: ${role.fill}; stroke: ${role.stroke}; stroke-width: ${role.width}px; }
      .node.${name} .label text, .node.${name} .label tspan { fill: ${role.text}; }
    `).join('\n')}
  `,
};
