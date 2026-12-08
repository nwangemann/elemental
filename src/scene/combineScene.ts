// Combine mode's scene parts as one module, so they load as one chunk the first time Combine
// opens (ADR 20): a chunk each cost a second request and a few hundred bytes of imports.
export { default as Orbs } from './Orbs.tsx';
export { default as Suggestions } from './Suggestions.tsx';
