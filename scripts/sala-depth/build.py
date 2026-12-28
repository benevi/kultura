#!/usr/bin/env python3
"""
KULTURA — Mapas de la sala de la ficha (fase 8.5, 3D-2a: solo cálculo).

De la imagen apaisada de una obra saca dos mapas en gris, los que lee el motor
3D (`src/components/media/sala/three-d/engine.ts`):

  <hash>.m.png   Máscara de la figura: lo que pasa por delante del título.
  <hash>.d.jpg   Profundidad (cerca = blanco): el movimiento.

La imagen nunca se guarda en ningún servicio: se baja, se mide y se olvida.

ESTE SCRIPT NO ESCRIBE EN SUPABASE. Procesa una muestra fija (`muestra.json`)
y dice qué obras valen. Con `--out` deja los mapas y una hoja (`hoja.html`)
para revisarlos a ojo; esa hoja lleva imágenes de terceros: es para mirarla en
local, no para subirla. La cola, el bucket y la tabla `media_depth` son 3D-2b.

Registros: solo la muestra, que es pública. Cuando exista la cola (3D-2b), solo
recuentos: la lista de obras dejaría ver qué guarda la gente (repo público).

Modelos (pesos fijados por revisión y SHA-256; nunca se suben al repo):
  - BiRefNet lite, licencia MIT, exportado a ONNX por onnx-community.
  - Depth Anything V2 Small, Apache 2.0, exportado a ONNX por onnx-community.
  No se usa Depth Anything Base (CC BY-NC) ni RMBG de BRIA (no comercial).

Uso:
  python scripts/sala-depth/build.py [--sample muestra.json] [--limit N] [--out carpeta]
"""
from __future__ import annotations

import argparse
import hashlib
import html
import io
import json
import os
import re
import sys
import time
import urllib.request
from dataclasses import dataclass

import cv2
import numpy as np
from PIL import Image, ImageDraw, ImageFont

HERE = os.path.dirname(os.path.abspath(__file__))
UA = {"User-Agent": "KULTURA-sala-depth/1.0"}
CACHE = os.path.join(os.path.expanduser("~"), ".cache", "kultura-sala-depth")


@dataclass(frozen=True)
class Model:
    repo: str
    revision: str
    file: str
    sha256: str

    @property
    def url(self) -> str:
        return f"https://huggingface.co/{self.repo}/resolve/{self.revision}/{self.file}"


MASK_MODEL = Model(
    "onnx-community/BiRefNet_lite-ONNX",
    "de15b22ba131738a16dff04aab8bdf8dc32e3ac1",
    "onnx/model.onnx",
    "5600024376f572a557870a5eb0afb1e5961636bef4e1e22132025467d0f03333",
)
DEPTH_MODEL = Model(
    "onnx-community/depth-anything-v2-small",
    "4472b7362082ad9968fee890ca0f1e5aca36b93d",
    "onnx/model.onnx",
    "afb6a5c28f3b6bf1618c6e43f02073ef9dfdc70e937502d51603e57b0a1df10c",
)

IMAGE_W = 1280          # ancho de la imagen y de la máscara
DEPTH_W = 512           # ancho del mapa de profundidad: va suavizado, no necesita más
MASK_SIDE = 1024        # entrada de BiRefNet
DEPTH_SIDE = 518        # lado corto de Depth Anything (múltiplo de 14)
MAX_IMAGE_BYTES = 15 * 1024 * 1024
MAX_MAP_BYTES = 200 * 1024   # tope del bucket «sala-depth» (migración 20261231000012)

# Limpieza de la máscara (del prototipo de la fase 8.3).
MIN_AREA = 0.004        # componentes menores (de la imagen) se descartan
MIN_FIRM = 0.8          # alfa media mínima de un componente
MAX_FUZZY = 0.3         # parte «a medias» máxima respecto al área del componente
MAX_HOLE = 0.003        # huecos menores se cierran

