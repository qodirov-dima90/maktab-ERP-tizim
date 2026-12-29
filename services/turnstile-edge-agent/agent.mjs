/**
 * MaktabOS Turnstile Local Edge Agent (Zero-dependency Node.js 22 script)
 * Runs inside the school's local network (Mini-PC / Docker) to receive
 * Hikvision / ZKTeco RFID & FaceID tap events and sync them reliably to the
 * cloud API. If internet drops, events are spooled to disk and retried.
 *
 * Usage:
 *   API_URL=https://api.maktab.uz/api/turnstile/ingest \
 *   AGENT_TOKEN=your_device_or_jwt_token \
 *   node agent.mjs
 */

import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';

const API_URL = process.env.API_URL || 'http://localhost:4000/api/turnstile/ingest';
const AGENT_TOKEN = process.env.AGENT_TOKEN || '';
const PORT = Number(process.env.EDGE_PORT || 8787);
const SPOOL_FILE = path.resolve(process.env.SPOOL_FILE || './turnstile-spool.json');
const RETRY_INTERVAL_MS = 10_000;

function readSpool() {
  try {
    if (!fs.existsSync(SPOOL_FILE)) return [];
    return JSON.parse(fs.readFileSync(SPOOL_FILE, 'utf8'));
  } catch {
    return [];
  }
}

function writeSpool(events) {
  fs.writeFileSync(SPOOL_FILE, JSON.stringify(events, null, 2), 'utf8');
}

async function sendToCloud(event) {
  const headers = { 'Content-Type': 'application/json' };
  if (AGENT_TOKEN) headers.Authorization = `Bearer ${AGENT_TOKEN}`;

  const res = await fetch(API_URL, {
    method: 'POST',
    headers,
    body: JSON.stringify(event),
  });
  return res.ok;
}

async function flushSpool() {
  const queue = readSpool();
  if (queue.length === 0) return;

  const remaining = [];
  for (const ev of queue) {
    try {
      const ok = await sendToCloud(ev);
      if (!ok) remaining.push(ev);
    } catch {
      remaining.push(ev);
    }
  }

  writeSpool(remaining);
  if (remaining.length !== queue.length) {
    console.log(`[EdgeAgent] Synced ${queue.length - remaining.length} spooled event(s), ${remaining.length} left.`);
  }
}

setInterval(() => {
  void flushSpool();
}, RETRY_INTERVAL_MS);

const server = http.createServer(async (req, res) => {
  if (req.method === 'GET' && req.url === '/health') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ status: 'ok', spooled: readSpool().length }));
    return;
  }

  if (req.method === 'POST' && req.url === '/tap') {
    let raw = '';
    req.on('data', (chunk) => {
      raw += chunk;
    });
    req.on('end', async () => {
      try {
        const body = JSON.parse(raw || '{}');
        const event = {
          cardUid: String(body.cardUid || body.employeeNoString || '').trim(),
          direction: String(body.direction || 'IN').toUpperCase() === 'OUT' ? 'OUT' : 'IN',
          tappedAt: body.tappedAt || new Date().toISOString(),
        };
        if (!event.cardUid) {
          res.writeHead(400, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: 'cardUid required' }));
          return;
        }

        let delivered = false;
        try {
          delivered = await sendToCloud(event);
        } catch {
          delivered = false;
        }

        if (!delivered) {
          const queue = readSpool();
          queue.push(event);
          writeSpool(queue);
        }

        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ accepted: true, delivered, spooled: !delivered }));
      } catch {
        res.writeHead(400, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'Invalid JSON payload' }));
      }
    });
    return;
  }

  res.writeHead(404);
  res.end('Not found');
});

server.listen(PORT, () => {
  console.log(`[EdgeAgent] Listening on http://localhost:${PORT}/tap -> forwarding to ${API_URL}`);
});
