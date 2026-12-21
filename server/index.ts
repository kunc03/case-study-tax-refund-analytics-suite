import { createServer } from 'node:http';
import { handleVortexRequest } from './app.ts';

const PORT = Number(process.env.PORT || 4200);
const HOST = process.env.HOST || '0.0.0.0';

const server = createServer((req, res) => {
  void handleVortexRequest(req, res);
});

server.listen(PORT, HOST, () => {
  console.log(`[VortexPay Suite Dummy Backend] listening at http://${HOST}:${PORT}`);
});
