export const RECORDING_SECONDS = 60;
export const PCM_SAMPLE_RATE = 16_000;
export const PCM_BYTES_PER_SECOND = PCM_SAMPLE_RATE * 2;
export const MAX_PCM_BYTES = RECORDING_SECONDS * PCM_BYTES_PER_SECOND;

export function encodePcm(audio: Pick<AudioBuffer, "length" | "numberOfChannels" | "getChannelData" | "sampleRate">): ArrayBuffer {
  if (audio.sampleRate !== PCM_SAMPLE_RATE || !audio.length || !audio.numberOfChannels) throw new Error("Unsupported recording");
  const frames = Math.min(audio.length, RECORDING_SECONDS * PCM_SAMPLE_RATE);
  const channels = Array.from({ length: audio.numberOfChannels }, (_, index) => audio.getChannelData(index));
  const bytes = new ArrayBuffer(frames * 2);
  const view = new DataView(bytes);
  for (let index = 0; index < frames; index++) {
    let sample = 0;
    for (const channel of channels) sample += channel[index];
    const value = Math.min(1, Math.max(-1, sample / channels.length));
    view.setInt16(index * 2, Math.round(value * (value < 0 ? 32768 : 32767)), true);
  }
  return bytes;
}

export function pcmWavHeader(dataBytes: number): ArrayBuffer {
  if (!Number.isInteger(dataBytes) || dataBytes <= 0 || dataBytes > MAX_PCM_BYTES || dataBytes % 2 !== 0) throw new Error("Invalid recording length");
  const header = new ArrayBuffer(44);
  const view = new DataView(header);
  const write = (offset: number, value: string) => {
    for (let index = 0; index < value.length; index++) view.setUint8(offset + index, value.charCodeAt(index));
  };
  write(0, "RIFF");
  view.setUint32(4, dataBytes + 36, true);
  write(8, "WAVE");
  write(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, PCM_SAMPLE_RATE, true);
  view.setUint32(28, PCM_BYTES_PER_SECOND, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  write(36, "data");
  view.setUint32(40, dataBytes, true);
  return header;
}
