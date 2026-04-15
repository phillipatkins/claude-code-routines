#!/usr/bin/env node

import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROUTINES_DIR = join(__dirname, '..', 'routines');

// ── Colors ──────────────────────────────────────────────────
const c = {
  reset: '\x1b[0m',
  bold: '\x1b[1m',
  dim: '\x1b[2m',
  green: '\x1b[32m',
  yellow: '\x1b[33m',
  blue: '\x1b[34m',
  magenta: '\x1b[35m',
  cyan: '\x1b[36m',
  red: '\x1b[31m',
};

// ── Load routines ───────────────────────────────────────────
function loadRoutines() {
  const files = readdirSync(ROUTINES_DIR).filter(f => f.endsWith('.json'));
  return files.map(f => {
    const data = JSON.parse(readFileSync(join(ROUTINES_DIR, f), 'utf-8'));
    data._file = f;
    return data;
  });
}

// ── Commands ────────────────────────────────────────────────
function cmdList() {
  const routines = loadRoutines();
  const categories = {};
  for (const r of routines) {
    const cat = r.category || 'other';
    if (!categories[cat]) categories[cat] = [];
    categories[cat].push(r);
  }

  console.log(`\n${c.bold}claude-code-routines${c.reset} — ${routines.length} ready-to-use routines\n`);

  for (const [cat, items] of Object.entries(categories).sort()) {
    console.log(`${c.cyan}${c.bold}  ${cat}${c.reset}`);
    for (const r of items) {
      const trigger = r.trigger?.type || '?';
      const triggerIcon = trigger === 'schedule' ? '⏰' : trigger === 'github' ? '🔀' : trigger === 'api' ? '🔌' : '❓';
      console.log(`    ${triggerIcon} ${c.bold}${r.name}${c.reset} — ${c.dim}${r.description.slice(0, 80)}${c.reset}`);
    }
    console.log();
  }

  console.log(`${c.dim}  Run ${c.reset}${c.bold}claude-code-routines show <name>${c.reset}${c.dim} to see the full prompt and setup instructions.${c.reset}`);
  console.log(`${c.dim}  Run ${c.reset}${c.bold}claude-code-routines install <name>${c.reset}${c.dim} to install a routine via /schedule.${c.reset}\n`);
}

function cmdShow(name) {
  const routines = loadRoutines();
  const routine = routines.find(r => r.name === name);

  if (!routine) {
    console.log(`${c.red}Routine "${name}" not found.${c.reset}`);
    console.log(`Run ${c.bold}claude-code-routines list${c.reset} to see available routines.`);
    process.exit(1);
  }

  console.log(`\n${c.bold}${c.cyan}${routine.title}${c.reset}`);
  console.log(`${c.dim}${routine.description}${c.reset}\n`);

  console.log(`${c.bold}Trigger:${c.reset} ${routine.trigger?.type || 'manual'}${routine.recommended_schedule ? ` (${routine.recommended_schedule})` : ''}`);
  console.log(`${c.bold}Connectors:${c.reset} ${routine.connectors?.join(', ') || 'none'}`);
  console.log(`${c.bold}Tags:${c.reset} ${routine.tags?.join(', ') || 'none'}`);

  if (routine.trigger?.type === 'github') {
    console.log(`${c.bold}GitHub event:${c.reset} ${routine.trigger.event}`);
    if (routine.trigger.filters) {
      console.log(`${c.bold}Filters:${c.reset} ${JSON.stringify(routine.trigger.filters)}`);
    }
  }

  console.log(`\n${c.bold}${c.yellow}── Prompt ─────────────────────────────────────${c.reset}\n`);
  console.log(routine.prompt);
  console.log(`\n${c.bold}${c.yellow}───────────────────────────────────────────────${c.reset}\n`);

  console.log(`${c.bold}Setup instructions:${c.reset}`);
  console.log();

  if (routine.trigger?.type === 'schedule') {
    console.log(`  1. Open Claude Code CLI`);
    console.log(`  2. Run: ${c.bold}/schedule${c.reset}`);
    console.log(`  3. Paste the prompt above when asked`);
    console.log(`  4. Select your repository`);
    console.log(`  5. Set frequency to: ${c.bold}${routine.recommended_schedule || routine.trigger.frequency}${c.reset}`);
    if (routine.connectors?.includes('slack')) {
      console.log(`  6. Make sure Slack connector is enabled`);
    }
  } else if (routine.trigger?.type === 'github') {
    console.log(`  1. Go to ${c.bold}claude.ai/code/routines${c.reset}`);
    console.log(`  2. Click "New routine"`);
    console.log(`  3. Paste the prompt above`);
    console.log(`  4. Select your repository`);
    console.log(`  5. Add trigger: GitHub event → ${c.bold}${routine.trigger.event}${c.reset}`);
    if (routine.trigger.filters) {
      console.log(`  6. Add filters: ${c.bold}${JSON.stringify(routine.trigger.filters)}${c.reset}`);
    }
  } else if (routine.trigger?.type === 'api') {
    console.log(`  1. Go to ${c.bold}claude.ai/code/routines${c.reset}`);
    console.log(`  2. Click "New routine"`);
    console.log(`  3. Paste the prompt above`);
    console.log(`  4. Select your repository`);
    console.log(`  5. Add trigger: API`);
    console.log(`  6. Copy the endpoint URL and token`);
    console.log(`  7. Add the endpoint to your CD pipeline`);
  }

  console.log();
}

