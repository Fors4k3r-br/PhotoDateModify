import assert from 'node:assert/strict';
import { verifyAllThreeExifFields, writePhotoDate } from '../src/js/metadata/engine.js';
import { readJpegDates } from '../src/js/metadata/jpegExif.js';

// JPEG 1x1 com EXIF contendo as três tags de data, gravável pelo caminho rápido.
const JPEG_BASE64 = '/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////2wBDAf//////////////////////////////////////////////////////////////////////////////////////wAARCAABAAEDASIAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAAAAb/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/9oADAMBAAIQAxAAAAF//8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABBQJ//8QAFBEBAAAAAAAAAAAAAAAAAAAAAP/aAAgBAwEBPwF//8QAFBEBAAAAAAAAAAAAAAAAAAAAAP/aAAgBAgEBPwF//8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQAGPwJ//8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPyF//9oADAMBAAIRAxEAPwD/xAAUEQEAAAAAAAAAAAAAAAAAAAAA/9oACAEBAwE/EH//xAAUEQEAAAAAAAAAAAAAAAAAAAAA/9oACAECAwE/EH//xAAUEAEAAAAAAAAAAAAAAAAAAAAA/9oACAEBAAE/EH//2Q==';
const baseJpeg = Buffer.from(JPEG_BASE64, 'base64');
const enc = new TextEncoder();
const tiff = new Uint8Array(256);
const u16 = (b, o, v) => new DataView(b.buffer, b.byteOffset, b.byteLength).setUint16(o, v, true);
const u32 = (b, o, v) => new DataView(b.buffer, b.byteOffset, b.byteLength).setUint32(o, v, true);
tiff.set(enc.encode('II'), 0); u16(tiff, 2, 42); u32(tiff, 4, 8);
const stamp = '2026:12:06 17:12:04';
const dates = [];
let cursor = 8;
const ifd0Entries = [{ tag: 0x0132 }, { tag: 0x8769, pointer: true }];
u16(tiff, cursor, ifd0Entries.length); cursor += 2;
for (const e of ifd0Entries) {
  u16(tiff, cursor, e.tag); u16(tiff, cursor + 2, e.pointer ? 4 : 2); u32(tiff, cursor + 4, 1);
  e.entryOffset = cursor;
  if (!e.pointer) dates.push(e);
  cursor += 12;
}
u32(tiff, cursor, 0); cursor += 4;
const exifOffset = cursor;
const exifEntries = [{ tag: 0x9003 }, { tag: 0x9004 }];
u16(tiff, cursor, exifEntries.length); cursor += 2;
for (const e of exifEntries) {
  u16(tiff, cursor, e.tag); u16(tiff, cursor + 2, 2); u32(tiff, cursor + 4, 20);
  e.entryOffset = cursor; cursor += 12;
}
u32(tiff, cursor, 0); cursor += 4;
for (const e of ifd0Entries) if (e.pointer) u32(tiff, e.entryOffset + 8, exifOffset);
for (const e of dates.concat(exifEntries)) {
  const off = cursor; u32(tiff, e.entryOffset + 8, off);
  tiff.set(enc.encode(stamp + '\0'), off); cursor += 20;
}
const exifPayload = new Uint8Array(6 + cursor);
exifPayload.set(enc.encode('Exif\0\0')); exifPayload.set(tiff.subarray(0, cursor), 6);
const segment = new Uint8Array(4 + exifPayload.length);
segment.set([0xff, 0xe1, (exifPayload.length + 2) >> 8, (exifPayload.length + 2) & 255]);
segment.set(exifPayload, 4);
const bytes = new Uint8Array([...baseJpeg.subarray(0, 2), ...segment, ...baseJpeg.subarray(2)]);
const source = new File([bytes], '20261206_171204.jpg', { type: 'image/jpeg' });
const date = new Date(2026, 11, 24, 10, 30, 45);
const planned = '10304520261206_171204122420261206001.jpg';

function jpegScanData(data) {
  for (let i = 2; i + 1 < data.length; i++) if (data[i] === 0xff && data[i + 1] === 0xda) return data.slice(i);
  throw new Error('JPEG fixture sem marcador SOS');
}

