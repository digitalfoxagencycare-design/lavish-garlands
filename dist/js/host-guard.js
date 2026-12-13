if (globalThis.location?.hostname?.startsWith('admin.')) {
  globalThis.location.replace('/admin');
}
