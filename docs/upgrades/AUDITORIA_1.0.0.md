# Saturivo — Auditoría de brecha hacia 1.0.0

**Fecha:** 2026-12-04 · **Base:** `main` `4be3c23` · **Publicada:** v0.4.1 (GitHub Release *Latest*, 2026-11-12)

## 1. Alcance y método

Auditoría **incremental**: toma como línea base confiable la
[auditoría 2026-11-11](../AUDITORIA_TECNICA_SATURIVO_2026-11-11.md) (75/100, hallazgos P1/P2 resueltos en 0.4.x) y
el [checklist Enterprise AAAA](../ENTERPRISE_AAAA_UPGRADE_CHECKLIST.md). No se re-auditan seguridad de red, consentimiento,
lifecycle, CI/CD ni supply chain: siguen vigentes mientras no cambie su código.

Solo se evalúa lo que separa a 0.4.1 de un **1.0.0 profesional**: estética, experiencia de uso, capacidades que faltan,
mantenibilidad del renderer/host, contratos estables (semver) y deuda de validación manual.

Evidencia usada: manifiesto, `git log`, `gh release list`, tamaños de archivos y búsquedas puntuales por símbolo.
Sin ejecución de la suite (no hubo cambios de código).

## 2. Lo que se preserva (no tocar)

- Consentimiento previo a carga/profiling, `RunLifecycle`, allowlists HTTP, DNS pinning, CSP con nonce.
- Historial versionado con migración v1/v2 e import retrocompatible.
- Gate de 7 jobs por SHA exacto, OIDC, checksum, SBOM, tags inmutables.
- Identidad de marca: logo gauge, paleta de [BRAND.md](../BRAND.md), icono de Activity Bar.
- `src/core` desacoplado de `vscode` (verificado: solo `src/extension.ts` importa `vscode`).

## 3. Hallazgos

Prioridad: **P0** bloquea 1.0 · **P1** necesario para "profesional" · **P2** mejora deseable.
Los IDs se usan en el [roadmap](ROADMAP_1.0.0.md) y el [checklist](CHECKLIST_1.0.0.md).

### Estética y UX

| ID | P | Hallazgo | Evidencia |
|---|---|---|---|
| UX-01 | P1 | Renderer monolítico: HTML, CSS y JS inline como strings concatenadas; cada cambio visual toca un archivo único y frágil. | `src/ui/html.ts` 571 líneas; JS en array de strings (`'function selectTab…'`). |
| UX-02 | P1 | Sin capa de design tokens: colores de marca hardcodeados en el SVG y ~20 usos sueltos de `--vscode-*`; sin escala de espaciado/tipografía. | `html.ts` líneas 24–40 y CSS inline. |
| UX-03 | P1 | Re-render completo del webview en cada cambio de estado; riesgo de pérdida de foco/scroll (ya señalado en la auditoría previa §8). | `dashboard(state)` devuelve documento completo. |
| UX-04 | P1 | Sin feedback de ejecución en vivo: no hay `withProgress`, ni ítem de status bar, ni métricas parciales mientras corre k6. | `grep withProgress\|createStatusBarItem src/extension.ts` → 0. |
| UX-05 | P1 | Visualización pobre para una herramienta de carga: un único gráfico de tendencia; faltan distribución de latencias (p50/p90/p95/p99), timeline RPS/errores por fase y comparación baseline vs. candidato con banda de incertidumbre. | 2 `<svg>` en `html.ts` (uno es el logo). |
| UX-06 | P1 | Onboarding fuera del producto: no hay `contributes.walkthroughs`; "Check setup" existe pero no hay un recorrido guiado. | `package.json`: `walkthroughs` ausente. |
| UX-07 | P2 | Comandos sin iconos (0/24); `view/title` con solo 2 acciones; sin `galleryBanner`, `badges` ni `qna` en el listing. | Manifiesto. |
| UX-08 | P2 | Capturas históricas sintéticas duplicadas (0.3.0 y actuales, 1,2 MB) y se empaquetan en el VSIX (`.vscodeignore` no excluye `media/screenshots`). | `du media/screenshots`, `.vscodeignore`. |
| UX-09 | P0 | Validación manual de accesibilidad (NVDA/VoiceOver, zoom 200%, alto contraste, teclado) **NOT RUN desde 0.2.0**. Un 1.0 no puede declararse con esto pendiente. | `ROADMAP.md`, checklist AAAA. |

