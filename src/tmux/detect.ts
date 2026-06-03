/**
 * tmux detection utilities.
 */

import { execSync } from "node:child_process";

/**
 * Check if we're running inside a tmux session.
 */
export function isInsideTmux(): boolean {
  return !!process.env.TMUX;
}

/**
 * Get the current tmux session name.
 */
export function getCurrentSessionName(): string | null {
  if (!isInsideTmux()) return null;
  try {
    return execSync('tmux display-message -p "#{session_name}"')
      .toString()
      .trim();
  } catch {
    return null;
  }
}

/**
 * Get the current tmux pane ID (the facilitator's pane).
 */
export function getCurrentPaneId(): string | null {
  if (!isInsideTmux()) return null;
  try {
    return execSync('tmux display-message -p "#{pane_id}"')
      .toString()
      .trim();
  } catch {
    return null;
  }
}
