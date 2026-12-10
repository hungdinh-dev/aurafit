export type SaveResult = 'shared' | 'downloaded' | 'dismissed';

/** Web: a browser download of the JSON file (also works in the installed iPhone web app). */
export async function saveJsonFile(name: string, contents: string): Promise<SaveResult> {
  const url = URL.createObjectURL(new Blob([contents], { type: 'application/json;charset=utf-8' }));
  try {
    const link = document.createElement('a');
    link.href = url;
    link.download = name;
    link.rel = 'noopener';
    link.style.display = 'none';
    document.body.appendChild(link);
    link.click();
    link.remove();
  } finally {
    // Safari starts the download asynchronously: keep the blob alive for a moment.
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
  }
  return 'downloaded';
}
