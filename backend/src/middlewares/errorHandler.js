function errorHandler(err, req, res, next) {
  const isCredentialsError =
    err?.name === 'CredentialsProviderError' ||
    (typeof err?.message === 'string' &&
      err.message.includes('Could not load credentials from any providers'));

  const statusCode = isCredentialsError ? 503 : err.statusCode || 500;
  const message = isCredentialsError
    ? 'AWS credentials are missing. Configure AWS_ACCESS_KEY_ID and AWS_SECRET_ACCESS_KEY in backend/.env or run aws configure, then restart backend.'
    : err.message || 'Internal server error';

  if (statusCode >= 500) {
    console.error('[ERROR]', err);
  }

  res.status(statusCode).json({
    message,
  });
}

module.exports = errorHandler;
