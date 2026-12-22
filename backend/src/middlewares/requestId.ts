import { randomUUID } from 'node:crypto';
import type { RequestHandler } from 'express';
import { REQUEST_ID_HEADER } from '@/config/constants';

const SAFE_ID = /^[A-Za-z0-9\-_.]{8,64}$/;

/** Assigns a correlation ID (honouring a well-formed inbound X-Request-Id) and echoes it back. */
export const requestId: RequestHandler = (req, res, next) => {
  const inbound = req.get(REQUEST_ID_HEADER);
  req.id = inbound && SAFE_ID.test(inbound) ? inbound : randomUUID();
  res.setHeader(REQUEST_ID_HEADER, req.id);
  next();
};
