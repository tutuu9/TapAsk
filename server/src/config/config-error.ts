/**
 * Startup configuration problem. Messages name variables and fields only and
 * never include their values, so the error is safe to print.
 */
export class ConfigError extends Error {
  constructor(readonly problems: readonly string[]) {
    super(`Invalid configuration:\n- ${problems.join('\n- ')}`);
    this.name = 'ConfigError';
  }
}
