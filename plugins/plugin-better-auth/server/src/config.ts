export interface Config {
  table_prefix?: string;
  /**
   * One-time migration from the `users-permissions` plugin. While `enabled` is
   * true the boot guard that forbids running alongside `users-permissions` is
   * relaxed, and the migration runs once at bootstrap. Set `dryRun` to report
   * what would happen without writing anything.
   */
  migration?: {
    enabled?: boolean;
    dryRun?: boolean;
  };
  contentApi?: {
    /**
     * Whether a Content API request may renew the Better Auth session. When it
     * does, the renewed cookie (and `set-auth-token` for bearer clients) is sent
     * back on the Content API response. Set to `false` when the Content API is
     * mostly called from a server that does not forward `Set-Cookie` to the
     * browser (SSR, BFF, proxy): sessions are then only renewed by
     * `GET /api/auth/get-session`. Defaults to `true`.
     */
    refreshSession?: boolean;
  };
}

const config: {
  default: Config;
  validator: (config: Config) => void;
} = {
  default: {
    table_prefix: "ba_",
    migration: {
      enabled: false,
      dryRun: false,
    },
    contentApi: {
      refreshSession: true,
    },
  },
  validator(config) {
    if (
      config.contentApi?.refreshSession !== undefined &&
      typeof config.contentApi.refreshSession !== "boolean"
    ) {
      throw new Error("contentApi.refreshSession must be a boolean");
    }

    if (config.table_prefix === undefined) return;

    if (
      typeof config.table_prefix !== "string" ||
      config.table_prefix.length === 0
    ) {
      throw new Error("table_prefix must be a non-empty string");
    }

    if (!/^[a-z][a-z0-9]*(_[a-z0-9]+)*_$/.test(config.table_prefix)) {
      throw new Error(
        'table_prefix must be snake_case and end with an underscore (e.g. "ba_")',
      );
    }
  },
};

export default config;
