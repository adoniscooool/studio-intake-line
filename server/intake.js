import { randomUUID } from 'node:crypto';
import { currency, defaultRules, fields, labels, parseField, qualify, validLead } from './schema.js';

export const disclosure = 'I’m the studio’s AI receptionist. I can collect your shoot details and save a summary you confirm. This app does not record calls. You can ask for a human callback anytime.';
export const consentPrompt = 'May I proceed with AI intake? Please say yes, or say human callback.';
const questions = [
  'What kind of shoot are you planning? For example, commercial, editorial, portrait, event, music video, film, product, or other.',
  'What date or date range works? Include the year, or say flexible.',
  'Where is the shoot? Please give the city or venue.',
  'What is your production budget in US dollars? Give an amount, a range, or say undecided.',
  'What deliverables do you need? For example, twelve retouched photos or one sixty-second edit.',
  'What callback number or email should the studio use?'
];
const affirmative = /^(?:yes(?: please| i agree| go ahead| that is correct| that’s correct| that's correct)?|i agree|i consent|i confirm|confirmed|correct)$/i;
const decline = /\b(?:no|nope|stop|decline|opt out|do not consent|don't consent|don’t consent)\b/i;
const human = /\b(?:human|callback|call me back|real person|someone from the studio)\b/i;
const correction = /^(?:(?:actually|wait|sorry|no)[, ]+)?(?:change|correct|update) (?:the |my )?(shoot type|date window|dates?|location|budget(?: band)?|deliverables|contact|email|phone)(?:\s+(?:to|is)\s+(.+))?$/i;
const aliases = { date: 1, dates: 1, 'budget band': 3, email: 5, phone: 5 };

export class Intake {
  constructor({ save, rules = defaultRules, now = () => new Date() }) {
    this.save = save;
    this.rules = rules;
    this.now = now;
    this.state = 'consent';
    this.values = {};
    this.fieldIndex = 0;
    this.readbackInterrupted = false;
  }

  finish(reason) {
    this.state = 'done';
    this.values = {};
    return { end: reason };
  }

  readback() {
    this.state = 'confirm';
    this.readbackInterrupted = false;
    const summary = fields.map((key, index) => {
      const value = this.values[key];
      const spoken = index === 3 ? speakBudget(value) : value;
      return labels[index] + ': ' + spoken;
    }).join('. ');
    return { say: summary + '. Is that correct? Say yes to save, or say change and name the detail you want to fix.' };
  }

  accept(index, input) {
    const key = fields[index];
    const value = parseField(key, input);
    if (!value) return { say: 'I need that detail again. ' + questions[index] };
    this.values[key] = value;
    this.fieldIndex = fields.findIndex(field => !this.values[field]);
    return this.nextQuestion();
  }

  nextQuestion() {
    if (this.fieldIndex === -1) return this.readback();
    this.state = 'collect';
    return { say: questions[this.fieldIndex] };
  }

  handle(event) {
    if (this.state === 'done') return;
    if (event.type === 'interrupt' && this.state === 'confirm') this.readbackInterrupted = true;
    if (event.type !== 'prompt' || event.last !== true || typeof event.voicePrompt !== 'string') return;
    const input = event.voicePrompt.trim().replace(/[.!?]+$/, '');
    if (!input || input.length > 300) return;
    if (this.state === 'consent') {
      if (decline.test(input) || human.test(input)) return this.finish('human');
      if (!/^(?:yes(?: please| i agree| go ahead)?|i agree|i consent)$/i.test(input)) {
        return { say: consentPrompt, interruptible: false };
      }
      return this.nextQuestion();
    }

    const naturalEdit = input.replace(/^(?:actually|wait|sorry)[, ]+(?:the |my )?(?=(?:budget|location|contact|email|phone|dates?|date window|deliverables|shoot type) (?:is|are) )/i, 'change ').replace(/^(change .+?) are /i, '$1 is ');
    const edit = naturalEdit.match(correction);
    if (edit) {
      const name = edit[1].toLowerCase();
      const index = aliases[name] ?? labels.indexOf(name);
      // Keep the prior value until we hear a replacement, but require a fresh readback.
      this.fieldIndex = index;
      this.state = 'collect';
      return edit[2] ? this.accept(index, edit[2]) : this.nextQuestion();
    }

    if (/^(?:please )?(?:stop|opt out|cancel(?: intake)?|withdraw consent)$/i.test(input) ||
        /^(?:.*\b(?:want|need|prefer|request)\b.*\b)?(?:a )?(?:human(?: callback)?|callback|call me back|real person|someone from the studio)(?: please)?$/i.test(input)) {
      return this.finish('human');
    }
    if (this.state === 'collect') return this.accept(this.fieldIndex, input);
    if (affirmative.test(input) && !this.readbackInterrupted) {
      const lead = { ...this.values, id: randomUUID(), confirmedAt: this.now().toISOString(),
        currency, qualification: qualify(this.values, this.rules) };
      if (!validLead(lead)) throw new Error('Invalid lead at confirmation');
      this.save(lead);
      return this.finish('saved');
    }
    return this.readback();
  }
}

function speakBudget(value) {
  if (value === 'undecided') return value;
  return value.replaceAll('k', ' thousand').replace('–', ' to ').replace('+', ' or more') + ' US dollars';
}
