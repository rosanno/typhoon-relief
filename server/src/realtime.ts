import type { Server } from 'node:http';
import { WebSocketServer, WebSocket } from 'ws';
import { q, CENTERS_SQL } from './db.js';

let wss: WebSocketServer | null = null;

export async function publicCenters() {
  return q(
    `SELECT id, name, barangay, address, contact, lat, lng, capacity, occupancy, status
     FROM (${CENTERS_SQL}) x ORDER BY name`,
  );
}

export function attachRealtime(server: Server) {
  wss = new WebSocketServer({ server, path: '/ws' });
  wss.on('connection', async (ws) => {
    ws.send(JSON.stringify({ type: 'centers', data: await publicCenters() }));
  });
}

/** Push fresh occupancy to every connected public page and staff client. */
export async function broadcastCenters() {
  if (!wss) return;
  const msg = JSON.stringify({ type: 'centers', data: await publicCenters() });
  for (const c of wss.clients) if (c.readyState === WebSocket.OPEN) c.send(msg);
}
