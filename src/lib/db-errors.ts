export function getDatabaseError(error: unknown) {
  const code =
    typeof error === 'object' && error !== null && 'code' in error && typeof error.code === 'string'
      ? error.code
      : undefined;

  if (code === 'HANDSHAKE_SSL_ERROR') {
    return {
      status: 503,
      message: 'MySQL TLS certificate could not be verified. Set SPRING_DATASOURCE_SSL_CA_PATH to the CA certificate provided by your database host.',
    };
  }
  if (code === 'ER_ACCESS_DENIED_ERROR') {
    return { status: 503, message: 'MySQL rejected the configured database credentials.' };
  }
  if (code === 'ENOTFOUND' || code === 'ECONNREFUSED' || code === 'ETIMEDOUT' || code === 'EHOSTUNREACH') {
    return { status: 503, message: 'The MySQL host is unreachable from this server.' };
  }
  return null;
}
