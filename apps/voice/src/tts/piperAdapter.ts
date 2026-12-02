import type { AiLanguageCode } from '@cardoso/shared';
import { execFile, spawn, type ChildProcessWithoutNullStreams } from 'node:child_process';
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
  synthesizeWav(text: string, language?: AiLanguageCode): Promise<TextToSpeechResult>;
}

const SPOKEN_ABBREVIATION_EXPANSIONS: ReadonlyArray<readonly [RegExp, string]> = [
  [/\basc\b/gi, 'Assalamu calaykum'],
  [/\b(wcs|wsc)\b/gi, 'Wa calaykum salaam'],
  [/\b(alx|alxd)\b/gi, 'Alhamdulillah'],
  [/\bsxb\b/gi, 'saaxiib'],
  [/\b(wll|wl)\b/gi, 'walaal'],
  [/\bfcn\b/gi, 'fiican'],
  [/\b(mhdsnd|mhd)\b/gi, 'mahadsanid'],
  [/\bkwrn\b/gi, 'kawaran'],
  [/\bhye\b/gi, 'haye'],
  [/\bmsh\b/gi, 'Masha Allah'],
  [/\binsh\b/gi, 'Insha Allah'],
];

/**
 * Expands Somali chat shorthand into natural spoken words so TTS voices
 * never pronounce "wcs" or "alx" letter-by-letter.
 */
