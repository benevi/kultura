"""Pruebas de los mapas de la sala, con figuras dibujadas: sin red y sin modelos."""
import io
import json
import os
import sys
import unittest

import cv2
import numpy as np
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import build as b  # noqa: E402

W, H = 1280, 720


def alpha_with(*circles, value=1.0):
    a = np.zeros((H, W), "float32")
    for x, y, r in circles:
        cv2.circle(a, (x, y), r, value, -1)
    return a


def reason(a):
    return b.reject_reason(a, b.firm_parts(a))


class FakeModels:
    def __init__(self, a):
        self.a = a

    def alpha(self, rgb):
        return self.a

    def near(self, rgb):
        return np.tile(np.linspace(0, 1, W, dtype="float32"), (H, 1))


class ImageUrl(unittest.TestCase):
    def test_solo_los_dos_cdn(self):
        self.assertEqual(b.image_url("tmdb/abc.jpg"), "https://image.tmdb.org/t/p/w1280/abc.jpg")
        self.assertEqual(b.image_url("rawg/games/b45/x.jpg"), "https://media.rawg.io/media/resize/1280/-/games/b45/x.jpg")

    def test_claves_raras(self):
        for key in ("", "tmdb/", "tmdb/a/b.jpg", "tmdb/../a.jpg", "rawg/../a.jpg", "rawg/a//b.jpg", "rawg/./b.jpg",
                    "anilist/a.jpg", "tmdb/a.gif", "tmdb/a.jpg?x=1", "https://otro.com/a.jpg", "tmdb/a.jpg\n", "TMDB/a.jpg"):
            with self.subTest(key=key), self.assertRaises(ValueError):
                b.image_url(key)

    def test_acepta_las_claves_de_la_ficha(self):
        """Las mismas claves que da `depthSourceKey` (casos compartidos con vitest)."""
        path = os.path.join(HERE, "..", "..", "tests", "unit", "sala", "depth-key-cases.json")
        with open(path, encoding="utf-8") as f:
            keys = {c["key"] for c in json.load(f)["casos"] if c["key"]}
        self.assertGreater(len(keys), 5)
        for key in keys:
            self.assertTrue(b.image_url(key).endswith(key.split("/", 1)[1]))

    def test_nombre_estable_y_por_proveedor(self):
        name = b.object_name("tmdb/abc.jpg")
        self.assertRegex(name, r"^tmdb/[0-9a-f]{16}$")
        self.assertEqual(name, b.object_name("tmdb/abc.jpg"))
        self.assertNotEqual(name, b.object_name("tmdb/abd.jpg"))


class Quality(unittest.TestCase):
    def test_figura_limpia(self):
        self.assertIsNone(reason(alpha_with((640, 360, 200))))

    def test_sin_figura(self):
        self.assertEqual(reason(alpha_with()), "sin figura")
        self.assertEqual(reason(alpha_with((640, 360, 60))), "sin figura")

    def test_demasiado_grande(self):
        self.assertEqual(reason(np.ones((H, W), "float32")), "figura demasiado grande")

    def test_dudosa(self):
        self.assertEqual(reason(alpha_with((640, 360, 250), value=0.6)), "figura dudosa")

    def test_a_trozos(self):
        many = [(120 + 170 * (i % 7), 180 + 350 * (i // 7), 60) for i in range(8)]
        self.assertEqual(reason(alpha_with(*many)), "figura a trozos")

    def test_quita_islas_y_cierra_huecos(self):
        a = alpha_with((640, 360, 200), (60, 60, 10))
        cv2.circle(a, (640, 360), 12, 0.0, -1)
        keep = b.firm_parts(a)
        self.assertEqual(keep[60, 60], 0)
        self.assertEqual(keep[360, 640], 1)


class Maps(unittest.TestCase):
    def test_mapas_alineados_y_dentro_del_tope(self):
        rgb = np.zeros((H, W, 3), "uint8")
        cv2.circle(rgb, (400, 360), 200, (220, 180, 90), -1)
        r = b.compute(rgb, FakeModels(alpha_with((400, 360, 200))))
        self.assertIsNone(r.reason)
        mask, depth = Image.open(io.BytesIO(r.mask)), Image.open(io.BytesIO(r.depth))
        self.assertEqual((mask.mode, mask.size, mask.format), ("L", (W, H), "PNG"))
        self.assertEqual((depth.mode, depth.size, depth.format), ("L", (512, 288), "JPEG"))
        self.assertEqual((r.width, r.height), (W, H))
        self.assertLess(max(len(r.mask), len(r.depth)), b.MAX_MAP_BYTES)
        m = np.asarray(mask)
        self.assertEqual((m[360, 400], m[360, 900]), (255, 0))
        self.assertAlmostEqual(r.focus[0], 400 / W, places=2)

    def test_entrada_de_profundidad(self):
        for size in ((1280, 720), (1280, 1920), (300, 300)):
            w, h = b.depth_size(*size)
            self.assertEqual((w % 14, h % 14, min(w, h)), (0, 0, 518))

    def test_muestra(self):
        with open(os.path.join(HERE, "muestra.json"), encoding="utf-8") as f:
            works = json.load(f)["obras"]
        self.assertEqual(len({w["id"] for w in works}), len(works))
        for w in works:
            b.image_url(w["key"])


if __name__ == "__main__":
    unittest.main()
