import type { CredentialRank, PlayerStats } from "@/hooks/useProfileStats";
import type { LanyardProps } from "./vendor/react-bits/Lanyard";

type BadgeStats = Pick<PlayerStats, "games_played" | "games_won">;

const eye = '<path d="M-21 0Q0-23 21 0Q0 23-21 0Z" fill="none" stroke="currentColor" stroke-width="4"/><circle r="5.5" fill="currentColor"/>';
const sparkle = '<path d="M0-22Q3-3 22 0Q3 3 0 22Q-3 3-22 0Q-3-3 0-22Z" fill="currentColor"/>';

const symbols = {
  orbit: '<circle r="13" fill="none" stroke="currentColor" stroke-width="4"/><circle cx="14" cy="-14" r="4" fill="currentColor"/>',
  victory: sparkle,
  stripes: '<path d="m-18-12 18 11 18-11v8L0 7-18-4zm0 15L0 14 18 3v8L0 22l-18-11z" fill="currentColor"/>',
  shadow: eye,
  clue: '<circle cx="-4" cy="-4" r="12" fill="none" stroke="currentColor" stroke-width="5"/><path d="m6 6 13 13" stroke="currentColor" stroke-width="5" stroke-linecap="round"/>',
  crown: '<path d="m-22-12 12 7L0-21 10-5l12-7-6 26h-32z" fill="currentColor"/><path d="M-16 21h32" stroke="currentColor" stroke-width="4" stroke-linecap="round"/>',
};

interface BadgeDesign {
  title: string;
  detail: string;
  publicDetail?: string;
  level: number;
  symbol: keyof typeof symbols;
  color: string;
  light: string;
  ink: string;
  trim: string;
  metal: NonNullable<LanyardProps["metal"]>;
  finish: NonNullable<LanyardProps["finish"]>;
  foilStrength?: number;
  cornerRadius: number;
  strapWidth: number;
}

const designs = {
  neutral: {
    title: "Credencial de jugador", detail: "Los logros se muestran cuando están disponibles las estadísticas.",
    level: 0, symbol: "orbit", color: "#657e94", light: "#e7edf5", ink: "#22364b", trim: "#b3c5d4",
    metal: "graphite", finish: "matte", cornerRadius: 0.45, strapWidth: 0.57,
  },
  rookie: {
    title: "Debutante", detail: "Gana tu primera partida para desbloquear otro diseño.", publicDetail: "Debutó en CharacterUs.",
    level: 1, symbol: "orbit", color: "#30bfb1", light: "#e6faf3", ink: "#10484a", trim: "#a8ede0",
    metal: "graphite", finish: "matte", cornerRadius: 0.45, strapWidth: 0.58,
  },
  winner: {
    title: "Primera victoria", detail: "Ganaste al menos una partida.", publicDetail: "Ganó al menos una partida.",
    level: 2, symbol: "victory", color: "#ec684f", light: "#fff1d9", ink: "#602c37", trim: "#ffdb76",
    metal: "silver", finish: "glossy", cornerRadius: 0.37, strapWidth: 0.64,
  },
  veteran: {
    title: "Veterano", detail: "Jugaste al menos 25 partidas.", publicDetail: "Jugó al menos 25 partidas.",
    level: 3, symbol: "stripes", color: "#383e8f", light: "#e8ecff", ink: "#18244f", trim: "#b9d4f1",
    metal: "silver", finish: "metallic", cornerRadius: 0.24, strapWidth: 0.69,
  },
  impostor: {
    title: "Impostor experto", detail: "Ganaste al menos 10 partidas como impostor.", publicDetail: "Ganó al menos 10 partidas como impostor.",
    level: 4, symbol: "shadow", color: "#661b47", light: "#ffdeeb", ink: "#2d1228", trim: "#fb7ca3",
    metal: "graphite", finish: "holographic", foilStrength: 0.38, cornerRadius: 0.24, strapWidth: 0.72,
  },
  innocent: {
    title: "Inocente experto", detail: "Ganaste al menos 10 partidas como inocente.", publicDetail: "Ganó al menos 10 partidas como inocente.",
    level: 4, symbol: "clue", color: "#126c75", light: "#dafef5", ink: "#0d343e", trim: "#8cf3df",
    metal: "silver", finish: "holographic", foilStrength: 0.38, cornerRadius: 0.33, strapWidth: 0.72,
  },
  legend: {
    title: "Leyenda", detail: "Ganaste al menos 50 partidas.", publicDetail: "Ganó al menos 50 partidas.",
    level: 5, symbol: "crown", color: "#ce8418", light: "#fff4c7", ink: "#542c0c", trim: "#ffd66b",
    metal: "gold", finish: "holographic", foilStrength: 0.7, cornerRadius: 0.37, strapWidth: 0.78,
  },
} satisfies Record<CredentialRank | "neutral", BadgeDesign>;

