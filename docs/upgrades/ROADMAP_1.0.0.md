# Saturivo — Roadmap 0.4.1 → 1.0.0

Hallazgos: [AUDITORIA_1.0.0.md](AUDITORIA_1.0.0.md) · Estado y evidencia: [CHECKLIST_1.0.0.md](CHECKLIST_1.0.0.md)
(única fuente de verdad del avance; este roadmap no registra estado).

## Principios

1. **Un PR por fase** (o por bloque independiente dentro de la fase), con versión `0.x` intermedia publicable.
2. Ninguna fase rompe historial, settings ni IDs de comandos existentes.
3. Marca intacta: logo, paleta y Activity Bar no cambian. Lo visual evoluciona dentro de esa identidad.
4. Cada capacidad nueva llega con su test y su gate en CI en el mismo PR.
5. Economía de tokens y cero trabajo redundante según `F:\armotusitio-ide-plans\PROMPT_POCOS_TOKENS.md`.

## Dependencias y paralelismo

```text
F0 ──► F1 ──┬──► F2 (estética)  ──┐
            ├──► F3 (funcional)  ─┼──► F4 (contratos + QA) ──► F5 (release 1.0.0)
            └──► (F2 ∥ F3)       ─┘
```

F2 y F3 son paralelizables tras F1: tocan archivos disjuntos (webview/CSS vs. core/comandos), salvo el contrato de
mensajes host↔webview, que se fija en F1.

## F0 — Verdad única (0.4.2, docs) · P0

- DOC-01: `STATUS.md` y `ROADMAP.md` raíz reflejan 0.4.1 publicada y apuntan a este roadmap.
- DOC-02: mover `docs/RELEASE_0_*` a `docs/releases/` con un índice.
- UX-08: excluir `media/screenshots/**` del VSIX y archivar las capturas 0.3.0.
- **DoD:** `documentation-sync` pasa; el VSIX baja de tamaño (medido).

## F1 — Base habilitante (0.5.0) · P1

- MT-02: un único guard `requireTrustedWorkspace()` reemplaza las 10 copias.
- MT-01: `extension.ts` dividido por feature (`commands/load`, `commands/go`, `commands/history`,
  `commands/export`, `commands/setup`) con un registro declarativo de comandos; `SaturivoController` solo coordina.
- UX-01: renderer separado en `webview/` (TS compilado + `styles.css`), cargado vía `asWebviewUri` con la CSP y el nonce
  actuales. `html.ts` queda como shell mínimo.
- UX-03: contrato de mensajes tipado host↔webview (`state/patch`, `run/progress`, `run/done`), con actualizaciones
  parciales del DOM en lugar de re-render completo.
- MT-03: ESLint (flat config + typescript-eslint) en `verify`; esbuild para host y webview, con presupuestos medidos
  (tamaño del VSIX y tiempo de activación) como gate.
- **DoD:** comportamiento idéntico (los tests existentes pasan sin cambios de expectativas); Chromium y Extension Host en verde.

## F2 — Upgrade estético (0.6.0) · P1

- UX-02: design tokens en CSS (`--sat-*`) mapeados a `--vscode-*`, con acentos de marca solo donde suman;
  escala de espaciado/tipografía, radios y elevación consistentes; light, dark y alto contraste por diseño.
- UX-05: gráficos SVG propios y accesibles (con tabla alternativa):
  distribución de latencias p50/p90/p95/p99, timeline RPS/errores por fase (warm-up/medición/cool-down),
  comparación baseline vs. candidato con banda de incertidumbre y veredicto (mejor/peor/inconcluso).
- Header del Control Center con estado del target, entorno remoto y último resultado; tarjetas KPI con delta
  vs. baseline; empty states con acción siguiente; skeletons durante la carga.
- UX-07: codicons en comandos y `view/title` (Run, Cancel, Compare, Export); `galleryBanner`, `badges` y `qna` en el
  manifiesto.
- Capturas nuevas del renderer real con datos sintéticos rotulados como tales (`capture-readme.cjs`) y README
  rediseñado (hero, GIF corto del flujo, tabla de capacidades verificadas).
