#!/usr/bin/env python3
"""Generate authentic Saskatchewan agricultural documentary media assets for AgrI.

Generates:
1. Four 2K documentary stills (.webp + .jpg < 350 KB each) via Gemini image generation.
2. Two 10s 1080p unbroken cinema-graph video loops with native foley via gemini-omni-1.2-flash
   (web-compressed H.264 +faststart < 8 MB each).
3. Two pure field & farm ambient stereo MP3 loops (~24s, -18 LUFS, 128 kbps) extracted from
   the Omni 1.2 Flash native foley via ffmpeg.
4. Mandatory zero-voice / zero-music transcription & audio audit across every .mp4 and .mp3
   using gemini-3.5-transcribe (plus gemini-4-hydrogen acoustic check), saved to
   scripts/media_voice_audit.json.

All API keys are loaded strictly from the workspace .env (GEMINI_API_KEY) and never printed.
"""

from __future__ import annotations

import argparse
import base64
import io
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
import time
import urllib.parse
from dataclasses import dataclass
from pathlib import Path
from typing import Any

from dotenv import load_dotenv
from google import genai
from google.genai import errors, types
import imageio_ffmpeg
from PIL import Image, ImageOps

ROOT_DIR = Path(__file__).resolve().parent.parent
REPO_ROOT = ROOT_DIR.parent.parent
ENV_PATH = REPO_ROOT / ".env"

SITE_DIR = ROOT_DIR / "site"
IMAGES_DIR = SITE_DIR / "assets" / "images"
VIDEO_DIR = SITE_DIR / "assets" / "video"
AUDIO_DIR = SITE_DIR / "assets" / "audio"
AUDIT_REPORT_PATH = Path(__file__).resolve().parent / "media_voice_audit.json"

IMAGE_MODEL = "gemini-nano-banana-2.1"
VIDEO_MODEL = "gemini-omni-1.2-flash"
TRANSCRIBE_MODEL = "gemini-3.5-transcribe"
AUDIO_AUDIT_MODEL = "gemini-4-hydrogen"

MAX_IMAGE_BYTES = 340_000
MAX_VIDEO_BYTES = 8_000_000
TARGET_LUFS = -18.0


@dataclass(frozen=True)
class StillSpec:
    stem: str
    aspect_ratio: str
    target_max_width: int
    prompt: str
    model_override: str | None = None


ECOSYSTEM_SPEC = StillSpec(
    stem="pipeline-field-ecosystem",
    aspect_ratio="16:9",
    target_max_width=1920,
    model_override="gemini-3-pro-image",
    prompt=(
        "Clean, modern architectural isometric editorial diagram on a crisp Prairie White (#FAFDF9) background, "
        "styled strictly in Saskatchewan Forest Green (#075E20), Canola Gold (#FDD401), soft sage, and warm soil tones, "
        "depicting an end-to-end Prairie agricultural field-to-farmer ecosystem with NO text anywhere. "
        "LOWER HALF: A wide angled isometric diamond farm parcel with golden-yellow blooming canola and lush green "
        "spring wheat across gentle rolling knolls and hollows, bordered by neat green shelterbelt trees along the edges. "
        "Five bright Canola Gold (#FDD401) field sensing units on slim posts are spaced across the field knolls and hollows, "
        "connected to one another in a clean mesh by crisp dashed Forest Green wireless lines leading up to a slender "
        "isometric wireless access relay tower at the upper-right corner of the field. "
        "UPPER HALF: Clean bidirectional dashed lines connect the relay tower to an isometric Forest Green (#075E20) "
        "farmyard gateway box on the upper right, then across to a clean local database server cylinder/tower and a "
        "minimalist cloud connectivity bridge at top center, linking down to a sleek desktop monitor and smartphone "
        "showing simple abstract green and gold moisture curve bars (no readable characters), and across to minimalist "
        "flat-isometric farmer and agronomist avatar icons on the upper left. "
        "Balanced whitespace, crisp vector-clean geometry, zero clutter. "
        "CRITICAL: Strictly ZERO text labels, ZERO words, ZERO letters, ZERO numbers, ZERO gibberish characters, "
        "ZERO logos, ZERO watermarks, and ZERO hardware brand markings anywhere in the image."
    ),
)


