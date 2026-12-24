/** Hosts such as Vercel refuse a request above about 4.5 MB before the app sees it, so everything one form sends must stay below this. */
export const UPLOAD_LIMIT = 4 * 1024 * 1024;

const inputs = (form: HTMLFormElement) => [...form.querySelectorAll<HTMLInputElement>('input[type="file"]')].filter((i) => !i.disabled);
const size = (files: Iterable<File>) => [...files].reduce((n, f) => n + f.size, 0);
export const uploadSize = (form: HTMLFormElement) => inputs(form).reduce((n, i) => n + size(i.files ?? []), 0);

async function shrink(file: File, edge: number, quality: number): Promise<File> {
  if (!/^image\/(jpeg|png|webp)$/.test(file.type) || file.size < 200 * 1024) return file;
  try {
    const image = await createImageBitmap(file), scale = Math.min(1, edge / Math.max(image.width, image.height));
    const canvas = document.createElement("canvas"), draw = canvas.getContext("2d");
    if (!draw) return file;
    canvas.width = Math.round(image.width * scale); canvas.height = Math.round(image.height * scale);
    draw.fillStyle = "#fff"; draw.fillRect(0, 0, canvas.width, canvas.height); draw.drawImage(image, 0, 0, canvas.width, canvas.height);
    image.close();
    const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, "image/jpeg", quality));
    return blob && blob.size < file.size ? new File([blob], `${file.name.replace(/\.\w+$/, "")}.jpg`, { type: "image/jpeg" }) : file;
  } catch { return file; } // Not a real image. The server explains that better.
}

/** Makes large photos smaller, only as much as needed, and puts them back in the form. Returns a message when the files still do not fit. */
export async function fitUploads(form: HTMLFormElement): Promise<string | null> {
  const chosen = inputs(form).map((input) => ({ input, files: [...(input.files ?? [])] }));
  for (const [edge, quality] of [[2400, 0.85], [1800, 0.8], [1400, 0.72]]) {
    const smaller: { input: HTMLInputElement; files: File[] }[] = [];
    for (const { input, files } of chosen) smaller.push({ input, files: await Promise.all(files.map((f) => shrink(f, edge, quality))) });
    if (smaller.reduce((n, s) => n + size(s.files), 0) > UPLOAD_LIMIT) continue;
    for (const { input, files } of smaller) { const list = new DataTransfer(); files.forEach((f) => list.items.add(f)); input.files = list.files; }
    return null;
  }
  return `These files are ${(uploadSize(form) / 1024 / 1024).toFixed(1)} MB together. The limit is 4 MB for one form. Choose a smaller PDF or fewer files.`;
}
