import { accountStore, demo } from './environment.js';
import { exportQuota, syncQuota } from './quota.js';
import { showFreeRewardedAd, hasRequiredPrivacyOptions, showAdMobPrivacyOptions } from '../platform/admobFree.js';
import { exchange, getStatus, claimDemo } from './api.js';
import { saveSession, readSession, clearSession } from './storage.js';
import { showGoogleButton, signInAndroid, signOutAndroid } from './google.js';

function showBalance(node, result) {
  const heading = document.createElement('strong');
  heading.textContent = result.unlimited ? 'Conta Pro · Fotos ilimitadas' : 'Conta Free';
  node.replaceChildren(heading);
  if (result.unlimited) return;
  const details = document.createElement('dl');
  const add = (label, value) => {
    const term = document.createElement('dt');
    const data = document.createElement('dd');
    term.textContent = label;
    data.textContent = value;
    details.append(term, data);
  };
  const photos = n => n === 1 ? '1 foto' : n + ' fotos';
  add('Cota diária', photos(result.baseDailyLimit ?? result.dailyLimit - result.bonusPhotos));
  add('Créditos adicionais', photos(result.bonusPhotos));
  add('Fotos utilizadas', photos(result.usedPhotos ?? result.dailyLimit - result.remainingPhotos - (result.reservedPhotos || 0)));
  if (result.reservedPhotos) add('Em processamento', photos(result.reservedPhotos));
  add('Saldo disponível', result.remainingPhotos + ' de ' + result.dailyLimit + ' fotos');
  add('Renovação', 'À meia-noite (Brasília)');
  node.append(details);
}