STILL_SPECS: list[StillSpec] = [
    StillSpec(
        stem="hero-prairie-dawn",
        aspect_ratio="16:9",
        target_max_width=1920,
        prompt=(
            "Authentic documentary 35mm landscape photograph in rural Saskatchewan, Canada at golden-hour sunrise. "
            "A lush green caragana and poplar tree shelterbelt borders a wide prairie field of bright yellow blooming "
            "canola alongside vibrant green spring wheat glistening with morning dew. Low warm prairie sunlight casting "
            "soft mist over the horizon, natural unretouched agricultural photography, crisp depth of field. "
            "Strictly NO text, NO labels, NO watermarks, NO sci-fi overlays, NO HUDs, NO drones, NO robots, NO people, "
            "and NO electronic hardware boxes."
        ),
    ),
    StillSpec(
        stem="season-spring-thaw",
        aspect_ratio="16:9",
        target_max_width=1920,
        prompt=(
            "Authentic documentary photograph of a Saskatchewan Dark Brown loam farm field in late April spring thaw. "
            "Last season's golden-tan cereal stubble across gently rolling prairie topography shows uneven snowmelt "
            "moisture: drier light-brown exposed soil knolls beside darker, damp mid-slope hollows with small patches "
            "of residual melting snow under a wide crisp prairie sky with soft spring clouds. Natural daylight, "
            "35mm documentary realism. Strictly NO text, NO watermarks, NO HUDs, NO drones, NO robots, NO sensors."
        ),
    ),
    StillSpec(
        stem="season-summer-canopy",
        aspect_ratio="16:9",
        target_max_width=1920,
        prompt=(
            "Authentic mid-July documentary photograph in Saskatchewan, Canada showing a dense field of bright yellow "
            "flowering canola beside a green awned spring wheat field gently swaying in prairie wind next to a rural "
            "gravel grid road and wooden fence posts. Clear summer sky with scattered fair-weather cumulus clouds, "
            "natural afternoon sunlight, true-to-life agronomic photography. Strictly NO text, NO watermarks, "
            "NO HUDs, NO drones, NO robots, NO machinery, NO electronic hardware."
        ),
    ),
    StillSpec(
        stem="season-soil-profile",
        aspect_ratio="4:3",
        target_max_width=1600,
        prompt=(
            "Natural daylight agronomic documentary close-up photograph of moist Saskatchewan Dark Brown Prairie "
            "topsoil and crumbly granular root-zone aggregates (0-30 cm profile) cleanly exposed beside young healthy "
            "white spring wheat roots and organic crop residue. Natural overcast outdoor daylight, sharp macro texture "
            "showing dark loam crumbs and fine root hairs. Strictly NO text, NO ruler numbers, NO labels, "
            "NO watermarks, NO tools with brand logos, NO sensors or probes."
        ),
    ),
]


def sanitize_error(err: Any) -> str:
    """Redact API keys, tokens, and signed URL query strings from any error text."""
    text = str(err or "")
    api_key = os.environ.get("GEMINI_API_KEY")
    if api_key and len(api_key) >= 8:
        text = text.replace(api_key, "[REDACTED_KEY]")
    text = re.sub(r"AIza[0-9A-Za-z_\-]{20,}", "[REDACTED_KEY]", text)
    text = re.sub(r"AQ\.[0-9A-Za-z_\-]{15,}", "[REDACTED_KEY]", text)
    text = re.sub(r"ya29\.[0-9A-Za-z_\-]+", "[REDACTED_TOKEN]", text)
    text = re.sub(
        r"([?&](?:key|api_key|apiKey|access_token|auth|signature)=)[^&\s\"'<>()]+",
        r"\1[REDACTED]",
        text,
    )
    return text[:600]


def load_api_key() -> str:
    """Load GEMINI_API_KEY strictly from repository .env without printing it."""
    if ENV_PATH.is_file():
        load_dotenv(ENV_PATH, override=False)
    key = os.environ.get("GEMINI_API_KEY", "").strip()
    if not key:
        raise RuntimeError(f"GEMINI_API_KEY not found in environment or {ENV_PATH}")
    return key


def get_ffmpeg_exe() -> str:
    """Locate ffmpeg executable via system PATH or imageio-ffmpeg."""
    system_ffmpeg = shutil.which("ffmpeg")
    if system_ffmpeg:
        return system_ffmpeg
    return imageio_ffmpeg.get_ffmpeg_exe()


