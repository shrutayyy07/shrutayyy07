#!/usr/bin/env node
/**
 * Pulls real data from the GitHub API and writes:
 *   docs/data/profile.json  - feeds the interactive site
 *   assets/stack.svg        - the language card in the README
 *
 * Runs in GitHub Actions with the automatic GITHUB_TOKEN.
 * Deliberately records no stars, followers, PR or issue counts.
 */
import { writeFile, mkdir } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';

const USER = process.env.PROFILE_USER || 'shrutayyy07';
const TOKEN = process.env.GITHUB_TOKEN || '';
const ROOT = resolve(new URL('..', import.meta.url).pathname);

// Repos to surface first, with the wording Shruti uses on her portfolio.
const FEATURED = {
  HearIntent: {
    order: 1,
    tagline: 'Speech intelligence platform',
    blurb: 'A three-service platform: a Next.js frontend, a reactive Spring Boot backend and a Python gRPC worker that runs the AI models, with PostgreSQL for storage.',
    stack: ['Next.js', 'Spring Boot WebFlux', 'Python', 'gRPC', 'PostgreSQL'],
  },
  ScanConvey: {
    order: 2,
    tagline: 'Conveyor belt detection',
    blurb: 'Detects objects on a moving conveyor belt in video. Filters detections to the belt boundary, logs video, and sits behind OTP login. Built over several iterations during my internship.',
    stack: ['YOLOv8', 'OpenCV', 'Python'],
  },
  IntelliCore: {
    order: 3,
    tagline: 'Document analytics platform',
    blurb: 'Extracts metadata from uploaded documents, scores confidence with fuzzy logic, and protects the API with JWT auth. It grew out of an earlier Spring Boot project, DocVault.',
    stack: ['Apache Tika', 'JWT', 'Docker', 'TypeScript'],
  },
};

// One-liners for projects whose GitHub description is still empty.
// Anything not listed here falls back to the repo's own description.
const KNOWN = {
  CineMatch: 'Content-based movie recommender returning the five closest titles with k-nearest neighbours.',
  'movie-match-ml': 'Content-based movie recommender returning the five closest titles with k-nearest neighbours.',
  DocVault: 'Spring Boot REST API for document metadata with a React and Vite frontend.',
  class2event: 'Turns a class timetable into calendar events.',
  'eclss-anomaly': 'AI-assisted anomaly detection and diagnostic warnings for spacecraft life-support systems.',
  'portfolio-website': 'My personal portfolio site.',
  'isro-climate-twin': 'AI-powered digital twin of India\'s climate, built for the ISRO Bharatiya Antariksh Hackathon.',
};

const LANG_COLOR = {
  JavaScript: '#f1e05a', TypeScript: '#3178c6', Python: '#3572A5', Java: '#b07219',
  HTML: '#e34c26', CSS: '#563d7c', 'Jupyter Notebook': '#DA5B0B', Shell: '#89e051',
  C: '#555555', 'C++': '#f34b7d', SCSS: '#c6538c', Dockerfile: '#384d54',
  Vue: '#41b883', Kotlin: '#A97BFF', Go: '#00ADD8', Rust: '#dea584', PHP: '#4F5D95',
  Ruby: '#701516', Swift: '#F05138', 'C#': '#178600', Makefile: '#427819',
  PLpgSQL: '#336790', Procfile: '#a74c4c', Batchfile: '#C1F12E', Mako: '#7e858d',
};

async function api(path) {
  const headers = {
    Accept: 'application/vnd.github+json',
    'User-Agent': `${USER}-profile-builder`,
    'X-GitHub-Api-Version': '2022-11-28',
  };
  if (TOKEN) headers.Authorization = `Bearer ${TOKEN}`;
  const res = await fetch(`https://api.github.com${path}`, { headers });
  if (!res.ok) throw new Error(`GitHub API ${res.status} on ${path}: ${await res.text()}`);
  return res.json();
}

async function allRepos() {
  const out = [];
  for (let page = 1; page <= 10; page++) {
    const batch = await api(`/users/${USER}/repos?per_page=100&page=${page}&sort=pushed`);
    out.push(...batch);
    if (batch.length < 100) break;
  }
  return out.filter(r => !r.fork && !r.archived);
}

