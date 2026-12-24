import { EventEmitter } from 'node:events';

export function createLiveHub() {
  const events = new EventEmitter();
  events.setMaxListeners(0);
  return events;
}

// Change streams publish only invalidation topics. Documents stay behind the
// normal authenticated API, including when several API instances are running.
export function publishChange(hub, change) {
  const collection = change.ns?.coll;
  const doc = change.fullDocument;
  if (collection === 'orders' && doc?.customer) hub.emit('change', { topic: 'orders', customer: String(doc.customer) });
  if (['products', 'categories'].includes(collection)) hub.emit('change', { topic: 'catalog' });
  if (collection === 'shopsettings') hub.emit('change', { topic: 'settings' });
  if (collection === 'notifications' && doc?.user) hub.emit('change', { topic: 'notifications', user: String(doc.user) });
  if (collection === 'users') hub.emit('change', { topic: 'customers', adminOnly: true });
}

export function watchChanges(db, hub) {
  let stream, retry, stopped = false;
  function start() {
    if (stopped) return;
    try {
      stream = db.watch([{ $match: { 'ns.coll': { $in: ['orders', 'products', 'categories', 'shopsettings', 'notifications', 'users'] },
        operationType: { $in: ['insert', 'update', 'replace', 'delete'] } } }], { fullDocument: 'updateLookup' });
      stream.on('change', change => publishChange(hub, change));
      stream.on('error', restart);
      stream.on('close', restart);
    } catch { restart(); }
  }
  function restart() {
    if (stopped || retry) return;
    retry = setTimeout(() => { retry = null; start(); }, 5000);
    retry.unref();
  }
  start();
  return async () => { stopped = true; clearTimeout(retry); await stream?.close(); };
}
