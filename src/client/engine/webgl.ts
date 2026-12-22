export function checkWebGLSupport(): { supported: boolean; reason?: string } {
  try {
    const canvas = document.createElement('canvas');
    if (canvas.getContext('webgl2') || canvas.getContext('webgl')) return { supported: true };
    return { supported: false, reason: 'WebGL is unavailable in this browser or hardware profile.' };
  } catch {
    return { supported: false, reason: 'Unable to initialize graphics context.' };
  }
}
