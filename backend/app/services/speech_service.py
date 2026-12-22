"""Optional local speech services: Whisper STT and Piper TTS.

Both engines are optional on the backend because modern browsers already provide
free Web Speech API (STT) and SpeechSynthesis (TTS) out of the box.
"""

from __future__ import annotations

import importlib.util
import shutil
import subprocess
import tempfile
from pathlib import Path

from app.config import Settings, get_settings


class SpeechServiceError(Exception):
    """Raised when local Whisper or Piper synthesis/transcription cannot run."""


class SpeechService:
    """Manages optional local Whisper STT and Piper TTS."""

    def __init__(self, settings: Settings | None = None) -> None:
        self.settings = settings or get_settings()
        self._whisper_model: object | None = None

    def _is_whisper_installed(self) -> bool:
        return importlib.util.find_spec("faster_whisper") is not None

    def _resolve_piper_paths(self) -> tuple[Path | None, Path | None]:
        exe_raw = self.settings.piper_executable.strip()
        model_raw = self.settings.piper_model_path.strip()

        exe_path: Path | None = None
        if exe_raw:
            candidate = Path(exe_raw)
            if candidate.is_file():
                exe_path = candidate
        else:
            which_piper = shutil.which("piper")
            if which_piper:
                exe_path = Path(which_piper)

        model_path = Path(model_raw) if model_raw and Path(model_raw).is_file() else None
        return exe_path, model_path

    def get_capabilities(self) -> dict[str, object]:
        """Inspect whether local Whisper and Piper engines are configured and ready."""
        whisper_installed = self._is_whisper_installed()
        whisper_available = self.settings.enable_local_whisper and whisper_installed
        if not self.settings.enable_local_whisper:
            whisper_msg = "Disabled (set ENABLE_LOCAL_WHISPER=true and install faster-whisper to enable; browser Web Speech API works without it)"
        elif not whisper_installed:
            whisper_msg = "ENABLE_LOCAL_WHISPER=true, but faster-whisper is not installed"
        else:
            whisper_msg = f"Local Whisper ({self.settings.whisper_model_size}) ready"

        exe_path, model_path = self._resolve_piper_paths()
        piper_available = bool(exe_path and model_path)
        if piper_available:
            piper_msg = f"Piper TTS ready ({model_path.name})"  # type: ignore[union-attr]
        else:
            piper_msg = "Not configured (set PIPER_EXECUTABLE and PIPER_MODEL_PATH in .env; browser SpeechSynthesis works out of the box)"

        return {
            "whisper_enabled": self.settings.enable_local_whisper,
            "whisper_available": whisper_available,
            "whisper_model_size": self.settings.whisper_model_size,
            "whisper_message": whisper_msg,
            "piper_available": piper_available,
            "piper_message": piper_msg,
        }

    def _decode_audio_to_float32(self, audio_path: Path, sampling_rate: int = 16000):
        """Decode audio file to 16kHz mono float32 numpy array using PyAV.

        Avoids faster_whisper.decode_audio's `metadata_errors="ignore"` kwarg,
        which raises TypeError on newer PyAV (av>=19) releases.
        """
        import gc
        import io
        import av  # type: ignore[import-not-found]
        import numpy as np  # type: ignore[import-not-found]

        resampler = av.audio.resampler.AudioResampler(
            format="s16",
            layout="mono",
            rate=sampling_rate,
        )
        raw_buffer = io.BytesIO()
        dtype = np.int16

        with av.open(str(audio_path), mode="r") as container:
            audio_streams = [s for s in container.streams if s.type == "audio"]
            if not audio_streams:
                raise SpeechServiceError("No audio stream found in uploaded recording.")
            for frame in container.decode(audio=0):
                for resampled in resampler.resample(frame):
                    arr = resampled.to_ndarray()
                    dtype = arr.dtype
                    raw_buffer.write(arr.tobytes())
            for resampled in resampler.resample(None):
                arr = resampled.to_ndarray()
                dtype = arr.dtype
                raw_buffer.write(arr.tobytes())

        del resampler
        gc.collect()

        raw_bytes = raw_buffer.getvalue()
        if not raw_bytes:
            return np.zeros((0,), dtype=np.float32)
        return np.frombuffer(raw_bytes, dtype=dtype).astype(np.float32) / 32768.0

    def transcribe_audio_bytes(self, audio_bytes: bytes, suffix: str = ".webm") -> str:
        """Transcribe uploaded audio bytes using local faster-whisper."""
        if not self.settings.enable_local_whisper:
            raise SpeechServiceError("Local Whisper is disabled. Enable ENABLE_LOCAL_WHISPER=true or use browser Web Speech API.")
        if not self._is_whisper_installed():
            raise SpeechServiceError("faster-whisper is not installed. Install backend/requirements-speech.txt first.")

        from faster_whisper import WhisperModel  # type: ignore[import-not-found]

        if self._whisper_model is None:
            self._whisper_model = WhisperModel(
                self.settings.whisper_model_size,
                device=self.settings.whisper_device,
                compute_type="int8",
            )

        with tempfile.NamedTemporaryFile(suffix=suffix, delete=False) as tmp:
            tmp.write(audio_bytes)
            tmp_path = Path(tmp.name)

        try:
            audio_array = self._decode_audio_to_float32(tmp_path)
            if audio_array.size == 0:
                return ""
            segments, _info = self._whisper_model.transcribe(audio_array, language="en")  # type: ignore[attr-defined]
            text = " ".join(segment.text.strip() for segment in segments).strip()
            return text
        except SpeechServiceError:
            raise
        except Exception as exc:
            raise SpeechServiceError(f"Could not decode or transcribe audio: {exc}") from exc
        finally:
            tmp_path.unlink(missing_ok=True)

    def synthesize_piper_wav(self, text: str, speed: float = 1.0) -> bytes:
        """Synthesize speech to WAV audio bytes via local Piper TTS binary."""
        exe_path, model_path = self._resolve_piper_paths()
        if not exe_path or not model_path:
            raise SpeechServiceError(
                "Piper TTS is not configured. Set PIPER_EXECUTABLE and PIPER_MODEL_PATH in .env, "
                "or use the built-in browser SpeechSynthesis voice."
            )

        # Piper length_scale < 1.0 speaks faster, > 1.0 speaks slower
        length_scale = round(max(0.5, min(2.0, 1.0 / max(0.5, speed))), 2)

        with tempfile.NamedTemporaryFile(suffix=".wav", delete=False) as tmp:
            out_path = Path(tmp.name)

        try:
            cmd = [
                str(exe_path),
                "--model",
                str(model_path),
                "--output_file",
                str(out_path),
                "--length_scale",
                str(length_scale),
            ]
            proc = subprocess.run(
                cmd,
                input=text.encode("utf-8"),
                capture_output=True,
                timeout=30,
                check=False,
            )
            if proc.returncode != 0 or not out_path.exists():
                err = proc.stderr.decode("utf-8", errors="ignore").strip()
                raise SpeechServiceError(f"Piper TTS failed: {err or 'unknown error'}")
            return out_path.read_bytes()
        finally:
            out_path.unlink(missing_ok=True)
