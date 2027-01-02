// What this site has switched off. Django writes a tag into the page it sends
// (built_react_app in apps/frontend/views.py); without the tag everything is on.

/** The playground, the code demos and the project workspace. */
export function playgroundIsOn(): boolean {
  return document.querySelector<HTMLMetaElement>('meta[name="learning-studio:playground"]')?.content !== 'off'
}
