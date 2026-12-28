"""Pruebas de la tarea que guarda los mapas: sin red, sin modelos y sin Supabase."""
import contextlib
import io
import json
import os
import sys
import unittest
from datetime import datetime, timedelta, timezone
from unittest import mock

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import build  # noqa: E402
import publish as p  # noqa: E402

NOW = datetime(2027, 1, 10, 3, 17, tzinfo=timezone.utc)
NONE = {"providers": [], "media": [], "keys": []}


def row(key, media="movie_1", status="ready", days=1.0, attempts=1, size=40_000):
    name = build.object_name(key)
    ready = status == "ready"
    return {
        "source_key": key, "provider": key.split("/")[0], "media_id": media, "status": status, "attempts": attempts,
        "mask_path": f"{name}.m.png" if ready else None, "depth_path": f"{name}.d.jpg" if ready else None,
        "bytes": size if ready else 0, "computed_at": (NOW - timedelta(days=days)).isoformat(),
    }


class FakeStore:
    def __init__(self, rows=(), queue=(), extra=()):
        self.db = {r["source_key"]: r for r in rows}
        self.q = list(queue)
        self.disk = {f for r in rows for f in p.paths_of(r)} | set(extra)

    def rows(self):
        return list(self.db.values())

    def queue(self):
        return self.q

    def save(self, r):
        self.db[r["source_key"]] = r

    def delete_row(self, key):
        del self.db[key]

    def upload(self, path, data, mime):
        self.disk.add(path)

    def files(self):
        return sorted(self.disk)

    def delete_files(self, paths):
        self.disk -= set(paths)


class FakeSite:
    def __init__(self, keys):
        self.keys, self.asked, self.cleared = keys, [], []

    def sources(self, ids):
        self.asked += ids
        return [{"id": i, "status": "ok", "key": self.keys[i], "src": "x"} if i in self.keys else {"id": i, "status": "no-image"} for i in ids]

    def revalidate(self, keys):
        self.cleared += keys


def result(reason=None):
    return build.Result(reason, 1280, 720, 0.2, (0.5, 0.5), b"m" * 100, b"d" * 50)


def go(store, site, ex=NONE, limit=40, dry=False, compute=None):
    out = io.StringIO()
    with (contextlib.redirect_stdout(out), mock.patch.object(build, "fetch", return_value=b""),
          mock.patch.object(build, "load_rgb"), mock.patch.object(build, "compute", compute or (lambda *_: result()))):
        code = p.run(store, site, lambda: "modelos", ex, limit, NOW, dry)
    return code, out.getvalue()


class Decisions(unittest.TestCase):
    def test_etiqueta_igual_que_la_web(self):
        # El mismo valor lo comprueba tests/unit/sala/depth.test.ts.
        self.assertEqual(p.tag_of("tmdb/abc.jpg"), "media-depth:6134119c901c9f11")

    def test_caduca_antes_de_180_dias(self):
        self.assertLess(p.EXPIRE_DAYS, 180)
        rows = [row("tmdb/a.jpg", days=169), row("tmdb/b.jpg", days=170), row("tmdb/c.jpg", "movie_3", "rejected", days=171)]
        self.assertEqual([r["source_key"] for r in p.to_delete(rows, NONE, NOW)], ["tmdb/b.jpg", "tmdb/c.jpg"])

    def test_reintentos(self):
        self.assertTrue(p.can_retry(row("tmdb/a.jpg", status="failed", days=8, attempts=2), NOW))
        self.assertFalse(p.can_retry(row("tmdb/a.jpg", status="failed", days=8, attempts=3), NOW))
        self.assertFalse(p.can_retry(row("tmdb/a.jpg", status="failed", days=2), NOW))
        self.assertFalse(p.can_retry(row("tmdb/a.jpg", status="rejected", days=60), NOW))

    def test_cada_obra_se_repasa_una_vez_al_mes(self):
        times = sum(p.to_ask(["movie_1"], [row("tmdb/a.jpg")], NONE, NOW + timedelta(days=d)) == ["movie_1"] for d in range(p.RECHECK_DAYS))
        self.assertEqual(times, 1)

    def test_topes(self):
        self.assertFalse(p.over_cap([row("tmdb/a.jpg")]))
        self.assertTrue(p.over_cap([row("tmdb/a.jpg", size=p.MAX_TOTAL_BYTES)]))


