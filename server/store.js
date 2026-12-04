import { mkdirSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { defaultRules, validLead, validRules } from './schema.js';

export const leadId = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
const day = 86400000;

export function createStore(directory, retentionDays = 30, clock = Date.now) {
  if (!Number.isInteger(retentionDays) || retentionDays < 1 || retentionDays > 3650) {
    throw new Error('RETENTION_DAYS must be an integer between 1 and 3650');
  }
  mkdirSync(directory, { recursive: true, mode: 0o700 });
  for (const name of readdirSync(directory).filter(name => name.endsWith('.json.tmp'))) {
    rmSync(join(directory, name), { force: true });
  }
  const path = name => join(directory, name + '.json');

  function write(name, value) {
    const temporary = path(name) + '.tmp';
    try {
      writeFileSync(temporary, JSON.stringify(value, null, 2) + '\n', { mode: 0o600, flag: 'wx' });
      renameSync(temporary, path(name));
    } finally {
      rmSync(temporary, { force: true });
    }
  }

  function list() {
    return readdirSync(directory)
      .map(name => name.endsWith('.json') ? name.slice(0, -5) : '')
      .filter(id => leadId.test(id))
      .flatMap(id => {
        const lead = JSON.parse(readFileSync(path(id), 'utf8'));
        if (!validLead(lead) || lead.id !== id) throw new Error('Invalid stored lead');
        if (Date.parse(lead.confirmedAt) > clock() - retentionDays * day) return [lead];
        rmSync(path(id));
        return [];
      }).sort((a, b) => b.confirmedAt.localeCompare(a.confirmedAt));
  }

  function rules() {
    try {
      const value = JSON.parse(readFileSync(path('rules'), 'utf8'));
      if (!validRules(value)) throw new Error('Invalid stored rules');
      return value;
    } catch (error) {
      if (error.code !== 'ENOENT') throw error;
      return structuredClone(defaultRules);
    }
  }

  return {
    list, rules, retentionDays,
    save(lead) {
      if (!validLead(lead) || !leadId.test(lead.id)) throw new Error('Invalid lead');
      write(lead.id, lead);
    },
    delete(id) {
      if (leadId.test(id)) rmSync(path(id), { force: true });
    },
    setRules(value) {
      if (!validRules(value)) return false;
      write('rules', { shootTypes: [...new Set(value.shootTypes)], minimumBand: value.minimumBand });
      return true;
    }
  };
}
