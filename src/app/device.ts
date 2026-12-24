const isIos = /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Mac/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
const isInstalled =
  matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true;

/** iOS gives the Home Screen app its own storage, so habits added in Safari would be left behind. */
export const shouldInstallFirst = isIos && !isInstalled;

/** Shown to the user in the list of devices that use their online backup. */
export const deviceName = isIos ? 'iPhone or iPad' : /Android/.test(navigator.userAgent) ? 'Android phone' : 'Computer';

/** Offers a file through the share sheet on phones, or as a download. Resolves to false if the user cancels. */
export async function offerFile(name: string, text: string): Promise<boolean> {
  const file = new File([text], name, { type: 'application/json' });
  if (matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file] });
      return true;
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return false;
      throw error;
    }
  }
  const url = URL.createObjectURL(file);
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
  return true;
}
