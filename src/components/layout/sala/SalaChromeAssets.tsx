"use client";

import dynamic from "next/dynamic";

/**
 * Las hojas de `SalaChromeStyles`, por `next/dynamic` (como `SalaFichaAssets`).
 * Con `loading`, que le pone su propio `Suspense`: las 404 se pintan en el
 * navegador y, sin él, la carga de las hojas suspendía el documento entero; la
 * 404 raíz, que trae su `<html>`, se quedaba en blanco algunas veces.
 */
const SalaChromeStyles = dynamic(() => import("./SalaChromeStyles"), { loading: () => null });

export function SalaChromeAssets() {
  return <SalaChromeStyles />;
}
