const byId = id => document.getElementById(id);
const status = byId('status');
const displayFields = [
  ['dateWindow', 'Dates'], ['location', 'Location'], ['budgetBand', 'Budget'],
  ['deliverables', 'Deliverables'], ['contact', 'Contact']
];
let leads = [];
let shown = [];

function element(tag, content, className) {
  const node = document.createElement(tag);
  node.textContent = content;
  if (className) node.className = className;
  return node;
}

async function api(path, options) {
  const response = await fetch('/api/' + path, options);
  if (!response.ok) throw new Error((await response.json()).error);
  return response.status === 204 ? undefined : response.json();
}

function value(lead, key) {
  return key === 'budgetBand' ? lead.currency + ' ' + lead[key] : lead[key];
}

function card(lead) {
  const item = element('article', '', 'lead');
  const title = element('div', '', 'lead-head');
  const remove = element('button', 'Delete');
  remove.type = 'button';
  remove.setAttribute('aria-label', 'Delete ' + lead.shootType + ' lead from ' + lead.location);
  remove.addEventListener('click', async () => {
    remove.disabled = true;
    try {
      await api('leads/' + lead.id, { method: 'DELETE' });
      await refresh();
      status.textContent = 'Lead deleted.';
    } catch (error) {
      status.textContent = error.message;
      remove.disabled = false;
    }
  });
  title.append(element('h2', lead.shootType), remove);
  const details = element('dl', '');
  for (const [key, label] of displayFields) {
    const pair = element('div', '');
    pair.append(element('dt', label), element('dd', value(lead, key)));
    details.append(pair);
  }
  const date = element('time', 'Confirmed ' + new Date(lead.confirmedAt).toLocaleString());
  date.dateTime = lead.confirmedAt;
  item.append(title, element('p', lead.qualification, 'qualification'), details, date);
  return item;
}

function render() {
  const query = byId('search').value.toLowerCase().trim();
  shown = leads.filter(lead => [lead.shootType, lead.location, lead.contact].some(text => text.toLowerCase().includes(query)));
  byId('count').textContent = shown.length + (shown.length === 1 ? ' inquiry' : ' inquiries');
  byId('leads').replaceChildren(...shown.map(card));
  if (!shown.length) byId('leads').append(element('p', query ? 'No matching inquiries.' : 'Confirmed calls will appear here.'));
  byId('csv').disabled = byId('markdown').disabled = !shown.length;
}

async function refresh() {
  const result = await api('leads');
  leads = result.leads;
  byId('retention').textContent = result.retentionDays + '-DAY RETENTION';
  render();
}

function download(extension, type, content) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const link = element('a', '');
  link.href = url;
  link.download = 'studio-leads.' + extension;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function csvCell(input) {
  const text = /^[\s]*[=+@-]/.test(input) ? "'" + input : input;
  return '"' + text.replaceAll('"', '""') + '"';
}

const exportFields = [['shootType', 'Shoot type'], ...displayFields, ['qualification', 'Qualification'], ['confirmedAt', 'Confirmed']];
byId('csv').addEventListener('click', () => {
  const rows = [exportFields.map(([, label]) => label), ...shown.map(lead => exportFields.map(([key]) => value(lead, key)))];
  download('csv', 'text/csv;charset=utf-8', rows.map(row => row.map(csvCell).join(',')).join('\r\n') + '\r\n');
});
byId('markdown').addEventListener('click', () => {
  const escape = text => text.replace(/[\\`*_{}\[\]<>#+.!|~-]/g, '\\$&');
  const sections = shown.map(lead => '## ' + escape(lead.shootType) + '\n\n' +
    exportFields.slice(1).map(([key, label]) => '- **' + label + '** ' + escape(value(lead, key))).join('\n'));
  download('md', 'text/markdown;charset=utf-8', '# Studio leads\n\n' + sections.join('\n\n') + '\n');
});

async function loadRules() {
  const { rules, bands, shootTypes } = await api('rules');
  byId('minimum').replaceChildren(...bands.map(band => new Option(band, band)));
  byId('minimum').value = rules.minimumBand;
  byId('shoot-types').replaceChildren(...shootTypes.map(type => {
    const label = element('label', '');
    const input = element('input', '');
    input.type = 'checkbox';
    input.value = type;
    input.checked = rules.shootTypes.includes(type);
    label.append(input, document.createTextNode(' ' + type));
    return label;
  }));
  byId('rules-form').querySelector('button').disabled = false;
}

async function show(action) {
  status.textContent = '';
  try { await action(); }
  catch (error) { status.textContent = error.message; }
}

for (const tab of document.querySelectorAll('[data-view]')) {
  tab.addEventListener('click', () => {
    for (const button of document.querySelectorAll('[data-view]')) button.removeAttribute('aria-current');
    tab.setAttribute('aria-current', 'page');
    const rules = tab.dataset.view === 'rules';
    byId('rules').hidden = !rules;
    byId('inbox').hidden = rules;
    show(rules ? loadRules : refresh);
  });
}

byId('rules-form').addEventListener('submit', event => {
  event.preventDefault();
  show(async () => {
    const shootTypes = [...document.querySelectorAll('#shoot-types input:checked')].map(input => input.value);
    await api('rules', { method: 'PUT', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ shootTypes, minimumBand: byId('minimum').value }) });
    status.textContent = 'Rules saved.';
  });
});
byId('search').addEventListener('input', render);
byId('refresh').addEventListener('click', () => show(refresh));
show(refresh);