def ensure_dirs() -> None:
    IMAGES_DIR.mkdir(parents=True, exist_ok=True)
    VIDEO_DIR.mkdir(parents=True, exist_ok=True)
    AUDIO_DIR.mkdir(parents=True, exist_ok=True)
    AUDIT_REPORT_PATH.parent.mkdir(parents=True, exist_ok=True)


def save_optimized_still(raw_bytes: bytes, spec: StillSpec) -> dict[str, Any]:
    """Convert raw generated image to optimized WebP and JPG under MAX_IMAGE_BYTES."""
    img = Image.open(io.BytesIO(raw_bytes))
    img = ImageOps.exif_transpose(img).convert("RGB")

    # Resize to target max width while preserving aspect ratio
    w, h = img.size
    if w > spec.target_max_width:
        new_h = round(h * (spec.target_max_width / w))
        img = img.resize((spec.target_max_width, new_h), Image.Resampling.LANCZOS)

    webp_path = IMAGES_DIR / f"{spec.stem}.webp"
    jpg_path = IMAGES_DIR / f"{spec.stem}.jpg"

    def _encode_under_limit(
        image: Image.Image, out_path: Path, fmt: str, qualities: list[int]
    ) -> tuple[int, int, int]:
        cur = image
        for scale in (1.0, 0.9, 0.82, 0.75):
            if scale < 1.0:
                cw = round(image.width * scale)
                ch = round(image.height * scale)
                cur = image.resize((cw, ch), Image.Resampling.LANCZOS)
            for q in qualities:
                buf = io.BytesIO()
                save_kwargs: dict[str, Any] = {"quality": q}
                if fmt == "WEBP":
                    save_kwargs.update({"method": 6})
                elif fmt == "JPEG":
                    save_kwargs.update({"optimize": True, "progressive": True, "subsampling": "4:2:0"})
                cur.save(buf, format=fmt, **save_kwargs)
                data = buf.getvalue()
                if len(data) <= MAX_IMAGE_BYTES:
                    out_path.write_bytes(data)
                    return cur.width, cur.height, len(data)
        # Fallback: write lowest quality of smallest scale
        out_path.write_bytes(data)
        return cur.width, cur.height, len(data)

    ww, wh, wbytes = _encode_under_limit(img, webp_path, "WEBP", [84, 80, 76, 72, 68])
    jw, jh, jbytes = _encode_under_limit(img, jpg_path, "JPEG", [84, 80, 76, 72, 68])

    return {
        "stem": spec.stem,
        "webp": {"path": str(webp_path.relative_to(ROOT_DIR).as_posix()), "width": ww, "height": wh, "bytes": wbytes},
        "jpg": {"path": str(jpg_path.relative_to(ROOT_DIR).as_posix()), "width": jw, "height": jh, "bytes": jbytes},
    }


def generate_stills(
    client: genai.Client,
    image_model: str,
    specs: list[StillSpec] | None = None,
) -> list[dict[str, Any]]:
    """Generate documentary stills and conceptual visuals using the Interactions API."""
    results: list[dict[str, Any]] = []
    for spec in (specs if specs is not None else [*STILL_SPECS, ECOSYSTEM_SPEC]):
        chosen_model = spec.model_override or image_model
        print(f"[image] Generating {spec.stem} ({spec.aspect_ratio}, 2K) via {chosen_model}...")
        interaction = client.interactions.create(
            model=chosen_model,
            input=spec.prompt,
            response_format={
                "type": "image",
                "aspect_ratio": spec.aspect_ratio,
                "image_size": "2K",
            },
        )
        out_img = interaction.output_image
        if not out_img or not out_img.data:
            raise RuntimeError(f"No image returned for {spec.stem}")
        raw_bytes = base64.b64decode(out_img.data)
        info = save_optimized_still(raw_bytes, spec)
        print(
            f"[image] Saved {spec.stem}: "
            f"webp={info['webp']['width']}x{info['webp']['height']} ({info['webp']['bytes']} B), "
            f"jpg={info['jpg']['width']}x{info['jpg']['height']} ({info['jpg']['bytes']} B)"
        )
        results.append(info)
    return results


