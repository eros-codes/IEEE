import { Logger } from '@nestjs/common';

/**
 * Work that must wait until a database transaction has committed: SMS, e-mail, queue jobs.
 * Inside a transaction (with its row locks held) nothing should talk to the network — a slow SMS provider would
 * hold every other buyer of the same event in line — and nothing should announce a change that may still roll
 * back ("payment done" for a payment that wasn't). Collect it here inside, run it after the commit.
 */
export class AfterCommit {
  private static readonly log = new Logger('AfterCommit');
  private readonly tasks: (() => unknown)[] = [];

  add(task: () => unknown) {
    this.tasks.push(task);
  }

  get size() {
    return this.tasks.length;
  }

  /** Runs everything once, in order; a failing task is logged and doesn't stop the others (or the request). */
  async run() {
    for (const t of this.tasks.splice(0)) {
      try {
        await t();
      } catch (e) {
        AfterCommit.log.warn(`after-commit task failed: ${(e as Error).message}`);
      }
    }
  }
}
