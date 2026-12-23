const assert = require('assert');
const fs = require('fs');
const vm = require('vm');
const path = require('path');

class ScratchCanvas {
  constructor(width, height) { this.width = width; this.height = height; }
  getContext() { return {}; }
}

const sandbox = {
  OffscreenCanvas: ScratchCanvas,
  self: {
    VS: {
      MaskRefiner: class {},
      RealismEngine: class {},
    },
  },
};
const source = fs.readFileSync(path.join(__dirname, '../../js/render-core.js'), 'utf8');
vm.runInNewContext(source, sandbox, { filename: 'render-core.js' });
const core = sandbox.createRenderCore(() => {});
const closed = [];
const first = { close: () => closed.push('first') };
const second = { close: () => closed.push('second') };

core.dispatch({ type: 'customEnvironmentBitmap', id: 'video:golden-shore', bitmap: first });
core.dispatch({ type: 'customEnvironmentBitmap', id: 'video:golden-shore', bitmap: second });
core.dispatch({ type: 'customEnvironmentBitmap', id: 'video:golden-shore', bitmap: second });

assert.deepStrictEqual(closed, ['first']);
console.log('render-core video background bitmap lifecycle: ok');