export function mountAccount({ android, free, confirmDialog, toast }) {
  const el = id => document.getElementById(id);
  const login = el('accountLogin'), logout = el('accountLogout'), refresh = el('accountRefresh');
  const button = el('googleButton'), profile = el('accountProfile'), balance = el('accountBalance');
  const message = el('accountMessage'), mode = el('accountMode');
  if (!android) login.textContent = 'Conectar conta Google';
  const channel = typeof BroadcastChannel === 'function' ? new BroadcastChannel(accountStore) : null;
  let session = null, busy = false, transient = false, generation = 0, timer, lastSync = 0;

  const enabled = demo && android && free;
  const add = el('addCredits'), privacy = el('adPrivacy');
  el('demoLabel').hidden = !enabled;
  let eligible = false, playing = false;
  privacy.onclick = async () => {
    try { await showAdMobPrivacyOptions(); }
    catch { toast('Não foi possível abrir as opções de privacidade.', 'error'); }
    render();
  };
  add.onclick = () => earn();
  async function earn(title = 'Adicionar créditos') {
    if (!enabled || playing || !session) return false;
    playing = true;
    const current = session;
    const valid = () => current === session && current.expires > Date.now();
    render();
    try {
      const status = await syncQuota(current);
      if (!valid() || status.unlimited) {
        await sync();
        return false;
      }
      const accepted = await confirmDialog({ title, okLabel:'Assistir ao vídeo',
        text:'Conclua um anúncio de teste para ganhar 10 fotos no saldo de demonstração. Os créditos expiram à meia-noite de Brasília.' });
      if (!accepted || !valid()) return false;
      const id = crypto.randomUUID();
      const result = await showFreeRewardedAd();
      if (!valid()) return false;
      if (!result.rewarded) {
        toast(result.diagnostic?.stage === 'reward-validation' ? 'Vídeo encerrado sem recompensa.' :
          'Anúncio indisponível. Verifique a conexão e tente novamente.', 'warn');
        return false;
      }
      await claimDemo(current, id, status.quotaDate);
      if (!valid()) return false;
      await sync();
      if (!valid()) return false;
      toast('10 créditos adicionados ao saldo de teste.', 'success', 2600);
      return true;
    } catch {
      if (valid()) toast('Confira o saldo em Minha conta. Não foi possível confirmar os créditos.', 'warn');
      return false;
    } finally {
      playing = false;
      render();
    }
  }

  function render(note = '') {
    if (!session) eligible = false;
    add.hidden = !enabled || !session || !eligible;
    add.disabled = logout.disabled = privacy.disabled = playing;
    privacy.hidden = !enabled || !hasRequiredPrivacyOptions();
    profile.textContent = session ? [session.name, session.email].filter(Boolean).join(' · ') : 'Entre para consultar sua licença e seus créditos em outros dispositivos.';
    message.textContent = [note, transient && session ? 'Sessão temporária. Ao fechar ou recarregar, entre novamente.' : ''].filter(Boolean).join(' ');
    login.hidden = !!session;
    login.disabled = refresh.disabled = busy || playing;
    logout.hidden = refresh.hidden = !session;
    button.hidden = !!session || busy || !button.childElementCount;
    if (!session) balance.textContent = '';
    mode.textContent = !android ? 'Neste dispositivo, o uso da versão web é ilimitado durante os testes.'
      : !free ? 'APK Pro · Uso ilimitado neste aparelho.'
      : session ? 'APK Free · A exportação usa a licença e o saldo da conta. É preciso estar online.'
      : 'APK Free · Entre com Google e conecte-se à internet para exportar fotos.';
  }

  function schedule() {
    clearTimeout(timer);
    if (!session) return;
    const remaining = session.expires - Date.now();
    if (remaining <= 0) return void leave(true);
    timer = setTimeout(schedule, Math.min(remaining, 86400000));
  }

  async function leave(expired = false) {
    const run = ++generation;
    clearTimeout(timer);
    session = null;
    transient = false;
    busy = true;
    button.replaceChildren();
    if (!android) {
      login.textContent = 'Conectar conta Google';
      login.classList.remove('account-retry');
    }
    render('Encerrando sessão…');
    let note = expired ? 'Sessão expirada. Entre novamente.' : 'Você saiu neste dispositivo.';
    try {
      await clearSession();
      channel?.postMessage('changed');
    } catch {
      note = 'Não foi possível apagar a sessão salva. Limpe os dados do aplicativo ou site antes de compartilhar este dispositivo.';
    }
    if (android) {
      try { await signOutAndroid(); } catch { note += ' O seletor Google pode lembrar a última conta.'; }
    } else window.google?.accounts?.id?.disableAutoSelect?.();
    if (run !== generation) return;
    busy = false;
    render(note);
  }

  async function sync() {
    if (!session || busy) return;
    const run = generation;
    busy = true;
    balance.textContent = '';
    render('Consultando a conta…');
    try {
      const result = await (android && free ? syncQuota(session) : getStatus(session));
      if (run !== generation) return;
      lastSync = Date.now();
      eligible = !result.unlimited;
      showBalance(balance, result);
      busy = false;
      render();
    } catch (error) {
      if (run !== generation) return;
      if ([401, 404].includes(error.status)) return leave(true);
      busy = false;
      render(error.code === 'UPDATE_API' ? error.message : 'Saldo indisponível. Verifique sua conexão e toque em Atualizar.');
    }
  }

  async function connect(token) {
    if (session || busy) return;
    const run = ++generation;
    busy = true;
    render('Entrando…');
    try {
      const credential = android ? (await signInAndroid()).idToken : token;
      if (run !== generation) return;
      const next = await exchange(credential);
      if (run !== generation) return;
      transient = false;
      try { await saveSession(next); channel?.postMessage('changed'); }
      catch { transient = true; }
      if (run !== generation) return;
      session = next;
      button.replaceChildren();
      busy = false;
      schedule();
      await sync();
    } catch (error) {
      if (run !== generation) return;
      busy = false;
      render(error.code === 'CANCELLED' ? 'Login cancelado.' : error.status === 401 ?
        'O Google não confirmou o login. Entre novamente.' : 'Não foi possível entrar. Confira a conexão e tente novamente.');
    }
  }

  async function restore() {
    const run = ++generation;
    clearTimeout(timer);
    session = null;
    transient = false;
    busy = true;
    render('Verificando sessão…');
    try {
      const saved = await readSession();
      if (run !== generation) return;
      session = saved;
      busy = false;
      if (!session) return render();
      if (!(session.expires > Date.now())) return leave(true);
      schedule();
      await sync();
    } catch {
      if (run !== generation) return;
      busy = false;
      render('Não foi possível recuperar a sessão salva.');
    }
  }

  login.onclick = async () => {
    if (android) return connect();
    const run = generation;
    busy = true;
    render('Carregando o botão do Google…');
    let note = '';
    try { await showGoogleButton(button, connect); }
    catch { note = 'Google indisponível. Confira sua conexão e tente novamente.'; }
    if (run !== generation) return;
    busy = false;
    render(note);
    if (!note) {
      button.hidden = false;
      login.textContent = 'Recarregar botão do Google';
      login.classList.add('account-retry');
    }
  };
  logout.onclick = () => leave();
  refresh.onclick = sync;
  if (channel) channel.onmessage = restore;
  window.addEventListener('online', sync);
  function resume() {
    if (session && !document.hidden && (Date.now() >= session.expires || Date.now() - lastSync > 60000)) sync();
  }
  document.addEventListener('visibilitychange', resume);
  new MutationObserver(() => {
    if (!el('homeSection').hidden && session) sync();
  }).observe(el('homeSection'), { attributes: true, attributeFilter: ['hidden'] });
  const ready = restore();
  return {
    sync, earn,
    get canEarn() { return enabled && !!session && eligible; },
    get playing() { return playing; },
    async preview() {
      await ready;
      const current = session;
      if (!current) return null;
      const result = await getStatus(current);
      return current === session ? result : null;
    },
    async authorize() {
      await ready;
      if (!session) throw new Error('Entre com Google em Início → Minha conta para exportar.');
      const run = generation;
      const current = session;
      try {
        const status = await syncQuota(current);
        if (run !== generation) throw new Error();
        eligible = !status.unlimited;
        return exportQuota(current, status, () => run === generation && session === current);
      } catch (error) {
        if (error.status === 401 && run === generation) {
          await leave(true);
          throw new Error('Sessão expirada. Entre novamente em Minha conta.');
        }
        throw new Error('Não foi possível consultar a cota. Verifique a conexão e atualize Minha conta.');
      }
    }
  };
}
