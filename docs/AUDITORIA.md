# Auditoría completa antes de la campaña

Decidida por Víctor el 29-12-2026. Sustituye a P-Uso: no habrá probadores. Orden: **auditar → corregir → activar «Sala» para todos → repasar la web real → campaña**.

Se audita el diseño nuevo («Sala», con la cookie de `/api/sala-prueba?on=1`), que es el que verá la gente. Del diseño antiguo solo se mira que nada esté roto, porque se retira al activar.

## Antes de empezar

- [ ] `master` desplegado en producción, sin PRs de producto abiertos.
- [ ] Apuntar el commit auditado. Lo que se fusione después se vuelve a mirar.
- [ ] Cuentas de prueba en `kultura-test`: una nueva y vacía, una con biblioteca grande y dos que sean amigas (chat, grupos, bloqueos).

## Reglas

- **Producción, solo lectura:** se navega sin sesión o con la cuenta demo. Altas, borrados, importaciones y denuncias se prueban en local contra `kultura-test`.
- **Sin pruebas de carga en producción:** Vercel Hobby tiene límites y ya se agotaron una vez.
- **Cada fallo lleva prueba:** pasos, captura o salida, y dónde está en el código. Sin reproducir, se marca «sin confirmar».
- **Este repo es público.** Los fallos de seguridad o privacidad **no** se escriben aquí ni en issues o PRs hasta estar corregidos y desplegados. Van a las notas privadas de la sesión. Tampoco capturas con datos de usuarios.
- **Auditar no es arreglar.** Primero la lista completa; después, un PR pequeño por arreglo. Excepción: un fallo crítico se avisa a Víctor en el momento.
- Fusionar código, desplegar, migrar y encender banderas siguen necesitando el «sí» de Víctor.

## Gravedad

| Nivel | Qué es | Antes de la campaña |
|---|---|---|
| **Crítico** | Fuga de datos, pérdida de datos, cuenta ajena accesible, web caída | Corregido y comprobado |
| **Grave** | Una tarea habitual no se puede terminar, o incumplimiento legal | Corregido y comprobado |
| **Medio** | Se puede terminar, pero con tropiezos, o se ve roto | Corregido, o aplazado por Víctor |
| **Leve** | Detalle visual o de texto | Puede esperar |

## Bloques

### 1. Recorridos de principio a fin

En móvil (390 px) y ordenador (1366 px), en español e inglés.

- [ ] Llegar desde un enlace de campaña → portada → crear cuenta → bienvenida → primera obra guardada.
- [ ] Alta y acceso: correo, proveedor externo, contraseña olvidada, correo ya usado, enlace caducado.
- [ ] Demo: entrar, qué puede y qué no puede tocar, salir.
- [ ] Buscar cada uno de los siete formatos, abrir la ficha, guardar, cambiar estado, progreso, nota y reseña, y quitar.
- [ ] Biblioteca: filtros, orden, edición en bloque, diario.
- [ ] Listas: crear, compartir, invitar, permisos, borrar.
- [ ] Amigos, bloqueos, chat en tiempo real, grupos (roles, muro, expulsión, invitaciones).
- [ ] Calendario, avisos, sugerencias y recomendaciones con IA.
- [ ] Importar y exportar los datos. Borrar la cuenta y comprobar que no queda nada.
- [ ] Denunciar contenido, con y sin sesión.

### 2. Todas las pantallas

Las 40 páginas de `src/app`, una a una, a 320, 390, 768, 1366 y 1920 px.

- [ ] Estados: cargando, vacío, con mucho contenido, con error, sin conexión y sin permiso.
- [ ] Textos muy largos, títulos en japonés o coreano, obra sin imagen, sin nota o sin año.
- [ ] Portada y 3D de la ficha: letras legibles, recortes, pausa y giro del móvil, y versión sin 3D.
- [ ] Páginas públicas (`/u/…`, `/best/…`, reseñas, listas) sin sesión, con su tarjeta al compartir.
- [ ] Chrome, Safari y Firefox, y la aplicación instalada (PWA).

### 3. Accesibilidad (WCAG 2.2 AA)

- [ ] Teclado, foco, contraste, zoom al 200 % y 400 %, movimiento reducido y colores forzados.
- [ ] Lector de pantalla real en un recorrido completo.
- [ ] Lo que dice `/accessibility` es cierto.

### 4. Textos e idiomas

- [ ] Ninguna clave sin traducir ni texto en el idioma equivocado; fechas, plurales y números.
- [ ] Botones, errores y vacíos se entienden y dicen qué hacer.
- [ ] Correos: contenido, enlaces y baja.

