/** The phone screen around an app screenshot, and a flat phone for the animation. */
import sharp from "sharp";
import { PHONE, type Theme } from "./capture";

export const dataUrl = (png: Buffer) => `data:image/png;base64,${png.toString("base64")}`;

/** The app's background, read from the picture so the drawn status bar continues it seamlessly. */
async function topColor(png: Buffer): Promise<string> {
  const pixel = await sharp(png).extract({ left: 2, top: 2, width: 1, height: 1 }).raw().toBuffer();
  return `rgb(${pixel[0]},${pixel[1]},${pixel[2]})`;
}

/** The whole display with status bar and rounded corners, at its natural size. */
export async function display(png: Buffer, theme: Theme): Promise<string> {
  const ink = theme === "dark" ? "#f4f6f5" : "#0b0f0e";
  return `<div style="border-radius:47px;overflow:hidden;position:relative;width:${PHONE.width}px;height:${PHONE.height}px;background:${await topColor(png)}">
      <div style="height:${PHONE.statusBar}px;display:flex;align-items:center;justify-content:space-between;
          padding:4px 30px 0;color:${ink};font:600 15px/1 Inter">
        <span>18:30</span>
        <span style="display:flex;gap:6px;align-items:center">
          <svg width="18" height="12" fill="${ink}"><rect y="8" width="3" height="4" rx="1"/><rect x="5" y="5" width="3" height="7" rx="1"/><rect x="10" y="2" width="3" height="10" rx="1"/><rect x="15" width="3" height="12" rx="1"/></svg>
          <svg width="26" height="12" fill="none"><rect x=".5" y=".5" width="22" height="11" rx="3" stroke="${ink}" opacity=".5"/><rect x="2" y="2" width="17" height="8" rx="1.5" fill="${ink}"/><rect x="24" y="4" width="2" height="4" rx="1" fill="${ink}" opacity=".5"/></svg>
        </span>
      </div>
      <div style="position:absolute;left:50%;top:10px;width:110px;height:30px;margin-left:-55px;border-radius:15px;background:#000"></div>
      <img src="${dataUrl(png)}" style="display:block;width:${PHONE.width}px;height:${PHONE.height - PHONE.statusBar}px">
    </div>`;
}

export async function flatPhone(png: Buffer, theme: Theme, zoom: number): Promise<string> {
  return `<div style="zoom:${zoom};padding:11px;border-radius:58px;background:#0d100f;flex:none;
      box-shadow:0 0 0 1.5px #2f3734,0 50px 70px -30px rgba(4,43,31,.55)">${await display(png, theme)}</div>`;
}
