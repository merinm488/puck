export function pageRoute(pathname: string) {
  const normalized = pathname.replace(/\/+$/, "") || "/";
  if (!/^\/(?:[a-zA-Z0-9_-]+(?:\/[a-zA-Z0-9_-]+)*)?$/.test(normalized)) return null;
  if (normalized.endsWith("/edit")) {
    return { edit: true, path: normalized.slice(0, -5) || "/" };
  }
  return { edit: false, path: normalized };
}

export function editorPath(path: string) {
  return path === "/" ? "/edit" : path + "/edit";
}
