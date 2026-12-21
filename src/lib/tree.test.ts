import { describe, expect, test } from 'bun:test';
import { moveRouteInTreeData } from './tree';
import type { MockFolder, TreeItem } from '../types';

function setup() {
  const root: TreeItem[] = [
    { type: 'folder', uuid: 'f1' },
    { type: 'route', uuid: 'r1' },
    { type: 'route', uuid: 'r2' },
    { type: 'folder', uuid: 'f2' },
  ];
  const folders: MockFolder[] = [
    { uuid: 'f1', name: 'F1', children: [{ type: 'route', uuid: 'a' }, { type: 'route', uuid: 'b' }] },
    { uuid: 'f2', name: 'F2', children: [] },
  ];
  return { root, folders };
}

describe('moveRouteInTreeData', () => {
  test('move route into folder (append)', () => {
    const { root, folders } = setup();
    expect(moveRouteInTreeData(root, folders, 'r1', 'f1')).toBe(true);
    expect(root.some((x) => x.uuid === 'r1')).toBe(false);
    expect(folders[0].children!.map((x) => x.uuid)).toEqual(['a', 'b', 'r1']);
  });

  test('reorder route relative to another route', () => {
    const { root, folders } = setup();
    expect(moveRouteInTreeData(root, folders, 'r2', '', { uuid: 'r1', position: 'before' })).toBe(true);
    expect(root.filter((x) => x.type === 'route').map((x) => x.uuid)).toEqual(['r2', 'r1']);
  });

  test('move route between folders and out to root', () => {
    const { root, folders } = setup();
    expect(moveRouteInTreeData(root, folders, 'a', 'f2')).toBe(true);
    expect(folders[1].children!.map((x) => x.uuid)).toEqual(['a']);
    expect(moveRouteInTreeData(root, folders, 'a', '')).toBe(true);
    expect(folders[1].children).toEqual([]);
    expect(root[root.length - 1]).toEqual({ type: 'route', uuid: 'a' });
  });

  test('rejects unknown target folder without removing route', () => {
    const { root, folders } = setup();
    expect(moveRouteInTreeData(root, folders, 'r1', 'missing')).toBe(false);
    expect(root.some((x) => x.uuid === 'r1')).toBe(true);
  });
});
