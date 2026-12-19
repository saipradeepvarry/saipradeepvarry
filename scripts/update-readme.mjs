import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const README_PATH = path.join(ROOT, 'README.md');
const CONFIG_PATH = path.join(ROOT, 'featured-projects.json');
const ASSETS_DIR = path.join(ROOT, 'assets');
const CARDS_DIR = path.join(ASSETS_DIR, 'project-cards');
const STATS_SVG_PATH = path.join(ASSETS_DIR, 'stats-dashboard.svg');
const EXPERIENCE_SVG_PATH = path.join(ASSETS_DIR, 'experience-timeline.svg');
const CONTRIB_3D_DARK = path.join(ROOT, 'profile-3d-contrib', 'profile-night-rainbow.svg');
const CONTRIB_3D_LIGHT = path.join(ROOT, 'profile-3d-contrib', 'profile-season-animate.svg');

const LANG_COLORS = {
  JavaScript: '#FACC15',
  TypeScript: '#38BDF8',
  Python: '#4ADE80',
  HTML: '#FB923C',
  CSS: '#A78BFA',
  SCSS: '#F472B6',
  Java: '#F87171',
  C: '#94A3B8',
  'C++': '#F472B6',
  'C#': '#34D399',
  Go: '#22D3EE',
  Rust: '#FB923C',
  PHP: '#818CF8',
  Ruby: '#FB7185',
  Shell: '#4ADE80',
  'Jupyter Notebook': '#F97316',
  Vue: '#34D399',
  Dart: '#38BDF8',
  Kotlin: '#A855F7',
  Swift: '#FB923C',
  SQL: '#38BDF8',
  EJS: '#C084FC',
  Default: '#00D4FF',
};

function escapeXml(value = '') {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function escapeMd(value = '') {
  return String(value).replace(/\|/g, '\\|').replace(/\r?\n/g, ' ').trim();
}

function safeSlug(name) {
  return (
    String(name)
      .toLowerCase()
      .replace(/[^a-z0-9-_]/g, '-')
      .replace(/-+/g, '-')
      .replace(/^-|-$/g, '') || 'repo'
  );
}

function getLangColor(lang) {
  return LANG_COLORS[lang] || LANG_COLORS.Default;
}

function truncateClean(text, maxChars = 72) {
  const clean = String(text || 'Explore repository').replace(/\s+/g, ' ').trim();
  if (clean.length <= maxChars) return clean;
  const sliced = clean.slice(0, maxChars);
  const lastSpace = sliced.lastIndexOf(' ');
  return (lastSpace > 24 ? sliced.slice(0, lastSpace) : sliced).trimEnd() + '…';
}

function wrapText(text, maxChars = 42, maxLines = 2) {
  const clean = (text || 'Explore the source code, architecture, and updates.').replace(/\s+/g, ' ').trim();
  const words = clean.split(' ');
  const lines = [];
  let current = '';

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (candidate.length <= maxChars) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      current = word.length > maxChars ? word.slice(0, maxChars - 1) + '…' : word;
      if (lines.length === maxLines) break;
    }
  }
  if (current && lines.length < maxLines) lines.push(current);

  if (lines.length === maxLines) {
    const joined = lines.join(' ');
    if (joined.length < clean.length - 1 && !lines[maxLines - 1].endsWith('…')) {
      lines[maxLines - 1] = lines[maxLines - 1].slice(0, Math.max(0, maxChars - 1)).trimEnd() + '…';
    }
  }
  return lines;
}

function formatDate(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('en-US', { month: 'short', year: 'numeric', timeZone: 'UTC' });
}

function formatShortDate(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
}

function isNewRepo(createdAt, days = 30) {
  if (!createdAt) return false;
  const diffMs = Date.now() - new Date(createdAt).getTime();
  return diffMs >= 0 && diffMs <= days * 24 * 60 * 60 * 1000;
}

/**
 * Exact calendar-aware employment duration in IST (UTC+05:30).
 * Returns { years, months, days, label, shortLabel, totalDays, asOf }.
 */
function calculateDuration(startIso, nowDate = new Date()) {
  const [sy, sm, sd] = String(startIso).split('-').map(Number);
  // Shift current moment to IST (UTC+5:30) so daily flip matches India date
  const istMs = nowDate.getTime() + (5 * 60 + 30) * 60 * 1000;
  const istNow = new Date(istMs);
  const ny = istNow.getUTCFullYear();
  const nm = istNow.getUTCMonth() + 1;
  const nd = istNow.getUTCDate();

  const asOf = `${ny}-${String(nm).padStart(2, '0')}-${String(nd).padStart(2, '0')}`;
  const startUTC = Date.UTC(sy, sm - 1, sd);
  const nowUTC = Date.UTC(ny, nm - 1, nd);

  if (nowUTC < startUTC) {
    return {
      years: 0,
      months: 0,
      days: 0,
      totalDays: 0,
      label: 'Starting soon',
      shortLabel: 'Upcoming',
      asOf,
    };
  }

  let years = ny - sy;
  let months = nm - sm;
  let days = nd - sd;

  if (days < 0) {
    months -= 1;
    // Days in previous month relative to (ny, nm)
    const prevMonthDays = new Date(Date.UTC(ny, nm - 1, 0)).getUTCDate();
    days += prevMonthDays;
  }
  if (months < 0) {
    years -= 1;
    months += 12;
  }

  const totalDays = Math.floor((nowUTC - startUTC) / 86400000);
  const plural = (n, unit) => `${n} ${unit}${n === 1 ? '' : 's'}`;
  const label = `${plural(years, 'year')}, ${plural(months, 'month')}, ${plural(days, 'day')}`;
  const shortLabel = `${years}y · ${months}m · ${days}d`;

  return { years, months, days, totalDays, label, shortLabel, asOf };
}

