import { useEffect, useState, useCallback } from "react";
import { useAppSelector } from "./storeHooks";
import alertSoundUrl from "../assets/alert.mp3";
import {
  AUDIO_ALARM_FALL_FREQ_HIGH,
  AUDIO_ALARM_FALL_FREQ_LOW,
  AUDIO_ALARM_CROWD_FREQ,
} from "../utils/constants";

// Shared audio singleton state across components
let globalAudioCtx: AudioContext | null = null;
let globalMasterGain: GainNode | null = null;
let globalAudioElem: HTMLAudioElement | null = null;
let globalFallTimeout: ReturnType<typeof setTimeout> | null = null;
let globalCrowdTimeout: ReturnType<typeof setTimeout> | null = null;
let globalActiveSirenOsc: OscillatorNode | null = null;
let globalActiveCrowdOscs: OscillatorNode[] = [];

let globalPlayingFall = false;
let globalPlayingCrowd = false;
const listeners = new Set<() => void>();

function notifyListeners() {
  listeners.forEach((fn) => {
    try {
      fn();
    } catch (e) {
      console.error("Error in audio listener:", e);
    }
  });
}

export function useAlarmSound() {
  const soundEnabled = useAppSelector((state) => state.alert.soundEnabled);
  const soundVolume = useAppSelector((state) => state.settings.soundVolume);

  const [isPlayingFall, setIsPlayingFall] = useState<boolean>(globalPlayingFall);
  const [isPlayingCrowd, setIsPlayingCrowd] = useState<boolean>(globalPlayingCrowd);

  // Subscribe local component state to global playback status
  useEffect(() => {
    const syncState = () => {
      setIsPlayingFall(globalPlayingFall);
      setIsPlayingCrowd(globalPlayingCrowd);
    };
    listeners.add(syncState);
    return () => {
      listeners.delete(syncState);
    };
  }, []);

  // Initialize AudioContext and Audio element on demand
  const initAudio = useCallback(() => {
    if (!globalAudioElem) {
      try {
        globalAudioElem = new Audio(alertSoundUrl);
        globalAudioElem.preload = "auto";
      } catch (err) {
        console.warn("Failed to pre-initialize audio element:", err);
      }
    }

    if (!globalAudioCtx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        globalAudioCtx = new AudioCtx();
        globalMasterGain = globalAudioCtx.createGain();
        globalMasterGain.gain.setValueAtTime(
          Math.max(0, Math.min(1, soundVolume)),
          globalAudioCtx.currentTime
        );
        globalMasterGain.connect(globalAudioCtx.destination);
      }
    }
    if (globalAudioCtx && globalAudioCtx.state === "suspended") {
      globalAudioCtx.resume().catch(() => {});
    }
  }, [soundVolume]);

  // Real-time volume synchronization: immediately affects any active audio playback
  useEffect(() => {
    const vol = Math.max(0, Math.min(1, soundVolume));
    if (globalAudioElem) {
      globalAudioElem.volume = vol;
    }
    if (globalMasterGain && globalAudioCtx) {
      try {
        globalMasterGain.gain.setValueAtTime(vol, globalAudioCtx.currentTime);
      } catch {}
    }
  }, [soundVolume]);

  // First user gesture listener for browser autoplay policy
  useEffect(() => {
    const handleFirstGesture = () => {
      initAudio();
      window.removeEventListener("click", handleFirstGesture);
      window.removeEventListener("keydown", handleFirstGesture);
    };
    window.addEventListener("click", handleFirstGesture);
    window.addEventListener("keydown", handleFirstGesture);

    return () => {
      window.removeEventListener("click", handleFirstGesture);
      window.removeEventListener("keydown", handleFirstGesture);
    };
  }, [initAudio]);

  // Stop fall alarm specifically
  const stopFallAlarm = useCallback(() => {
    if (globalFallTimeout) {
      clearTimeout(globalFallTimeout);
      globalFallTimeout = null;
    }
    if (globalAudioElem) {
      try {
        globalAudioElem.pause();
        globalAudioElem.currentTime = 0;
      } catch {}
    }
    if (globalActiveSirenOsc) {
      try {
        globalActiveSirenOsc.stop();
        globalActiveSirenOsc.disconnect();
      } catch {}
      globalActiveSirenOsc = null;
    }
    globalPlayingFall = false;
    notifyListeners();
  }, []);

  // Stop crowd pulse alarm specifically
  const stopCrowdAlarm = useCallback(() => {
    if (globalCrowdTimeout) {
      clearTimeout(globalCrowdTimeout);
      globalCrowdTimeout = null;
    }
    globalActiveCrowdOscs.forEach((osc) => {
      try {
        osc.stop();
        osc.disconnect();
      } catch {}
    });
    globalActiveCrowdOscs = [];
    globalPlayingCrowd = false;
    notifyListeners();
  }, []);

  // Stop all active alarms
  const stopAllAlarms = useCallback(() => {
    stopFallAlarm();
    stopCrowdAlarm();
  }, [stopFallAlarm, stopCrowdAlarm]);

  // Fallback Web Audio synth siren if audio file playback fails
  const playFallbackSynth = useCallback(
    (durationSec: number = 3.5) => {
      initAudio();
      if (!globalAudioCtx || !globalMasterGain) return;
      const ctx = globalAudioCtx;
      const now = ctx.currentTime;

      if (globalActiveSirenOsc) {
        try {
          globalActiveSirenOsc.stop();
        } catch {}
      }

      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = "sawtooth";
      gain.gain.setValueAtTime(0.4, now);

      const cycles = Math.floor(durationSec / 0.4);
      for (let i = 0; i < cycles; i++) {
        const t = now + i * 0.4;
        osc.frequency.setValueAtTime(AUDIO_ALARM_FALL_FREQ_HIGH, t);
        osc.frequency.exponentialRampToValueAtTime(AUDIO_ALARM_FALL_FREQ_LOW, t + 0.2);
      }

      gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);
      osc.connect(gain);
      gain.connect(globalMasterGain);

      osc.start(now);
      osc.stop(now + durationSec);

      globalActiveSirenOsc = osc;
    },
    [initAudio]
  );

  // Fall Alarm Siren: Plays alert.mp3 from src/assets with fallback
  const playFallSiren = useCallback(
    (durationSec: number = 3.5, ignoreMute: boolean = false) => {
      if ((!soundEnabled && !ignoreMute) || soundVolume <= 0) return;
      stopAllAlarms();
      initAudio();

      globalPlayingFall = true;
      notifyListeners();

      try {
        if (!globalAudioElem) {
          globalAudioElem = new Audio(alertSoundUrl);
          globalAudioElem.preload = "auto";
        }
        const audio = globalAudioElem;
        audio.volume = Math.max(0, Math.min(1, soundVolume));
        audio.currentTime = 0;

        audio.onended = () => {
          stopFallAlarm();
        };

        const playPromise = audio.play();
        if (playPromise !== undefined) {
          playPromise.catch((err) => {
            console.warn("HTML5 audio playback error, falling back to Web Audio synth:", err);
            playFallbackSynth(durationSec);
          });
        }
      } catch (err) {
        console.warn("Direct audio playback failed:", err);
        playFallbackSynth(durationSec);
      }

      if (durationSec > 0) {
        if (globalFallTimeout) clearTimeout(globalFallTimeout);
        globalFallTimeout = setTimeout(() => {
          stopFallAlarm();
        }, durationSec * 1000);
      }
    },
    [soundEnabled, soundVolume, initAudio, stopAllAlarms, stopFallAlarm, playFallbackSynth]
  );

  // Crowd Warning Pulse: Staccato alarm beeps
  const playCrowdPulse = useCallback(
    (beepsCount: number = 8, ignoreMute: boolean = false) => {
      if ((!soundEnabled && !ignoreMute) || soundVolume <= 0) return;
      stopAllAlarms();
      initAudio();

      if (!globalAudioCtx || !globalMasterGain) return;
      const ctx = globalAudioCtx;
      const now = ctx.currentTime;

      globalPlayingCrowd = true;
      notifyListeners();

      for (let i = 0; i < beepsCount; i++) {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();

        osc.type = "sine";
        osc.frequency.setValueAtTime(AUDIO_ALARM_CROWD_FREQ, now + i * 0.25);

        gain.gain.setValueAtTime(0, now + i * 0.25);
        gain.gain.linearRampToValueAtTime(0.5, now + i * 0.25 + 0.03);
        gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.25 + 0.18);

        osc.connect(gain);
        gain.connect(globalMasterGain);

        osc.start(now + i * 0.25);
        osc.stop(now + i * 0.25 + 0.2);

        globalActiveCrowdOscs.push(osc);
      }

      const totalDurationMs = beepsCount * 250;
      globalCrowdTimeout = setTimeout(() => {
        stopCrowdAlarm();
      }, totalDurationMs);
    },
    [soundEnabled, soundVolume, initAudio, stopAllAlarms, stopCrowdAlarm]
  );

  // Toggle Fall Siren (start or stop on click)
  const toggleFallSiren = useCallback(
    (durationSec: number = 5.0, ignoreMute: boolean = false) => {
      if (globalPlayingFall) {
        stopFallAlarm();
      } else {
        playFallSiren(durationSec, ignoreMute);
      }
    },
    [playFallSiren, stopFallAlarm]
  );

  // Toggle Crowd Warning Pulse (start or stop on click)
  const toggleCrowdPulse = useCallback(
    (beepsCount: number = 8, ignoreMute: boolean = false) => {
      if (globalPlayingCrowd) {
        stopCrowdAlarm();
      } else {
        playCrowdPulse(beepsCount, ignoreMute);
      }
    },
    [playCrowdPulse, stopCrowdAlarm]
  );

  return {
    playFallSiren,
    playCrowdPulse,
    stopAllAlarms,
    stopFallAlarm,
    stopCrowdAlarm,
    toggleFallSiren,
    toggleCrowdPulse,
    isPlayingFall,
    isPlayingCrowd,
    initAudio,
  };
}
