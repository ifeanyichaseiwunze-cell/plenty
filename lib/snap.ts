import { getModel, withRetry } from "./firebase";
import { parseItemsJson, type Item } from "./inventory";

// Shrinks a phone photo to a 1024px JPEG in the browser before upload (full-size photos were timing out)
export function shrinkImage(file: File, maxSize = 1024): Promise<string> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(1, maxSize / Math.max(img.width, img.height));
      const canvas = document.createElement("canvas");
      canvas.width = img.width * scale;
      canvas.height = img.height * scale;
      canvas.getContext("2d")!.drawImage(img, 0, 0, canvas.width, canvas.height);
      resolve(canvas.toDataURL("image/jpeg", 0.8).split(",")[1]);
    };
    img.onerror = reject;
    img.src = URL.createObjectURL(file);
  });
}

const SNAP_PROMPT =
  "You are helping a food pantry log donations. Look at this photo and list every food or supply item you can see. " +
  'Reply with ONLY a JSON array, no other words, like: [{"name": "black beans", "brand": "Goya 15.5 oz", "category": "canned", "quantity": 6}] ' +
  'name is the generic item name in lowercase. brand is the brand and size printed on the label; use "" if you cannot read it. ' +
  "category must be one of: canned, grain, baby, produce, hygiene, other. quantity is how many you can count. If you see no items, reply [].";

// Snap-and-tag: photo in, structured inventory rows out (the volunteer reviews them before saving)
export async function snapAndTag(photo: File): Promise<Item[]> {
  const base64 = await shrinkImage(photo);
  const result = await withRetry(() =>
    getModel().generateContent([SNAP_PROMPT, { inlineData: { data: base64, mimeType: "image/jpeg" } }]),
  );
  return parseItemsJson(result.response.text());
}