export function expandSpokenText(rawText: string): string {
  let out = rawText
    .replace(/[`*_~#>]/g, ' ')
    .replace(/https?:\/\/\S+/g, 'link')
    .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu, '');

  for (const [pattern, replacement] of SPOKEN_ABBREVIATION_EXPANSIONS) {
    out = out.replace(pattern, replacement);
  }

  return out.replace(/\s+/g, ' ').trim().slice(0, 600);
}

function escapeXml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

/**
 * Official Microsoft Azure AI Speech REST TTS adapter (Free Tier F0: 500,000 neural chars/month).
 * Unlocks authentic NATIVE SOMALI (`so-SO-MuuseNeural` / `so-SO-UbaxNeural`), Arabic, and English
 * human neural voices at ~200ms latency — strictly in-memory, never stores audio.
 */
export class AzureNeuralTtsAdapter implements TextToSpeechAdapter {
  public readonly name = 'azure-neural-tts';
  private readonly apiKey: string;
  private readonly region: string;
  private readonly somaliVoice: string;
  private readonly arabicVoice: string;
  private readonly englishVoice: string;
  private readonly timeoutMs: number;

  constructor(options: {
    apiKey?: string;
    region?: string;
    somaliVoice?: string;
    arabicVoice?: string;
    englishVoice?: string;
    timeoutMs?: number;
  }) {
    this.apiKey = options.apiKey?.trim() ?? '';
    this.region = options.region?.trim() ?? '';
    this.somaliVoice = options.somaliVoice?.trim() || 'so-SO-MuuseNeural';
    this.arabicVoice = options.arabicVoice?.trim() || 'ar-SA-HamedNeural';
    this.englishVoice = options.englishVoice?.trim() || 'en-US-AndrewMultilingualNeural';
    this.timeoutMs = options.timeoutMs ?? 12_000;
  }

  isConfigured(): boolean {
    return Boolean(this.apiKey && this.region);
  }

  private resolveVoice(language?: AiLanguageCode): { lang: string; voice: string } {
    if (language === 'so') return { lang: 'so-SO', voice: this.somaliVoice };
    if (language === 'ar') return { lang: 'ar-SA', voice: this.arabicVoice };
    return { lang: 'en-US', voice: this.englishVoice };
  }

  async synthesizeWav(rawText: string, language?: AiLanguageCode): Promise<TextToSpeechResult> {
    if (!this.isConfigured()) {
      throw new Error('AZURE_SPEECH_KEY and AZURE_SPEECH_REGION are not configured.');
    }

    const text = expandSpokenText(rawText);
    if (!text) {
      throw new Error('Cannot synthesize empty speech text.');
    }

    const { lang, voice } = this.resolveVoice(language);
    const ssml = `<speak version='1.0' xmlns='http://www.w3.org/2001/10/synthesis' xml:lang='${lang}'><voice name='${voice}'>${escapeXml(text)}</voice></speak>`;

    const startedAt = Date.now();
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);

    try {
      const url = `https://${encodeURIComponent(this.region)}.tts.speech.microsoft.com/cognitiveservices/v1`;
      const response = await fetch(url, {
        method: 'POST',
        headers: {
          'Ocp-Apim-Subscription-Key': this.apiKey,
          'Content-Type': 'application/ssml+xml',
          'X-Microsoft-OutputFormat': 'riff-24khz-16bit-mono-pcm',
          'User-Agent': 'CardosoBotsVoice',
        },
        signal: controller.signal,
        body: ssml,
      });

      if (!response.ok) {
        const statusText =
          response.status === 429 ? 'Azure free-tier monthly quota reached' : `HTTP ${response.status}`;
        throw new Error(`Azure Neural TTS unavailable (${statusText}).`);
      }

      const wavBuffer = Buffer.from(await response.arrayBuffer());
      return {
        wavBuffer,
        engine: `${this.name}:${voice}`,
        durationMs: Date.now() - startedAt,
      };
    } finally {
      clearTimeout(timer);
    }
  }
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

  async synthesizeWav(rawText: string, _language?: AiLanguageCode): Promise<TextToSpeechResult> {
    if (!this.isConfigured()) {
      throw new Error('GROQ_API_KEY is not configured for Groq Orpheus TTS.');
    }

    const text = expandSpokenText(rawText);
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

  async synthesizeWav(rawText: string, _language?: AiLanguageCode): Promise<TextToSpeechResult> {
    if (!this.isConfigured()) {
      throw new Error(
        'Piper TTS is not configured. Set PIPER_TTS_PATH and PIPER_VOICE_MODEL_PATH in .env.'
      );
    }

    const text = expandSpokenText(rawText);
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
 * Optional zero-cost Windows SAPI fallback TTS when Piper/Orpheus is not configured.
 * Uses a warm persistent PowerShell worker process (~80ms per sentence instead of 2,500ms cold-start!)
 * with safe JSON-over-stdin IPC (no command injection) and unconditional temp WAV deletion.
 */
export class WindowsSapiTtsAdapter implements TextToSpeechAdapter {
  public readonly name = 'windows-sapi-fallback';
  private worker: ChildProcessWithoutNullStreams | null = null;
  private queue: Promise<void> = Promise.resolve();
  private pendingResolve: (() => void) | null = null;
  private pendingReject: ((err: Error) => void) | null = null;
  private stdoutBuffer = '';

  isConfigured(): boolean {
    return process.platform === 'win32';
  }

  private ensureWorker(): ChildProcessWithoutNullStreams {
    if (this.worker && !this.worker.killed && this.worker.exitCode === null) {
      return this.worker;
    }

    const loopScript = [
      'Add-Type -AssemblyName System.Speech;',
      '$s = New-Object System.Speech.Synthesis.SpeechSynthesizer;',
      '$s.Rate = 1;',
      'while (($line = [Console]::In.ReadLine()) -ne $null) {',
      '  try {',
      '    $req = $line | ConvertFrom-Json;',
      '    $s.SetOutputToWaveFile([string]$req.out);',
      '    $s.Speak([string]$req.text);',
      '    $s.SetOutputToNull();',
      '    [Console]::Out.WriteLine("OK");',
      '    [Console]::Out.Flush();',
      '  } catch {',
      '    [Console]::Out.WriteLine("ERR:" + $_.Exception.Message);',
      '    [Console]::Out.Flush();',
      '  }',
      '}',
    ].join(' ');

    const child = spawn(
      'powershell.exe',
      ['-NoProfile', '-NonInteractive', '-Command', loopScript],
      { stdio: ['pipe', 'pipe', 'pipe'] }
    );
    child.unref();

    child.stdout.on('data', (chunk: Buffer) => {
      this.stdoutBuffer += chunk.toString('utf8');
      let newlineIdx: number;
      while ((newlineIdx = this.stdoutBuffer.indexOf('\n')) !== -1) {
        const line = this.stdoutBuffer.slice(0, newlineIdx).trim();
        this.stdoutBuffer = this.stdoutBuffer.slice(newlineIdx + 1);
        if (line === 'OK') {
          this.pendingResolve?.();
          this.pendingResolve = null;
          this.pendingReject = null;
        } else if (line.startsWith('ERR:')) {
          this.pendingReject?.(new Error(line.slice(4)));
          this.pendingResolve = null;
          this.pendingReject = null;
        }
      }
    });

    const resetWorker = () => {
      this.worker = null;
      if (this.pendingReject) {
        this.pendingReject(new Error('Windows SAPI TTS worker exited unexpectedly.'));
        this.pendingResolve = null;
        this.pendingReject = null;
      }
    };

    child.on('exit', resetWorker);
    child.on('error', resetWorker);
    this.worker = child;
    return child;
  }

  private async synthesizeViaWarmWorker(text: string, tempWavPath: string): Promise<void> {
    const worker = this.ensureWorker();
    await new Promise<void>((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pendingResolve = null;
        this.pendingReject = null;
        reject(new Error('Windows SAPI TTS timed out.'));
      }, 15_000);

      this.pendingResolve = () => {
        clearTimeout(timer);
        resolve();
      };
      this.pendingReject = (err) => {
        clearTimeout(timer);
        reject(err);
      };

      worker.stdin.write(`${JSON.stringify({ text, out: tempWavPath })}\n`);
    });
  }

  private async synthesizeOneShotFallback(text: string, tempWavPath: string): Promise<void> {
    const script = [
      'Add-Type -AssemblyName System.Speech;',
      '$s = New-Object System.Speech.Synthesis.SpeechSynthesizer;',
      '$s.Rate = 1;',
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
  }

  async synthesizeWav(rawText: string, _language?: AiLanguageCode): Promise<TextToSpeechResult> {
    if (!this.isConfigured()) {
      throw new Error('Windows SAPI TTS is only available on Windows.');
    }

    const text = expandSpokenText(rawText);
    if (!text) {
      throw new Error('Cannot synthesize empty speech text.');
    }

    const startedAt = Date.now();
    const tempWavPath = path.join(
      os.tmpdir(),
      `cardoso-sapi-${crypto.randomBytes(6).toString('hex')}.wav`
    );

    let wavBuffer!: Buffer;
    const job = this.queue.then(async () => {
      try {
        try {
          await this.synthesizeViaWarmWorker(text, tempWavPath);
        } catch {
          await this.synthesizeOneShotFallback(text, tempWavPath);
        }
        wavBuffer = await fs.readFile(tempWavPath);
      } finally {
        await fs.rm(tempWavPath, { force: true }).catch(() => undefined);
      }
    });
    this.queue = job.catch(() => undefined);
    await job;

    return {
      wavBuffer,
      engine: this.name,
      durationMs: Date.now() - startedAt,
    };
  }
}