function esc(s) {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
                  .replace(/"/g, '&quot;');
}

/** README card: a restrained data strip in graphite, blue and slate. */
function stackSvg(langs, totals) {
  const GRAPHITE='#0F1621', GRAPHITE2='#141C2A', LINE='#243040',
        WHITE='#F2F5F9', MUTED='#8A97A8', DIM='#5F6C7D', BLUE='#3B82F6';
  // a single cool ramp reads more professional than the bright per-language colours
  const RAMP = ['#3B82F6','#60A5FA','#93C5FD','#64748B','#475569','#334155'];
  const FONT = 'system-ui,-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif';
  const MONOF = 'ui-monospace,SFMono-Regular,Menlo,Consolas,monospace';

  const W = 1200, H = 232, PAD = 56, BW = W - PAD * 2, BY = 150;
  const top = langs.slice(0, 6);
  const sum = top.reduce((a, l) => a + l.pct, 0) || 1;

  let x = PAD;
  const bars = top.map((l, i) => {
    const w = (l.pct / sum) * BW;
    const seg = `<rect x="${x.toFixed(1)}" y="${BY}" width="${Math.max(w - 4, 2).toFixed(1)}"
      height="8" rx="4" fill="${RAMP[i]}"/>`;
    x += w;
    return seg;
  }).join('');

  const legend = top.map((l, i) => {
    const lx = PAD + i * ((BW + 10) / 6);
    return `<rect x="${lx.toFixed(0)}" y="183" width="9" height="9" rx="2" fill="${RAMP[i]}"/>
      <text x="${(lx + 17).toFixed(0)}" y="192" font-family="${FONT}" font-size="13"
        fill="${MUTED}">${esc(l.name)}</text>
      <text x="${(lx + 17).toFixed(0)}" y="210" font-family="${MONOF}" font-size="12"
        fill="${DIM}">${l.pct.toFixed(1)}%</text>`;
  }).join('');

  const cells = [[totals.repos,'PROJECTS'],[totals.languages,'LANGUAGES'],
                 [totals.kloc,'LINES OF CODE'],[totals.lastActive,'LAST ACTIVE']];
  const stats = cells.map(([v, l], i) => {
    const sx = PAD + i * ((BW + 10) / 4);
    return `${i ? `<path d="M${(sx-26).toFixed(0)} 52V104" stroke="${LINE}" stroke-width="1"/>` : ''}
      <text x="${sx.toFixed(0)}" y="88" font-family="${FONT}" font-size="34" font-weight="600"
        fill="${WHITE}">${esc(v)}</text>
      <text x="${sx.toFixed(0)}" y="110" font-family="${MONOF}" font-size="11"
        letter-spacing="1.6" fill="${DIM}">${esc(l)}</text>`;
  }).join('');

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}"
 fill="none" role="img" aria-label="${esc(totals.repos)} projects, ${esc(totals.languages)} languages, ${esc(totals.kloc)} lines of code, last active ${esc(totals.lastActive)}">
<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
  <stop offset="0" stop-color="${GRAPHITE2}"/><stop offset="1" stop-color="${GRAPHITE}"/>
</linearGradient></defs>
<rect width="${W}" height="${H}" rx="10" fill="url(#g)"/>
<rect x=".5" y=".5" width="${W-1}" height="${H-1}" rx="9.5" fill="none" stroke="${LINE}" stroke-width="1"/>
<rect x="${PAD}" y="30" width="3" height="14" rx="1.5" fill="${BLUE}"/>
<text x="${PAD+14}" y="42" font-family="${MONOF}" font-size="11.5" letter-spacing="2.2"
  fill="${MUTED}">ACTIVITY \u2014 REFRESHED DAILY FROM THE GITHUB API</text>
${stats}
${bars}
${legend}
</svg>`;
}

async function main() {
  const user = await api(`/users/${USER}`);
  const repos = await allRepos();

  const bytes = {};
  const detailed = [];

  for (const r of repos) {
    let langs = {};
    try {
      langs = await api(`/repos/${USER}/${r.name}/languages`);
    } catch {
      langs = r.language ? { [r.language]: 1 } : {};
    }
    for (const [k, v] of Object.entries(langs)) bytes[k] = (bytes[k] || 0) + v;

    const f = FEATURED[r.name];
    detailed.push({
      name: r.name,
      description: f?.blurb || r.description || KNOWN[r.name] || '',
      tagline: f?.tagline || '',
      url: r.html_url,
      homepage: r.homepage || '',
      language: r.language || '',
      languages: Object.keys(langs).sort((a, b) => langs[b] - langs[a]).slice(0, 6),
      topics: r.topics || [],
      stack: f?.stack || [],
      featured: Boolean(f),
      order: f?.order ?? 99,
      updated: (r.pushed_at || r.updated_at || '').slice(0, 10),
      created: (r.created_at || '').slice(0, 10),
      size: r.size || 0,
    });
  }

  const totalBytes = Object.values(bytes).reduce((a, b) => a + b, 0) || 1;
  const languages = Object.entries(bytes)
    .map(([name, b]) => ({ name, bytes: b, pct: (b / totalBytes) * 100,
                           color: LANG_COLOR[name] || '#7FA6C4' }))
    .sort((a, b) => b.bytes - a.bytes);

  detailed.sort((a, b) => a.order - b.order || b.updated.localeCompare(a.updated));

  const lastActive = detailed.map(r => r.updated).filter(Boolean).sort().pop() || '';
  const totals = {
    repos: detailed.length,
    languages: languages.length,
    bytes: totalBytes,
    // ~45 bytes a line is the usual rule of thumb for source
    kloc: Math.max(1, Math.round(totalBytes / 45 / 1000)) + 'k',
    lastActive: lastActive ? new Date(lastActive + 'T00:00:00Z')
      .toLocaleDateString('en-GB', { month: 'short', year: 'numeric', timeZone: 'UTC' }) : '—',
  };

  const payload = {
    generated: new Date().toISOString(),
    user: {
      login: user.login, name: user.name || 'Shruti Samal', bio: user.bio || '',
      avatar: user.avatar_url, location: user.location || '', url: user.html_url,
    },
    totals, languages, repos: detailed,
  };

  for (const [p, body] of [
    ['docs/data/profile.json', JSON.stringify(payload, null, 1)],
    ['assets/stack.svg', stackSvg(languages, totals)],
  ]) {
    const full = resolve(ROOT, p);
    await mkdir(dirname(full), { recursive: true });
    await writeFile(full, body);
    console.log('wrote', p);
  }
  console.log(`${totals.repos} projects, ${totals.languages} languages, ${totals.kloc} lines`);
}

main().catch(e => { console.error(e); process.exit(1); });
