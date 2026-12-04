const prompt = (voicePrompt, last = true) => ({ type: 'prompt', last, voicePrompt });
const interrupt = { type: 'interrupt', utteranceUntilInterrupt: 'shoot type', durationUntilInterruptMs: 312 };

function scripted(id, details, expected, options = {}) {
  return {
    id,
    events: ['yes', ...details, ...(options.tail ?? ['yes'])].map(turn => typeof turn === 'string' ? prompt(turn) : turn),
    end: 'saved',
    expected
  };
}

export const scenarios = [
  scripted('skincare-campaign',
    ['commercial campaign', '2027-02-14 to 2027-02-16', 'Dubai Design District', '$4,500', '12 retouched photos', 'producer@example.test'],
    ['commercial', '2027-02-14 to 2027-02-16', 'Dubai Design District', '3k–5k', '12 retouched photos', 'producer@example.test']),
  scripted('magazine-editorial',
    ['editorial', 'March 9th 2027', 'London', 'two thousand dollars', 'Six print portraits', 'editor at example dot test'],
    ['editorial', '2027-03-09', 'London', '1k–3k', 'Six print portraits', 'editor@example.test']),
  scripted('founder-portrait',
    ['portrait', 'flexible', 'Soho, New York', '850', 'Three retouched headshots', '+1 (212) 555-0112'],
    ['portrait', 'flexible', 'Soho, New York', 'under 1k', 'Three retouched headshots', '+12125550112']),
  scripted('gallery-opening',
    ['event', '2027-04-31', '2027-04-30', 'Gallery 14', '1k–3k', '30 candids and a recap edit', 'events@example.test'],
    ['event', '2027-04-30', 'Gallery 14', '1k–3k', '30 candids and a recap edit', 'events@example.test']),
  scripted('music-video-budget-correction',
    ['music video', '2027-05-12', 'Al Quoz', '3000', 'One performance edit', 'label@example.test'],
    ['music video', '2027-05-12', 'Al Quoz', '5k–10k', 'One performance edit', 'label@example.test'],
    { tail: [interrupt, prompt('Actually, the budget is six', false), 'Actually, the budget is six thousand', 'yes'] }),
  scripted('short-film-readback-interrupted',
    ['film', 'May 12 2027 through May 14 2027', 'Ras Al Khaimah', '12000', 'Short film and trailer', 'director@example.test'],
    ['film', '2027-05-12 to 2027-05-14', 'Ras Al Khaimah', '10k+', 'Short film and trailer', 'director@example.test'],
    { tail: [interrupt, 'yes', 'yes'] }),
  scripted('catalog-partial-deliverables',
    ['product', '2027-07-02', 'Studio B', 'undecided', prompt('Eight files with', false), 'Eight files with transparent backgrounds', 'catalog@example.test'],
    ['product', '2027-07-02', 'Studio B', 'undecided', 'Eight files with transparent backgrounds', 'catalog@example.test']),
  scripted('dance-reel-change-location',
    ['other', 'flexible', 'Old rehearsal room', '950', 'One vertical reel', 'dance@example.test'],
    ['other', 'flexible', 'New rehearsal room', 'under 1k', 'One vertical reel', 'dance@example.test'],
    { tail: ['change location', 'New rehearsal room', 'correct'] }),
  scripted('brand-launch-reversed-dates',
    ['commercial', '2027-08-14 to 2027-08-12', '2027-08-12 to 2027-08-14', 'Paris', '5k–10k', 'Two cutdowns', 'camera@example.test'],
    ['commercial', '2027-08-12 to 2027-08-14', 'Paris', '5k–10k', 'Two cutdowns', 'camera@example.test']),
  scripted('press-portraits-contact-correction',
    ['portrait', '2027-09-01', 'Chicago', '1500', 'Four press photos', 'press@example.test'],
    ['portrait', '2027-09-01', 'Chicago', '1k–3k', 'Four press photos', 'revised@example.test'], {
      tail: ['change email to revised address', 'change email to revised@example.test', 'confirmed']
    }),
  {
    id: 'consent-opt-out', end: 'human',
    events: [prompt('Maybe'), prompt('no, I want a human callback'), prompt('yes'), prompt('producer@example.test')]
  },
  {
    id: 'withdraw-before-confirmation', end: 'human',
    events: ['yes', 'editorial', 'flexible', 'Seattle', '4k', 'Twelve images', 'withdraw@example.test',
      'withdraw consent', 'yes'].map(turn => prompt(turn))
  }
];

