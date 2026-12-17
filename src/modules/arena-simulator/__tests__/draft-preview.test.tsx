// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { LocalDraftPreview } from '../components/LocalDraftPreview';

afterEach(() => { cleanup(); sessionStorage.clear(); vi.unstubAllGlobals(); });

it('loads automatically, shows empty and retry states, and expands read-only draft details', async () => {
  const credential = '1'.repeat(64);
  history.replaceState(null, '', '/arena#arena-preview=' + credential);
  const item = { slug: 'draft', title: 'Stored title', technology: 'Node.js', difficulty: 'Advanced',
    timeLimitSeconds: 120, baseXP: 360, description: 'Stored description', prompt: 'Stored prompt',
    expectedBehavior: ['Expected result'], status: 'draft' };
  const network = vi.fn().mockResolvedValueOnce(Response.json({}, { status: 503 }))
    .mockResolvedValueOnce(Response.json({ items: [] })).mockResolvedValueOnce(Response.json({ items: [item] }));
  vi.stubGlobal('fetch', network);
  const first = render(<LocalDraftPreview />);
  expect(screen.getByRole('status').textContent).toContain('Loading');
  expect((await screen.findByRole('alert')).textContent).toContain('503');
  fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
  await screen.findByText('No local drafts found.');
  first.unmount();
  render(<LocalDraftPreview />);
  await screen.findByRole('heading', { name: 'Stored title' });
  expect(location.hash).toBe('');
  expect(network.mock.calls[0][1].headers.Authorization).toBe('Bearer ' + credential);
  for (const text of ['Draft', 'Node.js', 'Advanced', '2 min', '360 XP', 'Stored description']) screen.getByText(text);
  fireEvent.click(screen.getByText('View draft details'));
  expect(screen.getByText('Stored prompt').closest('details')?.open).toBe(true);
  expect(screen.queryByRole('link')).toBeNull();
});