async function cmdInstall(name) {
  const routines = loadRoutines();
  const routine = routines.find(r => r.name === name);

  if (!routine) {
    console.log(`${c.red}Routine "${name}" not found.${c.reset}`);
    process.exit(1);
  }

  console.log(`\n${c.bold}${c.green}Installing: ${routine.title}${c.reset}\n`);

  // Copy prompt to clipboard if possible
  try {
    const { execSync } = await import('node:child_process');
    const clipCmd = process.platform === 'darwin' ? 'pbcopy' :
                    process.platform === 'win32' ? 'clip' : 'xclip -selection clipboard';
    execSync(clipCmd, { input: routine.prompt, stdio: ['pipe', 'pipe', 'pipe'] });
    console.log(`${c.green}✓${c.reset} Prompt copied to clipboard!\n`);
  } catch {
    console.log(`${c.yellow}!${c.reset} Could not copy to clipboard. The prompt is printed below.\n`);
  }

  if (routine.trigger?.type === 'schedule') {
    console.log(`${c.bold}Next steps:${c.reset}`);
    console.log(`  1. Open Claude Code CLI`);
    console.log(`  2. Run: ${c.bold}/schedule ${routine.recommended_schedule || routine.trigger.frequency} ${routine.title}${c.reset}`);
    console.log(`  3. When asked for the prompt, paste from clipboard (Ctrl+V)`);
    console.log(`  4. Select your repository and connectors\n`);
  } else {
    console.log(`${c.bold}Next steps:${c.reset}`);
    console.log(`  1. Go to ${c.bold}claude.ai/code/routines${c.reset}`);
    console.log(`  2. Click "New routine" and paste the prompt from clipboard`);
    console.log(`  3. Configure trigger: ${c.bold}${routine.trigger?.type}${c.reset}`);
    if (routine.trigger?.type === 'github') {
      console.log(`  4. Set event to: ${c.bold}${routine.trigger.event}${c.reset}`);
    }
    console.log();
  }

  console.log(`${c.dim}── Prompt ──${c.reset}\n`);
  console.log(routine.prompt);
  console.log();
}

function cmdSearch(query) {
  const routines = loadRoutines();
  const q = query.toLowerCase();
  const results = routines.filter(r =>
    r.name.includes(q) ||
    r.title.toLowerCase().includes(q) ||
    r.description.toLowerCase().includes(q) ||
    (r.tags || []).some(t => t.includes(q))
  );

  if (results.length === 0) {
    console.log(`${c.yellow}No routines matching "${query}".${c.reset}`);
    console.log(`Run ${c.bold}claude-code-routines list${c.reset} to see all routines.`);
    return;
  }

  console.log(`\n${c.bold}${results.length} routine(s) matching "${query}":${c.reset}\n`);
  for (const r of results) {
    console.log(`  ${c.bold}${r.name}${c.reset} — ${r.description.slice(0, 80)}`);
  }
  console.log();
}

// ── Main ────────────────────────────────────────────────────
const [,, command, ...args] = process.argv;

switch (command) {
  case 'list':
  case 'ls':
  case undefined:
    cmdList();
    break;
  case 'show':
  case 'info':
    if (!args[0]) {
      console.log(`Usage: claude-code-routines show <routine-name>`);
      process.exit(1);
    }
    cmdShow(args[0]);
    break;
  case 'install':
  case 'add':
    if (!args[0]) {
      console.log(`Usage: claude-code-routines install <routine-name>`);
      process.exit(1);
    }
    await cmdInstall(args[0]);
    break;
  case 'search':
    if (!args[0]) {
      console.log(`Usage: claude-code-routines search <query>`);
      process.exit(1);
    }
    cmdSearch(args.join(' '));
    break;
  case 'help':
  case '--help':
  case '-h':
    console.log(`
${c.bold}claude-code-routines${c.reset} — Ready-to-use automation templates for Claude Code Routines

${c.bold}Commands:${c.reset}
  list                     List all available routines
  show <name>              Show routine details and prompt
  install <name>           Copy prompt to clipboard with setup instructions
  search <query>           Search routines by name, description, or tag

${c.bold}Examples:${c.reset}
  npx claude-code-routines list
  npx claude-code-routines show pr-reviewer
  npx claude-code-routines install daily-standup
  npx claude-code-routines search security
`);
    break;
  default:
    console.log(`Unknown command: ${command}. Run ${c.bold}claude-code-routines help${c.reset} for usage.`);
    process.exit(1);
}
