<p align="center">
  <img src="../media/saturivo-icon.png" alt="Saturivo — Inspetor de carga e concorrência" width="144">
</p>

<h1 align="center">Saturivo</h1>
<p align="center"><strong>Encontre os limites. Corrija os gargalos.</strong></p>
<p align="center">
  Testes de carga limitados, evidência de desempenho e diagnóstico do runtime Go para suas APIs, no VS Code e na CI.
</p>

<p align="center">
  <a href="#primeiros-passos">Primeiros passos</a> ·
  <a href="#arquivos-de-cenário">Cenários</a> ·
  <a href="#linha-de-comando-e-ci">CLI e CI</a> ·
  <a href="#diagnóstico-de-go">Go</a> ·
  <a href="#segurança-e-privacidade">Segurança</a> ·
  <a href="../README.md">English</a> ·
  <a href="README_ES.md">Español</a>
</p>

---

**Saturivo 1.1.0** controla o [Grafana k6](https://grafana.com/docs/k6/latest/) e as ferramentas do Go a partir de
uma central de controle. Cada teste tem limites de usuários, tempo e requisições, começa só quando você pede e
gera evidência que você pode comparar, exportar e usar para barrar um pipeline.

![Central de controle do Saturivo: próximo passo, indicadores com variação contra a linha de base, distribuição de latência e respostas por status HTTP](../media/screenshots/control-center-overview-pt-br.png)

<sub>As capturas vêm do painel real da extensão com dados sintéticos identificados; não são resultados de
medições.</sub>

## O que você ganha

| Você quer saber… | O Saturivo entrega |
| --- | --- |
| Como meu endpoint se comporta com carga controlada? | P50/P95/P99, vazão, taxa de erro, classes de status HTTP e iterações descartadas, em ciclo fechado, ciclo aberto ou rampa |
| Minha mudança deixou tudo mais lento? | Impressão digital do workload, histórico local, variação de cada indicador contra a última execução comparável e testes 3 contra 3 com incerteza |
| A CI consegue pegar uma regressão? | A linha de comando `saturivo`, com código de saída conforme o objetivo, JUnit XML, resumo em Markdown, HTML e JSON |
| É o código ou o runtime? | Detector de corridas do Go com achados ligados ao código e SARIF, benchmarks, perfis pprof, traces e linhas do tempo de goroutines e GC |
| Posso testar chamadas reais com segurança? | POST, PUT, PATCH e DELETE com cabeçalhos e corpo, desativados por padrão, confirmados a cada execução e com as credenciais no armazenamento seguro do VS Code |

## A central de controle

Ela abre em uma aba do editor e sempre mostra o **próximo passo**: definir o destino, verificar a instalação,
executar um primeiro teste e comparar. Toda ação indisponível explica o motivo, um teste em andamento mostra
o progresso com **Cancelar** a um clique, e a barra de status mantém o estado visível mesmo com a aba fechada.
A interface segue o seu tema do VS Code (inclusive alto contraste), funciona pelo teclado, respeita a
preferência de movimento reduzido e está em português, inglês e espanhol.

<details>
<summary><strong>Mais telas: testes de carga, execução ao vivo, evidências, Go e ajuda</strong></summary>

### Testes de carga — presets e estúdio de cenários com pré-visualização

![Tela de testes de carga com quatro presets limitados e o estúdio de cenários](../media/screenshots/control-center-load.png)

### Teste em andamento — progresso e Cancelar

![Cartão de execução ao vivo com progresso, tempo decorrido e o botão Cancelar](../media/screenshots/control-center-running.png)

### Evidências — histórico, inspetor e exportações

![Histórico de execuções com o status do objetivo e as ações de exportação](../media/screenshots/control-center-history.png)

### Go e runtime — diagnósticos opcionais

![Diagnóstico de Go: corridas, perfis, linha do tempo de carga, benchmarks e processos](../media/screenshots/control-center-diagnostics.png)

</details>

## Primeiros passos

**Requisitos:** VS Code 1.99 ou mais recente e o [k6](https://grafana.com/docs/k6/latest/set-up/install-k6/) no
`PATH`. O Go é opcional (corridas, benchmarks e perfis).

1. Instale o **Saturivo** pelo Visual Studio Marketplace ou pelo Open VSX.
2. Abra o ícone do Saturivo na barra de atividades. Abrir a central de controle nunca envia tráfego.
3. Informe um serviço seu em **Alterar** destino (padrão `http://127.0.0.1:8080/`).
4. Escolha **Verificar instalação**: ela encontra o k6 e o Go e valida o destino sem enviar carga.
5. Execute o teste **Smoke** e repita: a central de controle compara as duas execuções.

O guia **Primeiros passos com o Saturivo** (Ajuda → Primeiros passos) percorre o mesmo caminho dentro do VS Code.

## Testes de carga

| Preset | Modelo | O que mostra |
| --- | --- | --- |
| Smoke | 1 usuário virtual | Que o destino responde e uma primeira leitura de latência |
| Estresse | Até 20 usuários simultâneos | Como a latência cresce com contenção |
| Taxa de chegada | 25 requisições por segundo | Filas e trabalho descartado, independentemente do tempo de resposta |
| Rampa | 0 → 10 → 0 usuários em 20 s | O comportamento quando a carga muda |

No **estúdio de cenários** você ajusta qualquer um antes de executar: método, cabeçalhos, corpo, modelo,
usuários, taxa de chegada, etapas da rampa, aquecimento e resfriamento (excluídos dos percentis medidos),
orçamento de requisições e objetivo de P95. A pré-visualização mostra exatamente o que vai rodar, e
combinações inválidas são bloqueadas antes de qualquer envio.

Cada execução é limitada por `saturivo.maxVirtualUsers`, `saturivo.maxRequests` e uma duração de 5 a 120 s,
e pode ser cancelada a qualquer momento.

### Métodos de escrita, cabeçalhos e segredos

POST, PUT, PATCH e DELETE vêm desligados porque podem alterar dados. Para usá-los, ative
`saturivo.allowWriteMethods` nas configurações de **usuário** (um repositório não consegue ativar por você);
mesmo assim, cada execução pede confirmação.

Cabeçalhos com credenciais (`Authorization`, `Cookie`, chaves de API, tokens) precisam usar uma referência
a um segredo:

```text
Authorization: Bearer {{secret:API_TOKEN}}
```

Guarde o valor em **Gerenciar segredos**. Ele fica no armazenamento seguro do VS Code, é entregue ao k6 pelo
ambiente na hora de executar e nunca é gravado no script gerado, no histórico nem nos relatórios. Se um
segredo referenciado não existir, a execução para antes de enviar requisições. Os relatórios registram o nome
dos cabeçalhos e o SHA-256 e o tamanho do corpo, nunca os valores.

## Arquivos de cenário

Mantenha os workloads junto ao código em `.saturivo/scenarios/*.json`. O VS Code valida e completa esses
arquivos com o esquema JSON incluído, e chaves desconhecidas são rejeitadas em vez de ignoradas.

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

Sem `target`, o arquivo usa a configuração `saturivo.target`. Use **Novo arquivo de cenário** para começar de
um modelo, **Salvar como arquivo** no estúdio para exportar o que você montou e **Executar arquivo de
cenário** (também na barra do editor) para rodar o arquivo aberto.

## Linha de comando e CI

A mesma validação, os mesmos limites e a mesma evidência estão no comando `saturivo`, para que os cenários
versionados possam barrar um pipeline.

```sh
npx --yes github:Drako01/saturivo#v1.1.0 run .saturivo/scenarios/checkout.json \
  --junit reports/saturivo.xml --markdown reports/saturivo.md --json reports/run.json
```

| Código | Significado |
| --- | --- |
| `0` | Objetivo atingido, ou nenhum objetivo configurado |
| `1` | Objetivo não atingido |
| `2` | Inconclusivo (por exemplo, o orçamento de requisições foi atingido) |
| `3` | Uso, cenário ou segredo inválido: nada foi enviado |
| `4` | Erro de execução (k6 ausente ou falhou) |
| `130` | Cancelado |

Opções: `--target`, `--allow-remote`, `--allow-write`, `--max-vus`, `--max-requests`, `--k6`, `--json`,
`--markdown`, `--html`, `--junit`, `--baseline <run.json>` e `--language en|es|pt-br`. Hosts remotos e
métodos de escrita exigem a flag correspondente; segredos `{{secret:NOME}}` são lidos de
`SATURIVO_SECRET_NOME`. `saturivo validate <arquivo>` confere um arquivo sem executá-lo e
`saturivo --help` mostra a referência completa.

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
      - name: Subir o serviço a testar
        run: docker compose up -d api   # o seu serviço
      - name: Teste de carga
        env:
          SATURIVO_SECRET_API_TOKEN: ${{ secrets.STAGING_API_TOKEN }}
        run: >
          npx --yes github:Drako01/saturivo#v1.1.0 run .saturivo/scenarios/checkout.json
          --allow-write --junit saturivo.xml --markdown "$GITHUB_STEP_SUMMARY"
```

O arquivo JUnit funciona com qualquer visualizador de testes (GitHub, GitLab, Jenkins, Azure DevOps): objetivo
não atingido é falha e resultado inconclusivo é erro. Passe um `--json` anterior como `--baseline` para
incluir a comparação nos relatórios.

## Agentes de IA (MCP)

O Saturivo traz um servidor MCP, então agentes de IA como a Lola no ArmotuSitio IDE o usam sem nenhuma configuração. O IDE o encontra dentro da extensão instalada e passa o projeto aberto. Outros clientes MCP podem iniciá-lo com `node <pasta da extensão>/out/mcp.mjs mcp` e o projeto em `ARMOTUSITIO_PROJECT_ROOT`.

| Ferramenta | O que faz |
| --- | --- |
| `saturivo_check_scenarios` | Valida `.saturivo/scenarios/*.json` (ou um arquivo) com as regras da linha de comando e informa método, modelo, usuários virtuais, duração, objetivos, nomes de cabeçalhos e segredos, e se é preciso `--allow-remote` ou `--allow-write`. |
| `saturivo_compare_results` | Compara duas execuções salvas (`saturivo run --json` ou exportadas da central de controle): melhoria, regressão, estável ou inconclusivo, com as mudanças de p95, vazão e erros. |
| `saturivo_check_setup` | Informa se o k6 e o Go estão instalados, com suas versões. |

As três ferramentas só leem: nunca iniciam um teste de carga nem enviam requisições, e nunca devolvem valores de cabeçalhos, corpos ou segredos. Os testes de carga continuam na central de controle e na linha de comando, onde você os inicia.

## Diagnóstico de Go

Tudo usa as suas ferramentas locais do Go, roda só depois da sua confirmação e fica na sua máquina.

- **Detector de corridas:** executa `go test -race ./...` e liga cada corrida observada ao arquivo e à linha em
  Problemas; os achados podem ser exportados como SARIF. Nenhum achado significa que nenhuma corrida foi
  observada nos caminhos executados.
- **Benchmarks:** executa `go test -run ^$ -bench . -benchmem ./...`.
- **Perfil do runtime:** captura CPU, heap, goroutines, mutex, bloqueios ou um trace de um endpoint
  `net/http/pprof` em loopback (`saturivo.goProfilerOrigin`).
- **Linha do tempo de carga:** registra goroutines e contadores de GC antes, durante e depois de uma carga
  local curta.
- **Inspeção de processos:** lê memória e threads de um processo local de Node, Java ou Python no Linux.

Perfis e traces podem conter caminhos e dados internos; revise antes de compartilhar.

## Configuração

| Configuração | Padrão | Para que serve |
| --- | --- | --- |
| `saturivo.target` | `http://127.0.0.1:8080/` | URL a testar; nada é enviado até você executar um teste |
| `saturivo.allowRemoteTargets` | `false` | Permite hosts não locais (configuração de usuário; confirmada a cada execução) |
| `saturivo.allowWriteMethods` | `false` | Permite POST, PUT, PATCH e DELETE (configuração de usuário; confirmada a cada execução) |
| `saturivo.durationSeconds` | `10` | Duração dos presets, de 5 a 120 s |
| `saturivo.maxVirtualUsers` | `100` | Teto de usuários virtuais simultâneos, de 1 a 100 |
| `saturivo.maxRequests` | `10000` | Orçamento de requisições por execução, de 100 a 100000 |
| `saturivo.sloMaxP95Ms` | `0` | Objetivo de P95 para os presets; 0 desativa |
| `saturivo.historyRetention` | `100` | Execuções guardadas por workspace |
| `saturivo.language` | `auto` | `auto` (segue o VS Code), `en`, `es` ou `pt-br` |
| `saturivo.k6Path` | `k6` | Executável do k6 (configuração de máquina) |
| `saturivo.goProfilerOrigin` | `http://127.0.0.1:6060/` | Origem pprof em loopback (configuração de máquina) |

## Como ler os resultados

- **P95/P99** descrevem as requisições medidas naquela execução, não uma garantia de produção.
- **Iterações descartadas** indicam que a taxa pedida não foi sustentada; não são erros do servidor.
- **Objetivo atingido / não atingido / inconclusivo** avaliam o seu objetivo e a qualidade da evidência.
  Atingir o orçamento de requisições ou ter uma amostra muito pequena torna o resultado inconclusivo.
- **As comparações** usam execuções com a mesma impressão digital de workload. Um único par é uma observação;
  testes repetidos (três de cada lado) adicionam uma estimativa de incerteza. Veja a
  [metodologia](METHODOLOGY.md).

## Segurança e privacidade

- Nenhum tráfego, perfilamento ou processo começa sem uma ação explícita.
- Destinos em loopback por padrão; hosts remotos e métodos de escrita exigem configuração de usuário e
  confirmação.
- Redirecionamentos não são seguidos, endereços remotos privados ou de uso especial são recusados, e toda
  execução tem limites rígidos de usuários, tempo e requisições.
- As credenciais ficam no armazenamento seguro do VS Code (ou em `SATURIVO_SECRET_*` na CI) e nunca chegam a
  scripts, histórico ou relatórios. As query strings das URLs são ocultadas na interface e nos relatórios.
- Os caminhos de executáveis são configurações de máquina, então um workspace não escolhe o que é executado.
- Workspaces não confiáveis não são suportados; a central de controle roda com uma Content Security Policy estrita.
- Sem telemetria e sem envio para a nuvem.

Teste apenas serviços seus ou que você tenha autorização para testar. Veja [SECURITY.md](../SECURITY.md) e
[PRIVACY.md](../PRIVACY.md).

## Desenvolvimento

```sh
npm ci --ignore-scripts
npm run verify                    # tipos, lint, testes com cobertura, manifesto e verificações de release
npm run test:integration:k6       # k6 real contra um serviço local de teste
npm run test:integration:cli      # o comando saturivo de ponta a ponta
npm run test:integration:vscode   # Extension Host real do VS Code
npm run screenshots:readme        # gera as capturas novamente
```

O código é organizado em camadas: `src/core` (validação, adaptadores de k6 e Go, evidência), `src/ui`
(renderização da central de controle e gráficos), `src/host` (serviços e comandos do VS Code), `src/cli`
(linha de comando) e `src/i18n` (inglês, espanhol e português). Veja [ARCHITECTURE.md](../ARCHITECTURE.md),
[CONTRIBUTING.md](../CONTRIBUTING.md) e a [revisão de UX](UX_REVIEW.md).

---

<p align="center">
  <strong>Saturivo</strong> · Evidência de engenharia em vez de suposições<br>
  Desenvolvido por <strong>Alejandro Daniel Di Stefano</strong> — <a href="https://armotusitio.com.ar">ArmoTuSitio</a><br>
  <a href="../LICENSE">Licença MIT</a>
</p>
