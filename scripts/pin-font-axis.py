#!/usr/bin/env python3
"""Fija un eje de una fuente variable y guarda el resultado en woff2.

Lo usa scripts/gen-sala-fonts.mjs para Instrument Sans: «Sala» solo la usa a
anchura 100 %, y fijar `wdth` en su valor por defecto deja los mismos dibujos
y los mismos avances con la mitad de bytes. Los demás ejes se quedan como están.

Uso: python scripts/pin-font-axis.py <entrada.woff2> <salida.woff2> wdth=100
Necesita fonttools y brotli (pip install fonttools brotli).
"""
import sys

from fontTools.ttLib import TTFont
from fontTools.varLib import instancer


def main() -> None:
    if len(sys.argv) != 4 or "=" not in sys.argv[3]:
        sys.exit(__doc__)
    src, dst, pin = sys.argv[1:]
    axis, value = pin.split("=", 1)
    font = TTFont(src)
    axes = {a.axisTag: a for a in font["fvar"].axes}
    if axis not in axes:
        sys.exit(f"{src}: no tiene el eje {axis}")
    if float(value) != axes[axis].defaultValue:
        # Fuera del valor por defecto cambian los dibujos: que lo decida alguien.
        sys.exit(f"{src}: {axis}={value} no es el valor por defecto ({axes[axis].defaultValue})")
    pinned = instancer.instantiateVariableFont(font, {axis: float(value)})
    pinned.flavor = "woff2"
    pinned.save(dst)


if __name__ == "__main__":
    main()
