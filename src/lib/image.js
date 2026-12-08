import { supabase } from "../supabase.js";

export async function resizeImage(file, max = 320) {
  if (!/^image\/(png|jpeg|webp)$/.test(file.type)) throw new Error("Choose a PNG, JPG or WebP picture.");
  const bmp = await createImageBitmap(file);
  const s = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const c = document.createElement("canvas"); c.width = Math.round(bmp.width * s); c.height = Math.round(bmp.height * s);
  c.getContext("2d").drawImage(bmp, 0, 0, c.width, c.height);
  return new Promise((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error("Could not process the picture."))), "image/jpeg", 0.85));
}

// Uploads to avatars/<uid>/<ts>.jpg and returns the public URL
export async function uploadAvatar(uid, file, max = 320) {
  const blob = await resizeImage(file, max);
  const path = `${uid}/${Date.now()}.jpg`;
  const { error } = await supabase.storage.from("avatars").upload(path, blob, { contentType: "image/jpeg", upsert: false });
  if (error) throw new Error(/size|exceed/i.test(error.message) ? "The picture is too large." : error.message);
  return supabase.storage.from("avatars").getPublicUrl(path).data.publicUrl;
}
