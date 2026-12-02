/**
 * Pure TypeScript audio converter:
 * Trims leading/trailing silence, applies gentle mic gain normalization, and downmixes
 * Discord's 48kHz 16-bit signed LE stereo PCM into 16kHz 16-bit mono RIFF/WAVE
 * expected directly by Whisper — shrinking upload size and cutting STT latency.
 */
export function trimPcm48kStereoSilence(pcm48kStereo: Buffer, thresholdRms = 140): Buffer {
  // 20ms frame at 48kHz stereo 16-bit = 960 * 4 = 3840 bytes
  const frameBytes = 3840;
  const frameCount = Math.floor(pcm48kStereo.length / frameBytes);
  if (frameCount <= 6) return pcm48kStereo;

  let firstActive = -1;
  let lastActive = -1;

  for (let f = 0; f < frameCount; f++) {
    const start = f * frameBytes;
    const slice = pcm48kStereo.subarray(start, start + frameBytes);
    if (computePcm16Rms(slice) >= thresholdRms) {
      if (firstActive === -1) firstActive = f;
      lastActive = f;
    }
  }

  if (firstActive === -1 || lastActive === -1) {
    return pcm48kStereo;
  }

  // Keep 3 frames (60ms) of breathing room on both ends so consonants are never clipped
  const startFrame = Math.max(0, firstActive - 3);
  const endFrame = Math.min(frameCount, lastActive + 4);
  return pcm48kStereo.subarray(startFrame * frameBytes, endFrame * frameBytes);
}

export function pcm48kStereoToWav16kMono(pcm48kStereo: Buffer): Buffer {
  // 48kHz stereo 16-bit = 4 bytes per stereo frame (2 bytes L + 2 bytes R)
  const totalStereoFrames = Math.floor(pcm48kStereo.length / 4);
  // Downsample ratio 48000 / 16000 = 3
  const outputSampleCount = Math.floor(totalStereoFrames / 3);
  const dataByteLength = outputSampleCount * 2;
  const wav = Buffer.alloc(44 + dataByteLength);

  // RIFF Header
  wav.write('RIFF', 0, 'ascii');
  wav.writeUInt32LE(36 + dataByteLength, 4);
  wav.write('WAVE', 8, 'ascii');

  // fmt chunk
  wav.write('fmt ', 12, 'ascii');
  wav.writeUInt32LE(16, 16); // PCM chunk size
  wav.writeUInt16LE(1, 20); // AudioFormat = 1 (PCM)
  wav.writeUInt16LE(1, 22); // NumChannels = 1 (Mono)
  wav.writeUInt32LE(16000, 24); // SampleRate = 16000 Hz
  wav.writeUInt32LE(16000 * 2, 28); // ByteRate
  wav.writeUInt16LE(2, 32); // BlockAlign
  wav.writeUInt16LE(16, 34); // BitsPerSample

  // data chunk
  wav.write('data', 36, 'ascii');
  wav.writeUInt32LE(dataByteLength, 40);

  const monoSamples = new Int16Array(outputSampleCount);
  let peakAbs = 0;

  for (let i = 0; i < outputSampleCount; i++) {
    // Average 3 stereo frames for simple anti-aliasing downmix
    let sum = 0;
    for (let k = 0; k < 3; k++) {
      const byteOffset = (i * 3 + k) * 4;
      const left = pcm48kStereo.readInt16LE(byteOffset);
      const right = pcm48kStereo.readInt16LE(byteOffset + 2);
      sum += (left + right) / 2;
    }
    const sample = Math.max(-32768, Math.min(32767, Math.round(sum / 3)));
    monoSamples[i] = sample;
    const abs = Math.abs(sample);
    if (abs > peakAbs) peakAbs = abs;
  }

  // Gentle automatic gain normalization for quiet laptop/headset mics (only when real speech > 250 peak)
  const gain = peakAbs >= 250 && peakAbs < 24000 ? Math.min(4.0, 26000 / peakAbs) : 1.0;

  for (let i = 0; i < outputSampleCount; i++) {
    const boosted = Math.max(-32768, Math.min(32767, Math.round(monoSamples[i]! * gain)));
    wav.writeInt16LE(boosted, 44 + i * 2);
  }

  return wav;
}

