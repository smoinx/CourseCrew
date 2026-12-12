import express from 'express';
import { createServer } from 'node:http';
import { fileURLToPath } from 'node:url';
import { connect, setup } from './config/db.js';
import { api } from './routes/api.js';
import { fail } from './utils/input.js';

const { client, db } = await connect();
try {
  await setup(db);
} catch (error) {
  await client.close();
  throw error;
}
const app = express();
Object.assign(app.locals, {
  client, db, users: db.collection('users'), assignments: db.collection('assignments'),
  tasks: db.collection('tasks'), activity: db.collection('taskActivity'),
  sessions: db.collection('appSessions')
});
app.disable('x-powered-by');
app.set('trust proxy', 1);
app.use(express.json({ limit: '16kb' }));
app.use((request, response, next) => {
  request.body ??= {};
  next();
});
app.use(express.static(fileURLToPath(new URL('../frontend/', import.meta.url))));

if (process.env.PROJECT_ZIP) {
  app.get('/download', (request, response) => {
    response.download(process.env.PROJECT_ZIP, 'coursecrew-vscode.zip');
  });
}
app.use('/api', api);
app.use('/api', (request, response, next) => next(fail(404, 'API route not found.')));
app.use((error, request, response, next) => {
  if (response.headersSent) return next(error);
  if (error.code === 121) return response.status(422).json({ error: 'MongoDB rejected the document. Estimated hours must be 1–20.' });
  if (!error.status) console.error(error);
  response.status(error.status || 500).json({ error: error.status ? error.message : 'The database operation could not be completed.' });
});

const server = createServer(app);
server.on('error', async error => {
  console.error(error.message);
  await client.close();
  process.exitCode = 1;
});
server.listen(Number(process.env.PORT || 3000), process.env.HOST || '127.0.0.1', () => {
  console.log('CourseCrew listening on port', server.address().port, 'using', db.databaseName);
});
for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => server.close(async () => {
    await client.close();
    process.exit(0);
  }));
}
