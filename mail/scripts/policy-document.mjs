import {settings} from './settings.mjs';
export const RULE_PRECEDENCE=Object.freeze(['O1','O2','O3','O7','O6','O5','O4']);

export function policyDocument(config,rules,precedence){
  // Marking as read never archives, so switching it must not make a waiting review or its history stale.
  const {mark_matches_read:_,...cleanup}=settings(config);
  return {settings:cleanup,rules,precedence,accountSecurity:2,tunedNotices:1};
}
