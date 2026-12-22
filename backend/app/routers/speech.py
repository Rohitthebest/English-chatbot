"""Speech capabilities, optional local Whisper STT, and optional Piper TTS."""

from __future__ import annotations

from pathlib import Path

from fastapi import APIRouter, Depends, File, HTTPException, Response, UploadFile, status

from app.dependencies import get_speech_service
from app.schemas import SpeechCapabilitiesResponse, SpeechSynthesizeRequest
from app.services.speech_service import SpeechService, SpeechServiceError

router = APIRouter(prefix="/api/speech", tags=["speech"])


@router.get("/status", response_model=SpeechCapabilitiesResponse)
def get_speech_status(
    speech: SpeechService = Depends(get_speech_service),
) -> SpeechCapabilitiesResponse:
    """Report whether local Whisper STT and Piper TTS are available."""
    caps = speech.get_capabilities()
    return SpeechCapabilitiesResponse(**caps)  # type: ignore[arg-type]


@router.post("/transcribe")
async def transcribe_audio(
    file: UploadFile = File(...),
    speech: SpeechService = Depends(get_speech_service),
) -> dict[str, str]:
    """Transcribe uploaded audio using local Whisper if enabled."""
    audio_bytes = await file.read()
    if not audio_bytes:
        raise HTTPException(status_code=422, detail="Uploaded audio file is empty")
    suffix = Path(file.filename or "recording.webm").suffix or ".webm"
    try:
        text = speech.transcribe_audio_bytes(audio_bytes, suffix=suffix)
        return {"text": text, "engine": "whisper"}
    except SpeechServiceError as exc:
        raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail=str(exc)) from exc


@router.post("/synthesize")
def synthesize_speech(
    payload: SpeechSynthesizeRequest,
    speech: SpeechService = Depends(get_speech_service),
) -> Response:
    """Synthesize speech to WAV using local Piper TTS if configured."""
    try:
        wav_bytes = speech.synthesize_piper_wav(payload.text, speed=payload.speed)
        return Response(content=wav_bytes, media_type="audio/wav")
    except SpeechServiceError as exc:
        raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail=str(exc)) from exc
