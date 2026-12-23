# GitHub Actions pre-runner incident

## Observed repository signature

The current PR workflow is not reaching repository code.

Latest verified affected run before this note:

- workflow run: `36479956272`
- job: `109122866153`
- target: `ubuntu-latest`
- `runner_id: 0`
- empty runner name
- `steps: []`
- no job log blob
- failure about three seconds after creation

The same pre-runner shape has occurred repeatedly on this PR across many different commits. Changing application code or npm commands cannot repair a job that never receives a runner.

## Classification

Treat this as **CI infrastructure / runner-dispatch blocked** until a job obtains a non-zero runner ID and records at least the `Set up job` / checkout step.

Do not classify application tests, typecheck, Prisma validation or build as failed from a run with zero steps.

## Recovery procedure

1. Check GitHub Actions availability/account/repository Actions settings.
2. Re-run or dispatch the workflow after runner service is available.
3. Inspect the job payload.
4. Only when `runner_id` is non-zero and steps exist should repository failures be debugged from logs.
5. The first repository-level Phase 4 dependency gate is the committed `package-lock.json`; CI deliberately fails clearly if it is absent.
6. Generate the lockfile with Node 22 and npm 10.9.2 from the exact committed `package.json`, review it, commit it, then run `npm ci`.

Do not replace `npm ci` with an unlocked install to make the launch gate appear green.

## Phase 4 evidence

A runner-dispatch failure is not PASS evidence for any build check. Keep `build.lockfile_reproducible`, `build.prisma_validate`, `build.prisma_generate`, `build.typecheck`, `build.tests`, and `build.production_build` blocked until they execute successfully on the exact candidate.
