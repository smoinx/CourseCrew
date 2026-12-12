import { MongoClient } from 'mongodb';
import { installValidators } from '../../database/schema/validators.js';
import { createIndexes } from '../../database/indexes/indexes.js';

export async function connect() {
  if (!process.env.MONGODB_URI) throw new Error('Set MONGODB_URI in backend/.env or run npm run setup.');
  const client = new MongoClient(process.env.MONGODB_URI, { serverSelectionTimeoutMS: 6000 });
  try {
    await client.connect();
    const db = client.db(process.env.MONGODB_DB || 'assignment_lab');
    const hello = await db.command({ hello: 1 });
    if (!hello.setName && hello.msg !== 'isdbgrid') {
      throw new Error('Use a MongoDB replica set or Atlas. The claim workflow requires transactions.');
    }
    return { client, db };
  } catch (error) {
    await client.close();
    throw error;
  }
}

export async function setup(db) {
  await installValidators(db);
  await createIndexes(db);
}