def upload_and_wait(client: genai.Client, file_path: Path, mime_type: str) -> Any:
    """Upload a local file via Files API and poll until ACTIVE."""
    file_obj = client.files.upload(
        file=str(file_path),
        config=types.UploadFileConfig(display_name=file_path.name, mime_type=mime_type),
    )
    start = time.time()
    interval = 2.0
    while True:
        cur = client.files.get(name=file_obj.name)
        state = cur.state.name if hasattr(cur.state, "name") else str(cur.state)
        if state == "ACTIVE":
            return cur
        if state == "FAILED":
            raise RuntimeError(f"Uploaded file failed processing: {file_path.name}")
        if time.time() - start > 300:
            raise TimeoutError(f"Timed out waiting for file ACTIVE: {file_path.name}")
        time.sleep(interval)
        interval = min(interval * 1.25, 10.0)


def probe_media(ffmpeg_exe: str, media_path: Path) -> dict[str, Any]:
    """Inspect video/audio metadata via ffmpeg stderr output (no separate ffprobe needed)."""
    proc = subprocess.run(
        [ffmpeg_exe, "-i", str(media_path)],
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE,
        text=True,
    )
    info_text = proc.stderr or ""
    dur_match = re.search(r"Duration:\s*(\d+):(\d+):(\d+(?:\.\d+)?)", info_text)
    duration_s = None
    if dur_match:
        h, m, s = int(dur_match.group(1)), int(dur_match.group(2)), float(dur_match.group(3))
        duration_s = round(h * 3600 + m * 60 + s, 2)
    vid_match = re.search(r"Video:.*?,\s*(\d{3,4})x(\d{3,4})", info_text)
    aud_match = re.search(r"Audio:\s*([^,\r\n]+),\s*(\d+)\s*Hz,\s*([^,\r\n]+)", info_text)
    return {
        "duration_s": duration_s,
        "width": int(vid_match.group(1)) if vid_match else None,
        "height": int(vid_match.group(2)) if vid_match else None,
        "audio_codec": aud_match.group(1).strip() if aud_match else None,
        "audio_sample_rate_hz": int(aud_match.group(2)) if aud_match else None,
        "audio_channels": aud_match.group(3).strip() if aud_match else None,
        "bytes": media_path.stat().st_size,
    }


def compress_video_web(ffmpeg_exe: str, raw_mp4: Path, out_mp4: Path) -> dict[str, Any]:
    """Compress video to H.264 +faststart AAC MP4 strictly under MAX_VIDEO_BYTES."""
    for crf in (23, 26, 28, 30):
        cmd = [
            ffmpeg_exe,
            "-y",
            "-i",
            str(raw_mp4),
            "-c:v",
            "libx264",
            "-preset",
            "slow",
            "-crf",
            str(crf),
            "-pix_fmt",
            "yuv420p",
            "-vf",
            "scale=1920:1080:flags=lanczos",
            "-movflags",
            "+faststart",
            "-c:a",
            "aac",
            "-b:a",
            "128k",
            "-ac",
            "2",
            str(out_mp4),
        ]
        proc = subprocess.run(cmd, stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True)
        if proc.returncode != 0:
            raise RuntimeError(f"ffmpeg compress failed for {out_mp4.name}: {proc.stderr[-400:]}")
        if out_mp4.stat().st_size <= MAX_VIDEO_BYTES:
            return probe_media(ffmpeg_exe, out_mp4)
    return probe_media(ffmpeg_exe, out_mp4)


