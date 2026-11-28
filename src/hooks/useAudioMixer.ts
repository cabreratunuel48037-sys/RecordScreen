import { useCallback, useEffect, useRef, useState } from 'react';
import { AudioConfig } from '../types/studio';

interface MixerNodes {
  ctx: AudioContext;
  dest: MediaStreamAudioDestinationNode;
  micSource: MediaStreamAudioSourceNode | null;
  micGain: GainNode;
  micAnalyser: AnalyserNode;
  sysSource: MediaStreamAudioSourceNode | null;
  sysGain: GainNode;
  sysAnalyser: AnalyserNode;
}

export function useAudioMixer(
  audioConfig: AudioConfig,
  micStream: MediaStream | null,
  displayStream: MediaStream | null
) {
  const nodesRef = useRef<MixerNodes | null>(null);
  const [micLevel, setMicLevel] = useState(0);
  const [systemLevel, setSystemLevel] = useState(0);
  const [hasSystemAudioTrack, setHasSystemAudioTrack] = useState(false);

  const ensureContext = useCallback(() => {
    if (nodesRef.current && nodesRef.current.ctx.state !== 'closed') {
      if (nodesRef.current.ctx.state === 'suspended') {
        nodesRef.current.ctx.resume().catch(() => undefined);
      }
      return nodesRef.current;
    }

    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new AudioCtx();
    const dest = ctx.createMediaStreamDestination();

    const micGain = ctx.createGain();
    const micAnalyser = ctx.createAnalyser();
    micAnalyser.fftSize = 256;
    micGain.connect(micAnalyser);
    micAnalyser.connect(dest);

    const sysGain = ctx.createGain();
    const sysAnalyser = ctx.createAnalyser();
    sysAnalyser.fftSize = 256;
    sysGain.connect(sysAnalyser);
    sysAnalyser.connect(dest);

    nodesRef.current = {
      ctx,
      dest,
      micSource: null,
      micGain,
      micAnalyser,
      sysSource: null,
      sysGain,
      sysAnalyser,
    };
    return nodesRef.current;
  }, []);

  // Connect microphone stream
  useEffect(() => {
    const hasMic = Boolean(micStream && micStream.getAudioTracks().length > 0);
    if (!hasMic && !displayStream?.getAudioTracks().length) {
      return;
    }
    const nodes = ensureContext();

    if (nodes.micSource) {
      try {
        nodes.micSource.disconnect();
      } catch {
        // ignore
      }
      nodes.micSource = null;
    }

    if (micStream && micStream.getAudioTracks().length > 0) {
      const src = nodes.ctx.createMediaStreamSource(micStream);
      src.connect(nodes.micGain);
      nodes.micSource = src;
    }
  }, [micStream, displayStream, ensureContext]);

  // Connect system audio from display stream
  useEffect(() => {
    const sysAudioTracks = displayStream?.getAudioTracks() ?? [];
    setHasSystemAudioTrack(sysAudioTracks.length > 0);

    if (sysAudioTracks.length === 0 && !micStream?.getAudioTracks().length) {
      return;
    }
    const nodes = ensureContext();

    if (nodes.sysSource) {
      try {
        nodes.sysSource.disconnect();
      } catch {
        // ignore
      }
      nodes.sysSource = null;
    }

    if (sysAudioTracks.length > 0) {
      const audioOnlyStream = new MediaStream(sysAudioTracks);
      const src = nodes.ctx.createMediaStreamSource(audioOnlyStream);
      src.connect(nodes.sysGain);
      nodes.sysSource = src;
    }
  }, [displayStream, micStream, ensureContext]);

  // Update gains dynamically
  useEffect(() => {
    const nodes = nodesRef.current;
    if (!nodes) return;
    const now = nodes.ctx.currentTime;
    nodes.micGain.gain.setTargetAtTime(
      audioConfig.micEnabled ? audioConfig.micVolume : 0,
      now,
      0.02
    );
    nodes.sysGain.gain.setTargetAtTime(
      audioConfig.systemAudioEnabled ? audioConfig.systemVolume : 0,
      now,
      0.02
    );
  }, [audioConfig]);

  // Meter polling
  useEffect(() => {
    let rafId = 0;
    const micBuf = new Uint8Array(128);
    const sysBuf = new Uint8Array(128);

    const computeRms = (analyser: AnalyserNode, buf: Uint8Array<ArrayBuffer>) => {
      analyser.getByteTimeDomainData(buf);
      let sum = 0;
      for (let i = 0; i < buf.length; i++) {
        const v = (buf[i] - 128) / 128;
        sum += v * v;
      }
      return Math.min(1, Math.sqrt(sum / buf.length) * 3.2);
    };

    const tick = () => {
      const nodes = nodesRef.current;
      if (nodes && nodes.ctx.state === 'running') {
        setMicLevel(
          nodes.micSource && audioConfig.micEnabled ? computeRms(nodes.micAnalyser, micBuf) : 0
        );
        setSystemLevel(
          nodes.sysSource && audioConfig.systemAudioEnabled
            ? computeRms(nodes.sysAnalyser, sysBuf)
            : 0
        );
      } else {
        setMicLevel(0);
        setSystemLevel(0);
      }
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [audioConfig.micEnabled, audioConfig.systemAudioEnabled]);

  useEffect(() => {
    return () => {
      if (nodesRef.current && nodesRef.current.ctx.state !== 'closed') {
        nodesRef.current.ctx.close().catch(() => undefined);
      }
    };
  }, []);

  const getMixedAudioTracks = useCallback((): MediaStreamTrack[] => {
    const hasMic = audioConfig.micEnabled && (micStream?.getAudioTracks().length ?? 0) > 0;
    const hasSys =
      audioConfig.systemAudioEnabled && (displayStream?.getAudioTracks().length ?? 0) > 0;
    if (!hasMic && !hasSys) return [];
    const nodes = ensureContext();
    return nodes.dest.stream.getAudioTracks();
  }, [audioConfig.micEnabled, audioConfig.systemAudioEnabled, micStream, displayStream, ensureContext]);

  return {
    micLevel,
    systemLevel,
    hasSystemAudioTrack,
    getMixedAudioTracks,
  };
}
