"""
Walking mode: fast obstacle guidance for a blind pedestrian.

Each frame is analysed by two engines in parallel:
  * YOLOv8n (local, ~25 ms) — people, vehicles, bikes, animals, furniture: where
    they are (left / ahead / right) and how close (box size + how low it reaches).
  * Gemini (cloud, ~1 s, hard timeout) — things YOLO can't see: steps, curbs,
    holes, wet floor, walls, doors, poles, traffic.
The most severe verdict wins. Output is a single short spoken instruction.
"""
from __future__ import annotations

import json
import re
import time
from concurrent.futures import ThreadPoolExecutor, TimeoutError as FutureTimeout
from typing import Any, Callable, Dict, List, Optional

import numpy as np
from PIL import Image

LEVELS = {"clear": 0, "caution": 1, "stop": 2}

# COCO classes that matter to someone walking.
VEHICLES = {"car", "bus", "truck", "motorcycle", "bicycle", "train"}
OBSTACLES = VEHICLES | {
    "person", "dog", "horse", "cow", "chair", "bench", "couch", "dining table", "bed",
    "potted plant", "fire hydrant", "stop sign", "parking meter", "suitcase", "toilet",
    "refrigerator", "tv", "umbrella", "skateboard", "cat",
}
SPOKEN = {"dining table": "table", "potted plant": "plant", "fire hydrant": "hydrant",
          "parking meter": "post", "motorcycle": "motorbike", "tv": "screen"}

_executor = ThreadPoolExecutor(max_workers=4)


def _name(label: str) -> str:
    return SPOKEN.get(label, label)


def yolo_verdict(np_img: np.ndarray, model) -> Dict[str, Any]:
    if model is None:
        return {"level": "clear", "say": "", "objects": []}
    h, w = np_img.shape[:2]
    results = model(np_img, imgsz=416, conf=0.35, verbose=False)
    objects: List[Dict[str, Any]] = []
    for r in results:
        for box in r.boxes:
            label = model.names[int(box.cls[0])]
            if label not in OBSTACLES:
                continue
            x1, y1, x2, y2 = [float(v) for v in box.xyxy[0].tolist()]
            cx = (x1 + x2) / 2 / w
            height = (y2 - y1) / h
            bottom = y2 / h
            # Walking corridor: the middle 40% of the frame.
            overlap = max(0.0, min(x2 / w, 0.7) - max(x1 / w, 0.3)) / 0.4
            side = "left" if cx < 0.36 else ("right" if cx > 0.64 else "ahead")
            # Proximity 0..1 from apparent size and how low it reaches in the frame.
            proximity = max(height, (bottom - 0.45) / 0.55 if bottom > 0.45 else 0.0)
            objects.append({
                "label": label, "side": side, "in_path": overlap > 0.25,
                "proximity": round(min(1.0, proximity), 2), "conf": round(float(box.conf[0]), 2),
                "cx": cx,
            })

    # Free space on each side (used to suggest a direction).
    def load(lo, hi):
        return sum(o["proximity"] for o in objects if lo <= o["cx"] < hi)

    left_load, right_load = load(0, 0.4), load(0.6, 1.01)
    escape = "step left" if left_load < right_load else "step right"

    in_path = sorted([o for o in objects if o["in_path"]], key=lambda o: -o["proximity"])
    if in_path:
        o = in_path[0]
        n = _name(o["label"])
        is_vehicle = o["label"] in VEHICLES
        if o["proximity"] >= 0.6 or (is_vehicle and o["proximity"] >= 0.35):
            return {"level": "stop", "say": f"Stop. {n.capitalize()} right ahead.", "objects": objects}
        if o["proximity"] >= 0.25:
            return {"level": "caution", "say": f"{n.capitalize()} ahead, {escape}.", "objects": objects}
    near_side = sorted([o for o in objects if not o["in_path"] and o["proximity"] >= 0.5], key=lambda o: -o["proximity"])
    if near_side:
        o = near_side[0]
        return {"level": "caution", "say": f"{_name(o['label']).capitalize()} close on your {o['side']}.", "objects": objects}
    return {"level": "clear", "say": "", "objects": objects}


