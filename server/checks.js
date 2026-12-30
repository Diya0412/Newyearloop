// Turns startup problems into plain sentences.
import fs from 'fs';

export function envProblems(envFile) {
  const { MONGO_URI, JWT_SECRET, APP_URL, NODE_ENV, SMTP_HOST } = process.env;
  const fatal = [], warn = [];
  if (!fs.existsSync(envFile)) {
    const note = fs.existsSync(envFile + '.txt')
      ? 'Found .env.txt instead of .env. Rename it to .env'
      : `No file at ${envFile}. Copy .env.example to .env`;
    (MONGO_URI && JWT_SECRET ? warn : fatal).push(note); // hosts like Render have no file
  }
  if (!MONGO_URI) fatal.push('MONGO_URI is empty.');
  if (!JWT_SECRET) fatal.push('JWT_SECRET is empty.');
  if (JWT_SECRET === 'paste_a_long_random_string') {
    (NODE_ENV === 'production' ? fatal : warn).push('Replace the example JWT_SECRET with a generated secret.');
  } else if (NODE_ENV === 'production' && JWT_SECRET && Buffer.byteLength(JWT_SECRET.trim(), 'utf8') < 32) {
    fatal.push('Production JWT_SECRET must be a generated secret of at least 32 bytes.');
  }
  if (!APP_URL) warn.push('APP_URL is empty, so email links will be broken.');
  if (NODE_ENV === 'production' && APP_URL?.startsWith('http://'))
    warn.push('NODE_ENV=production needs https, so login will fail. On your laptop use NODE_ENV=development.');
  if (NODE_ENV === 'production' && process.env.APPROVAL_MODE === 'email' && !SMTP_HOST)
    warn.push('SMTP_HOST is empty, so no verify email will be sent.');
  if (process.env.APPROVAL_MODE && !['manual', 'email'].includes(process.env.APPROVAL_MODE))
    fatal.push('APPROVAL_MODE must be manual or email.');
  if (process.env.TZ_OFFSET !== undefined && !/^-?\d+$/.test(process.env.TZ_OFFSET))
    fatal.push('TZ_OFFSET must be an integer number of minutes.');
  try {
    new Intl.DateTimeFormat('en', { timeZone: process.env.CHALLENGE_TIME_ZONE || 'Asia/Kolkata' });
  } catch {
    fatal.push('CHALLENGE_TIME_ZONE must be a valid IANA timezone.');
  }
  return { fatal, warn };
}

export function mongoHint(err) {
  const m = String(err?.message || err);
  if (/querySrv|queryTxt/i.test(m))
    return 'Your network DNS could not look up the Atlas address. Set your DNS to 8.8.8.8, try a phone hotspot, or use the non-SRV (mongodb://) string from Atlas.';
  if (/bad auth|authentication failed/i.test(m))
    return 'Wrong database username or password in MONGO_URI. A password with @ : / ? # must be URL encoded (@ is %40).';
  if (/whitelist|IP that isn|Atlas cluster/i.test(m))
    return 'Atlas refused the connection. In Atlas > Network Access add your current IP, and check the cluster is not paused.';
  if (/ECONNREFUSED/i.test(m))
    return 'MongoDB is not running at that address. Start the MongoDB service, or use an Atlas link in MONGO_URI.';
  if (/ENOTFOUND|EAI_AGAIN/i.test(m))
    return 'The database host name was not found. Check MONGO_URI and your internet.';
  if (/scheme|parse|URI|must be escaped/i.test(m))
    return 'MONGO_URI is not written correctly. It must start with mongodb:// or mongodb+srv://';
  return 'Could not connect to MongoDB. Read the error in the server terminal.';
}

// Log driver metadata only. Raw connection errors can include endpoints or credentials.
export function mongoFailureDetails(err) {
  const pending = [err];
  const codes = new Set();
  const seen = new Set();
  const servers = err?.reason?.servers;
  if (servers instanceof Map) {
    for (const server of servers.values()) pending.push(server.error);
  }
  while (pending.length && seen.size < 20) {
    const error = pending.shift();
    if (!error || typeof error !== 'object' || seen.has(error)) continue;
    seen.add(error);
    if (Number.isSafeInteger(error.code)) codes.add(String(error.code));
    if (typeof error.code === 'string' &&
        /^(?:ECONN(?:REFUSED|RESET|ABORTED)|ENETUNREACH|EHOSTUNREACH|ETIMEDOUT|ENOTFOUND|EAI_AGAIN|ESERVFAIL|EREFUSED|ERR_SSL_[A-Z0-9_]+|ERR_TLS_[A-Z0-9_]+|CERT_HAS_EXPIRED|UNABLE_TO_VERIFY_LEAF_SIGNATURE|DEPTH_ZERO_SELF_SIGNED_CERT|SELF_SIGNED_CERT_IN_CHAIN|UNABLE_TO_GET_ISSUER_CERT_LOCALLY)$/.test(error.code)) {
      codes.add(error.code);
    }
    pending.push(error.cause);
    if (Array.isArray(error.errors)) pending.push(...error.errors.slice(0, 20));
  }
  const topology = err?.reason?.type;
  return {
    topology: ['Unknown', 'Single', 'Sharded', 'ReplicaSetNoPrimary', 'ReplicaSetWithPrimary', 'LoadBalanced'].includes(topology)
      ? topology : 'unavailable',
    knownServers: servers instanceof Map ? servers.size : 0,
    codes: [...codes].sort(),
  };
}
