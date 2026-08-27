export function loadConfig(env = process.env) {
  const jwtSecret = env.JWT_SECRET;
  if (!jwtSecret || jwtSecret.length < 32) {
    throw new Error('Missing required JWT_SECRET (minimum 32 characters).');
  }

  return {
    host: env.HOST || '0.0.0.0',
    port: Number(env.PORT || 3000),
    dbPath: env.DATABASE_PATH || './data/fanpower.sqlite',
    jwtSecret,
    dzjInviteCode: env.DZJ_INVITE_CODE || null,
  };
}