GEMINI_PROMPT = (
    "You are the eyes of a blind person who is WALKING forward with the phone held at chest height. "
    "Look at the path directly ahead (about the next 3 metres).\n"
    "Reply with JSON only: {\"level\": \"clear\"|\"caution\"|\"stop\", \"say\": string}.\n"
    "- \"stop\": immediate danger in the path within ~2 m: steps or stairs going down, curb or drop-off, hole, "
    "moving vehicle, wall/door/glass/pole directly ahead, person about to collide, water or wet floor.\n"
    "- \"caution\": obstacle ahead but not immediate, narrow path, uneven ground, steps going up, crossing or road edge.\n"
    "- \"clear\": nothing in the way.\n"
    "\"say\" is a spoken instruction of 3 to 8 words, action first. Examples: "
    "\"Stop. Steps going down ahead.\", \"Pole ahead, step left.\", \"Curb ahead, step up.\", "
    "\"Door ahead, slow down.\", \"Path clear.\" No other text."
)


def _parse_gemini(text: str) -> Optional[Dict[str, str]]:
    match = re.search(r"\{.*\}", text, re.S)
    if not match:
        return None
    try:
        data = json.loads(match.group(0))
    except Exception:
        return None
    level = str(data.get("level", "")).lower().strip()
    say = str(data.get("say", "")).strip()
    if level not in LEVELS:
        return None
    words = say.split()
    if len(words) > 12:
        say = " ".join(words[:12]).rstrip(",") + "."
    return {"level": level, "say": say}


def walk_guidance(
    pil_img: Image.Image,
    np_img: np.ndarray,
    yolo_model,
    gemini_generate: Callable[..., Optional[tuple]],
    encode_jpeg: Callable[[Image.Image, int, int], str],
    gemini_budget_s: float = 2.6,
) -> Dict[str, Any]:
    t0 = time.time()
    parts = [
        {"text": GEMINI_PROMPT},
        {"inline_data": {"mime_type": "image/jpeg", "data": encode_jpeg(pil_img, 512, 70)}},
    ]
    gemini_future = _executor.submit(gemini_generate, parts, 60, gemini_budget_s, 0.1)

    try:
        yolo = yolo_verdict(np_img, yolo_model)
    except Exception as e:
        print(f"[Walk] YOLO error: {e}")
        yolo = {"level": "clear", "say": "", "objects": []}
    t_yolo = time.time()

    # Immediate danger seen locally: answer now instead of waiting for the cloud.
    if yolo["level"] == "stop":
        return {
            "success": True,
            "level": "stop",
            "say": yolo["say"],
            "source": "detector",
            "ai_available": None,
            "objects": [{k: o[k] for k in ("label", "side", "in_path", "proximity", "conf")} for o in yolo["objects"]][:8],
            "timings_ms": {"detector": int((t_yolo - t0) * 1000), "total": int((time.time() - t0) * 1000)},
        }

    gemini = None
    try:
        result = gemini_future.result(timeout=max(0.2, gemini_budget_s - (t_yolo - t0)))
        if result:
            gemini = _parse_gemini(result[0])
    except FutureTimeout:
        pass
    except Exception as e:
        print(f"[Walk] Gemini error: {e}")
    t_end = time.time()

    # Most severe verdict wins; prefer Gemini's wording on ties (it sees steps/curbs).
    candidates = [c for c in (gemini, yolo) if c]
    best = max(candidates, key=lambda c: (LEVELS[c["level"]], 1 if c is gemini else 0))
    say = best["say"] or ("Path clear." if best["level"] == "clear" else "Careful ahead.")
    return {
        "success": True,
        "level": best["level"],
        "say": say,
        "source": "ai" if best is gemini else "detector",
        "ai_available": gemini is not None,
        "objects": [
            {k: o[k] for k in ("label", "side", "in_path", "proximity", "conf")} for o in yolo.get("objects", [])
        ][:8],
        "timings_ms": {"detector": int((t_yolo - t0) * 1000), "total": int((t_end - t0) * 1000)},
    }