class Run(unittest.TestCase):
    def test_guarda_y_vacia_la_cache(self):
        store, site = FakeStore(queue=["movie_1", "movie_2"]), FakeSite({"movie_1": "tmdb/a.jpg"})
        code, _ = go(store, site)
        self.assertEqual(code, 0)
        r = store.db["tmdb/a.jpg"]
        self.assertEqual((r["status"], r["bytes"], r["attempts"], r["provider"]), ("ready", 150, 1, "tmdb"))
        self.assertEqual(set(p.paths_of(r)), store.disk)
        self.assertEqual(site.cleared, ["tmdb/a.jpg"])
        self.assertEqual(len(store.db), 1)  # la que no tiene imagen no se apunta

    def test_rechazada_no_sube_nada(self):
        store = FakeStore(queue=["movie_1"])
        go(store, FakeSite({"movie_1": "tmdb/a.jpg"}), compute=lambda *_: result("sin figura"))
        self.assertEqual((store.db["tmdb/a.jpg"]["status"], store.disk), ("rejected", set()))

    def test_no_repite_lo_hecho_ni_la_misma_imagen(self):
        store = FakeStore([row("tmdb/a.jpg", "movie_1")], ["movie_1", "movie_2", "movie_3", "movie_4"])
        calls = []
        go(store, FakeSite({"movie_1": "tmdb/a.jpg", "movie_2": "tmdb/a.jpg", "movie_3": "tmdb/b.jpg", "movie_4": "tmdb/b.jpg"}),
           compute=lambda *_: calls.append(1) or result())
        self.assertEqual(len(calls), 1)

    def test_borra_caducadas_excluidas_y_huerfanas(self):
        old, raw, good = row("tmdb/a.jpg", "movie_1", days=175), row("rawg/games/b.jpg", "game_2"), row("tmdb/c.jpg", "movie_3")
        store = FakeStore([old, raw, good], extra=["tmdb/suelto.m.png"])
        site = FakeSite({})
        go(store, site, {**NONE, "providers": ["rawg"]})
        self.assertEqual(list(store.db), ["tmdb/c.jpg"])
        self.assertEqual(store.disk, set(p.paths_of(good)))
        self.assertEqual(set(site.cleared), {"tmdb/a.jpg", "rawg/games/b.jpg"})

    def test_lo_excluido_no_se_calcula(self):
        store = FakeStore(queue=["movie_1", "game_2", "movie_3"])
        go(store, FakeSite({"movie_1": "tmdb/a.jpg", "game_2": "rawg/b.jpg", "movie_3": "tmdb/c.jpg"}),
           {"providers": ["rawg"], "media": ["movie_1"], "keys": ["tmdb/c.jpg"]})
        self.assertEqual(store.db, {})

    def test_en_seco_no_cambia_nada(self):
        store, site = FakeStore([row("tmdb/a.jpg", days=175)], ["movie_9"], ["tmdb/suelto.d.jpg"]), FakeSite({"movie_9": "tmdb/z.jpg"})
        before = (dict(store.db), set(store.disk))
        go(store, site, dry=True)
        self.assertEqual((store.db, store.disk, site.cleared), (*before, []))

    def test_limite(self):
        store = FakeStore(queue=[f"movie_{i}" for i in range(50)])
        site = FakeSite({f"movie_{i}": f"tmdb/{i}.jpg" for i in range(50)})
        go(store, site, limit=5)
        self.assertEqual((len(store.db), len(site.asked)), (5, 20))

    def test_si_supabase_falla_se_corta_y_limpia_la_cache(self):
        store, site = FakeStore([row("tmdb/a.jpg", days=175)], ["movie_9"]), FakeSite({"movie_9": "tmdb/z.jpg"})
        store.upload = mock.Mock(side_effect=p.ApiError("subir mapa: HTTP 500"))
        with self.assertRaises(p.ApiError):
            go(store, site)
        self.assertEqual((site.cleared, "tmdb/z.jpg" in store.db), (["tmdb/a.jpg"], False))

    def test_si_fallan_todas_avisa(self):
        def boom(*_):
            raise ValueError("clave no válida: 'tmdb/secreta.jpg'")
        store = FakeStore(queue=["movie_1"])
        code, out = go(store, FakeSite({"movie_1": "tmdb/secreta.jpg"}), compute=boom)
        self.assertEqual((code, store.db["tmdb/secreta.jpg"]["status"], store.db["tmdb/secreta.jpg"]["reason"]), (1, "failed", "ValueError"))
        self.assertNotIn("secreta", out)

    def test_registros_solo_con_recuentos(self):
        store = FakeStore([row("tmdb/vieja.jpg", "movie_77", days=175)], ["movie_88", "movie_99"])
        _, out = go(store, FakeSite({"movie_88": "tmdb/nueva.jpg"}))
        for secret in ("movie_", "tmdb/", "vieja", "nueva"):
            self.assertNotIn(secret, out)


class Rows(unittest.TestCase):
    def test_pagina_hasta_el_total(self):
        pages = [([{"n": 1}, {"n": 2}], {"Content-Range": "0-1/3"}), ([{"n": 3}], {"Content-Range": "2-2/3"})]
        with mock.patch.object(p, "call", side_effect=pages):
            self.assertEqual(len(p.Store("https://x", "k").rows()), 3)

    def test_falla_si_faltan_filas(self):
        with mock.patch.object(p, "call", side_effect=[([{"n": 1}], {"Content-Range": "0-0/3"}), ([], {"Content-Range": "*/3"})]):
            with self.assertRaises(p.ApiError):
                p.Store("https://x", "k").rows()

    def test_excluidos_bien_escritos(self):
        with open(os.path.join(build.HERE, "excluded.json"), encoding="utf-8") as f:
            ex = json.load(f)
        self.assertLessEqual(set(ex["providers"]), set(p.PROVIDERS))
        for key in ex["keys"]:
            build.image_url(key)


if __name__ == "__main__":
    unittest.main()
