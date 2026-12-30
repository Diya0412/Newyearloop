import { get } from 'node:https';
import { isIP } from 'node:net';

// Opt-in for Atlas connectivity triage. Log only the service's observed
// public IPv4 addresses and never send URIs or credentials to the probe.
export function startRenderEgressDiagnostics(isDatabaseConnected) {
  if (process.env.RENDER_EGRESS_DIAGNOSTICS !== '1') return;

  const observed = new Set();
  const endpoints = ['https://checkip.amazonaws.com/', 'https://api.ipify.org/'];
  function sample() {
    if (isDatabaseConnected()) return;
    for (const endpoint of endpoints) {
      const req = get(endpoint, { agent: false, family: 4, timeout: 5000 }, res => {
        if (res.statusCode !== 200) {
          res.resume();
          return;
        }
        let value = '';
        res.setEncoding('utf8');
        res.on('data', chunk => {
          value += chunk;
          if (value.length > 64) req.destroy();
        });
        res.on('end', () => {
          const address = value.trim();
          if (isIP(address) === 4 && !observed.has(address)) {
            observed.add(address);
            console.log('Observed Render outbound IPv4:', address);
          }
        });
      });
      req.on('timeout', () => req.destroy());
      req.on('error', () => {});
    }
  }

  sample();
  setTimeout(sample, 8000).unref();
  setTimeout(sample, 20000).unref();
}
