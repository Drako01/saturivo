# Keep scenarios in the repository

Scenario files live in `.saturivo/scenarios/*.json`. The editor validates them and completes keys.

```json
{
  "version": 1,
  "name": "Checkout",
  "durationSeconds": 30,
  "virtualUsers": 10,
  "slo": { "maxP95Ms": 300, "maxErrorPercent": 1 }
}
```

Run the same file in CI:

```sh
npx saturivo run .saturivo/scenarios/checkout.json --junit results.xml
```