### 5. Seguridad

- [ ] Las 67 rutas de servidor (`route.ts`): sesión, permisos sobre datos ajenos, validación, límites de uso y errores sin datos internos.
- [ ] Supabase: políticas de cada tabla, funciones `SECURITY DEFINER`, permisos por columna de `users` (pendiente del plan) y Storage.
- [ ] Acceso cruzado real entre dos cuentas de `kultura-test`: biblioteca, listas, chat, grupos y avisos.
- [ ] Tareas programadas, `revalidate`, `push/dispatch` y firmas de tarjetas: no se llaman sin su clave.
- [ ] Cabeceras, CSP, redirecciones abiertas, contenido escrito por usuarios, dependencias y secretos en el historial.
- [ ] Decidir la confirmación de correo en el alta.

### 6. Privacidad y legal

- [ ] `/privacy`, `/terms` y `/legal` coinciden con lo que hace el código: datos, terceros, plazos, cookies.
- [ ] Atribución de cada proveedor donde la pide, y caducidad de mapas y copias.
- [ ] Exportar y borrar la cuenta cumplen lo prometido. Edad mínima. Canal de retirada y de denuncias atendido.
- [ ] La campaña: qué imágenes de obras se pueden usar en vídeos y anuncios, y qué medición exige consentimiento.

### 7. Rendimiento y coste

- [ ] LCP, INP y CLS en móvil de portada, ficha, inicio, biblioteca y buscador.
- [ ] Peso de las imágenes de la portada (WebP y varios tamaños, pendiente del plan) y de JavaScript.
- [ ] **Cuánta gente aguanta el plan gratuito** de Vercel, Supabase, correo, IA y proveedores. Calcular el consumo por visita y por usuario, sin probar carga en producción. Decide el tamaño de la campaña.
- [ ] Qué pasa cuando un proveedor falla o se alcanza un límite.

### 8. Datos y operaciones

- [ ] Copia de seguridad reciente y restauración ensayada.
- [ ] Sentry recibe errores del navegador y del servidor, y alguien se entera. Cerrar lo que falta de la fase 10 del saneamiento.
- [ ] Workflows: CI, copia, contratos, humo, portada semanal y mapas. Últimas ejecuciones y qué pasa si fallan.
- [ ] Migraciones de `master` y de producción iguales, y cómo volver atrás un despliegue.

### 9. Código

- [ ] Código muerto, dependencias sin uso y restos del diseño antiguo que se irán con las banderas.
- [ ] Huecos de pruebas en los recorridos del bloque 1 y tests intermitentes.
- [ ] Banderas: las 15 de «Sala» caducan entre el 20-01 y el 07-02-2027.

### 10. Listo para recibir gente

- [ ] Buscadores: títulos, descripciones, `sitemap.xml`, idiomas y datos estructurados.
- [ ] Tarjeta al compartir en WhatsApp, Instagram, X, Reddit y TikTok.
- [ ] Se puede medir de dónde llega cada alta, sin romper lo que dice `/privacy`.
- [ ] Una cuenta recién creada no se ve vacía ni muerta.
- [ ] Un sitio donde pedir ayuda, y Víctor sabe responder y moderar.

## Orden de trabajo

1. **Bloques 5, 6 y 8:** lo que puede hacer más daño.
2. **Bloques 1, 2, 3 y 4:** lo que ve la gente.
3. **Bloques 7, 9 y 10.**
4. Lista única ordenada por gravedad, sin repetidos, enseñada a Víctor.
5. Arreglos en PRs pequeños; cada uno se vuelve a probar con los pasos del fallo.

Lo que se puede automatizar se lanza en paralelo. Los agentes `kultura-*` revisan cada uno su campo y la sesión comprueba sus hallazgos antes de darlos por buenos.

## Qué necesita a Víctor

- Probar en su móvil el alta, la portada, la ficha con 3D y la aplicación instalada.
- Safari en un iPhone, si tiene uno a mano. Si no, se apunta como no comprobado.
- Decidir los fallos medios que se aplazan.

## Se da por aprobada cuando

- [ ] Los diez bloques están hechos, o consta qué no se pudo comprobar y por qué.
- [ ] No queda ningún fallo crítico ni grave; los medios están corregidos o aplazados por Víctor.
- [ ] «Sala» está activada para todos (con el «sí» de Víctor) y el bloque 1 se ha repetido en la web real.
- [ ] Víctor dice que se puede reactivar la campaña.
