import { pathToFileURL } from 'node:url';
import { Intake } from './intake.js';
import { fields, validLead } from './schema.js';
import { scenarios } from './scenarios.js';
import { createStore } from './store.js';

export function simulate(scenario, { save, rules } = {}) {
  const leads = [];
  const replies = [];
  const timings = [];
  const intake = new Intake({ rules, save(lead) { leads.push(lead); save?.(lead); } });
  let end;
  for (const event of scenario.events) {
    const start = performance.now();
    const reply = intake.handle(event);
    if (event.type === 'prompt' && event.last === true && reply) timings.push(performance.now() - start);
    replies.push(reply);
    end ??= reply?.end;
  }
  const accurate = end === scenario.end && (scenario.expected
    ? leads.length === 1 && validLead(leads[0]) && fields.every((field, index) => leads[0][field] === scenario.expected[index])
    : leads.length === 0);
  return { end, leads, replies, timings, accurate };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const args = process.argv.slice(2);
  const flags = args.filter(arg => arg.startsWith('--'));
  const requested = args.filter(arg => !arg.startsWith('--'));
  const selected = requested.length ? scenarios.filter(scenario => scenario.id === requested[0]) : scenarios;
  if (!selected.length || flags.some(flag => !['--show', '--save-demo'].includes(flag)) || requested.length > 1) {
    console.error('Usage: npm run simulate -- [scenario-id] [--show] [--save-demo]');
    process.exit(1);
  }
  const store = flags.includes('--save-demo')
    ? createStore(process.env.DATA_DIR ?? 'data', Number(process.env.RETENTION_DAYS ?? 30)) : undefined;
  const timings = [];
  for (const scenario of selected) {
    const result = simulate(scenario, { rules: store?.rules() });
    timings.push(...result.timings);
    console.log('%s %s (%s) max %sms', result.accurate ? 'PASS' : 'FAIL', scenario.id, result.end, Math.max(...result.timings).toFixed(3));
    if (flags.includes('--show')) {
      scenario.events.forEach((event, index) => {
        console.log('  Caller: ' + (event.voicePrompt ?? '[interrupt]') + (event.last === false ? ' [partial]' : ''));
        if (result.replies[index]?.say) console.log('  Desk:   ' + result.replies[index].say);
      });
      if (result.leads.length) console.log(JSON.stringify(result.leads[0], null, 2));
    }
    if (!result.accurate) process.exitCode = 1;
    else if (store) result.leads.forEach(lead => store.save(lead));
  }
  timings.sort((a, b) => a - b);
  console.log('Local app response p95: %sms across %s handled final turns.', timings[Math.ceil(timings.length * .95) - 1].toFixed(3), timings.length);
}
