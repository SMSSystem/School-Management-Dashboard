// Types for stripRulesLogic.mjs, so the TypeScript tests can import it.

export const DEPLOY_RULES_MAX_BYTES: number;
export function stripRuleComments(text: string): string;
export function shortenRuleNames(text: string): {
  text: string;
  names: Record<string, string>;
};
export function deployRulesText(source: string): string;
