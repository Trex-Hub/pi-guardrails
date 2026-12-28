---
"@aliou/pi-guardrails": minor
---

Add a `shellTools` setting for tools besides `bash` and `powershell` that run bash commands. Their commands now get the same policy, path access, permission gate and away mode checks as `bash`, including the folder the command runs in. `job_start` is included by default.
