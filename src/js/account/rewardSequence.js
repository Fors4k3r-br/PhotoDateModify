// Um lote usa o saldo efetivo do servidor. Sem lote, o Início oferece um único vídeo.
export function adsNeeded(count, available, bonus) {
  return Math.ceil(Math.max(0, count - available) / bonus);
}

export async function rewardSequence({ count = 0, pending = false, bonus, status, valid, ask, watch, claim, notify }) {
  let completed = 0;
  const photos = count === 1 ? '1 foto' : count + ' fotos';
  const target = photos + (pending ? (count === 1 ? ' pendente' : ' pendentes') : ' no lote');
  const credits = n => n === 1 ? '1 crédito' : n + ' créditos';
  while (valid()) {
    const current = await status();
    if (!valid() || current.unlimited) return false;
    const balance = current.remainingPhotos;
    const left = adsNeeded(count, balance, bonus);
    if (count && !left) {
      const process = await ask({
        title: 'Créditos suficientes!',
        text: (completed ? 'Recompensa recebida.\n\n' : '') +
          'Você tem ' + credits(balance) + ' para ' + target + '.\nSaldo previsto após salvar tudo: ' + credits(balance - count) + '.',
        okLabel: pending ? 'Processar fotos pendentes' : 'Processar lote',
        cancelLabel: 'Voltar'
      });
      return process && valid();
    }
    const summary = target + ' · Saldo de ' + credits(balance);
    const amount = left === 1 ? '1 anúncio' : left + ' anúncios';
    const prompt = completed ? {
      title: 'Recompensa recebida!',
      text: '+' + credits(bonus) + ' · Anúncio ' + completed + ' de ' + (completed + left) +
        '\n\n' + summary + '.\n' + (left === 1 ? 'Falta ' : 'Faltam ') + amount + ' para concluir o lote.',
      okLabel: 'Próximo anúncio'
    } : {
      title: count && !balance ? 'Saldo diário esgotado' : 'Adicionar créditos',
      text: (count ? summary + '.\nPara concluir, assista a ' + amount + ' e ganhe ' + credits(left * bonus) + '.\n\n' : '') +
        'Cada anúncio de teste concluído libera ' + credits(bonus) + ' até a meia-noite de Brasília.',
      okLabel: 'Assistir ao anúncio'
    };
    if (!await ask(prompt) || !valid()) return false;
    const id = crypto.randomUUID();
    const result = await watch();
    if (!valid()) return false;
    if (!result.rewarded) {
      notify(result.diagnostic?.stage === 'reward-validation' ? 'Vídeo encerrado sem recompensa.' :
        'Anúncio indisponível. Verifique a conexão e tente novamente.', 'warn');
      return false;
    }
    await claim(id, current.quotaDate);
    if (!valid()) return false;
    completed++;
    if (!count) {
      await status();
      if (valid()) notify(credits(bonus) + ' adicionados ao saldo de teste.', 'success', 2600);
      return false;
    }
  }
  return false;
}
