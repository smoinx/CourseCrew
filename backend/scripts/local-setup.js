import { spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { createConnection } from 'node:net';
import { resolve, join, delimiter } from 'node:path';
import { setTimeout } from 'node:timers/promises';

const windows = process.platform === 'win32';
const setupOnly = process.argv.includes('--setup-only');
const debugLaunch = process.argv.includes('--debug');
const defaultMongoPort = 27018;
const defaultUri = 'mongodb://127.0.0.1:' + defaultMongoPort + '/?directConnection=true&replicaSet=rs0';

function loadLocalSettings() {
  if (!existsSync('.env')) {
    const password = process.env.DEMO_PASSWORD || randomBytes(12).toString('base64url');
    writeFileSync('.env', [
      'MONGODB_URI=' + defaultUri,
      'MONGODB_DB=assignment_lab',
      'PORT=3000',
      'DEMO_PASSWORD=' + password,
      ''
    ].join('\n'), { flag: 'wx', mode: 0o600 });
    console.log('Created backend/.env with the password for new demo accounts.');
  }
  process.loadEnvFile();
  if (!process.env.DEMO_PASSWORD) throw new Error('Set DEMO_PASSWORD in backend/.env.');
}

function localMongoPort(uri) {
  if (!/^mongodb:\/\/(127\.0\.0\.1|localhost):\d+\//.test(uri || '')) return;
  const address = new URL(uri);
  if (address.searchParams.get('replicaSet') === 'rs0' && address.searchParams.get('directConnection') === 'true') {
    return Number(address.port);
  }
}

const [major, minor] = process.versions.node.split('.').map(Number);
if (major < 22 || (major === 22 && minor < 9)) {
  throw new Error('CourseCrew requires Node.js 22.9 or newer.');
}
loadLocalSettings();
const mongoUri = process.env.MONGODB_URI;
const mongoPort = localMongoPort(mongoUri);
const directUri = 'mongodb://127.0.0.1:' + mongoPort + '/?directConnection=true';
const database = process.env.MONGODB_DB || 'assignment_lab';
const dataDir = resolve(process.env.MONGODB_DATA_DIR || (windows ? 'D:/ADBMS/mongo-data' : '../database/data'));

function pathToExecutable(name) {
  return (process.env.PATH || '').split(delimiter).filter(Boolean)
    .map(folder => join(folder, name)).find(existsSync);
}

function mongoExecutable() {
  const command = pathToExecutable(windows ? 'mongod.exe' : 'mongod');
  if (process.env.MONGODB_EXECUTABLE) return process.env.MONGODB_EXECUTABLE;
  if (command || !windows) return command;

  const roots = [
    process.env.ProgramFiles && join(process.env.ProgramFiles, 'MongoDB', 'Server'),
    'D:/MongoDB/Server', 'D:/MongoDB'
  ].filter(Boolean);
  for (const root of roots) {
    if (!existsSync(root)) continue;
    const versions = readdirSync(root, { withFileTypes: true }).filter(item => item.isDirectory())
      .map(item => item.name).sort((a, b) => b.localeCompare(a, undefined, { numeric: true }));
    const options = [join(root, 'bin', 'mongod.exe'), ...versions.map(folder => join(root, folder, 'bin', 'mongod.exe'))];
    const match = options.find(existsSync);
    if (match) return match;
  }
}

function compassExecutable() {
  const roots = [
    process.env.LOCALAPPDATA && join(process.env.LOCALAPPDATA, 'MongoDBCompass'),
    process.env.LOCALAPPDATA && join(process.env.LOCALAPPDATA, 'Programs', 'MongoDB Compass'),
    process.env.ProgramFiles && join(process.env.ProgramFiles, 'MongoDB Compass'),
    'D:/MongoDB Compass'
  ].filter(Boolean);
  for (const root of roots) {
    if (!existsSync(root)) continue;
    const versions = readdirSync(root, { withFileTypes: true }).filter(item => item.isDirectory() && item.name.startsWith('app-'))
      .map(item => item.name).sort((a, b) => b.localeCompare(a, undefined, { numeric: true }));
    const match = [root, ...versions.map(folder => join(root, folder))]
      .map(folder => join(folder, 'MongoDBCompass.exe')).find(existsSync);
    if (match) return match;
  }
  return pathToExecutable('MongoDBCompass.exe');
}

function listening(port) {
  return new Promise(resolve => {
    const socket = createConnection({ host: '127.0.0.1', port });
    const finish = result => { socket.destroy(); resolve(result); };
    socket.once('connect', () => finish(true));
    socket.once('error', () => finish(false));
    socket.setTimeout(500, () => finish(false));
  });
}

function exitCode(child) {
  return new Promise((resolve, reject) => {
    child.once('error', reject);
    child.once('exit', (code, signal) => resolve(code ?? (signal === 'SIGINT' ? 0 : 1)));
  });
}

async function runScript(name) {
  const code = await exitCode(spawn(process.execPath, [name], { stdio: 'inherit' }));
  if (code) throw new Error(name + ' failed. See the output above.');
}

async function checkRunningMongo() {
  const { MongoClient } = await import('mongodb');
  const client = new MongoClient(directUri, { serverSelectionTimeoutMS: 2000 });
  try {
    const deadline = Date.now() + 15000;
    while (Date.now() < deadline) {
      const hello = await client.db('admin').command({ hello: 1 });
      if (hello.setName !== 'rs0') throw new Error('The running service is not the CourseCrew replica set (rs0).');
      if (hello.isWritablePrimary) return;
      await setTimeout(300);
    }
    throw new Error('The rs0 replica set did not elect a primary in time.');
  } catch (error) {
    throw new Error('Port ' + mongoPort + ' is already in use. ' + error.message);
  } finally {
    await client.close();
  }
}

async function prepareMongo() {
  if (await listening(mongoPort)) return checkRunningMongo();
  const executable = mongoExecutable();
  if (!executable) throw new Error('MongoDB Community Server was not found. Install it or set MONGODB_EXECUTABLE to the full mongod.exe path.');
  mkdirSync(dataDir, { recursive: true });
  const log = join(dataDir, 'mongod.log');
  const mongo = spawn(executable, [
    '--dbpath', dataDir, '--port', String(mongoPort), '--bind_ip', '127.0.0.1',
    '--replSet', 'rs0', '--logpath', log, '--logappend'
  ], { detached: true, stdio: 'ignore', windowsHide: true });
  const started = new Promise((resolve, reject) => {
    mongo.once('spawn', resolve);
    mongo.once('error', reject);
  });
  await started;
  mongo.unref();

  const deadline = Date.now() + 12000;
  while (Date.now() < deadline && mongo.exitCode === null) {
    if (await listening(mongoPort)) {
      await runScript('scripts/init-mongo.js');
      return;
    }
    await setTimeout(250);
  }
  throw new Error('MongoDB failed to start. See ' + log);
}

function openWindowsApp(executable, args) {
  const app = spawn(executable, args, { detached: true, stdio: 'ignore', windowsHide: true });
  app.once('error', error => console.log('Could not open ' + executable + ': ' + error.message));
  app.unref();
}

function openPreview(port) {
  const url = 'http://127.0.0.1:' + port;
  console.log('CourseCrew:', url);
  console.log('Compass database:', database);
  if (!windows) return;
  if (!debugLaunch) openWindowsApp('rundll32.exe', ['url.dll,FileProtocolHandler', url]);
  const compass = compassExecutable();
  if (compass) openWindowsApp(compass, [mongoUri]);
  else console.log('Open MongoDB Compass and use the MONGODB_URI from backend/.env.');
}

async function installDependencies() {
  const needed = ['express', 'mongodb'];
  if (needed.every(name => existsSync(join('node_modules', name, 'package.json')))) return;
  console.log('Installing CourseCrew dependencies (first run)…');
  const args = ['ci', '--prefer-offline', '--no-audit', '--no-fund'];
  const command = windows ? process.env.ComSpec || 'cmd.exe' : 'npm';
  const commandArgs = windows ? ['/d', '/c', 'npm.cmd', ...args] : args;
  const result = await exitCode(spawn(command, commandArgs, { stdio: 'inherit' }));
  if (result) throw new Error('npm dependency installation failed. See the output above.');
}

try {
  await installDependencies();
  if (mongoPort) await prepareMongo();
  await runScript('../database/seed/seed.js');
  if (!setupOnly) {
    process.env.COURSECREW_PORT_FALLBACK = '1';
    const { server } = await import('../server.js');
    openPreview(server.address().port);
  }
} catch (error) {
  console.error('CourseCrew setup:', error.message);
  process.exitCode = 1;
}
