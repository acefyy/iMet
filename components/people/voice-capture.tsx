"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { RiDeleteBinLine, RiMicLine, RiStopCircleLine } from "@remixicon/react";
import { AppButton } from "@/components/ui/actions";
import { ensureDemoSession } from "@/lib/client/demo-session";
import { encodePcm, PCM_SAMPLE_RATE, RECORDING_SECONDS } from "@/lib/domain/voice";

export const MAX_RECORDING_SECONDS = RECORDING_SECONDS;
const MAX_RECORDING_BYTES = 7_500_000;
const RECORDING_MIME_TYPES = ["audio/webm;codecs=opus", "audio/mp4", "audio/ogg;codecs=opus", "audio/webm"];
const WAVEFORM_BARS = 28;
const IDLE_LEVELS = Array.from({ length: WAVEFORM_BARS }, () => 0.16);

export function formatRecordingTime(seconds: number) {
  const safeSeconds = Number.isFinite(seconds) ? Math.min(MAX_RECORDING_SECONDS, Math.max(0, Math.floor(seconds))) : 0;
  return `${String(Math.floor(safeSeconds / 60)).padStart(2, "0")}:${String(safeSeconds % 60).padStart(2, "0")}`;
}

type VoiceCaptureProps = {
  onTranscriptChange: (transcript: string) => void;
  onTranscriptReady?: (transcript: string) => void;
  initialTranscript?: string;
  preparing?: boolean;
};