// A máscara do usuário é aplicada junto com a data, sem alterar os dados comprimidos.
const named = await writePhotoDate(source, date, () => {}, { outputName: planned });
assert.equal(named.file.name, planned);
assert.equal(named.outputName, planned);
assert.equal(named.date, '2026:12:24 10:30:45');
assert.deepEqual(jpegScanData(new Uint8Array(await named.file.arrayBuffer())), jpegScanData(bytes));
assert.equal(verifyAllThreeExifFields((await readJpegDates(named.file)).tags, '2026:12:24 10:30:45'), true);

// Na substituição sem outputName, o nome original é preservado.
const unchanged = await writePhotoDate(source, date, () => {});
assert.equal(unchanged.file.name, '20261206_171204.jpg');
assert.equal(unchanged.outputName, '20261206_171204.jpg');

console.log('OK: writePhotoDate aplica a máscara do usuário no mesmo instante da gravação da data.');

// Executa as funções da aplicação com JPEG real e destinos simulados.
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { planNames, DEFAULT_SETTINGS } from '../src/js/naming.js';
import { Platform } from '../src/js/platform/platformContext.js';
import { toCsv } from '../src/js/utils.js';

const app = readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');
const extract = name => {
  const start = app.indexOf('function ' + name + '(');
  assert.ok(start > 0);
  return app.slice(start, app.indexOf('\n}', start) + 2);
};
const items = ['171204','171210','171211','171227','171242'].map(time => ({
  file: new File([bytes], '20261206_' + time + '.jpg', {type: 'image/jpeg'})
}));
const entries = items.map(({file}) => ({fileName:file.name, date}));
const outputs = planNames(entries, DEFAULT_SETTINGS);
const list = [], written = [];
let csv;
const bridge = {
  beginCopyToTree() {},
  async saveCsv({content}) { csv = content; return {saved:true}; }
};
const context = {
  Platform, PLATFORM_ID: Platform.ANDROID_APK, File, writePhotoDate,
  resolveReadableSourceFile: async item => item.file,
  getPreserveLastModified: () => false, recordZipSaveGpsCheckpoint: async () => {},
  destinationHandle: {kind:'saf-tree',uri:'folder'}, ensureWritablePermission: async () => true,
  getSafBridge: () => bridge,
  writeSafCopyToTree: async (uri, folder, name, mime, file) => {
    assert.equal(file.name, name);
    written.push(name);
    return {ok:true, uri:'dest', displayName:name};
  },
  readUpdatedFileFromTarget: async ({file}) => file,
  matchesFileBytes: async (a,b) => a === b,
  readPhotoMetadata: async file => ({date:(await readJpegDates(file)).tags}),
  confirmsDate: tags => verifyAllThreeExifFields(tags, '2026:12:24 10:30:45'),
  state:{results:{list}}, isNativeAndroid:true, toCsv, timestampForFile: () => 'test',
  outcomeLabel: () => 'Salva', outcome: () => 'completed', toast() {},
  document:{createElement: () => ({click() {}})}, URL:{createObjectURL: () => 'blob:test'}, setTimeout() {}
};
const functions = extract('copyOutputNameForWrite') + '\n' +
  ['saveCopyToDirectory','downloadCopy','downloadReport'].map(name => 'async ' + extract(name)).join('\n');
const api = runInNewContext(functions + '\n({saveCopyToDirectory, downloadCopy, downloadReport})', context);
for (const batch of [[0,1,2],[3,4]]) {
  for (const i of batch) {
    const result = await api.saveCopyToDirectory(items[i], date, outputs[i], () => {});
    list.push({name:items[i].file.name, savedAs:result.savedAs});
  }
}
assert.deepEqual(written, entries.map(e => e.fileName.replace('.jpg','_datada.jpg')));
await api.downloadReport();
written.forEach((name,i) => assert.ok(csv.includes('"' + entries[i].fileName + '";"' + name + '"')));
const numbered = planNames(entries, {...DEFAULT_SETTINGS, pattern:'Foto_{n}'});
for (const platform of [Platform.DESKTOP_PWA, Platform.ANDROID_PWA]) {
  context.PLATFORM_ID = platform;
  const result = await api.downloadCopy(items[4], date, numbered[4], () => {});
  assert.equal(result.savedAs, 'Foto_005.jpg');
}
console.log('OK: nomes das cópias SAF em duas etapas, CSV e sequência nos downloads.');
