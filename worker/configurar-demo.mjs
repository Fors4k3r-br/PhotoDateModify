import { readFileSync, writeFileSync } from 'node:fs';
const uuid = process.argv[2]?.trim().toLowerCase();
if (!/^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(uuid || '') ||
    readFileSync(new URL('wrangler.toml.example',import.meta.url),'utf8').includes(uuid)) {
  throw Error('Informe o UUID do novo D1 photokairos-demo-db. O UUID de produção está bloqueado.');
}
const config = readFileSync(new URL('wrangler.demo.toml.example',import.meta.url),'utf8');
writeFileSync(new URL('wrangler.demo.toml',import.meta.url),
  config.replace('SUBSTITUA_PELO_UUID_DO_D1_DE_TESTES', uuid),{flag:'wx'});
console.log('Criado wrangler.demo.toml para photokairos-demo. Confira o UUID antes das migrações.');
