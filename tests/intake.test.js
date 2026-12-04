import assert from 'node:assert/strict';
import test from 'node:test';
import { Intake, consentPrompt } from '../server/intake.js';
import { scenarios } from '../server/scenarios.js';
import { simulate } from '../server/simulate.js';
import { parseField, qualify } from '../server/schema.js';

for (const scenario of scenarios) {
  test(scenario.id, () => {
    const result = simulate(scenario);
    assert.equal(result.accurate, true);
    assert.equal(result.end, scenario.end);
    assert.ok(result.timings.every(ms => ms >= 0 && ms < 100));
  });
}

test('explicit consent and complete uninterrupted confirmation precede any write', () => {
  const leads = [];
  const intake = new Intake({ save: lead => leads.push(lead) });
  const speak = (voicePrompt, last = true) => intake.handle({ type: 'prompt', voicePrompt, last });
  assert.equal(speak('yes', false), undefined);
  assert.equal(speak('no problem I guess yes')?.end, 'human');
  assert.deepEqual(leads, []);

  const fresh = new Intake({ save: lead => leads.push(lead) });
  assert.equal(fresh.handle({ type: 'prompt', voicePrompt: 'maybe shoot in London', last: true }).say, consentPrompt);
  const scenario = scenarios.find(item => item.id === 'short-film-readback-interrupted');
  for (const event of scenario.events.slice(0, -1)) fresh.handle(event);
  assert.deepEqual(leads, []);
  fresh.handle(scenario.events.at(-1));
  fresh.handle(scenario.events.at(-1));
  assert.equal(leads.length, 1);
  assert.equal(Object.hasOwn(leads[0], 'voicePrompt'), false);
});

test('rules classify new inquiries and parsers reject invalid budget, dates and contact', () => {
  const rules = { shootTypes: ['commercial'], minimumBand: '3k–5k' };
  assert.equal(qualify({ shootType: 'commercial', budgetBand: '3k–5k' }, rules), 'Qualified');
  assert.equal(qualify({ shootType: 'commercial', budgetBand: 'undecided' }, rules), 'Needs review');
  assert.equal(qualify({ shootType: 'editorial', budgetBand: '10k+' }, rules), 'Needs review');
  assert.equal(parseField('budgetBand', '8k to 3k'), undefined);
  assert.equal(parseField('dateWindow', 'February 29 2027'), undefined);
  assert.equal(parseField('contact', 'undisclosed'), undefined);
});
