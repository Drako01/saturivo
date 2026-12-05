# Run your first test

The smoke test uses one virtual user for the configured duration. When it finishes, the Control
Center shows:

- P95 latency, throughput, error rate and request count
- the latency distribution and responses by HTTP status
- what to do next: repeat the run to get a baseline, then compare

Every run is bounded by `saturivo.maxVirtualUsers` and `saturivo.maxRequests`, and you can cancel
it at any time.
