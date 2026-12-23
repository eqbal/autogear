export type Gear = 'plan' | 'debug' | 'review' | 'code' | 'parallel'

/** Why autogear is not shifting; null while it is. */
export type Pause = 'off' | 'effort' | 'env' | null

/** A pause as the person sees it; 'model' is an older model, which autogear leaves alone. */
export type ShownPause = Pause | 'model'

/** The model and effort the session runs at when autogear leaves it alone. */
export type Seen = { model: string; effort: string } | null

/** What the main chat last ran at; gear is null before the first shift. */
export type Last = { gear: Gear | null; effort: string }

/** Kept through a reload of the plugin, gone when the session ends. */
export type Car = { gear: Gear; pause: Pause; seen: Seen; last: Last | null }

/** What the row under the prompt shows. */
export type View = {
  gear: Gear | null
  model: string
  pause: ShownPause
  agents: { id: string; model: string; effort?: string }[]
}

declare module 'claude-code' {
  interface PluginComponents {
    autogear: { shift: { text: string; data?: { gear: Gear } } }
  }
  interface PluginState {
    autogear: { car: Car; view: View }
  }
}