# Control de calidad: lo que no pasa se queda en 2D.
FG_MIN, FG_MAX = 0.04, 0.60  # parte de la imagen que puede ser figura
MAX_PIECES = 6               # más trozos: no es una figura, son recortes sueltos
MIN_KEPT = 0.6               # parte de lo detectado que sobrevive a la limpieza


# ---------------------------------------------------------------- la imagen
_KEY = re.compile(r"(tmdb|rawg)/((?:[A-Za-z0-9._-]+/)*[A-Za-z0-9._-]+\.(?:jpe?g|png|webp))", re.I)


def image_url(key: str) -> str:
    """
    La imagen de una clave (`depthSourceKey`, `src/lib/sala/depth-key.ts`) a
    1280 px. La URL se compone aquí: solo se puede bajar de los dos CDN con
    mapas (TMDB y RAWG), diga lo que diga quien mande la clave.
    """
    m = _KEY.fullmatch(key)
    if not m or any(p in (".", "..") for p in m[2].split("/")):
        raise ValueError(f"clave no válida: {key[:80]!r}")
    provider, path = m[1], m[2]
    if provider == "tmdb":
        if "/" in path:
            raise ValueError(f"clave no válida: {key[:80]!r}")
        return f"https://image.tmdb.org/t/p/w{IMAGE_W}/{path}"
    if provider == "rawg":
        return f"https://media.rawg.io/media/resize/{IMAGE_W}/-/{path}"
    raise ValueError(f"clave no válida: {key[:80]!r}")


def object_name(key: str) -> str:
    """
    Nombre de los archivos de una clave: `{proveedor}/{16 hex}`. Entran también
    los modelos: si cambian, cambia la ruta y la caché de un año no estorba.
    """
    seed = "|".join((key, MASK_MODEL.sha256, DEPTH_MODEL.sha256))
    return f"{key.split('/', 1)[0]}/{hashlib.sha256(seed.encode()).hexdigest()[:16]}"


def fetch(url: str, max_bytes: int) -> bytes:
    for attempt in range(3):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=60) as r:
                data = r.read(max_bytes + 1)
            if len(data) > max_bytes:
                raise ValueError("demasiado grande")
            return data
        except OSError:
            if attempt == 2:
                raise
            time.sleep(2 * (attempt + 1))
    raise AssertionError


def load_rgb(data: bytes) -> np.ndarray:
    im = Image.open(io.BytesIO(data)).convert("RGB")
    if im.width > IMAGE_W:
        im = im.resize((IMAGE_W, round(im.height * IMAGE_W / im.width)), Image.LANCZOS)
    return np.asarray(im)


# ---------------------------------------------------------------- modelos
def model_path(model: Model) -> str:
    """El archivo del modelo, bajado una vez. Si la huella no es la fijada, no se usa."""
    path = os.path.join(CACHE, f"{model.sha256}.onnx")
    if not os.path.exists(path):
        data = fetch(model.url, 400 * 1024 * 1024)
        got = hashlib.sha256(data).hexdigest()
        if got != model.sha256:
            raise RuntimeError(f"{model.repo}: la huella no coincide ({got})")
        os.makedirs(CACHE, exist_ok=True)
        with open(path + ".tmp", "wb") as f:
            f.write(data)
        os.replace(path + ".tmp", path)
    else:
        with open(path, "rb") as f:
            if hashlib.file_digest(f, "sha256").hexdigest() != model.sha256:
                raise RuntimeError(f"{model.repo}: el archivo en caché está dañado, bórralo: {path}")
    return path


def tensor(rgb: np.ndarray, w: int, h: int, how: int) -> np.ndarray:
    x = np.asarray(Image.fromarray(rgb).resize((w, h), how), dtype="float32") / 255
    x = (x - np.array([0.485, 0.456, 0.406], "float32")) / np.array([0.229, 0.224, 0.225], "float32")
    return x.transpose(2, 0, 1)[None]