export function getBadgeDesign(rank: CredentialRank | "neutral"): BadgeDesign {
  return designs[rank];
}

function svgTexture(width: number, height: number, art: string, scale = 1) {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width * scale}" height="${height * scale}" viewBox="0 0 ${width} ${height}">${art}</svg>`,
  )}`;
}

function escapeXml(value: string) {
  return value.replace(/[&<>"']/g, (char) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&apos;",
  })[char]!);
}

export function badgeStrapTexture({ ink, color, light, trim, symbol, level }: BadgeDesign) {
  return svgTexture(192, 80, `
    <path fill="${level <= 1 ? color : ink}" d="M0 0h192v80H0z"/>
    <path fill="${trim}" d="M0 8h192v${level === 5 ? 9 : 4}H0zm0 57h192v${level === 5 ? 9 : 4}H0z"/>
    ${level >= 3 ? `<path d="M0 22h192M0 58h192" stroke="${light}" stroke-dasharray="4 5" stroke-opacity=".55" stroke-width="2"/>` : ""}
    <g transform="translate(48 40) scale(.8)" color="${level <= 1 ? ink : light}">${eye}</g>
    <g transform="translate(144 40) scale(.8)" color="${level <= 1 ? ink : trim}">${symbols[symbol]}</g>
  `, 2);
}

const scenes: Record<BadgeDesign["symbol"], string> = {
  orbit: `
    <circle cx="320" cy="406" r="150" fill="var(--light)" opacity=".7"/>
    <circle cx="453" cy="287" r="16" fill="none" stroke="var(--light)" stroke-width="4"/>
    <circle cx="158" cy="450" r="11" fill="var(--trim)"/>
  `,
  victory: `
    <path d="M0 459 640 234v83L0 542z" fill="var(--trim)" opacity=".66"/>
    <circle cx="320" cy="414" r="170" fill="var(--trim)" stroke="var(--light)" stroke-width="8"/>
    <circle cx="320" cy="414" r="150" fill="var(--light)" stroke="var(--ink)" stroke-opacity=".24" stroke-width="3" stroke-dasharray="6 8"/>
    <g transform="translate(135 315)" color="var(--light)">${sparkle}</g>
    <g transform="translate(504 475) scale(.78)" color="var(--trim)">${sparkle}</g>
  `,
  stripes: `
    <path d="M170 244h300l80 83v157l-81 81H169l-79-81V327Z" fill="url(#brushed)" stroke="var(--trim)" stroke-width="5"/>
    <path d="M182 269h275l67 68v135l-65 67H181l-65-67V338Z" fill="none" stroke="var(--light)" stroke-width="2"/>
    <path d="M45 380h115m320 0h115M45 414h86m378 0h86M45 449h115m320 0h115" stroke="var(--trim)" stroke-width="5" stroke-linecap="round" opacity=".8"/>
  `,
  shadow: `
    <path d="M40 475 480 155h125L40 550zM124 593l483-295v59L210 590z" fill="var(--ink)" opacity=".75"/>
    <path d="M56 430Q320 175 584 430Q320 622 56 430Z" fill="url(#foil)" stroke="var(--trim)" stroke-width="5"/>
    <path d="M80 430Q320 214 560 430Q320 596 80 430Z" fill="var(--light)" opacity=".56"/>
    <g transform="translate(496 285) scale(1.2)" color="var(--trim)">${eye}</g>
  `,
  clue: `
    <path d="M60 321q216-177 520 85M51 478q244 150 536-31" fill="none" stroke="url(#foil)" stroke-width="6" stroke-dasharray="17 8"/>
    <circle cx="320" cy="407" r="171" fill="url(#foil)"/>
    <circle cx="320" cy="407" r="149" fill="var(--light)" stroke="var(--ink)" stroke-width="5"/>
    <circle cx="320" cy="407" r="184" fill="none" stroke="var(--trim)" stroke-width="2" stroke-dasharray="3 10"/>
    <g transform="translate(505 295) scale(1.25)" color="var(--trim)">${symbols.clue}</g>
  `,
  crown: `
    <path d="M320 181 575 405 320 620 65 405Z" fill="url(#metal)" stroke="var(--ink)" stroke-width="5"/>
    <path d="M320 203 552 405 320 600 88 405Z" fill="url(#foil)" opacity=".84"/>
    <circle cx="320" cy="408" r="164" fill="url(#metal)" stroke="var(--ink)" stroke-width="5"/>
    <circle cx="320" cy="408" r="146" fill="var(--light)" stroke="#a85c1b" stroke-width="3"/>
    <circle cx="320" cy="408" r="135" fill="none" stroke="#cf8b2c" stroke-opacity=".75" stroke-width="2" stroke-dasharray="3 8"/>
    <path d="M145 517Q107 477 114 427m382 90q38-40 31-90" fill="none" stroke="var(--ink)" stroke-width="5"/>
    <path d="M139 505q-33-2-39-32 33 5 39 32zm-18-26q-27-9-25-36 25 11 25 36zm-9-26q-21-12-13-35 17 10 13 35zm389 52q33-2 39-32-33 5-39 32zm18-26q27-9 25-36-25 11-25 36zm9-26q21-12 13-35-17 10-13 35z" fill="var(--light)" stroke="var(--ink)" stroke-width="2"/>
    <g transform="translate(320 227) scale(1.45)" color="var(--ink)">${symbols.crown}</g>
    <path d="m320 211 6 8-6 8-6-8z" fill="#5ce0cf"/>
    <g transform="translate(118 312) scale(1.25)" color="var(--light)">${sparkle}</g>
    <g transform="translate(516 505) scale(1.25)" color="var(--light)">${sparkle}</g>
  `,
};

function badgeFrame(level: number) {
  if (level <= 1) return '<rect x="22" y="22" width="596" height="856" rx="44" stroke="var(--trim)" stroke-width="3" opacity=".68"/>';
  if (level === 2) return '<rect x="22" y="22" width="596" height="856" rx="40" stroke="var(--trim)" stroke-width="6"/><rect x="35" y="35" width="570" height="830" rx="32" stroke="var(--light)" stroke-width="2" stroke-dasharray="7 8" opacity=".65"/>';

  const outer = "M64 23h512l41 44v766l-41 44H64l-41-44V67Z";
  const inner = "M76 40h488l36 38v744l-36 38H76l-36-38V78Z";
  return `
    <path d="${outer}" stroke="url(#${level === 4 ? "foil" : "metal"})" stroke-width="${level === 5 ? 10 : 7}"/>
    <path d="${inner}" stroke="var(--trim)" stroke-width="2.5" opacity=".9"/>
    ${level === 3 ? "" : `<path d="M62 91V65h49m418 0h49v26M62 808v27h49m418 0h49v-27" stroke="var(--trim)" stroke-width="5"/>
      <path d="m320 45 12 12-12 12-12-12zm-170 788 7 7-7 7-7-7zm340 0 7 7-7 7-7-7z" fill="var(--trim)"/>`}
  `;
}

export function badgeTexture(
  design: BadgeDesign,
  username: string,
  { stats, portrait }: { stats?: BadgeStats | null; portrait?: string } = {},
) {
  const { color, light, ink, trim, level, symbol, title } = design;
  const safeHandle = escapeXml(`@${username}`);
  const handleWidth = [...username].length > 17 ? 'textLength="498" lengthAdjust="spacingAndGlyphs"' : "";
  const isFront = stats === undefined;
  const caption = level === 4 ? light : ink;
  const front = `
    <ellipse cx="320" cy="545" rx="140" ry="15" fill="${ink}" opacity=".18"/>
    ${portrait
      ? `<image href="${escapeXml(portrait)}" x="132" y="243" width="376" height="333"/>`
      : `<g transform="translate(320 409) scale(4.5)" color="${ink}">${symbols[symbol]}</g>`}
  `;
  const back = `
    <rect x="52" y="296" width="536" height="224" rx="27" fill="${light}" stroke="${trim}" stroke-width="5"/>
    <path d="M320 323v170" stroke="${ink}" stroke-opacity=".25" stroke-width="3" stroke-dasharray="7 9"/>
    <g fill="${ink}" font-size="61" font-weight="800">
      <text x="181" y="398">${stats?.games_played ?? "—"}</text>
      <text x="459" y="398">${stats?.games_won ?? "—"}</text>
    </g>
    <g fill="${ink}" font-size="29" font-weight="700" letter-spacing="1.5">
      <text x="181" y="459">JUGADAS</text>
      <text x="459" y="459">VICTORIAS</text>
    </g>
  `;
  const pips = Array.from({ length: level }, (_, index) =>
    `<g transform="translate(${320 + (index - (level - 1) / 2) * 33} 802) scale(.42)" color="${level === 4 ? trim : ink}">${sparkle}</g>`,
  ).join("");

  return svgTexture(640, 900, `
    <defs>
      <linearGradient id="metal" x2="75%" y2="100%">
        <stop stop-color="${trim}"/><stop offset=".27" stop-color="${light}"/><stop offset=".55" stop-color="${trim}"/><stop offset=".81" stop-color="${light}"/><stop offset="1" stop-color="${trim}"/>
      </linearGradient>
      <linearGradient id="foil" x2="90%" y2="100%">
        <stop stop-color="${trim}"/><stop offset=".25" stop-color="#9af6ed"/><stop offset=".48" stop-color="#b6a7fd"/><stop offset=".72" stop-color="#ffa1d0"/><stop offset="1" stop-color="${trim}"/>
      </linearGradient>
      <linearGradient id="brushed" x2="0" y2="100%">
        <stop stop-color="${ink}"/><stop offset=".48" stop-color="#a8bce0"/><stop offset=".55" stop-color="${color}"/><stop offset="1" stop-color="${ink}"/>
      </linearGradient>
      <radialGradient id="stage">
        <stop stop-color="${level >= 4 ? trim : color}"/><stop offset="1" stop-color="${color}"/>
      </radialGradient>
      <linearGradient id="gold-leaf" x2="90%" y2="100%">
        <stop stop-color="#fff5bd"/><stop offset=".37" stop-color="#efb74c"/><stop offset=".63" stop-color="#ffe78f"/><stop offset="1" stop-color="#bd7216"/>
      </linearGradient>
    </defs>
    <g style="--ink:${ink};--trim:${trim};--light:${light}">
      <path fill="url(#${level === 5 ? "gold-leaf" : "stage"})" d="M0 0h640v900H0z"/>
      <path fill="${ink}" d="M0 0h640v75Q456 103 273 80 103 58 0 99z"/>
      <path fill="url(#${level >= 4 ? "foil" : "metal"})" d="M0 608q159-54 342-24t298-27v343H0z"/>
      <path fill="${level === 4 ? ink : light}" d="M0 624q159-54 342-24t298-27v327H0z"/>
      <g fill="none">${badgeFrame(level)}</g>
      ${scenes[symbol]}
      <rect x="125" y="111" width="390" height="69" rx="34.5" fill="${ink}"/>
      <g transform="translate(168 146)" color="${light}">${eye}</g>
      <g font-family="ui-rounded,'Trebuchet MS',system-ui,sans-serif" text-anchor="middle">
        <text x="351" y="158" fill="#fff" font-size="43" font-weight="800">Character<tspan fill="${trim}">Us</tspan></text>
        ${isFront ? front : back}
        <text x="320" y="698" fill="${caption}" font-size="${title.length > 16 ? 54 : 60}" font-weight="800">${title}</text>
        <text x="320" y="756" fill="${caption}" font-size="41" font-weight="700" ${handleWidth}>${safeHandle}</text>
        ${pips}
        ${isFront ? `<text x="320" y="843" fill="${caption}" font-size="29" font-weight="750" letter-spacing="2.5">${level ? `NIVEL ${level}` : "CREDENCIAL DE JUGADOR"}</text>` : ""}
      </g>
    </g>
  `, 1.6);
}
