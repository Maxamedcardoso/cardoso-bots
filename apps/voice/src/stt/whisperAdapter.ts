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
