import type { MockFolder, TreeItem } from '../types';

export function moveRouteInTreeData(
  rootChildren: TreeItem[],
  folders: MockFolder[],
  routeUuid: string,
  targetFolderUuid: string,
  anchor?: { uuid: string; position: 'before' | 'after' }
): boolean {
  if (anchor && anchor.uuid === routeUuid) return false;
  const targetFolder = targetFolderUuid ? folders.find((f) => f.uuid === targetFolderUuid) || null : null;
  if (targetFolderUuid && !targetFolder) return false;

  const withoutRoute = (items: TreeItem[]): TreeItem[] =>
    items.filter((c) => !(c.type === 'route' && c.uuid === routeUuid));

  rootChildren.splice(0, rootChildren.length, ...withoutRoute(rootChildren));
  folders.forEach((f) => {
    if (Array.isArray(f.children)) {
      f.children.splice(0, f.children.length, ...withoutRoute(f.children));
    }
  });
  if (targetFolder && !Array.isArray(targetFolder.children)) targetFolder.children = [];
  const list = targetFolder ? targetFolder.children! : rootChildren;

  const item: TreeItem = { type: 'route', uuid: routeUuid };
  if (anchor) {
    const idx = list.findIndex((c) => c.type === 'route' && c.uuid === anchor.uuid);
    if (idx !== -1) {
      list.splice(anchor.position === 'before' ? idx : idx + 1, 0, item);
      return true;
    }
  }
  list.push(item);
  return true;
}
