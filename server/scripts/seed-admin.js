import 'dotenv/config';
import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import { User } from '../models/index.js';
import { email, password, text } from '../utils/validation.js';

const address = email.parse(process.env.ADMIN_EMAIL);
const secret = password.parse(process.env.ADMIN_PASSWORD);
const name = text().parse(process.env.ADMIN_NAME || 'Shop Owner');
if (!process.env.MONGODB_URI) throw new Error('MONGODB_URI is required');
await mongoose.connect(process.env.MONGODB_URI);
try {
  await User.init();
  if (await User.exists({ email: address })) throw new Error('An account with this email already exists.');
  await User.create({ name, email: address, passwordHash: await bcrypt.hash(secret, 12), role: 'admin' });
  console.log('Admin created.');
} finally { await mongoose.disconnect(); }