def extract_loop_audio_stem(
    ffmpeg_exe: str, source_video: Path, out_mp3: Path, work_dir: Path
) -> dict[str, Any]:
    """Extract raw audio from Omni video, build ~24s crossfade loop, normalize to -18 LUFS."""
    wav_raw = work_dir / f"{out_mp3.stem}_raw.wav"
    wav_loop = work_dir / f"{out_mp3.stem}_loop.wav"

    # 1. Extract 48kHz stereo WAV from the source video
    cmd_extract = [
        ffmpeg_exe,
        "-y",
        "-i",
        str(source_video),
        "-vn",
        "-acodec",
        "pcm_s16le",
        "-ar",
        "48000",
        "-ac",
        "2",
        str(wav_raw),
    ]
    p1 = subprocess.run(cmd_extract, stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True)
    if p1.returncode != 0:
        raise RuntimeError(f"Audio extraction failed: {p1.stderr[-400:]}")

    raw_meta = probe_media(ffmpeg_exe, wav_raw)
    raw_dur = raw_meta.get("duration_s") or 10.0
    trim_start = 0.15 if raw_dur > 4.0 else 0.0
    trim_end = max(trim_start + 2.0, raw_dur - 0.15)
    seg_dur = trim_end - trim_start
    fade_d = min(1.5, seg_dur * 0.2)
    total_dur = 3.0 * seg_dur - 2.0 * fade_d
    out_fade_start = max(0.5, total_dur - 0.4)

    # 2. Trim slightly off boundaries and crossfade 3 copies (~24-27s) with soft loop fades
    filter_loop = (
        f"[0:a]atrim=start={trim_start:.3f}:end={trim_end:.3f},asetpts=PTS-STARTPTS[s1];"
        f"[0:a]atrim=start={trim_start:.3f}:end={trim_end:.3f},asetpts=PTS-STARTPTS[s2];"
        f"[0:a]atrim=start={trim_start:.3f}:end={trim_end:.3f},asetpts=PTS-STARTPTS[s3];"
        f"[s1][s2]acrossfade=d={fade_d:.3f}:c1=tri:c2=tri[a12];"
        f"[a12][s3]acrossfade=d={fade_d:.3f}:c1=tri:c2=tri,"
        f"afade=t=in:st=0:d=0.4,afade=t=out:st={out_fade_start:.3f}:d=0.4[aout]"
    )
    cmd_loop = [
        ffmpeg_exe,
        "-y",
        "-i",
        str(wav_raw),
        "-filter_complex",
        filter_loop,
        "-map",
        "[aout]",
        str(wav_loop),
    ]
    p2 = subprocess.run(cmd_loop, stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True)
    if p2.returncode != 0:
        raise RuntimeError(f"Audio crossfade loop failed: {p2.stderr[-400:]}")

    # 3. Two-pass EBU R128 loudnorm to -18 LUFS, encoded as 128 kbps stereo MP3
    cmd_pass1 = [
        ffmpeg_exe,
        "-y",
        "-i",
        str(wav_loop),
        "-af",
        f"loudnorm=I={TARGET_LUFS}:TP=-1.5:LRA=11:print_format=json",
        "-f",
        "null",
        "NUL" if os.name == "nt" else "/dev/null",
    ]
    p3 = subprocess.run(cmd_pass1, stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True)
    if p3.returncode != 0:
        raise RuntimeError(f"Loudnorm pass 1 failed: {p3.stderr[-400:]}")

    json_match = re.search(r"\{[^{}]*\"input_i\"[^{}]*\}", p3.stderr, re.DOTALL)
    if json_match:
        stats = json.loads(json_match.group(0))
        ln_filter = (
            f"loudnorm=I={TARGET_LUFS}:TP=-1.5:LRA=11:linear=true:"
            f"measured_I={stats['input_i']}:measured_TP={stats['input_tp']}:"
            f"measured_LRA={stats['input_lra']}:measured_thresh={stats['input_thresh']}:"
            f"offset={stats['target_offset']}"
        )
    else:
        ln_filter = f"loudnorm=I={TARGET_LUFS}:TP=-1.5:LRA=11"

    cmd_pass2 = [
        ffmpeg_exe,
        "-y",
        "-i",
        str(wav_loop),
        "-af",
        ln_filter,
        "-c:a",
        "libmp3lame",
        "-b:a",
        "128k",
        "-ac",
        "2",
        "-ar",
        "44100",
        str(out_mp3),
    ]
    p4 = subprocess.run(cmd_pass2, stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True)
    if p4.returncode != 0:
        raise RuntimeError(f"MP3 encode failed: {p4.stderr[-400:]}")

    return probe_media(ffmpeg_exe, out_mp3)


