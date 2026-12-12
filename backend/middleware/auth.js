import { createHash, randomBytes } from 'node:crypto';
import { checkPassword, publicUser } from '../utils/passwords.js';
import { fail, requiredText } from '../utils/input.js';

const sessionHash = token => createHash('sha256').update(token).digest('hex');
const cookieToken = request => (request.headers.cookie || '').match(/(?:^|;\s*)lab_session=([a-f0-9]{64})(?:;|$)/)?.[1];
const cookieOptions = request => ({
  httpOnly: true, secure: request.secure, sameSite: 'lax', path: '/'
});

export function only(role) {
  return (request, response, next) => {
    if (request.user.role !== role) return next(fail(403, 'This action requires the ' + role + ' role.'));
    next();
  };
}

export async function login(request, response) {
  const { users, sessions } = request.app.locals;
  const email = requiredText(request.body.email, 254, 'Email').toLowerCase();
  const password = requiredText(request.body.password, 128, 'Password');
  const user = await users.findOne({ email });
  if (!user?.passwordHash || !checkPassword(password, user.passwordHash)) throw fail(401, 'Email or password is incorrect.');
  const previousToken = cookieToken(request);
  if (previousToken) await sessions.deleteOne({ _id: sessionHash(previousToken) });
  const token = randomBytes(32).toString('hex');
  const maxAge = 8 * 60 * 60 * 1000;
  await sessions.insertOne({ _id: sessionHash(token), userId: user._id, expiresAt: new Date(Date.now() + maxAge) });
  response.cookie('lab_session', token, { ...cookieOptions(request), maxAge });
  response.json(publicUser(user));
}

export async function logout(request, response) {
  const { sessions } = request.app.locals;
  const token = cookieToken(request);
  if (token) await sessions.deleteOne({ _id: sessionHash(token) });
  response.clearCookie('lab_session', cookieOptions(request)).sendStatus(204);
}

export async function authenticate(request, response, next) {
  const { users, sessions } = request.app.locals;
  const token = cookieToken(request);
  const session = token && await sessions.findOne({ _id: sessionHash(token), expiresAt: { $gt: new Date() } });
  const user = session && await users.findOne({ _id: session.userId });
  if (!user) throw fail(401, 'Sign in to continue.');
  request.user = publicUser(user);
  next();
}

export function me(request, response) {
  response.json(request.user);
}