def depth_size(w: int, h: int) -> tuple[int, int]:
    """Entrada de Depth Anything: lado corto de 518 y los dos múltiplos de 14."""
    k = DEPTH_SIDE / min(w, h)
    return max(14, round(w * k / 14) * 14), max(14, round(h * k / 14) * 14)


class Models:
    def __init__(self) -> None:
        import onnxruntime as ort  # tardío: las pruebas no lo necesitan

        # Sin reservar memoria entre imágenes: el pico baja de 9 a 6 GB y tarda lo mismo.
        opts = ort.SessionOptions()
        opts.enable_cpu_mem_arena = False
        opts.enable_mem_pattern = False
        self.mask = ort.InferenceSession(model_path(MASK_MODEL), opts, providers=["CPUExecutionProvider"])
        self.depth = ort.InferenceSession(model_path(DEPTH_MODEL), opts, providers=["CPUExecutionProvider"])

    @staticmethod
    def _run(session, x: np.ndarray) -> np.ndarray:
        return session.run(None, {session.get_inputs()[0].name: x})[0].squeeze().astype("float32")

    def alpha(self, rgb: np.ndarray) -> np.ndarray:
        """Figura 0-1 del tamaño de la imagen (el modelo devuelve logits)."""
        logits = self._run(self.mask, tensor(rgb, MASK_SIDE, MASK_SIDE, Image.BILINEAR))
        a = 1 / (1 + np.exp(-np.clip(logits, -30, 30)))
        return np.clip(cv2.resize(a, (rgb.shape[1], rgb.shape[0]), interpolation=cv2.INTER_CUBIC), 0, 1)

    def near(self, rgb: np.ndarray) -> np.ndarray:
        """Profundidad 0-1 (cerca = 1) del tamaño de la imagen."""
        w, h = depth_size(rgb.shape[1], rgb.shape[0])
        d = self._run(self.depth, tensor(rgb, w, h, Image.BICUBIC))
        d = cv2.resize(d, (rgb.shape[1], rgb.shape[0]), interpolation=cv2.INTER_CUBIC)
        return (d - d.min()) / (d.max() - d.min() + 1e-8)


# ---------------------------------------------------------------- mapas
def _box(a: np.ndarray, r: int) -> np.ndarray:
    return cv2.blur(a, (2 * r + 1, 2 * r + 1), borderType=cv2.BORDER_REFLECT)


def guided(guide: np.ndarray, src: np.ndarray, r: int, eps: float) -> np.ndarray:
    """Filtro guiado (He et al.) con guía en color: `src` toma los bordes de `guide`."""
    out = np.zeros_like(src)
    for c in range(3):
        g = guide[..., c]
        mg, ms = _box(g, r), _box(src, r)
        a = (_box(g * src, r) - mg * ms) / (_box(g * g, r) - mg * mg + eps)
        out += _box(a, r) * g + _box(ms - a * mg, r)
    return np.clip(out / 3, 0, 1)


