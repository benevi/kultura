#!/usr/bin/env python3
"""
KULTURA — Guarda los mapas de la sala de la ficha (fase 8.5, 3D-2b).

Cada pasada:
  1. Borra lo que caduca (TMDB §1.C: caché de 6 meses como mucho), lo excluido
     (`excluded.json`) y los archivos sin fila.
  2. Lee la cola: obras con sala que están en alguna biblioteca.
  3. Pregunta a la web qué imagen pinta la ficha de cada una
     (`GET /api/sala/depth-sources`).
  4. Calcula los mapas (`build.py`), los sube al bucket «sala-depth» y apunta el
     resultado en `media_depth`: `ready`, `rejected` (se queda en 2D) o `failed`.
  5. Vacía la caché de las fichas tocadas (`POST /api/revalidate`).

REGISTROS: el repo es público. Solo recuentos: ni obras, ni claves, ni el texto
de los errores. La lista de la cola dejaría ver qué guarda la gente.

Entorno: SITE_URL, SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, REVALIDATE_SECRET.
Uso: python scripts/sala-depth/publish.py [--limit 40] [--dry-run]
"""
from __future__ import annotations

import argparse
import hashlib
import json
import os
import sys
import urllib.error
import urllib.parse
import urllib.request
from collections import Counter
from datetime import datetime, timedelta, timezone

import build

BUCKET = "sala-depth"
PROVIDERS = ("tmdb", "rawg")
MODEL = f"birefnet-lite@{build.MASK_MODEL.sha256[:12]}+da2-small@{build.DEPTH_MODEL.sha256[:12]}"

EXPIRE_DAYS = 170            # antes de los 180: margen por si la tarea falla unos días
RETRY_DAYS, MAX_ATTEMPTS = 7, 3
RECHECK_DAYS = 30            # cada cuánto se mira si una obra con mapas cambió de imagen
QUEUE = 500                  # tope de `media_depth_queue`
MAX_READY = 5000
MAX_TOTAL_BYTES = 300 * 1024 * 1024
IDS_PER_CALL = 20            # tope de /api/sala/depth-sources
TAGS_PER_CALL = 200          # tope de /api/revalidate
PAGE = 1000


class ApiError(Exception):
    """Fallo de Supabase o de la web. El mensaje lleva la operación y el código, nunca datos."""


def call(what: str, method: str, url: str, headers: dict, body=None, timeout: int = 60):
    """Petición HTTP. Devuelve (JSON o `None`, cabeceras)."""
    data = body if isinstance(body, bytes) else None if body is None else json.dumps(body).encode()
    h = {**build.UA, **({"Content-Type": "application/json"} if body is not None else {}), **headers}
    try:
        with urllib.request.urlopen(urllib.request.Request(url, data=data, headers=h, method=method), timeout=timeout) as r:
            raw = r.read()
            return (json.loads(raw) if raw else None), r.headers
    except urllib.error.HTTPError as e:
        raise ApiError(f"{what}: HTTP {e.code}") from None
    except (OSError, ValueError) as e:
        raise ApiError(f"{what}: {type(e).__name__}") from None


class Store:
    """`media_depth` y el bucket, con la clave de servicio."""

    def __init__(self, base: str, key: str):
        self.base = base.rstrip("/")
        self.h = {"apikey": key, "Authorization": f"Bearer {key}"}

    def rows(self) -> list[dict]:
        """TODAS las filas. Si la lectura no cuadra con el total, falla: con filas
        de menos, `sweep` borraría mapas buenos."""
        out: list[dict] = []
        while True:
            page, headers = call(
                "leer media_depth", "GET",
                f"{self.base}/rest/v1/media_depth?select=source_key,provider,media_id,status,mask_path,depth_path,bytes,attempts,computed_at"
                f"&order=source_key&limit={PAGE}&offset={len(out)}",
                {**self.h, "Prefer": "count=exact"},
            )
            out += page
            total = int(headers["Content-Range"].split("/")[1])
            if len(out) >= total or not page:
                break
        if len(out) != total:
            raise ApiError("leer media_depth: faltan filas")
        return out

    def queue(self) -> list[str]:
        rows, _ = call("leer la cola", "POST", f"{self.base}/rest/v1/rpc/media_depth_queue", self.h, {"p_limit": QUEUE})
        return [r["media_id"] for r in rows]

    def save(self, row: dict) -> None:
        call("guardar fila", "POST", f"{self.base}/rest/v1/media_depth?on_conflict=source_key",
             {**self.h, "Prefer": "resolution=merge-duplicates,return=minimal"}, row)

    def delete_row(self, key: str) -> None:
        call("borrar fila", "DELETE", f"{self.base}/rest/v1/media_depth?source_key=eq.{urllib.parse.quote(key, safe='')}", self.h)

    def upload(self, path: str, data: bytes, mime: str) -> None:
        # Un día de caché: si un proveedor pide la retirada, no queda una copia un año.
        call("subir mapa", "POST", f"{self.base}/storage/v1/object/{BUCKET}/{path}",
             {**self.h, "Content-Type": mime, "x-upsert": "true", "Cache-Control": "max-age=86400"}, data)

    def files(self) -> list[str]:
        out: list[str] = []
        for provider in PROVIDERS:
            offset = 0
            while True:
                page, _ = call("listar bucket", "POST", f"{self.base}/storage/v1/object/list/{BUCKET}", self.h,
                               {"prefix": provider, "limit": PAGE, "offset": offset, "sortBy": {"column": "name", "order": "asc"}})
                out += [f"{provider}/{o['name']}" for o in page]
                offset += len(page)
                if len(page) < PAGE:
                    break
        return out

    def delete_files(self, paths: list[str]) -> None:
        for i in range(0, len(paths), PAGE):
            call("borrar mapas", "DELETE", f"{self.base}/storage/v1/object/{BUCKET}", self.h, {"prefixes": paths[i:i + PAGE]})


