import { setTimeout } from 'node:timers/promises';
import { MongoClient } from 'mongodb';

if (!process.env.MONGODB_URI) throw new Error('Set MONGODB_URI in backend/.env or run npm run setup.');
const uri = new URL(process.env.MONGODB_URI);
if (uri.protocol !== 'mongodb:' || !['localhost', '127.0.0.1'].includes(uri.hostname)) {
  throw new Error('This initializer is for a single local MongoDB instance.');
}
const name = uri.searchParams.get('replicaSet') || 'rs0';
const port = uri.port || '27017';
uri.searchParams.delete('replicaSet');
uri.searchParams.set('directConnection', 'true');

const client = await MongoClient.connect(uri.toString(), { serverSelectionTimeoutMS: 5000 });
try {
  const admin = client.db('admin');
  try {
    await admin.command({
      replSetInitiate: { _id: name, members: [{ _id: 0, host: 'localhost:' + port }] }
    });
  } catch (error) {
    if (error.codeName !== 'AlreadyInitialized') throw error;
  }
  for (let attempt = 0; attempt < 30; attempt += 1) {
    const hello = await admin.command({ hello: 1 });
    if (hello.isWritablePrimary && hello.setName === name) {
      console.log('MongoDB replica set', name, 'is ready on port', port);
      break;
    }
    if (attempt === 29) throw new Error('The local replica set did not elect a primary. Check the mongod log.');
    await setTimeout(1000);
  }
} finally {
  await client.close();
}
