// Shared fake device for the share tests: a Downloads folder plus the MediaStore
// behaviour the dex actually relies on.
//
// It mirrors what the app's native code does (see DEX-PATCH.md):
//   * saveToDownloads() asks uniqueInDownloads() for a free name, consulting MediaStore ROWS only
//   * MediaProvider dedupes against the FILES ON DISK when it creates the file
//   * build 136 reported the name it ASKED for, not the name MediaProvider stored
//   * shareSaved() looks the file up by name (downloadsUri: _display_name + relative_path)
// The two name spaces drifting apart is exactly what made the share fail on the phone.
export const deviceScript = () => {
  const device = { rows: new Map(), disk: new Set(), shares: [], writes: 0, failWrite: false, reads: 0 };
  window.__device = device;
  const split = name => {
    const i = name.lastIndexOf('.');
    return i > 0 ? [name.slice(0, i), name.slice(i)] : [name, ''];
  };
  // com.loader.workhours.MainActivity.uniqueInDownloads: rows only, counter starts at 2
  const uniqueInDownloads = name => {
    if (!device.rows.has(name)) return name;
    const [b, e] = split(name);
    let n = 2;
    while (device.rows.has(`${b} (${n})${e}`)) n++;
    return `${b} (${n})${e}`;
  };
  // MediaProvider creating the file: a name already on disk gets " (n)" appended
  const providerName = name => {
    if (!device.disk.has(name)) return name;
    let n = 1;
    while (device.disk.has(`${name} (${n})`)) n++;
    return `${name} (${n})`;
  };
  const put = (b64, requested) => {
    const stored = providerName(uniqueInDownloads(requested));
    device.disk.add(stored);
    device.rows.set(stored, b64.length);
    device.writes++;
    return stored;
  };
  const base = window.WorkHours || {};
  window.WorkHours = Object.assign({}, base, {
    appVersion: () => '9.10',
    // build 136 entry point: reports the name it asked for
    saveExport: (b64, name) => {
      if (device.failWrite) return '';
      const asked = uniqueInDownloads(name);
      put(b64, asked);
      return JSON.stringify({ name: asked, folder: 'التنزيلات' });
    },
    // build 137 entry point: reports the name MediaProvider actually stored
    saveExportReplace: (b64, name) => {
      if (device.failWrite) return '';
      if (device.rows.has(name) && device.disk.has(name)) {
        device.rows.set(name, b64.length);
        device.writes++;
        return JSON.stringify({ name, folder: 'التنزيلات' });
      }
      const stored = put(b64, name);
      return JSON.stringify({ name: stored, folder: 'التنزيلات' });
    },
    // shareSavedFile -> downloadsUri: the row has to exist under that exact name
    shareSaved: name => {
      device.shares.push(name);
      return device.rows.has(name) && device.disk.has(name);
    }
  });
};
