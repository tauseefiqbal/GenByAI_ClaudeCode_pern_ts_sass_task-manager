import express from 'express';
import { describe, expect, it } from 'vitest';
import { createFetchHandler } from '@/netlify/adapter';

const app = express();
app.set('trust proxy', 1);
app.post('/raw', express.raw({ type: '*/*' }), (req, res) => {
  res.json({ body: (req.body as Buffer).toString('hex'), ip: req.ip, query: req.query });
});
app.get('/cookies', (_req, res) => {
  res.cookie('a', '1').cookie('b', '2').status(204).end();
});
app.get('/chunked', (_req, res) => {
  res.write('é,1\r\n');
  res.end('ü,2\r\n');
});

const handle = createFetchHandler(app);

describe('Netlify fetch adapter', () => {
  it('forwards raw bytes and the query, and ignores a spoofed client IP', async () => {
    const res = await handle(
      new Request('https://app.test/raw?q=a%20b', {
        method: 'POST',
        body: new Uint8Array([0, 255, 13, 10]),
        headers: { 'content-type': 'application/octet-stream', 'x-forwarded-for': '6.6.6.6' },
      }),
      '203.0.113.7',
    );
    expect(await res.json()).toEqual({ body: '00ff0d0a', ip: '203.0.113.7', query: { q: 'a b' } });
  });

  it('keeps multiple cookies and supports empty responses', async () => {
    const res = await handle(new Request('https://app.test/cookies'), '203.0.113.7');
    expect(res.status).toBe(204);
    expect(res.headers.getSetCookie()).toEqual(['a=1; Path=/', 'b=2; Path=/']);
  });

  it('returns chunked, multi-byte responses unchanged', async () => {
    const res = await handle(new Request('https://app.test/chunked'), '203.0.113.7');
    expect(await res.text()).toBe('é,1\r\nü,2\r\n');
  });
});
