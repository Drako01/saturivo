# Choose what to test

Saturivo tests one HTTP URL at a time. The default is `http://127.0.0.1:8080/`.

- Loopback addresses (`localhost`, `127.0.0.1`, `[::1]`) work out of the box.
- Remote hosts need `saturivo.allowRemoteTargets` and a confirmation on every run.
- Query strings are masked in the Control Center and in reports.
