/**
 * DSA Notebook — Canonical Stateful DSA Model & Engine
 *
 * Facade re-exporting all types, error class, engine, and mutation dispatcher
 * from `./state/*`.
 */

export * from "./state/types";
export { DsaStateError } from "./state/errors";
export { DsaStateEngine } from "./state/engine";
export { executeDsaMutation } from "./state/mutationDispatcher";
