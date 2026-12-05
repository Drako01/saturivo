# UX review — Saturivo 1.0.0

A review of the Control Center, commands and reports against Jakob Nielsen's ten usability heuristics,
done on the code and on the real renderer in a browser with VS Code theme colors. It does not replace testing
with users or a screen-reader session (see [STATUS.md](../STATUS.md)).

Severity: **high** blocks or confuses a task; **medium** slows it down or makes it unclear; **low** is polish.

## Findings

| # | Heuristic | Problem found in 0.4.1 | Severity | Status |
| --- | --- | --- | --- | --- |
| 1 | 1. Visibility of system status | A running test gave no progress, no remaining time and no state outside the panel. | High | Fixed: live card with determinate progress and phase, status-bar item with progress and Cancel |
| 2 | 3. User control and freedom | Cancel was a regular button among the rest and was hidden in some views. | High | Fixed: Cancel lives on the live card, in the status bar tooltip and in the view title; nothing blocks it |
| 3 | 5. Error prevention | Buttons looked available without k6, without a valid target or while another task ran. | High | Fixed: each action is disabled with its reason as a tooltip, as visually hidden text and as a note on the section |
| 4 | 10. Help and documentation | Nothing said where to start; the setup check was easy to miss. | High | Fixed: guided next step with four stages, a VS Code walkthrough and a Help tab with setup checks, shortcuts and safety |
| 5 | 8. Aesthetic and minimalist design | Every action had the same weight; one chart for all the evidence. | High | Fixed: one primary action per page (tested), presets as cards, KPIs with deltas, latency, status and trend charts |
| 6 | 2. Match with the real world | Results showed numbers without telling whether they were better or worse than before. | Medium | Fixed: every KPI shows its change and the word "better" or "worse", not only color |
| 7 | 9. Recognize, diagnose and recover from errors | Errors were plain text with no way out. | Medium | Fixed: notifications offer the action that fixes the cause (manage secrets, check setup, open settings, trust workspace) and the log |
| 8 | 7. Flexibility and efficiency | The language followed VS Code only; workloads could not be reused outside the panel. | Medium | Fixed: language selector, scenario files with validation and completion, run from the editor title, CLI for CI |
| 9 | 6. Recognition rather than recall | Custom scenarios had to be retyped; presets could not be adapted. | Medium | Fixed: "Customize" loads a preset into the studio; the studio remembers the draft; scenarios can be saved as files |
| 10 | 4. Consistency and standards | Icons were missing on commands; charts in the panel and exports looked different. | Medium | Fixed: codicons on commands, one chart module shared by the panel and the HTML report |
| 11 | 1. Visibility of system status | A full page re-render on each change could lose focus and scroll. | Medium | Fixed: the host sends only changed regions; the client restores focus and keeps form edits |
| 12 | 5. Error prevention | Write methods would be dangerous if a repository could enable them. | High | Prevented by design: user-level setting, confirmation on every run, credentials only as secret references |
| 13 | 1. Visibility of system status | The live view shows elapsed time and phase, not metrics while k6 runs. | Low | Kept: k6 reports metrics at the end; streaming partial numbers would invite conclusions from incomplete samples |

## Design principles

1. **One recommended step.** The card at the top says what to do now and is the only place with a primary
   button; the four stages show where the project is.
2. **Explain what is missing.** An unavailable action says why. A section whose actions are all blocked for the
   same reason shows that reason once.
3. **Cancel is never blocked.**
4. **The theme leads.** Surfaces and text come from the VS Code theme; Saturivo's teal and orange accent data and
   state. State is never conveyed by color alone, and high-contrast and forced-colors modes are supported.
5. **Every chart has its numbers.** Charts carry a title per mark and a table with the exact values.
6. **Quiet motion.** Animation only signals activity and stops when the system asks for reduced motion.

Availability rules live in `src/ui/control-center-model.ts`, separate from rendering, with their own tests.
Commands still validate on their own.

## How it is verified

- Unit tests for the availability model, the next step, region rendering, escaping and the single-primary rule.
- Browser checks in Chromium on the real page: keyboard navigation of tabs, studio validation and presets,
  history inspector focus and actions, and the live card with Cancel (`npm run screenshots:readme -- --verify-only`).
- A real VS Code Extension Host test registers every contributed command and runs and cancels a load test.
