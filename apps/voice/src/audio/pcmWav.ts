/**
 * Pure TypeScript audio converter:
 * Downmixes Discord's 48kHz 16-bit signed LE stereo PCM into 16kHz 16-bit mono RIFF/WAVE
 * expected directly by Whisper.cpp — zero native compilation required on Windows.
 */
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
    wav.writeInt16LE(sample, 44 + i * 2);
  }

  return wav;
}
