import http, { type RequestListener } from 'node:http';
import type { AddressInfo } from 'node:net';

/** Headers that describe a single connection and must not be forwarded. */
const HOP_BY_HOP = new Set(['connection', 'keep-alive', 'transfer-encoding', 'upgrade']);
const NO_BODY_STATUSES = new Set([204, 205, 304]);

/**
 * Adapts a Node request listener (the Express app) to the web Request/Response API used by Netlify
 * Functions. Requests go through a real HTTP server on loopback, so raw bodies, multiple Set-Cookie
 * headers and binary downloads behave exactly as they do on a normal server.
 */
export function createFetchHandler(listener: RequestListener) {
  let listening: Promise<number> | undefined;

  const getPort = () =>
    (listening ??= new Promise<number>((resolve, reject) => {
      const server = http.createServer(listener);
      server.once('error', reject);
      server.listen(0, '127.0.0.1', () => {
        server.unref();
        resolve((server.address() as AddressInfo).port);
      });
    }));

  return async (request: Request, clientIp: string): Promise<Response> => {
    const [port, body] = await Promise.all([getPort(), request.arrayBuffer()]);
    const url = new URL(request.url);

    const headers: http.OutgoingHttpHeaders = {};
    request.headers.forEach((value, name) => {
      if (!HOP_BY_HOP.has(name)) headers[name] = value;
    });
    headers.host = url.host;
    // Overwrite rather than append: a client-supplied value must never reach rate limiting or audit.
    headers['x-forwarded-for'] = clientIp;
    headers['x-forwarded-proto'] = url.protocol.replace(':', '');
    // Netlify's CDN compresses responses for the browser.
    delete headers['accept-encoding'];
    if (body.byteLength > 0) headers['content-length'] = body.byteLength;

    return new Promise<Response>((resolve, reject) => {
      const proxied = http.request(
        {
          host: '127.0.0.1',
          port,
          method: request.method,
          path: url.pathname + url.search,
          headers,
          agent: false,
        },
        (res) => {
          const chunks: Buffer[] = [];
          res.on('data', (chunk: Buffer) => chunks.push(chunk));
          res.once('error', reject);
          res.once('end', () => {
            const responseHeaders = new Headers();
            for (const [name, values] of Object.entries(res.headersDistinct)) {
              if (HOP_BY_HOP.has(name)) continue;
              for (const value of values ?? []) responseHeaders.append(name, value);
            }
            const status = res.statusCode ?? 502;
            resolve(
              new Response(NO_BODY_STATUSES.has(status) ? null : Buffer.concat(chunks), {
                status,
                headers: responseHeaders,
              }),
            );
          });
        },
      );
      proxied.once('error', reject);
      proxied.end(Buffer.from(body));
    });
  };
}
