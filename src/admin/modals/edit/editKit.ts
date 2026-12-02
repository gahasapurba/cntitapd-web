/** Returns a setter that merges a patch into editingItem.item. */
export function patcher(editingItem: any, setEditingItem: (v: any) => void) {
  return (patch: Record<string, any>) => setEditingItem({ ...editingItem, item: { ...editingItem.item, ...patch } });
}