class Site:
    def __init__(self, base: str, secret: str):
        self.base = base.rstrip("/")
        self.h = {"Authorization": f"Bearer {secret}"}

    def sources(self, ids: list[str]) -> list[dict]:
        q = urllib.parse.quote(",".join(ids), safe=",")
        body, _ = call("preguntar imágenes", "GET", f"{self.base}/api/sala/depth-sources?ids={q}", self.h, timeout=90)
        return body["sources"]

    def revalidate(self, keys: list[str]) -> None:
        tags = sorted({tag_of(k) for k in keys})
        for i in range(0, len(tags), TAGS_PER_CALL):
            call("vaciar caché", "POST", f"{self.base}/api/revalidate", self.h, {"tags": tags[i:i + TAGS_PER_CALL]})


# ---------------------------------------------------------------- decisiones (sin red)
def tag_of(key: str) -> str:
    """La misma etiqueta que `mediaDepthTag` (`src/lib/sala/depth.ts`)."""
    return "media-depth:" + hashlib.sha1(key.encode()).hexdigest()[:16]


def age_days(row: dict, now: datetime) -> float:
    return (now - datetime.fromisoformat(row["computed_at"])) / timedelta(days=1)


def excluded(ex: dict, media_id: str, key: str) -> bool:
    return key.split("/", 1)[0] in ex["providers"] or media_id in ex["media"] or key in ex["keys"]


def to_delete(rows: list[dict], ex: dict, now: datetime) -> list[dict]:
    return [r for r in rows if age_days(r, now) >= EXPIRE_DAYS or excluded(ex, r["media_id"], r["source_key"])]


def paths_of(row: dict) -> list[str]:
    return [p for p in (row["mask_path"], row["depth_path"]) if p]


def orphans(files: list[str], rows: list[dict]) -> list[str]:
    """Archivos sin fila: una pasada que se cortó entre subir y apuntar."""
    known = {p for r in rows for p in paths_of(r)}
    return [f for f in files if f not in known]


def can_retry(row: dict, now: datetime) -> bool:
    return row["status"] == "failed" and row["attempts"] < MAX_ATTEMPTS and age_days(row, now) >= RETRY_DAYS


def to_ask(queue: list[str], rows: list[dict], ex: dict, now: datetime) -> list[str]:
    """
    Obras por las que preguntar a la web: las que no tienen fila, las que toca
    reintentar y, una vez al mes cada una, las demás (por si cambió su imagen).
    Así no se resuelve la cola entera en Vercel cada día.
    """
    by_media: dict[str, list[dict]] = {}
    for r in rows:
        by_media.setdefault(r["media_id"], []).append(r)
    today = now.date().toordinal() % RECHECK_DAYS

    def due(media_id: str) -> bool:
        mine = by_media.get(media_id)
        if not mine or any(can_retry(r, now) for r in mine):
            return True
        return int(hashlib.sha1(media_id.encode()).hexdigest(), 16) % RECHECK_DAYS == today

    return [m for m in queue if m not in ex["media"] and due(m)]


def over_cap(rows: list[dict]) -> bool:
    ready = [r for r in rows if r["status"] == "ready"]
    return len(ready) >= MAX_READY or sum(r["bytes"] for r in ready) >= MAX_TOTAL_BYTES


# ---------------------------------------------------------------- pasada
def clean(store, rows: list[dict], ex: dict, now: datetime, dry: bool) -> tuple[list[dict], list[str]]:
    """Borra lo caducado, lo excluido y los huérfanos. Primero los archivos: si se
    corta, la fila sigue ahí y la siguiente pasada termina el trabajo."""
    gone = to_delete(rows, ex, now)
    keep = [r for r in rows if r not in gone]
    files = [p for r in gone for p in paths_of(r)]
    lost = [f for f in orphans(store.files(), rows)]
    if not dry:
        store.delete_files(files + lost)
        for r in gone:
            store.delete_row(r["source_key"])
    print(f"Limpieza: {len(gone)} filas caducadas o excluidas y {len(lost)} archivos sin fila.")
    return keep, [r["source_key"] for r in gone]


