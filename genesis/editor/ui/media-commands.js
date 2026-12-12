// Media commands for the command bus. The rules live in media-logic.js so Node can test them.
import { CommandError } from '../core/index.js';
import { replaceAsset } from './media-logic.js';
export const mediaCommands = {
  // { assetId, newId, asset: { name, duration (ticks), w, h, kind } }
  'asset.replace'(p, cmd) {
    try { return replaceAsset(p, cmd.assetId, cmd.newId, cmd.asset); } catch (e) { throw new CommandError('REPLACE_FAILED', e.message); }
  },
};
