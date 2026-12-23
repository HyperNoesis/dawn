// Genesis-owned Longpipe runtime entry (vendored from sb2702/longpipe, MIT).
// Exposes the model layer PLUS the pieces upstream's public `longpipe/model`
// entry does not export (OpticalFlowNet, orientation helpers, RenderOp,
// weight loaders). Built by genesis/scripts/build-longpipe.mjs into
// vendor/longpipe/dist/longpipe-runtime.js. See VENDOR.md.
export { WebGPUBackend } from '~/model/backends/webgpu/index.ts'
export { WebGLBackend } from '~/model/backends/webgl/index.ts'
export { runBatched } from '~/model/backend.ts'
export { TierModel } from '~/model/tier_model.ts'
export { TIER_CONFIG } from '~/model/tier_config.ts'
export { OpticalFlowNet } from '~/model/networks/optical_flow_net.ts'
export { RenderOp } from '~/model/render_op.ts'
export {
  IDENTITY_ORIENTATION, isIdentity, sameOrientation, normalizeRotation,
  uprightSize, orientationUvMatrix, applyUvMatrix, tagFrameOrientation,
  frameResidualOrientation,
} from '~/model/orientation.ts'
export { loadWeightsFromBinary } from '~/utils/loadWeights.ts'
export { DEFAULT_WEIGHTS_BASE_URL } from '~/weights_url.ts'
export const LONGPIPE_VENDOR = Object.freeze({
  upstream: 'https://github.com/sb2702/longpipe',
  commit: '41c6aebf4f9b542c958c1cf97d89e83cb79445ab',
  version: '0.0.29',
  weightsRelease: 'v0.0.5',
})
