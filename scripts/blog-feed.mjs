// 네이버 블로그 RSS → blog-feed.json (홈페이지 '최신 시공 후기' 위젯용)
// GitHub Actions에서 몇 시간마다 실행됨
import { writeFileSync, readFileSync, existsSync } from 'node:fs';

const BLOG_ID = 'kilaloss';
const RSS_URL = `https://rss.blog.naver.com/${BLOG_ID}.xml`;
const MAX_ITEMS = 30;
const OUT = 'blog-feed.json';

const res = await fetch(RSS_URL, { headers: { 'User-Agent': 'Mozilla/5.0 (rozenfilm blog feed)' } });
if (!res.ok) throw new Error(`RSS 요청 실패: ${res.status}`);
const xml = await res.text();

const pick = (block, tag) => {
  const m = block.match(new RegExp(`<${tag}[^>]*>([\\s\\S]*?)</${tag}>`, 'i'));
  if (!m) return '';
  return m[1].replace(/^\s*<!\[CDATA\[/, '').replace(/\]\]>\s*$/, '').trim();
};
const decode = (s) => s
  .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"')
  .replace(/&#39;/g, "'").replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&');

const items = [...xml.matchAll(/<item>([\s\S]*?)<\/item>/gi)].slice(0, MAX_ITEMS).map(([, b]) => {
  const descRaw = decode(pick(b, 'description'));
  const img = (descRaw.match(/<img[^>]+src=["']([^"']+)["']/i) || [])[1] || '';
  const text = descRaw.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
  const link = decode(pick(b, 'link')).replace(/\?fromRss.*$/, '');
  const date = new Date(pick(b, 'pubDate'));
  return {
    title: decode(pick(b, 'title')),
    link,
    category: decode(pick(b, 'category')),
    date: isNaN(date) ? '' : date.toISOString(),
    summary: text.slice(0, 120),
    image: img,
  };
}).filter((it) => it.title && it.link);

if (!items.length) throw new Error('RSS에서 글을 하나도 찾지 못했어요');

const next = JSON.stringify({ blog: `https://blog.naver.com/${BLOG_ID}`, items }, null, 2) + '\n';
const prev = existsSync(OUT) ? readFileSync(OUT, 'utf8') : '';
if (prev === next) {
  console.log('변경 없음');
} else {
  writeFileSync(OUT, next);
  console.log(`${items.length}개 글 저장`);
}
