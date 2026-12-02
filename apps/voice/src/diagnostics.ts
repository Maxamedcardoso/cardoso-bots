import { execFile } from 'node:child_process';
import fs from 'node:fs/promises';
import { promisify } from 'node:util';
import type { VoiceBinaryDiagnostic, VoiceSystemStatusResponse } from '@cardoso/shared';
import { loadVoiceConfig, type VoiceRuntimeConfig } from './config.js';

const execFileAsync = promisify(execFile);

async function isExecutableAvailable(binaryOrPath: string): Promise<boolean> {
  const trimmed = binaryOrPath.trim();
  if (!trimmed) return false;

  // Check explicit file path first
  try {
    await fs.access(trimmed);
    return true;
  } catch {
    // Fall back to PATH lookup via `where` on Windows or `which` on Unix
  }

  try {
    const locator = process.platform === 'win32' ? 'where.exe' : 'which';
    await execFileAsync(locator, [trimmed], { timeout: 2500 });
    return true;
  } catch {
    return false;
  }
}

export async function probeVoiceToolchain(
  overrides: Partial<VoiceRuntimeConfig> = {}
): Promise<VoiceSystemStatusResponse> {
  const config = loadVoiceConfig(overrides);

  const [ffmpegOk, whisperBinOk, whisperModelOk, piperBinOk, piperModelOk] = await Promise.all([
    isExecutableAvailable(config.ffmpegPath || 'ffmpeg'),
    isExecutableAvailable(config.whisperCppPath || 'whisper-cli'),
    config.whisperModelPath
      ? fs
          .access(config.whisperModelPath)
          .then(() => true)
          .catch(() => false)
      : Promise.resolve(false),
    isExecutableAvailable(config.piperTtsPath || 'piper'),
    config.piperVoiceModelPath
      ? fs
          .access(config.piperVoiceModelPath)
          .then(() => true)
          .catch(() => false)
      : Promise.resolve(false),
  ]);

  const binaries: VoiceBinaryDiagnostic[] = [
    {
      name: 'ffmpeg',
      configuredPath: config.ffmpegPath || 'ffmpeg',
      available: ffmpegOk,
      installHint: 'Windows: winget install Gyan.FFmpeg (restart terminal after install)',
    },
    {
      name: 'whisper.cpp',
      configuredPath: config.whisperCppPath || 'Not configured in .env',
      available: whisperBinOk && whisperModelOk,
      installHint:
        'Download whisper.cpp Windows release + ggml-base.bin model and set WHISPER_CPP_PATH & WHISPER_MODEL_PATH in .env',
    },
    {
      name: 'piper-tts',
      configuredPath: config.piperTtsPath || 'Not configured in .env',
      available: piperBinOk && piperModelOk,
      installHint:
        'Download Piper TTS Windows binary + .onnx voice model and set PIPER_TTS_PATH & PIPER_VOICE_MODEL_PATH in .env',
    },
  ];

  return {
    phase: 5,
    mode: 'single-speaker-mvp',
    zeroSecretRecording: true,
    storeRecordingsByDefault: false,
    musicCopyrightGuardActive: true,
    separateWorkerCommand: 'npm run dev:voice',
    binaries,
    timestamp: new Date().toISOString(),
  };
}
