// Asks the browser for a headset. Kept apart from headset.js, so that the start page need not load the engine for it.
/** A headset without a computer: it draws no more than a tablet. */
export const standalone = /OculusBrowser|PicoBrowser|\bQuest\b|Wolvic/i.test(navigator.userAgent);
/** Whether there is a headset here. A phone in a cardboard box has no sticks to walk with. */
export async function headsetHere() {
  if (!navigator.xr || !standalone && /Android.+Mobile|iPhone|\bSilk\//.test(navigator.userAgent)) return false;
  try { return await navigator.xr.isSessionSupported('immersive-vr'); } catch { return false; }
}