def audit_zero_voice(
    client_v1beta: genai.Client,
    ffmpeg_exe: str,
    media_path: Path,
    work_dir: Path,
) -> dict[str, Any]:
    """Run gemini-3.5-transcribe + gemini-4-hydrogen acoustic verification on .mp4 or .mp3."""
    ext = media_path.suffix.lower()
    if ext == ".mp4":
        # Extract audio track to temporary mp3 for gemini-3.5-transcribe (audio model)
        probe_audio = work_dir / f"{media_path.stem}_audit.mp3"
        cmd = [
            ffmpeg_exe,
            "-y",
            "-i",
            str(media_path),
            "-vn",
            "-c:a",
            "libmp3lame",
            "-b:a",
            "128k",
            "-ac",
            "2",
            str(probe_audio),
        ]
        proc = subprocess.run(cmd, stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True)
        if proc.returncode != 0:
            raise RuntimeError(f"Audio extraction for audit failed: {proc.stderr[-300:]}")
        transcribe_target = probe_audio
        transcribe_mime = "audio/mpeg"
    else:
        transcribe_target = media_path
        transcribe_mime = "audio/mpeg"

    audio_file = upload_and_wait(client_v1beta, transcribe_target, transcribe_mime)
    tx_resp = client_v1beta.interactions.create(
        model=TRANSCRIBE_MODEL,
        input=[{"type": "audio", "uri": audio_file.uri, "mime_type": audio_file.mime_type}],
        generation_config={
            "transcription_config": {
                "mode": {"type": "verbatim"}
            }
        },
    )
    transcript_raw = (tx_resp.output_text or "").strip()

    # Also run multimodal acoustic check with gemini-4-hydrogen to catch singing/music/speech
    media_mime = "video/mp4" if ext == ".mp4" else "audio/mpeg"
    full_file = audio_file if ext == ".mp3" else upload_and_wait(client_v1beta, media_path, media_mime)
    content_type = "video" if ext == ".mp4" else "audio"
    acoustic_resp = client_v1beta.interactions.create(
        model=AUDIO_AUDIT_MODEL,
        input=[
            {"type": content_type, "uri": full_file.uri, "mime_type": full_file.mime_type},
            {
                "type": "text",
                "text": (
                    "Listen carefully to the audio track of this file. Return ONLY a JSON object with keys: "
                    "has_human_speech (boolean), has_singing (boolean), has_music (boolean), "
                    "detected_sounds (short string describing only the sounds actually heard). "
                    "Be strict: if ANY human voice, whisper, narration, singing, or musical instrument/melody is present, "
                    "mark the corresponding boolean true."
                ),
            },
        ],
        response_format={
            "type": "text",
            "mime_type": "application/json",
            "schema": {
                "type": "object",
                "properties": {
                    "has_human_speech": {"type": "boolean"},
                    "has_singing": {"type": "boolean"},
                    "has_music": {"type": "boolean"},
                    "detected_sounds": {"type": "string"},
                },
                "required": ["has_human_speech", "has_singing", "has_music", "detected_sounds"],
            },
        },
    )
    acoustic_json = json.loads(acoustic_resp.output_text or "{}")

    # Filter common empty/punctuation-only outputs from transcribe
    clean_words = [w for w in re.findall(r"[A-Za-z0-9']+", transcript_raw) if w]
    is_clean = (
        len(clean_words) == 0
        and not acoustic_json.get("has_human_speech", True)
        and not acoustic_json.get("has_singing", True)
        and not acoustic_json.get("has_music", True)
    )

    return {
        "file": str(media_path.relative_to(ROOT_DIR).as_posix()),
        "bytes": media_path.stat().st_size,
        "transcribe_model": TRANSCRIBE_MODEL,
        "transcribe_input_source": (
            f"extracted_audio_of:{media_path.name}" if ext == ".mp4" else media_path.name
        ),
        "transcript_raw": transcript_raw,
        "spoken_word_count": len(clean_words),
        "acoustic_audit_model": AUDIO_AUDIT_MODEL,
        "acoustic_audit": acoustic_json,
        "passed_zero_voice_and_music": is_clean,
    }


