// 승인된 후기의 대표 사진 → review-thumbs/*.webp + manifest.json (홈페이지 후기 위젯을 빨리 띄우기 위한 미리보기)
import { writeFileSync, readFileSync, existsSync, mkdirSync, readdirSync, unlinkSync } from 'node:fs';
import sharp from 'sharp';

const PROJECT = 'rozenfilm-estimate';
const DIR = 'review-thumbs';
const MANIFEST = `${DIR}/manifest.json`;
const WIDTH = 720;
const LIMIT = 30; // 위젯이 보여주는 후기 수와 같게

// 공개(approved) 후기만 조회. 이름·내용은 가져오지 않는다.
const res = await fetch(`https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents:runQuery`, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({
    structuredQuery: {
      select: { fields: [{ fieldPath: 'photos' }] },
      from: [{ collectionId: 'reviews' }],
      where: { fieldFilter: { field: { fieldPath: 'status' }, op: 'EQUAL', value: { stringValue: 'approved' } } },
      orderBy: [{ field: { fieldPath: 'createdAt' }, direction: 'DESCENDING' }],
      limit: LIMIT,
    },
  }),
});
if (!res.ok) throw new Error(`후기 조회 실패 ${res.status}`); // 실패하면 기존 미리보기를 그대로 둔다
const rows = (await res.json()).filter((r) => r.document);

mkdirSync(DIR, { recursive: true });
const manifest = {};
for (const { document } of rows) {
  const url = document.fields?.photos?.arrayValue?.values?.[0]?.stringValue;
  if (!url || !url.startsWith('https://firebasestorage.googleapis.com/')) continue;
  // .../o/reviews%2F{후기ID}%2F{파일명}?alt=media... → "{후기ID}/{파일명}"
  const path = decodeURIComponent(new URL(url).pathname.split('/o/')[1] || '');
  const m = path.match(/^reviews\/([\w-]+)\/([\w.-]+)$/);
  if (!m) continue;
  const file = `${m[1]}-${m[2].replace(/\.\w+$/, '')}.webp`;
  if (!existsSync(`${DIR}/${file}`)) {
    try {
      const img = await fetch(url);
      if (!img.ok) throw new Error(`HTTP ${img.status}`);
      const out = await sharp(Buffer.from(await img.arrayBuffer()))
        .rotate()
        .resize({ width: WIDTH, height: WIDTH * 1.25, fit: 'cover' })
        .webp({ quality: 74 })
        .toBuffer();
      writeFileSync(`${DIR}/${file}`, out);
      console.log('생성', file, `${Math.round(out.length / 1024)}KB`);
    } catch (e) {
      console.warn('건너뜀', file, e.message); // 위젯은 원본 사진으로 표시
      continue;
    }
  }
  manifest[`${m[1]}/${m[2]}`] = file;
}

// 삭제·비공개된 후기나 바뀐 대표 사진의 미리보기는 지운다
const keep = new Set(Object.values(manifest));
for (const f of readdirSync(DIR)) if (f.endsWith('.webp') && !keep.has(f)) { unlinkSync(`${DIR}/${f}`); console.log('삭제', f); }

const json = JSON.stringify(manifest, null, 1) + '\n';
if (!existsSync(MANIFEST) || readFileSync(MANIFEST, 'utf8') !== json) writeFileSync(MANIFEST, json);
console.log(`미리보기 ${keep.size}장`);
