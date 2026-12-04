export const shootTypes = ['commercial', 'editorial', 'portrait', 'event', 'music video', 'film', 'product', 'other'];
export const bands = ['under 1k', '1k–3k', '3k–5k', '5k–10k', '10k+', 'undecided'];
export const currency = 'USD';
export const defaultRules = { shootTypes, minimumBand: bands[0] };
export const fields = ['shootType', 'dateWindow', 'location', 'budgetBand', 'deliverables', 'contact'];
export const labels = ['shoot type', 'date window', 'location', 'budget', 'deliverables', 'contact'];
const freeText = /^[\p{L}\p{N}][\p{L}\p{M}\p{N} .,'’&/()+–-]*$/u;

function days(value) {
  const dates = value.match(/\d{4}-\d{2}-\d{2}/g);
  if (!dates || !/^\d{4}-\d{2}-\d{2}( to \d{4}-\d{2}-\d{2})?$/.test(value)) return false;
  return dates.every(date => {
    const parsed = new Date(date + 'T00:00:00Z');
    return Number.isFinite(+parsed) && parsed.toISOString().slice(0, 10) === date;
  }) && (dates.length === 1 || dates[0] <= dates[1]);
}

export function validField(key, value) {
  if (typeof value !== 'string') return false;
  switch (key) {
    case 'shootType': return shootTypes.includes(value);
    case 'dateWindow': return value === 'flexible' || days(value);
    case 'location': return value.length >= 2 && value.length <= 80 && freeText.test(value);
    case 'budgetBand': return bands.includes(value);
    case 'deliverables': return value.length >= 3 && value.length <= 120 && freeText.test(value);
    case 'contact': return value.length <= 100 && (/^\+?[1-9]\d{6,14}$/.test(value) ||
      /^[a-z0-9][a-z0-9._%+-]*@[a-z0-9-]+(?:\.[a-z0-9-]+)*\.[a-z]{2,}$/i.test(value));
    default: return false;
  }
}

const monthPattern = /\b(January|February|March|April|May|June|July|August|September|October|November|December) (\d{1,2})(?:st|nd|rd|th)?,? (\d{4})\b/gi;
const numberWords = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine'];

export function parseField(key, input) {
  const clean = input.trim().replace(/[.!?]+$/, '');
  const lower = clean.toLowerCase();
  let value = clean;
  switch (key) {
    case 'shootType':
      value = shootTypes.find(type => new RegExp('\\b' + type + '\\b').test(lower));
      break;
    case 'dateWindow':
      value = /^(flexible|tbd|not sure|dates are flexible)$/.test(lower) ? 'flexible' :
        clean.replace(monthPattern, match => {
          const parsed = new Date(match.replace(/(\d)(st|nd|rd|th)/, '$1') + ' UTC');
          if (!Number.isFinite(+parsed) || parsed.getUTCDate() !== Number(match.match(/\d+/)[0])) return match;
          return parsed.toISOString().slice(0, 10);
        }).replace(/\s+(?:through|until|to)\s+/gi, ' to ');
      break;
    case 'budgetBand': {
      const normalized = lower.replace(/\b(zero|one|two|three|four|five|six|seven|eight|nine)\b/g,
        word => String(numberWords.indexOf(word)))
        .replace(/\s+(?:thousand|grand)\b/g, 'k').replace(/\b(?:usd|dollars|bucks)\b/g, '')
        .replace(/[$,]/g, '').replace(/\s+/g, ' ').trim();
      const named = normalized.replace(/\s*(?:-|–|to)\s*/g, '–');
      if (bands.includes(named)) return named;
      if (/^(?:tbd|not sure|undecided|unknown)$/.test(normalized)) return 'undecided';
      const range = normalized.match(/^(?:about |around )?(\d+(?:\.\d+)?)(k)?(?:\s*(?:-|–|to)\s*(\d+(?:\.\d+)?)(k)?)?$/);
      if (!range) return undefined;
      const upper = Number(range[3] ?? range[1]) * ((range[4] ?? range[2]) ? 1000 : 1);
      const lowerAmount = Number(range[1]) * ((range[2] ?? range[4]) ? 1000 : 1);
      if (upper < lowerAmount) return undefined;
      value = bands[upper < 1000 ? 0 : upper < 3000 ? 1 : upper < 5000 ? 2 : upper < 10000 ? 3 : 4];
      break;
    }
    case 'contact': {
      const normalized = lower.replace(/^my (?:email|number|phone) is /, '')
        .replace(/\s+at\s+/g, '@').replace(/\s+dot\s+/g, '.');
      value = normalized.includes('@') ? normalized : normalized
        .replace(/\b\w+\b/g, word => numberWords.includes(word) ? String(numberWords.indexOf(word)) : word)
        .replace(/[\s().-]/g, '');
      break;
    }
  }
  return validField(key, value) ? value : undefined;
}

export function validRules(rules) {
  return rules && Array.isArray(rules.shootTypes) && rules.shootTypes.length > 0 &&
    rules.shootTypes.every(type => shootTypes.includes(type)) && bands.slice(0, -1).includes(rules.minimumBand);
}

export function qualify(values, rules) {
  return rules.shootTypes.includes(values.shootType) && values.budgetBand !== 'undecided' &&
    bands.indexOf(values.budgetBand) >= bands.indexOf(rules.minimumBand) ? 'Qualified' : 'Needs review';
}

export function validLead(lead) {
  return lead && Object.keys(lead).length === fields.length + 4 &&
    fields.every(key => validField(key, lead[key])) &&
    /^[0-9a-f-]{36}$/.test(lead.id) && Number.isFinite(Date.parse(lead.confirmedAt)) &&
    ['Qualified', 'Needs review'].includes(lead.qualification) && lead.currency === currency;
}