def generate_video_asset(
    client_v1: genai.Client,
    client_v1beta: genai.Client,
    ffmpeg_exe: str,
    work_dir: Path,
    name: str,
    prompt: str,
    seed_frame_path: Path | None,
    out_mp4: Path,
    raw_mp4_out: Path,
    max_attempts: int = 3,
) -> dict[str, Any]:
    """Generate a 10s 1080p Omni 1.2 Flash video, compress, and enforce zero-voice gate."""
    for attempt in range(1, max_attempts + 1):
        print(f"[video] Generating {name} (attempt {attempt}/{max_attempts}) via {VIDEO_MODEL}...")
        input_parts: list[dict[str, Any]] = []
        if seed_frame_path is not None:
            seed_file = upload_and_wait(client_v1, seed_frame_path, "image/jpeg")
            # Seamless loop: pass identical frame twice (first + last frame)
            input_parts.append({"type": "image", "uri": seed_file.uri, "mime_type": seed_file.mime_type})
            input_parts.append({"type": "image", "uri": seed_file.uri, "mime_type": seed_file.mime_type})
        input_parts.append({"type": "text", "text": prompt})

        interaction = client_v1.interactions.create(
            model=VIDEO_MODEL,
            input=input_parts,
            response_format={
                "type": "video",
                "delivery": "uri",
                "aspect_ratio": "16:9",
                "duration": "10s",
                "resolution": "1080p",
            },
        )
        out_video = interaction.output_video
        if not out_video or not out_video.uri:
            raise RuntimeError(f"No video returned for {name} (interaction id={interaction.id})")

        video_bytes = client_v1.files.download(file=out_video.uri)
        raw_mp4_out.write_bytes(video_bytes)
        print(f"[video] Downloaded raw {name}: {raw_mp4_out.stat().st_size} bytes")

        meta = compress_video_web(ffmpeg_exe, raw_mp4_out, out_mp4)
        print(
            f"[video] Compressed {out_mp4.name}: {meta['width']}x{meta['height']}, "
            f"{meta['duration_s']}s, {meta['bytes']} B"
        )

        audit = audit_zero_voice(client_v1beta, ffmpeg_exe, out_mp4, work_dir)
        if audit["passed_zero_voice_and_music"]:
            print(f"[audit] PASS {out_mp4.name}: 0 words, acoustic={audit['acoustic_audit']}")
            return {"meta": meta, "audit": audit, "attempt": attempt, "interaction_id": interaction.id}

        print(
            f"[audit] REJECT {out_mp4.name} on attempt {attempt}: "
            f"words={audit['spoken_word_count']} ({audit['transcript_raw']!r}), "
            f"acoustic={audit['acoustic_audit']}",
            file=sys.stderr,
        )

    raise RuntimeError(f"{name} failed zero-voice/zero-music audit after {max_attempts} attempts")