function generateExperienceTimelineSvg(employment, duration) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 980 416" width="980" height="416" role="img" aria-label="Career Experience Timeline for Sai Pradeep Varry">
  <defs>
    <linearGradient id="ex-bg" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#060B1A"/>
      <stop offset="100%" stop-color="#0F172A"/>
    </linearGradient>
    <linearGradient id="ex-rail" x1="0%" y1="0%" x2="0%" y2="100%">
      <stop offset="0%" stop-color="#00D4FF"/>
      <stop offset="55%" stop-color="#3B82F6"/>
      <stop offset="100%" stop-color="#8B5CF6"/>
    </linearGradient>
    <linearGradient id="ex-card-border" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#00D4FF" stop-opacity="0.78"/>
      <stop offset="55%" stop-color="#3B82F6" stop-opacity="0.45"/>
      <stop offset="100%" stop-color="#8B5CF6" stop-opacity="0.6"/>
    </linearGradient>
    <filter id="ex-glow" x="-40%" y="-40%" width="180%" height="180%">
      <feGaussianBlur stdDeviation="3.5" result="b"/>
      <feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge>
    </filter>
    <style>
      .ex-co { font-family: 'Segoe UI', -apple-system, Roboto, sans-serif; font-weight: 800; font-size: 19px; }
      .ex-role { font-family: 'Segoe UI', -apple-system, Roboto, sans-serif; font-weight: 600; font-size: 14px; }
      .ex-body { font-family: 'Segoe UI', -apple-system, Roboto, sans-serif; font-size: 12.6px; }
      .ex-mono { font-family: 'JetBrains Mono', 'Cascadia Code', Consolas, monospace; font-size: 11px; font-weight: 600; }
    </style>
  </defs>

  <!-- Vertical Animated Connecting Line -->
  <line x1="48" y1="42" x2="48" y2="374" stroke="#1E293B" stroke-width="4" stroke-linecap="round"/>
  <line x1="48" y1="42" x2="48" y2="374" stroke="url(#ex-rail)" stroke-width="2.4" stroke-linecap="round"/>
  <circle cx="48" cy="42" r="4.5" fill="#E0F2FE" filter="url(#ex-glow)">
    <animate attributeName="cy" values="42;374;42" dur="7.5s" repeatCount="indefinite"/>
  </circle>

  <!-- Node 1: TriNet -->
  <circle cx="48" cy="56" r="14" fill="#070C1B" stroke="#00D4FF" stroke-width="2.2">
    <animate attributeName="r" values="13;16;13" dur="2.8s" repeatCount="indefinite"/>
  </circle>
  <circle cx="48" cy="56" r="5.5" fill="#22C55E"/>

  <!-- Card 1: TriNet Global Technology Centre India -->
  <g transform="translate(86, 16)">
    <rect x="6" y="6" width="874" height="232" rx="16" fill="#00D4FF" fill-opacity="0.06"/>
    <rect x="0" y="0" width="876" height="232" rx="16" fill="url(#ex-bg)" stroke="url(#ex-card-border)" stroke-width="1.5"/>

    <!-- Top Strip -->
    <text x="28" y="38" fill="#F8FAFC" class="ex-co">${escapeXml(employment.company)}</text>
    <text x="28" y="62" fill="#7DD3FC" class="ex-role">${escapeXml(employment.role)}</text>

    <!-- Status + Duration Pill -->
    <g transform="translate(570, 20)">
      <rect width="278" height="52" rx="12" fill="#0B1328" stroke="#22C55E" stroke-opacity="0.5" stroke-width="1"/>
      <circle cx="18" cy="19" r="3.6" fill="#22C55E">
        <animate attributeName="opacity" values="1;0.35;1" dur="2.2s" repeatCount="indefinite"/>
      </circle>
      <text x="30" y="23" fill="#86EFAC" class="ex-mono">CURRENT · 27 APR 2026 – PRESENT</text>
      <text x="18" y="42" fill="#E2E8F0" class="ex-mono">Tenure: ${escapeXml(duration.label)}</text>
    </g>

    <line x1="28" y1="84" x2="848" y2="84" stroke="#1E293B" stroke-width="1"/>

    <!-- Domain & Location Tags -->
    <g transform="translate(28, 106)" class="ex-mono">
      <rect x="0" y="-12" width="224" height="22" rx="11" fill="#00D4FF" fill-opacity="0.12" stroke="#00D4FF" stroke-opacity="0.4"/>
      <text x="112" y="3" text-anchor="middle" fill="#7DD3FC">RETIREMENT SERVICES &amp; BENEFITS</text>

      <rect x="236" y="-12" width="212" height="22" rx="11" fill="#3B82F6" fill-opacity="0.12" stroke="#3B82F6" stroke-opacity="0.4"/>
      <text x="342" y="3" text-anchor="middle" fill="#93C5FD">HYDERABAD, TELANGANA, IN</text>

      <rect x="460" y="-12" width="174" height="22" rx="11" fill="#8B5CF6" fill-opacity="0.14" stroke="#8B5CF6" stroke-opacity="0.4"/>
      <text x="547" y="3" text-anchor="middle" fill="#C4B5FD">SALESFORCE WORKFLOWS</text>
    </g>

    <!-- Verified Responsibilities (2 Columns) -->
    <g transform="translate(28, 144)" class="ex-body" fill="#CBD5E1">
      <circle cx="5" cy="-4" r="2.6" fill="#00D4FF"/>
      <text x="16" y="0">Business process &amp; customer support operations</text>

      <circle cx="5" cy="22" r="2.6" fill="#00D4FF"/>
      <text x="16" y="26">Salesforce-based case management &amp; tracking</text>

      <circle cx="5" cy="48" r="2.6" fill="#00D4FF"/>
      <text x="16" y="52">Benefits administration workflows</text>

      <circle cx="430" cy="-4" r="2.6" fill="#8B5CF6"/>
      <text x="441" y="0">401(k) &amp; retirement-related process exposure</text>

      <circle cx="430" cy="22" r="2.6" fill="#8B5CF6"/>
      <text x="441" y="26">Data analysis, operational accuracy &amp; documentation</text>

      <circle cx="430" cy="48" r="2.6" fill="#8B5CF6"/>
      <text x="441" y="52">Cross-team collaboration &amp; problem-solving</text>
    </g>

    <text x="848" y="216" text-anchor="end" fill="#64748B" class="ex-mono" font-size="9.5">Auto-updated daily · As of ${escapeXml(duration.asOf)} (IST)</text>
  </g>

  <!-- Node 2: Explorers Company -->
  <circle cx="48" cy="316" r="12" fill="#070C1B" stroke="#8B5CF6" stroke-width="2"/>
  <circle cx="48" cy="316" r="4.5" fill="#A78BFA"/>

  <!-- Card 2: Explorers Company Pvt. Ltd. -->
  <g transform="translate(86, 270)">
    <rect x="0" y="0" width="876" height="128" rx="16" fill="url(#ex-bg)" stroke="#8B5CF6" stroke-opacity="0.45" stroke-width="1.3"/>
    <text x="28" y="38" fill="#F8FAFC" class="ex-co" font-size="17.5">Explorers Company Pvt. Ltd.</text>
    <text x="28" y="61" fill="#C4B5FD" class="ex-role">Frontend Developer Intern</text>
    <rect x="708" y="24" width="140" height="24" rx="12" fill="#8B5CF6" fill-opacity="0.14" stroke="#8B5CF6" stroke-opacity="0.42"/>
    <text x="778" y="40" text-anchor="middle" fill="#D8B4FE" class="ex-mono">INTERNSHIP</text>

    <line x1="28" y1="76" x2="848" y2="76" stroke="#1E293B" stroke-width="1"/>
    <g transform="translate(28, 102)" class="ex-body" fill="#CBD5E1">
      <circle cx="5" cy="-4" r="2.6" fill="#8B5CF6"/>
      <text x="16" y="0">Contributed to responsive frontend web development and user interface implementation.</text>
    </g>
  </g>
