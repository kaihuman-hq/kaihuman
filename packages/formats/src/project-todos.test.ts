import { describe, expect, it } from 'vitest';
import {
  filterProjects,
  newProjectFolder,
  newProjectTarget,
  parseRecentProjects,
  projectChoices,
  RECENT_PROJECTS_LIMIT,
  rememberProject,
} from './project-todos.js';

const INBOX = '.kh/inbox.todos.md';
const PATHS = [
  '.kh/projects.todos.md',
  'work/Acme.todos.md',
  'notes/readme.md',
  '.kh/budget.csv',
  'clients/north/todos.todos.md',
];

describe('projectChoices', () => {
  it('lists todo files only, the inbox first and the rest by name', () => {
    expect(projectChoices(PATHS, INBOX).map((c) => c.name)).toEqual([
      'Inbox',
      'Acme',
      'projects',
      'todos',
    ]);
  });

  it('puts recently used projects first, in the order used, and drops gone ones', () => {
    const choices = projectChoices(PATHS, INBOX, [
      'work/Acme.todos.md',
      'gone/old.todos.md',
      INBOX,
      'work/Acme.todos.md',
    ]);
    expect(choices.map((c) => c.path)).toEqual([
      'work/Acme.todos.md',
      INBOX,
      '.kh/projects.todos.md',
      'clients/north/todos.todos.md',
    ]);
  });
});

describe('rememberProject / parseRecentProjects', () => {
  it('moves the project to the front without repeats and keeps the limit', () => {
    const many = Array.from({ length: RECENT_PROJECTS_LIMIT }, (_, i) => `p${i}.todos.md`);
    const next = rememberProject(many, 'p3.todos.md');
    expect(next[0]).toBe('p3.todos.md');
    expect(new Set(next).size).toBe(next.length);
    expect(rememberProject(many, 'new.todos.md')).toHaveLength(RECENT_PROJECTS_LIMIT);
  });

  it('reads only a list of todo paths', () => {
    expect(parseRecentProjects(null)).toEqual([]);
    expect(parseRecentProjects('{')).toEqual([]);
    expect(parseRecentProjects('{"a":1}')).toEqual([]);
    expect(parseRecentProjects('["a.todos.md", 3, "b.md"]')).toEqual(['a.todos.md']);
  });
});

describe('filterProjects', () => {
  it('matches part of the name, ignoring case', () => {
    const choices = projectChoices(PATHS, INBOX);
    expect(filterProjects(choices, 'ac').map((c) => c.name)).toEqual(['Acme']);
    expect(filterProjects(choices, '  ')).toHaveLength(choices.length);
  });
});

describe('newProjectFolder', () => {
  it('uses the folder of the last project used, else the app folder', () => {
    expect(newProjectFolder([], INBOX, '.kh')).toBe('.kh');
    expect(newProjectFolder([INBOX], INBOX, '.kh')).toBe('.kh');
    expect(newProjectFolder([INBOX, 'work/Acme.todos.md'], INBOX, '.kh')).toBe('work');
    expect(newProjectFolder(['top.todos.md'], INBOX, '.kh')).toBe('');
  });
});

describe('newProjectTarget', () => {
  it('makes a new file from the name in the folder', () => {
    expect(newProjectTarget('Garden shed!', '.kh', PATHS, INBOX)).toEqual({
      ok: true,
      path: '.kh/garden-shed.todos.md',
      name: 'garden-shed',
      exists: false,
    });
    expect(newProjectTarget('Shed', '', PATHS, INBOX)).toMatchObject({ path: 'shed.todos.md' });
  });

  it('adds to a project that already has the name, in any folder', () => {
    expect(newProjectTarget('acme', '.kh', PATHS, INBOX)).toEqual({
      ok: true,
      path: 'work/Acme.todos.md',
      name: 'Acme',
      exists: true,
    });
    expect(newProjectTarget('inbox', 'work', PATHS, INBOX)).toMatchObject({ path: INBOX });
    expect(newProjectTarget('Projects.todos.md', '.kh', PATHS, INBOX)).toMatchObject({
      path: '.kh/projects.todos.md',
      exists: true,
    });
  });

  it('refuses an empty or unusable name', () => {
    expect(newProjectTarget('  ', '.kh', PATHS, INBOX)).toEqual({
      ok: false,
      error: 'Give the project a name.',
    });
    expect(newProjectTarget('!!', '.kh', PATHS, INBOX).ok).toBe(false);
  });
});
