import { fail, id, requiredText, taskFields } from '../utils/input.js';
import { findStudentTasks, pageSize, taskProjection } from '../../database/queries/task-list.js';

export async function listTasks(request, response) {
  const { tasks } = request.app.locals;
  const page = Number(request.query.page || 1);
  if (!Number.isSafeInteger(page) || page < 1 || page > 100000) throw fail(400, 'Invalid page.');
  const filter = request.user.role === 'student' ? { team: request.user.team } : {};
  const mine = request.query.view === 'mine';
  if (mine) {
    if (request.user.role !== 'student') throw fail(403, 'My Tasks is available to students.');
    filter.assignedTo = request.user._id;
    // Each student account belongs to one team in this lab.
    delete filter.team;
  } else {
    filter.assignmentId = id(request.query.assignmentId);
  }
  const cursor = tasks.find(filter, { projection: taskProjection }).sort({ dueDate: mine ? -1 : 1, _id: 1 });
  const [items, total] = await Promise.all([
    cursor.skip((page - 1) * pageSize).limit(pageSize).toArray(),
    tasks.countDocuments(filter)
  ]);
  response.json({ items, total, page, pageSize });
}

export async function createTask(request, response) {
  const { assignments, tasks } = request.app.locals;
  const assignment = await assignments.findOne({ _id: id(request.body.assignmentId), archived: { $ne: true } });
  if (!assignment) throw fail(404, 'Editable assignment not found.');
  const task = {
    ...taskFields(request.body),
    assignmentId: assignment._id, team: assignment.team, assignedTo: null,
    status: 'open', createdAt: new Date()
  };
  const { insertedId } = await tasks.insertOne(task);
  response.status(201).json({ ...task, _id: insertedId });
}

export async function updateTask(request, response) {
  const { tasks } = request.app.locals;
  const updated = await tasks.findOneAndUpdate(
    { _id: id(request.params.id) },
    { $set: { ...taskFields(request.body), updatedAt: new Date() } },
    { returnDocument: 'after' }
  );
  if (!updated) throw fail(404, 'Task not found.');
  response.json(updated);
}

export async function claimTask({ client, tasks, activity }, taskId, student, action = 'claimed') {
  return client.withSession(session => session.withTransaction(async () => {
    const claimed = await tasks.findOneAndUpdate(
      { _id: taskId, team: student.team, status: 'open', assignedTo: { $type: 'null' } },
      { $set: { assignedTo: student._id, status: 'in-progress', updatedAt: new Date() } },
      { session, returnDocument: 'after' }
    );
    if (!claimed) throw fail(409, 'Task is already claimed or unavailable.');
    await activity.insertOne({ taskId, actorId: student._id, action, createdAt: new Date() }, { session });
    return claimed;
  }));
}

export async function claim(request, response) {
  response.json(await claimTask(request.app.locals, id(request.params.id), request.user));
}

export async function complete(request, response) {
  const { client, tasks, activity } = request.app.locals;
  const taskId = id(request.params.id);
  const student = request.user;
  const done = await client.withSession(session => session.withTransaction(async () => {
    const saved = await tasks.findOneAndUpdate(
      { _id: taskId, team: student.team, assignedTo: student._id, status: 'in-progress' },
      { $set: { status: 'completed', updatedAt: new Date() } },
      { session, returnDocument: 'after' }
    );
    if (!saved) throw fail(409, 'Only your own in-progress tasks can be completed.');
    await activity.insertOne({ taskId, actorId: student._id, action: 'completed', createdAt: new Date() }, { session });
    return saved;
  }));
  response.json(done);
}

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

function calendarDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    throw fail(400, 'A valid local date is required.');
  }
  const date = new Date(value + 'T00:00:00Z');
  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value) {
    throw fail(400, 'A valid local date is required.');
  }
  return date;
}

export async function askMyTasks(request, response) {
  const question = requiredText(request.body.question, 280, 'Question');
  const today = calendarDate(request.body.today);
  const intent = taskIntent(question);
  const result = await findStudentTasks(request.app.locals, request.user, intent, today);
  response.json({ ...result, filters: intent });
}