export function VoiceCapture({ onTranscriptChange, onTranscriptReady, initialTranscript = "", preparing = false }: VoiceCaptureProps) {
  const [recording, setRecording] = useState(false);
  const [starting, setStarting] = useState(false);
  const [checkingCapability, setCheckingCapability] = useState(true);
  const [transcriptionAvailable, setTranscriptionAvailable] = useState(false);
  const [transcribing, setTranscribing] = useState(false);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [recordingBlob, setRecordingBlob] = useState<Blob | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [transcript, setTranscript] = useState(initialTranscript);
  const [levels, setLevels] = useState<number[]>(IDLE_LEVELS);
  const [error, setError] = useState("");
  const streamRef = useRef<MediaStream | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const analyserFrameRef = useRef<number | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const recordedBytesRef = useRef(0);
  const startedAtRef = useRef(0);
  const discardResultRef = useRef(false);
  const mountedRef = useRef(true);
  const requestingPermissionRef = useRef(false);
  const transcriptionRequestRef = useRef<AbortController | null>(null);

  const releaseMicrophone = useCallback(() => {
    if (analyserFrameRef.current !== null) {
      cancelAnimationFrame(analyserFrameRef.current);
      analyserFrameRef.current = null;
    }
    if (audioContextRef.current) {
      void audioContextRef.current.close().catch(() => {});
      audioContextRef.current = null;
    }
    setLevels(IDLE_LEVELS);
    for (const track of streamRef.current?.getTracks() ?? []) track.stop();
    streamRef.current = null;
  }, []);

  const stopRecording = useCallback((discardResult = false) => {
    if (discardResult) discardResultRef.current = true;
    const recorder = recorderRef.current;
    if (recorder && recorder.state !== "inactive") {
      recorder.stop();
    }
    releaseMicrophone();
    setRecording(false);
  }, [releaseMicrophone]);

  useEffect(() => {
    let active = true;
    const loadCapability = async () => {
      try {
        // In the browser demo, request a signed short-lived demo session before
        // checking transcription availability.
        if (typeof window !== "undefined" && window.location.pathname.startsWith("/demo/") && !(await ensureDemoSession())) {
          throw new Error("Voice transcription is not available right now. Type your note instead.");
        }
        const response = await fetch("/api/voice/transcribe", { credentials: "same-origin", cache: "no-store" });
        if (!response.ok) {
          const result: unknown = await response.json().catch(() => null);
          const message = result && typeof result === "object" && "error" in result && typeof result.error === "string"
            ? result.error
            : "Voice transcription is not available right now. Type your note instead.";
          throw new Error(message);
        }
        const result: unknown = await response.json();
        if (!result || typeof result !== "object" || !("available" in result) || result.available !== true) {
          throw new Error("Voice transcription is not available right now. Type your note instead.");
        }
        if (active) setTranscriptionAvailable(true);
      } catch (failure: unknown) {
        if (active) setError(failure instanceof Error ? failure.message : "Voice transcription is not available right now. Type your note instead.");
      } finally {
        if (active) setCheckingCapability(false);
      }
    };
    void loadCapability();
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (!recordingBlob) return;
    const url = URL.createObjectURL(recordingBlob);
    setPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [recordingBlob]);

  useEffect(() => {
    if (!recording) return;
    const updateElapsed = () => setElapsedSeconds(Math.min(MAX_RECORDING_SECONDS, Math.floor((Date.now() - startedAtRef.current) / 1000)));
    const interval = window.setInterval(updateElapsed, 200);
    const limit = window.setTimeout(() => stopRecording(), MAX_RECORDING_SECONDS * 1000);
    return () => {
      window.clearInterval(interval);
      window.clearTimeout(limit);
    };
  }, [recording, stopRecording]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      const recorder = recorderRef.current;
      if (recorder && recorder.state !== "inactive") {
        discardResultRef.current = true;
        recorder.ondataavailable = null;
        recorder.onstop = null;
        recorder.onerror = null;
        try { recorder.stop(); } catch { /* The stream is still released below. */ }
      }
      releaseMicrophone();
      transcriptionRequestRef.current?.abort();
    };
  }, [releaseMicrophone]);

  async function startRecording() {
    if (requestingPermissionRef.current) return;
    if (checkingCapability || !transcriptionAvailable) {
      setError("Voice transcription is not available right now. Type your note instead.");
      return;
    }
    setError("");
    if (typeof OfflineAudioContext === "undefined" || typeof MediaRecorder === "undefined" || !navigator.mediaDevices?.getUserMedia) {
      setError("This browser cannot record audio here. You can type your note instead.");
      return;
    }

    requestingPermissionRef.current = true;
    setStarting(true);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (!mountedRef.current) {
        for (const track of stream.getTracks()) track.stop();
        return;
      }
      streamRef.current = stream;
      const mimeType = RECORDING_MIME_TYPES.find((type) => MediaRecorder.isTypeSupported(type));
      const recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
      recorderRef.current = recorder;
      chunksRef.current = [];
      recordedBytesRef.current = 0;
      discardResultRef.current = false;
      recorder.ondataavailable = (event) => {
        if (!event.data.size) return;
        recordedBytesRef.current += event.data.size;
        if (recordedBytesRef.current > MAX_RECORDING_BYTES) {
          setError("That recording is too large to transcribe. Make a shorter recording or type your note instead.");
          stopRecording(true);
          return;
        }
        chunksRef.current.push(event.data);
      };
      recorder.onerror = () => {
        setError("The recording stopped unexpectedly. Check your microphone and try again.");
        stopRecording(true);
      };
      recorder.onstop = () => {
        releaseMicrophone();
        setRecording(false);
        if (discardResultRef.current) {
          discardResultRef.current = false;
          chunksRef.current = [];
          return;
        }
        const blob = new Blob(chunksRef.current, { type: recorder.mimeType || chunksRef.current[0]?.type });
        chunksRef.current = [];
        if (!blob.size) {
          setError("No audio was captured. Check your microphone and try again.");
          return;
        }
        if (blob.size > MAX_RECORDING_BYTES) {
          setError("That recording is too large to transcribe. Make a shorter recording or type your note instead.");
          return;
        }
        setRecordingBlob(blob);
        setError("");
      };

      recorder.start(250);
      startedAtRef.current = Date.now();
      setElapsedSeconds(0);
      setRecording(true);
      if (typeof AudioContext !== "undefined") {
        try {
          const context = new AudioContext();
          audioContextRef.current = context;
          const source = context.createMediaStreamSource(stream);
          const analyser = context.createAnalyser();
          analyser.fftSize = 64;
          analyser.smoothingTimeConstant = 0.72;
          source.connect(analyser);
          const bins = new Uint8Array(analyser.frequencyBinCount);
          const sample = () => {
            if (!mountedRef.current || !audioContextRef.current) return;
            analyser.getByteFrequencyData(bins);
            const next = Array.from({ length: WAVEFORM_BARS }, (_, index) => {
              const binIndex = Math.min(bins.length - 1, Math.floor((index / WAVEFORM_BARS) * bins.length));
              return Math.max(0.16, Math.min(1, bins[binIndex] / 210));
            });
            setLevels(next);
            analyserFrameRef.current = requestAnimationFrame(sample);
          };
          analyserFrameRef.current = requestAnimationFrame(sample);
        } catch {
          // Waveform visualization is optional; recording still continues.
        }
      }
    } catch {
      releaseMicrophone();
      if (mountedRef.current) {
        setRecording(false);
        setError("Microphone access was not granted. Check your browser permission and try again, or type your note instead.");
      }
    } finally {
      requestingPermissionRef.current = false;
      if (mountedRef.current) setStarting(false);
    }
  }

  function discardRecording() {
    transcriptionRequestRef.current?.abort();
    transcriptionRequestRef.current = null;
    setTranscribing(false);
    if (recording) stopRecording(true);
    setRecordingBlob(null);
    setElapsedSeconds(0);
    setError("");
  }

  async function transcribeRecording() {
    if (!recordingBlob || transcribing) return;
    const controller = new AbortController();
    transcriptionRequestRef.current = controller;
    setTranscribing(true);
    setError("");
    try {
      const decoder = new OfflineAudioContext(1, 1, PCM_SAMPLE_RATE);
      const decoded = await decoder.decodeAudioData(await recordingBlob.arrayBuffer()).catch(() => {
        throw new Error("This recording could not be read. Record again or type your note.");
      });
      if (controller.signal.aborted) return;
      const form = new FormData();
      form.set("audio", new Blob([encodePcm(decoded)], { type: "application/octet-stream" }), "recording.pcm");
      const response = await fetch("/api/voice/transcribe", {
        method: "POST",
        credentials: "same-origin",
        cache: "no-store",
        body: form,
        signal: controller.signal,
      });
      const result: unknown = await response.json().catch(() => null);
      if (!response.ok) {
        const message = result && typeof result === "object" && "error" in result && typeof result.error === "string"
          ? result.error
          : "The recording could not be transcribed. Your audio is still here. Try again or type your note instead.";
        throw new Error(message);
      }
      const value = result && typeof result === "object" && "transcript" in result ? result.transcript : undefined;
      if (typeof value !== "string" || !value.trim()) throw new Error("No transcript was returned. Try again or type your note instead.");
      setTranscript(value);
      onTranscriptChange(value);
      onTranscriptReady?.(value);
    } catch (failure) {
      if (!controller.signal.aborted) {
        setError(failure instanceof Error ? failure.message : "The recording could not be transcribed. Your audio is still here. Try again or type your note instead.");
      }
    } finally {
      if (transcriptionRequestRef.current === controller) {
        transcriptionRequestRef.current = null;
        setTranscribing(false);
      }
    }
  }

  function updateTranscript(value: string) {
    setTranscript(value);
    onTranscriptChange(value);
  }

  return <section className="form-stack" aria-labelledby="voice-capture-title">
    <div>
      <span className="paper-label">A note in your own words</span>
      <h2 id="voice-capture-title" className="page-heading" style={{ marginTop: 16 }}>Say what you want to remember.</h2>
      <p className="form-hint">Speak naturally in English, Urdu, or Hindi. You can mix languages. Your recording goes to ElevenLabs for transcription, then the transcript is used to prepare an editable draft.</p>
      <p className="form-hint">Record up to 60 seconds. Your microphone starts only when you choose to record, and iMet does not save the audio itself.</p>
    </div>

    {checkingCapability && <p className="form-hint" role="status">Checking whether voice transcription is available before requesting microphone access…</p>}
    {!checkingCapability && !transcriptionAvailable && <p className="form-error" role="alert">{error || "Voice transcription is not available right now. Type your note instead."}</p>}

    {recording && <div className="recording-state" data-recording="true">
      <span className="recording-dot" aria-hidden="true" />
      <div className="voice-waveform" aria-hidden="true">
        {levels.map((level, index) => (
          <span key={index} className="voice-waveform-bar" style={{ transform: `scaleY(${level.toFixed(2)})` }} />
        ))}
      </div>
      <span className="stamp-meta" role="timer" aria-label={`Recording time ${formatRecordingTime(elapsedSeconds)}`}>{formatRecordingTime(elapsedSeconds)} / 01:00</span>
    </div>}

    {starting && <p className="form-hint" role="status">Waiting for microphone permission. You can allow or block access in your browser.</p>}

    {!starting && !recording && !recordingBlob && <AppButton type="button" leadingIcon={RiMicLine} disabled={transcribing || preparing || checkingCapability || !transcriptionAvailable} onClick={() => void startRecording()}>
      Start recording
    </AppButton>}

    {recording && <AppButton type="button" variant="danger" leadingIcon={RiStopCircleLine} onClick={() => stopRecording()}>
      Stop recording
    </AppButton>}

    {recordingBlob && <div className="form-stack">
      {previewUrl && <audio controls preload="metadata" src={previewUrl} aria-label="Recording preview" />}
      <div className="detail-actions">
        <AppButton type="button" leadingIcon={RiMicLine} disabled={transcribing || preparing} onClick={() => void transcribeRecording()}>
          {transcribing ? "Transcribing…" : transcript ? "Try transcription again" : "Transcribe recording"}
        </AppButton>
        <AppButton type="button" variant="secondary" leadingIcon={RiDeleteBinLine} disabled={transcribing || preparing} onClick={discardRecording}>
          Discard recording
        </AppButton>
      </div>
    </div>}

    {transcript && <div>
      <label className="form-label" htmlFor="voice-transcript">Review and edit your transcript</label>
      <textarea id="voice-transcript" className="form-textarea" dir="auto" maxLength={4000} value={transcript} disabled={preparing} onChange={(event) => updateTranscript(event.target.value)} />
      <p className="form-hint">{transcript.length}/4000 characters. Check names and details before using this note.</p>
    </div>}

    {transcribing && <p className="form-hint" role="status">Transcribing your recording. Your audio is still on this page.</p>}
    {preparing && <p className="form-hint" role="status">Preparing the details from your transcript…</p>}
    {error && (transcriptionAvailable || checkingCapability) && <p className="form-error" role="alert">{error}</p>}
  </section>;
}