def process(store, models, media_id: str, key: str, attempts: int, now: datetime) -> dict:
    """Calcula y guarda una obra. Un fallo de la imagen se apunta; uno de Supabase corta la pasada."""
    row = {
        "source_key": key, "provider": key.split("/", 1)[0], "media_id": media_id, "model": MODEL,
        "attempts": attempts + 1, "computed_at": now.isoformat(), "bytes": 0, "reason": None,
        "mask_path": None, "depth_path": None, "width": None, "height": None,
        "fg_ratio": None, "focus_x": None, "focus_y": None,
    }
    try:
        r = build.compute(build.load_rgb(build.fetch(build.image_url(key), build.MAX_IMAGE_BYTES)), models)
    except Exception as e:  # imagen caída o rara: no tira las demás
        row |= {"status": "failed", "reason": type(e).__name__}
    else:
        row |= {"width": r.width, "height": r.height, "fg_ratio": r.fg_ratio, "focus_x": r.focus[0], "focus_y": r.focus[1]}
        if r.reason:
            row |= {"status": "rejected", "reason": r.reason}
        else:
            name = build.object_name(key)
            store.upload(f"{name}.m.png", r.mask, "image/png")
            store.upload(f"{name}.d.jpg", r.depth, "image/jpeg")
            row |= {"status": "ready", "mask_path": f"{name}.m.png", "depth_path": f"{name}.d.jpg", "bytes": len(r.mask) + len(r.depth)}
    store.save(row)
    return row


def run(store, site, make_models, ex: dict, limit: int, now: datetime, dry: bool = False) -> int:
    rows, touched = clean(store, store.rows(), ex, now, dry)
    failed_now = 0
    try:
        by_key = {r["source_key"]: r for r in rows}
        ask = to_ask(store.queue(), rows, ex, now)
        seen, states, work = set(), Counter(), []
        for i in range(0, len(ask), IDS_PER_CALL):
            if len(work) >= limit:
                break
            for s in site.sources(ask[i:i + IDS_PER_CALL]):
                states[s["status"]] += 1
                key = s.get("key")
                if s["status"] != "ok" or key in seen or excluded(ex, s["id"], key):
                    continue
                seen.add(key)
                old = by_key.get(key)
                if old is None or can_retry(old, now):
                    work.append((s["id"], key, old["attempts"] if old else 0))
        work = work[:limit]
        print(f"Cola: {len(ask)} obras por mirar, {sum(states.values())} consultadas "
              f"({', '.join(f'{n} {s}' for s, n in sorted(states.items())) or 'ninguna'}); {len(work)} por calcular.")
        if dry or not work:
            return 0

        models, done = None, Counter()
        for media_id, key, attempts in work:
            if over_cap(rows):
                print("::warning::Tope de mapas alcanzado: no se calculan más.")
                break
            models = models or make_models()
            row = process(store, models, media_id, key, attempts, now)
            rows.append(row)
            touched.append(key)
            done[row["status"]] += 1
        failed_now = done["failed"]
        print(f"Hechas: {done['ready']} con mapas, {done['rejected']} en 2D, {failed_now} con fallo. "
              f"Ocupado: {sum(r['bytes'] for r in rows) / 1048576:.1f} MB.")
        # Una imagen suelta puede fallar; si fallan todas, algo está roto.
        return 1 if failed_now and failed_now == sum(done.values()) else 0
    finally:
        # También si la pasada se corta: lo ya borrado no debe seguir en la caché.
        if touched and not dry:
            site.revalidate(touched)


def main() -> int:
    ap = argparse.ArgumentParser(description="Calcula y guarda los mapas de la sala.")
    ap.add_argument("--limit", type=int, default=40)
    ap.add_argument("--dry-run", action="store_true", help="solo dice cuánto haría")
    args = ap.parse_args()
    names = ("SITE_URL", "SUPABASE_URL", "SUPABASE_SERVICE_ROLE_KEY", "REVALIDATE_SECRET")
    missing = [n for n in names if not os.environ.get(n)]
    if missing:
        print(f"::error::Faltan variables: {' '.join(missing)}")
        return 1
    site_url, base, key, secret = (os.environ[n] for n in names)
    with open(os.path.join(build.HERE, "excluded.json"), encoding="utf-8") as f:
        ex = json.load(f)
    try:
        return run(Store(base, key), Site(site_url, secret), build.Models, ex, args.limit, datetime.now(timezone.utc), args.dry_run)
    except ApiError as e:
        print(f"::error::{e}")
        return 1


if __name__ == "__main__":
    sys.exit(main())
