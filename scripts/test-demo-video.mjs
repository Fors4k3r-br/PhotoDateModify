import assert from 'node:assert/strict';
import { playVideo } from '../src/js/platform/rewardVideo.js';
for (const event of ['reward','Dismissed','FailedToShow','timeout','error']) {
  const listeners = new Map();
  const plugin = {
    async addListener(name, fn) {
      listeners.set(name,fn);
      return {remove: async () => listeners.delete(name)};
    },
    async showRewardVideoAd() {
      if (event === 'reward') return {type:'test', amount:1};
      if (event === 'error') throw Error('SDK');
      if (event !== 'timeout') listeners.get('onRewardedVideoAd' + event)();
      return new Promise(() => {});
    }
  };
  if (event === 'error') await assert.rejects(playVideo(plugin,20),/SDK/);
  else assert.deepEqual(await playVideo(plugin,20),event === 'reward' ? {type:'test',amount:1} : null);
  assert.equal(listeners.size,0);
}
console.log('OK: recompensa, fechamento, falhas, tempo esgotado e remoção de listeners.');
