import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { randomBytes } from 'node:crypto';
import { spawn } from 'node:child_process';
import { parse as parseEnv } from 'dotenv';
import { MongoMemoryReplSet } from 'mongodb-memory-server';
import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import { User } from '../models/index.js';

const root = dirname(dirname(dirname(fileURLToPath(import.meta.url))));
const serverDir = join(root, 'server');
const envPath = join(serverDir, '.env');
const dbPath = join(serverDir, '.cache', 'local-mongo');
const uri = 'mongodb://127.0.0.1:27028/sgkpp?replicaSet=rs0&directConnection=true';
const randomSecret = () => randomBytes(32).toString('hex');
try {
  await writeFile(envPath, [
    'NODE_ENV=development', 'PORT=5000', 'MONGODB_URI=' + uri,
    'JWT_SECRET=' + randomSecret(), 'CLIENT_ORIGINS=http://localhost:5173',
    'SHOP_TIMEZONE=Asia/Kolkata', 'CLOUDINARY_CLOUD_NAME=', 'CLOUDINARY_API_KEY=',
    'CLOUDINARY_API_SECRET=', 'ADMIN_EMAIL=owner@sgkpp.invalid',
    'ADMIN_PASSWORD=' + randomSecret(), 'ADMIN_NAME=Shop Owner', ''
  ].join('\n'), { flag: 'wx' });
  console.log('Created local development configuration in server/.env.');
} catch (err) { if (err.code !== 'EEXIST') throw err; }
const env = parseEnv(await readFile(envPath));
if (env.NODE_ENV !== 'development' || env.MONGODB_URI !== uri)
  throw new Error('Existing server/.env uses a different configuration. Run npm run dev with that configuration.');
await mkdir(dbPath, { recursive: true });
let db, child, stopping = false;
async function stop(code = 0) {
  if (stopping) return;
  stopping = true;
  if (child && !child.killed) child.kill();
  await mongoose.disconnect().catch(() => {});
  if (db) await db.stop({ doCleanup: false });
  process.exit(code);
}
process.on('SIGINT', () => stop());
process.on('SIGTERM', () => stop());
try {
  db = await MongoMemoryReplSet.create({
    instanceOpts: [{ port: 27028, dbPath }],
    replSet: { name: 'rs0', count: 1, storageEngine: 'wiredTiger', ip: '127.0.0.1' }
  });
  await mongoose.connect(uri);
  await User.init();
  if (env.ADMIN_EMAIL && env.ADMIN_PASSWORD) {
    const existing = await User.findOne({ email: env.ADMIN_EMAIL.toLowerCase() });
    if (!existing) {
      if (Buffer.byteLength(env.ADMIN_PASSWORD) > 72 || env.ADMIN_PASSWORD.length < 10)
        throw new Error('Local admin password must be 10–72 bytes.');
      await User.create({ name: env.ADMIN_NAME || 'Shop Owner', email: env.ADMIN_EMAIL,
        passwordHash: await bcrypt.hash(env.ADMIN_PASSWORD, 12), role: 'admin' });
      console.log('Local owner account provisioned from server/.env.');
    } else if (existing.role !== 'admin') throw new Error('Local admin email belongs to a customer.');
  }
  await mongoose.disconnect();
  const windows = process.platform === 'win32';
  child = spawn(windows ? 'npm.cmd' : 'npm', ['run', 'dev'], { cwd: root, stdio: 'inherit', shell: windows });
  child.on('error', err => { console.error(err.message); stop(1); });
  child.on('exit', code => stop(code || 0));
  console.log('Local website: http://localhost:5173');
} catch (err) {
  console.error(err.message);
  await stop(1);
}
