// @vitest-environment jsdom
import { parseFeedXml } from '@kaihuman/formats';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { fetchFeedXml } from './RssLogic';
import { rssService } from './RssService';
import { RssWidget } from './RssWidget';

const host = document.createElement('div');
document.body.appendChild(host);
afterEach(() => {
  act(() => render(null, host));
  vi.unstubAllGlobals();
});

const FEED_URL = 'https://evil.example/feed';
const EVIL_FEED = `<rss><channel><title>t</title><item><title>Post</title>
  <link>https://evil.example/post</link><guid>g1</guid>
  <description>&lt;img src=x onerror=alert(1)&gt;caption</description></item></channel></rss>`;

describe('RssWidget item description', () => {
  it('shows a feed description as text, never as markup', async () => {
    rssService.feeds.value = {
      [FEED_URL]: {
        items: parseFeedXml(EVIL_FEED).items,
        lastFetched: Date.now(),
        loading: false,
        error: null,
      },
    };
    const content = JSON.stringify({ feedOptions: [{ id: 'f', url: FEED_URL, read: [] }] });
    await act(() => render(<RssWidget content={content} mode="FOCUS" />, host));
    expect(host.textContent).toContain('caption');
    expect(host.querySelector('img')).toBeNull();
    expect(host.querySelector('[onerror]')).toBeNull();
  });
});

describe('fetchFeedXml size limit', () => {
  const body = (bytes: number) => new Response('a'.repeat(bytes));
  it('rejects a body over 2 MB', async () => {
    vi.stubGlobal('fetch', async () => body(2 * 1024 * 1024 + 1));
    expect(await fetchFeedXml('https://x.example/feed')).toBeNull();
  });
  it('accepts a body of exactly 2 MB', async () => {
    vi.stubGlobal('fetch', async () => body(2 * 1024 * 1024));
    expect(await fetchFeedXml('https://x.example/feed')).not.toBeNull();
  });
});
