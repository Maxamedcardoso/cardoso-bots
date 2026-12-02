import { execFile, spawn } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);

export interface TextToSpeechResult {
  wavBuffer: Buffer;
  engine: string;
  durationMs: number;
}

export interface TextToSpeechAdapter {
  readonly name: string;
  isConfigured(): boolean;
  synthesizeWav(text: string): Promise<TextToSpeechResult>;
}

function sanitizeTtsText(rawText: string): string {
  return rawText
    .replace(/[`*_~#>]/g, ' ')
    .replace(/https?:\/\/\S+/g, 'link')
    .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 600);
}

/**
 * Optional free-tier Groq Orpheus neural TTS adapter (`canopylabs/orpheus-v1-english` / Arabic).
 * Produces crisp, human-sounding WAV audio directly in memory (zero disk storage).
 */
export class GroqOrpheusTtsAdapter implements TextToSpeechAdapter {
  public readonly name = 'groq-orpheus-tts';
  private readonly apiKey: string;
  private readonly baseUrl: string;
  private readonly model: string;
  private readonly voice: string;
  private readonly timeoutMs: number;

  constructor(options: {
    apiKey?: string;
    baseUrl?: string;
    model?: string;
    voice?: string;
    timeoutMs?: number;
  }) {
    this.apiKey = options.apiKey?.trim() ?? '';
    this.baseUrl = (options.baseUrl?.trim() || 'https://api.groq.com/openai/v1').replace(/\/$/, '');
    this.model = options.model?.trim() || 'canopylabs/orpheus-v1-english';
    this.voice = options.voice?.trim() || 'troy';
    this.timeoutMs = options.timeoutMs ?? 15_000;
  }

  isConfigured(): boolean {
    return this.apiKey.length > 0;
  }

  async synthesizeWav(rawText: string): Promise<TextToSpeechResult> {
    if (!this.isConfigured()) {
      throw new Error('GROQ_API_KEY is not configured for Groq Orpheus TTS.');
    }

    const text = sanitizeTtsText(rawText);
    if (!text) {
      throw new Error('Cannot synthesize empty speech text.');
    }

    const startedAt = Date.now();
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);

    try {
      const response = await fetch(`${this.baseUrl}/audio/speech`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${this.apiKey}`,
        },
        signal: controller.signal,
        body: JSON.stringify({
          model: this.model,
          voice: this.voice,
          input: text,
          response_format: 'wav',
        }),
      });

      if (!response.ok) {
        throw new Error(`Groq Orpheus TTS unavailable (HTTP ${response.status}).`);
      }

      const wavBuffer = Buffer.from(await response.arrayBuffer());
      return {
        wavBuffer,
        engine: this.name,
        durationMs: Date.now() - startedAt,
      };
    } finally {
      clearTimeout(timer);
    }
  }
}

/**
 * Local open-source Piper neural TTS adapter.
 * Feeds text cleanly via stdin (no shell injection), outputs transient WAV in os.tmpdir(),
 * reads bytes into memory, and deletes the temp file unconditionally in `finally {}`.
 */
export class PiperTtsAdapter implements TextToSpeechAdapter {
  public readonly name = 'piper-tts';
  private readonly binaryPath: string;
  private readonly voiceModelPath: string;
  private readonly timeoutMs: number;

  constructor(options: { binaryPath?: string; voiceModelPath?: string; timeoutMs?: number }) {
    this.binaryPath = options.binaryPath?.trim() ?? '';
    this.voiceModelPath = options.voiceModelPath?.trim() ?? '';
    this.timeoutMs = options.timeoutMs ?? 30_000;
  }

  isConfigured(): boolean {
    return Boolean(this.binaryPath && this.voiceModelPath);
  }

  async synthesizeWav(rawText: string): Promise<TextToSpeechResult> {
    if (!this.isConfigured()) {
      throw new Error(
        'Piper TTS is not configured. Set PIPER_TTS_PATH and PIPER_VOICE_MODEL_PATH in .env.'
      );
    }

    const text = sanitizeTtsText(rawText);
    if (!text) {
      throw new Error('Cannot synthesize empty speech text.');
    }

    const startedAt = Date.now();
    const tempWavPath = path.join(
      os.tmpdir(),
      `cardoso-tts-${crypto.randomBytes(6).toString('hex')}.wav`
    );

    try {
      await new Promise<void>((resolve, reject) => {
        const child = spawn(
          this.binaryPath,
          ['--model', this.voiceModelPath, '--output_file', tempWavPath],
          { stdio: ['pipe', 'ignore', 'pipe'] }
        );

        let stderr = '';
        const timer = setTimeout(() => {
          child.kill('SIGKILL');
          reject(new Error('Piper TTS timed out.'));
        }, this.timeoutMs);

        child.stderr.on('data', (chunk: Buffer) => {
          stderr += chunk.toString('utf8');
        });
        child.on('error', (err) => {
          clearTimeout(timer);
          reject(err);
        });
        child.on('close', (code) => {
          clearTimeout(timer);
          if (code === 0) {
            resolve();
          } else {
            reject(new Error(`Piper TTS exited with code ${code}: ${stderr.trim()}`));
          }
        });

        child.stdin.write(`${text}\n`);
        child.stdin.end();
      });

      const wavBuffer = await fs.readFile(tempWavPath);
      return {
        wavBuffer,
        engine: this.name,
        durationMs: Date.now() - startedAt,
      };
    } finally {
      await fs.rm(tempWavPath, { force: true }).catch(() => undefined);
    }
  }
}

/**
 * Optional zero-cost Windows SAPI fallback TTS when Piper binary is not installed yet.
 * Uses PowerShell System.Speech with environment variable input (no command injection).
 */
export class WindowsSapiTtsAdapter implements TextToSpeechAdapter {
  public readonly name = 'windows-sapi-fallback';

  isConfigured(): boolean {
    return process.platform === 'win32';
  }

  async synthesizeWav(rawText: string): Promise<TextToSpeechResult> {
    if (!this.isConfigured()) {
      throw new Error('Windows SAPI TTS is only available on Windows.');
    }

    const text = sanitizeTtsText(rawText);
    if (!text) {
      throw new Error('Cannot synthesize empty speech text.');
    }

    const startedAt = Date.now();
    const tempWavPath = path.join(
      os.tmpdir(),
      `cardoso-sapi-${crypto.randomBytes(6).toString('hex')}.wav`
    );

    try {
      const script = [
        'Add-Type -AssemblyName System.Speech;',
        '$s = New-Object System.Speech.Synthesis.SpeechSynthesizer;',
        '$s.SetOutputToWaveFile($env:CARDOSO_TTS_OUT);',
        '$s.Speak($env:CARDOSO_TTS_TEXT);',
        '$s.Dispose();',
      ].join(' ');

      await execFileAsync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', script], {
        timeout: 20_000,
        env: {
          ...process.env,
          CARDOSO_TTS_OUT: tempWavPath,
          CARDOSO_TTS_TEXT: text,
        },
      });

      const wavBuffer = await fs.readFile(tempWavPath);
      return {
        wavBuffer,
        engine: this.name,
        durationMs: Date.now() - startedAt,
      };
    } finally {
      await fs.rm(tempWavPath, { force: true }).catch(() => undefined);
    }
  }
}
