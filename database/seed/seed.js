import { connect, setup } from '../../backend/config/db.js';
import { hashPassword, stableId } from '../../backend/utils/passwords.js';

const demoPassword = process.env.DEMO_PASSWORD;
if (!demoPassword) throw new Error('Set DEMO_PASSWORD in backend/.env or run npm run setup.');
const team = 'Team A';
const users = [
  { name: 'Ms. Khan', email: 'teacher@lab.test', role: 'teacher' },
  { name: 'Ayesha Ali', email: 'ayesha@lab.test', role: 'student', team },
  { name: 'Bilal Ahmed', email: 'bilal@lab.test', role: 'student', team },
  ...Array.from({ length: 98 }, (_, index) => ({
    name: 'Archive Student ' + (index + 1),
    email: 'archive' + (index + 1) + '@lab.test',
    role: 'student',
    team
  }))
].map(user => ({ ...user, _id: stableId(user.email) }));

const examples = [
  { key: 'schema', title: 'Design MongoDB schema', estimatedHours: 3, days: 2 },
  { key: 'slides', title: 'Prepare final presentation', estimatedHours: 2, days: 5 },
  { key: 'api', title: 'Implement the assignment API', estimatedHours: 4, days: 3, assignedTo: users[1]._id },
  { key: 'diagram', title: 'Review team workflow diagram', estimatedHours: 2, days: 1, assignedTo: users[2]._id, status: 'completed' }
];

async function seedUsers(db) {
  const passwordHash = hashPassword(demoPassword);
  await db.collection('users').bulkWrite(users.map(user => ({
    updateOne: { filter: { _id: user._id }, update: { $setOnInsert: { ...user, ...(user.email.startsWith('archive') ? {} : { passwordHash }) } }, upsert: true }
  })));
}

async function seedAssignments(db, start, mainId, archiveId) {
  for (const item of [
    { _id: mainId, title: 'Database Systems Project', description: 'Build and demonstrate a MongoDB-backed web app.' },
    { _id: archiveId, title: 'Practice Task Archive', description: 'Historical tasks for the indexing and pagination demo.', archived: true }
  ]) {
    await db.collection('assignments').updateOne(
      { _id: item._id },
      { $setOnInsert: { ...item, team, createdBy: users[0]._id, createdAt: start } },
      { upsert: true }
    );
  }

}

async function seedSampleTasks(tasks, start, mainId) {
  for (const example of examples) {
    const _id = stableId(example.key);
    const assignedTo = example.assignedTo || null;
    await tasks.updateOne({ _id }, { $setOnInsert: {
      _id, title: example.title, assignmentId: mainId, team, assignedTo,
      status: example.status || (assignedTo ? 'in-progress' : 'open'),
      dueDate: new Date(start.getTime() + example.days * 86400000),
      estimatedHours: example.estimatedHours, createdAt: start
    } }, { upsert: true });
  }

}

async function seedArchive(tasks, start, archiveId) {
  for (let offset = 0; offset < 10000; offset += 1000) {
    const batch = Array.from({ length: 1000 }, (_, index) => {
      const number = offset + index;
      return {
        _id: stableId('archive-task-' + number), title: 'Practice Task ' + (number + 1),
        assignmentId: archiveId, team, assignedTo: users[1 + number % 100]._id,
        status: number % 3 ? 'completed' : 'in-progress',
        dueDate: new Date(Date.UTC(2025, 0, 1 + number % 90)),
        estimatedHours: 1 + number % 10, createdAt: start
      };
    });
    const existing = await tasks.find({ _id: { $in: batch.map(task => task._id) } }, { projection: { _id: 1 } }).toArray();
    const existingIds = new Set(existing.map(task => task._id.toString()));
    const missing = batch.filter(task => !existingIds.has(task._id.toString()));
    if (missing.length) await tasks.insertMany(missing);
  }
}

const { client, db } = await connect();
try {
  await setup(db);
  const start = new Date();
  const mainId = stableId('database-project');
  const archiveId = stableId('archive-assignment');
  const tasks = db.collection('tasks');
  await seedUsers(db);
  await seedAssignments(db, start, mainId, archiveId);
  await seedSampleTasks(tasks, start, mainId);
  await seedArchive(tasks, start, archiveId);
  console.log('Database:', db.databaseName);
  console.log('Seeded historical tasks:', await tasks.countDocuments({ assignmentId: archiveId }));
  console.log('Demo users: teacher@lab.test, ayesha@lab.test, bilal@lab.test');
} finally {
  await client.close();
}
