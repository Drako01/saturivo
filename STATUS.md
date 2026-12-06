# Saturivo — estado verificable

**Versión actual: Saturivo 1.1.0.** Se publica en Visual Studio Marketplace, Open VSX y GitHub Releases desde
`main` protegido mediante `publish.yml`, con el mismo VSIX verificado para los tres destinos. La versión anterior
publicada es la 1.0.0.

## Alcance de 1.1.0

- Servidor MCP (`out/mcp.mjs`) para agentes de IA como Lola en ArmotuSitio IDE, con tres herramientas de solo
  lectura: revisar escenarios, comparar corridas guardadas y verificar k6 y Go. No inicia pruebas de carga.
- La lectura de escenarios y de corridas guardadas es una sola, compartida por la línea de comandos y el servidor.

## Alcance de 1.0.0

- Centro de control rediseñado: próximo paso guiado, indicadores con variación, gráficos con tabla de valores,
  ejecución en vivo con progreso y Cancelar, y barra de estado.
- Métodos de escritura (POST, PUT, PATCH, DELETE) con cabeceras, cuerpo y secretos en el almacén seguro de VS Code.
- Archivos de escenario versionables con esquema JSON y la línea de comandos `saturivo` para CI (JUnit, Markdown,
  HTML y JSON).
- Español, inglés y portugués en toda la interfaz, comandos, configuración, informes y documentación.
- Compatibilidad: el historial anterior se sigue leyendo y las cargas GET/HEAD conservan su huella.

## Verificación automatizada

| Control | Cómo se ejecuta |
| --- | --- |
| Tipos, lint, tests unitarios y de regresión con cobertura (core ≥ 90 %, ciclo de vida ≥ 80 %) | `npm run verify` |
| k6 real contra servicios locales, regresión 3×3, runtimes Go/Node/Python, WebSocket | Jobs de integración de CI |
| Línea de comandos de punta a punta con k6 real (método de escritura, secreto, informes, códigos de salida) | `npm run test:integration:cli` |
| Interacciones del centro de control en Chromium (teclado, estudio, historial, ejecución en vivo) | `node scripts/capture-readme.cjs --verify-only` |
| Extension Host real de VS Code 1.99 (todos los comandos registrados, carga real y cancelación) | `npm run test:integration:vscode` |
| Instalación y actualización del VSIX en Linux, Windows y macOS | Job de CI de artefactos |

## Pendientes declarados

- Revisión manual con lectores de pantalla (NVDA, VoiceOver) y zoom al 200 %. La navegación por teclado, los
  roles ARIA y el alto contraste están cubiertos por pruebas automatizadas, pero eso no reemplaza una sesión
  con tecnologías de asistencia.
- Validación manual en hosts remotos (WSL, Remote-SSH, Dev Containers) según [REMOTE_VALIDATION.md](docs/REMOTE_VALIDATION.md).
- Publicación de la línea de comandos en npm: hoy se instala desde el tag de GitHub
  (`npx github:Drako01/saturivo#v1.1.0`).

Documentación: [README](README.md), [revisión de UX](docs/UX_REVIEW.md), [arquitectura](ARCHITECTURE.md),
[proceso de release](docs/RELEASE_AUTOMATION.md).
