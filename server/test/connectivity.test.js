import test from 'node:test';
import assert from 'node:assert/strict';
import { mongoFailureDetails } from '../checks.js';

test('MongoDB diagnostics preserve transport codes without logging credentials or addresses', () => {
  const diagnostic = mongoFailureDetails({
    message: 'Example private connection details',
    reason: {
      type: 'ReplicaSetNoPrimary',
      servers: new Map([
        ['private-host.example', { error: { cause: { code: 'ERR_SSL_TLSV1_ALERT_INTERNAL_ERROR' } } }],
        ['another-private-host.example', { error: { code: 'unrecognized private value' } }],
        ['third-private-host.example', { error: { cause: { errors: [{ code: 'ETIMEDOUT' }, { code: 18 }] } } }],
      ]),
    },
  });
  assert.deepEqual(diagnostic, {
    topology: 'ReplicaSetNoPrimary',
    knownServers: 3,
    codes: ['18', 'ERR_SSL_TLSV1_ALERT_INTERNAL_ERROR', 'ETIMEDOUT'],
  });
});
