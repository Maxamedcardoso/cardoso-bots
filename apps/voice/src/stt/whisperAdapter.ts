import { execFile } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);

export interface SpeechToTextResult {
  transcript: string;
  engine: string;
  durationMs: number;
}

export interface SpeechToTextAdapter {
  readonly name: string;
  isConfigured(): boolean;
  transcribeWav(wavBuffer: Buffer): Promise<SpeechToTextResult>;
}

const WHISPER_HALLUCINATION_PATTERNS: readonly RegExp[] = [
  /^(\[.*\]|\(.*\))$/i,
  /^(thank you|thanks|thanks for watching|thank you for watching|subtitles by|subscribe|bye|you|okay|ok|uh|um|hmm|ah|oh)[\s.!?,]*$/i,
  /amara\.org|mbc|copyright|captioned by/i,
  /^[\s.,!?;:\-–—…]+$/,
];

/**
 * Filters out common Whisper silence/noise hallucinations so CARDOSO VOICE AI
 * never responds to background static, coughs, or empty room audio.
 */
export function isNoiseOrHallucinationTranscript(rawText: string): boolean {
  const cleaned = rawText
    .replace(/\[[^\]]*\]/g, ' ')
    .replace(/\([^)]*\)/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (cleaned.length < 2) return true;
  if (!/[a-zA-Z0-9\u0600-\u06FF]/.test(cleaned)) return true;

  return WHISPER_HALLUCINATION_PATTERNS.some((pattern) => pattern.test(cleaned));
}

const MULTILINGUAL_SOMALI_WHISPER_PROMPT =
  'Asc, Assalamu calaykum, wcs, sidee tahay, walaal, saaxiib, alx, iwaran, kawaran, maxaa cusub, mahadsanid, Cardoso, Soomaali, waxaan rabaa, ii sheeg, maxay tahay, fadlan, haye, fiican, Hello, English, السلام عليكم';

/**
 * Free-tier Groq Whisper Speech-to-Text adapter (`whisper-large-v3`).
 * Full 32-layer decoder gives dramatically stronger Somali, Arabic, and English accuracy
 * with ZERO local RAM spike and strictly in-memory transmission (never writes audio to disk).
 */
export class GroqWhisperSttAdapter implements SpeechToTextAdapter {
  public readonly name = 'groq-whisper-large-v3';
  private readonly apiKey: string;
  private readonly baseUrl: string;
  private readonly model: string;
  private readonly timeoutMs: number;

  constructor(options: {
    apiKey?: string;
    baseUrl?: string;
    model?: string;
    timeoutMs?: number;
  }) {
    this.apiKey = options.apiKey?.trim() ?? '';
    this.baseUrl = (options.baseUrl?.trim() || 'https://api.groq.com/openai/v1').replace(/\/$/, '');
    this.model = options.model?.trim() || 'whisper-large-v3';
    this.timeoutMs = options.timeoutMs ?? 20_000;
  }

  isConfigured(): boolean {
    return this.apiKey.length > 0;
  }

  async transcribeWav(wavBuffer: Buffer): Promise<SpeechToTextResult> {
    if (!this.isConfigured()) {
      throw new Error('GROQ_API_KEY is not configured for Groq Whisper STT.');
    }

    const startedAt = Date.now();
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);

    try {
      const form = new FormData();
      const wavBytes = new Uint8Array(wavBuffer.byteLength);
      wavBytes.set(wavBuffer);
      form.append('file', new Blob([wavBytes], { type: 'audio/wav' }), 'turn.wav');
      form.append('model', this.model);
      form.append('response_format', 'json');
      form.append('temperature', '0');
      form.append('prompt', MULTILINGUAL_SOMALI_WHISPER_PROMPT);

      const response = await fetch(`${this.baseUrl}/audio/transcriptions`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${this.apiKey}` },
        body: form,
        signal: controller.signal,
      });

      if (!response.ok) {
        throw new Error(`Groq Whisper STT unavailable (HTTP ${response.status}).`);
      }

      const data = (await response.json()) as { text?: string };
      const transcript = (data.text ?? '').replace(/\s+/g, ' ').trim();

      return {
        transcript,
        engine: this.name,
        durationMs: Date.now() - startedAt,
      };
    } finally {
      clearTimeout(timer);
    }
  }
}

/**
 * Local open-source Whisper.cpp Speech-to-Text adapter.
 * Privacy guarantee: writes audio ONLY to an ephemeral temp file inside os.tmpdir()
 * and unconditionally deletes it in `finally {}` immediately after transcription.
 */
export class WhisperCppSttAdapter implements SpeechToTextAdapter {
  public readonly name = 'whisper.cpp';
  private readonly binaryPath: string;
  private readonly modelPath: string;
  private readonly timeoutMs: number;

  constructor(options: { binaryPath?: string; modelPath?: string; timeoutMs?: number }) {
    this.binaryPath = options.binaryPath?.trim() ?? '';
    this.modelPath = options.modelPath?.trim() ?? '';
    this.timeoutMs = options.timeoutMs ?? 45_000;
  }

  isConfigured(): boolean {
    return Boolean(this.binaryPath && this.modelPath);
  }

  async transcribeWav(wavBuffer: Buffer): Promise<SpeechToTextResult> {
    if (!this.isConfigured()) {
      throw new Error(
        'Whisper.cpp is not configured. Set WHISPER_CPP_PATH and WHISPER_MODEL_PATH (e.g. ggml-base.bin) in .env.'
      );
    }

    const startedAt = Date.now();
    const tempWavPath = path.join(
      os.tmpdir(),
      `cardoso-stt-${crypto.randomBytes(6).toString('hex')}.wav`
    );

    try {
      await fs.writeFile(tempWavPath, wavBuffer);

      const { stdout } = await execFileAsync(
        this.binaryPath,
        ['-m', this.modelPath, '-f', tempWavPath, '--no-timestamps', '-l', 'auto', '-nt'],
        {
          timeout: this.timeoutMs,
          maxBuffer: 2 * 1024 * 1024,
        }
      );

      const transcript = stdout
        .replace(/\[[^\]]*\]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();

      return {
        transcript,
        engine: this.name,
        durationMs: Date.now() - startedAt,
      };
    } finally {
      // Strictly never store voice recordings on disk by default
      await fs.rm(tempWavPath, { force: true }).catch(() => undefined);
    }
  }
}
