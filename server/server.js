import mongoose from 'mongoose';
import { readEnv } from './config/env.js';
import { createApp } from './app.js';
import { ShopSettings } from './models/index.js';
import { migratePickupOnly } from './migrations/pickup-only.js';
import { createLiveHub, watchChanges } from './services/live.js';

const config = readEnv();
await mongoose.connect(config.mongoUri);
// Build unique indexes before accepting traffic.
await Promise.all(Object.values(mongoose.models).map(model => model.init()));
await migratePickupOnly();
await ShopSettings.updateOne({ _id: 'shop' }, { $setOnInsert: { open: false } }, { upsert: true });
const hub = createLiveHub();
const stopWatching = watchChanges(mongoose.connection.db, hub);
const server = createApp(config, hub).listen(config.port, () => console.log('API listening on port ' + config.port));
for (const signal of ['SIGTERM', 'SIGINT']) {
  process.on(signal, async () => {
    await stopWatching();
    server.close(async () => { await mongoose.disconnect(); process.exit(0); });
    setTimeout(() => process.exit(0), 5000).unref();
  });
}
