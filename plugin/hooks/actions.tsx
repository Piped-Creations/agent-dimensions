import type { Elements } from 'claude-code'

// What the person can do in the pane, drawn as a line of text links: a desktop draws every Button big and gray.

/**
 * Whether actions are text links. Off, each is a small Button instead:
 * the switch to flip if a surface draws the links badly or their presses do not land.
 */
export const LINKS = true

// A link must be https to be drawn as one; the press runs the action, and nothing is opened.
const HREF = 'https://agentdimensions.com/#'

/** `on`: the action is a tab that is open, so its link is drawn bold. */
export type Action = { id: string; label: string; run: () => unknown; on?: boolean }

/** One row of actions: links in a Markdown keyed `key`, or Buttons keyed `<key>:<action id>`. */
export function actionRow(ui: Pick<Elements['terminal'], 'Box' | 'Button' | 'Markdown'>, key: string, actions: Action[], links = LINKS) {
  const { Box, Button, Markdown } = ui
  if (links) {
    return (
      <Markdown
        key={key}
        text={actions.map(a => (a.on ? '**[' + a.label + '](' + HREF + a.id + ')**' : '[' + a.label + '](' + HREF + a.id + ')')).join(' · ')}
        onLinkPress={async link => void (await actions.find(a => HREF + a.id === link.href)?.run())}
      />
    )
  }
  return (
    <Box key={key} flexDirection="row" flexWrap="wrap" columnGap={2}>
      {actions.map(a => (
        <Button key={`${key}:${a.id}`} onPress={a.run}>{a.label}</Button>
      ))}
    </Box>
  )
}
