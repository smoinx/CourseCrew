import { fail, id, taskFields } from '../utils/input.js';
import { pageSize, taskProjection } from '../../database/queries/task-list.js';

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
