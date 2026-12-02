import { defineConfig } from "vitest/config";
import { loadEnv } from "vite";
import path from "path";

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "");
  return {
    test: {
      environment: "node",
      globals: true,
      passWithNoTests: true,
      // Los ficheros comparten usuarios (test-user-a/b) y filas (la amistad
      // A↔B): en paralelo se pisan unos a otros. En serie.
      fileParallelism: false,
      // Cada test hace varias llamadas seguidas a `kultura-test` por la red; con
      // la red lenta pasan de los 5 s por defecto (docs/tests-intermitentes.md).
      testTimeout: 30_000,
      include: ["tests/integration/**/*.{test,spec}.{ts,tsx}"],
      setupFiles: ["./tests/setup.ts"],
      env,
    },
    resolve: {
      alias: {
        "@": path.resolve(__dirname, "./src"),
        // `import "server-only"` (env.server.ts) solo es válido con la condición
        // `react-server` que pone Next; fuera de Next se resuelve al módulo vacío.
        "server-only": path.resolve(__dirname, "./node_modules/server-only/empty.js"),
      },
    },
  };
});