### Funcional

| ID | P | Hallazgo | Evidencia |
|---|---|---|---|
| FN-01 | P1 | Solo GET/HEAD sin headers ni body: no permite probar APIs autenticadas ni endpoints de escritura, el caso de uso más común. | Scenario Studio GET/HEAD (`ROADMAP.md`). |
| FN-02 | P1 | Escenarios no versionables: viven en estado del webview/configuración, no como archivos del workspace revisables en PR. | `vscode.setState({custom…})` en `html.ts`. |
| FN-03 | P1 | Sin modo headless/CI: la evidencia (SLO, SARIF) solo se obtiene desde el IDE; `src/core` ya es reutilizable sin `vscode`. | Imports de `vscode` solo en `extension.ts`. |
| FN-04 | P2 | Exportación limitada a Markdown/JSON/SARIF; falta un informe HTML autocontenido y compartible. | Comandos `export*`. |
| FN-05 | P2 | Un solo target activo; sin perfiles de entorno (local/staging) ni SLO por endpoint. | `saturivo.target`, `saturivo.sloMaxP95Ms`. |

### Mantenibilidad y contratos

| ID | P | Hallazgo | Evidencia |
|---|---|---|---|
| MT-01 | P1 | `extension.ts` concentra 24 comandos y orquestación (900 líneas, una clase). | Tamaño y `registerCommand` en bucle. |
| MT-02 | P1 | Duplicación: guard de workspace confiable repetido 10 veces (`if (!vscode.workspace.isTrusted) throw …`). Bloqueante por la regla de cero duplicación. | `grep -c isTrusted` = 10. |
| MT-03 | P1 | Sin linter (no hay ESLint en devDependencies) ni bundler: se publica la salida de `tsc` tal cual. Activación y tamaño del VSIX sin presupuesto. | `devDependencies`, `scripts.build`. |
| MT-04 | P0 | Contratos públicos sin compromiso semver: IDs de comandos, settings, esquema de historial y (nuevo) esquema de escenarios. 1.0 implica política de compatibilidad y deprecación. | No existe documento de API pública. |
| MT-05 | P1 | i18n propia (`localize.ts`, 480 líneas) paralela a `package.nls*.json`; dos fuentes de copy. | `src/ui/localize.ts`. |

### Documentación y verdad única

| ID | P | Hallazgo | Evidencia |
|---|---|---|---|
| DOC-01 | P0 | Deriva de estado: `STATUS.md` dice "0.3.1 publicada, 0.4.1 no publicada"; `ROADMAP.md` raíz sigue en 0.2.0. Publicado real: 0.4.1. | `gh release list`. |
| DOC-02 | P2 | Seis checklists de release sueltos en `docs/` sin índice ni archivo histórico. | `docs/RELEASE_0_*`. |

### Validación pendiente heredada (P0 para 1.0)

| ID | Pendiente | Origen |
|---|---|---|
| QA-01 | E2E en VS Code instalado: importar/exportar/borrar/reload, baseline, navegación Go a archivo real. | Checklist AAAA B03/B04. |
| QA-02 | WSL, Remote-SSH, Dev Containers: instalación, ejecución, cancelación, PATH. | [REMOTE_VALIDATION.md](../REMOTE_VALIDATION.md). |
| QA-03 | Upgrade 0.4.1 → 1.0.0 sin pérdida de historial en Windows/macOS/Linux. | Gate de upgrade existente (extender pin). |

## 4. Fuera de alcance para 1.0 (YAGNI, se mantiene)

gRPC/ghz, Vegeta/Fortio, profilers Node/Java/Python, IA BYO, telemetría. Solo se reabren con necesidad evidenciada.

## 5. Veredicto

0.4.1 es sólida en seguridad y evidencia, pero no tiene la superficie de un 1.0. Faltan tres cosas:
**(a)** contratos estables y validación manual cerrada (P0), **(b)** experiencia visual y feedback en vivo a la
altura de una herramienta profesional (P1), **(c)** escenarios como código + POST/headers + modo CI, que es lo que hace
útil a Saturivo fuera de una demo (P1). El refactor del renderer y del host (UX-01, MT-01/02/03) es **habilitante**:
va primero porque todo lo estético depende de él.