- **DoD:** tests Chromium de interacción + snapshot visual en los 3 temas; contraste AA verificado automáticamente.

## F3 — Upgrade funcional (0.7.0 → 0.9.0) · P1

Bloques independientes, un PR cada uno:

1. **UX-04 — Ejecución en vivo (0.7.0):** `withProgress` cancelable, ítem de status bar (estado, tiempo, VUs),
   métricas parciales en el webview leídas de la salida incremental de k6 (verificar las flags en la versión de k6
   instalada antes de implementar), con lectura acotada (`bounded-file`).
2. **UX-06 — Walkthrough (0.7.0):** `contributes.walkthroughs` con 4 pasos: instalar k6 → Check setup → configurar
   target → primer smoke y lectura del resultado. Reutiliza los comandos existentes.
3. **FN-02 — Escenarios como código (0.8.0):** `.saturivo/scenarios/*.json` con JSON Schema publicado
   (`contributes.jsonValidation`); Scenario Studio lee y escribe esos archivos; migración desde el estado actual.
4. **FN-01 — Métodos y headers (0.8.0):** POST/PUT/PATCH/DELETE con body y headers. Secretos solo en
   `SecretStorage` y referenciados por nombre en el escenario. Métodos no idempotentes requieren consentimiento
   explícito por ejecución y quedan limitados a loopback salvo `allowRemoteTargets`. Redacción en informes y logs.
   Requiere extender el threat model y los tests adversariales.
5. **FN-03 — CLI headless (0.9.0):** `saturivo run <escenario> --slo --sarif out.sarif` sobre `src/core` (sin
   `vscode`), código de salida según SLO, para gate de PR en CI. Ejemplo de GitHub Actions en la documentación.
6. **FN-04 — Informe HTML autocontenido (0.9.0):** reutiliza el renderer y los gráficos de F2; sin recursos remotos.
7. **MT-05 — i18n unificada:** una sola fuente de copy (preferir `vscode.l10n` + bundles), con test de paridad ES/EN.

FN-05 (perfiles de entorno y SLO por endpoint) queda como **opcional**: entra solo si F3.3 lo vuelve trivial.

## F4 — Contratos estables y QA de cierre (1.0.0-rc.1) · P0

- MT-04: `docs/PUBLIC_API.md` con los contratos estables (IDs de comandos, settings, esquema de historial,
  esquema de escenarios, flags y códigos de salida de la CLI) y una política de deprecación (aviso ≥ 1 minor antes
  de remover). Test que falle si cambia un contrato sin actualizar ese documento.
- QA-03: gate de upgrade desde 0.4.1 publicada (además de 0.1.0) con historial v1/v2 y escenarios.
- UX-09, QA-01, QA-02: ejecución real de la validación manual con evidencia (capturas, logs, SHA). Lo que siga sin
  poder ejecutarse se declara **NOT RUN** en el changelog y bloquea el `1.0.0` final, salvo que el propietario lo
  exceptúe por escrito.
- Revisión del threat model con FN-01 y FN-03 incluidos.

## F5 — Release 1.0.0

- CHANGELOG con resumen de 0.5–0.9, guía de migración y matriz de capacidades verificadas.
- Publicación por el workflow protegido existente (Marketplace + Open VSX), verificación de checksum, SBOM y listing.
- Rollback: 0.4.1 inmutable; ningún formato nuevo impide abrir el historial con 0.4.1 (los escenarios nuevos
  se ignoran sin error).

## Riesgos

| Riesgo | Mitigación |
|---|---|
| F1 rompe comportamiento sutil del webview | Tests existentes sin cambios de expectativas + snapshot previo/posterior. |
| FN-01 abre una superficie de abuso (carga de escritura) | Consentimiento por ejecución, loopback por defecto, threat model y tests adversariales en el mismo PR. |
| Streaming de k6 varía entre versiones | Verificar la versión instalada; fallback al resumen final con aviso visible, sin falla silenciosa. |
| QA manual sigue bloqueada (hosts remotos, lectores de pantalla) | Se resuelve en F4 como decisión explícita del propietario, nunca por omisión. |
