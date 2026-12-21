import type { IncomingMessage, ServerResponse } from 'node:http';
import { handleVortexRequest } from '../server/app.ts';

export default function handler(req: IncomingMessage, res: ServerResponse) {
  return handleVortexRequest(req, res);
}
