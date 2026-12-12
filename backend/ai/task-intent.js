const statusExamples = {
  any: ['all', 'overall', 'every', 'entire list', 'all stages', 'saare', 'sabhi', 'saray', 'tamam'],
  'in-progress': [
    'in progress', 'ongoing', 'underway', 'in process', 'already started',
    'working on', 'currently doing', 'work started', 'chal rahe', 'kaam chal raha',
    'progress mein', 'progress mai', 'progress may', 'progress walay'
  ],
  open: ['open', 'not started', 'unstarted', 'yet to begin', 'shuru nahi', 'start nahin huay'],
  completed: ['completed', 'already completed', 'completed successfully', 'completed work', 'finished', 'done', 'closed', 'marked complete', 'wrapped up', 'complete ho gaye', 'khatam'],
  unfinished: ['unfinished', 'incomplete', 'pending', 'not completed', 'remaining', 'left to do', 'unresolved', 'baqi', 'baaki']
};

const dateExamples = {
  any: ['any time', 'all dates', 'all time', 'without dates', 'kabhi bhi'],
  today: ['today', 'this day', 'due today', 'by tonight', 'aaj', 'aaj raat'],
  tomorrow: ['tomorrow', 'next day', 'by tomorrow', 'tomorrow night', 'kal', 'kal tak'],
  'this-week': [
    'this week', 'current week', 'by end of week', 'before weekend',
    'is week', 'iss week', 'this weekend', 'is haftay', 'iss haftay', 'isi hafte', 'ais week'
  ],
  'next-week': ['next week', 'following week', 'coming week', 'week after this', 'agle haftay', 'aglay week', 'next haftay'],
  overdue: ['overdue', 'past due', 'late', 'behind schedule', 'missed deadline', 'deadline guzar gai', 'date nikal gayi']
};

const neutralWords = new Set(['a', 'by', 'do', 'due', 'have', 'is', 'it', 'of', 'on', 'the', 'their', 'to', 'work']);

function features(text) {
  const words = text.toLowerCase().match(/[a-z]+/g) || [];
  const pairs = words.slice(1).map((word, index) => words[index] + ' ' + word);
  return [...words.filter(word => !neutralWords.has(word)), ...pairs];
}

function train(examples) {
  const vocabulary = new Set();
  const classes = Object.entries(examples).map(([label, phrases]) => {
    const terms = phrases.flatMap(features);
    const counts = new Map();
    for (const term of terms) {
      vocabulary.add(term);
      counts.set(term, (counts.get(term) || 0) + 1);
    }
    return { label, counts, size: terms.length };
  });
  return { vocabulary, classes };
}

function predict(model, input) {
  const terms = [...new Set(features(input))].filter(term => model.vocabulary.has(term));
  if (!terms.length) return 'any';
  const scores = model.classes.map(({ label, counts, size }) => {
    const score = terms.reduce((sum, term) => {
      const weight = term.includes(' ') ? 2 : 1;
      const probability = ((counts.get(term) || 0) + 1) / (size + model.vocabulary.size);
      return sum + weight * Math.log(probability);
    }, 0);
    return { label, score };
  }).sort((a, b) => b.score - a.score);
  return scores[0].score - scores[1].score >= 0.3 ? scores[0].label : 'any';
}

const statusModel = train(statusExamples);
const dateModel = train(dateExamples);

export function taskIntent(question) {
  return { status: predict(statusModel, question), period: predict(dateModel, question) };
}
