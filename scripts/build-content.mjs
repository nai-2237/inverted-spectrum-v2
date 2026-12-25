import fs from 'node:fs';
import path from 'node:path';
import matter from 'gray-matter';
import { lexer } from 'marked';

const root = process.cwd();
const readJSON = file => JSON.parse(fs.readFileSync(path.join(root, file), 'utf8'));
const listFiles = folder => {
  const dir = path.join(root, folder);
  return fs.existsSync(dir) ? fs.readdirSync(dir).filter(f => /\.(md|json)$/i.test(f)).sort().map(f => path.join(dir, f)) : [];
};
const validImage = value => {
  if (typeof value !== 'string') return null;

  let s = value.trim().replace(/^\//, './');

  if (s.startsWith('assets/')) s = './' + s;

  return /^\.\/assets\/(?:images|uploads)\/[\p{L}\p{M}\p{N}_./ ()-]+$/u.test(s)
    && !s.includes('..')
    ? s
    : null;
};
const normalizeDate = value => {
  if (!value) return '';
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  return String(value).slice(0, 10);
};
const textBlocks = markdown => {
  const blocks = [];

  const addText = value => {
    const text = String(value || '').replace(/\r/g, '').trim();

    if (text) {
      blocks.push({ type: 'text', text });
    }
  };

  const addImage = token => {
    let href = token.href || '';

    try {
      href = decodeURIComponent(href);
    } catch {}

    const src = validImage(href);

    if (src) {
      blocks.push({
        type: 'image',
        src,
        alt: token.text || '',
        caption: token.title || ''
      });
    }
  };

  for (const token of lexer(markdown)) {
    if (token.type === 'space') continue;

    if (
      token.type === 'paragraph' ||
      token.type === 'text'
    ) {
      let buffer = '';

      for (const part of token.tokens || []) {
        if (part.type === 'image') {
          addText(buffer);
          buffer = '';
          addImage(part);
        } else {
          buffer += part.raw || part.text || '';
        }
      }

      addText(token.tokens?.length ? buffer : token.text);

    } else if (token.type === 'image') {
      addImage(token);

    } else if ([
      'heading',
      'blockquote',
      'code'
    ].includes(token.type)) {
      addText(token.text);

    } else if (token.type === 'list') {
      addText(token.items.map(i => i.text).join('\n'));
    }
  }

  return blocks;
};
const cmsArticles = [];
for (const [folder, category] of [
  ['content/excerpts', 'excerpt'],
  ['content/after-stories', 'after'],
  ['content/story-repo', 'repo']
]) {
  for (const file of listFiles(folder)) {
    if (!file.endsWith('.md')) continue;
    const { data, content } = matter(fs.readFileSync(file, 'utf8'));
    const id = `${category}-${path.basename(file, '.md')}`;
    cmsArticles.push({ id, category, world: data.world || '', title: data.title || '',
      summary: data.description || '', date: normalizeDate(data.date), order: data.order ?? 999999,
      published: data.published === true, content: textBlocks(content) });
  }
}
const legacyArticles = readJSON('data/legacy-articles.json');
const cmsIds = new Set(cmsArticles.map(a => a.id));
const articles = [...legacyArticles.filter(a => !cmsIds.has(a.id)), ...cmsArticles];
fs.writeFileSync(path.join(root, 'data/articles.json'), JSON.stringify(articles, null, 2) + '\n');
const cmsGallery = [];
for (const file of listFiles('content/daily-life')) {
  if (!file.endsWith('.json')) continue;
  const data = JSON.parse(fs.readFileSync(file, 'utf8'));
  const images = Array.isArray(data.images) ? data.images.map(v => validImage(typeof v === 'string' ? v : v?.image)).filter(Boolean) : [];
  cmsGallery.push({ id: `daily-${path.basename(file, '.json')}`, world: data.world || '', title: data.title || '',
    date: normalizeDate(data.date), description: data.description || '', published: data.published === true, images });
}
const legacyGallery = readJSON('data/legacy-daily-gallery.json');
const galleryIds = new Set(cmsGallery.map(g => g.id));
fs.writeFileSync(path.join(root, 'data/daily-gallery.json'), JSON.stringify([...legacyGallery.filter(g => !galleryIds.has(g.id)), ...cmsGallery], null, 2) + '\n');
console.log(`CMS build: ${cmsArticles.length} articles, ${cmsGallery.length} gallery entries`);

const auArticles = [];
for (const [folder, category] of [['content/au/excerpts', 'excerpt'], ['content/au/after-stories', 'after']]) {
  for (const file of listFiles(folder)) {
    if (!file.endsWith('.md')) continue;
    const { data, content } = matter(fs.readFileSync(file, 'utf8'));
    const id = `${category}-${path.basename(file, '.md')}`;
    auArticles.push({ id, category, world: 'au', title: data.title || '',
      summary: data.description || '', date: normalizeDate(data.date), order: data.order ?? 999999,
      published: data.published === true, content: textBlocks(content) });
  }
}
fs.writeFileSync(path.join(root, 'data/au-articles.json'), JSON.stringify(auArticles.filter(a => a.published), null, 2) + '\n');
const auGallery = [];
for (const file of listFiles('content/au/daily-life')) {
  if (!file.endsWith('.json')) continue;
  const data = JSON.parse(fs.readFileSync(file, 'utf8'));
  const images = Array.isArray(data.images) ? data.images.map(v => validImage(typeof v === 'string' ? v : v?.image)).filter(Boolean) : [];
  auGallery.push({ id: `daily-${path.basename(file, '.json')}`, world: 'au', title: data.title || '',
    date: normalizeDate(data.date), description: data.description || '', published: data.published === true, images });
}
fs.writeFileSync(path.join(root, 'data/au-daily-gallery.json'), JSON.stringify(auGallery.filter(g => g.published), null, 2) + '\n');
console.log(`AU build: ${auArticles.length} articles, ${auGallery.length} gallery entries`);
