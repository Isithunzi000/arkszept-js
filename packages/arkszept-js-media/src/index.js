// Package entry point: the whole public surface of arkszept-js-media.
// Self-contained by design — the core modules it builds on (wire, vos,
// webm, host profile) are bundled copies, re-exported here alongside the
// codec adapters, so both consumption styles work:
//     import { createWebVosAdapter } from "arkszept-js-media";
//     import { arkadiaProfile } from "arkszept-js-media/src/profile.js";
// Export names are collision-free across modules (checked 2026-12-18).
export * from "./wire.js";
export * from "./vos.js";
export * from "./webm.js";
export * from "./profile.js";
export * from "./arkszept_audio.js";
export * from "./arkszept_audio_worklet.js";
export * from "./vos_wasm.js";
export * from "./avif_wasm.js";
export { default as createArkszeptCodec2 } from "./arkszept_codec2.js";
export { default as createArkszeptOpus } from "./arkszept_opus.js";
export { default as createAvifEnc } from "./avif_enc.js";
