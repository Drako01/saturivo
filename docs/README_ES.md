<p align="center">
  <img src="../media/saturivo-icon.png" alt="Saturivo — Inspector de carga y concurrencia" width="144">
</p>

<h1 align="center">Saturivo</h1>
<p align="center"><strong>Encontrá los límites. Corregí los cuellos de botella.</strong></p>
<p align="center">
  Pruebas de carga acotadas, evidencia de rendimiento y diagnóstico del runtime de Go para tus APIs, en VS Code y en CI.
</p>

<p align="center">
  <a href="#primeros-pasos">Primeros pasos</a> ·
  <a href="#archivos-de-escenario">Escenarios</a> ·
  <a href="#línea-de-comandos-y-ci">CLI y CI</a> ·
  <a href="#diagnóstico-de-go">Go</a> ·
  <a href="#seguridad-y-privacidad">Seguridad</a> ·
  <a href="../README.md">English</a> ·
  <a href="README_PT-BR.md">Português</a>
</p>

---

**Saturivo 1.1.0** maneja [Grafana k6](https://grafana.com/docs/k6/latest/) y las herramientas de Go desde un
centro de control. Cada prueba tiene límites de usuarios, tiempo y solicitudes, arranca solo cuando vos lo
pedís y deja evidencia que podés comparar, exportar y usar para cortar un pipeline.

![Centro de control de Saturivo: próximo paso, indicadores con su cambio contra la línea base, distribución de latencia y respuestas por estado HTTP](../media/screenshots/control-center-overview-es.png)

<sub>Las capturas salen del panel real de la extensión con datos sintéticos rotulados; no son resultados de
mediciones.</sub>

## Qué te da

| Querés saber… | Saturivo te da |
| --- | --- |
| ¿Cómo se comporta mi endpoint con carga controlada? | P50/P95/P99, rendimiento, tasa de error, clases de estado HTTP e iteraciones descartadas, con lazo cerrado, lazo abierto o rampa |
| ¿Mi cambio lo hizo más lento? | Huella del workload, historial local, variación de cada indicador contra la última ejecución comparable y pruebas 3 contra 3 con incertidumbre |
| ¿El CI puede detectar una regresión? | La línea de comandos `saturivo`, con código de salida según el objetivo, JUnit XML, resumen en Markdown, HTML y JSON |
| ¿Es el código o el runtime? | Detector de carreras de Go con hallazgos enlazados al código y SARIF, benchmarks, perfiles pprof, trazas y líneas de tiempo de goroutines y GC |
| ¿Puedo probar llamadas reales sin riesgo? | POST, PUT, PATCH y DELETE con cabeceras y cuerpo, desactivados por defecto, confirmados en cada ejecución y con las credenciales en el almacén seguro de VS Code |

## El centro de control

Se abre en una pestaña del editor y siempre te muestra el **próximo paso**: elegir el destino, verificar la
instalación, ejecutar una primera prueba y comparar. Cada acción que no está disponible explica por qué,
una prueba en curso muestra su avance con **Cancelar** a un clic, y la barra de estado mantiene visible lo
que está pasando aunque cierres la pestaña. La interfaz sigue tu tema de VS Code (incluido alto contraste),
se maneja con teclado, respeta la preferencia de movimiento reducido y está en español, inglés y portugués.

<details>
<summary><strong>Más vistas: pruebas de carga, ejecución en vivo, evidencia, Go y ayuda</strong></summary>

### Pruebas de carga — presets y estudio de escenarios con vista previa

![Vista de pruebas de carga con cuatro presets acotados y el estudio de escenarios](../media/screenshots/control-center-load.png)

### Prueba en curso — avance y Cancelar

![Tarjeta de ejecución en vivo con avance, tiempo transcurrido y botón Cancelar](../media/screenshots/control-center-running.png)

### Evidencia — historial, inspector y exportaciones

![Historial de ejecuciones con estado del objetivo y acciones de exportación](../media/screenshots/control-center-history.png)

### Go y runtime — diagnósticos opcionales

![Diagnóstico de Go: carreras, perfiles, línea de tiempo de carga, benchmarks y procesos](../media/screenshots/control-center-diagnostics.png)

</details>

## Primeros pasos

**Requisitos:** VS Code 1.99 o posterior y [k6](https://grafana.com/docs/k6/latest/set-up/install-k6/) en el
`PATH`. Go es opcional (carreras, benchmarks y perfiles).

1. Instalá **Saturivo** desde Visual Studio Marketplace u Open VSX.
2. Abrí el ícono de Saturivo en la barra de actividad. Abrir el centro de control nunca envía tráfico.
3. Indicá un servicio tuyo con **Cambiar** destino (por defecto `http://127.0.0.1:8080/`).
4. Elegí **Verificar instalación**: busca k6 y Go y valida el destino sin enviar carga.
5. Ejecutá la prueba **Smoke** y repetila: el centro de control compara las dos ejecuciones.

La guía **Primeros pasos con Saturivo** (Ayuda → Primeros pasos) recorre lo mismo dentro de VS Code.

## Pruebas de carga

| Preset | Modelo | Qué muestra |
| --- | --- | --- |
| Smoke | 1 usuario virtual | Que el destino responde y una primera lectura de latencia |
| Estrés | Hasta 20 usuarios concurrentes | Cómo crece la latencia con contención |
| Tasa de llegada | 25 solicitudes por segundo | Encolamiento y trabajo descartado, sin importar el tiempo de respuesta |
| Rampa | 0 → 10 → 0 usuarios en 20 s | El comportamiento cuando cambia la carga |

En el **estudio de escenarios** podés ajustar cualquiera antes de ejecutarlo: método, cabeceras, cuerpo,
modelo, usuarios, tasa de llegadas, etapas de rampa, calentamiento y enfriamiento (excluidos de los
percentiles medidos), presupuesto de solicitudes y objetivo de P95. La vista previa muestra exactamente qué
se va a ejecutar, y las combinaciones inválidas se bloquean antes de enviar nada.

Cada ejecución está limitada por `saturivo.maxVirtualUsers`, `saturivo.maxRequests` y una duración de 5 a
120 s, y se puede cancelar en cualquier momento.

### Métodos de escritura, cabeceras y secretos

POST, PUT, PATCH y DELETE vienen apagados porque pueden modificar datos. Para usarlos, activá
`saturivo.allowWriteMethods` en tu configuración de **usuario** (un repositorio no puede activarlo por vos);
igual cada ejecución pide confirmación.

Las cabeceras con credenciales (`Authorization`, `Cookie`, claves de API, tokens) tienen que usar una
referencia a un secreto:

```text
Authorization: Bearer {{secret:API_TOKEN}}
```

Guardá el valor con **Administrar secretos**. Queda en el almacén seguro de VS Code, se le pasa a k6 por su
entorno al ejecutar y nunca se escribe en el script generado, el historial ni los informes. Si un secreto
referenciado no existe, la ejecución se detiene antes de enviar solicitudes. Los informes registran el
nombre de las cabeceras y el SHA-256 y tamaño del cuerpo, nunca los valores.

## Archivos de escenario

Guardá los workloads junto a tu código en `.saturivo/scenarios/*.json`. VS Code los valida y autocompleta con
el esquema JSON incluido, y las claves desconocidas se rechazan en lugar de ignorarse.

```json
{
  "$schema": "https://raw.githubusercontent.com/Drako01/saturivo/main/schemas/scenario.schema.json",
  "version": 1,
  "name": "Checkout",
  "method": "POST",
  "durationSeconds": 30,
  "virtualUsers": 10,
  "maxRequests": 20000,
  "slo": { "maxP95Ms": 300, "maxErrorPercent": 1 },
  "headers": { "Content-Type": "application/json", "Authorization": "Bearer {{secret:API_TOKEN}}" },
  "body": "{\"sku\": 42, \"quantity\": 1}"
}
```

Sin `target`, el archivo usa la configuración `saturivo.target`. Usá **Nuevo archivo de escenario** para
empezar desde una plantilla, **Guardar como archivo** en el estudio para exportar lo que diseñaste y
**Ejecutar archivo de escenario** (también en la barra del editor) para correr el archivo abierto.

## Línea de comandos y CI

La misma validación, los mismos límites y la misma evidencia están disponibles en el comando `saturivo`,
así los escenarios que versionás pueden cortar un pipeline.

```sh
npx --yes github:Drako01/saturivo#v1.1.0 run .saturivo/scenarios/checkout.json \
  --junit reports/saturivo.xml --markdown reports/saturivo.md --json reports/run.json
```

| Código | Significado |
| --- | --- |
| `0` | Objetivo cumplido, o sin objetivo configurado |
| `1` | Objetivo no cumplido |
| `2` | No concluyente (por ejemplo, se alcanzó el presupuesto de solicitudes) |
| `3` | Uso, escenario o secreto inválido: no se envió nada |
| `4` | Error de ejecución (falta k6 o k6 falló) |
| `130` | Cancelado |

Opciones: `--target`, `--allow-remote`, `--allow-write`, `--max-vus`, `--max-requests`, `--k6`, `--json`,
`--markdown`, `--html`, `--junit`, `--baseline <run.json>` y `--language en|es|pt-br`. Los hosts remotos y
los métodos de escritura necesitan su flag; los secretos `{{secret:NOMBRE}}` se leen de
`SATURIVO_SECRET_NOMBRE`. `saturivo validate <archivo>` revisa un archivo sin ejecutarlo y
`saturivo --help` muestra la referencia completa.

### GitHub Actions

```yaml
jobs:
  performance:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with: { node-version: 22 }
      - uses: grafana/setup-k6-action@v1
      - name: Levantar el servicio a probar
        run: docker compose up -d api   # tu propio servicio
      - name: Prueba de carga
        env:
          SATURIVO_SECRET_API_TOKEN: ${{ secrets.STAGING_API_TOKEN }}
        run: >
          npx --yes github:Drako01/saturivo#v1.1.0 run .saturivo/scenarios/checkout.json
          --allow-write --junit saturivo.xml --markdown "$GITHUB_STEP_SUMMARY"
```

El archivo JUnit funciona con cualquier visor de tests (GitHub, GitLab, Jenkins, Azure DevOps): un objetivo
no cumplido es un fallo y un resultado no concluyente, un error. Pasá un `--json` anterior como
`--baseline` para sumar la comparación a los informes.

## Agentes de IA (MCP)

Saturivo trae un servidor MCP, así los agentes de IA como Lola en ArmotuSitio IDE lo usan sin configurar nada. El IDE lo encuentra dentro de la extensión instalada y le pasa el proyecto abierto. Otros clientes MCP pueden iniciarlo con `node <carpeta de la extensión>/out/mcp.mjs mcp` y el proyecto en `ARMOTUSITIO_PROJECT_ROOT`.

| Herramienta | Qué hace |
| --- | --- |
| `saturivo_check_scenarios` | Valida `.saturivo/scenarios/*.json` (o un archivo) con las reglas de la línea de comandos e informa método, modelo, usuarios virtuales, duración, objetivos, nombres de cabeceras y secretos, y si hace falta `--allow-remote` o `--allow-write`. |
| `saturivo_compare_results` | Compara dos corridas guardadas (`saturivo run --json` o exportadas desde el centro de control): mejora, regresión, estable o no concluyente, con los cambios de p95, rendimiento y errores. |
| `saturivo_check_setup` | Dice si k6 y Go están instalados, con sus versiones. |

Las tres herramientas solo leen: nunca inician una prueba de carga ni envían pedidos, y nunca devuelven valores de cabeceras, cuerpos ni secretos. Las pruebas de carga siguen en el centro de control y en la línea de comandos, donde las iniciás vos.

## Diagnóstico de Go

Todo usa tus herramientas de Go locales, se ejecuta solo después de que confirmás y queda en tu máquina.

- **Detector de carreras:** ejecuta `go test -race ./...` y enlaza cada carrera observada a su archivo y
  línea en Problemas; podés exportar los hallazgos como SARIF. Sin hallazgos significa que no se observó
  ninguna carrera en los caminos ejecutados.
- **Benchmarks:** ejecuta `go test -run ^$ -bench . -benchmem ./...`.
- **Perfil del runtime:** captura CPU, heap, goroutines, mutex, bloqueos o una traza desde un endpoint
  `net/http/pprof` en loopback (`saturivo.goProfilerOrigin`).
- **Línea de tiempo de carga:** registra goroutines y contadores de GC antes, durante y después de una carga
  local corta.
- **Inspección de procesos:** lee memoria e hilos de un proceso local de Node, Java o Python en Linux.

Los perfiles y las trazas pueden tener rutas y datos internos; revisalos antes de compartirlos.

## Configuración

| Configuración | Valor por defecto | Para qué sirve |
| --- | --- | --- |
| `saturivo.target` | `http://127.0.0.1:8080/` | URL a probar; no se envía nada hasta ejecutar una prueba |
| `saturivo.allowRemoteTargets` | `false` | Permite hosts no locales (configuración de usuario; se confirma en cada ejecución) |
| `saturivo.allowWriteMethods` | `false` | Permite POST, PUT, PATCH y DELETE (configuración de usuario; se confirma en cada ejecución) |
| `saturivo.durationSeconds` | `10` | Duración de los presets, de 5 a 120 s |
| `saturivo.maxVirtualUsers` | `100` | Tope de usuarios virtuales concurrentes, de 1 a 100 |
| `saturivo.maxRequests` | `10000` | Presupuesto de solicitudes por ejecución, de 100 a 100000 |
| `saturivo.sloMaxP95Ms` | `0` | Objetivo de P95 para los presets; 0 lo desactiva |
| `saturivo.historyRetention` | `100` | Ejecuciones guardadas por workspace |
| `saturivo.language` | `auto` | `auto` (sigue a VS Code), `en`, `es` o `pt-br` |
| `saturivo.k6Path` | `k6` | Ejecutable de k6 (configuración de máquina) |
| `saturivo.goProfilerOrigin` | `http://127.0.0.1:6060/` | Origen pprof en loopback (configuración de máquina) |

## Cómo leer los resultados

- **P95/P99** describen las solicitudes medidas en esa ejecución, no una garantía de producción.
- **Iteraciones descartadas** indican que no se sostuvo la tasa pedida; no son errores del servidor.
- **Objetivo cumplido / no cumplido / no concluyente** evalúan tu objetivo y la calidad de la evidencia.
  Llegar al presupuesto de solicitudes o tener una muestra muy chica vuelve el resultado no concluyente.
- **Las comparaciones** usan ejecuciones con la misma huella de workload. Un solo par es una observación;
  las pruebas repetidas (tres por lado) suman una estimación de incertidumbre. Ver la
  [metodología](METHODOLOGY.md).

## Seguridad y privacidad

- No se inicia tráfico, perfilado ni procesos sin una acción explícita.
- Destinos en loopback por defecto; los hosts remotos y los métodos de escritura requieren configuración de
  usuario y confirmación.
- No se siguen redirecciones, se rechazan direcciones remotas privadas o de uso especial, y cada ejecución
  tiene límites estrictos de usuarios, tiempo y solicitudes.
- Las credenciales viven en el almacén seguro de VS Code (o en `SATURIVO_SECRET_*` en CI) y nunca llegan a
  scripts, historial ni informes. Las query strings de las URL se ocultan en la interfaz y en los informes.
- Las rutas de ejecutables son configuraciones de máquina, así que un workspace no puede elegir qué se ejecuta.
- No se admiten workspaces no confiables; el centro de control corre con una Content Security Policy estricta.
- Sin telemetría y sin envíos a la nube.

Probá solo servicios propios o que tengas autorización para probar. Ver [SECURITY.md](../SECURITY.md) y
[PRIVACY.md](../PRIVACY.md).

## Desarrollo

```sh
npm ci --ignore-scripts
npm run verify                    # tipos, lint, tests con cobertura, manifiesto y controles de release
npm run test:integration:k6       # k6 real contra un servicio local de prueba
npm run test:integration:cli      # el comando saturivo de punta a punta
npm run test:integration:vscode   # Extension Host real de VS Code
npm run screenshots:readme        # regenera las capturas
```

El código está organizado en capas: `src/core` (validación, adaptadores de k6 y Go, evidencia), `src/ui`
(renderizado del centro de control y gráficos), `src/host` (servicios y comandos de VS Code), `src/cli`
(línea de comandos) y `src/i18n` (inglés, español y portugués). Ver [ARCHITECTURE.md](../ARCHITECTURE.md),
[CONTRIBUTING.md](../CONTRIBUTING.md) y la [revisión de UX](UX_REVIEW.md).

---

<p align="center">
  <strong>Saturivo</strong> · Evidencia de ingeniería en lugar de suposiciones<br>
  Desarrollado por <strong>Alejandro Daniel Di Stefano</strong> — <a href="https://armotusitio.com.ar">ArmoTuSitio</a><br>
  <a href="../LICENSE">Licencia MIT</a>
</p>
