// Keep the cover self-contained and offline-capable without duplicating
// the editor, account page, study rail or document controls in its HTML.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';

export function homeUI(ui) {
  const source=ui.replace(/^\/\/ @omit-home\n[\s\S]*?^\/\/ @end-omit\n/gm,'');
  assert(!/@omit-home|@end-omit|\.ba-reader';|const signInStyle=/.test(source));
  assert(source.includes("start=button('开始练习'"));
  return source;
}

// These classic scripts are self-contained IIFEs. Combine only runs in
// source order, never crossing a module boundary. Reuse between pages.
export function packageControls(html,get,put) {
  const pattern=/<script defer src="((?:pp-shell|pp-study|pp-answer|pp-analysis|reading-mode)\.js)\?v=\d+"><\/script>/g;
  const tags=[...html.matchAll(pattern)];
  if(tags.length<2)return html;
  const start=tags[0].index, end=tags.at(-1).index;
  if (/<script (?:type="module"|async)/.test(html.slice(start,end))) return html;
  const js=tags.map(([,path])=>get(path)).join('\n;\n');
  const hash=createHash('sha256').update(js).digest('hex').slice(0,16);
  const path='controls-'+hash+'.js';
  put(path,js);
  return html.replace(pattern,(tag,name,offset)=>offset===start?'<script defer src="'+path+'"></script>':'');
}
