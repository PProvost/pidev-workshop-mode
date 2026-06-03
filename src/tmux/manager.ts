/**
 * tmux pane manager for workshop agents.
 *
 * Layout: The facilitator occupies the left pane (full height).
 * Agents tile in a grid on the right side.
 *
 * ┌──────────────────┬──────────────┬──────────────┐
 * │                  │   Agent A    │   Agent B    │
 * │   Facilitator    ├──────────────┼──────────────┤
 * │   (user pane)    │   Agent C    │   Agent D    │
 * │                  │              │              │
 * └──────────────────┴──────────────┴──────────────┘
 */

import { execSync } from "node:child_process";
import { isInsideTmux, getCurrentPaneId } from "./detect.ts";

export interface AgentPane {
  agentName: string;
  paneId: string;
}

export class TmuxManager {
  private facilitatorPaneId: string;
  private agentPanes: AgentPane[] = [];
  /** The first agent's pane — used as the target for subsequent splits */
  private rightPaneId: string | null = null;

  constructor() {
    const paneId = getCurrentPaneId();
    if (!paneId) {
      throw new Error("TmuxManager requires running inside tmux");
    }
    this.facilitatorPaneId = paneId;
  }

  /**
   * Spawn an agent in a new pane on the right side.
   *
   * The first agent creates a horizontal split from the facilitator pane.
   * Subsequent agents split within the right region and re-tile.
   */
  spawnAgentPane(agentName: string, command: string): string {
    const escaped = command.replace(/'/g, "'\\''");

    let paneId: string;

    if (!this.rightPaneId) {
      // First agent: split the facilitator pane horizontally (left/right).
      // -h = horizontal split (new pane to the right)
      // -l 60% = give the right side 60% of the width
      paneId = execSync(
        `tmux split-window -h -l 60% -t ${this.facilitatorPaneId} -P -F "#{pane_id}" '${escaped}'`,
      )
        .toString()
        .trim();
      this.rightPaneId = paneId;
    } else {
      // Subsequent agents: split within the right region
      paneId = execSync(
        `tmux split-window -t ${this.rightPaneId} -P -F "#{pane_id}" '${escaped}'`,
      )
        .toString()
        .trim();
    }

    this.agentPanes.push({ agentName, paneId });

    // Lock the pane title immediately (before pi can set its own),
    // then set our title (select-pane -T is a tmux command, not
    // blocked by allow-rename which only blocks escape sequences)
    try {
      execSync(`tmux set-option -p -t ${paneId} allow-rename off`);
      execSync(`tmux select-pane -t ${paneId} -T ${JSON.stringify(agentName)}`);
    } catch { /* best effort */ }

    // Re-tile all agent panes
    this.retileAgentPanes();

    // Enable pane border labels on the window (once)
    if (this.agentPanes.length === 1) {
      try {
        const windowId = execSync(
          `tmux display-message -p -t ${this.facilitatorPaneId} "#{window_id}"`,
        ).toString().trim();
        // Show pane titles at the top of each pane border
        execSync(`tmux set-option -t ${windowId} pane-border-status top`);
        execSync(`tmux set-option -t ${windowId} pane-border-format "#{?pane_title,#{pane_title},}"`);
        // Also label the facilitator pane
        execSync(`tmux select-pane -t ${this.facilitatorPaneId} -T "Facilitator"`);
      } catch { /* best effort */ }
    }

    // Keep focus on the facilitator pane
    try {
      execSync(`tmux select-pane -t ${this.facilitatorPaneId}`);
    } catch { /* best effort */ }

    return paneId;
  }

  /**
   * Re-tile the agent panes. After adding a pane, tmux's default split
   * creates uneven divisions. We select a tiled layout scoped to the
   * window, then the facilitator pane size is preserved because we
   * resize it back.
   */
  private retileAgentPanes(): void {
    if (this.agentPanes.length <= 1) return;

    try {
      // Apply tiled layout to the whole window, then resize facilitator back
      const windowId = execSync(
        `tmux display-message -p -t ${this.facilitatorPaneId} "#{window_id}"`,
      ).toString().trim();
      execSync(`tmux select-layout -t ${windowId} main-vertical`);

      // Set the facilitator pane (main pane) width to ~40%
      const windowWidth = parseInt(
        execSync(`tmux display-message -p -t ${windowId} "#{window_width}"`).toString().trim(),
        10,
      );
      const facilitatorWidth = Math.floor(windowWidth * 0.4);
      execSync(`tmux resize-pane -t ${this.facilitatorPaneId} -x ${facilitatorWidth}`);
    } catch (err) {
      // Layout adjustments are best-effort
      console.error("[tmux-manager] Layout adjustment failed:", err);
    }
  }

  /**
   * Kill all agent panes.
   */
  killAllAgents(): void {
    for (const agent of this.agentPanes) {
      try {
        execSync(`tmux kill-pane -t ${agent.paneId}`);
      } catch {
        // Pane may already be closed
      }
    }
    this.agentPanes = [];
    this.rightPaneId = null;
  }

  /**
   * Kill a specific agent pane.
   */
  killAgent(agentName: string): void {
    const idx = this.agentPanes.findIndex((a) => a.agentName === agentName);
    if (idx === -1) return;

    const agent = this.agentPanes[idx];
    try {
      execSync(`tmux kill-pane -t ${agent.paneId}`);
    } catch { /* already closed */ }
    this.agentPanes.splice(idx, 1);

    // Update rightPaneId if needed
    if (agent.paneId === this.rightPaneId) {
      this.rightPaneId = this.agentPanes.length > 0 ? this.agentPanes[0].paneId : null;
    }
  }

  /**
   * Check which agent panes are still alive.
   */
  getAliveAgents(): string[] {
    const alive: string[] = [];
    for (const agent of this.agentPanes) {
      try {
        execSync(`tmux has-session -t ${agent.paneId} 2>/dev/null`);
        alive.push(agent.agentName);
      } catch {
        // Pane is gone
      }
    }
    return alive;
  }

  /**
   * Get info about all agent panes.
   */
  getAgentPanes(): AgentPane[] {
    return [...this.agentPanes];
  }

  /**
   * Get the number of spawned agents.
   */
  get agentCount(): number {
    return this.agentPanes.length;
  }
}
