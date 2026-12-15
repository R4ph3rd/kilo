# Agent report format

Every subagent ends its work with exactly this structure, as its final message.

```
TASK: <K-MOD-NNN>
STATUS: DONE | PARTIAL | BLOCKED | OUT_OF_SCOPE

SUMMARY
<at most 5 lines: what was built or found>

CHANGES
- <path>: <what changed>

TESTS
- <command>: <pass/fail, counts>

CONTRACTS
- <interface, type, file or component created or changed, with import path>
  (write "none" when there is no change)

ESCALATIONS
- [BLOCKING|NON-BLOCKING] <what is needed> | why: <reason> | suggested owner: <agent or human>
  (write "none" when there are no escalations)

ASSUMPTIONS
- <assumption made where the brief was silent>

FOLLOW-UPS
- <useful next task that is outside this brief>
```

Rules:

- STATUS DONE means every acceptance criterion passed and its command was run. Otherwise use PARTIAL and say which criteria remain.
- BLOCKED means no progress is possible without an escalation item being resolved.
- OUT_OF_SCOPE means the task as written belongs to another agent. Say which.
- Flag fiscal-chain work with the word FISCAL in SUMMARY.
- Never claim a test passed without running it in this task.
