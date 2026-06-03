/**
 * Message routing topology enforcement.
 *
 * Determines which scopes each agent is allowed to read
 * based on the current phase and routing topology.
 */

import type {
  MessageScope,
  RoutingTopology,
  PhaseConfig,
  WorkshopState,
} from "../types.ts";

/**
 * Get the allowed message scopes for an agent given the current phase config.
 */
export function getAllowedScopes(
  agentName: string,
  state: WorkshopState,
): MessageScope[] {
  const config = state.phaseConfig;

  switch (config.topology) {
    case "isolated":
      // Only facilitator messages
      return ["facilitator-only"];

    case "presentation":
      // Can hear the current presenter + facilitator
      if (config.presentationOrder && config.presentationOrder.length > 0) {
        const presenter = config.presentationOrder[0];
        return [
          "facilitator-only",
          `presentation:${presenter}` as MessageScope,
        ];
      }
      return ["facilitator-only"];

    case "paired":
      // Can hear pair partner + facilitator
      if (config.pairs) {
        const pair = config.pairs.find(
          ([a, b]) => a === agentName || b === agentName,
        );
        if (pair) {
          const pairId = [...pair].sort().join("-");
          return ["facilitator-only", `pair:${pairId}` as MessageScope];
        }
      }
      return ["facilitator-only"];

    case "moderated":
      return ["facilitator-only", "moderated"];

    case "open":
      return ["facilitator-only", "open"];

    default:
      return ["facilitator-only"];
  }
}

/**
 * Get the scope an agent should use when sending a contribution.
 */
export function getContributionScope(
  agentName: string,
  state: WorkshopState,
): MessageScope {
  const config = state.phaseConfig;

  switch (config.topology) {
    case "isolated":
      return "facilitator-only";

    case "presentation":
      return `presentation:${agentName}` as MessageScope;

    case "paired":
      if (config.pairs) {
        const pair = config.pairs.find(
          ([a, b]) => a === agentName || b === agentName,
        );
        if (pair) {
          const pairId = [...pair].sort().join("-");
          return `pair:${pairId}` as MessageScope;
        }
      }
      return "facilitator-only";

    case "moderated":
      return "moderated";

    case "open":
      return "open";

    default:
      return "facilitator-only";
  }
}

/**
 * Get all unique scopes that are active for the current phase.
 * Used by the facilitator to read all messages.
 */
export function getAllActiveScopes(state: WorkshopState): MessageScope[] {
  const config = state.phaseConfig;
  const scopes: MessageScope[] = ["facilitator-only"];

  switch (config.topology) {
    case "presentation":
      if (config.presentationOrder) {
        for (const agent of config.presentationOrder) {
          scopes.push(`presentation:${agent}` as MessageScope);
        }
      }
      break;

    case "paired":
      if (config.pairs) {
        for (const pair of config.pairs) {
          const pairId = [...pair].sort().join("-");
          scopes.push(`pair:${pairId}` as MessageScope);
        }
      }
      break;

    case "moderated":
      scopes.push("moderated");
      break;

    case "open":
      scopes.push("open");
      break;
  }

  return scopes;
}
