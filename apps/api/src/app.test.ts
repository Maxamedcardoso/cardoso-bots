import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from './app.js';

describe('CARDOSO BOTS Phase 1 API', () => {
  let tempDataDir: string;
  let app: ReturnType<typeof createApp>;

  beforeAll(async () => {
    tempDataDir = await fs.mkdtemp(path.join(os.tmpdir(), 'cardoso-api-test-'));
    app = createApp({
      nodeEnv: 'test',
      supportDataDir: tempDataDir,
      authDataDir: tempDataDir,
      disableRateLimit: true,
    });
  });

  afterAll(async () => {
    await fs.rm(tempDataDir, { recursive: true, force: true });
  });

  it('GET /api/health returns healthy Phase 5 status', async () => {
    const response = await request(app).get('/api/health');
    expect(response.status).toBe(200);
    expect(response.body.status).toBe('ok');
    expect(response.body.service).toBe('cardoso-bots-api');
    expect(response.body.phase).toBe(5);
  });

  it('GET /api/bots returns all 10 bots and supports category & search filters', async () => {
    const allRes = await request(app).get('/api/bots');
    expect(allRes.status).toBe(200);
    expect(allRes.body.total).toBe(10);

    const voiceRes = await request(app).get('/api/bots?search=whisper');
    expect(voiceRes.status).toBe(200);
    expect(voiceRes.body.total).toBe(1);
    expect(voiceRes.body.bots[0].slug).toBe('cardoso-voice-ai');

    const modRes = await request(app).get('/api/bots?category=moderation-safety');
    expect(modRes.status).toBe(200);
    expect(modRes.body.total).toBe(1);
    expect(modRes.body.bots[0].slug).toBe('cardoso-moderator');
  });

  it('GET /api/bots/:slug returns single bot details or 404', async () => {
    const found = await request(app).get('/api/bots/cardoso-translator');
    expect(found.status).toBe(200);
    expect(found.body.bot.name).toBe('CARDOSO TRANSLATOR');

    const missing = await request(app).get('/api/bots/unknown-module');
    expect(missing.status).toBe(404);
  });

  it('GET /api/platform/status exposes roadmap phases and free-first matrix', async () => {
    const res = await request(app).get('/api/platform/status');
    expect(res.status).toBe(200);
    expect(res.body.brand).toBe('CARDOSO BOTS');
    expect(res.body.currentPhase).toBe(5);
    expect(res.body.phases).toHaveLength(8);
    expect(res.body.freeFirstMatrix.length).toBeGreaterThanOrEqual(5);
  });

  it('GET /api/voice/status returns single-speaker MVP privacy guarantees and binary diagnostics', async () => {
    const res = await request(app).get('/api/voice/status');
    expect(res.status).toBe(200);
    expect(res.body.mode).toBe('single-speaker-mvp');
    expect(res.body.zeroSecretRecording).toBe(true);
    expect(res.body.storeRecordingsByDefault).toBe(false);
    expect(res.body.binaries).toHaveLength(3);
  });

  it('POST /api/support/inquiries validates input and persists real records locally', async () => {
    const invalidRes = await request(app).post('/api/support/inquiries').send({
      name: 'A',
      email: 'not-an-email',
      topic: 'general',
      serverSize: 'under-100',
      message: 'too short',
    });
    expect(invalidRes.status).toBe(400);
    expect(invalidRes.body.error).toBe('Validation failed');

    const validRes = await request(app).post('/api/support/inquiries').send({
      name: 'Mohamed Ali',
      email: 'mohamed@example.com',
      topic: 'self-hosting',
      serverSize: '100-1000',
      message: 'We want to deploy CARDOSO AI and Translator for our Somali-English community.',
    });

    expect(validRes.status).toBe(201);
    expect(validRes.body.referenceId).toMatch(/^CB-\d{8}-[A-F0-9]{6}$/);

    const savedLog = await fs.readFile(path.join(tempDataDir, 'support-inquiries.jsonl'), 'utf8');
    expect(savedLog).toContain(validRes.body.referenceId);
    expect(savedLog).toContain('mohamed@example.com');
  });
});
