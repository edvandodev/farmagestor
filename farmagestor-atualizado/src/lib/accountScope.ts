export function accountStoreId(uid: string): string {
  return `account-${uid}`;
}

export function accountStorageKey(uid: string, key: string): string {
  return `farmagestor_account_${encodeURIComponent(uid)}:${key}`;
}
