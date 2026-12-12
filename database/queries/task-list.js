export const taskProjection = {
  title: 1, assignmentId: 1, assignedTo: 1, status: 1, dueDate: 1, estimatedHours: 1
};
export const pageSize = 20;

const dayMillis = 86400000;
const limit = 10;
const offset = (date, days) => new Date(date.getTime() + days * dayMillis);

function dateFilter(period, today) {
  if (period === 'overdue') return { $lt: today };
  if (period === 'today') return { $gte: today, $lt: offset(today, 1) };
  if (period === 'tomorrow') return { $gte: offset(today, 1), $lt: offset(today, 2) };
  if (period === 'this-week' || period === 'next-week') {
    const sinceMonday = (today.getUTCDay() + 6) % 7;
    const start = offset(today, -sinceMonday + (period === 'next-week' ? 7 : 0));
    return { $gte: start, $lt: offset(start, 7) };
  }
}

function statusFilter(status, period) {
  const requested = status === 'unfinished' ? { $in: ['open', 'in-progress'] }
    : status === 'any' ? {} : { $eq: status };
  if (period === 'overdue') requested.$ne = 'completed';
  return Object.keys(requested).length ? requested : undefined;
}

export async function findStudentTasks({ tasks, assignments }, student, intent, today) {
  const assignmentIds = await assignments.distinct('_id', { team: student.team, archived: { $ne: true } });
  const filter = {
    assignedTo: student._id,
    team: student.team,
    assignmentId: { $in: assignmentIds }
  };
  const dueDate = dateFilter(intent.period, today);
  const status = statusFilter(intent.status, intent.period);
  if (dueDate) filter.dueDate = dueDate;
  if (status) filter.status = status;

  const [total, items] = await Promise.all([
    tasks.countDocuments(filter),
    tasks.find(filter, { projection: taskProjection }).sort({ dueDate: 1, _id: 1 }).limit(limit).toArray()
  ]);
  return { total, items };
}
