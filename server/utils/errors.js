export class HttpError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}
export const fail = (status, message) => { throw new HttpError(status, message); };
export const parse = (schema, data) => {
  const result = schema.safeParse(data);
  if (!result.success) fail(400, result.error.issues.map(i => (i.path.join('.') || 'Request') + ': ' + i.message).join('; '));
  return result.data;
};
export function errorHandler(err, req, res, next) {
  if (res.headersSent) return next(err);
  if (err.code === 11000) return res.status(409).json({ error: 'A record with that value already exists.' });
  if (err.name === 'MulterError') return res.status(err.code === 'LIMIT_FILE_SIZE' ? 413 : 400).json({
    error: err.code === 'LIMIT_FILE_SIZE' ? 'The prepared image exceeds the server limit. Please try again.' : 'Invalid image upload.'
  });
  if (err.name === 'CastError' || err.name === 'SyntaxError') return res.status(400).json({ error: 'Invalid request.' });
  if (!err.status) console.error(err);
  res.status(err.status || 500).json({ error: err.status ? err.message : 'An unexpected error occurred.' });
}
export const escapeRegex = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
