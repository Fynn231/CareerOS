/**
 * Public surface of the intelligence workstream (docs/intel-contract.md). Astra's adapter in app/workspace/_intel is the only
 * place new UI should import from. Everything here is pure and in-process; nothing authorizes sending or submitting.
 */
export * from './contract';
export { evaluateRelease, validateReviewRecord } from './gates/evaluate-release';
export { reviewPackageDigest } from './gates/package-digest';
export { rankOpportunities } from './ranking/rank-opportunities';
export { conversionFunnel } from './analytics/conversion-funnel';
export { scoreWriting } from './writing/score-writing';
export { checkNetworkingDraft } from './networking/check-networking-draft';
export { buildInterviewPrep } from './interview/build-interview-prep';
export { intelRegistry, runIntel, offlineIntelProviders, offlineDeterministicProvider } from './provider';
