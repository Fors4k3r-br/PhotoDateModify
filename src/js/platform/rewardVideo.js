// O plugin Android pode fechar sem resolver a promessa de recompensa.
export async function playVideo(plugin, timeoutMs = 300000) {
  const listeners = [];
  let timer, closed;
  const end = new Promise(resolve => { closed = () => resolve(null); });
  try {
    listeners.push(await plugin.addListener('onRewardedVideoAdDismissed', closed));
    listeners.push(await plugin.addListener('onRewardedVideoAdFailedToShow', closed));
    timer = setTimeout(closed, timeoutMs);
    return await Promise.race([plugin.showRewardVideoAd(), end]);
  } finally {
    clearTimeout(timer);
    await Promise.allSettled(listeners.map(handle => handle.remove()));
  }
}
