/**
 * Entrar directo a una lista, un grupo, una conversación o Importar: el
 * documento no trae el esqueleto del índice (se veía un instante antes del
 * suyo). Se mira el HTML del servidor: en pantalla dura demasiado poco.
 */
import { expect, test } from "@playwright/test";
import { isolateNetwork, signIn } from "./helpers";

const CASES = [
  ["/es/lists/00000000-0000-4000-8000-0000000000a1", "data-sala-lists-skeleton", 0],
  ["/es/groups/00000000-0000-4000-8000-0000000000b1", "data-sala-groups-skeleton", 0],
  ["/es/chat/00000000-0000-4000-8000-0000000000c1", "data-sala-chat-skeleton", 0],
  // Importar usa el mismo componente con otra forma: uno, el suyo.
  ["/es/settings/import", "data-sala-settings-skeleton", 1],
] as const;

test.beforeEach(async ({ context, baseURL }) => {
  await isolateNetwork(context);
  await signIn(context, baseURL!);
  await context.addCookies([{ name: "kultura_sala_prueba", value: "1", url: baseURL! }]);
});

for (const [path, skeleton, expected] of CASES) {
  test(`${path} no trae el esqueleto del índice`, async ({ context }) => {
    const response = await context.request.get(path);
    expect(response.status()).toBe(200);
    expect(response.url()).toContain(path);
    const html = await response.text();
    expect(html.split(`${skeleton}=""`).length - 1).toBe(expected);
  });
}
