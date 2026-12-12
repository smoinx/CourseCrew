import { createHash, randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';
import { ObjectId } from 'mongodb';

export function publicUser({ _id, name, role, team }) {
  return { _id, name, role, team };
}

export function stableId(key) {
  return new ObjectId(createHash('sha256').update(key).digest('hex').slice(0, 24));
}

export function hashPassword(password) {
  const salt = randomBytes(16).toString('hex');
  return salt + ':' + scryptSync(password, salt, 64).toString('hex');
}

export function checkPassword(password, stored) {
  const [salt, hash] = stored.split(':');
  return timingSafeEqual(scryptSync(password, salt, 64), Buffer.from(hash, 'hex'));
}
