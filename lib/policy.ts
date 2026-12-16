const IRREVERSIBLE = new Set(['send_email', 'publish_content', 'change_budget']);

export function requiresHumanApproval(actionType: string): boolean {
  return IRREVERSIBLE.has(actionType);
}