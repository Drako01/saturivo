# Saturivo 1.0.0 — Checklist (fuente única de verdad)

Leer **antes** que cualquier otra cosa al retomar una sesión. Actualizar al cerrar cada ítem.
Plan: [ROADMAP_1.0.0.md](ROADMAP_1.0.0.md) · Hallazgos: [AUDITORIA_1.0.0.md](AUDITORIA_1.0.0.md)

Estados: `[ ]` pendiente · `[~]` en curso · `[x]` hecho con evidencia · `[!]` bloqueado · `NOT RUN` declarado

| Campo | Valor |
| --- | --- |
| Base | `main` `4be3c23` · v0.4.1 publicada |
| Fase actual | F5 — PR #13 con CI 7/7 verde; merge pendiente del propietario |
| Próximo paso concreto | El propietario mergea #13 (squash) o autoriza --admin; luego verificar publish.yml |
| Bloqueos | Auto-merge deshabilitado en el repo; la regla exige revisión de code owner y el merge con bypass admin requiere al propietario |

## Resultado de la entrega 1.0.0 (2026-12-04)

Se entregó en un solo PR (#13) en lugar de las versiones intermedias 0.4.2–0.9.0 del plan.

Hecho con evidencia local:

- Verify: exit 0, 174 tests en verde, 0 fallos, 1 skip solo de POSIX, cobertura del core 94,5 %.
- Tests de integración, todos PASS:
  - k6 real.
  - CLI de punta a punta con k6.
  - Regresión 3×3.
  - Extension Host de VS Code 1.99 con el VSIX empaquetado.
  - Upgrade 0.1.0 → 1.0.0.
  - Sondas en Chromium.
- VSIX: 90 archivos, 192 KB, auditoría PASS. Las capturas quedaron fuera del VSIX.
- Rollback a 0.4.1 probado con el código real de 0.4.1:
  - Las corridas GET/HEAD planas de 1.0.0 se leen.
  - Las corridas con cabeceras, cuerpo o métodos de escritura se ignoran y quedan en disco.
  - 1.0.0 vuelve a leer todas las corridas.

Cubiertos:

- F0.1, F0.3, F1.1–F1.5, F1.7.
- F2.1–F2.10, salvo los snapshots visuales automáticos (F2.7). Las capturas se regeneran desde el renderer real.
- F3.1, F3.3–F3.9.
- F4.3 (upgrade), F4.4 parcial (Extension Host), F4.7, F5.1, F5.2 y F5.6.

`NOT RUN`, declarados en STATUS.md:

- F1.6 esbuild y presupuestos: se descartó por YAGNI; el VSIX pesa 192 KB.
- F3.2: no hay métricas parciales en vivo. Es una decisión documentada en la revisión de UX: no sacar conclusiones de muestras incompletas.
- F4.1–F4.2: no hay documento de API pública.
- F4.5: WSL, SSH y contenedores.
- F4.6: NVDA, VoiceOver y zoom al 200 %.

## F0 — Verdad única (0.4.2)

- [ ] F0.1 DOC-01 `STATUS.md`/`ROADMAP.md` reflejan 0.4.1 y enlazan este plan · archivos: · evidencia:
- [ ] F0.2 DOC-02 checklists de release movidos a `docs/releases/` con índice · archivos: · evidencia:
- [ ] F0.3 UX-08 `media/screenshots/**` fuera del VSIX; 0.3.0 archivadas · evidencia: tamaño VSIX antes/después
- [ ] F0.4 PR + CI 7/7 en SHA exacto · PR: · run:

## F1 — Base habilitante (0.5.0)

- [ ] F1.1 MT-02 `requireTrustedWorkspace()` único; 0 copias del guard · evidencia: `grep -c isTrusted`
- [ ] F1.2 MT-01 comandos por feature + registro declarativo · archivos:
- [ ] F1.3 UX-01 webview en `webview/` (TS + CSS) vía `asWebviewUri`, CSP/nonce intactos · evidencia: test CSP
- [ ] F1.4 UX-03 contrato de mensajes tipado + updates parciales; foco y scroll preservados · evidencia: test Chromium
- [ ] F1.5 MT-03 ESLint en `verify` · evidencia:
- [ ] F1.6 MT-03 esbuild host + webview; presupuestos de tamaño de VSIX y activación como gate · medición:
- [ ] F1.7 Tests existentes en verde **sin cambiar expectativas** · run:
- [ ] F1.8 PR + CI 7/7 · PR: · run:

## F2 — Estética (0.6.0)

- [ ] F2.1 UX-02 tokens `--sat-*` + escalas; sin hex sueltos fuera de tokens y logo · evidencia: grep
- [ ] F2.2 UX-05 gráfico de distribución de latencias + tabla alternativa
- [ ] F2.3 UX-05 timeline RPS/errores por fase
- [ ] F2.4 UX-05 comparación baseline/candidato con banda de incertidumbre y veredicto
- [ ] F2.5 Header de estado, KPI con delta, empty states y skeletons
- [ ] F2.6 UX-07 codicons en comandos/`view/title`; `galleryBanner`, `badges`, `qna`
- [ ] F2.7 Snapshots visuales light/dark/HC + contraste AA automático · run:
- [ ] F2.8 Capturas nuevas rotuladas como sintéticas + README rediseñado (ES/EN)
- [ ] F2.9 Logo, paleta e icono sin cambios (hash de `media/*.svg|png`) · evidencia:
- [ ] F2.10 PR + CI 7/7 · PR: · run:

## F3 — Funcional (0.7.0 → 0.9.0)

- [ ] F3.1 UX-04 `withProgress` cancelable + status bar · evidencia:
- [ ] F3.2 UX-04 métricas parciales en vivo (flags verificadas contra la versión de k6) · versión k6:
- [ ] F3.3 UX-06 walkthrough de 4 pasos · evidencia: Extension Host
- [ ] F3.4 FN-02 `.saturivo/scenarios/*.json` + JSON Schema + migración · evidencia:
- [ ] F3.5 FN-01 métodos/body/headers; secretos en `SecretStorage`; consentimiento por ejecución en no idempotentes
- [ ] F3.6 FN-01 threat model actualizado + tests adversariales y de redacción · run:
- [ ] F3.7 FN-03 CLI headless con SLO, SARIF y código de salida + ejemplo de CI · evidencia:
- [ ] F3.8 FN-04 informe HTML autocontenido sin recursos remotos · evidencia: test CSP/offline
- [ ] F3.9 MT-05 i18n en una sola fuente + test de paridad ES/EN
- [ ] F3.10 (opcional) FN-05 perfiles de entorno / SLO por endpoint · decisión:
- [ ] F3.x PRs por bloque + CI 7/7 · PRs:

## F4 — Contratos y QA de cierre (1.0.0-rc.1)

- [ ] F4.1 MT-04 `docs/PUBLIC_API.md` + política de deprecación
- [ ] F4.2 MT-04 test que falla ante un cambio de contrato no documentado
- [ ] F4.3 QA-03 gate de upgrade 0.4.1 → rc con historial v1/v2 y escenarios (3 SO) · run:
- [ ] F4.4 QA-01 E2E en VS Code instalado (import/export/borrar/reload/baseline/navegación Go) · evidencia:
- [ ] F4.5 QA-02 WSL · Remote-SSH · Dev Containers · evidencia por host:
- [ ] F4.6 UX-09 NVDA/VoiceOver, zoom 200%, alto contraste, solo teclado, estados de error · evidencia:
- [ ] F4.7 Threat model revisado con FN-01/FN-03
- [ ] F4.8 Ítems no ejecutados: declarados `NOT RUN` + excepción escrita del propietario o bloqueo

## F5 — Release 1.0.0

- [ ] F5.1 CHANGELOG 1.0.0 + guía de migración + matriz de capacidades verificadas
- [ ] F5.2 Versión 1.0.0 en manifiesto/lockfile; `documentation-sync` en verde
- [ ] F5.3 PR + CI 7/7 en SHA exacto · PR: · run:
- [ ] F5.4 Merge con aprobación del propietario (nunca automático)
- [ ] F5.5 Publicación verificada: Marketplace, Open VSX, GitHub Release, checksum, SBOM · evidencia:
- [ ] F5.6 Rollback probado: 0.4.1 abre el historial generado por 1.0.0 · evidencia:

## Registro de bloqueos y decisiones

| Fecha | Ítem | Bloqueo / decisión | Responsable |
| --- | --- | --- | --- |
| 2026-12-04 | F5.4 | El propietario autorizó explícitamente auto-merge si el PR pasa todos los checks y la verificación E2E | Propietario |
| 2026-12-04 | F0.2 | `docs/upgrades/` queda fuera del repositorio (planificación interna) | Mantenedor |
