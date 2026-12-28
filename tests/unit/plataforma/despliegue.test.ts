/**
 * Tests unitarios — configuración de despliegue y operaciones.
 * - D-09/COD-8: funciones de Vercel en Frankfurt (`fra1`), junto a Supabase
 *   (Central EU). Un solo cron diario, /api/cron/daily (F-12), que hace el
 *   keep-alive de /api/health y la purga de cuentas.
 * - `.nvmrc` = misma versión mayor de Node que CI y que el proyecto en Vercel
 *   (24.x), y compatible con `engines`.
 * - D-20: el workflow de backup existe, está cifrado y no sube nada en claro.
 */
// @vitest-environment node
import { describe, it, expect } from "vitest";
import { readFileSync } from "fs";
import { resolve } from "path";

const read = (p: string) => readFileSync(resolve(process.cwd(), p), "utf-8");

describe("vercel.json", () => {
  const vercel = JSON.parse(read("vercel.json"));

  it("región fra1 (misma zona que Supabase)", () => {
    expect(vercel.regions).toEqual(["fra1"]);
  });

  it("un único cron diario (/api/cron/daily llama a /api/health por dentro; plan Hobby)", () => {
    expect(vercel.crons).toEqual([{ path: "/api/cron/daily", schedule: "0 6 * * *" }]);
  });
});

describe(".nvmrc", () => {
  const nvmrc = read(".nvmrc").trim();
  const major = Number(nvmrc.replace(/^v/, "").split(".")[0]);

  it("misma versión mayor que CI (todos los workflows leen .nvmrc)", () => {
    for (const wf of [".github/workflows/ci.yml", ".github/workflows/contract.yml"]) {
      const text = read(wf);
      const fixed = /node-version:\s*['"]?(\d+)/.exec(text)?.[1];
      if (fixed) expect(Number(fixed)).toBe(major);
      else expect(text).toMatch(/node-version-file:\s*\.nvmrc/);
    }
  });

  it("misma versión mayor que el proyecto de Vercel (24.x)", () => {
    expect(major).toBe(24);
  });

  it("cumple engines.node de package.json", () => {
    // COD-E: `engines` fija la misma mayor (Vercel la usa para elegir Node).
    const engines = JSON.parse(read("package.json")).engines.node as string;
    expect(engines).toBe(`${major}.x`);
  });
});

describe(".github/workflows/backup.yml", () => {
  const wf = read(".github/workflows/backup.yml");

  it("semanal y lanzable a mano", () => {
    expect(wf).toMatch(/schedule:[\s\S]*?- cron: "[^"]+"/);
    expect(wf).toContain("workflow_dispatch");
  });

  it("vuelca roles, esquema y datos con la URL del secreto", () => {
    expect(wf).toContain("--role-only");
    expect(wf).toContain("--data-only");
    expect(wf).toContain("secrets.SUPABASE_DB_URL");
  });

  it("cifra con age para el destinatario del secreto y sube solo el .age, 90 días", () => {
    expect(wf).toContain("secrets.BACKUP_AGE_RECIPIENT");
    expect(wf).toMatch(/age\s+(--recipient|-r)\b/);
    expect(wf).toMatch(/^\s+path: .*\*\.age$/m);
    expect(wf).not.toMatch(/^\s+path: .*\.sql/m);
    expect(wf).toContain("retention-days: 90");
  });

  it("permisos mínimos", () => {
    expect(wf).toMatch(/permissions:\s*\n\s*contents:\s*read/);
  });

  it("CLI de Supabase en versión fija, la misma que scripts/db-diff.sh (latest cambiaría el volcado sin avisar)", () => {
    const pinned = /SUPABASE_CLI_VERSION="([\d.]+)"/.exec(read("scripts/db-diff.sh"))?.[1];
    expect(pinned).toMatch(/^\d+\.\d+\.\d+$/);
    const setup = /uses: supabase\/setup-cli@[^\n]+\n\s+with:\n(?:\s+#[^\n]*\n)*\s+version: (\S+)/.exec(wf)?.[1];
    expect(setup).toBe(pinned);
    expect(wf).not.toMatch(/version:\s*latest/);
  });
});

describe("generador de tipos (scripts/db-diff.sh)", () => {
  it("se instala desde su lockfile, con todas las dependencias fijadas", () => {
    const script = read("scripts/db-diff.sh");
    expect(script).toContain('npm ci --prefix "$WORK/pgmeta"');
    expect(script).not.toMatch(/npm install /);
    const version = JSON.parse(read("scripts/pgmeta/package.json")).dependencies["@supabase/postgres-meta"];
    expect(version).toMatch(/^\d+\.\d+\.\d+$/);
    const packages: Record<string, { version?: string; integrity?: string }> = JSON.parse(read("scripts/pgmeta/package-lock.json")).packages;
    expect(packages["node_modules/@supabase/postgres-meta"].version).toBe(version);
    const loose = Object.entries(packages).filter(([name, p]) => name && !p.integrity).map(([name]) => name);
    expect(loose).toEqual([]);
  });
});
