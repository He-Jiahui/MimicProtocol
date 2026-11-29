// The same small launcher runs in development and Pages. Offline, bundle its dynamic
// import into the launcher itself. In all three cases it stays inert until first paint.
const styleTag = '<link rel="stylesheet" href="src/ui/style.css">';
const assetSlot = '<!-- boot asset manifest -->';
const entryTag = '<script type="text/plain" id="boot-entry">';
const gameImport = "import('./src/main.js')";
export function bootTemplate(html) {
  const start = html.indexOf(entryTag);
  const end = html.indexOf('</script>', start);
  const entry = html.slice(start + entryTag.length, end);
  if (start < 0 || end < 0 || !entry.includes(gameImport) || !html.includes(styleTag) || !html.includes(assetSlot)) {
    throw new Error('index.html is missing a boot resource slot.');
  }
  return {
    entry,
    render({ style, assets, bundle, moduleUrl }) {
      const script = bundle ?? entry.replace(gameImport, () => `import(${JSON.stringify(moduleUrl)})`);
      if (/<\/script/i.test(script)) throw new Error('Game script would close its HTML container.');
      // Substitute the large payload last; asset contents are never searched or reinterpreted.
      return (html.slice(0, start + entryTag.length) + script + html.slice(end))
        .replace(styleTag, () => style).replace(assetSlot, () => assets);
    },
  };
}
