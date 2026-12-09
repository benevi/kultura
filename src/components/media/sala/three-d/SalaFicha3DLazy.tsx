"use client";

import dynamic from "next/dynamic";

/**
 * La isla del 3D de la sala (3D-3a) por `next/dynamic` y solo en el cliente:
 * con `SALA_FICHA_3D` apagada (o sin mapas) no se pinta y su código no se
 * descarga. El motor va en otro trozo, que la isla pide con `import()` solo
 * cuando va a montarlo.
 */
export const SalaFicha3DLazy = dynamic(() => import("./SalaFicha3DGate").then((m) => m.SalaFicha3DGate), {
  ssr: false,
});
