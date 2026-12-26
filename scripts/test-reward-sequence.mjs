import assert from 'node:assert/strict';
import { adsNeeded, rewardSequence } from '../src/js/account/rewardSequence.js';

assert.deepEqual([0,1,10,11,31].map(n => adsNeeded(n,0,10)), [0,1,1,2,4]);
assert.equal(adsNeeded(31,12,10),2);
async function simulate(count, available, responses, overrides={}) {
  const prompts=[], ids=new Set();
  let watches=0;
  const process = await rewardSequence({
    count, pending:true, bonus:10,
    valid:()=>true, notify:()=>{},
    status:async()=>({remainingPhotos:available,quotaDate:'today'}),
    ask:async prompt=>{prompts.push(prompt);return responses.shift() ?? false;},
    watch:async()=>{watches++;return {rewarded:true};},
    claim:async(id,date)=>{
      assert.equal(date,'today');
      assert.ok(!ids.has(id));
      ids.add(id);
      available+=10;
    },
    ...overrides
  });
  return {process,available,prompts,watches};
}
const batch=await simulate(31,0,[true,true,true,true,true]);
assert.equal(batch.process,true);
assert.equal(batch.watches,4);
assert.equal(batch.available,40);
assert.match(batch.prompts[0].text,/4 anúncios/);
assert.match(batch.prompts[4].text,/9 créditos/);
for(let i=1;i<4;i++) assert.equal(batch.prompts[i].okLabel,'Próximo anúncio');
const stopped=await simulate(31,0,[true,false]);
assert.equal(stopped.available,10);
assert.equal(stopped.process,false);
assert.equal(stopped.watches,1);
assert.equal((await simulate(31,31,[false])).watches,0);
assert.equal((await simulate(0,0,[true,true])).watches,1);
assert.equal((await simulate(31,0,[true],{watch:async()=>({rewarded:false})})).available,0);
assert.equal((await simulate(31,0,[true],{status:async()=>({unlimited:true})})).watches,0);
let reads=0;
const changed=await simulate(31,0,[true,false],{status:async()=>({remainingPhotos:reads++ ? 35 : 0,quotaDate:'today'})});
assert.equal(changed.prompts[1].cancelLabel,'Voltar');
assert.equal(changed.process,false);
assert.equal(changed.watches,1);
console.log('OK: anúncios por lote, atualização remota, saldo suficiente, cancelamento, Início e Pro.');