</svg>
`;
}

async function fileExists(filePath) {
  try {
    await fs.access(filePath);
    return true;
  } catch {
    return false;
  }
}

async function githubFetch(url, token) {
  const headers = {
    Accept: 'application/vnd.github+json',
    'User-Agent': 'saipradeepvarry-profile-updater',
    'X-GitHub-Api-Version': '2022-11-28',
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  const res = await fetch(url, { headers });
  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(`GitHub API ${res.status} for ${url}: ${text.slice(0, 200)}`);
  }
  return res.json();
}

async function fetchAllRepos(username, token) {
  const repos = [];
  for (let page = 1; page <= 5; page += 1) {
    const batch = await githubFetch(
      `https://api.github.com/users/${encodeURIComponent(username)}/repos?per_page=100&sort=pushed&type=owner&page=${page}`,
      token
    );
    if (!Array.isArray(batch) || batch.length === 0) break;
    repos.push(...batch);
    if (batch.length < 100) break;
  }
  return repos;
}

function generateProjectCardSvg(repo, index, newRepoDays) {
  const uid = `pc${index}`;
  const lang = repo.language || 'Code';
  const color = getLangColor(lang);
  const title = repo.name.length > 28 ? repo.name.slice(0, 27) + '…' : repo.name;
  const lines = wrapText(repo.description, 44, 2);
  const isNew = isNewRepo(repo.created_at, newRepoDays);
  const hasLive = Boolean(repo.homepage && /^https?:\/\//i.test(repo.homepage));
  const badgeText = isNew ? 'NEW' : hasLive ? 'LIVE' : 'REPO';
  const badgeColor = isNew ? '#22C55E' : hasLive ? '#00D4FF' : '#8B5CF6';
  const stars = Number(repo.stargazers_count || 0);
  const forks = Number(repo.forks_count || 0);
  const updated = formatDate(repo.pushed_at || repo.updated_at);
  const topicText =
    Array.isArray(repo.topics) && repo.topics.length > 0
      ? repo.topics.slice(0, 2).map((t) => `#${t}`).join('  ')
      : '';

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 460 176" width="460" height="176" role="img" aria-label="${escapeXml(repo.name)}">
  <defs>
    <linearGradient id="${uid}-bg" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#070C1B"/>
      <stop offset="100%" stop-color="#0F172A"/>
    </linearGradient>
    <linearGradient id="${uid}-border" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="${color}" stop-opacity="0.85"/>
      <stop offset="55%" stop-color="#3B82F6" stop-opacity="0.45"/>
      <stop offset="100%" stop-color="#8B5CF6" stop-opacity="0.68"/>
    </linearGradient>
    <radialGradient id="${uid}-glow" cx="90%" cy="15%" r="55%">
      <stop offset="0%" stop-color="${color}" stop-opacity="0.22"/>
      <stop offset="100%" stop-color="${color}" stop-opacity="0"/>
    </radialGradient>
    <clipPath id="${uid}-clip">
      <rect x="6" y="6" width="444" height="160" rx="14"/>
    </clipPath>
    <style>
      .${uid}-title { font-family: 'Segoe UI', -apple-system, Roboto, sans-serif; font-weight: 700; font-size: 16px; }
      .${uid}-desc { font-family: 'Segoe UI', -apple-system, Roboto, sans-serif; font-size: 12.2px; }
      .${uid}-meta { font-family: 'JetBrains Mono', 'Cascadia Code', Consolas, monospace; font-size: 11px; }
    </style>
  </defs>

  <rect x="12" y="12" width="442" height="158" rx="14" fill="${color}" fill-opacity="0.08" stroke="${color}" stroke-opacity="0.22"/>

  <g clip-path="url(#${uid}-clip)">
    <rect x="6" y="6" width="444" height="160" rx="14" fill="url(#${uid}-bg)"/>
    <rect x="6" y="6" width="444" height="160" rx="14" fill="url(#${uid}-glow)"/>
    <rect x="6" y="6" width="444" height="3" fill="url(#${uid}-border)"/>

    <g transform="translate(384, 30)">
      <rect x="-4" y="-11" width="54" height="20" rx="10" fill="${badgeColor}" fill-opacity="0.16" stroke="${badgeColor}" stroke-opacity="0.65" stroke-width="1"/>
      <text x="23" y="2.8" text-anchor="middle" fill="${badgeColor}" class="${uid}-meta" font-size="9.5" font-weight="700">${badgeText}</text>
    </g>

    <text x="26" y="39" fill="#F8FAFC" class="${uid}-title">${escapeXml(title)}</text>
    <text x="26" y="68" fill="#CBD5E1" class="${uid}-desc">${escapeXml(lines[0] || '')}</text>
    <text x="26" y="86" fill="#94A3B8" class="${uid}-desc">${escapeXml(lines[1] || '')}</text>
    ${topicText ? `<text x="26" y="110" fill="${color}" fill-opacity="0.88" class="${uid}-meta" font-size="10.5">${escapeXml(topicText)}</text>` : ''}

    <line x1="26" y1="126" x2="430" y2="126" stroke="#1E293B" stroke-width="1"/>

    <g transform="translate(26, 148)" class="${uid}-meta">
      <circle cx="5" cy="-4" r="4.5" fill="${color}"/>
      <text x="16" y="0" fill="#E2E8F0">${escapeXml(lang)}</text>
      <text x="135" y="0" fill="#FACC15">★ ${stars}</text>
      <text x="195" y="0" fill="#A78BFA">⑂ ${forks}</text>
      <text x="255" y="0" fill="#64748B">↻ ${escapeXml(updated)}</text>
    </g>
  </g>

  <rect x="6" y="6" width="444" height="160" rx="14" fill="none" stroke="url(#${uid}-border)" stroke-width="1.3"/>
</svg>
`;
}

function generateStatsDashboardSvg({ username, publicRepos, followers, following, totalStars, totalForks, topLanguages, syncedAt }) {
  const maxCount = Math.max(1, ...topLanguages.map((l) => l.count));
  const totalLangRepos = Math.max(1, topLanguages.reduce((sum, l) => sum + l.count, 0));

  const langBars = topLanguages
    .slice(0, 6)
    .map((item, idx) => {
      const y = 186 + idx * 30;
      const pct = Math.round((item.count / totalLangRepos) * 100);
      const targetWidth = Math.max(24, Math.round((item.count / maxCount) * 610));
      const color = getLangColor(item.lang);
      return `
      <g transform="translate(40, ${y})">
        <circle cx="5" cy="-4" r="4.5" fill="${color}"/>
        <text x="18" y="0" fill="#E2E8F0" class="st-label">${escapeXml(item.lang)}</text>
        <rect x="170" y="-11" width="610" height="11" rx="5.5" fill="#1E293B"/>
        <rect x="170" y="-11" width="${targetWidth}" height="11" rx="5.5" fill="${color}" fill-opacity="0.9">
          <animate attributeName="width" from="0" to="${targetWidth}" dur="1.1s" begin="${idx * 0.1}s" fill="freeze"/>
        </rect>
        <text x="796" y="0" fill="#94A3B8" class="st-mono">${pct}% (${item.count})</text>
      </g>`;
    })
    .join('\n');

  const kpis = [
    { label: 'PUBLIC REPOS', value: publicRepos, color: '#00D4FF', x: 40 },
    { label: 'FOLLOWERS', value: followers, color: '#38BDF8', x: 218 },
    { label: 'FOLLOWING', value: following, color: '#60A5FA', x: 396 },
    { label: 'TOTAL STARS', value: totalStars, color: '#FACC15', x: 574 },
    { label: 'TOTAL FORKS', value: totalForks, color: '#A78BFA', x: 752 },
  ];

  const kpiSvg = kpis
    .map(
      (k) => `
    <g transform="translate(${k.x}, 68)">
      <rect x="0" y="0" width="166" height="74" rx="12" fill="#0B1328" stroke="${k.color}" stroke-opacity="0.5" stroke-width="1.1"/>
      <text x="16" y="27" fill="#94A3B8" class="st-kpi-label">${k.label}</text>
      <text x="16" y="58" fill="${k.color}" class="st-kpi-val">${escapeXml(String(k.value))}</text>
    </g>`
    )
    .join('\n');

  const emptyLangNotice =
    topLanguages.length === 0
      ? `<text x="480" y="256" text-anchor="middle" fill="#64748B" class="st-mono">Language stats populate automatically when synced via GitHub Actions.</text>`
      : '';

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 960 380" width="960" height="380" role="img" aria-label="${escapeXml(username)} live GitHub statistics">
  <defs>
    <linearGradient id="st-bg" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#060B1A"/>
      <stop offset="100%" stop-color="#0F172A"/>
    </linearGradient>
    <linearGradient id="st-border" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#00D4FF" stop-opacity="0.72"/>
      <stop offset="50%" stop-color="#3B82F6" stop-opacity="0.48"/>
      <stop offset="100%" stop-color="#8B5CF6" stop-opacity="0.72"/>
    </linearGradient>
    <style>
      .st-title { font-family: 'Segoe UI', -apple-system, Roboto, sans-serif; font-weight: 800; font-size: 18px; }
      .st-sub { font-family: 'JetBrains Mono', 'Cascadia Code', Consolas, monospace; font-size: 10.5px; }
      .st-kpi-label { font-family: 'JetBrains Mono', 'Cascadia Code', Consolas, monospace; font-size: 10px; letter-spacing: 0.7px; }
      .st-kpi-val { font-family: 'Segoe UI', -apple-system, Roboto, sans-serif; font-weight: 800; font-size: 28px; }
      .st-label { font-family: 'Segoe UI', -apple-system, Roboto, sans-serif; font-weight: 600; font-size: 12.8px; }
      .st-mono { font-family: 'JetBrains Mono', 'Cascadia Code', Consolas, monospace; font-size: 11px; }
    </style>
  </defs>

  <rect x="12" y="12" width="940" height="360" rx="18" fill="#3B82F6" fill-opacity="0.08"/>
  <rect x="6" y="6" width="944" height="364" rx="18" fill="url(#st-bg)" stroke="url(#st-border)" stroke-width="1.5"/>

  <text x="40" y="44" fill="#F8FAFC" class="st-title">GitHub API Telemetry — <tspan fill="#00D4FF">@${escapeXml(username)}</tspan></text>
  <rect x="708" y="25" width="210" height="24" rx="12" fill="#0B1328" stroke="#22C55E" stroke-opacity="0.55" stroke-width="1"/>
  <circle cx="722" cy="37" r="3.4" fill="#22C55E">
    <animate attributeName="opacity" values="1;0.3;1" dur="2s" repeatCount="indefinite"/>
  </circle>
  <text x="819" y="40.5" text-anchor="middle" fill="#86EFAC" class="st-sub">${escapeXml(syncedAt)}</text>

  ${kpiSvg}

  <text x="40" y="164" fill="#94A3B8" class="st-kpi-label">MOST-USED LANGUAGES ACROSS PUBLIC REPOSITORIES</text>
  <line x1="40" y1="170" x2="918" y2="170" stroke="#1E293B" stroke-width="1"/>

  ${langBars}
  ${emptyLangNotice}
</svg>
`;
}

function formatActivityLine(event) {
  const repoName = event.repo?.name || '';
  const repoUrl = repoName ? `https://github.com/${repoName}` : 'https://github.com';
  const shortRepo = repoName.includes('/') ? repoName.split('/')[1] : repoName;
  const date = formatShortDate(event.created_at);

  switch (event.type) {
    case 'PushEvent': {
      const count = event.payload?.size || event.payload?.commits?.length || 1;
      return `| Push | Pushed **${count}** commit${count === 1 ? '' : 's'} to [${escapeMd(shortRepo)}](${repoUrl}) | ${date} |`;
    }
    case 'CreateEvent': {
      const refType = event.payload?.ref_type || 'repository';
      const refName = event.payload?.ref ? ` \`${escapeMd(event.payload.ref)}\`` : '';
      return `| Create | Created ${escapeMd(refType)}${refName} in [${escapeMd(shortRepo)}](${repoUrl}) | ${date} |`;
    }
    case 'PullRequestEvent': {
      const action = event.payload?.action || 'updated';
      const prNum = event.payload?.number ? ` #${event.payload.number}` : '';
      return `| PR | ${escapeMd(action.charAt(0).toUpperCase() + action.slice(1))} PR${prNum} on [${escapeMd(shortRepo)}](${repoUrl}) | ${date} |`;
    }
    case 'IssuesEvent': {
      const action = event.payload?.action || 'updated';
      const issueNum = event.payload?.issue?.number ? ` #${event.payload.issue.number}` : '';
      return `| Issue | ${escapeMd(action.charAt(0).toUpperCase() + action.slice(1))} issue${issueNum} in [${escapeMd(shortRepo)}](${repoUrl}) | ${date} |`;
    }
    case 'WatchEvent':
      return `| Star | Starred [${escapeMd(repoName)}](${repoUrl}) | ${date} |`;
    case 'ForkEvent':
      return `| Fork | Forked [${escapeMd(repoName)}](${repoUrl}) | ${date} |`;
    case 'ReleaseEvent': {
      const tag = event.payload?.release?.tag_name || 'new release';
      return `| Release | Released \`${escapeMd(tag)}\` on [${escapeMd(shortRepo)}](${repoUrl}) | ${date} |`;
    }
    default:
      return null;
  }
}

function replaceSection(markdown, startMarker, endMarker, body) {
  const startIdx = markdown.indexOf(startMarker);
  const endIdx = markdown.indexOf(endMarker);
  if (startIdx === -1 || endIdx === -1 || endIdx < startIdx) {
    throw new Error(`Markers ${startMarker} / ${endMarker} not found in README.md`);
  }
  const before = markdown.slice(0, startIdx + startMarker.length);
  const after = markdown.slice(endIdx);
  return `${before}\n${body.trim()}\n${after}`;
}

function buildProjectsMarkdown(repos, cardEntries, config) {
  const rows = [];
  for (let i = 0; i < cardEntries.length; i += 2) {
    const pair = cardEntries.slice(i, i + 2);
    const cells = pair
      .map(({ repo, fileName }) => {
        const href = repo.homepage && /^https?:\/\//i.test(repo.homepage) ? repo.homepage : repo.html_url;
        return `    <td align="center" width="50%">
      <a href="${href}">
        <img src="./assets/project-cards/${fileName}" alt="${escapeXml(repo.name)}" width="100%" />
      </a>
    </td>`;
      })
      .join('\n');
    rows.push(`  <tr>\n${cells}\n  </tr>`);
  }

  const cardGrid =
    rows.length > 0
      ? `<table>\n${rows.join('\n')}\n</table>`
      : '> Auto-synced repository cards appear here after the first GitHub Actions sync.';

  const latestRows = repos.slice(0, config.maxLatestRows || 8).map((repo) => {
    const badge = isNewRepo(repo.created_at, config.newRepoDays || 30) ? ' `NEW`' : '';
    const lang = repo.language ? `\`${escapeMd(repo.language)}\`` : '—';
    const stars = repo.stargazers_count || 0;
    const desc = escapeMd(truncateClean(repo.description || 'Explore repository', 72));
    const live = repo.homepage && /^https?:\/\//i.test(repo.homepage) ? ` · [Live](${repo.homepage})` : '';
    return `| [**${escapeMd(repo.name)}**](${repo.html_url})${badge} | ${desc} | ${lang} | ${stars} | ${formatDate(repo.pushed_at || repo.updated_at)}${live} |`;
  });

  const table = [
    '#### Latest Public Repositories (Auto-Synced)',
    '',
    '| Repository | Description | Language | Stars | Updated |',
    '| :--- | :--- | :---: | :---: | :---: |',
    ...latestRows,
  ].join('\n');

  const syncedNote = `\n<sub>Auto-updated via GitHub Actions — new public repositories on <b>@${config.username}</b> appear here automatically.</sub>`;

  return `${cardGrid}\n\n${table}\n${syncedNote}`;
}

function buildActivityMarkdown(events, maxItems = 6) {
  const lines = [];
  for (const ev of events) {
    const row = formatActivityLine(ev);
    if (row) lines.push(row);
    if (lines.length >= maxItems) break;
  }
  if (lines.length === 0) {
    return '> Recent public activity will populate automatically on the next GitHub Actions sync.';
  }
  return ['| Type | Activity | Date |', '| :---: | :--- | :---: |', ...lines].join('\n');
}

async function buildContrib3dMarkdown() {
  const hasDark = await fileExists(CONTRIB_3D_DARK);
  const hasLight = await fileExists(CONTRIB_3D_LIGHT);
  if (hasDark || hasLight) {
    const darkSrc = hasDark
      ? './profile-3d-contrib/profile-night-rainbow.svg'
      : './profile-3d-contrib/profile-season-animate.svg';
    const lightSrc = hasLight
      ? './profile-3d-contrib/profile-season-animate.svg'
      : './profile-3d-contrib/profile-night-rainbow.svg';
    return `<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="${darkSrc}" />
    <source media="(prefers-color-scheme: light)" srcset="${lightSrc}" />
    <img alt="3D Isometric GitHub Contribution Skyline" src="${darkSrc}" width="96%" />
  </picture>
</p>`;
  }
  return `<p align="center">
  <sub>3D Isometric Contribution Skyline generates automatically once you run the <code>GitHub-Profile-3D-Contrib</code> workflow in the <b>Actions</b> tab.</sub>
</p>`;
}

function getSampleData(username) {
  const now = new Date();
  const daysAgo = (d) => new Date(now.getTime() - d * 86400000).toISOString();
  return {
    user: { public_repos: 46, followers: 18, following: 24 },
    repos: [
      {
        name: 'Realtime_Collaboration_Tool',
        description: 'Real-time collaborative application with room-based collaboration and backend functionality.',
        html_url: `https://github.com/${username}/Realtime_Collaboration_Tool`,
        homepage: 'https://realtime-collaboration-tool-ltjh.vercel.app/',
        language: 'JavaScript',
        stargazers_count: 8,
        forks_count: 2,
        created_at: daysAgo(120),
        pushed_at: daysAgo(4),
        topics: ['react', 'socketio'],
        fork: false,
        archived: false,
      },
      {
        name: 'AgroTech-AI',
        description: 'AI-powered agricultural web application with Gemini AI and Mapbox GL.',
        html_url: `https://github.com/${username}/AgroTech-AI`,
        homepage: '',
        language: 'JavaScript',
        stargazers_count: 6,
        forks_count: 1,
        created_at: daysAgo(8),
        pushed_at: daysAgo(2),
        topics: ['ai', 'mern'],
        fork: false,
        archived: false,
      },
      {
        name: 'python-automation-lab',
        description: 'Python scripts exploring workflow automation and API integration.',
        html_url: `https://github.com/${username}/python-automation-lab`,
        homepage: '',
        language: 'Python',
        stargazers_count: 4,
        forks_count: 1,
        created_at: daysAgo(18),
        pushed_at: daysAgo(5),
        topics: ['python', 'automation'],
        fork: false,
        archived: false,
      },
    ],
    events: [
      { type: 'PushEvent', repo: { name: `${username}/Realtime_Collaboration_Tool` }, payload: { size: 3 }, created_at: daysAgo(2) },
      { type: 'CreateEvent', repo: { name: `${username}/python-automation-lab` }, payload: { ref_type: 'repository' }, created_at: daysAgo(18) },
    ],
  };
}

async function main() {
  const isSampleMode = process.argv.includes('--sample');
  const durationOnly = process.argv.includes('--duration-only');
  const config = JSON.parse(await fs.readFile(CONFIG_PATH, 'utf8'));
  const username = process.env.GITHUB_USERNAME || config.username;
  const token = process.env.GITHUB_TOKEN || '';
  const excludeSet = new Set((config.excludeRepos || []).map((r) => r.toLowerCase()));

  // Always compute exact dynamic TriNet employment duration (IST)
  const employment = config.employment || {
    company: 'TriNet Global Technology Centre India',
    role: 'Associate Benefits Support Services Analyst',
    startDate: '2026-04-27',
  };
  const duration = calculateDuration(employment.startDate);
  const experienceSvg = generateExperienceTimelineSvg(employment, duration);
  await fs.mkdir(ASSETS_DIR, { recursive: true });
  await fs.writeFile(EXPERIENCE_SVG_PATH, experienceSvg, 'utf8');

  const durationMd = `**Current Tenure at ${employment.company}:** \`${duration.label}\` *(since 27 April 2026 · ${duration.totalDays} days · auto-updated daily as of ${duration.asOf} IST)*`;

  if (durationOnly) {
    let readme = await fs.readFile(README_PATH, 'utf8');
    readme = replaceSection(readme, '<!-- DURATION:START -->', '<!-- DURATION:END -->', durationMd);
    await fs.writeFile(README_PATH, readme, 'utf8');
    console.log(`Updated experience-timeline.svg and DURATION marker: ${duration.label} (as of ${duration.asOf} IST).`);
    return;
  }

  let user;
  let rawRepos;
  let events = [];

  if (isSampleMode) {
    console.log('Running in --sample mode (offline preview)...');
    const sample = getSampleData(username);
    user = sample.user;
    rawRepos = sample.repos;
    events = sample.events;
  } else {
    console.log(`Fetching live GitHub data for @${username}...`);
    user = await githubFetch(`https://api.github.com/users/${encodeURIComponent(username)}`, token);
    rawRepos = await fetchAllRepos(username, token);
    try {
      events = await githubFetch(`https://api.github.com/users/${encodeURIComponent(username)}/events/public?per_page=30`, token);
    } catch (err) {
      console.warn(`Warning: could not fetch public events: ${err.message}`);
    }
  }

  const ownedRepos = rawRepos
    .filter((r) => !r.fork && !r.archived && !excludeSet.has(r.name.toLowerCase()))
    .sort((a, b) => new Date(b.pushed_at || b.updated_at) - new Date(a.pushed_at || a.updated_at));

  const totalStars = ownedRepos.reduce((sum, r) => sum + Number(r.stargazers_count || 0), 0);
  const totalForks = ownedRepos.reduce((sum, r) => sum + Number(r.forks_count || 0), 0);

  const langCounts = new Map();
  for (const repo of ownedRepos) {
    if (!repo.language) continue;
    langCounts.set(repo.language, (langCounts.get(repo.language) || 0) + 1);
  }
  const topLanguages = [...langCounts.entries()]
    .map(([lang, count]) => ({ lang, count }))
    .sort((a, b) => b.count - a.count);

  const syncedAt = isSampleMode ? 'PREVIEW SAMPLE' : `SYNCED ${duration.asOf}`;

  const statsSvg = generateStatsDashboardSvg({
    username,
    publicRepos: user.public_repos ?? ownedRepos.length,
    followers: user.followers ?? 0,
    following: user.following ?? 0,
    totalStars,
    totalForks,
    topLanguages,
    syncedAt,
  });

  const cardCandidates = [...ownedRepos]
    .sort((a, b) => {
      const aNew = isNewRepo(a.created_at, config.newRepoDays || 30) ? 1 : 0;
      const bNew = isNewRepo(b.created_at, config.newRepoDays || 30) ? 1 : 0;
      if (aNew !== bNew) return bNew - aNew;
      const starDiff = (b.stargazers_count || 0) - (a.stargazers_count || 0);
      if (starDiff !== 0) return starDiff;
      return new Date(b.pushed_at || b.updated_at) - new Date(a.pushed_at || a.updated_at);
    })
    .slice(0, config.maxDynamicCards || 6);

  const cardEntries = cardCandidates.map((repo, idx) => {
    const fileName = `${safeSlug(repo.name)}.svg`;
    const svg = generateProjectCardSvg(repo, idx, config.newRepoDays || 30);
    return { repo, fileName, svg };
  });

  const projectsMd = buildProjectsMarkdown(ownedRepos, cardEntries, config);
  const activityMd = buildActivityMarkdown(Array.isArray(events) ? events : [], config.maxActivityItems || 6);
  const contrib3dMd = await buildContrib3dMarkdown();

  await fs.mkdir(CARDS_DIR, { recursive: true });
  const keepFiles = new Set(cardEntries.map((c) => c.fileName));
  const existingFiles = await fs.readdir(CARDS_DIR).catch(() => []);
  for (const existing of existingFiles) {
    if (existing.endsWith('.svg') && !keepFiles.has(existing)) {
      await fs.unlink(path.join(CARDS_DIR, existing));
    }
  }
  for (const card of cardEntries) {
    await fs.writeFile(path.join(CARDS_DIR, card.fileName), card.svg, 'utf8');
  }
  await fs.writeFile(STATS_SVG_PATH, statsSvg, 'utf8');

  let readme = await fs.readFile(README_PATH, 'utf8');
  readme = replaceSection(readme, '<!-- DURATION:START -->', '<!-- DURATION:END -->', durationMd);
  readme = replaceSection(readme, '<!-- PROJECTS:START -->', '<!-- PROJECTS:END -->', projectsMd);
  readme = replaceSection(readme, '<!-- ACTIVITY:START -->', '<!-- ACTIVITY:END -->', activityMd);
  readme = replaceSection(readme, '<!-- CONTRIB_3D:START -->', '<!-- CONTRIB_3D:END -->', contrib3dMd);
  await fs.writeFile(README_PATH, readme, 'utf8');

  console.log(`Synced README.md, experience-timeline.svg (${duration.label}), stats-dashboard.svg, and ${cardEntries.length} project cards.`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
