// 네이버 블로그 전체 글 제목 목록 → blog-titles.json (아파트별 시공 후기 찾기용)
import { writeFileSync, readFileSync, existsSync } from 'node:fs';

const BLOG_ID = 'kilaloss';
const PER_PAGE = 30;
const OUT = 'blog-titles.json';
const UA = { 'User-Agent': 'Mozilla/5.0 (rozenfilm blog titles)', Referer: `https://blog.naver.com/${BLOG_ID}` };

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const dec = (s) => { try { return decodeURIComponent(String(s).replace(/\+/g, ' ')); } catch { return String(s); } };

async function page(n) {
  const url = `https://blog.naver.com/PostTitleListAsync.naver?blogId=${BLOG_ID}&viewdate=&currentPage=${n}&categoryNo=0&parentCategoryNo=0&countPerPage=${PER_PAGE}`;
  const res = await fetch(url, { headers: UA });
  if (!res.ok) throw new Error(`요청 실패 ${res.status} (page ${n})`);
  const raw = (await res.text()).replace(/\\'/g, "'");
  return JSON.parse(raw);
}

const first = await page(1);
const total = Number(first.totalCount || 0);
const pages = Math.max(1, Math.ceil(total / PER_PAGE));
const posts = [];
for (let n = 1; n <= pages; n++) {
  const data = n === 1 ? first : await page(n);
  for (const p of data.postList || []) {
    posts.push({
      logNo: String(p.logNo),
      title: dec(p.title).trim(),
      date: dec(p.addDate || '').trim(),
      categoryNo: String(p.categoryNo || ''),
      link: `https://blog.naver.com/${BLOG_ID}/${p.logNo}`,
    });
  }
  if (n > 1) await sleep(300);
}
if (!posts.length) throw new Error('글 목록을 가져오지 못했어요');

const next = JSON.stringify({ total, count: posts.length, posts }, null, 1) + '\n';
const prev = existsSync(OUT) ? readFileSync(OUT, 'utf8') : '';
if (prev !== next) { writeFileSync(OUT, next); console.log(`${posts.length}개 제목 저장`); } else console.log('변경 없음');