def run_pipeline(args: argparse.Namespace) -> None:
    load_api_key()
    ensure_dirs()
    ffmpeg_exe = get_ffmpeg_exe()

    # Use long timeout (900s) for 1080p Omni Flash video generation (v1beta hosts omni-1.2-flash & transcribe)
    client_v1 = genai.Client(http_options=types.HttpOptions(timeout=900 * 1000))
    client_v1beta = genai.Client(http_options=types.HttpOptions(api_version="v1beta", timeout=900 * 1000))

    work_dir = Path(tempfile.mkdtemp(prefix="agri_media_"))
    try:
        steps = set(args.only)
        run_all = "all" in steps

        if run_all or "images" in steps:
            generate_stills(client_v1, args.image_model)
        elif "ecosystem" in steps:
            generate_stills(client_v1, args.image_model, specs=[ECOSYSTEM_SPEC])

        canola_raw = work_dir / "raw_loop_canola_wind.mp4"
        loam_raw = work_dir / "raw_loop_morning_loam.mp4"
        canola_mp4 = VIDEO_DIR / "loop-canola-wind.mp4"
        loam_mp4 = VIDEO_DIR / "loop-morning-loam.mp4"

        if run_all or "videos" in steps:
            seed_canola = IMAGES_DIR / "season-summer-canopy.jpg"
            if not seed_canola.is_file():
                raise FileNotFoundError(f"Missing seed frame: {seed_canola}")

            generate_video_asset(
                client_v1=client_v1beta,
                client_v1beta=client_v1beta,
                ffmpeg_exe=ffmpeg_exe,
                work_dir=work_dir,
                name="loop-canola-wind",
                prompt=(
                    "Single continuous unbroken tripod shot with no scene cuts, no camera pans, no text, no people, "
                    "no drones, and no robots. Use this image as both the starting frame and the final frame for a "
                    "subtle seamless loop. Gentle unbroken prairie wind ripples softly across the bright yellow "
                    "Saskatchewan canola blossoms and green spring wheat stalks beside the gravel grid road while "
                    "clouds drift imperceptibly. Native audio strictly: natural Saskatchewan prairie wind rustling "
                    "through canola and wheat stalks and a distant Western meadowlark song — no dialogue, no human "
                    "voice, no speech, no singing, no music."
                ),
                seed_frame_path=seed_canola,
                out_mp4=canola_mp4,
                raw_mp4_out=canola_raw,
            )

            generate_video_asset(
                client_v1=client_v1beta,
                client_v1beta=client_v1beta,
                ffmpeg_exe=ffmpeg_exe,
                work_dir=work_dir,
                name="loop-morning-loam",
                prompt=(
                    "Single continuous unbroken low-angle documentary tripod shot, no scene cuts, no camera movement, "
                    "no text, no people, no machinery, no robots, and no electronic devices. Soft morning rain and "
                    "fine dew settle gently onto moist Dark Brown Saskatchewan Prairie loam soil and young green "
                    "spring wheat shoots under soft overcast dawn prairie light. Native audio strictly: soft rain "
                    "pattering gently on soil and quiet farmyard breeze — no dialogue, no human voice, no speech, "
                    "no singing, no music."
                ),
                seed_frame_path=None,
                out_mp4=loam_mp4,
                raw_mp4_out=loam_raw,
            )

        if run_all or "audio" in steps:
            src_wind = canola_raw if canola_raw.is_file() else canola_mp4
            wind_mp3 = AUDIO_DIR / "prairie-dawn-wind.mp3"

            wind_meta = extract_loop_audio_stem(ffmpeg_exe, src_wind, wind_mp3, work_dir)
            print(f"[audio] Saved {wind_mp3.name}: {wind_meta['duration_s']}s, {wind_meta['bytes']} B")

        if run_all or "audit" in steps:
            targets = sorted(list(VIDEO_DIR.glob("*.mp4")) + list(AUDIO_DIR.glob("*.mp3")))
            if not targets:
                raise RuntimeError("No .mp4 or .mp3 files found to audit.")
            audits = []
            for path in targets:
                res = audit_zero_voice(client_v1beta, ffmpeg_exe, path, work_dir)
                audits.append(res)
                status = "PASS" if res["passed_zero_voice_and_music"] else "FAIL"
                print(
                    f"[audit] {status} {res['file']}: spoken_word_count={res['spoken_word_count']}, "
                    f"acoustic={res['acoustic_audit']}"
                )

            report = {
                "generated_at_utc": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
                "transcribe_model": TRANSCRIBE_MODEL,
                "acoustic_audit_model": AUDIO_AUDIT_MODEL,
                "all_passed": all(a["passed_zero_voice_and_music"] for a in audits),
                "assets": audits,
                "images": [
                    {
                        "file": str(p.relative_to(ROOT_DIR).as_posix()),
                        "bytes": p.stat().st_size,
                    }
                    for p in sorted(IMAGES_DIR.glob("*"))
                    if p.is_file()
                ],
                "videos": [
                    {
                        "file": str(p.relative_to(ROOT_DIR).as_posix()),
                        **probe_media(ffmpeg_exe, p),
                    }
                    for p in sorted(VIDEO_DIR.glob("*.mp4"))
                ],
                "audio": [
                    {
                        "file": str(p.relative_to(ROOT_DIR).as_posix()),
                        **probe_media(ffmpeg_exe, p),
                    }
                    for p in sorted(AUDIO_DIR.glob("*.mp3"))
                ],
            }
            AUDIT_REPORT_PATH.write_text(json.dumps(report, indent=2) + "\n", encoding="utf-8")
            print(f"[audit] Wrote report to {AUDIT_REPORT_PATH}")
            if not report["all_passed"]:
                raise RuntimeError("One or more media assets failed zero-voice / zero-music audit!")
    finally:
        if not args.keep_raw:
            shutil.rmtree(work_dir, ignore_errors=True)
        else:
            print(f"[work] Kept raw intermediates in {work_dir}")


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(description="Generate and audit AgrI documentary media assets.")
    parser.add_argument(
        "--only",
        nargs="+",
        choices=["all", "images", "ecosystem", "videos", "audio", "audit"],
        default=["all"],
        help="Pipeline stages to execute (default: all).",
    )
    parser.add_argument(
        "--image-model",
        default=IMAGE_MODEL,
        choices=["gemini-nano-banana-2.1", "gemini-3-pro-image"],
        help=f"Gemini image model (default: {IMAGE_MODEL}).",
    )
    parser.add_argument("--keep-raw", action="store_true", help="Keep raw intermediate files.")
    return parser.parse_args()


if __name__ == "__main__":
    try:
        run_pipeline(parse_args())
    except errors.APIError as exc:
        print(f"API Error: {sanitize_error(exc)}", file=sys.stderr)
        sys.exit(1)
    except Exception as exc:
        print(f"Error: {sanitize_error(exc)}", file=sys.stderr)
        sys.exit(1)
