export function errorHandler(error, _req, res, _next) {
  if (error.code === 'LIMIT_FILE_SIZE')
    return res
      .status(413)
      .json({
        message: 'This file is too large. CVs can be up to 5 MB; profile photos up to 3 MB.',
      });
  if (error.name === 'MulterError')
    return res
      .status(400)
      .json({ message: 'Upload one file using the file field, without additional form fields.' });
  if (error.code === 11000)
    return res.status(409).json({ message: 'This record already exists. Refresh and try again.' });
  if (error.type === 'entity.parse.failed')
    return res.status(400).json({ message: 'The request contains invalid JSON.' });
  if (error.type === 'entity.too.large')
    return res.status(413).json({ message: 'This request is too large.' });
  if (error.name === 'CastError' || error.name === 'ValidationError')
    return res.status(400).json({ message: 'One or more values are invalid.' });
  if (error.name === 'MongooseServerSelectionError')
    return res.status(503).json({ message: 'Database is unavailable. Please try again shortly.' });
  const status = error.status || 500;
  if (status >= 500) console.error('Request failed:', error.message);
  res
    .status(status)
    .json({ message: status >= 500 ? 'Something went wrong. Please try again.' : error.message });
}
