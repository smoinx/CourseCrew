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

export const server = createServer(app);
const host = process.env.HOST || '127.0.0.1';
const requestedPort = Number(process.env.PORT || 3000);

function listen(port) {
  return new Promise((resolve, reject) => {
    const onError = error => {
      server.off('listening', onListening);
      reject(error);
    };
    const onListening = () => {
      server.off('error', onError);
      resolve();
    };
    server.once('error', onError);
    server.once('listening', onListening);
    server.listen(port, host);
  });
}

async function start() {
  try {
    await listen(requestedPort);
  } catch (error) {
    if (error.code !== 'EADDRINUSE' || process.env.COURSECREW_PORT_FALLBACK !== '1') throw error;
    console.log('Port', requestedPort, 'is busy. Using a free port.');
    await listen(0);
  }
}

try {
  await start();
} catch (error) {
  await client.close();
  throw error;
}
console.log('CourseCrew listening on port', server.address().port, 'using', db.databaseName);

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => server.close(async () => {
    await client.close();
    process.exit(0);
  }));
}