/**
 * Computes Root-Mean-Square (RMS) loudness of 16-bit signed LE PCM audio (0..32768).
 * Used to ignore silent mic packets, keyboard clicks, and room static before STT.
 */
export function computePcm16Rms(pcm16Le: Buffer): number {
  const sampleCount = Math.floor(pcm16Le.length / 2);
  if (sampleCount === 0) return 0;

  let sumSquares = 0;
  for (let i = 0; i < sampleCount; i++) {
    const s = pcm16Le.readInt16LE(i * 2);
    sumSquares += s * s;
  }
  return Math.sqrt(sumSquares / sampleCount);
}

/**
 * Pure TypeScript RIFF/WAVE -> 48kHz 16-bit signed LE stereo PCM converter.
 * Enables direct @discordjs/voice StreamType.Raw playback via opusscript
 * with ZERO FFmpeg requirement on Windows.
 */
export function wavToPcm48kStereo(wavBuffer: Buffer): Buffer | null {
  if (
    wavBuffer.length < 44 ||
    wavBuffer.toString('ascii', 0, 4) !== 'RIFF' ||
    wavBuffer.toString('ascii', 8, 12) !== 'WAVE'
  ) {
    return null;
  }

  let audioFormat = 0;
  let numChannels = 0;
  let sampleRate = 0;
  let bitsPerSample = 0;
  let dataOffset = -1;
  let dataSize = 0;

  let offset = 12;
  while (offset + 8 <= wavBuffer.length) {
    const chunkId = wavBuffer.toString('ascii', offset, offset + 4);
    const chunkSize = wavBuffer.readUInt32LE(offset + 4);
    const chunkBodyStart = offset + 8;

    if (chunkId === 'fmt ' && chunkSize >= 16 && chunkBodyStart + 16 <= wavBuffer.length) {
      audioFormat = wavBuffer.readUInt16LE(chunkBodyStart);
      numChannels = wavBuffer.readUInt16LE(chunkBodyStart + 2);
      sampleRate = wavBuffer.readUInt32LE(chunkBodyStart + 4);
      bitsPerSample = wavBuffer.readUInt16LE(chunkBodyStart + 14);
    } else if (chunkId === 'data') {
      dataOffset = chunkBodyStart;
      dataSize = Math.min(chunkSize, wavBuffer.length - chunkBodyStart);
      break;
    }

    offset = chunkBodyStart + chunkSize + (chunkSize % 2);
  }

  if (
    audioFormat !== 1 ||
    bitsPerSample !== 16 ||
    (numChannels !== 1 && numChannels !== 2) ||
    sampleRate <= 0 ||
    dataOffset < 0 ||
    dataSize <= 0
  ) {
    return null;
  }

  const bytesPerInFrame = numChannels * 2;
  const inFrames = Math.floor(dataSize / bytesPerInFrame);
  if (inFrames === 0) return null;

  const targetRate = 48000;
  const outFrames = Math.max(1, Math.round((inFrames * targetRate) / sampleRate));
  const out = Buffer.alloc(outFrames * 4);

  const readSample = (frameIdx: number, channelIdx: number): number => {
    const clampedFrame = Math.min(inFrames - 1, Math.max(0, frameIdx));
    const ch = numChannels === 1 ? 0 : channelIdx;
    return wavBuffer.readInt16LE(dataOffset + clampedFrame * bytesPerInFrame + ch * 2);
  };

  for (let i = 0; i < outFrames; i++) {
    const srcPos = (i * sampleRate) / targetRate;
    const idx0 = Math.floor(srcPos);
    const idx1 = Math.min(inFrames - 1, idx0 + 1);
    const frac = srcPos - idx0;

    const l0 = readSample(idx0, 0);
    const l1 = readSample(idx1, 0);
    const left = Math.max(-32768, Math.min(32767, Math.round(l0 + (l1 - l0) * frac)));

    const r0 = readSample(idx0, 1);
    const r1 = readSample(idx1, 1);
    const right = Math.max(-32768, Math.min(32767, Math.round(r0 + (r1 - r0) * frac)));

    out.writeInt16LE(left, i * 4);
    out.writeInt16LE(right, i * 4 + 2);
  }

  return out;
}
