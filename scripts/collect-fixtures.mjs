#!/usr/bin/env node
// Collect fixture data from The Forkiverse for TASK-16
// Fetches ~25 posts covering all content types from the public API

import { writeFileSync } from 'fs';

const INSTANCE = 'https://theforkiverse.com';
const OUTPUT = 'src/lib/mastodon-fixtures.json';

async function fetchJSON(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${res.status} ${res.statusText} for ${url}`);
  return res.json();
}

function categorize(status) {
  const cats = [];
  if (status.reblog) cats.push('REBLOG');
  if (status.sensitive || status.spoiler_text) cats.push('SENSITIVE');
  if (status.poll) cats.push('WITH_POLL');
  if (status.in_reply_to_id) cats.push('REPLY');
  if (status.mentions && status.mentions.length > 0) cats.push('WITH_MENTIONS');
  if (status.tags && status.tags.length > 0) cats.push('WITH_TAGS');
  if (status.card) cats.push('WITH_CARD');

  const media = status.media_attachments || [];
  const images = media.filter(m => m.type === 'image');
  const videos = media.filter(m => m.type === 'video' || m.type === 'gifv');

  if (images.length > 1) cats.push('MULTI_IMAGE');
  else if (images.length === 1) cats.push('WITH_IMAGE');
  if (videos.length > 0) cats.push('WITH_VIDEO');

  if (cats.length === 0) cats.push('TEXT_ONLY');
  return cats;
}

async function main() {
  console.log('Fetching local timeline...');
  const local = await fetchJSON(`${INSTANCE}/api/v1/timelines/public?local=true&limit=40`);
  console.log(`  Got ${local.length} local posts`);

  console.log('Fetching federated timeline...');
  const federated = await fetchJSON(`${INSTANCE}/api/v1/timelines/public?limit=40`);
  console.log(`  Got ${federated.length} federated posts`);

  // Deduplicate by ID
  const seen = new Set();
  const allPosts = [];
  for (const s of [...local, ...federated]) {
    if (!seen.has(s.id)) {
      seen.add(s.id);
      allPosts.push(s);
    }
  }
  console.log(`Total unique posts: ${allPosts.length}`);

  // Categorize all posts
  const byCategory = {};
  for (const s of allPosts) {
    const cats = categorize(s);
    for (const cat of cats) {
      if (!byCategory[cat]) byCategory[cat] = [];
      byCategory[cat].push(s);
    }
  }

  // Select posts: pick 1-3 from each category, prefer local users, avoid duplicates
  const selected = new Set();
  const fixtures = [];
  const TARGET_CATEGORIES = [
    'TEXT_ONLY', 'WITH_IMAGE', 'MULTI_IMAGE', 'WITH_VIDEO',
    'WITH_CARD', 'WITH_MENTIONS', 'WITH_TAGS',
    'REPLY', 'REBLOG', 'SENSITIVE', 'WITH_POLL',
  ];

  for (const cat of TARGET_CATEGORIES) {
    const posts = byCategory[cat] || [];
    // Prefer local users (acct without @)
    const sorted = posts.sort((a, b) => {
      const aLocal = !a.account.acct.includes('@');
      const bLocal = !b.account.acct.includes('@');
      if (aLocal && !bLocal) return -1;
      if (!aLocal && bLocal) return 1;
      return 0;
    });
    let count = 0;
    for (const post of sorted) {
      if (count >= 3) break;
      if (!selected.has(post.id)) {
        selected.add(post.id);
        fixtures.push(post);
        count++;
      }
    }
  }

  // If we have fewer than 20, add more text-only / general posts
  if (fixtures.length < 20) {
    for (const post of allPosts) {
      if (fixtures.length >= 25) break;
      if (!selected.has(post.id)) {
        selected.add(post.id);
        fixtures.push(post);
      }
    }
  }

  // Print summary
  console.log(`\nSelected ${fixtures.length} fixture posts:`);
  const coverage = {};
  for (const s of fixtures) {
    const cats = categorize(s);
    for (const cat of cats) {
      coverage[cat] = (coverage[cat] || 0) + 1;
    }
  }
  for (const cat of TARGET_CATEGORIES) {
    const count = coverage[cat] || 0;
    const marker = count > 0 ? '  OK' : '  MISSING';
    console.log(`  ${cat}: ${count}${marker}`);
  }

  // Count local vs remote
  const localCount = fixtures.filter(s => !s.account.acct.includes('@')).length;
  console.log(`\n  Local users: ${localCount}, Remote: ${fixtures.length - localCount}`);

  writeFileSync(OUTPUT, JSON.stringify(fixtures, null, 2));
  console.log(`\nWrote ${OUTPUT} (${fixtures.length} posts)`);
}

main().catch(e => {
  console.error('Error:', e.message);
  process.exit(1);
});