def firm_parts(alpha: np.ndarray) -> np.ndarray:
    """Los componentes grandes y firmes de la figura, sin huecos pequeños (0/1)."""
    h, w = alpha.shape
    solid = (alpha > 0.5).astype("uint8")
    n, labels, stats, _ = cv2.connectedComponentsWithStats(solid, connectivity=8)
    keep = np.zeros_like(solid)
    pad = max(5, w // 60)
    for i in range(1, n):
        x, y, bw, bh, area = stats[i]
        if area < MIN_AREA * h * w:
            continue
        comp = labels == i
        if float(alpha[comp].mean()) < MIN_FIRM:
            continue
        # Dudoso: mucha zona a medias (ni figura ni fondo) dentro y alrededor.
        # Una figura limpia solo tiene una franja fina en su contorno.
        y0, y1, x0, x1 = max(0, y - pad), min(h, y + bh + pad), max(0, x - pad), min(w, x + bw + pad)
        around = cv2.dilate(comp[y0:y1, x0:x1].astype("uint8"), np.ones((pad, pad), np.uint8)) > 0
        local = alpha[y0:y1, x0:x1]
        if float(((local > 0.08) & (local < 0.92) & around).sum()) / area > MAX_FUZZY:
            continue
        keep[comp] = 1
    n, labels, stats, _ = cv2.connectedComponentsWithStats(1 - keep, connectivity=4)
    for i in range(1, n):
        x, y, bw, bh, area = stats[i]
        if x > 0 and y > 0 and x + bw < w and y + bh < h and area < MAX_HOLE * h * w:
            keep[labels == i] = 1
    return keep


def matte(keep: np.ndarray, rgb: np.ndarray) -> np.ndarray:
    """De 0/1 a alfa suave: contorno liso, pegado a los bordes de la imagen y sin halo."""
    w = keep.shape[1]
    soft = cv2.GaussianBlur(keep.astype("float32"), (0, 0), max(1.0, w / 1100))
    soft = guided(rgb.astype("float32") / 255, soft, max(1, w // 900) * 2, 2e-4)
    return np.clip((soft - 0.3) / 0.4, 0, 1)


def soften(depth: np.ndarray) -> np.ndarray:
    """Dilata y suaviza la profundidad: el movimiento no rasga las siluetas (como en la portada)."""
    k = max(3, int(depth.shape[1] / 110) | 1)
    d = cv2.GaussianBlur(cv2.dilate(depth.astype("float32"), np.ones((k, k), np.uint8)), (0, 0), k * 0.6)
    return (d - d.min()) / (d.max() - d.min() + 1e-8)


def reject_reason(alpha: np.ndarray, keep: np.ndarray) -> str | None:
    """Por qué la obra se queda en 2D, o `None` si los mapas valen."""
    found, ratio = float((alpha > 0.5).mean()), float(keep.mean())
    if found < FG_MIN:
        return "sin figura"
    if ratio < MIN_KEPT * found:
        return "figura dudosa"
    if ratio < FG_MIN:
        return "sin figura"
    if ratio > FG_MAX:
        return "figura demasiado grande"
    pieces = cv2.connectedComponents(keep, connectivity=8)[0] - 1
    if pieces > MAX_PIECES:
        return "figura a trozos"
    return None


def focus_of(keep: np.ndarray) -> tuple[float, float]:
    ys, xs = np.nonzero(keep)
    if len(xs) == 0:
        return 0.5, 0.5
    return round(float(xs.mean()) / keep.shape[1], 3), round(float(ys.mean()) / keep.shape[0], 3)


def encode(gray: np.ndarray, fmt: str) -> bytes:
    buf = io.BytesIO()
    im = Image.fromarray((np.clip(gray, 0, 1) * 255).round().astype("uint8"))
    if fmt == "PNG":
        im.save(buf, "PNG", optimize=True)
    else:
        im.save(buf, "JPEG", quality=85, optimize=True, progressive=True)
    return buf.getvalue()


@dataclass
class Result:
    reason: str | None      # None = valen
    width: int
    height: int
    fg_ratio: float
    focus: tuple[float, float]
    mask: bytes
    depth: bytes


def compute(rgb: np.ndarray, models) -> Result:
    alpha = models.alpha(rgb)
    keep = firm_parts(alpha)
    h, w = keep.shape
    mask = encode(matte(keep, rgb), "PNG")
    small = cv2.resize(soften(models.near(rgb)), (DEPTH_W, round(h * DEPTH_W / w)), interpolation=cv2.INTER_AREA)
    depth = encode(small, "JPEG")
    reason = reject_reason(alpha, keep)
    if reason is None and max(len(mask), len(depth)) > MAX_MAP_BYTES:
        reason = "mapas demasiado grandes"
    return Result(reason, w, h, round(float(keep.mean()), 3), focus_of(keep), mask, depth)


# ---------------------------------------------------------------- hoja para revisar
def preview(rgb: np.ndarray, r: Result) -> Image.Image:
    """La imagen con un rótulo de prueba que pasa por detrás de la figura."""
    base = Image.fromarray(rgb)
    text = Image.new("RGBA", base.size, (0, 0, 0, 0))
    font = ImageFont.load_default(size=base.width // 7)
    ImageDraw.Draw(text).text((base.width / 2, base.height * 0.52), "KULTURA", font=font, fill=(243, 241, 234, 255), anchor="mm")
    figure = Image.open(io.BytesIO(r.mask)).convert("L")
    text.putalpha(Image.fromarray((np.asarray(text)[..., 3] * (1 - np.asarray(figure) / 255)).astype("uint8")))
    base.paste(text, (0, 0), text)
    return base


def write_sheet(out: str, rows: list[dict]) -> None:
    cells = "\n".join(
        f'<section class="{"ok" if r["reason"] is None else "no"}"><h2>{html.escape(r["id"])} · '
        f'{html.escape(r["reason"] or "vale")} · figura {r["fg"] * 100:.0f} %</h2><div>'
        + "".join(f'<img loading="lazy" src="{r["name"]}.{k}" alt="">' for k in ("v.jpg", "m.png", "d.jpg"))
        + "</div></section>"
        for r in rows
    )
    with open(os.path.join(out, "hoja.html"), "w", encoding="utf-8", newline="\n") as f:
        f.write(
            '<!doctype html><meta charset="utf-8"><title>Mapas de la sala</title><style>'
            "body{background:#171614;color:#f3f1ea;font:16px system-ui;margin:24px}"
            "div{display:grid;grid-template-columns:2fr 1fr 1fr;gap:8px;align-items:start}img{width:100%}"
            "h2{font-size:16px;margin:24px 0 8px}.no h2{color:#ff9b8a}</style>" + cells
        )


# ---------------------------------------------------------------- tarea
def main() -> int:
    ap = argparse.ArgumentParser(description="Calcula los mapas de una muestra. No escribe en Supabase.")
    ap.add_argument("--sample", default=os.path.join(HERE, "muestra.json"))
    ap.add_argument("--limit", type=int, default=0, help="solo N obras, repartidas por la muestra")
    ap.add_argument("--out", help="carpeta local para los mapas y la hoja de revisión")
    args = ap.parse_args()

    with open(args.sample, encoding="utf-8") as f:
        works = json.load(f)["obras"]
    if 0 < args.limit < len(works):
        works = [works[i * len(works) // args.limit] for i in range(args.limit)]

    models = Models()
    rows, failed = [], 0
    for w in works:
        t = time.time()
        try:
            rgb = load_rgb(fetch(image_url(w["key"]), MAX_IMAGE_BYTES))
            r = compute(rgb, models)
        except Exception as e:  # una obra que falla no tira las demás
            failed += 1
            print(f"✗ {w['id']:16} {type(e).__name__}: {str(e)[:120]}")
            continue
        print(
            f"{'·' if r.reason is None else '–'} {w['id']:16} {r.reason or 'vale':24} figura {r.fg_ratio * 100:3.0f} %  "
            f"{r.width}x{r.height}  {len(r.mask) // 1024}+{len(r.depth) // 1024} KB  {time.time() - t:.0f} s",
            flush=True,
        )
        name = object_name(w["key"])
        rows.append({"id": w["id"], "reason": r.reason, "fg": r.fg_ratio, "name": name})
        if args.out:
            path = os.path.join(args.out, name)
            os.makedirs(os.path.dirname(path), exist_ok=True)
            for ext, data in (("m.png", r.mask), ("d.jpg", r.depth)):
                with open(f"{path}.{ext}", "wb") as f:
                    f.write(data)
            preview(rgb, r).save(f"{path}.v.jpg", "JPEG", quality=82)
    if args.out:
        write_sheet(args.out, rows)
    good = sum(r["reason"] is None for r in rows)
    print(f"{len(works)} obras: {good} valen, {len(rows) - good} se quedan en 2D, {failed} fallan.")
    return 1 if failed or not rows else 0


if __name__ == "__main__":
    sys.exit(main())
