// The panel <-> worker contract, declared once: src/panel.tsx and src/worker.ts both read it.
import type { UsageResult } from './model'

export {}

declare module 'orca' {
  interface PluginRequests {
    /** Every number the panel draws, from one worker round trip. */
    'usage.get': { output: UsageResult }
    /** Validates the credentials against the site, then stores them in orca.secrets. */
    'usage.saveCredentials': {
      input: { username: string; password: string }
      output: UsageResult
    }
    /** Deletes the stored username/password and asks for them again. */
    'usage.clearCredentials': { output: UsageResult }
  }
}
