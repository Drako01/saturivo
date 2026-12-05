# Check your setup

Saturivo drives [Grafana k6](https://grafana.com/docs/k6/latest/set-up/install-k6/) and, for Go
diagnostics, the Go toolchain. The check runs `k6 version` and `go version` only; it sends no load.

If k6 is not on your `PATH`, set `saturivo.k6Path` in your user settings.
